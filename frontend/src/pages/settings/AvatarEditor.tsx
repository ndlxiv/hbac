import { AVATAR_SIZE, friendlyError } from '@hbac/contract';
import { Camera, ImagePlus, Loader2, Trash2, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Avatar } from '../../components/ui/Avatar';
import * as ui from '../../components/ui/styles';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { MAX_ZOOM, MIN_ZOOM, clampOffset, cropRect, scaleFor, zoomTo, type Offset } from '../../lib/avatar';
import { decodeImage, isImageFile } from '../../lib/image-decode';
import { useSetMyAvatar } from '../../services/queries';
import { useModal } from '../../hooks/use-modal';

/** Side of the crop viewport on screen, in CSS pixels. */
const VIEW = 240;

interface Picked {
  bitmap: ImageBitmap;
  url: string;
}

function encode(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, 0.85));
}

/** The viewport's square of the picture, as a 256×256 WebP (JPEG where the browser cannot write WebP). */
async function render(p: Picked, zoom: number, offset: Offset): Promise<Blob> {
  const { sx, sy, size } = cropRect(p.bitmap, VIEW, zoom, offset);
  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_SIZE;
  canvas.height = AVATAR_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Trình duyệt không vẽ được ảnh.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(p.bitmap, sx, sy, size, size, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
  let blob = await encode(canvas, 'image/webp');
  // Browsers that cannot encode WebP silently return PNG instead.
  if (!blob || blob.type !== 'image/webp') blob = await encode(canvas, 'image/jpeg');
  if (!blob) throw new Error('Không tạo được ảnh.');
  return blob;
}

/**
 * Choosing, cropping and saving your own picture (Plan AA): drag it in the
 * circle, zoom with the slider or the wheel, save. Only ever the caller's own.
 */
export function AvatarEditor({ onClose }: { onClose: () => void }) {
  const dialogRef = useModal<HTMLDivElement>(onClose);
  const { member } = useAuth();
  const save = useSetMyAvatar();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; from: Offset } | null>(null);
  const pointers = useRef(new Map<number, Offset>());
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);
  const spread = () => {
    const [a, b] = [...pointers.current.values()];
    return a && b ? Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) : 1;
  };

  const [picked, setPicked] = useState<Picked | null>(null);
  const [reading, setReading] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<Offset>({ x: 0, y: 0 });

  useEffect(
    () => () => {
      if (picked) {
        URL.revokeObjectURL(picked.url);
        picked.bitmap.close();
      }
    },
    [picked],
  );

  const zoomBy = (to: number) => {
    if (!picked) return;
    const next = zoomTo(picked.bitmap, VIEW, zoom, to, offset);
    setZoom(next.zoom);
    setOffset(next.offset);
  };

  // A native listener: React's wheel handler is passive, so it could not keep the page from scrolling.
  const zoomRef = useRef(zoomBy);
  zoomRef.current = zoomBy;
  const zoomNow = useRef(zoom);
  zoomNow.current = zoom;
  useEffect(() => {
    const el = viewport.current;
    if (!el || !picked) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomRef.current(zoomNow.current * (1 - e.deltaY * 0.0015));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [picked]);

  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!isImageFile(file)) return toast.error(`${file.name} không phải ảnh.`);
    setReading(true);
    try {
      const bitmap = await decodeImage(file);
      setPicked({ bitmap, url: URL.createObjectURL(file) });
      setZoom(1);
      setOffset({ x: 0, y: 0 });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Không đọc được ảnh ${file.name}.`);
    } finally {
      setReading(false);
    }
  };

  const submit = async () => {
    if (!picked) return;
    try {
      const blob = await render(picked, zoom, offset);
      await save.mutateAsync(blob);
      toast.success('Đã đổi ảnh đại diện');
      onClose();
    } catch (err) {
      if (!handleAuthError(err)) toast.error(friendlyError(err));
    }
  };

  const remove = async () => {
    if (!(await confirm('Bỏ ảnh đại diện? Mọi người sẽ thấy chữ cái đầu tên bạn.', { title: 'Bỏ ảnh', danger: true, confirmText: 'Bỏ ảnh' }))) return;
    try {
      await save.mutateAsync(null);
      toast.success('Đã bỏ ảnh đại diện');
      onClose();
    } catch (err) {
      if (!handleAuthError(err)) toast.error(friendlyError(err));
    }
  };

  // One finger (or the mouse) drags; two fingers pinch to zoom, as in any photo app.
  const onPointerDown = (e: React.PointerEvent) => {
    if (!picked) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      drag.current = null;
      pinch.current = { dist: spread(), zoom };
    } else {
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: offset };
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!picked || !pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = pinch.current;
    if (p && pointers.current.size === 2) {
      zoomBy((p.zoom * spread()) / p.dist);
      return;
    }
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    setOffset(clampOffset(picked.bitmap, VIEW, zoom, { x: d.from.x + e.clientX - d.x, y: d.from.y + e.clientY - d.y }));
  };
  const endDrag = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    pinch.current = null;
    // Lifting one finger of a pinch: the other carries on dragging from where it is.
    const [rest] = [...pointers.current.entries()];
    drag.current = rest ? { id: rest[0], x: rest[1].x, y: rest[1].y, from: offset } : null;
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!picked) return;
    const step = 10;
    const move: Record<string, Offset> = { ArrowLeft: { x: -step, y: 0 }, ArrowRight: { x: step, y: 0 }, ArrowUp: { x: 0, y: -step }, ArrowDown: { x: 0, y: step } };
    const by = move[e.key];
    if (by) {
      e.preventDefault();
      setOffset(clampOffset(picked.bitmap, VIEW, zoom, { x: offset.x + by.x, y: offset.y + by.y }));
    } else if (e.key === '+' || e.key === '=') zoomBy(zoom + 0.2);
    else if (e.key === '-') zoomBy(zoom - 0.2);
  };

  const s = picked ? scaleFor(picked.bitmap, VIEW, zoom) : 1;
  const busy = save.isPending;
  const name = member?.fullName ?? '';

  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm" onClick={busy ? undefined : onClose} />
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Ảnh đại diện" className="modal-in relative w-full max-w-sm space-y-4 rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl dark:bg-navy-800 sm:rounded-3xl">
        <p className="font-bold text-slate-800 dark:text-slate-100">Ảnh đại diện</p>

        <div className="flex justify-center">
          {picked ? (
            <div
              ref={viewport}
              tabIndex={0}
              role="img"
              aria-label="Kéo để chọn phần ảnh, dùng phím mũi tên để dịch, phím + và − để phóng to thu nhỏ"
              data-testid="avatar-crop"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onKeyDown={onKeyDown}
              style={{ width: VIEW, height: VIEW }}
              className="relative cursor-grab touch-none select-none overflow-hidden rounded-2xl bg-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 active:cursor-grabbing"
            >
              <img
                src={picked.url}
                alt=""
                draggable={false}
                className="pointer-events-none absolute max-w-none"
                style={{
                  width: picked.bitmap.width * s,
                  height: picked.bitmap.height * s,
                  left: VIEW / 2 - (picked.bitmap.width * s) / 2 + offset.x,
                  top: VIEW / 2 - (picked.bitmap.height * s) / 2 + offset.y,
                }}
              />
              {/* Dims everything outside the circle: what is inside is what is saved. */}
              <div className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_999px_rgba(2,6,23,0.55)] ring-2 ring-inset ring-white/80" />
            </div>
          ) : (
            <Avatar name={name} url={member?.avatarUrl} className="h-40 w-40 text-5xl" />
          )}
        </div>

        <p className="text-center text-xs text-slate-500 dark:text-slate-400">
          {picked ? 'Kéo ảnh để chọn phần hiện trong khung tròn; thu phóng bằng thanh trượt hoặc hai ngón.' : 'Chọn một ảnh, rồi cắt trong khung tròn.'}
        </p>

        {picked && (
          <label className="flex items-center gap-3">
            <ZoomOut size={16} className="shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            <span className="sr-only">Thu phóng</span>
            <input
              type="range"
              min={MIN_ZOOM}
              max={MAX_ZOOM}
              step={0.01}
              value={zoom}
              onChange={(e) => zoomBy(Number(e.target.value))}
              className="w-full accent-brand-600"
              data-testid="avatar-zoom"
            />
            <ZoomIn size={16} className="shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
          </label>
        )}

        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" onClick={() => fileInput.current?.click()} disabled={busy || reading} className={ui.button.secondarySm}>
            {reading ? <Loader2 size={16} className="animate-spin" /> : <ImagePlus size={16} />} {picked ? 'Chọn ảnh khác' : 'Chọn ảnh'}
          </button>
          <button type="button" onClick={() => cameraInput.current?.click()} disabled={busy || reading} className={`${ui.button.secondarySm} [@media(pointer:fine)]:hidden`}>
            <Camera size={16} /> Chụp
          </button>
          {!picked && member?.avatarUrl && (
            <button type="button" onClick={() => void remove()} disabled={busy} className={ui.button.secondarySm} data-testid="avatar-remove">
              <Trash2 size={16} /> Bỏ ảnh
            </button>
          )}
        </div>
        <input ref={fileInput} type="file" accept="image/*,.heic,.heif" hidden onChange={(e) => void pick(e)} data-testid="avatar-file" />
        <input ref={cameraInput} type="file" accept="image/*" capture="user" hidden onChange={(e) => void pick(e)} />

        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onClose} disabled={busy} className={ui.button.secondary}>
            Huỷ
          </button>
          <button type="button" onClick={() => void submit()} disabled={!picked || busy} className={ui.button.primary} data-testid="avatar-save">
            {busy && <Loader2 size={16} className="animate-spin" />} Lưu
          </button>
        </div>
      </div>
    </div>
  );
}
