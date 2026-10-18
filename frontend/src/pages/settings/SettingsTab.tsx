import { friendlyError } from '@hbac/contract';
import { ChevronLeft, ChevronRight, Loader2, Save } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { SectionHead } from './settings-actions';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { getApi } from '../../api';
import { TextField } from '../../components/ui/TextField';
import { useAuth } from '../../contexts/auth';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useAppData, useInvalidateAppData } from '../../services/queries';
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
  const href = (k: SettingsKey) => `${paths.settings}?tab=${k}`;
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [about, setAbout] = useState<string | null>(null);
  const head = useMemo(() => ({ slot, setAbout }), [slot]);

  // A member's own account is the dialog now (Plan BI): the old address, and Cài đặt for someone with
  // no club section, open it over Cá nhân.
  if (params.get('tab') === 'account' || groups.length === 0) return <Navigate to={`${paths.portal}?settings=profile`} replace />;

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
                return (
                  <li key={s.key}>
                    <Link to={href(s.key)} className={`${itemBase} min-h-14 w-full rounded-none px-4 py-3 hover:bg-slate-50 dark:hover:bg-navy-700/50`}>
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

  return (
    // From lg, as drawn (Plan BF): the sections in a white column against the sidebar, the open one
    // beside it with its title, what it holds, and its own buttons at the right.
    <div className={single ? ui.page.manage : 'lg:flex lg:items-start'}>
      {!single && (
        <nav
          aria-label="Mục cài đặt"
          className="sticky top-0 -my-6 -ml-8 mr-8 hidden h-[calc(100dvh-4rem)] w-[15.5rem] shrink-0 space-y-1 overflow-y-auto border-r border-slate-200 bg-white px-3 py-2 lg:block dark:border-navy-700 dark:bg-navy-800"
          data-testid="settings-nav"
        >
          {groups.map((g) => (
            <div key={g.label}>
              <p className="px-3 pb-1 pt-3 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{g.label}</p>
              <ul className="space-y-0.5">
                {g.sections.map((s) => {
                  const on = s.key === open.key;
                  return (
                    <li key={s.key}>
                      <Link
                        to={href(s.key)}
                        aria-current={on ? 'page' : undefined}
                        className={`block rounded-xl px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
                          on
                            ? 'bg-brand-50 font-bold text-brand-700 dark:bg-brand-500/15 dark:text-brand-200'
                            : 'font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-navy-700/60 dark:hover:text-white'
                        }`}
                      >
                        {/* What is in there, under its name (as drawn, Plan BD): nobody opens three to find one. */}
                        <span className="block truncate">{s.label}</span>
                        <span className={`block text-xs font-normal leading-snug ${on ? 'text-brand-700 dark:text-brand-300' : 'text-slate-500 dark:text-slate-400'}`}>{s.hint}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      )}

      <section aria-labelledby="settings-title" className={`min-w-0 flex-1 lg:max-w-[65rem] ${ui.stack}`} data-testid={`settings-${open.key}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2">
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
              <h2 id="settings-title" className="text-xl font-bold text-slate-800 dark:text-slate-100">{open.label}</h2>
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{about ?? open.about ?? open.hint}</p>
            </div>
          </div>
          <div ref={setSlot} className="flex flex-wrap items-center gap-2 empty:hidden" />
        </div>

        <SectionHead.Provider value={head}>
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
        </SectionHead.Provider>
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
