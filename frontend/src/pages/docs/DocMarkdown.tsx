import { Children, isValidElement, memo, useMemo, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkDirective from 'remark-directive';
import type { Root } from 'mdast';
import { DocCode } from './DocCode';
import { copyToClipboard } from '../../lib/format';
import { useToast } from '../../contexts/toast';
import { headingId, uniqueId } from './doc-outline';

const CALLOUT = {
  note: { label: 'Ghi chú', tone: 'border-sky-500 bg-sky-50 dark:bg-sky-500/10' },
  warning: { label: 'Cảnh báo', tone: 'border-amber-500 bg-amber-50 dark:bg-amber-500/10' },
  tip: { label: 'Mẹo', tone: 'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/10' },
} as const;

function remarkCallouts() {
  return (tree: Root) => {
    const walk = (node: Root | Root['children'][number]) => {
      if (node.type === 'containerDirective' && Object.hasOwn(CALLOUT, node.name)) {
        node.data = { ...node.data, hName: 'aside', hProperties: { 'data-callout': node.name } };
      }
      if ('children' in node) for (const child of node.children) walk(child as Root['children'][number]);
    };
    walk(tree);
  };
}

/** The text inside rendered children, for a heading's anchor. */
function textOf(node: ReactNode): string {
  return Children.toArray(node)
    .map((c) => (typeof c === 'string' || typeof c === 'number' ? String(c) : isValidElement<{ children?: ReactNode }>(c) ? textOf(c.props.children) : ''))
    .join('');
}

/**
 * A document's body: Markdown with tables and checklists (GFM), raw HTML off
 * (react-markdown's default), unsafe link schemes dropped. `##` and `###` get
 * the anchors the table of contents points at.
 *
 * Parsed once per body (Plan CB): the page around it renders again as the outline follows the
 * reader, and every one of those used to parse the whole document again and, since its heading
 * components were new each time, rebuild every heading. A long document blocked the page for
 * about half a second on a phone at each heading scrolled past.
 */
export const DocMarkdown = memo(function DocMarkdown({ body }: { body: string }) {
  const toast = useToast();
  const content: ReactNode = useMemo(() => {
    const copy = async (value: string) => {
      if (await copyToClipboard(value)) toast.success('Đã sao chép');
      else toast.error('Không sao chép được');
    };
    // Fresh per body: headings render in document order, like outline() reads them.
    const seen = new Map<string, number>();
    const heading = (Tag: 'h2' | 'h3') =>
      function Heading({ children }: { children?: ReactNode }) {
        const id = uniqueId(headingId(textOf(children)), seen);
        return (
          <Tag id={id} className="scroll-mt-24">
            {children}{' '}
            <button type="button" className="text-sm text-brand-700 dark:text-brand-300"
              aria-label={`Sao chép liên kết mục ${textOf(children)}`}
              onClick={() => void copy(new URL(`#${id}`, window.location.href).href)}>#</button>
          </Tag>
        );
      };
    return (
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkDirective, remarkCallouts]}
        components={{
          h2: heading('h2'),
          h3: heading('h3'),
          aside: ({ node, children }) => {
            const kind = String(node?.properties.dataCallout ?? node?.properties['data-callout'] ?? '');
            const note = Object.hasOwn(CALLOUT, kind) ? CALLOUT[kind as keyof typeof CALLOUT] : null;
            return note ? (
              <aside className={`space-y-2 rounded-lg border-l-4 p-4 ${note.tone}`} aria-label={note.label}>
                <p className="font-bold">{note.label}</p>
                {children}
              </aside>
            ) : <aside>{children}</aside>;
          },
          pre: ({ node, children }) => {
            const code = textOf(children);
            const first = node?.children[0];
            const language = first?.type === 'element'
              ? String(first.properties.className ?? '').match(/language-([a-z0-9]+)/i)?.[1]?.toLowerCase() ?? ''
              : '';
            return (
              <div>
                <button type="button" className="mb-1 text-sm font-semibold text-brand-700 dark:text-brand-300"
                  onClick={() => void copy(code)}>Chép mã</button>
                <DocCode code={code} language={language} />
              </div>
            );
          },
          a: ({ href, children }) =>
            href?.startsWith('#') || href?.startsWith('/') ? (
              <a href={href}>{children}</a>
            ) : (
              <a href={href} target="_blank" rel="noreferrer noopener">
                {children}
              </a>
            ),
          // A checklist's box says what it shows: done or not (it cannot be ticked here).
          input: ({ type, checked, disabled }) =>
            type === 'checkbox' ? (
              <input type="checkbox" checked={Boolean(checked)} disabled={disabled} readOnly aria-label={checked ? 'Đã xong' : 'Chưa xong'} />
            ) : null,
          table: ({ children }) => (
            <div className="overflow-x-auto rounded-xl border border-slate-100 dark:border-navy-700">
              <table>{children}</table>
            </div>
          ),
        }}
      >
        {body}
      </ReactMarkdown>
    );
  }, [body, toast]);
  return (
    <div
      className="space-y-3 text-[15px] leading-relaxed text-slate-700 dark:text-slate-300 [&>*:first-child]:mt-0
        [&_a]:font-medium [&_a]:text-brand-700 [&_a]:underline [&_blockquote]:max-w-[68ch] [&_li]:max-w-[68ch] [&_p]:max-w-[68ch] dark:[&_a]:text-brand-400
        [&_blockquote]:border-l-4 [&_blockquote]:border-brand-200 [&_blockquote]:pl-4 [&_blockquote]:text-slate-500 dark:[&_blockquote]:border-brand-500/40 dark:[&_blockquote]:text-slate-400
        [&_code]:rounded [&_code]:bg-slate-100 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-sm dark:[&_code]:bg-navy-900
        [&_h1]:mt-6 [&_h1]:text-xl [&_h1]:font-bold [&_h1]:text-slate-900 dark:[&_h1]:text-white
        [&_h2]:mt-7 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-slate-900 dark:[&_h2]:text-white
        [&_h3]:mt-5 [&_h3]:font-bold [&_h3]:text-slate-900 dark:[&_h3]:text-white
        [&_hr]:my-6 [&_hr]:border-slate-100 dark:[&_hr]:border-navy-700
        [&_img]:rounded-xl
        [&_li]:ml-5 [&_li]:pl-1 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ul]:list-disc [&_ul]:space-y-1
        [&_li.task-list-item]:ml-0 [&_li.task-list-item]:list-none [&_li.task-list-item_input]:mr-2 [&_li.task-list-item_input]:align-[-3px]
        [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-slate-900 [&_pre]:p-4 [&_pre]:text-sm [&_pre]:text-slate-100
        [&_pre_code]:bg-transparent [&_pre_code]:p-0
        [&_table]:w-full [&_table]:text-sm [&_td]:border-t [&_td]:border-slate-100 [&_td]:px-3 [&_td]:py-2 dark:[&_td]:border-navy-700
        [&_th]:bg-slate-50 [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:font-semibold dark:[&_th]:bg-navy-900/60"
    >
      {content}
    </div>
  );
});
