import { lazy, Suspense, useEffect, useState } from 'react';
import { getApi } from '../../api';
import { FieldError, FormError } from '../../components/ui/FieldError';
import { useFieldErrors } from '../../hooks/use-field-errors';
import { Spinner } from '../../components/ui/Spinner';
import * as ui from '../../components/ui/styles';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useAppData, useInvalidateAppData } from '../../services/queries';
import { BanksPanel } from './BanksPanel';
import { MailSettingsPanel } from './MailSettingsPanel';
import { MailKindsPanel } from './MailKindsPanel';
import { SchedulesPanel } from './SchedulesPanel';
import { MembersPanel } from './MembersPanel';
import { RolesPanel } from './RolesPanel';
import type { SettingsKey } from './settings-sections';
import { SaveBar, SettingsCard, SettingsRow } from './settings-ui';
import { TeamsPanel } from './TeamsPanel';
import { GrantsPanel } from './GrantsPanel';

// Plan AF: the Google connection, with its mail-queries hooks, only when its section opens.
// Plan U: periods, export keys and the tables, only when its section opens.
const AnalyticsPanel = lazy(() => import('./AnalyticsPanel').then((m) => ({ default: m.AnalyticsPanel })));
// Plan DV: the outside channels, only when their section opens.
const WebhooksPanel = lazy(() => import('./WebhooksPanel').then((m) => ({ default: m.WebhooksPanel })));
const GooglePanel = lazy(() => import('./GooglePanel').then((m) => ({ default: m.GooglePanel })));

/** One of the club's sections inside the Cài đặt dialog (Plan BY); each only loads its own data. */
export function ClubSection({ section }: { section: SettingsKey }) {
  const { data: appData } = useAppData();
  const onMembersChanged = useInvalidateAppData();
  return (
    <div className={ui.stack} data-testid={`settings-${section}`}>
      {section === 'system' && <SystemTab />}
      {section === 'email' && <MailSettingsPanel />}
      {section === 'automation' && (appData?.settings ? <><MailKindsPanel settings={appData.settings} /><SchedulesPanel settings={appData.settings} /></> : <Spinner />)}
      {section === 'google' && (
        <Suspense fallback={<Spinner />}>
          <GooglePanel />
        </Suspense>
      )}
      {section === 'webhooks' && (
        <Suspense fallback={<Spinner />}>
          <WebhooksPanel />
        </Suspense>
      )}
      {section === 'banks' && <BanksPanel />}
      {section === 'analytics' && (
        <Suspense fallback={<Spinner />}>
          <AnalyticsPanel />
        </Suspense>
      )}
      {section === 'members' && <MembersPanel members={appData?.members ?? []} loading={!appData} onMembersChanged={onMembersChanged} />}
      {section === 'teams' && <TeamsPanel />}
      {section === 'grants' && <GrantsPanel />}
      {section === 'roles' && <RolesPanel />}
    </div>
  );
}

type ConfigForm = { CLUB_NAME: string; PUBLIC_APP_URL: string };
type Configs = { configs: { key: string; value: unknown }[] };
const get = (settings: Configs, k: string) => String(settings.configs.find((c) => c.key === k)?.value ?? '');

function SystemTab() {
  const { data: appData } = useAppData();
  const invalidate = useInvalidateAppData();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const api = getApi();
  const errors = useFieldErrors({ ids: { CLUB_NAME: 'sys-name', PUBLIC_APP_URL: 'sys-url' } });
  const settings = appData?.settings ?? null;

  const [form, setForm] = useState<ConfigForm | null>(null);
  const [saving, setSaving] = useState(false);

  // Seed once; afterwards the form is the user's, so a background refetch
  // cannot overwrite what they are typing.
  useEffect(() => {
    if (form || !settings) return;
    setForm({ CLUB_NAME: get(settings, 'CLUB_NAME'), PUBLIC_APP_URL: get(settings, 'PUBLIC_APP_URL') });
  }, [settings, form]);

  const save = async () => {
    if (!form) return;
    errors.clear();
    setSaving(true);
    try {
      await api.updateSettings(form);
      await invalidate();
      toast.success('Đã lưu cấu hình');
    } catch (e) {
      if (!handleAuthError(e)) errors.fail(e);
    } finally {
      setSaving(false);
    }
  };

  if (!form || !settings) return <Spinner />;
  const saved = { CLUB_NAME: get(settings, 'CLUB_NAME'), PUBLIC_APP_URL: get(settings, 'PUBLIC_APP_URL') };
  const dirty = form.CLUB_NAME !== saved.CLUB_NAME || form.PUBLIC_APP_URL !== saved.PUBLIC_APP_URL;

  return (
    <SettingsCard label="Thông tin chung" footer={<SaveBar dirty={dirty} saving={saving} onSave={() => void save()} onReset={() => { setForm(saved); errors.clear(); }} />}>
      <FormError id={errors.formErrorId} message={errors.formError} />
      <SettingsRow label="Tên câu lạc bộ" hint="Hiện trong mail gửi đi." htmlFor="sys-name">
        <input {...errors.props('CLUB_NAME')} value={form.CLUB_NAME} onChange={(e) => { setForm({ ...form, CLUB_NAME: e.target.value }); errors.touch('CLUB_NAME'); }} className={ui.field} />
        <FieldError {...errors.slot('CLUB_NAME')} />
      </SettingsRow>
      <SettingsRow label="Địa chỉ website" hint="Liên kết trong mail trỏ về đây." htmlFor="sys-url">
        <input {...errors.props('PUBLIC_APP_URL')} value={form.PUBLIC_APP_URL} onChange={(e) => { setForm({ ...form, PUBLIC_APP_URL: e.target.value }); errors.touch('PUBLIC_APP_URL'); }} inputMode="url" className={ui.field} />
        <FieldError {...errors.slot('PUBLIC_APP_URL')} />
      </SettingsRow>
    </SettingsCard>
  );
}
