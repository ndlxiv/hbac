import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { getApi } from '../../api';
import { FieldError, FormError } from '../../components/ui/FieldError';
import { useFieldErrors } from '../../hooks/use-field-errors';
import { Spinner } from '../../components/ui/Spinner';
import * as ui from '../../components/ui/styles';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useAppData, useInvalidateAppData } from '../../services/queries';
import { BanksPanel } from './BanksPanel';
import { ConnectionsPanel } from './ConnectionsPanel';
import { MailKindsPanel } from './MailKindsPanel';
import { SchedulesPanel } from './SchedulesPanel';
import { MembersPanel } from './MembersPanel';
import { RolesPanel } from './RolesPanel';
import { ANCHOR_PARAM, TAB_PARAM, withSectionParam } from './account-dialog';
import { useSettingsAbout } from './settings-actions';
import { activeTab, SETTINGS_GROUPS, visibleTabs, type SettingsKey } from './settings-sections';
import { Tabs } from '../../components/ui/Tabs';
import { useAuth } from '../../contexts/auth';
import { SaveBar, SettingsCard, SettingsRow } from './settings-ui';
import { TeamsPanel } from './TeamsPanel';
import { GrantsPanel } from './GrantsPanel';
import { useNavigate } from 'react-router-dom';

// Plan AF: the Google connection, with its mail-queries hooks, only when its section opens.
// Plan U: periods, export keys and the tables, only when its section opens.
const AnalyticsPanel = lazy(() => import('./AnalyticsPanel').then((m) => ({ default: m.AnalyticsPanel })));

const TEAMS_ABOUT = 'Các ban và người trong từng ban. Ban chỉ để nhóm người, không cấp quyền.';
const GRANTS_ABOUT = 'Cho một thành viên trong Ban đăng 1 bài hoặc gửi 1 đợt mail, trong 3 ngày; dùng xong thì quyền tự thu hồi.';

/** Puts a tab's own line under the section's title while the tab is open. */
function TabAbout({ text }: { text: string }) {
  useSettingsAbout(text);
  return null;
}

/**
 * A section with tabs (Plan DW): Thành viên | Ban, Vai trò | Cấp tạm. Each tab follows its own permission, the open one is
 * in the address (`stab`, replaced as the members table's filters are), and someone who may open one has no tab row.
 */
function TabbedSection({ section, children }: { section: 'members' | 'roles'; children: (tab: string) => ReactNode }) {
  const { can } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const def = SETTINGS_GROUPS.flatMap((g) => g.sections).find((s) => s.key === section)!;
  const tabs = visibleTabs(def, can);
  const tab = activeTab(def, params.get(TAB_PARAM), can);
  if (!tab) return null;
  return (
    <div className={ui.stack}>
      {tabs.length > 1 && (
        <Tabs
          items={tabs.map((t) => ({ key: t.key, label: t.label }))}
          value={tab}
          label={def.label}
          idPrefix={`${section}-tab-`}
          onChange={(k) => navigate({ search: withSectionParam(location.search, TAB_PARAM, k) }, { replace: true, state: location.state })}
        />
      )}
      <div role={tabs.length > 1 ? 'tabpanel' : undefined} aria-labelledby={tabs.length > 1 ? `${section}-tab-${tab}` : undefined} className={ui.stack}>
        {children(tab)}
      </div>
    </div>
  );
}

/** One of the club's sections inside the Cài đặt dialog (Plan BY, merged by Plan DW); each only loads its own data. */
export function ClubSection({ section }: { section: SettingsKey }) {
  const { data: appData } = useAppData();
  const onMembersChanged = useInvalidateAppData();
  return (
    <div className={ui.stack} data-testid={`settings-${section}`}>
      {section === 'system' && <SystemSection />}
      {section === 'automation' && (appData?.settings ? <><MailKindsPanel settings={appData.settings} /><SchedulesPanel settings={appData.settings} /></> : <Spinner />)}
      {section === 'connections' && <ConnectionsPanel />}
      {section === 'analytics' && (
        <Suspense fallback={<Spinner />}>
          <AnalyticsPanel />
        </Suspense>
      )}
      {section === 'members' && (
        <TabbedSection section="members">
          {(tab) => (tab === 'teams'
            ? <><TabAbout text={TEAMS_ABOUT} /><TeamsPanel /></>
            : <MembersPanel members={appData?.members ?? []} loading={!appData} onMembersChanged={onMembersChanged} />)}
        </TabbedSection>
      )}
      {section === 'roles' && (
        <TabbedSection section="roles">
          {(tab) => (tab === 'grants' ? <><TabAbout text={GRANTS_ABOUT} /><GrantsPanel /></> : <RolesPanel />)}
        </TabbedSection>
      )}
    </div>
  );
}

/** Thông tin CLB: the club's name and website, then the banks the QR codes are built from (moved here by Plan DW). */
function SystemSection() {
  const [params] = useSearchParams();
  const banks = useRef<HTMLElement>(null);
  const anchor = params.get(ANCHOR_PARAM);
  // An old `?settings=banks` link lands here and brings the banks into view.
  useEffect(() => {
    if (anchor === 'banks') banks.current?.scrollIntoView({ block: 'start' });
  }, [anchor]);
  return (
    <>
      <SystemTab />
      <section ref={banks} id="settings-banks" aria-labelledby="settings-banks-title" className="scroll-mt-4 space-y-3 pt-2">
        <h3 id="settings-banks-title" className="px-1 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Ngân hàng cho mã QR</h3>
        <BanksPanel />
      </section>
    </>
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
