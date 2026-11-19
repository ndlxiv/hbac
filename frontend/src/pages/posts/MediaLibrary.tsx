import { friendlyError, type MediaItem } from '@hbac/contract';
import { Check, Copy, ImagePlus, Images, Loader2, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { copyToClipboard } from '../../lib/format';
import { useDeleteMedia, useMedia } from '../../services/queries';
import { useImageUploader } from './use-image-uploader';
import { useModal } from '../../hooks/use-modal';
import { useMediaQuery } from '../../hooks/use-media-query';
import { PageBar } from '../../components/ui/PageBar';
import { usePaged } from '../../hooks/use-paged';

const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/**
 * The club's uploaded images. Opened from the posts screen to manage them, or
 * from the editor with `onPick` to choose one.
 */
export function MediaLibrary({ onClose, onPick }: { onClose: () => void; onPick?: (m: MediaItem) => void }) {
  const dialogRef = useModal<HTMLDivElement>(onClose);
  const { data: items, isPending } = useMedia();
  // Someone who only edits the public pages (site.manage) picks and uploads, but
  // removing from the library stays with article editors (Plan AN).
  const canDelete = useAuth().can('posts.manage');
  const del = useDeleteMedia();
  const { upload, busy } = useImageUploader();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const input = useRef<HTMLInputElement>(null);
  const [deleteBusy, setDeleteBusy] = useState<number | null>(null);
  const [copied, setCopied] = useState<number | null>(null);

  // Pages of whole rows of tiles (Plan BK): "Số dòng" counts rows of the grid, two tiles a row on a
  // phone, three from sm, so a page never ends half way along a row. The dialog keeps its own
  // scroll for a page taller than it, and a new page starts at its top.
  const cols = useMediaQuery('(min-width: 640px)') ? 3 : 2;
  const all = useMemo(() => items ?? [], [items]);
  const tileRows = useMemo(() => {
    const out: MediaItem[][] = [];
    for (let i = 0; i < all.length; i += cols) out.push(all.slice(i, i + cols));
    return out;
  }, [all, cols]);
  const paged = usePaged(tileRows, { id: 'media', prefix: 'lib', rowEstimate: cols === 3 ? 262 : 228 });
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [paged.page]);
  // The bar tells pictures, not rows.
  const shownPaged = { ...paged, start: paged.start * cols, end: Math.min(all.length, paged.end * cols), total: all.length };

  const onFiles = async (files: FileList | null) => {
    for (const f of Array.from(files ?? [])) {
      const m = await upload(f);
      if (m) toast.success(`Đã tải lên ${m.originalName || 'ảnh'}`);
    }
    if (input.current) input.current.value = '';
  };

  const remove = async (m: MediaItem) => {
    // Articles are independent of the library (Plan AM): one that uses the picture keeps it.
    const used = m.usedBy.length > 0;
    const ok = await confirm(
      used
        ? `Gỡ ảnh "${m.originalName || m.key}" khỏi thư viện? ${m.usedBy.length} bài đang dùng ảnh này (${m.usedBy.join(', ')}) vẫn giữ nguyên ảnh.`
        : `Xoá ảnh "${m.originalName || m.key}"? Không bài nào dùng ảnh này; không khôi phục được.`,
      { title: used ? 'Gỡ khỏi thư viện' : 'Xoá ảnh', danger: !used, confirmText: used ? 'Gỡ khỏi thư viện' : 'Xoá' },
    );
    if (!ok) return;
    setDeleteBusy(m.id);
    try {
      await del.mutateAsync(m.id);
      toast.success(used ? 'Đã gỡ khỏi thư viện, các bài vẫn giữ ảnh' : 'Đã xoá ảnh');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setDeleteBusy(null);
    }
  };

  const copy = async (m: MediaItem) => {
    if (await copyToClipboard(`${window.location.origin}${m.url}`)) {
      setCopied(m.id);
      setTimeout(() => setCopied(null), 1500);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm" onClick={onClose} />
      <div
        ref={dialogRef} role="dialog" aria-modal="true"
        aria-label="Thư viện ảnh"
        className="modal-in relative flex max-h-[90vh] w-full max-w-3xl flex-col rounded-t-3xl bg-white shadow-2xl dark:bg-navy-800 sm:rounded-3xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-4 dark:border-navy-700">
          <p className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100">
            <Images size={18} className="text-brand-700 dark:text-brand-400" /> {onPick ? 'Chọn ảnh' : 'Thư viện ảnh'}
          </p>
          <div className="flex items-center gap-2">
            <input
              ref={input}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              multiple
              className="hidden"
              data-testid="library-file-input"
              onChange={(e) => void onFiles(e.target.files)}
            />
            <button
              onClick={() => input.current?.click()}
              disabled={busy}
              className="flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-2 text-xs font-bold text-white hover:bg-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 disabled:opacity-60"
            >
              {busy ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />} Tải ảnh lên
            </button>
            <button
              onClick={onClose}
              aria-label="Đóng"
              className="rounded-lg p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 dark:hover:bg-navy-700"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto p-4">
          {isPending && <Loader2 size={22} className="mx-auto my-8 animate-spin text-brand-700 dark:text-brand-300" />}
          {!isPending && (items?.length ?? 0) === 0 && (
            <p className="rounded-xl border border-dashed border-slate-200 py-12 text-center text-sm text-slate-500 dark:text-slate-400 dark:border-navy-700">
              Chưa có ảnh nào. Bấm “Tải ảnh lên”.
            </p>
          )}
          <div ref={paged.listRef} style={paged.minHeight ? { minHeight: paged.minHeight } : undefined}>
            {paged.rows.map((row) => (
            <div key={row[0]?.id} className="grid grid-cols-2 gap-3 pb-3 sm:grid-cols-3">
            {row.map((m) => (
              <div
                key={m.id}
                data-testid="media-item"
                className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-navy-700 dark:bg-navy-900"
              >
                <button
                  onClick={() => onPick?.(m)}
                  disabled={!onPick}
                  aria-label={onPick ? `Chọn ${m.originalName || m.key}` : undefined}
                  className="block aspect-[4/3] w-full bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 enabled:hover:opacity-90 dark:bg-navy-700"
                >
                  <img src={m.url} alt={m.originalName} loading="lazy" className="h-full w-full object-cover" />
                </button>
                <div className="space-y-1 p-2">
                  <p className="truncate text-xs font-semibold text-slate-700 dark:text-slate-200" title={m.originalName}>
                    {m.originalName || m.key}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {kb(m.size)}, {m.uploadedByName}
                  </p>
                  {m.usedBy.length > 0 && (
                    <p className="truncate text-xs text-brand-700 dark:text-brand-300" title={m.usedBy.join(', ')}>
                      Đang dùng: {m.usedBy.join(', ')}
                    </p>
                  )}
                  <div className="flex justify-end gap-1 pt-1">
                    <button
                      onClick={() => void copy(m)}
                      aria-label="Sao chép liên kết ảnh"
                      title="Copy link"
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 dark:text-slate-300 dark:hover:bg-navy-700"
                    >
                      {copied === m.id ? <Check size={14} /> : <Copy size={14} />}
                    </button>
                    {canDelete && (
                    <button
                      onClick={() => void remove(m)}
                      disabled={deleteBusy === m.id}
                      aria-label={`Xoá ảnh ${m.originalName || m.key}`}
                      title={m.usedBy.length > 0 ? 'Gỡ khỏi thư viện (các bài vẫn giữ ảnh)' : 'Xoá'}
                      className="rounded-lg p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 disabled:opacity-30 dark:hover:bg-rose-500/10"
                    >
                      {deleteBusy === m.id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                    </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
            </div>
            ))}
          </div>
        </div>
        <PageBar paged={shownPaged} noun="ảnh" />
      </div>
    </div>
  );
}
