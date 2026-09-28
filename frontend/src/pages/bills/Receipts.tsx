import { friendlyError, MEDIA_MAX_BYTES, type BillAttachment, type UploadAttachmentInput } from '@hbac/contract';
import { FileText, Loader2, Paperclip, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { prepareImage, toBase64 } from '../../lib/image-upload';
import { useBillAttachmentFile, useDeleteBillAttachment, useUploadBillAttachment } from '../../services/queries';

/**
 * Receipts on a bill (Plan R): a picker for the create screen, and the list
 * with add / view / remove for the bill's own page. They are private, so every
 * picture is fetched through the API and shown from memory, never a URL.
 */

export const MAX_RECEIPTS = 5;
const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,application/pdf';

/** A picked file, ready to send: pictures shrunk in the browser, PDFs as they are. */
export async function prepareReceipt(file: File): Promise<UploadAttachmentInput> {
  if (file.type === 'application/pdf') {
    if (file.size > MEDIA_MAX_BYTES) throw new Error(`PDF quá lớn (tối đa ${MEDIA_MAX_BYTES / 1024 / 1024} MB).`);
    return { filename: file.name, dataBase64: await toBase64(file) };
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
  'absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-navy-950/70 text-white hover:bg-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white';

/**
 * A picked image, shown from the device before upload. The URL is made and
 * revoked by the same effect, so it is never revoked while still on screen
 * (React runs effects twice in development, which a URL made in useMemo and
 * revoked in an effect did not survive).
 */
function LocalImage({ file }: { file: File }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return src ? <img src={src} alt={file.name} className="h-full w-full object-cover" /> : null;
}

/** Files chosen on the create screen, before the bill exists. */
export function ReceiptPicker({ files, onChange }: { files: File[]; onChange: (f: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const toast = useToast();

  const add = (list: FileList | null) => {
    const picked = [...(list ?? [])].filter((f) => ACCEPT.split(',').includes(f.type));
    if (list && picked.length < list.length) toast.error('Chỉ nhận ảnh hoặc PDF');
    const next = [...files, ...picked].slice(0, MAX_RECEIPTS);
    if (files.length + picked.length > MAX_RECEIPTS) toast.error(`Tối đa ${MAX_RECEIPTS} minh chứng`);
    onChange(next);
  };

  return (
    <div className="flex flex-wrap gap-2" data-testid="receipt-picker">
      {files.map((f, i) => (
        <div key={`${f.name}-${i}`} className={TILE} title={f.name}>
          {isPdf(f.type) ? <FileText size={26} className="text-rose-500" /> : <LocalImage file={f} />}
          <button type="button" onClick={() => onChange(files.filter((_, j) => j !== i))} aria-label={`Bỏ ${f.name}`} className={REMOVE}>
            <X size={13} />
          </button>
        </div>
      ))}
      {files.length < MAX_RECEIPTS && (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className={`${TILE} border-dashed text-slate-400 transition-colors hover:border-brand-400 hover:text-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 dark:hover:text-brand-300`}
        >
          <span className="flex flex-col items-center gap-1 text-[11px] font-bold">
            <Paperclip size={18} /> Thêm
          </span>
        </button>
      )}
      <input ref={input} type="file" accept={ACCEPT} multiple hidden onChange={(e) => (add(e.target.files), (e.target.value = ''))} />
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
      <button type="button" onClick={view} aria-label={`Xem ${a.name}`} className="grid h-full w-full place-items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500/60">
        {file.isPending ? (
          <Loader2 size={18} className="animate-spin text-slate-400" />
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
  const input = useRef<HTMLInputElement>(null);
  const upload = useUploadBillAttachment();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  if (!canAttach && attachments.length === 0) return null;

  const add = async (list: FileList | null) => {
    const picked = [...(list ?? [])].slice(0, MAX_RECEIPTS - attachments.length);
    for (const f of picked) {
      try {
        await upload.mutateAsync({ billId, data: await prepareReceipt(f) });
      } catch (e) {
        if (!handleAuthError(e)) toast.error(friendlyError(e));
        return;
      }
    }
    if (picked.length) toast.success('Đã thêm minh chứng');
  };

  return (
    <div data-testid="bill-receipts">
      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">Minh chứng ({attachments.length})</p>
      <div className="flex flex-wrap gap-2">
        {attachments.map((a) => (
          <ReceiptTile key={a.id} billId={billId} a={a} canRemove={canAttach} />
        ))}
        {canAttach && attachments.length < MAX_RECEIPTS && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={upload.isPending}
            className={`${TILE} border-dashed text-slate-400 transition-colors hover:border-brand-400 hover:text-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-60 dark:hover:text-brand-300`}
          >
            <span className="flex flex-col items-center gap-1 text-[11px] font-bold">
              {upload.isPending ? <Loader2 size={18} className="animate-spin" /> : <Paperclip size={18} />} Thêm
            </span>
          </button>
        )}
      </div>
      <input ref={input} type="file" accept={ACCEPT} multiple hidden onChange={(e) => (void add(e.target.files), (e.target.value = ''))} />
    </div>
  );
}
