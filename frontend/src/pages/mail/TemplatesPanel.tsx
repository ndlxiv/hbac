import { friendlyError, starterMailHtml, templateVariables, type MailFormat, type MailStyle, type MailTemplate } from '@hbac/contract';
import { LayoutTemplate, Loader2, Pencil, Plus, Send, Trash2, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { MoreMenu } from '../../components/ui/MoreMenu';
import { mailExcerpt } from './campaign-list';
import { HtmlBodyEditor, useHtmlOnly } from './MailBodyHtml';
import { useState } from 'react';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useCreateCampaign, useDeleteMailTemplate, useMailTemplates, useSaveMailTemplate } from '../../services/mail-queries';
import { useAppData } from '../../services/queries';
import * as ui from '../../components/ui/styles';
import { Spinner } from '../../components/ui/Spinner';
import { useModal } from '../../hooks/use-modal';

/**
 * The club's mail templates (Plan AM): what a campaign or a form's
 * confirmation starts from, kept and edited here. {{Cột}} variables are filled
 * from each recipient's row when sent.
 */
export function TemplatesPanel() {
  const { data, isPending } = useMailTemplates();
  const del = useDeleteMailTemplate();
  const confirm = useConfirm();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const [editing, setEditing] = useState<MailTemplate | 'new' | null>(null);
  const create = useCreateCampaign();
  const navigate = useNavigate();

  const remove = async (t: MailTemplate) => {
    if (!(await confirm(`Xoá mẫu "${t.name}"? Các đợt gửi đã tạo từ mẫu này không bị ảnh hưởng.`, { title: 'Xoá mẫu mail', danger: true, confirmText: 'Xoá' }))) return;
    try {
      await del.mutateAsync(t.id);
      toast.success('Đã xoá mẫu');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  const use = async (t: MailTemplate) => {
    try {
      const { publicId } = await create.mutateAsync({ name: t.name, subject: t.subject, body: t.body, style: t.style, format: t.format, templateId: t.id });
      navigate(`/mail/${publicId}?step=2`);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  // Cards that show what each template says (Plan AW), and start a campaign from it in one press.
  return (
    <section className="space-y-3" data-testid="mail-templates">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 flex-1 text-sm text-slate-500 dark:text-slate-400">
          Mẫu dùng khi tạo đợt gửi hoặc mail xác nhận của form. Biến như {'{{Họ tên}}'} được điền theo từng người nhận khi gửi.
        </p>
        <button type="button" onClick={() => setEditing('new')} className={`${ui.button.primary} w-full sm:w-auto`}>
          <Plus size={16} /> Tạo mẫu
        </button>
      </div>
      {isPending && <Spinner />}
      {data && data.length === 0 && <p className={`${ui.card} text-center text-sm text-slate-500 dark:text-slate-400`}>Chưa có mẫu nào.</p>}
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {(data ?? []).map((t) => {
          const vars = templateVariables(`${t.subject}\n${t.body}`);
          return (
            <li key={t.id} data-testid="mail-template" className={`${ui.card} flex min-w-0 flex-col gap-2`}>
              <div className="flex items-start gap-2">
                <LayoutTemplate size={18} className="mt-0.5 shrink-0 text-brand-700 dark:text-brand-400" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-slate-800 dark:text-slate-100">{t.name}</p>
                  <p className="truncate text-xs font-semibold text-slate-600 dark:text-slate-300">{t.subject || 'Chưa có tiêu đề'}</p>
                </div>
                <MoreMenu
                  label={`Thao tác với mẫu ${t.name}`}
                  items={[
                    { label: 'Sửa mẫu', icon: Pencil, onClick: () => setEditing(t) },
                    { label: 'Xoá mẫu', icon: Trash2, onClick: () => void remove(t), danger: true },
                  ]}
                />
              </div>
              <p className="line-clamp-3 min-h-[3.75rem] text-xs leading-5 text-slate-500 dark:text-slate-400">{mailExcerpt(t.body, t.format, 220) || 'Chưa có nội dung.'}</p>
              {vars.length > 0 && (
                <p className="flex flex-wrap gap-1">
                  {vars.slice(0, 4).map((v) => <span key={v} className="rounded-full bg-brand-50 px-2 py-0.5 font-mono text-xs text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">{`{{${v}}}`}</span>)}
                  {vars.length > 4 && <span className="text-xs text-slate-500 dark:text-slate-400">+{vars.length - 4}</span>}
                </p>
              )}
              <button type="button" onClick={() => void use(t)} disabled={create.isPending} className={`${ui.button.secondarySm} mt-auto w-full`}>
                {create.isPending && create.variables?.name === t.name ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Dùng mẫu này
              </button>
            </li>
          );
        })}
      </ul>
      {editing && <TemplateEditor template={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </section>
  );
}

/**
 * Name, subject and body of one template, written in HTML (Plan AZ, 17/10/2026: the
 * only way now). A new one starts from the club's frame; an old Markdown one opens
 * written out in HTML.
 */
export function TemplateEditor({ template, initial, onClose }: { template: MailTemplate | null; initial?: { subject: string; body: string; style?: MailStyle; format?: MailFormat }; onClose: () => void }) {
  const dialogRef = useModal<HTMLFormElement>(onClose);
  const save = useSaveMailTemplate();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const clubName = useAppData().data?.settings.configs.find((x) => x.key === 'CLUB_NAME')?.value?.toString() || 'HBAC';
  const [name, setName] = useState(template?.name ?? '');
  const [subject, setSubject] = useState(template?.subject ?? initial?.subject ?? '');
  const [format, setFormat] = useState<MailFormat>(template?.format ?? initial?.format ?? 'html');
  const [body, setBody] = useState(template?.body ?? initial?.body ?? (format === 'html' ? starterMailHtml(clubName) : ''));
  const [style] = useState<MailStyle>(template?.style ?? initial?.style ?? { accent: '', header: '', footer: '' });
  const converting = useHtmlOnly(format, body, style, (html) => { setBody(html); setFormat('html'); });
  const vars = templateVariables(`${subject}\n${body}`);

  const submit = async () => {
    if (!name.trim()) return toast.error('Đặt tên cho mẫu');
    try {
      await save.mutateAsync({ id: template?.id ?? null, data: { name, subject, body, style, format } });
      toast.success(template ? 'Đã lưu mẫu' : 'Đã tạo mẫu');
      onClose();
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="overlay-in absolute inset-0 bg-navy-950/50" onClick={onClose} />
      <form
        ref={dialogRef} role="dialog" aria-modal="true"
        aria-label={template ? 'Sửa mẫu mail' : 'Tạo mẫu mail'}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className={`modal-in relative flex max-h-[92dvh] w-full flex-col gap-3 overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl dark:bg-navy-800 sm:rounded-3xl max-w-4xl`}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-base font-bold text-slate-800 dark:text-slate-100">{template ? 'Sửa mẫu mail' : 'Tạo mẫu mail'}</p>
          <button type="button" onClick={onClose} aria-label="Đóng" className={ui.iconButton}><X size={16} /></button>
        </div>
        <label className="block">
          <span className={ui.label}>Tên mẫu</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoFocus className={ui.field} />
        </label>
        <label className="block">
          <span className={ui.label}>Tiêu đề mail</span>
          <input value={subject} onChange={(e) => setSubject(e.target.value)} className={ui.field} />
        </label>
        {converting ? (
          <p className="flex items-center gap-2 py-6 text-sm text-slate-500 dark:text-slate-400"><Loader2 size={16} className="animate-spin" /> Đang chuyển nội dung sang HTML…</p>
        ) : (
          <HtmlBodyEditor value={body} onChange={setBody} club={clubName} rows={14} />
        )}
        {vars.length > 0 && <p className="text-xs text-slate-500 dark:text-slate-400">Biến trong mẫu: {vars.map((v) => `{{${v}}}`).join(', ')}</p>}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onClose} className={ui.button.secondary}>Huỷ</button>
          <button type="submit" disabled={save.isPending} className={ui.button.primary}>{template ? 'Lưu mẫu' : 'Tạo mẫu'}</button>
        </div>
      </form>
    </div>
  );
}
