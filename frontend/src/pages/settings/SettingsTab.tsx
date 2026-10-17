import { friendlyError } from '@hbac/contract';
import {
  ChevronLeft, ChevronRight, FileSpreadsheet, Globe, Landmark, Loader2, Mail, Save, ShieldCheck, SlidersHorizontal,
  UserRound, Users, UsersRound, type LucideIcon,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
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
import { useMediaQuery } from '../../hooks/use-media-query';
import { paths } from '../../routes/paths';
import { openSection, visibleGroups, type SettingsKey } from './settings-sections';

// The public-site editor is big and only for site.manage: its own chunk, fetched when the tab opens.
const SiteContentPage = lazy(() => import('../site-content/SiteContentPage').then((m) => ({ default: m.SiteContentPage })));
// Plan AF: the Google connection, with its mail-queries hooks, only when its tab opens.
const GooglePanel = lazy(() => import('./GooglePanel').then((m) => ({ default: m.GooglePanel })));

const ICONS: Record<SettingsKey, LucideIcon> = {
  account: UserRound,
  members: Users,
  teams: UsersRound,
  roles: ShieldCheck,
  site: Globe,
  system: SlidersHorizontal,
  email: Mail,
  google: FileSpreadsheet,
  banks: Landmark,
};

const itemBase =
  'flex items-center gap-3 rounded-xl text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400';

/**
 * Settings (UX audit, 17/10/2026): grouped sections, as settings pages are made. On a
 * computer a column of them sits beside the open one; on a phone /settings is the list,
 * each section opens on its own screen with a way back. The open section lives in the
 * URL (/settings?tab=email), so a link points straight at it and the phone's Back
 * returns to the list; each section only loads its own data.
 */
export function SettingsTab() {
  const { can } = useAuth();
  const { data: appData } = useAppData();
  const onMembersChanged = useInvalidateAppData();
  const [params] = useSearchParams();
  const wide = useMediaQuery('(min-width: 1024px)');

  const groups = visibleGroups(can);
  const single = groups.flatMap((g) => g.sections).length === 1;
  const open = openSection(params.get('tab'), groups, wide);
  const href = (k: SettingsKey) => (k === 'account' ? paths.settings : `${paths.settings}?tab=${k}`);

  // A phone with no section asked for: the list, nothing else.
  if (!open) {
    return (
      <nav aria-label="Mục cài đặt" className={`${ui.page.read} space-y-5`} data-testid="settings-index">
        {groups.map((g, gi) => (
          <section key={g.label} aria-labelledby={`settings-g-${gi}`}>
            <h2 id={`settings-g-${gi}`} className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {g.label}
            </h2>
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm dark:divide-navy-700 dark:border-navy-700 dark:bg-navy-800">
              {g.sections.map((s) => {
                const Icon = ICONS[s.key];
                return (
                  <li key={s.key}>
                    <Link to={href(s.key) === paths.settings ? `${paths.settings}?tab=account` : href(s.key)} className={`${itemBase} min-h-14 w-full rounded-none px-4 py-3 hover:bg-slate-50 dark:hover:bg-navy-700/50`}>
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300">
                        <Icon size={18} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-bold text-slate-800 dark:text-slate-100">{s.label}</span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400">{s.hint}</span>
                      </span>
                      <ChevronRight size={18} className="shrink-0 text-slate-500 dark:text-slate-400" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </nav>
    );
  }

  const OpenIcon = ICONS[open.key];
  return (
    <div className={`${ui.page.manage} ${single ? '' : 'lg:grid lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:items-start lg:gap-6 xl:grid-cols-[15rem_minmax(0,1fr)] xl:gap-8'}`}>
      {!single && (
        <nav aria-label="Mục cài đặt" className="sticky top-4 hidden space-y-4 lg:block" data-testid="settings-nav">
          {groups.map((g) => (
            <div key={g.label}>
              <p className="mb-1 px-3 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{g.label}</p>
              <ul className="space-y-0.5">
                {g.sections.map((s) => {
                  const Icon = ICONS[s.key];
                  const on = s.key === open.key;
                  return (
                    <li key={s.key}>
                      <Link
                        to={href(s.key)}
                        aria-current={on ? 'page' : undefined}
                        className={`${itemBase} min-h-10 !items-start px-3 py-2 text-sm ${
                          on
                            ? 'bg-brand-50 font-bold text-brand-700 dark:bg-brand-500/15 dark:text-brand-200'
                            : 'font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-navy-700/60 dark:hover:text-white'
                        }`}
                      >
                        <Icon size={17} className="mt-0.5 shrink-0" aria-hidden />
                        {/* What is in there, under its name (as drawn, Plan BD): nobody opens three to find one. */}
                        <span className="min-w-0">
                          <span className="block truncate">{s.label}</span>
                          <span className={`block text-xs font-normal leading-snug ${on ? 'text-brand-700 dark:text-brand-300' : 'text-slate-500 dark:text-slate-400'}`}>{s.hint}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      )}

      <section aria-labelledby="settings-title" className={`min-w-0 ${ui.stack}`} data-testid={`settings-${open.key}`}>
        <div className="flex items-start gap-2">
          {!single && (
            <Link
              to={paths.settings}
              aria-label="Về danh sách cài đặt"
              className={`${ui.iconButton} -ml-2 shrink-0 lg:hidden`}
            >
              <ChevronLeft size={20} />
            </Link>
          )}
          <div className="min-w-0">
            <h2 id="settings-title" className="flex items-center gap-2 text-lg font-bold text-slate-800 dark:text-slate-100">
              <OpenIcon size={20} className="hidden shrink-0 text-brand-700 dark:text-brand-400 lg:block" aria-hidden />
              {open.label}
            </h2>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{open.hint}</p>
          </div>
        </div>

        {open.key === 'account' && <AccountSettings banks={appData?.banks ?? []} />}
        {open.key === 'system' && <SystemTab />}
        {open.key === 'email' && <MailSettingsPanel />}
        {open.key === 'google' && (
          <Suspense fallback={<Spinner />}>
            <GooglePanel />
          </Suspense>
        )}
        {open.key === 'banks' && <BanksPanel />}
        {open.key === 'site' && (
          <Suspense fallback={<Spinner />}>
            <SiteContentPage embedded />
          </Suspense>
        )}
        {open.key === 'members' && <MembersPanel members={appData?.members ?? []} loading={!appData} onMembersChanged={onMembersChanged} />}
        {open.key === 'teams' && <TeamsPanel />}
        {open.key === 'roles' && <RolesPanel />}
      </section>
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
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 min-h-11 py-2 text-sm font-bold text-white transition-colors hover:bg-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 disabled:opacity-60"
        >
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Lưu cấu hình
        </button>
      </div>
    </div>
  );
}
