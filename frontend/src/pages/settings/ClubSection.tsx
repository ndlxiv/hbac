import { friendlyError } from '@hbac/contract';
import { lazy, Suspense, useEffect, useState } from 'react';
import { getApi } from '../../api';
import { Spinner } from '../../components/ui/Spinner';
import * as ui from '../../components/ui/styles';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useAppData, useInvalidateAppData } from '../../services/queries';
import { BanksPanel } from './BanksPanel';
import { MailSettingsPanel } from './MailSettingsPanel';
import { MembersPanel } from './MembersPanel';
import { RolesPanel } from './RolesPanel';
import type { SettingsKey } from './settings-sections';
import { SaveBar, SettingsCard, SettingsRow } from './settings-ui';
import { TeamsPanel } from './TeamsPanel';

// The public-site editor is big and only for site.manage: its own chunk, fetched when the section opens.
const SiteContentPage = lazy(() => import('../site-content/SiteContentPage').then((m) => ({ default: m.SiteContentPage })));
// Plan AF: the Google connection, with its mail-queries hooks, only when its section opens.
// Plan U: periods, export keys and the tables, only when its section opens.
const AnalyticsPanel = lazy(() => import('./AnalyticsPanel').then((m) => ({ default: m.AnalyticsPanel })));
const GooglePanel = lazy(() => import('./GooglePanel').then((m) => ({ default: m.GooglePanel })));

/** One of the club's sections inside the Cài đặt dialog (Plan BY); each only loads its own data. */
export function ClubSection({ section }: { section: SettingsKey }) {
  const { data: appData } = useAppData();
  const onMembersChanged = useInvalidateAppData();
  return (
    <div className={ui.stack} data-testid={`settings-${section}`}>
      {section === 'system' && <SystemTab />}
      {section === 'email' && <MailSettingsPanel />}
      {section === 'google' && (
        <Suspense fallback={<Spinner />}>
          <GooglePanel />
        </Suspense>
      )}
      {section === 'banks' && <BanksPanel />}
      {section === 'analytics' && (
        <Suspense fallback={<Spinner />}>
          <AnalyticsPanel />
        </Suspense>
      )}
      {section === 'site' && (
        <Suspense fallback={<Spinner />}>
          <SiteContentPage embedded />
        </Suspense>
      )}
      {section === 'members' && <MembersPanel members={appData?.members ?? []} loading={!appData} onMembersChanged={onMembersChanged} />}
      {section === 'teams' && <TeamsPanel />}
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
    setSaving(true);
    try {
      await api.updateSettings(form);
      await invalidate();
      toast.success('Đã lưu cấu hình');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setSaving(false);
    }
  };

  if (!form || !settings) return <Spinner />;
  const saved = { CLUB_NAME: get(settings, 'CLUB_NAME'), PUBLIC_APP_URL: get(settings, 'PUBLIC_APP_URL') };
  const dirty = form.CLUB_NAME !== saved.CLUB_NAME || form.PUBLIC_APP_URL !== saved.PUBLIC_APP_URL;

  return (
    <SettingsCard label="Thông tin chung" footer={<SaveBar dirty={dirty} saving={saving} onSave={() => void save()} onReset={() => setForm(saved)} />}>
      <SettingsRow label="Tên câu lạc bộ" hint="Hiện trong mail gửi đi." htmlFor="sys-name">
        <input id="sys-name" value={form.CLUB_NAME} onChange={(e) => setForm({ ...form, CLUB_NAME: e.target.value })} className={ui.field} />
      </SettingsRow>
      <SettingsRow label="Địa chỉ website" hint="Liên kết trong mail trỏ về đây." htmlFor="sys-url">
        <input id="sys-url" value={form.PUBLIC_APP_URL} onChange={(e) => setForm({ ...form, PUBLIC_APP_URL: e.target.value })} inputMode="url" className={ui.field} />
      </SettingsRow>
    </SettingsCard>
  );
}
