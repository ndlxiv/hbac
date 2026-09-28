import { friendlyError, type SheetCheck } from '@hbac/contract';
import { AlertTriangle, CheckCircle2, Copy, ExternalLink, FileKey, Loader2, Sheet, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import * as ui from '../../components/ui/styles';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useGoogleKeyAction, useGoogleSettings, useTestGoogleSheet } from '../../services/mail-queries';

const CONSOLE = {
  api: 'https://console.cloud.google.com/apis/library/sheets.googleapis.com',
  accounts: 'https://console.cloud.google.com/iam-admin/serviceaccounts',
};
const when = (iso: string) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' });

function Step({ n, title, done, children }: { n: number; title: string; done?: boolean; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${done ? 'bg-emerald-500 text-white' : 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300'}`}>
        {done ? <CheckCircle2 size={15} /> : n}
      </span>
      <div className="min-w-0 flex-1 space-y-2 pb-1">
        <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{title}</p>
        {children}
      </div>
    </li>
  );
}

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
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…" aria-label="Link Google Sheet để thử" className={`${ui.field} text-sm`} disabled={disabled} />
        <button type="button" onClick={() => void run()} disabled={disabled || !url.trim() || test.isPending} className={`${ui.button.secondary} shrink-0`}>
          {test.isPending ? <Loader2 size={16} className="animate-spin" /> : <Sheet size={16} />} Đọc thử
        </button>
      </div>
      {result && (
        <div className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200" data-testid="google-test-result">
          <p>Đọc được <strong>{result.title}</strong>: {result.answers} dòng, {result.columns.length} cột{result.emailColumn ? <>, cột email <strong>{result.emailColumn}</strong></> : ''}.</p>
          <p className="mt-1 flex flex-wrap gap-1">{result.columns.map((c) => <span key={c} className="rounded bg-white/70 px-1.5 py-0.5 text-xs dark:bg-navy-800">{c}</span>)}</p>
        </div>
      )}
    </div>
  );
}

/** Cài đặt → Google (Plan AF): the service account the system reads Google Sheets with. */
export function GooglePanel() {
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const { data: g, isPending } = useGoogleSettings();
  const action = useGoogleKeyAction();
  const [replacing, setReplacing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  if (isPending || !g) return <Loader2 size={22} className="mx-auto my-10 animate-spin text-brand-500" />;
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
    <section className={`${ui.card} space-y-5`} data-testid="google-panel">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">Kết nối Google Sheets</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">Để Gửi mail đọc danh sách và câu trả lời Google Form từ Google Sheet.</p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${connected ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-navy-700 dark:text-slate-300'}`} data-testid="google-status">
          {connected ? 'Đã kết nối' : 'Chưa kết nối'}
        </span>
      </div>

      {!g.canStore && (
        <p className="flex gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" /> Hệ thống chưa có CONFIG_ENCRYPTION_KEY nên chưa lưu được khoá.
        </p>
      )}

      {connected && (
        <div className="space-y-2 rounded-xl bg-slate-50 px-4 py-3 text-sm dark:bg-navy-900">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Tài khoản</p>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 break-all rounded-lg bg-white px-2 py-1.5 text-xs dark:bg-navy-800" data-testid="google-email">{g.serviceEmail}</code>
            <button type="button" className={`${ui.iconButton} shrink-0`} aria-label="Chép email" title="Chép email"
              onClick={() => void navigator.clipboard?.writeText(g.serviceEmail).then(() => toast.success('Đã chép email'))}>
              <Copy size={14} />
            </button>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {g.source === 'web'
              ? `Cài trên web${g.updatedBy ? ` bởi ${g.updatedBy}` : ''}${g.updatedAt ? `, ${when(g.updatedAt)}` : ''}.`
              : 'Đang dùng khoá cài bằng lệnh (secret của Worker). Tải khoá lên đây để quản lý trên web.'}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {!replacing && <button type="button" onClick={() => setReplacing(true)} className={ui.button.secondarySm}><FileKey size={14} /> {g.source === 'web' ? 'Thay khoá' : 'Tải khoá lên web'}</button>}
            {g.source === 'web' && (
              <button type="button" onClick={() => void remove()} disabled={action.isPending} className={`${ui.button.secondarySm} text-rose-600 dark:text-rose-400`}><Trash2 size={14} /> Gỡ kết nối</button>
            )}
          </div>
        </div>
      )}

      <ol className="space-y-4">
        {showUpload && (
          <>
            <Step n={1} title="Tạo tài khoản dịch vụ trên Google Cloud">
              <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
                <li>Bật <a href={CONSOLE.api} target="_blank" rel="noreferrer" className="font-medium text-brand-600 underline dark:text-brand-400">Google Sheets API <ExternalLink size={12} className="inline" /></a> cho project.</li>
                <li>Vào <a href={CONSOLE.accounts} target="_blank" rel="noreferrer" className="font-medium text-brand-600 underline dark:text-brand-400">Service accounts <ExternalLink size={12} className="inline" /></a> → Create service account (không cần cấp vai trò).</li>
                <li>Mở tài khoản vừa tạo → Keys → Add key → Create new key → JSON: máy tải về một file .json.</li>
              </ul>
            </Step>
            <Step n={2} title="Tải file khoá .json lên">
              <button type="button" onClick={() => file.current?.click()} disabled={!g.canStore || action.isPending}
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => { e.preventDefault(); setDragging(false); void upload(e.dataTransfer.files?.[0]); }}
                className={`flex w-full flex-col items-center gap-1 rounded-xl border-2 border-dashed px-4 py-6 text-sm transition-colors disabled:opacity-60 ${dragging ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/10' : 'border-slate-200 text-slate-500 hover:border-brand-400 hover:text-brand-600 dark:border-navy-600 dark:text-slate-400'}`}>
                {action.isPending ? <Loader2 size={20} className="animate-spin" /> : <Upload size={20} />}
                {action.isPending ? 'Đang kiểm tra với Google…' : 'Chọn hoặc kéo thả file .json'}
              </button>
              <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => void upload(e.target.files?.[0])} data-testid="google-key-input" />
              <p className="text-xs text-slate-500 dark:text-slate-400">Khoá được mã hoá khi lưu và không hiện lại ở đâu. Tải lên xong thì xoá file trên máy.</p>
              {replacing && <button type="button" onClick={() => setReplacing(false)} className="-my-2 py-2 text-xs font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400">Giữ khoá hiện tại</button>}
            </Step>
          </>
        )}
        <Step n={showUpload ? 3 : 1} title="Chia sẻ từng Google Sheet cho tài khoản này (quyền Người xem)" done={connected}>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {connected ? <>Trong Sheet: Chia sẻ → dán <strong className="break-all">{g.serviceEmail}</strong> → Người xem.</> : 'Email của tài khoản hiện ở đây sau khi tải khoá lên.'}
          </p>
        </Step>
        <Step n={showUpload ? 4 : 2} title="Đọc thử một Sheet">
          <SheetTest disabled={!connected} />
        </Step>
      </ol>
    </section>
  );
}
