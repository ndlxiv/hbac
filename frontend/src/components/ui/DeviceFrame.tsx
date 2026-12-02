import { segmentChoice, segmentItem, segmentSurface } from './segmented-control';
import { Monitor, Smartphone, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Modal } from './Modal';
import * as ui from './styles';
import { deviceSize, fitDevice, type Device } from './device-frame';

/** The window's height, followed as it changes (Safari's toolbar, a resized window). */
function useViewportHeight(): number {
  const [h, setH] = useState(() => (typeof window === 'undefined' ? 900 : window.innerHeight));
  useEffect(() => {
    const on = () => setH(window.innerHeight);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return h;
}

/**
 * A device's screen, in its real shape (Plan CT): 16:9 for a computer, 9:16 for a phone. `children` draws what is
 * previewed at the device's own size (`width` × `height` CSS pixels, scrolling inside it as on that device); the
 * screen is then shrunk, whole, to the width there is and, with `reserve`, to the window's height less `reserve`
 * pixels. It sits in the middle of its row.
 */
export function DeviceFrame({ device, desktopWidth, reserve, testId, children }: {
  device: Device;
  desktopWidth: number;
  /** Pixels of the window's height kept for what is around the frame; without it only the width is fitted. */
  reserve?: number;
  testId?: string;
  children: (size: { width: number; height: number }) => ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [roomWidth, setRoomWidth] = useState(0);
  const vh = useViewportHeight();
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    // A hidden panel (the phone's Soạn tab) measures 0: keep the last width until it is shown.
    const fit = () => el.clientWidth > 0 && setRoomWidth(el.clientWidth);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const size = deviceSize(device, desktopWidth);
  const scale = fitDevice({ width: roomWidth, height: reserve === undefined ? Infinity : Math.max(200, vh - reserve) }, size);
  return (
    <div ref={box} className="flex w-full min-w-0 justify-center">
      <div
        className={`relative shrink-0 overflow-hidden bg-white shadow-sm ring-1 ring-slate-200 dark:bg-navy-950 dark:ring-navy-700 ${device === 'phone' ? 'rounded-[1.5rem]' : 'rounded-lg'}`}
        style={{ width: Math.round(size.width * scale), height: Math.round(size.height * scale) }}
        data-testid={testId}
        data-device={device}
        data-scale={scale.toFixed(3)}
      >
        <div className="absolute left-0 top-0" style={{ width: size.width, height: size.height, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
          {children(size)}
        </div>
      </div>
    </div>
  );
}

/** The switch between the two screens, the same everywhere a preview is. */
export function DeviceSwitch({ value, onChange, dark = false }: { value: Device; onChange: (d: Device) => void; dark?: boolean }) {
  const seg = (on: boolean) =>
    `inline-flex min-h-9 items-center gap-1.5 px-3 text-xs font-bold ${segmentItem} ${
      dark ? on ? 'bg-white text-navy-900' : 'text-slate-200 hover:text-white' : segmentChoice(on)
    }`;
  return (
    <div role="radiogroup" aria-label="Khung xem" className={`flex ${segmentSurface} ${dark ? '!bg-white/10' : ''}`}>
      <button type="button" role="radio" aria-checked={value === 'desktop'} onClick={() => onChange('desktop')} className={seg(value === 'desktop')}>
        <Monitor size={14} aria-hidden /> Máy tính
      </button>
      <button type="button" role="radio" aria-checked={value === 'phone'} onClick={() => onChange('phone')} className={seg(value === 'phone')}>
        <Smartphone size={14} aria-hidden /> Điện thoại
      </button>
    </div>
  );
}

/**
 * The preview over the whole screen (Plan CT): a dark room, the device's screen as large as the window allows in its
 * shape, the switch between computer and phone, and Đóng (Esc too). The browser's own dialog, in the top layer, so no
 * pane around the preview can hold it in.
 */
export function FullScreenPreview({ open, onClose, title, device, onDevice, desktopWidth, testId, children }: {
  open: boolean;
  onClose: () => void;
  title: string;
  device: Device;
  onDevice: (d: Device) => void;
  desktopWidth: number;
  testId?: string;
  children: (size: { width: number; height: number }) => ReactNode;
}) {
  return (
    <Modal open={open} onClose={onClose} size="screen" label={title} testId={testId}>
      <div className="flex h-full flex-col bg-slate-900 text-white">
        <div className="flex shrink-0 items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <h2 className="min-w-0 truncate text-sm font-bold">{title}</h2>
          <div className="flex items-center gap-2">
            <DeviceSwitch value={device} onChange={onDevice} dark />
            <button type="button" onClick={onClose} aria-label="Đóng xem trước" data-autofocus className={`${ui.iconButton} text-slate-200 hover:bg-white/10 hover:text-white`}>
              <X size={18} aria-hidden />
            </button>
          </div>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center px-4 pb-4 sm:px-8 sm:pb-8">
          {/* 64 px of bar and the room's padding are kept; the screen takes the rest. */}
          {open && <DeviceFrame device={device} desktopWidth={desktopWidth} reserve={96} testId={testId ? `${testId}-screen` : undefined}>{children}</DeviceFrame>}
        </div>
      </div>
    </Modal>
  );
}
