import { friendlyError, type ImportMembersResult, type Member } from '@hbac/contract';
import { Download, FileUp, Loader2, UserPlus } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import * as ui from '../../components/ui/styles';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { downloadCsv } from '../../lib/csv';
import { useMemberAdmin } from '../../services/queries';
import { CSV_HEADERS, CSV_TEMPLATE_ROWS, parseMemberCsv, type CsvResult } from './member-csv';
import { useModal } from '../../hooks/use-modal';

/**
 * Adding a list of new members from a CSV file (Plan AG): two columns, "Họ và
 * tên" and "Mail" (decided 29/09/2026). A preview first, rows left out with
 * their line and reason; then one batch on the server, which checks every row
 * again. No mail is sent here: the added people come back selected, and a
 * password-reset link (15 minutes) is sent when they are ready for it.
 */
export function ImportMembersDialog({ members, onClose, onAdded }: {
  members: Member[];
  onClose: () => void;
  onAdded: (result: ImportMembersResult) => void;
}) {
  const dialogRef = useModal<HTMLDivElement>(onClose);
  const admin = useMemberAdmin();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const input = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [parsed, setParsed] = useState<CsvResult | null>(null);
  const [busy, setBusy] = useState(false);
  const existing = useMemo(() => new Set(members.map((m) => m.email.toLowerCase()).filter(Boolean)), [members]);

  const pick = async (file: File | undefined) => {
    if (input.current) input.current.value = '';
    if (!file) return;
    if (!/\.csv$/i.test(file.name)) {
      setFileName(file.name);
      setParsed({ ok: false, error: 'Chỉ nhận file .csv. Trong Excel hoặc Google Sheets: Tệp → Tải xuống / Lưu thành → CSV.' });
      return;
    }
    setFileName(file.name);
    setParsed(parseMemberCsv(await file.text(), existing));
  };

  const submit = async () => {
    if (!parsed?.ok || parsed.rows.length === 0) return;
    setBusy(true);
    try {
      const result = await admin.addMembers(parsed.rows.map((r) => ({ fullName: r.fullName, email: r.email })));
      await admin.refresh();
      toast.success(`Đã thêm ${result.added.length} thành viên${result.skipped.length ? `, bỏ qua ${result.skipped.length}` : ''}`);
      onAdded(result);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const rows = parsed?.ok ? parsed.rows : [];
  const problems = parsed?.ok ? parsed.problems : [];

  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="overlay-in absolute inset-0 bg-navy-950/40 backdrop-blur-sm" onClick={busy ? undefined : onClose} />
      <div
        ref={dialogRef} role="dialog" aria-modal="true"
        aria-label="Nhập thành viên từ file CSV"
        className="modal-in relative flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-2xl dark:bg-navy-800 sm:rounded-3xl"
        data-testid="import-dialog"
      >
        <div className="space-y-2 border-b border-slate-100 p-5 dark:border-navy-700">
          <p className="font-bold text-slate-800 dark:text-slate-100">Nhập thành viên từ file CSV</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            File cần đúng 2 cột, dòng đầu là tiêu đề <strong>{CSV_HEADERS[0]}</strong>, <strong>{CSV_HEADERS[1]}</strong>. Người mới vào gen hiện
            tại, chưa có vai trò. Thêm xong, họ được chọn sẵn để bạn gửi mail đặt mật khẩu.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => input.current?.click()} disabled={busy} className={ui.button.primarySm}>
              <FileUp size={16} /> {fileName ? 'Chọn file khác' : 'Chọn file CSV'}
            </button>
            <button type="button" onClick={() => downloadCsv('mau-danh-sach-thanh-vien.csv', CSV_TEMPLATE_ROWS)} className={ui.button.secondarySm}>
              <Download size={16} /> Tải file mẫu
            </button>
          </div>
          <input ref={input} type="file" accept=".csv,text/csv" hidden onChange={(e) => void pick(e.target.files?.[0])} data-testid="import-file" />
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-5">
          {!parsed && <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">Chưa chọn file.</p>}
          {parsed && !parsed.ok && (
            <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300" data-testid="import-error">
              <strong>{fileName}</strong>: {parsed.error}
            </p>
          )}
          {parsed?.ok && (
            <>
              <p className="text-sm text-slate-600 dark:text-slate-300" data-testid="import-summary">
                <strong>{fileName}</strong>: sẽ thêm <strong>{rows.length}</strong> người
                {problems.length > 0 && <>, bỏ qua <strong className="text-amber-700 dark:text-amber-400">{problems.length}</strong> dòng</>}.
              </p>
              {problems.length > 0 && (
                <div className="rounded-xl border border-amber-200 dark:border-amber-500/30">
                  <p className="border-b border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                    Dòng bị bỏ qua
                  </p>
                  <ul className="divide-y divide-amber-100 text-xs dark:divide-amber-500/20" data-testid="import-problems">
                    {problems.map((p) => (
                      <li key={p.line} className="flex gap-2 px-3 py-1.5 text-slate-600 dark:text-slate-300">
                        <span className="shrink-0 tabular-nums text-slate-500 dark:text-slate-400">Dòng {p.line}</span>
                        <span className="min-w-0 flex-1 truncate">{[p.fullName, p.email].filter(Boolean).join(' · ') || '(trống)'}</span>
                        <span className="shrink-0 font-semibold text-amber-700 dark:text-amber-300">{p.reason}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {rows.length > 0 && (
                <div className="rounded-xl border border-slate-100 dark:border-navy-700">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 dark:bg-navy-900 dark:text-slate-400">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Dòng</th>
                        <th className="px-3 py-2 font-semibold">{CSV_HEADERS[0]}</th>
                        <th className="px-3 py-2 font-semibold">{CSV_HEADERS[1]}</th>
                      </tr>
                    </thead>
                    <tbody data-testid="import-rows">
                      {rows.map((r) => (
                        <tr key={r.line} className="border-t border-slate-50 text-slate-700 dark:border-navy-700/50 dark:text-slate-200">
                          <td className="px-3 py-1.5 tabular-nums text-slate-500 dark:text-slate-400">{r.line}</td>
                          <td className="px-3 py-1.5">{r.fullName}</td>
                          <td className="break-all px-3 py-1.5">{r.email}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-slate-100 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] dark:border-navy-700">
          <button type="button" onClick={onClose} disabled={busy} className={ui.button.secondary}>
            Huỷ
          </button>
          <button type="button" onClick={() => void submit()} disabled={busy || rows.length === 0} className={ui.button.primary} data-testid="import-submit">
            {busy ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />} Thêm {rows.length || ''} người
          </button>
        </div>
      </div>
    </div>
  );
}
