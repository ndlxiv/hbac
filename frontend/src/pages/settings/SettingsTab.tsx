import { friendlyError } from '@hbac/contract';
import { ChevronLeft, ChevronRight, Globe, Info, Landmark, LayoutGrid, Mail, ShieldCheck, Sheet, Users, type LucideIcon } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { SectionHead } from './settings-actions';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { getApi } from '../../api';
import { Avatar } from '../../components/ui/Avatar';
import { useAuth } from '../../contexts/auth';
import { useToast } from '../../contexts/toast';
import { useAccountDialog } from '../../hooks/use-account-dialog';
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
import { SaveBar, SettingsCard, SettingsRow } from './settings-ui';

// The public-site editor is big and only for site.manage: its own chunk, fetched when the tab opens.
const SiteContentPage = lazy(() => import('../site-content/SiteContentPage').then((m) => ({ default: m.SiteContentPage })));
// Plan AF: the Google connection, with its mail-queries hooks, only when its tab opens.
const GooglePanel = lazy(() => import('./GooglePanel').then((m) => ({ default: m.GooglePanel })));


const ICON: Record<SettingsKey, LucideIcon> = {
  members: Users,
  teams: LayoutGrid,
  roles: ShieldCheck,
  site: Globe,
  system: Info,
  email: Mail,
  google: Sheet,
  banks: Landmark,
};

/**
 * How wide a section runs (Plan BJ): forms stay readable, lists take the room they need, and each one
 * sits in the middle of the room beside the column (18/10/2026: held at the left, a form left half a
 * wide screen empty on its right).
 */
const WIDTH: Record<SettingsKey, string> = {
  members: 'lg:max-w-[90rem]',
  site: 'lg:max-w-[90rem]',
  roles: 'lg:max-w-[57.5rem]',
  teams: 'lg:max-w-[57.5rem]',
  banks: 'lg:max-w-[57.5rem]',
  system: 'lg:max-w-[52.5rem]',
  email: 'lg:max-w-[52.5rem]',
  google: 'lg:max-w-[52.5rem]',
};

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400';

/** The member's own account, at the head of the sections: it opens the account dialog over this page. */
function AccountCard({ big = false }: { big?: boolean }) {
  const { member } = useAuth();
  const accountDialog = useAccountDialog();
  if (!member) return null;
  return (
    <Link
      {...accountDialog.link('profile')}
      className={`flex items-center gap-3 border border-slate-200 bg-white text-slate-900 transition-colors hover:bg-slate-50 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-100 dark:hover:bg-navy-700/60 ${focusRing} ${
        big ? 'min-h-16 rounded-2xl px-4' : 'min-h-[3.25rem] rounded-xl px-3'
      }`}
    >
      <Avatar name={member.fullName} url={member.avatarUrl} className={big ? 'h-9 w-9 text-sm' : 'h-7 w-7 text-xs'} />
      <span className="min-w-0 flex-1">
        <span className={`block truncate font-semibold ${big ? 'text-[15px]' : 'text-[13px]'}`}>Tài khoản của bạn</span>
        <span className={`block truncate text-slate-500 dark:text-slate-400 ${big ? 'text-[13px]' : 'text-xs'}`}>Hồ sơ, ngân hàng, mật khẩu</span>
      </span>
      {/* The whole card is the link; the narrow column keeps its room for the words. */}
      {big && <ChevronRight size={18} aria-hidden className="shrink-0 text-slate-500 dark:text-slate-400" />}
    </Link>
  );
}

/**
 * Cài đặt, the club's settings (Plan BJ, in the account dialog's language): on a computer a column
 * of sections with their icons, the member's own account at its head, beside the open section;
 * on a phone /settings is the list, each section opening on its own screen. The open section
 * lives in the URL (/settings?tab=email), so a link points straight at it and the phone's Back
 * returns to the list; each section only loads its own data. The app's sidebar folds here.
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
  const current = appData?.members.filter((m) => m.status === 'active' && m.active).length;
  const quick: Partial<Record<SettingsKey, string>> = { members: current === undefined ? undefined : String(current) };

  // A member's own account is the dialog now (Plan BI): the old address, and Cài đặt for someone with
  // no club section, open it over Cá nhân.
  if (params.get('tab') === 'account' || groups.length === 0) return <Navigate to={`${paths.portal}?settings=profile`} replace />;

  // A phone with no section asked for: the list, nothing else.
  if (!open) {
    return (
      <nav aria-label="Mục cài đặt" className={`${ui.page.read} space-y-5`} data-testid="settings-index">
        <AccountCard big />
        {groups.map((g, gi) => (
          <section key={g.label} aria-labelledby={`settings-g-${gi}`}>
            <h2 id={`settings-g-${gi}`} className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {g.label}
            </h2>
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-navy-700 dark:border-navy-700 dark:bg-navy-800">
              {g.sections.map((s) => {
                const Icon = ICON[s.key];
                return (
                  <li key={s.key}>
                    <Link to={href(s.key)} className={`flex min-h-14 w-full items-center gap-3.5 px-4 text-left transition-colors hover:bg-slate-50 dark:hover:bg-navy-700/50 ${focusRing} focus-visible:ring-inset`}>
                      <Icon size={20} aria-hidden className="shrink-0 text-brand-700 dark:text-brand-300" />
                      <span className="min-w-0 flex-1 text-[15px] font-medium text-slate-900 dark:text-slate-100">{s.label}</span>
                      {quick[s.key] && <span className="text-sm text-slate-500 dark:text-slate-400">{quick[s.key]}</span>}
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
    // From lg, as drawn (Plan BJ): the sections in a column against the folded sidebar, in its colours and
    // with its border so the two read as one surface in either theme, the open
    // one beside it with its title, what it holds, and its own buttons at the right.
    <div className={single ? ui.page.manage : 'lg:flex lg:items-start'}>
      {!single && (
        // Two layers, so Safari keeps the column in place while the page scrolls (18/10/2026: a sticky
        // column with negative margins rode up under the top bar there): the outer one runs the page's
        // height with the colour and the border (down through the page's 40 px foot, or the inner one is
        // pushed up as the page ends), the inner one sticks with no margins of its own.
        <div className="-mb-16 -ml-6 -mt-6 mr-10 hidden min-h-[calc(100dvh-4rem)] w-64 shrink-0 self-stretch border-r border-slate-200 bg-white lg:block dark:border-navy-800 dark:bg-navy-900">
          <nav aria-label="Mục cài đặt" className="sticky top-0 max-h-[calc(100dvh-4rem)] overflow-y-auto px-3 py-5" data-testid="settings-nav">
            <AccountCard />
            {groups.map((g) => (
              <div key={g.label}>
                <p className="px-3 pb-1.5 pt-4 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{g.label}</p>
                <ul className="space-y-0.5">
                  {g.sections.map((s) => {
                    const on = s.key === open.key;
                    const Icon = ICON[s.key];
                    return (
                      <li key={s.key}>
                        <Link
                          to={href(s.key)}
                          aria-current={on ? 'page' : undefined}
                          className={`flex h-[2.375rem] items-center gap-3 rounded-[10px] px-3 text-sm transition-colors ${focusRing} ${
                            on
                              ? 'bg-brand-100 font-semibold text-brand-800 dark:bg-brand-500/15 dark:text-brand-200'
                              : 'font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-navy-700/60 dark:hover:text-white'
                          }`}
                        >
                          <Icon size={18} aria-hidden className="shrink-0" />
                          <span className="truncate">{s.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
        </div>
      )}

      <section aria-labelledby="settings-title" className={`min-w-0 flex-1 lg:mx-auto ${WIDTH[open.key]} ${ui.stack}`} data-testid={`settings-${open.key}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2">
            {!single && (
              <Link to={paths.settings} aria-label="Về danh sách cài đặt" className={`${ui.iconButton} -ml-2 shrink-0 lg:hidden`}>
                <ChevronLeft size={20} />
              </Link>
            )}
            <div className="min-w-0">
              <h2 id="settings-title" className="text-[22px] font-bold leading-[1.875rem] text-slate-900 dark:text-white">{open.label}</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{about ?? open.about ?? open.hint}</p>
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
