import { WEBHOOK_PROVIDER_LABEL, type WebhookProvider } from '@hbac/contract';
import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import * as ui from '../../components/ui/styles';
import { AddressFields, blankForm, FormProblem, KindFields, NameField, SecretField, TelegramFields, TestSend, ThreadField, useChannelForm } from './channel-form';
import { GuideNotes, GUIDES } from './connect-guides';
import { Step, Steps } from './ConnectSteps';
import { useSettingsDirty } from './settings-actions';

/**
 * A provider with no channel yet (Plan DX, after Kaneo's integration pages): the whole way to one, in numbered steps on
 * the page itself, each ticked once what it asks for is there. What to know about the provider stands under them.
 */
export function ChannelSetup({ provider, canStore }: { provider: WebhookProvider; canStore: boolean }) {
  const [initial] = useState(() => blankForm(provider));
  const form = useChannelForm(initial, null, () => undefined);
  const { f } = form;
  useSettingsDirty(JSON.stringify(f) !== JSON.stringify(initial));
  const guide = GUIDES[provider];
  const label = WEBHOOK_PROVIDER_LABEL[provider];

  // What the other app gave is here: a secret (Discord, Telegram) or an address (ntfy, a generic webhook).
  const pasted = provider === 'discord' || provider === 'telegram' ? Boolean(f.secret.trim())
    : provider === 'ntfy' ? Boolean(f.origin.trim() && f.topic.trim())
    : Boolean(f.url.trim());
  const named = Boolean(f.name.trim()) && f.kinds.length > 0;
  // Telegram has one step more: the group.
  const after = guide.group ? 4 : 3;

  return (
    <>
      <form
        className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-navy-700 dark:bg-navy-800"
        data-testid="webhook-form"
        aria-label={`Kết nối ${label}`}
        onSubmit={(e) => {
          e.preventDefault();
          void form.submit();
        }}
      >
        <Steps>
          <Step number={1} title={guide.appTitle} done={pasted}>
            {guide.app}
          </Step>
          <Step number={2} title={guide.fieldsTitle} done={pasted}>
            <AddressFields form={form} />
            <SecretField form={form} canStore={canStore} />
            {provider === 'discord' && <ThreadField form={form} />}
          </Step>
          {guide.group && (
            <Step number={3} title={guide.group.title} done={Boolean(f.chatId.trim())}>
              {guide.group.body}
              <TelegramFields form={form} />
            </Step>
          )}
          <Step number={after} title="Đặt tên kênh và chọn loại tin" done={named}>
            <NameField form={form} />
            <KindFields form={form} />
          </Step>
          <Step number={after + 1} title="Gửi tin thử" done={Boolean(form.result?.ok)}>
            <TestSend form={form} />
          </Step>
          <Step number={after + 2} title="Lưu kênh" done={false} last>
            <FormProblem form={form} />
            <button type="submit" disabled={form.saving} className={`${ui.button.primary} w-full sm:w-auto`} data-testid="webhook-save">
              {form.saving && <Loader2 size={16} className="animate-spin" aria-hidden />} Kết nối {label}
            </button>
          </Step>
        </Steps>
      </form>
      <section aria-labelledby="connect-notes-title" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-navy-700 dark:bg-navy-800">
        <h4 id="connect-notes-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">Ghi chú</h4>
        <GuideNotes provider={provider} />
      </section>
    </>
  );
}
