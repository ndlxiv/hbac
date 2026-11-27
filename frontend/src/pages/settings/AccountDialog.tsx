import { friendlyError, MAIL_GROUP_LABEL, MAIL_GROUPS, type Bank, type MailGroup } from '@hbac/contract';
import { BellRing, Camera, ChartColumn, ChevronLeft, ChevronRight, Info, Landmark, LayoutGrid, Loader2, Lock, Mail, ShieldCheck, Sheet, SunMoon, UserRound, Users, X, type LucideIcon } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { getApi } from '../../api';
import { Avatar } from '../../components/ui/Avatar';
import { Spinner } from '../../components/ui/Spinner';
import * as ui from '../../components/ui/styles';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useTheme, type ThemePreference } from '../../contexts/theme';
import { useToast } from '../../contexts/toast';
import { type AccountDialogState } from '../../hooks/use-account-dialog';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useMediaQuery } from '../../hooks/use-media-query';
import { useModal } from '../../hooks/use-modal';
import { useFieldErrors } from '../../hooks/use-field-errors';
import { FieldError, FormError } from '../../components/ui/FieldError';
import { useAdoptProfile, useAppData, useGenChipsOf, useMyMailPrefs, useSetMyAvatar, useSetMyMailPrefs } from '../../services/queries';
import { Switch } from './SchedulesPanel';
import { GenChips } from '../../components/ui/MemberBadges';
import { ACCOUNT_SECTIONS, MENU, SETTINGS_PARAM, accountView, withAccountDialog, type AccountSection, type AccountSectionKey, type SettingsEntry } from './account-dialog';
import { AvatarEditor } from './AvatarEditor';
import { SectionHead } from './settings-actions';
import { visibleGroups, type SettingsKey } from './settings-sections';

const ICONS: Record<AccountSectionKey | SettingsKey, LucideIcon> = {
  profile: UserRound,
  bank: Landmark,
  notifications: BellRing,
  password: Lock,
  appearance: SunMoon,
  members: Users,
  teams: LayoutGrid,
  roles: ShieldCheck,
  system: Info,
  email: Mail,
  google: Sheet,
  banks: Landmark,
  analytics: ChartColumn,
};
const iconOf = (key: string) => ICONS[key as AccountSectionKey | SettingsKey];
const THEME_LABEL: Record<ThemePreference, string> = { light: 'Sáng', dark: 'Tối', system: 'Theo máy' };

// The club's sections and what they load, only when one opens.
const ClubSection = lazy(() => import('./ClubSection').then((m) => ({ default: m.ClubSection })));

const groupHead = 'px-3 pb-1.5 pt-5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400';

/**
 * Cài đặt, every setting in one dialog over the screen (Plan BI; Plan BY, the user's word, 05/11/2026,
 * as Claude's settings): the member's own and the club's sections they may open. From lg a column of
 * sections beside the open one; on a phone the whole screen, the list first, then one section. What a
 * section does beyond its fields (a member's roles, a new Ban) opens a dialog over it. Unsaved changes
 * are asked about before they are left behind, since a press beside the dialog is an easy slip.
 */
export function AccountDialog() {
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const wide = useMediaQuery('(min-width: 1024px)');
  const { can, member, logout } = useAuth();
  const confirm = useConfirm();
  const groups = visibleGroups(can);
  const club = groups.flatMap((g) => g.sections);
  const view = accountView(params.get(SETTINGS_PARAM), wide, club);
  const clubOpen = club.find((s) => s.key === view?.key) ?? null;
  const depth = (location.state as AccountDialogState | null)?.acct ?? 0;

  // What a section adds to the head (its buttons, its own line), and whether it holds unsaved changes.
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [about, setAbout] = useState<string | null>(null);
  const dirty = useRef(false);
  const head = useMemo(() => ({ slot, setAbout, setDirty: (d: boolean) => { dirty.current = d; } }), [slot]);
  const mayLeave = async () => {
    if (!dirty.current) return true;
    const ok = await confirm('Các thay đổi chưa lưu sẽ mất.', { title: 'Rời mục này?', danger: true, confirmText: 'Rời đi' });
    if (ok) dirty.current = false;
    return ok;
  };

  // Back past every entry the dialog stands on; a dialog opened from a link goes away in place.
  const close = () => {
    void mayLeave().then((ok) => {
      if (!ok) return;
      if (depth > 0) navigate(-depth);
      else navigate({ search: withAccountDialog(location.search, null) }, { replace: true, state: location.state });
    });
  };
  // A computer swaps sections in place; a phone steps from the list into one, so Back returns to the list.
  const go = (key: string) => {
    void mayLeave().then((ok) => {
      if (!ok) return;
      const step = !wide && key !== MENU && view === null;
      navigate(
        { search: withAccountDialog(location.search, key) },
        { replace: !step, state: { ...((location.state as object | null) ?? {}), acct: step ? depth + 1 : depth } },
      );
    });
  };

  const ref = useModal<HTMLDivElement>(close, view !== undefined);
  // Moving between the list and a section on a phone: the new heading is read out.
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    heading.current?.focus({ preventScroll: true });
  }, [view?.key]);

  if (view === undefined || !member) return null;

  const body = view && (
    clubOpen ? (
      <SectionHead.Provider value={head}>
        {/* The top space is inside, not on the scroller: a sticky head stops at a scroller's padding, and rows showed above it. */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-8 lg:px-8">
          <div className="pt-4 lg:pt-5">
            <Suspense fallback={<Spinner />}>
              <ClubSection section={clubOpen.key} />
            </Suspense>
          </div>
        </div>
      </SectionHead.Provider>
    ) : (
      <SectionBody section={view as AccountSection} />
    )
  );
  const line = clubOpen ? about ?? clubOpen.about ?? clubOpen.hint : null;

  if (wide) {
    const navRow = (s: SettingsEntry) => {
      const Icon = iconOf(s.key);
      const on = s.key === view?.key;
      return (
        <li key={s.key}>
          <button
            type="button"
            onClick={() => go(s.key)}
            aria-current={on ? 'page' : undefined}
            className={`flex h-10 w-full items-center gap-3 rounded-[10px] px-3 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
              on
                ? 'bg-brand-100 font-semibold text-brand-800 dark:bg-brand-500/15 dark:text-brand-200'
                : 'font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-navy-700'
            }`}
          >
            <Icon size={18} aria-hidden className="shrink-0" /> <span className="truncate">{s.label}</span>
          </button>
        </li>
      );
    };
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
        <div className="overlay-in absolute inset-0 bg-slate-900/45 dark:bg-navy-950/70" onClick={close} />
        <div
          ref={ref}
          role="dialog"
          aria-modal="true"
          aria-labelledby="account-dialog-title"
          className={`modal-in relative flex h-[min(52rem,calc(100dvh-3rem))] w-full overflow-hidden rounded-3xl bg-white shadow-[0_24px_64px_-12px_rgba(15,23,42,0.35)] dark:bg-navy-800 ${groups.length > 0 ? 'max-w-[80rem]' : 'max-w-[60rem]'}`}
          data-testid="account-dialog"
        >
          <nav aria-label="Mục cài đặt" className="flex w-[15.5rem] shrink-0 flex-col overflow-y-auto border-r border-slate-200 bg-slate-50 px-3 py-6 dark:border-navy-700 dark:bg-navy-900">
            <h2 id="account-dialog-title" className="mx-3 mb-4 text-xl font-bold text-slate-900 dark:text-white">Cài đặt</h2>
            {groups.length > 0 && <p className={`${groupHead} !pt-0`}>Tài khoản</p>}
            <ul className="space-y-0.5">{ACCOUNT_SECTIONS.map(navRow)}</ul>
            {groups.map((g) => (
              <div key={g.label}>
                <p className={groupHead}>{g.label}</p>
                <ul className="space-y-0.5">{g.sections.map(navRow)}</ul>
              </div>
            ))}
          </nav>
          <section aria-labelledby="account-section-title" className="flex min-w-0 flex-1 flex-col">
            <div className="flex min-h-[4.75rem] shrink-0 items-center justify-between gap-4 border-b border-slate-100 py-3 pl-8 pr-5 dark:border-navy-700">
              <div className="min-w-0">
                <h3 ref={heading} tabIndex={-1} data-autofocus id="account-section-title" className="text-lg font-bold text-slate-900 focus:outline-none dark:text-white">
                  {view?.label}
                </h3>
                {line && <p className="mt-0.5 text-[13px] text-slate-600 dark:text-slate-300">{line}</p>}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <div ref={setSlot} className="flex flex-wrap items-center justify-end gap-2 empty:hidden" />
                <button type="button" onClick={close} aria-label="Đóng cài đặt" className={ui.iconButton}>
                  <X size={20} aria-hidden />
                </button>
              </div>
            </div>
            {body}
          </section>
        </div>
      </div>
    );
  }

  // A phone: the whole screen, the list first, then one section with a way back.
  const listRow = (s: SettingsEntry) => {
    const Icon = iconOf(s.key);
    return (
      <button
        key={s.key}
        type="button"
        onClick={() => go(s.key)}
        className="flex min-h-14 w-full items-center gap-3.5 px-4 text-left text-[15px] font-medium text-slate-900 transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none dark:text-slate-100 dark:hover:bg-navy-700 dark:focus-visible:bg-navy-700"
      >
        <Icon size={20} aria-hidden className="shrink-0 text-brand-700 dark:text-brand-300" />
        <span className="flex-1">{s.label}</span>
        {s.key === 'appearance' && <ThemeNow />}
        <ChevronRight size={18} aria-hidden className="shrink-0 text-slate-500 dark:text-slate-400" />
      </button>
    );
  };
  const listBox = 'divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-navy-700 dark:border-navy-700 dark:bg-navy-800';
  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-dialog-title"
      className={`fixed inset-0 z-[100] flex flex-col ${view ? 'bg-white dark:bg-navy-800' : 'bg-slate-50 dark:bg-navy-950'}`}
      data-testid="account-dialog"
    >
      <div className="flex h-14 shrink-0 items-center gap-1 border-b border-slate-200 bg-white px-2 dark:border-navy-700 dark:bg-navy-800">
        {view && (
          <button type="button" onClick={() => (depth > 1 ? navigate(-1) : go(MENU))} aria-label="Quay lại danh sách cài đặt" className={ui.iconButton}>
            <ChevronLeft size={22} aria-hidden />
          </button>
        )}
        <h2 ref={heading} tabIndex={-1} data-autofocus id="account-dialog-title" className={`flex-1 truncate text-[17px] font-bold text-slate-900 focus:outline-none dark:text-white ${view ? '' : 'pl-2'}`}>
          {view?.label ?? 'Cài đặt'}
        </h2>
        <button type="button" onClick={close} aria-label="Đóng cài đặt" className={ui.iconButton}>
          <X size={20} aria-hidden />
        </button>
      </div>
      {clubOpen && (
        <div className="shrink-0 space-y-2 border-b border-slate-100 px-4 py-2 dark:border-navy-700">
          {line && <p className="text-[13px] text-slate-600 dark:text-slate-300">{line}</p>}
          <div ref={setSlot} className="flex flex-wrap items-center gap-2 empty:hidden" />
        </div>
      )}
      {view ? (
        body
      ) : (
        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 dark:border-navy-700 dark:bg-navy-800">
            <Avatar name={member.fullName} url={member.avatarUrl} className="h-[52px] w-[52px] text-xl" />
            <span className="min-w-0">
              <span className="block truncate text-base font-bold text-slate-900 dark:text-white">{member.fullName}</span>
              <span className="block truncate text-[13px] text-slate-500 dark:text-slate-400">{member.email}</span>
            </span>
          </div>
          <nav aria-label="Mục cài đặt" className="space-y-5">
            <section>
              {groups.length > 0 && <h3 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Tài khoản</h3>}
              <div className={listBox}>{ACCOUNT_SECTIONS.map(listRow)}</div>
            </section>
            {groups.map((g) => (
              <section key={g.label}>
                <h3 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{g.label}</h3>
                <div className={listBox}>{g.sections.map(listRow)}</div>
              </section>
            ))}
          </nav>
          <button type="button" onClick={logout} className={`${ui.button.dangerSoft} min-h-[52px] w-full rounded-2xl text-[15px]`}>
            Đăng xuất
          </button>
        </div>
      )}
    </div>
  );
}

function ThemeNow() {
  const { preference } = useTheme();
  return <span className="text-sm text-slate-500 dark:text-slate-400">{THEME_LABEL[preference]}</span>;
}

function SectionBody({ section }: { section: AccountSection }) {
  const { data: appData } = useAppData();
  if (section.key === 'bank') return <BankSection banks={appData?.banks ?? []} />;
  return (
    // Rows fill the panel whatever its width (Plan CN 7): capped at 48 rem, an administrator's wider dialog left a
    // band of white at the right of Hồ sơ, Mật khẩu and Giao diện.
    <div className="flex-1 overflow-y-auto px-5 pb-8 pt-1 lg:px-10 lg:pt-2">
      {section.key === 'profile' && <ProfileSection />}
      {section.key === 'notifications' && <MailPrefsSection />}
      {section.key === 'password' && <PasswordSection />}
      {section.key === 'appearance' && <AppearanceSection />}
    </div>
  );
}

/** One setting: its name and a line at the left, its value or field at the right (stacked on a phone). */
function Row({ label, hint, htmlFor, align = 'center', children }: { label: string; hint?: string; htmlFor?: string; align?: 'center' | 'start'; children: ReactNode }) {
  return (
    // Name and line at the left (2 parts), the value or field at the right (3 parts): fields get the room, not white space.
    <div className={`grid gap-2.5 border-b border-slate-100 py-5 last:border-b-0 lg:grid-cols-[minmax(12rem,2fr)_minmax(0,3fr)] lg:gap-8 lg:py-[1.375rem] dark:border-navy-700 ${align === 'start' ? 'lg:items-start' : 'lg:items-center'}`}>
      <div>
        {htmlFor ? (
          <label htmlFor={htmlFor} className="text-sm font-semibold text-slate-900 dark:text-slate-100">{label}</label>
        ) : (
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{label}</p>
        )}
        {hint && <p className="mt-1 text-[13px] leading-5 text-slate-500 dark:text-slate-400">{hint}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

// Values start where the fields of the other sections start, at the left of the second column (Plan CN 7): pushed to
// the right edge, they sat a long way from their names and did not line up with Ngân hàng's fields.
const value = 'text-sm text-slate-900 dark:text-slate-100';

function ProfileSection() {
  const { member } = useAuth();
  const { data: appData } = useAppData();
  const genLabels = useGenChipsOf();
  const confirm = useConfirm();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const save = useSetMyAvatar();
  const [editing, setEditing] = useState(false);
  if (!member) return null;
  const team = appData?.teams.find((t) => t.id === member.teamId)?.name;
  const roles = member.roles.map((r) => r.name);

  const remove = async () => {
    if (!(await confirm('Gỡ ảnh đại diện? Mọi người sẽ thấy chữ cái đầu tên bạn.', { title: 'Gỡ ảnh', danger: true, confirmText: 'Gỡ ảnh' }))) return;
    try {
      await save.mutateAsync(null);
      toast.success('Đã gỡ ảnh đại diện');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  return (
    <>
      <Row label="Ảnh đại diện" hint="Hiện ở khoản, công việc và thông báo. Trang công khai không hiện.">
        <div className="flex flex-wrap items-center gap-3" data-testid="account-avatar">
          <Avatar name={member.fullName} url={member.avatarUrl} className="h-14 w-14 text-[22px]" />
          <button type="button" onClick={() => setEditing(true)} className={`${ui.button.secondarySm} border border-slate-200 bg-white dark:border-navy-600 dark:bg-navy-800`}>
            <Camera size={16} aria-hidden /> {member.avatarUrl ? 'Đổi ảnh' : 'Thêm ảnh'}
          </button>
          {member.avatarUrl && (
            <button type="button" onClick={() => void remove()} disabled={save.isPending} className="-my-2 min-h-11 rounded-xl px-2.5 text-sm font-semibold text-slate-600 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 disabled:opacity-60 dark:text-slate-300 dark:hover:text-white dark:focus-visible:ring-brand-400">
              Gỡ ảnh
            </button>
          )}
        </div>
      </Row>
      {editing && <AvatarEditor onClose={() => setEditing(false)} />}
      <Row label="Họ và tên">
        <p className={value}>{member.fullName}</p>
      </Row>
      <Row label="Email đăng nhập" hint="Mail của CLB và lời nhắc gửi về đây.">
        <p className={`${value} break-all`}>{member.email}</p>
      </Row>
      <Row label="Vai trò">
        <div className="flex flex-wrap gap-2">
          {(roles.length ? roles : ['Thành viên']).map((r) => (
            <span key={r} className="inline-flex h-7 items-center rounded-full bg-slate-100 px-3 text-[13px] font-semibold text-slate-700 dark:bg-navy-700 dark:text-slate-200">
              {r}
            </span>
          ))}
        </div>
      </Row>
      <Row label="Ban">
        <p className={value}>{team ?? 'Chưa vào ban nào'}</p>
      </Row>
      <Row label="Gen">
        {genLabels.ofIds(member.genIds ?? []).length ? <GenChips chips={genLabels.ofIds(member.genIds ?? [])} className="h-7" /> : <p className={value}>Chưa có</p>}
      </Row>
      <Link to={`/members/${member.publicId}`} className="mt-5 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-700 hover:text-brand-800 hover:underline dark:text-brand-300">
        Xem trang hồ sơ của bạn <ChevronRight size={16} aria-hidden />
      </Link>
    </>
  );
}

function BankSection({ banks }: { banks: Bank[] }) {
  const { member } = useAuth();
  const adoptProfile = useAdoptProfile();
  const handleAuthError = useAuthGuard();
  const toast = useToast();
  const saved = { owner: member?.bankOwner ?? '', code: member?.bankCode ?? '', number: member?.bankNumber ?? '' };
  const [owner, setOwner] = useState(saved.owner);
  const [code, setCode] = useState(saved.code);
  const [number, setNumber] = useState(saved.number);
  const [saving, setSaving] = useState(false);
  // The server names the input a refusal is about (Plan CN 3).
  const fe = useFieldErrors({ ids: { bankOwner: 'acc-owner', bankCode: 'acc-bank', bankNumber: 'acc-number' } });
  const dirty = owner !== saved.owner || code !== saved.code || number !== saved.number;

  const save = async () => {
    if (saving || !dirty) return;
    setSaving(true);
    fe.clear();
    try {
      const profile = await getApi().updateMyBank({ bankOwner: owner, bankCode: code, bankNumber: number });
      if (profile) {
        adoptProfile(profile);
        setOwner(profile.bankOwner);
        setCode(profile.bankCode);
        setNumber(profile.bankNumber);
      }
      toast.success('Đã lưu ngân hàng nhận tiền');
    } catch (e) {
      if (!handleAuthError(e)) fe.fail(e);
    } finally {
      setSaving(false);
    }
  };
  const reset = () => {
    setOwner(saved.owner);
    setCode(saved.code);
    setNumber(saved.number);
  };

  // A sample of the code others scan to pay you, from what is saved: the same image service the
  // bills use, with no amount and no message.
  const sampleQr =
    saved.code && saved.number ? `https://img.vietqr.io/image/${encodeURIComponent(saved.code)}-${encodeURIComponent(saved.number)}-qr_only.png` : '';

  return (
    <>
      {/* The same width and top as the other sections (Plan CN 7): its fields line up with Hồ sơ's values. */}
      <div className="flex-1 overflow-y-auto px-5 pb-6 pt-1 lg:px-10 lg:pt-2">
        <p className="mb-1.5 mt-4 rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-3 text-[13px] leading-5 text-brand-800 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200">
          Cần đủ ba ô trước khi tạo khoản. Số tài khoản dùng để tạo mã QR khi người khác trả tiền cho bạn; chỉ người duyệt khoản thấy nó.
        </p>
        <div className="mt-3"><FormError id={fe.formErrorId} message={fe.formError} /></div>
        <Row label="Chủ tài khoản" hint="Viết như trên thẻ, không dấu." htmlFor="acc-owner">
          <input {...fe.props('bankOwner')} value={owner} onChange={(e) => { setOwner(e.target.value); fe.touch('bankOwner'); }} placeholder="VD: NGUYEN VAN AN" className={ui.field} />
          <FieldError {...fe.slot('bankOwner')} />
        </Row>
        <Row label="Ngân hàng" htmlFor="acc-bank">
          {banks.length > 0 ? (
            <select {...fe.props('bankCode')} value={code} onChange={(e) => { setCode(e.target.value); fe.touch('bankCode'); }} className={`${ui.field} pr-9`}>
              <option value="">Chọn ngân hàng</option>
              {banks.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
          ) : (
            <input {...fe.props('bankCode')} value={code} onChange={(e) => { setCode(e.target.value); fe.touch('bankCode'); }} placeholder="Mã ngân hàng (VD: 970423)" className={ui.field} />
          )}
          <FieldError {...fe.slot('bankCode')} />
        </Row>
        <Row label="Số tài khoản" htmlFor="acc-number">
          <input {...fe.props('bankNumber')} value={number} onChange={(e) => { setNumber(e.target.value); fe.touch('bankNumber'); }} inputMode="numeric" placeholder="Số tài khoản" className={ui.field} />
          <FieldError {...fe.slot('bankNumber')} />
        </Row>
        {sampleQr && (
          <Row label="Mã QR mẫu" hint="Quét thử bằng app ngân hàng để chắc số tài khoản đúng.">
            <div className="w-fit rounded-2xl border border-slate-200 bg-white p-2.5 dark:border-navy-600">
              <img
                src={sampleQr}
                alt="Mã QR mẫu của tài khoản đã lưu"
                width={112}
                height={112}
                loading="lazy"
                className="h-28 w-28"
                onError={(e) => {
                  e.currentTarget.style.visibility = 'hidden';
                }}
              />
            </div>
          </Row>
        )}
      </div>
      <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:h-[4.5rem] lg:pb-3 lg:pl-10 lg:pr-6 dark:border-navy-700 dark:bg-navy-800">
        <span className="hidden text-[13px] text-slate-500 lg:block dark:text-slate-400">{dirty ? 'Có thay đổi chưa lưu' : ''}</span>
        <span className="flex flex-1 gap-2.5 lg:flex-none">
          <button type="button" onClick={reset} disabled={!dirty || saving} className={`${ui.button.secondary} hidden lg:inline-flex`}>
            Huỷ
          </button>
          <button type="button" onClick={() => void save()} disabled={!dirty || saving} className={`${ui.button.primary} w-full lg:w-auto`} data-testid="bank-save">
            {saving && <Loader2 size={16} className="animate-spin" aria-hidden />} Lưu thay đổi
          </button>
        </span>
      </div>
    </>
  );
}

function PasswordSection() {
  const { setToken, logout } = useAuth();
  const handleAuthError = useAuthGuard();
  const toast = useToast();
  const [oldPwd, setOldPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const clear = () => {
    setOldPwd('');
    setNewPwd('');
    setConfirmPwd('');
    setError('');
  };

  const submit = async () => {
    if (saving) return;
    if (!oldPwd) return setError('Nhập mật khẩu hiện tại.');
    if (newPwd.length < 8) return setError('Mật khẩu mới cần ít nhất 8 ký tự.');
    if (newPwd !== confirmPwd) return setError('Hai mật khẩu mới chưa khớp.');
    setSaving(true);
    setError('');
    try {
      const res = await getApi().changePassword(oldPwd, newPwd);
      // The old token was just revoked; adopt the replacement so the session lives on.
      if (res?.token) setToken(res.token);
      toast.success('Đã đổi mật khẩu');
      clear();
    } catch (e) {
      if (!handleAuthError(e)) setError(friendlyError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Row label="Đổi mật khẩu" hint="Ít nhất 8 ký tự. Đổi xong, các máy khác đang đăng nhập phải đăng nhập lại." align="start">
        <form
          noValidate
          className="flex flex-col gap-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          {error && (
            <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] leading-5 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
              {error}
            </p>
          )}
          <div>
            <label htmlFor="acc-pass-current" className={ui.label}>Mật khẩu hiện tại</label>
            {/* autoComplete="new-password" stops the browser autofilling the saved login password here. */}
            <input id="acc-pass-current" type="password" autoComplete="new-password" value={oldPwd} onChange={(e) => setOldPwd(e.target.value)} className={ui.field} />
          </div>
          <div>
            <label htmlFor="acc-pass-new" className={ui.label}>Mật khẩu mới</label>
            <input id="acc-pass-new" type="password" autoComplete="new-password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} className={ui.field} />
          </div>
          <div>
            <label htmlFor="acc-pass-confirm" className={ui.label}>Nhập lại mật khẩu mới</label>
            <input id="acc-pass-confirm" type="password" autoComplete="new-password" value={confirmPwd} onChange={(e) => setConfirmPwd(e.target.value)} className={ui.field} />
          </div>
          <div className="mt-1 flex justify-end gap-2.5">
            <button type="button" onClick={clear} disabled={saving || (!oldPwd && !newPwd && !confirmPwd)} className={ui.button.secondary}>
              Huỷ
            </button>
            <button type="submit" disabled={saving} className={ui.button.primary}>
              {saving && <Loader2 size={16} className="animate-spin" aria-hidden />} Đổi mật khẩu
            </button>
          </div>
        </form>
      </Row>
      <Row label="Đăng xuất" hint="Thoát khỏi HBAC Hub trên máy này.">
        <div>
          <button type="button" onClick={logout} className={ui.button.dangerSoft}>
            Đăng xuất
          </button>
        </div>
      </Row>
    </>
  );
}

/**
 * What of the club's mail the member wants (Plan CL 3): one switch per group, saved as it is pressed. Turning a group
 * off stops its mail only; the notification still reaches the bell.
 */
function MailPrefsSection() {
  const prefs = useMyMailPrefs();
  const save = useSetMyMailPrefs();
  const { member } = useAuth();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const off = save.isPending && save.variables ? save.variables : (prefs.data?.off ?? []);
  const toggle = async (group: MailGroup, on: boolean) => {
    const next = on ? off.filter((g) => g !== group) : [...off, group];
    try {
      await save.mutateAsync(next);
      toast.success(on ? `Đã bật mail ${MAIL_GROUP_LABEL[group].title}` : `Đã tắt mail ${MAIL_GROUP_LABEL[group].title}`);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };
  if (prefs.isError) {
    return (
      <div role="alert" className="py-8 text-sm text-slate-600 dark:text-slate-300">
        Chưa đọc được cài đặt mail: {friendlyError(prefs.error)}{' '}
        <button type="button" onClick={() => void prefs.refetch()} className="font-semibold text-brand-700 underline dark:text-brand-300">Thử lại</button>
      </div>
    );
  }
  return (
    <>
      <p className="mt-4 rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-3 text-[13px] leading-5 text-brand-800 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200">
        Mail gửi tới {member?.email || 'email của bạn'}. Tắt một nhóm thì không nhận mail nhóm đó, thông báo trong app vẫn đến như thường.
      </p>
      {MAIL_GROUPS.map((g) => (
        <Row key={g} label={MAIL_GROUP_LABEL[g].title} hint={MAIL_GROUP_LABEL[g].about}>
          <Switch on={!off.includes(g)} label={`Mail ${MAIL_GROUP_LABEL[g].title}`} disabled={prefs.isPending || save.isPending} onChange={(v) => void toggle(g, v)} />
        </Row>
      ))}
    </>
  );
}

function AppearanceSection() {
  const { preference, setPreference } = useTheme();
  const options: { key: ThemePreference; preview: ReactNode }[] = [
    {
      key: 'light',
      preview: (
        <span className="flex h-full gap-2 bg-slate-50 p-3">
          <span className="w-8 rounded-md border border-slate-200 bg-white" />
          <span className="flex flex-1 flex-col gap-1.5">
            <span className="h-2.5 w-3/5 rounded bg-slate-300" />
            <span className="flex-1 rounded-lg border border-slate-200 bg-white" />
          </span>
        </span>
      ),
    },
    {
      key: 'dark',
      preview: (
        <span className="flex h-full gap-2 bg-navy-950 p-3">
          <span className="w-8 rounded-md border border-navy-700 bg-navy-900" />
          <span className="flex flex-1 flex-col gap-1.5">
            <span className="h-2.5 w-3/5 rounded bg-navy-600" />
            <span className="flex-1 rounded-lg border border-navy-700 bg-navy-800" />
          </span>
        </span>
      ),
    },
    {
      key: 'system',
      preview: (
        <span className="flex h-full">
          <span className="flex flex-1 bg-slate-50 py-3 pl-3">
            <span className="flex-1 rounded-l-lg border border-r-0 border-slate-200 bg-white" />
          </span>
          <span className="flex flex-1 bg-navy-950 py-3 pr-3">
            <span className="flex-1 rounded-r-lg border border-l-0 border-navy-700 bg-navy-800" />
          </span>
        </span>
      ),
    },
  ];
  return (
    <fieldset className="py-5 lg:py-[1.375rem]">
      <legend className="float-left w-full text-sm font-semibold text-slate-900 dark:text-slate-100">Chế độ màu</legend>
      <p className="clear-both pt-1 text-[13px] leading-5 text-slate-500 dark:text-slate-400">Chỉ đổi trên máy này.</p>
      <div className="mt-4 grid grid-cols-3 gap-3 lg:gap-4">
        {options.map((o) => {
          const on = preference === o.key;
          return (
            <label key={o.key} className="flex cursor-pointer flex-col gap-2.5">
              <span
                className={`block h-20 overflow-hidden rounded-[14px] lg:h-28 ${
                  on ? 'border-2 border-brand-600 ring-4 ring-brand-500/20 dark:border-brand-400' : 'border border-slate-300 dark:border-navy-600'
                }`}
              >
                {o.preview}
              </span>
              <span className={`flex items-center gap-2 text-sm ${on ? 'font-semibold text-brand-800 dark:text-brand-200' : 'font-medium text-slate-700 dark:text-slate-300'}`}>
                <input type="radio" name="theme" checked={on} onChange={() => setPreference(o.key)} />
                {THEME_LABEL[o.key]}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
