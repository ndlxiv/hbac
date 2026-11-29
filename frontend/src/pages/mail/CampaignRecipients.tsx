import { RECIPIENTS_PAGE, friendlyError, type CampaignDetail, type CampaignSummary, type RecipientStatus, type RecipientsResult, RECIPIENT_STATUS_LABEL } from '@hbac/contract';
import { Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ClipboardPaste, Eye, FileUp, Loader2, RotateCcw, Search, Sheet, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { SelectBox } from '../../components/ui/SelectBox';
import { SelectionHeader } from '../../components/ui/SelectionHeader';
import { SelectToggle } from '../../components/ui/SelectToggle';
import { Tabs } from '../../components/ui/Tabs';
import { pageItems } from '../../lib/pagination';
import * as ui from '../../components/ui/styles';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useSelection } from '../../hooks/use-selection';
import { allIn, someIn } from '../../lib/selection';
import { retryable, retryWhy } from './recipient-bulk';
import { retriedMessage } from './campaign-list';
import { useCampaignAction, useCampaignRecipients, useGoogleStatus, useSetCampaignRecipients, useSetCampaignRecipientsFromSheet } from '../../services/mail-queries';
import { Select } from '../../components/ui/Select';

type Source = 'paste' | 'csv' | 'sheet';

type ListFrom = { kind: 'text'; text: string } | { kind: 'sheet'; url: string };

/**
 * Loading a list. It lives above the list's form, which unmounts once a list is loaded (Plan BF),
 * so what the load said (the rows left out, the other email columns) stays on screen (Plan CA).
 */
function useListLoader(id: number, onLoaded: () => void) {
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const setList = useSetCampaignRecipients();
  const fromSheet = useSetCampaignRecipientsFromSheet();
  // What the list was last loaded from, so another email column can be picked without pasting again.
  const [last, setLast] = useState<ListFrom | null>(null);
  const [result, setResult] = useState<RecipientsResult | null>(null);
  const load = async (from: ListFrom, emailColumn?: string): Promise<boolean> => {
    try {
      const r = from.kind === 'text'
        ? await setList.mutateAsync({ id, text: from.text, emailColumn })
        : await fromSheet.mutateAsync({ id, url: from.url, emailColumn });
      setResult(r);
      setLast(from);
      onLoaded();
      toast.success(r.skipped.length ? `Đã nạp ${r.total}, bỏ qua ${r.skipped.length}` : `Đã nạp ${r.total} người nhận`);
      return true;
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
      return false;
    }
  };
  return { load, last, result, busy: setList.isPending || fromSheet.isPending };
}

/** What the last load said: the email column, which can still be changed, and the rows left out with why. */
function ListReport({ c, loader }: { c: CampaignDetail; loader: ReturnType<typeof useListLoader> }) {
  const { result, last, busy, load } = loader;
  if (!result && !last) return null;
  return (
    <div className="space-y-2" data-testid="list-report">
      {c.columns.length > 1 && last && (
        <label className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          Cột email
          <Select value={c.emailColumn} onChange={(e) => void load(last, e.target.value)} disabled={busy} className={`${ui.fieldBox} w-48 pr-8 text-xs`}>
            {c.columns.map((col) => <option key={col} value={col}>{col}</option>)}
          </Select>
        </label>
      )}
      {result && result.skipped.length > 0 && (
        <details open className="text-xs text-amber-700 dark:text-amber-300" data-testid="skipped-rows">
          <summary className="cursor-pointer font-semibold">Bỏ qua {result.skipped.length} dòng</summary>
          <ul className="mt-1 max-h-32 space-y-0.5 overflow-y-auto">{result.skipped.map((x) => <li key={x.row}>Dòng {x.row}: {x.reason}</li>)}</ul>
        </details>
      )}
      {/* Kept, since one may be real: said so it can be checked before anything goes out. */}
      {result?.typos && result.typos.length > 0 && (
        <details open className="text-xs text-amber-700 dark:text-amber-300" data-testid="typo-rows">
          <summary className="cursor-pointer font-semibold">{result.typos.length} địa chỉ có thể gõ nhầm (vẫn giữ trong danh sách)</summary>
          <ul className="mt-1 max-h-32 space-y-0.5 overflow-y-auto">{result.typos.map((x) => <li key={x.row} className="break-all">Dòng {x.row}: {x.email}, có phải {x.suggest}?</li>)}</ul>
        </details>
      )}
    </div>
  );
}

/** Where a draft's list comes from: pasted, a CSV file, or a Google Sheet. Folds away once a list is loaded. */
function ListInput({ c, loader, startOpen = false }: { c: CampaignDetail; loader: ReturnType<typeof useListLoader>; startOpen?: boolean }) {
  const { data: google } = useGoogleStatus();
  const [open, setOpen] = useState(c.total === 0 || startOpen);
  const [source, setSource] = useState<Source>('paste');
  const [listText, setListText] = useState('');
  const [emptyList, setEmptyList] = useState(false);
  const [sheetUrl, setSheetUrl] = useState('');
  const csv = useRef<HTMLInputElement>(null);
  const busy = loader.busy;

  const load = async (from: ListFrom) => {
    if (await loader.load(from)) setOpen(false);
  };
  const readFile = async (f: File | undefined) => {
    if (!f) return;
    const text = await f.text();
    setListText(text);
    await load({ kind: 'text', text });
    if (csv.current) csv.current.value = '';
  };

  const sources: Array<[Source, string, typeof ClipboardPaste, string]> = [
    // Short words at every width: the bar sits in a column and its longer labels were cut at its edge.
    ['paste', 'Dán', ClipboardPaste, 'Dán'],
    ['csv', 'File CSV', FileUp, 'CSV'],
    ...(google?.configured ? ([['sheet', 'Google Sheet', Sheet, 'Sheet']] as Array<[Source, string, typeof Sheet, string]>) : []),
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600 dark:text-slate-300" data-testid="recipient-count">
          {c.total ? <><strong>{c.total}</strong> người nhận, cột email <strong>{c.emailColumn}</strong></> : 'Chưa có người nhận.'}
        </p>
        {c.total > 0 && !open && (
          <button type="button" onClick={() => setOpen(true)} className={ui.button.secondarySm}>Thay danh sách</button>
        )}
      </div>

      {open && (
        <div className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-navy-600">
          <Tabs
            label="Nguồn danh sách"
            value={source}
            onChange={setSource}
            stretch
            items={sources.map(([key, label, icon, short]) => ({ key, label, short, icon }))}
          />

          {source === 'paste' && (
            <>
              <textarea value={listText} onChange={(e) => { setListText(e.target.value); setEmptyList(false); }} rows={5} aria-label="Danh sách người nhận"
                aria-invalid={emptyList || undefined} aria-describedby={emptyList ? 'list-empty' : undefined}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); void readFile(e.dataTransfer.files?.[0]); }}
                placeholder={'Dán từ Excel hoặc Google Sheets, dòng đầu là tên cột.\nHọ tên\tEmail\tĐội'}
                className={`${ui.field} font-mono text-xs`} />
              {/* The button says what is missing rather than staying grey (GOV.UK: avoid disabled buttons). */}
              {emptyList && <p id="list-empty" role="alert" className="text-sm font-medium text-rose-700 dark:text-rose-300">Dán danh sách vào ô trên trước (dòng đầu là tên cột).</p>}
              <button type="button" onClick={() => (listText.trim() ? void load({ kind: 'text', text: listText }) : setEmptyList(true))} disabled={busy} className={ui.button.primary}>
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Users size={16} />} Nạp danh sách
              </button>
            </>
          )}
          {source === 'csv' && (
            <button type="button" onClick={() => csv.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); void readFile(e.dataTransfer.files?.[0]); }}
              className="flex w-full flex-col items-center gap-1 rounded-xl border-2 border-dashed border-slate-200 px-4 py-6 text-sm text-slate-500 hover:border-brand-400 hover:text-brand-600 dark:border-navy-600 dark:text-slate-400">
              {busy ? <Loader2 size={20} className="animate-spin" /> : <FileUp size={20} />}
              Chọn hoặc kéo thả file CSV
            </button>
          )}
          <input ref={csv} type="file" accept=".csv,text/csv,text/plain" hidden onChange={(e) => void readFile(e.target.files?.[0])} />
          {source === 'sheet' && (
            <div className="flex flex-col gap-2 sm:flex-row">
              <input value={sheetUrl} onChange={(e) => setSheetUrl(e.target.value)} placeholder="Liên kết Google Sheet (đã chia sẻ cho hệ thống)" aria-label="Link Google Sheet" className={`${ui.field} text-xs`} />
              <button type="button" onClick={() => void load({ kind: 'sheet', url: sheetUrl.trim() })} disabled={!sheetUrl.trim() || busy} className={`${ui.button.secondary} shrink-0`}>
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Sheet size={16} />} Lấy từ Sheet
              </button>
            </div>
          )}
          {c.total > 0 && (
            <button type="button" onClick={() => setOpen(false)} className="-my-2 py-2 text-xs font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400">Giữ danh sách hiện tại</button>
          )}
        </div>
      )}

      <ListReport c={c} loader={loader} />
    </div>
  );
}

const STATUS: Record<RecipientStatus, { label: string; cls: string }> = {
  held: { label: RECIPIENT_STATUS_LABEL.held, cls: 'bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-300' },
  pending: { label: RECIPIENT_STATUS_LABEL.pending, cls: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300' },
  sent: { label: RECIPIENT_STATUS_LABEL.sent, cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  failed: { label: RECIPIENT_STATUS_LABEL.failed, cls: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' },
};
const FILTERS: Array<[RecipientStatus | '', string]> = [['', 'Tất cả'], ['pending', 'Chờ gửi'], ['sent', 'Đã gửi'], ['failed', 'Lỗi'], ['held', 'Chưa gửi']];
const time = (iso: string) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });

const step =
  'grid h-11 min-w-11 place-items-center rounded-lg px-2 text-sm font-semibold tabular-nums transition-colors sm:h-9 sm:min-w-9 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400';
const plain = 'text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-navy-700';

/**
 * The recipients' pages, drawn as the shared PageBar (Plan BK) but paged by the server: 50 a page
 * (RECIPIENTS_PAGE) read with an offset, so there is no rows-per-page choice here.
 */
function RecipientPages({ offset, total, onOffset }: { offset: number; total: number; onOffset: (offset: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / RECIPIENTS_PAGE));
  const page = Math.min(pages, Math.floor(offset / RECIPIENTS_PAGE) + 1);
  const go = (p: number) => onOffset((Math.min(Math.max(1, p), pages) - 1) * RECIPIENTS_PAGE);
  // One page has no bar (Plan BX), and what is shown is read to screen readers only, as on the shared bar.
  if (pages <= 1) return null;
  return (
    <div className="relative flex items-center justify-center text-[13px] sm:justify-end">
      <span aria-live="polite" className="sr-only">
        {`Hiện ${offset + 1} đến ${Math.min(offset + RECIPIENTS_PAGE, total)} trên ${total} người`}
      </span>
      <nav aria-label="Phân trang người nhận" className="flex items-center gap-1">
        <button type="button" onClick={() => go(page - 1)} disabled={page <= 1} aria-label="Trang trước" className={`${step} ${plain}`}>
          <ChevronLeft size={16} aria-hidden />
        </button>
        <span className="px-1 text-sm font-semibold tabular-nums text-slate-700 sm:hidden dark:text-slate-200">
          {page}/{pages}
        </span>
        <span className="hidden items-center gap-1 sm:flex">
          {pageItems(page, pages, 1).map((it, i) =>
            it === 'gap' ? (
              <span key={`gap-${i}`} aria-hidden className="px-1 text-slate-500 dark:text-slate-400">…</span>
            ) : (
              <button
                key={it}
                type="button"
                onClick={() => go(it)}
                aria-current={it === page ? 'page' : undefined}
                aria-label={`Trang ${it}`}
                className={`${step} ${it === page ? 'bg-brand-50 text-brand-800 ring-1 ring-brand-200 dark:bg-brand-500/15 dark:text-brand-200 dark:ring-brand-500/40' : plain}`}
              >
                {it}
              </button>
            ),
          )}
        </span>
        <button type="button" onClick={() => go(page + 1)} disabled={page >= pages} aria-label="Trang sau" className={`${step} ${plain}`}>
          <ChevronRight size={16} aria-hidden />
        </button>
      </nav>
    </div>
  );
}

/** Everyone on the list: search, filter by what happened, open one in the preview. */
function RecipientTable({ c, poll, previewId, onPreview }: { c: CampaignDetail; poll: number | false; previewId: number | null; onPreview: (id: number) => void }) {
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<RecipientStatus | ''>(c.status === 'draft' ? '' : c.failed > 0 ? 'failed' : '');
  const [offset, setOffset] = useState(0);
  // The server is asked once typing pauses, not on every key.
  useEffect(() => {
    const t = window.setTimeout(() => { setQ(typed.trim()); setOffset(0); }, 250);
    return () => window.clearTimeout(t);
  }, [typed]);
  const { data, isFetching } = useCampaignRecipients(c.id, { q, status, offset }, poll);
  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  // Chọn (Plan BW): send again to the failed ones on this page, exactly those named.
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const action = useCampaignAction();
  const selection = useSelection<number>();
  const failedIds = items.filter(retryable).map((r) => r.id);
  const failedKey = failedIds.join(',');
  useEffect(() => {
    selection.keepOnly(failedKey ? failedKey.split(',').map(Number) : []);
  }, [failedKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const retryChosen = async () => {
    const ids = [...selection.selected];
    try {
      const after = await action.mutateAsync({ id: c.id, action: 'retry', recipientIds: ids });
      toast.success(retriedMessage(after as CampaignSummary, ids.length));
      selection.exit();
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };
  // A new page starts at the list's top; a list of several pages keeps its full height, so the bar
  // under it does not move up on a short last page.
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = 0;
  }, [offset]);

  return (
    <div className="space-y-2" data-testid="recipient-table">
      {selection.active ? (
        <SelectionHeader
          className="rounded-xl border border-slate-100 px-3 py-2 dark:border-navy-700"
          count={selection.count}
          noun="người nhận"
          total={failedIds.length}
          checked={allIn(selection.selected, failedIds)}
          some={someIn(selection.selected, failedIds)}
          onToggleAll={() => selection.toggleEvery(failedIds)}
          busy={action.isPending}
          hint="Chọn người gửi lỗi"
          onCancel={selection.exit}
          primary={{ label: `Gửi lại ${selection.count} người`, short: 'Gửi lại', icon: RotateCcw, onClick: () => void retryChosen() }}
        />
      ) : (
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
          <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Tìm email, tên…" aria-label="Tìm người nhận" className={`${ui.field} pl-9 text-sm`} />
        </div>
        {c.status !== 'draft' && (
          <Select value={status} onChange={(e) => { setStatus(e.target.value as RecipientStatus | ''); setOffset(0); }} aria-label="Lọc theo trạng thái" className={`${ui.fieldBox} pr-8 text-sm sm:w-36`}>
            {FILTERS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </Select>
        )}
        {failedIds.length > 0 && <SelectToggle quiet active={false} onEnter={selection.enter} onExit={selection.exit} label="Chọn người gửi lỗi để gửi lại" />}
      </div>
      )}
      <ul ref={listRef} className={`max-h-96 ${total > RECIPIENTS_PAGE ? 'min-h-96' : ''} divide-y divide-slate-100 overflow-y-auto overscroll-contain rounded-xl border border-slate-100 dark:divide-navy-700 dark:border-navy-700 ${isFetching && !data ? 'opacity-60' : ''}`}>
        {items.length === 0 ? (
          <li className="px-3 py-6 text-center text-sm text-slate-500 dark:text-slate-400">{data ? 'Không có ai.' : <Loader2 size={18} className="mx-auto animate-spin" />}</li>
        ) : items.map((r) => selection.active ? (
          // While choosing the tick is the one control; a row that cannot be ticked says why, readable.
          <li key={r.id} onClick={retryable(r) ? () => selection.toggle(r.id) : undefined} data-testid="recipient-row"
            className={`flex items-center gap-3 px-3 py-2 ${retryable(r) ? 'cursor-pointer hover:bg-slate-50 dark:hover:bg-navy-700/50' : 'cursor-not-allowed'} ${selection.has(r.id) ? 'bg-brand-50 [&_.text-slate-500]:text-slate-600 dark:bg-brand-500/10 dark:[&_.text-slate-500]:text-slate-400' : ''}`}>
            {retryable(r) ? <SelectBox compact checked={selection.has(r.id)} onChange={() => selection.toggle(r.id)} label={`Chọn ${r.name || r.email}`} /> : <span className="w-10 shrink-0" aria-hidden />}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-slate-800 dark:text-slate-100">{r.name || r.email}</span>
              {r.name && <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{r.email}</span>}
              {r.error && <span className="block text-xs text-rose-700 dark:text-rose-300">{r.error}</span>}
              {!retryable(r) && <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">{retryWhy(r)}</span>}
            </span>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${STATUS[r.status].cls}`}>{STATUS[r.status].label}</span>
          </li>
        ) : (
          <li key={r.id}>
            <button type="button" onClick={() => onPreview(r.id)} aria-current={previewId === r.id}
              className={`flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-slate-50 dark:hover:bg-navy-700/50 ${previewId === r.id ? 'bg-brand-50/60 dark:bg-brand-500/10' : ''}`}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-slate-800 dark:text-slate-100">{r.name || r.email}</span>
                {r.name && <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{r.email}</span>}
                {r.error && <span className="block text-xs text-rose-600 dark:text-rose-400">{r.error}</span>}
              </span>
              {r.sentAt && <span className="hidden text-xs tabular-nums text-slate-500 dark:text-slate-400 sm:inline">{time(r.sentAt)}{r.account ? `, tài khoản số ${r.account}` : ''}</span>}
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${STATUS[r.status].cls}`}>{STATUS[r.status].label}</span>
              <Eye size={15} className={previewId === r.id ? 'text-brand-700' : 'text-slate-300 dark:text-slate-600'} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <RecipientPages offset={offset} total={total} onOffset={setOffset} />
    </div>
  );
}

/**
 * Step 1 of a campaign: the list (Plan AD). Once loaded, a draft's list folds
 * into its one-line summary (Plan AW); the table opens on request. While it
 * sends, and after, the table stays open: it is where progress is read.
 */
export function CampaignRecipients({ c, poll, previewId, onPreview, onLoaded, id }: {
  c: CampaignDetail; poll: number | false; previewId: number | null; onPreview: (id: number) => void; onLoaded: () => void; id?: string;
}) {
  // The wish to see a draft's list. Once it sends the table is always open: it is where progress is read
  // (Plan CA: this state only read the status when first mounted, so the table stayed shut after Gửi).
  const [wantList, setWantList] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const draft = c.status === 'draft';
  const showList = wantList || !draft;
  const loader = useListLoader(c.id, () => { setWantList(false); setReplacing(false); onLoaded(); });
  // A draft with its list loaded is one line, as drawn (Plan BF): how many, which column, and the
  // two things one may want next, with what the load left out.
  if (draft && c.total > 0 && !replacing) {
    const link = '-my-2 py-2 text-sm font-bold text-brand-700 hover:underline dark:text-brand-300';
    return (
      <section id={id} className={`${ui.card} scroll-mt-4 space-y-3 !py-3`}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-emerald-700 text-white"><Check size={14} aria-hidden /></span>
          <p className="min-w-0 flex-1 basis-48 text-sm text-slate-800 dark:text-slate-100" data-testid="recipient-count">
            <strong>{c.total} người nhận</strong><span className="text-slate-500 dark:text-slate-400">, cột email "{c.emailColumn}"</span>
          </p>
          <button type="button" onClick={() => setWantList((v) => !v)} aria-expanded={showList} className={link}>{showList ? 'Thu gọn' : 'Xem danh sách'}</button>
          {!c.scheduledAt && <button type="button" onClick={() => setReplacing(true)} className={link}>Thay danh sách</button>}
        </div>
        <ListReport c={c} loader={loader} />
        {showList && <RecipientTable key="draft" c={c} poll={poll} previewId={previewId} onPreview={onPreview} />}
      </section>
    );
  }
  return (
    <section id={id} className={`${ui.card} scroll-mt-4 space-y-3`}>
      <p className={`flex items-center gap-1.5 ${ui.sectionTitle}`}><Users size={13} /> 1. Người nhận</p>
      {draft ? <ListInput c={c} startOpen={replacing} loader={loader} /> : (
        <p className="text-sm text-slate-600 dark:text-slate-300" data-testid="recipient-count"><strong>{c.total}</strong> người nhận, cột email <strong>{c.emailColumn}</strong></p>
      )}
      {c.total > 0 && draft && (
        <button type="button" onClick={() => setWantList((v) => !v)} aria-expanded={showList} className="-my-1 inline-flex items-center gap-1 py-1 text-xs font-bold text-brand-700 hover:underline dark:text-brand-300">
          {showList ? <ChevronUp size={14} /> : <ChevronDown size={14} />} {showList ? 'Thu gọn danh sách' : `Xem danh sách (${c.total})`}
        </button>
      )}
      {c.total > 0 && showList && <RecipientTable key={draft ? 'draft' : 'sent'} c={c} poll={poll} previewId={previewId} onPreview={onPreview} />}
    </section>
  );
}
