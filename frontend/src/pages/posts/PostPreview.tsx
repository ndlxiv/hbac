import type { PostCategory } from '@hbac/contract';
import { Maximize2 } from 'lucide-react';
import { DeviceFrame, DeviceSwitch, FullScreenPreview } from '../../components/ui/DeviceFrame';
import type { Device } from '../../components/ui/device-frame';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArticleView } from '../../public/components/ArticleView';
import { PostCard } from '../../public/components/PostCard';

export type PreviewMode = 'article' | 'card' | 'share';
/** The site as a computer shows it: 1440 px wide (Plan CT). */
const ARTICLE_DESKTOP = 1440;

export interface PreviewPost {
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  coverUrl: string;
  category: PostCategory;
  publishedAt: string;
  authorName: string;
}

/** What link previews on Facebook and Zalo fall back to (api/src/seo.ts). */
const SHARE_FALLBACK = {
  image: '/logo/og-cover.jpg',
  description: 'HBAC (HUST Business Analytics Club): câu lạc bộ học thuật về phân tích kinh doanh và dữ liệu tại Đại học Bách khoa Hà Nội (HUST). Workshop, dự án thực tế và cuộc thi HBAAC.',
};

/**
 * Renders children inside an iframe carrying the app's own stylesheets, so the article's breakpoints follow the
 * frame's width: a phone preview is laid out as on a phone, not as a narrow desktop. The frame is the device's screen
 * at its real size (Plan CT); `DeviceFrame` shrinks it to the room there is, and what is longer scrolls inside it.
 */
function PortalFrame({ width, height, children }: { width: number; height: number; children: ReactNode }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [body, setBody] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    doc.open();
    doc.write('<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>');
    doc.close();
    // The app's CSS (Tailwind, fonts) and its theme.
    for (const node of document.head.querySelectorAll('link[rel="stylesheet"], style')) doc.head.appendChild(node.cloneNode(true));
    doc.documentElement.className = document.documentElement.className;
    doc.body.className = 'bg-white dark:bg-navy-950';
    setBody(doc.body);
  }, []);

  // Follow a theme switch made while the preview is open.
  useEffect(() => {
    const sync = () => {
      const doc = frame.current?.contentDocument;
      if (doc) doc.documentElement.className = document.documentElement.className;
    };
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  return (
    <>
      <iframe ref={frame} title="Xem trước bài viết" data-testid="preview-frame" style={{ width, height }} className="block border-0 bg-white dark:bg-navy-950" />
      {body && createPortal(children, body)}
    </>
  );
}

const SEGMENT = 'min-h-9 rounded-lg px-3 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400';
const segment = (on: boolean) =>
  `${SEGMENT} ${on ? 'bg-white text-brand-700 shadow-sm dark:bg-navy-700 dark:text-brand-300' : 'text-slate-600 hover:text-slate-800 dark:text-slate-300 dark:hover:text-slate-100'}`;

/**
 * The editor's preview (Plan X5): the whole article exactly as the site shows
 * it (same component as the article page), its card in the news list, and the
 * link preview Facebook and Zalo build from it.
 */
export function PostPreview({ post, mode, onMode, fitPane = false }: { post: PreviewPost; mode: PreviewMode; onMode: (m: PreviewMode) => void; /** The editor's pane beside the form, from lg: the frame fills the screen's height. */ fitPane?: boolean }) {
  // On a phone or a tablet, the phone view first: the desktop one would be tiny there.
  const [device, setDevice] = useState<Device>(() => (typeof window !== 'undefined' && window.innerWidth < 1024 ? 'phone' : 'desktop'));
  const title = post.title.trim() || 'Tiêu đề bài viết';
  const cover = post.coverUrl.trim() || null;
  // The panel beside the form is narrow on a laptop: the article can be read at near its own size (UX audit, 17/10/2026).
  const [zoomed, setZoomed] = useState(false);
  const article = (
    <article className="mx-auto w-full max-w-4xl px-4 py-10 md:px-6 md:py-14">
      <ArticleView post={{ category: post.category, title, publishedAt: post.publishedAt, authorName: post.authorName, coverUrl: cover, body: post.body || '_Chưa có nội dung._' }} />
    </article>
  );

  return (
    <div className="space-y-3" data-testid="post-preview">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="Kiểu xem trước" className="flex gap-1 rounded-xl bg-slate-200/70 p-1 dark:bg-navy-800">
          {([
            ['article', 'Bài viết'],
            ['card', 'Thẻ tin'],
            ['share', 'Chia sẻ liên kết'],
          ] as const).map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={mode === k} onClick={() => onMode(k)} className={segment(mode === k)}>
              {label}
            </button>
          ))}
        </div>
        {mode === 'article' && <DeviceSwitch value={device} onChange={setDevice} />}
        {mode === 'article' && (
          <button type="button" onClick={() => setZoomed(true)} className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-white px-3 text-sm font-bold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:bg-navy-900 dark:text-slate-200 dark:hover:bg-navy-700 dark:focus-visible:ring-brand-400" data-testid="preview-zoom">
            <Maximize2 size={15} aria-hidden /> Phóng to
          </button>
        )}
      </div>

      {mode === 'article' && (
        // The site's own screen (Plan CT): a computer's at 1440 px and 16:9, a phone's 9:16; from lg it fits the pane's
        // height too (the pane is as tall as the screen allows), and the article scrolls inside, as on that screen.
        <DeviceFrame key={device} device={device} desktopWidth={ARTICLE_DESKTOP} reserve={fitPane ? 300 : undefined} testId="preview-screen">
          {(size) => <PortalFrame width={size.width} height={size.height}>{article}</PortalFrame>}
        </DeviceFrame>
      )}

      {/* Over the whole screen (Plan CT), in the browser's own dialog: the top layer, so no pane can hold it in. */}
      <FullScreenPreview open={zoomed} onClose={() => setZoomed(false)} title="Xem trước bài viết" device={device} onDevice={setDevice} desktopWidth={ARTICLE_DESKTOP} testId="preview-full">
        {(size) => <PortalFrame key={`zoom-${device}`} width={size.width} height={size.height}>{article}</PortalFrame>}
      </FullScreenPreview>

      {mode === 'card' && (
        <div className="rounded-xl bg-slate-50 p-6 dark:bg-navy-950">
          {/* Not a link here: the card is only shown. */}
          <div className="pointer-events-none mx-auto max-w-sm" aria-hidden>
            <PostCard post={{ slug: post.slug, title, excerpt: post.excerpt, coverUrl: cover, category: post.category, publishedAt: post.publishedAt, authorName: post.authorName }} />
          </div>
          <p className="mt-4 text-center text-xs text-slate-500 dark:text-slate-400">Bài hiện thế này trong trang Tin tức và ở trang chủ.</p>
        </div>
      )}

      {mode === 'share' && (
        <div className="rounded-xl bg-slate-50 p-6 dark:bg-navy-950">
          <div className="mx-auto max-w-md overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-navy-700 dark:bg-navy-800" data-testid="share-card">
            <img src={cover ?? SHARE_FALLBACK.image} alt="" className="aspect-[1.91/1] w-full object-cover" />
            <div className="space-y-0.5 bg-slate-100 px-3 py-2.5 dark:bg-navy-900">
              <p className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">hbac.io.vn</p>
              <p className="line-clamp-2 text-sm font-bold text-slate-800 dark:text-slate-100">{title} | HBAC</p>
              <p className="line-clamp-1 text-xs text-slate-500 dark:text-slate-400">{post.excerpt.trim() || SHARE_FALLBACK.description}</p>
            </div>
          </div>
          <p className="mt-4 text-center text-xs text-slate-500 dark:text-slate-400">Khung hiện ra khi dán liên kết bài lên Facebook, Zalo. Không có tóm tắt thì dùng mô tả chung của CLB.</p>
        </div>
      )}
    </div>
  );
}
