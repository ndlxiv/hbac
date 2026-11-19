import { friendlyError, type SheetCheck } from '@hbac/contract';
import { AlertTriangle, CheckCircle2, Copy, ExternalLink, FileKey, Link2Off, Loader2, Sheet, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import * as ui from '../../components/ui/styles';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useGoogleKeyAction, useGoogleSettings, useTestGoogleSheet } from '../../services/mail-queries';
import { MoreMenu } from '../../components/ui/MoreMenu';
import { Spinner } from '../../components/ui/Spinner';
import { SettingsCard, SettingsRow } from './settings-ui';

const CONSOLE = {
  api: 'https://console.cloud.google.com/apis/library/sheets.googleapis.com',
  accounts: 'https://console.cloud.google.com/iam-admin/serviceaccounts',
};
const when = (iso: string) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' });
const LINK = 'font-semibold text-brand-700 underline dark:text-brand-300';

/** Reads one Sheet as the system will: title, answers, columns. */
function SheetTest({ disabled }: { disabled: boolean }) {
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const test = useTestGoogleSheet();
  const [url, setUrl] = useState('');
  const [result, setResult] = useState<SheetCheck | null>(null);
  const run = async () => {
    setResult(null);
    try {
      setResult(await test.mutateAsync(url.trim()));
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input id="google-sheet-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…" className={ui.field} disabled={disabled} />
        <button type="button" onClick={() => void run()} disabled={disabled || !url.trim() || test.isPending} className={`${ui.button.secondary} shrink-0`}>
          {test.isPending ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Sheet size={16} aria-hidden />} Đọc thử
        </button>
      </div>
      {result && (
        <div role="status" className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200" data-testid="google-test-result">
          <p>Đọc được <strong>{result.title}</strong>: {result.answers} dòng, {result.columns.length} cột{result.emailColumn ? <>, cột email <strong>{result.emailColumn}</strong></> : ''}.</p>
          <p className="mt-1 flex flex-wrap gap-1">{result.columns.map((c) => <span key={c} className="rounded bg-white/70 px-1.5 py-0.5 text-xs dark:bg-navy-800">{c}</span>)}</p>
        </div>
      )}
    </div>
  );
}

/** Cài đặt → Google (Plan AF, laid out as Plan BJ): the service account the system reads Google Sheets with. */
export function GooglePanel() {
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const { data: g, isPending } = useGoogleSettings();
  const action = useGoogleKeyAction();
  const [replacing, setReplacing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  if (isPending || !g) return <Spinner />;
  const connected = g.source !== 'none';
  const showUpload = !connected || replacing;

  const upload = async (f: File | undefined) => {
    if (!f) return;
    try {
      // Read here and sent once; the key is never shown back, not even to whoever uploaded it.
      await action.mutateAsync({ action: 'save', key: await f.text() });
      setReplacing(false);
      toast.success('Đã kết nối Google');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      if (file.current) file.current.value = '';
    }
  };
  const remove = async () => {
    const ok = await confirm(
      g.source === 'web' ? 'Form tự động và "Lấy từ Sheet" sẽ ngừng đọc được Google Sheet cho tới khi cài khoá mới.' : 'Không có khoá nào cài trên web để gỡ.',
      { title: 'Gỡ kết nối Google', danger: true, confirmText: 'Gỡ' },
    );
    if (!ok) return;
    try {
      await action.mutateAsync({ action: 'remove' });
      toast.success('Đã gỡ khoá trên web');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  return (
    <div className={ui.stack} data-testid="google-panel">
      <SettingsCard label="Tình trạng kết nối">
        <div className="flex items-start gap-3.5 px-4 py-4 sm:px-6 sm:py-5">
          <span
            aria-hidden
            className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
              connected
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                : 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
            }`}
          >
            {connected ? <CheckCircle2 size={20} /> : <AlertTriangle size={20} />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-bold text-slate-900 dark:text-slate-100" data-testid="google-status">
              {connected ? 'Đã kết nối Google' : 'Chưa kết nối'}
            </p>
            {connected ? (
              <>
                <div className="mt-1.5 flex items-center gap-1">
                  <code className="min-w-0 break-all rounded-lg bg-slate-100 px-2 py-1 text-xs text-slate-700 dark:bg-navy-900 dark:text-slate-200" data-testid="google-email">{g.serviceEmail}</code>
                  <button
                    type="button"
                    className={ui.iconButton}
                    aria-label="Chép email"
                    title="Chép email"
                    onClick={() => void navigator.clipboard?.writeText(g.serviceEmail).then(() => toast.success('Đã chép email'))}
                  >
                    <Copy size={14} aria-hidden />
                  </button>
                </div>
                <p className="mt-1 text-[13px] text-slate-600 dark:text-slate-300">Chia sẻ từng Google Sheet cho email này với quyền Người xem.</p>
                <p className="mt-1 text-[13px] text-slate-500 dark:text-slate-400">
                  {g.source === 'web'
                    ? `Cài trên web${g.updatedBy ? ` bởi ${g.updatedBy}` : ''}${g.updatedAt ? `, ${when(g.updatedAt)}` : ''}.`
                    : 'Đang dùng khoá cài bằng lệnh (secret của Worker). Tải khoá lên đây để quản lý trên web.'}
                </p>
              </>
            ) : (
              <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">Chưa đọc được danh sách và câu trả lời Google Form từ Google Sheet cho tới khi có khoá.</p>
            )}
          </div>
          {g.source === 'web' && (
            <MoreMenu label="Thao tác với kết nối Google" items={[{ label: 'Gỡ kết nối Google', icon: Link2Off, danger: true, disabled: action.isPending, onClick: () => void remove() }]} />
          )}
        </div>
      </SettingsCard>

      <SettingsCard label="Khoá và đọc thử">
        <SettingsRow label="Khoá tài khoản dịch vụ" hint="Khoá được mã hoá khi lưu và không hiện lại ở đâu. Tải lên xong thì xoá file trên máy." align="start">
          {showUpload ? (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => file.current?.click()}
                disabled={!g.canStore || action.isPending}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  void upload(e.dataTransfer.files?.[0]);
                }}
                className={`flex w-full flex-col items-center gap-1 rounded-xl border-2 border-dashed px-4 py-5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 disabled:cursor-not-allowed disabled:opacity-60 dark:focus-visible:ring-brand-400 ${
                  dragging
                    ? 'border-brand-600 bg-brand-50 text-brand-700 dark:border-brand-400 dark:bg-brand-500/10 dark:text-brand-300'
                    : 'border-slate-200 text-slate-600 hover:border-brand-600 hover:text-brand-700 dark:border-navy-600 dark:text-slate-300 dark:hover:border-brand-400 dark:hover:text-brand-300'
                }`}
              >
                {action.isPending ? <Loader2 size={20} className="animate-spin" aria-hidden /> : <Upload size={20} aria-hidden />}
                {action.isPending ? 'Đang kiểm tra với Google…' : 'Chọn hoặc kéo thả file .json'}
              </button>
              <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => void upload(e.target.files?.[0])} data-testid="google-key-input" />
              {!g.canStore && (
                <p className="flex gap-2 rounded-xl bg-amber-50 px-3 py-2 text-[13px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                  <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden /> Hệ thống chưa có CONFIG_ENCRYPTION_KEY nên chưa lưu được khoá.
                </p>
              )}
              {replacing && (
                <button type="button" onClick={() => setReplacing(false)} className="-my-2 py-2 text-[13px] font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white">
                  Giữ khoá hiện tại
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                <FileKey size={16} aria-hidden className="text-slate-500 dark:text-slate-400" />
                {g.source === 'web' ? 'Đã cài khoá trên web' : 'Đang dùng khoá của Worker'}
              </span>
              <button type="button" onClick={() => setReplacing(true)} className={ui.button.secondarySm}>
                <Upload size={14} aria-hidden /> {g.source === 'web' ? 'Thay khoá' : 'Tải khoá lên web'}
              </button>
            </div>
          )}
        </SettingsRow>

        <SettingsRow
          label="Thử đọc một Sheet"
          hint={connected ? 'Dán liên kết một Sheet đã chia sẻ cho tài khoản trên để xem hệ thống đọc được gì.' : 'Có khoá rồi mới đọc thử được.'}
          htmlFor="google-sheet-url"
          align="start"
        >
          <SheetTest disabled={!connected} />
        </SettingsRow>

        <details className="px-4 py-4 sm:px-6" open={!connected}>
          <summary className="-my-1 cursor-pointer py-1 text-sm font-semibold text-slate-900 dark:text-slate-100">Cách lấy khoá</summary>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-[13px] leading-5 text-slate-600 dark:text-slate-300">
            <li>
              Bật{' '}
              <a href={CONSOLE.api} target="_blank" rel="noreferrer" className={LINK}>
                Google Sheets API <ExternalLink size={12} className="inline" aria-hidden />
              </a>{' '}
              cho project trên Google Cloud.
            </li>
            <li>
              Vào{' '}
              <a href={CONSOLE.accounts} target="_blank" rel="noreferrer" className={LINK}>
                Service accounts <ExternalLink size={12} className="inline" aria-hidden />
              </a>{' '}
              → Create service account (không cần cấp vai trò).
            </li>
            <li>Mở tài khoản vừa tạo → Keys → Add key → Create new key → JSON: máy tải về một file .json, tải file đó lên ô trên.</li>
            <li>
              Trong từng Google Sheet: Chia sẻ → dán {connected ? <strong className="break-all">{g.serviceEmail}</strong> : 'email của tài khoản (hiện ở đây sau khi tải khoá lên)'} → Người xem.
            </li>
          </ol>
        </details>
      </SettingsCard>
    </div>
  );
}
