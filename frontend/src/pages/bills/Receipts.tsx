import { friendlyError, MEDIA_MAX_BYTES, type BillAttachment, type UploadAttachmentInput } from '@hbac/contract';
import { Camera, FileText, Loader2, Paperclip, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { isImageFile } from '../../lib/image-decode';
import { normalizeImage, prepareImage } from '../../lib/image-upload';
import { useBillAttachmentFile, useDeleteBillAttachment, useUploadBillAttachment } from '../../services/queries';

/**
 * Receipts on a bill (Plan R): a picker for the create screen, and the list
 * with add / view / remove for the bill's own page. They are private, so every
 * picture is fetched through the API and shown from memory, never a URL.
 */

export const MAX_RECEIPTS = 5;
// Any picture (HEIC from iPhones included) or a PDF; pictures are converted in the browser (Plan W).
const ACCEPT = 'image/*,.heic,.heif,application/pdf';

/** A picked file, ready to send: pictures shrunk in the browser, PDFs as they are. */
export async function prepareReceipt(file: File): Promise<UploadAttachmentInput> {
  if (file.type === 'application/pdf') {
    if (file.size > MEDIA_MAX_BYTES) throw new Error(`PDF quá lớn (tối đa ${MEDIA_MAX_BYTES / 1024 / 1024} MB).`);
    return { filename: file.name, dataBase64: file };
  }
  const img = await prepareImage(file);
  return { filename: img.filename, dataBase64: img.dataBase64 };
}

const isPdf = (type: string) => type === 'application/pdf';

/** Full-screen picture, closed by a click anywhere or Escape. */
function Lightbox({ src, name, onClose }: { src: string; name: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div role="dialog" aria-label={name} onClick={onClose} className="overlay-in fixed inset-0 z-[160] grid cursor-zoom-out place-items-center bg-navy-950/85 p-4">
      <img src={src} alt={name} className="max-h-[calc(100dvh-2rem)] max-w-[calc(100vw-2rem)] rounded-xl object-contain shadow-2xl" />
    </div>
  );
}

const TILE = 'relative grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-navy-600 dark:bg-navy-900';
const REMOVE =
  'absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-navy-950/70 text-white hover:bg-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white';

/**
 * A picked image, shown from the device before upload. The URL is made and
 * revoked by the same effect, so it is never revoked while still on screen
 * (React runs effects twice in development, which a URL made in useMemo and
 * revoked in an effect did not survive).
 */
export function LocalImage({ file }: { file: File }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return src ? <img src={src} alt={file.name} className="h-full w-full object-cover" /> : null;
}

/**
 * "Thêm" (a file or the photo library) and, on phones, "Chụp" (straight to the
 * rear camera). Desktop browsers ignore `capture`, so the second tile is shown
 * only where a finger is the pointer.
 */
function AddTiles({ onPick, busy, disabled }: { onPick: (list: FileList | null) => void; busy?: boolean; disabled?: boolean }) {
  const file = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const tile = `${TILE} border-dashed text-slate-500 dark:text-slate-400 transition-colors hover:border-brand-400 hover:text-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 disabled:opacity-60 dark:hover:text-brand-300`;
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    onPick(e.target.files);
    e.target.value = '';
  };
  return (
    <>
      <button type="button" onClick={() => file.current?.click()} disabled={disabled} className={tile}>
        <span className="flex flex-col items-center gap-1 text-[11px] font-bold">
          {busy ? <Loader2 size={18} className="animate-spin" /> : <Paperclip size={18} />} Thêm
        </span>
      </button>
      <button type="button" onClick={() => camera.current?.click()} disabled={disabled} className={`${tile} [@media(pointer:fine)]:hidden`}>
        <span className="flex flex-col items-center gap-1 text-[11px] font-bold">
          <Camera size={18} /> Chụp
        </span>
      </button>
      <input ref={file} type="file" accept={ACCEPT} multiple hidden onChange={pick} />
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={pick} data-testid="receipt-camera" />
    </>
  );
}

/** Pictures and PDFs from a pick, with a message for anything else. */
function sortPicked(list: FileList | null, room: number, toast: ReturnType<typeof useToast>): File[] {
  const all = [...(list ?? [])];
  const ok = all.filter((f) => isPdf(f.type) || isImageFile(f));
  if (ok.length < all.length) toast.error('Chỉ nhận ảnh hoặc PDF');
  if (ok.length > room) toast.error(`Tối đa ${MAX_RECEIPTS} minh chứng`);
  return ok.slice(0, Math.max(0, room));
}

/** Files chosen on the create screen, before the bill exists. Pictures are converted as they are picked, so every one previews. */
export function ReceiptPicker({ files, onChange }: { files: File[]; onChange: (f: File[]) => void }) {
  const toast = useToast();
  const [pending, setPending] = useState(0);
  // The pick converts asynchronously: add to the files as they are then, not as they were.
  const latest = useRef(files);
  latest.current = files;

  const add = async (list: FileList | null) => {
    const picked = sortPicked(list, MAX_RECEIPTS - files.length - pending, toast);
    const images = picked.filter((f) => !isPdf(f.type)).length;
    setPending((n) => n + images);
    // Each addition updates `latest` at once: the parent re-renders later, and a
    // second file finishing first must not overwrite the first.
    const push = (f: File) => {
      latest.current = [...latest.current, f];
      onChange(latest.current);
    };
    for (const f of picked) {
      if (isPdf(f.type)) {
        push(f);
        continue;
      }
      try {
        push(await normalizeImage(f));
      } catch (e) {
        toast.error(e instanceof Error ? e.message : `Không đọc được ảnh ${f.name}.`);
      } finally {
        setPending((n) => n - 1);
      }
    }
  };

  return (
    <div className="flex flex-wrap gap-2" data-testid="receipt-picker">
      {files.map((f, i) => (
        <div key={`${f.name}-${i}`} className={TILE} title={f.name}>
          {isPdf(f.type) ? <FileText size={26} className="text-rose-600 dark:text-rose-400" /> : <LocalImage file={f} />}
          <button type="button" onClick={() => onChange(files.filter((_, j) => j !== i))} aria-label={`Bỏ ${f.name}`} className={REMOVE}>
            <X size={13} />
          </button>
        </div>
      ))}
      {Array.from({ length: pending }, (_, i) => (
        <div key={`pending-${i}`} className={TILE} aria-label="Đang xử lý ảnh" data-testid="receipt-pending">
          <Loader2 size={18} className="animate-spin text-slate-500 dark:text-slate-400" />
        </div>
      ))}
      {files.length + pending < MAX_RECEIPTS && <AddTiles onPick={(l) => void add(l)} />}
    </div>
  );
}

/** One stored receipt: a thumbnail loaded on demand, opened full size or in a new tab. */
function ReceiptTile({ billId, a, canRemove }: { billId: number; a: BillAttachment; canRemove: boolean }) {
  const file = useBillAttachmentFile(billId, a.id);
  const [open, setOpen] = useState(false);
  const del = useDeleteBillAttachment();
  const confirm = useConfirm();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const src = file.data ? `data:${file.data.contentType};base64,${file.data.dataBase64}` : '';

  const view = () => {
    if (!file.data) return;
    if (!isPdf(a.contentType)) return setOpen(true);
    // A PDF opens in its own tab, from memory.
    const bin = atob(file.data.dataBase64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    window.open(URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })), '_blank', 'noopener');
  };
  const remove = async () => {
    if (!(await confirm(`Xoá minh chứng "${a.name}"?`, { title: 'Xoá minh chứng', danger: true, confirmText: 'Xoá' }))) return;
    try {
      await del.mutateAsync({ billId, attachmentId: a.id });
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  return (
    <div className={TILE} title={`${a.name} · ${a.uploadedByName}`}>
      <button type="button" onClick={view} aria-label={`Xem ${a.name}`} className="grid h-full w-full place-items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400">
        {file.isPending ? (
          <Loader2 size={18} className="animate-spin text-slate-500 dark:text-slate-400" />
        ) : isPdf(a.contentType) ? (
          <span className="flex flex-col items-center gap-1 px-1 text-[10px] font-bold text-rose-600 dark:text-rose-300">
            <FileText size={24} /> PDF
          </span>
        ) : (
          <img src={src} alt={a.name} className="h-full w-full object-cover" />
        )}
      </button>
      {canRemove && (
        <button type="button" onClick={() => void remove()} disabled={del.isPending} aria-label={`Xoá ${a.name}`} className={REMOVE}>
          <X size={13} />
        </button>
      )}
      {open && src && <Lightbox src={src} name={a.name} onClose={() => setOpen(false)} />}
    </div>
  );
}

/** The receipts on a bill's own page. */
export function BillReceipts({ billId, attachments, canAttach }: { billId: number; attachments: BillAttachment[]; canAttach: boolean }) {
  const upload = useUploadBillAttachment();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  // Converting a HEIC photo can take a moment before the upload itself starts.
  const [working, setWorking] = useState(false);
  if (!canAttach && attachments.length === 0) return null;

  const add = async (list: FileList | null) => {
    const picked = sortPicked(list, MAX_RECEIPTS - attachments.length, toast);
    if (!picked.length) return;
    setWorking(true);
    try {
      for (const f of picked) {
        try {
          await upload.mutateAsync({ billId, data: await prepareReceipt(f) });
        } catch (e) {
          if (!handleAuthError(e)) toast.error(friendlyError(e));
          return;
        }
      }
      toast.success('Đã thêm minh chứng');
    } finally {
      setWorking(false);
    }
  };


  return (
    <div data-testid="bill-receipts">
      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Minh chứng ({attachments.length})</p>
      <div className="flex flex-wrap gap-2">
        {attachments.map((a) => (
          <ReceiptTile key={a.id} billId={billId} a={a} canRemove={canAttach} />
        ))}
        {canAttach && attachments.length < MAX_RECEIPTS && <AddTiles onPick={(l) => void add(l)} busy={working} disabled={working} />}
      </div>
    </div>
  );
}
