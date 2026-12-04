import { WEBHOOK_KINDS, WEBHOOK_PROVIDER_LABEL, friendlyError, type WebhookChannel, type WebhookProvider } from '@hbac/contract';
import { AlertTriangle, Loader2, Pencil, Plus, Send, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { DataTable, type Column } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';
import { MoreMenu } from '../../components/ui/MoreMenu';
import { Spinner } from '../../components/ui/Spinner';
import * as ui from '../../components/ui/styles';
import { Switch } from '../../components/ui/Switch';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useDeleteWebhookChannel, useSaveWebhookChannel, useTestWebhookChannel, useWebhookChannels } from '../../services/webhook-queries';
import { AddressFields, blankForm, formOf, FormProblem, inputOf, KindFields, NameField, SecretField, TelegramFields, TestSend, ThreadField, useChannelForm, type Form } from './channel-form';
import { ChannelSetup } from './ChannelSetup';
import { FoldedGuide } from './connect-guides';
import { SettingsActions } from './settings-actions';
import { WebhookWarnings } from './WebhookWarnings';

const when = (iso: string) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' });

const asInput = (c: WebhookChannel, enabled: boolean) => ({ ...inputOf(formOf(c)), enabled });

/**
 * Cài đặt → Kết nối (Plan DV, Plan DW): one provider's channels, opened from its card. A provider with none yet shows the
 * numbered steps to the first one on the page itself; once it has one, the list, with the guide folded under it
 * (Plan DX).
 */
export function WebhooksPanel({ provider }: { provider: WebhookProvider }) {
  const { data, isPending, error, refetch } = useWebhookChannels();
  const save = useSaveWebhookChannel();
  const del = useDeleteWebhookChannel();
  const test = useTestWebhookChannel();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  const [editing, setEditing] = useState<Form | null>(null);
  const [busy, setBusy] = useState<ReadonlySet<number>>(new Set());
  const markBusy = (id: number, active: boolean) => setBusy((previous) => {
    const next = new Set(previous);
    if (active) next.add(id);
    else next.delete(id);
    return next;
  });

  const fail = (e: unknown) => {
    if (!handleAuthError(e)) toast.error(friendlyError(e));
  };

  const toggle = async (c: WebhookChannel, on: boolean) => {
    markBusy(c.id, true);
    try {
      await save.mutateAsync(asInput(c, on));
      toast.success(on ? `Đã bật kênh ${c.name}` : `Đã tắt kênh ${c.name}`);
    } catch (e) {
      fail(e);
    } finally {
      markBusy(c.id, false);
    }
  };

  const remove = async (c: WebhookChannel) => {
    const ok = await confirm(`Xoá kênh ${c.name}? Các tin đang chờ gửi vào kênh này cũng mất.`, { title: 'Xoá kênh', danger: true, confirmText: 'Xoá' });
    if (!ok) return;
    markBusy(c.id, true);
    try {
      await del.mutateAsync(c.id);
      toast.success(`Đã xoá kênh ${c.name}`);
    } catch (e) {
      fail(e);
    } finally {
      markBusy(c.id, false);
    }
  };

  const sendTest = async (c: WebhookChannel) => {
    markBusy(c.id, true);
    try {
      const r = await test.mutateAsync({ id: c.id, provider: c.provider, target: c.target });
      if (r.ok) toast.success(`Đã gửi tin thử tới ${c.name}`);
      else toast.error(r.error ?? 'Không gửi được tin thử.');
    } catch (e) {
      fail(e);
    } finally {
      markBusy(c.id, false);
    }
  };

  const channels = data ? data.channels.filter((c) => c.provider === provider) : [];

  if (isPending) return <Spinner />;
  if (!data) return (
    <div className={ui.stack}>
      <p role="alert">{friendlyError(error)}</p>
      <button type="button" className={ui.button.secondary} onClick={() => void refetch()}>Tải lại</button>
    </div>
  );

  const columns: Column<WebhookChannel>[] = [
    {
      key: 'name',
      header: 'Kênh',
      className: 'pl-4 sm:pl-6',
      cell: (c) => (
        <div className="min-w-0 break-words">
          <p className="font-semibold text-slate-900 dark:text-slate-100">{c.name}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{WEBHOOK_PROVIDER_LABEL[c.provider]}{c.pending > 0 ? `, ${c.pending} tin đang chờ` : ''}</p>
          {(c.disabledReason || c.lastError) && (
            <p className="mt-1 flex gap-1.5 text-xs text-rose-700 dark:text-rose-300" data-testid="webhook-problem">
              <AlertTriangle size={14} className="mt-px shrink-0" aria-hidden />
              <span className="min-w-0">{c.disabledReason ? `Đã tự tắt: ${c.disabledReason}` : `Lỗi gần nhất: ${c.lastError}`}</span>
            </p>
          )}
        </div>
      ),
    },
    { key: 'kinds', header: 'Loại tin', cell: (c) => `${c.kinds.length}/${WEBHOOK_KINDS.length} loại`, className: 'text-slate-600 dark:text-slate-300' },
    { key: 'last', header: 'Gửi gần nhất', cell: (c) => (c.lastSentAt ? when(c.lastSentAt) : 'Chưa gửi'), className: 'text-slate-600 dark:text-slate-300' },
    {
      key: 'on',
      header: 'Bật',
      width: 'w-16',
      srHeader: true,
      cell: (c) => <Switch on={c.enabled} label={`Bật kênh ${c.name}`} onChange={(v) => void toggle(c, v)} disabled={busy.has(c.id)} />,
    },
    {
      key: 'actions',
      header: 'Thao tác',
      srHeader: true,
      align: 'right',
      width: 'w-14',
      className: '!py-1 sm:pr-4',
      cell: (c) => busy.has(c.id) ? (
        <span className="inline-grid h-10 w-10 place-items-center text-slate-500 dark:text-slate-400"><Loader2 size={16} className="animate-spin" aria-label={`Đang xử lý ${c.name}`} /></span>
      ) : (
        <span className="inline-flex">
          <MoreMenu
            label={`Thao tác với kênh ${c.name}`}
            items={[
              { label: 'Sửa', icon: Pencil, onClick: () => setEditing(formOf(c)) },
              { label: 'Gửi thử', icon: Send, onClick: () => void sendTest(c) },
              { label: 'Xoá', icon: Trash2, danger: true, onClick: () => void remove(c) },
            ]}
          />
        </span>
      ),
    },
  ];

  if (channels.length === 0) {
    return (
      <div className={ui.stack} data-testid="webhooks-panel">
        <WebhookWarnings enabled={data.enabled} canStore={data.canStore} />
        <p className="text-sm text-slate-600 dark:text-slate-300">Chưa có kênh nào. Làm lần lượt các bước dưới đây để kết nối {WEBHOOK_PROVIDER_LABEL[provider]}.</p>
        <ChannelSetup key={provider} provider={provider} canStore={data.canStore} />
      </div>
    );
  }

  return (
    <div className={ui.stack} data-testid="webhooks-panel">
      <SettingsActions>
        <button type="button" onClick={() => setEditing(blankForm(provider))} className={ui.button.primarySm} data-testid="webhook-add">
          <Plus size={16} aria-hidden /> Thêm kênh
        </button>
      </SettingsActions>

      <WebhookWarnings enabled={data.enabled} canStore={data.canStore} />

      <section aria-label="Danh sách kênh" className="rounded-2xl border border-slate-200 bg-white dark:border-navy-700 dark:bg-navy-800">
        <DataTable
          label="Kênh ngoài"
          rows={channels}
          rowKey={(c) => c.id}
          rowProps={() => ({ testId: 'webhook-row' })}
          columns={columns}
          cards={{
            below: 'md',
            render: (c) => (
              <div className="space-y-2 p-4">
                {columns[0]!.cell(c)}
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                  {columns.slice(1, 3).map((column) => (
                    <div key={column.key} className="contents"><dt>{column.header}</dt><dd>{column.cell(c)}</dd></div>
                  ))}
                </dl>
                <div className="flex items-center justify-between">{columns.slice(3).map((column) => <div key={column.key}>{column.cell(c)}</div>)}</div>
              </div>
            ),
          }}
        />
      </section>

      <FoldedGuide provider={provider} />

      {editing && <ChannelEditor initial={editing} saved={data.channels.find((c) => c.id === editing.id) ?? null} canStore={data.canStore} onClose={() => setEditing(null)} />}
    </div>
  );
}

function ChannelEditor({ initial, saved, canStore, onClose }: { initial: Form; saved: WebhookChannel | null; canStore: boolean; onClose: () => void }) {
  const form = useChannelForm(initial, saved, onClose);
  const { f } = form;

  return (
    <Modal open onClose={onClose} size="form" closedBy="closerequest" labelledBy="webhook-editor-title">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-navy-700">
        <h2 id="webhook-editor-title" className="text-base font-bold text-slate-900 dark:text-slate-100">{f.id ? 'Sửa kênh' : 'Thêm kênh'} {WEBHOOK_PROVIDER_LABEL[f.provider]}</h2>
        <button type="button" onClick={onClose} aria-label="Đóng" className={`${ui.iconButton} -mr-2`}>
          <X size={18} aria-hidden />
        </button>
      </div>

      <form
        className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5"
        data-testid="webhook-form"
        onSubmit={(e) => {
          e.preventDefault();
          void form.submit();
        }}
      >
        <FormProblem form={form} />
        <NameField form={form} autoFocus />
        <AddressFields form={form} />
        {f.provider === 'telegram' && <TelegramFields form={form} />}
        {f.provider === 'discord' && <ThreadField form={form} />}
        <SecretField form={form} canStore={canStore} />
        <KindFields form={form} />
        <TestSend form={form} />
      </form>

      <div className="grid shrink-0 grid-cols-2 gap-2 border-t border-slate-100 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] dark:border-navy-700">
        <button type="button" onClick={onClose} className={ui.button.secondary}>Huỷ</button>
        <button type="button" onClick={() => void form.submit()} disabled={form.saving} className={ui.button.primary} data-testid="webhook-save">
          {form.saving && <Loader2 size={16} className="animate-spin" aria-hidden />} {f.id ? 'Lưu' : 'Thêm'}
        </button>
      </div>
    </Modal>
  );
}
