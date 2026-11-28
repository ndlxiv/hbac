import { X } from 'lucide-react';
import { Modal } from './Modal';

/**
 * A member's picture, large (Plan CX, 29/11/2026): centred over the page, their name under it, closed by Esc, a click
 * outside or the round button. The picture keeps its own size, at most 80% of the screen's width: one cropped at 512
 * shows at 512, one cropped at 256 before Plan CX stays at 256 rather than blurring.
 */
export function AvatarZoom({ name, url, onClose }: { name: string; url: string; onClose: () => void }) {
  return (
    <Modal open onClose={onClose} size="confirm" label={`Ảnh đại diện của ${name}`} className="!w-auto !max-w-[min(90vw,34rem)]" testId="avatar-zoom">
      <figure className="relative flex flex-col items-center gap-3 p-4">
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng"
          className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-slate-600 shadow hover:bg-white dark:bg-navy-700/90 dark:text-slate-200"
        >
          <X size={18} aria-hidden />
        </button>
        <img src={url} alt={`Ảnh đại diện của ${name}`} className="block max-h-[70dvh] max-w-[min(80vw,32rem)] rounded-2xl bg-slate-100 object-contain dark:bg-navy-700" />
        <figcaption className="text-base font-bold text-slate-900 dark:text-white">{name}</figcaption>
      </figure>
    </Modal>
  );
}
