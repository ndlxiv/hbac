import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';

/** The widths a mail is drawn at (Plan CG 6): a computer's reading pane in Gmail or Outlook, and an iPhone 14 to 16. */
export const DESKTOP_WIDTH = 1024;
export const PHONE_WIDTH = 390;

/** How much a frame of `frameWidth` is shrunk to fit `room`: never enlarged. */
export function fitScale(room: number, frameWidth: number): number {
  if (!(room > 0) || !(frameWidth > 0)) return 1;
  return Math.min(1, room / frameWidth);
}

/** A bare body (no <html>) is wrapped as the mail's own document, as a client would show it. */
export function mailDocument(html: string): string {
  return /^\s*<(!doctype|html)/i.test(html)
    ? html
    : `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="margin:0;padding:12px;background:#ffffff">${html}</body>`;
}

/**
 * One frame for a mail, wherever it is shown (Plan CG 6): the preview, the quick editor and the test send look
 * the same. `fit="scale"` draws it at a computer's width (1024 px) or a phone's (390 px) and shrinks it to the
 * column, as Litmus and Mailchimp preview; `fit="width"` (the editor) takes the column's width, at least a phone's,
 * so the words stay their real size while typing. Its height follows the mail, nothing scrolls inside it.
 *
 * The frame runs nothing (`sandbox="allow-same-origin"`, no scripts): same-origin only so its height can be read
 * and the editor can reach its document. The HTML it is given is already the sanitized mail.
 */
export const MailFrame = forwardRef<HTMLIFrameElement, {
  html: string;
  title: string;
  phone?: boolean;
  fit?: 'scale' | 'width';
  /** Smallest height while the mail loads, so nothing below jumps. */
  minHeight?: number;
  onLoad?: () => void;
  testId?: string;
  /** The editor's: the HTML exactly as given, since what the frame holds is written back as the mail. */
  raw?: boolean;
}>(function MailFrame({ html, title, phone = false, fit = 'scale', minHeight = 480, onLoad, testId, raw = false }, ref) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  useImperativeHandle(ref, () => frame.current as HTMLIFrameElement);
  const [room, setRoom] = useState(0);
  const [height, setHeight] = useState(minHeight);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setRoom(e?.contentRect.width ?? 0));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const frameWidth = fit === 'scale' ? (phone ? PHONE_WIDTH : DESKTOP_WIDTH) : phone ? PHONE_WIDTH : Math.max(room, PHONE_WIDTH);
  const scale = fit === 'scale' ? fitScale(room, frameWidth) : 1;

  // The mail's own height, read again whenever it changes (a picture arriving, a line typed in the editor).
  const watch = useRef<ResizeObserver | null>(null);
  const measure = useCallback(() => {
    const d = frame.current?.contentDocument;
    if (!d?.documentElement) return;
    setHeight(Math.max(minHeight, Math.ceil(d.documentElement.scrollHeight)));
  }, [minHeight]);
  const loaded = () => {
    watch.current?.disconnect();
    const d = frame.current?.contentDocument;
    if (d?.body) {
      watch.current = new ResizeObserver(measure);
      watch.current.observe(d.body);
    }
    measure();
    onLoad?.();
  };
  useEffect(() => () => watch.current?.disconnect(), []);
  useEffect(measure, [frameWidth, measure]);

  return (
    <div ref={box} className="w-full overflow-hidden" style={{ height: Math.ceil(height * scale) }} data-testid={testId} data-scale={scale.toFixed(3)}>
      <iframe
        ref={frame}
        title={title}
        sandbox="allow-same-origin"
        srcDoc={raw ? html : mailDocument(html)}
        onLoad={loaded}
        scrolling="no"
        className={`block border-0 bg-white ${phone ? 'mx-auto' : ''}`}
        style={{
          width: frameWidth,
          height,
          maxWidth: fit === 'width' && !phone ? '100%' : undefined,
          transform: scale < 1 ? `scale(${scale})` : undefined,
          transformOrigin: 'top left',
          marginLeft: phone && scale >= 1 ? 'auto' : undefined,
        }}
      />
    </div>
  );
});

/**
 * A mail on a device's screen (Plan CT): drawn at the screen's own size inside `DeviceFrame`, scrolling inside it as
 * in a mail app. Runs nothing; the HTML is already the sanitized mail.
 */
export function MailScreen({ html, width, height, title }: { html: string; width: number; height: number; title: string }) {
  return <iframe title={title} sandbox="allow-same-origin" srcDoc={mailDocument(html)} style={{ width, height }} className="block border-0 bg-white" />;
}
