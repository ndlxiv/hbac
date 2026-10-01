import { friendlyError, type Permission } from '@hbac/contract';
import { Loader2, Save } from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getApi } from '../../api';
import { TextField } from '../../components/ui/TextField';
import { useAuth } from '../../contexts/auth';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useAppData, useInvalidateAppData } from '../../services/queries';
import { AccountSettings } from './AccountSettings';
import { BanksPanel } from './BanksPanel';
import { MailSettingsPanel } from './MailSettingsPanel';
import { MembersPanel } from './MembersPanel';
import { RolesPanel } from './RolesPanel';
import { TeamsPanel } from './TeamsPanel';
import { Spinner } from '../../components/ui/Spinner';
import * as ui from '../../components/ui/styles';
import { Tabs } from '../../components/ui/Tabs';

// The public-site editor is big and only for site.manage: its own chunk, fetched when the tab opens.
const SiteContentPage = lazy(() => import('../site-content/SiteContentPage').then((m) => ({ default: m.SiteContentPage })));
// Plan AF: the Google connection, with its mail-queries hooks, only when its tab opens.
const GooglePanel = lazy(() => import('./GooglePanel').then((m) => ({ default: m.GooglePanel })));

type TabKey = 'account' | 'system' | 'email' | 'google' | 'banks' | 'site' | 'members' | 'teams' | 'roles';

/** Each tab and who sees it. Account is everyone's; the rest follow permissions. */
const TABS: Array<{ key: TabKey; label: string; needs?: Permission[] }> = [
  { key: 'account', label: 'Tài khoản' },
  { key: 'system', label: 'Hệ thống', needs: ['settings.manage'] },
  { key: 'email', label: 'Email', needs: ['settings.manage'] },
  { key: 'google', label: 'Google', needs: ['settings.manage'] },
  { key: 'banks', label: 'Ngân hàng', needs: ['settings.manage'] },
  // The landing and HBAAC copy, moved here from its own menu item (Plan X4).
  { key: 'site', label: 'Nội dung trang', needs: ['site.manage'] },
  { key: 'members', label: 'Thành viên', needs: ['members.manage'] },
  { key: 'teams', label: 'Ban', needs: ['teams.manage'] },
  { key: 'roles', label: 'Vai trò', needs: ['roles.manage'] },
];

/**
 * Settings, split into tabs so each concern is one screen rather than seven
 * stacked blocks. The open tab lives in the URL (/settings?tab=email), so a
 * link can point straight at it, and each tab only loads its own data.
 */
export function SettingsTab() {
  const { can } = useAuth();
  const { data: appData } = useAppData();
  const onMembersChanged = useInvalidateAppData();
  const [params, setParams] = useSearchParams();

  const visible = TABS.filter((t) => !t.needs || t.needs.some((p) => can(p)));
  const requested = params.get('tab') as TabKey | null;
  const tab: TabKey = visible.some((t) => t.key === requested) ? requested! : 'account';

  return (
    <div className={`${ui.page.manage} space-y-4`}>
      {visible.length > 1 && (
        <Tabs
          label="Mục cài đặt"
          items={visible}
          value={tab}
          onChange={(k) => setParams(k === 'account' ? {} : { tab: k }, { replace: true })}
        />
      )}

      {tab === 'account' && <AccountSettings banks={appData?.banks ?? []} />}
      {tab === 'system' && <SystemTab />}
      {tab === 'email' && <MailSettingsPanel />}
      {tab === 'google' && (
        <Suspense fallback={<Spinner />}>
          <GooglePanel />
        </Suspense>
      )}
      {tab === 'banks' && <BanksPanel />}
      {tab === 'site' && (
        <Suspense fallback={<Spinner />}>
          <SiteContentPage embedded />
        </Suspense>
      )}
      {tab === 'members' && <MembersPanel members={appData?.members ?? []} onMembersChanged={onMembersChanged} />}
      {tab === 'teams' && <TeamsPanel />}
      {tab === 'roles' && <RolesPanel />}
    </div>
  );
}

type ConfigForm = { CLUB_NAME: string; PUBLIC_APP_URL: string };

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
    const get = (k: string) => String(settings.configs.find((c) => c.key === k)?.value ?? '');
    setForm({ CLUB_NAME: get('CLUB_NAME'), PUBLIC_APP_URL: get('PUBLIC_APP_URL') });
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

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm dark:border-navy-700 dark:bg-navy-800">
        <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">Cấu hình</h3>
        <TextField label="Tên CLB" val={form.CLUB_NAME} onChange={(v) => setForm({ ...form, CLUB_NAME: v })} />
        <TextField label="Địa chỉ website (dùng cho link trong email)" val={form.PUBLIC_APP_URL} onChange={(v) => setForm({ ...form, PUBLIC_APP_URL: v })} />
        <button
          onClick={() => void save()}
          disabled={saving}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 min-h-11 py-2 text-sm font-bold text-white transition-colors hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-60"
        >
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Lưu cấu hình
        </button>
      </div>
    </div>
  );
}
