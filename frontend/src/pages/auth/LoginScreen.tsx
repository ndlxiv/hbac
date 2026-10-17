import { ERROR_MESSAGES, errorCodeOf, friendlyError, isEmail } from '@hbac/contract';
import { Eye, EyeOff, KeyRound, Loader2, LogIn, Lock, Mail } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { getApi } from '../../api';
import { OtpInput } from '../../components/ui/OtpInput';
import { TurnstileBox, type TurnstileHandle } from '../../components/ui/TurnstileBox';
import { useAuth } from '../../contexts/auth';
import { useToast } from '../../contexts/toast';
import { useKeepAppData } from '../../services/queries';
import { paths, publicPaths } from '../../routes/paths';
import * as ui from '../../components/ui/styles';

const FIELD = ui.field;
/** The app's own primary button, full width (Plan BD: brand, as every other main action). */
const PRIMARY_BTN = `${ui.button.primary} w-full`;

type Mode = 'login' | 'forgot' | 'reset';

/** Login / first-time password / forgot-password screen. */
export function LoginScreen() {
  const auth = useAuth();
  const keepAppData = useKeepAppData();
  const toast = useToast();
  const api = getApi();
  const navigate = useNavigate();
  const location = useLocation();

  /**
   * Where to go once signed in.
   *
   * RequireAuth stashes the path the visitor was trying to reach, so a link
   * straight to /dashboard survives the detour through this screen. Falling
   * back to the portal covers arriving here directly.
   */
  const from = (location.state as { from?: string } | null)?.from ?? paths.portal;

  // A password-reset link from an administrator's mail (Plan AG): /login?reset=<link>.
  // Read once, then taken out of the address bar so it is not left in history or copied along.
  const [resetToken, setResetToken] = useState(() => new URLSearchParams(location.search).get('reset') ?? '');
  const [resetDead, setResetDead] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(location.search).has('reset')) navigate(location.pathname, { replace: true, state: location.state });
  }, [location.search, location.pathname, location.state, navigate]);

  // The login screen is its own route now, so nothing unmounts it when a token
  // appears — it has to navigate away itself. Also covers landing here while
  // already signed in, except with a reset link in hand: that is for setting a password.
  useEffect(() => {
    if (auth.token && !resetToken) navigate(from, { replace: true });
  }, [auth.token, resetToken, from, navigate]);

  const [mode, setMode] = useState<Mode>(resetToken ? 'reset' : 'login');
  const [step, setStep] = useState<1 | 2>(1); // forgot: 1 = email, 2 = code + new password
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [code, setCode] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  // The bot check sits above each form's button; its token is spent by each request, so it is reset after every one.
  const bot = useRef<TurnstileHandle>(null);
  const [human, setHuman] = useState(false);
  const captcha = () => bot.current?.token() ?? Promise.resolve('');
  // What went wrong is said where the person is looking, above the button they pressed,
  // and stays until they try again (UX audit, 17/10/2026: a toast gone after 3.5 s).
  const [formError, setFormError] = useState('');
  const fail = (message: string) => {
    setFormError(message);
  };
  useEffect(() => setFormError(''), [mode, step]);
  const check = (
    <>
      {formError && (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-sm font-medium text-rose-800 dark:bg-rose-500/10 dark:text-rose-200" data-testid="login-error">
          {formError}
        </p>
      )}
      <TurnstileBox ref={bot} onReady={setHuman} />
    </>
  );

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => c - 1), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const doLogin = async () => {
    if (!human) return;
    if (busy) return;
    if (!isEmail(email)) return fail('Email không đúng định dạng.');
    if (!password) return fail('Vui lòng nhập mật khẩu.');
    setBusy(true);
    setFormError('');
    try {
      const res = await api.login(email.trim(), password, await captcha());
      // Signing in already returned the app data: it is used, not asked for again (Plan AU 1).
      keepAppData(res);
      auth.login(res.token, res.profile);
    } catch (e) {
      if (errorCodeOf(e) === 'NO_PASSWORD_SET') {
        toast.info(ERROR_MESSAGES.NO_PASSWORD_SET);
        setMode('forgot');
        setStep(1);
      } else {
        fail(friendlyError(e));
      }
    } finally {
      bot.current?.reset();
      setBusy(false);
    }
  };

  const doRequestCode = async () => {
    if (!human) return;
    if (busy || cooldown > 0) return;
    if (!isEmail(email)) return fail('Email không đúng định dạng.');
    setBusy(true);
    setFormError('');
    try {
      await api.requestPasswordCode(email.trim(), await captcha());
      toast.success('Đã gửi mã tới email (nếu email tồn tại). Kiểm tra hộp thư.');
      setStep(2);
      setCooldown(60);
    } catch (e) {
      // Cooldown means a code is already in flight — move to step 2 anyway.
      if (errorCodeOf(e) === 'OTP_COOLDOWN') {
        setStep(2);
        setCooldown(60);
      }
      fail(friendlyError(e));
    } finally {
      bot.current?.reset();
      setBusy(false);
    }
  };

  const doSetPassword = async () => {
    if (!human) return;
    if (busy) return;
    if (!code) return fail('Nhập mã xác nhận.');
    if (newPass.length < 8) return fail('Mật khẩu cần tối thiểu 8 ký tự.');
    if (newPass !== confirmPass) return fail('Mật khẩu xác nhận không khớp.');
    setBusy(true);
    setFormError('');
    try {
      const res = await api.setPasswordWithCode(email.trim(), code.trim(), newPass, await captcha());
      toast.success('Đặt mật khẩu thành công!');
      keepAppData(res);
      auth.login(res.token, res.profile);
    } catch (e) {
      fail(friendlyError(e));
    } finally {
      bot.current?.reset();
      setBusy(false);
    }
  };

  const doResetWithLink = async () => {
    if (!human || busy) return;
    if (newPass.length < 8) return fail('Mật khẩu cần tối thiểu 8 ký tự.');
    if (newPass !== confirmPass) return fail('Mật khẩu xác nhận không khớp.');
    setBusy(true);
    setFormError('');
    try {
      const res = await api.resetPasswordWithLink(resetToken, newPass, await captcha());
      toast.success('Đã đặt mật khẩu mới!');
      keepAppData(res);
      setResetToken('');
      auth.login(res.token, res.profile);
    } catch (e) {
      if (errorCodeOf(e) === 'RESET_LINK_INVALID') setResetDead(true);
      else fail(friendlyError(e));
    } finally {
      bot.current?.reset();
      setBusy(false);
    }
  };

  return (
    // Two halves from lg, as drawn (Plan BD): the club on navy at the left, the form at the right;
    // narrower, the form alone in its card.
    <main className="min-h-app grid grid-cols-1 bg-slate-50 lg:grid-cols-2 dark:bg-navy-950">
      <section aria-label="HBAC Hub" className="relative hidden flex-col justify-between overflow-hidden bg-navy-900 px-14 py-12 text-white lg:flex">
        <Link to={publicPaths.home} className="flex w-fit items-center gap-3 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300">
          <img src="/logo/ava-white.webp" alt="" width={44} height={44} decoding="async" className="h-11 w-11 rounded-full" />
          <span className="text-xl font-extrabold tracking-tight">HBAC Hub</span>
        </Link>
        <svg aria-hidden width="560" height="560" viewBox="0 0 560 560" className="pointer-events-none absolute -bottom-40 -right-40">
          <circle cx="280" cy="280" r="280" className="fill-brand-700/35" />
          <circle cx="280" cy="280" r="205" className="fill-brand-600/35" />
          <circle cx="280" cy="280" r="130" className="fill-brand-400/35" />
        </svg>
        <div className="relative max-w-md">
          <p className="text-4xl font-extrabold leading-tight tracking-tight">Khu thành viên của CLB HBAC</p>
          <p className="mt-4 text-base leading-relaxed text-slate-300">Bill và tiền chung, công việc, sự kiện, thông báo của CLB ở một chỗ.</p>
        </div>
        <p className="relative text-xs text-slate-400">
          © {new Date().getFullYear()} HUST Business Analytics Club ·{' '}
          <Link to={publicPaths.home} className="text-slate-300 underline-offset-2 hover:underline">Về trang chủ</Link>
        </p>
      </section>
      <div className="flex items-center justify-center p-4 sm:p-8">
      <div className="fade-in w-full max-w-sm space-y-5 rounded-3xl border border-slate-100 bg-white p-5 shadow-sm min-[400px]:p-8 lg:max-w-md lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none dark:border-navy-700 dark:bg-navy-800 lg:dark:bg-transparent">
        <div className="flex flex-col items-center gap-2 text-center lg:items-start lg:text-left">
          <Link to={publicPaths.home} aria-label="Về trang chủ" className="lg:hidden">
            <img src="/logo/ava.webp" alt="HBAC" width={56} height={56} decoding="async" className="h-14 w-14 rounded-full dark:hidden" />
          </Link>
          <Link to={publicPaths.home} aria-label="Về trang chủ" className="hidden dark:block lg:!hidden">
            <img src="/logo/ava-white.webp" alt="HBAC" width={56} height={56} decoding="async" className="h-14 w-14 rounded-full" />
          </Link>
          <div>
            {/* The club's name on a phone (its half is hidden there); what this screen does from lg. */}
            <h1 className="text-lg font-bold text-slate-800 lg:text-2xl lg:font-extrabold dark:text-white">
              <span className="lg:hidden">HBAC Hub</span>
              <span className="hidden lg:inline">{mode === 'login' ? 'Đăng nhập' : 'Đặt lại mật khẩu'}</span>
            </h1>
            <p className="text-xs font-medium text-slate-500 lg:mt-1 lg:text-sm lg:font-normal dark:text-brand-200/80 lg:dark:text-slate-400">
              <span className="lg:hidden">HUST Business Analytics Club</span>
              <span className="hidden lg:inline">{mode === 'login' ? 'Dùng email CLB đã mời bạn.' : 'Đặt mật khẩu mới cho tài khoản của bạn.'}</span>
            </p>
          </div>
        </div>

        {mode === 'login' && (
          <div className="space-y-3">
            <div>
              <label htmlFor="login-email" className={ui.label}>Email</label>
              <div className="relative">
                <Mail size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void doLogin()}
                  placeholder="email@hbac.hust"
                  className={`${FIELD} pl-9`}
                />
              </div>
            </div>
            <div>
              <label htmlFor="login-password" className={ui.label}>Mật khẩu</label>
              <div className="relative">
                <Lock size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
                <input
                  id="login-password"
                  name="password"
                  autoComplete="current-password"
                  type={showPwd ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void doLogin()}
                  placeholder="Mật khẩu"
                  className={`${FIELD} pl-9 pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((s) => !s)}
                  aria-label={showPwd ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  title={showPwd ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 dark:text-slate-400 transition-colors hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 dark:hover:text-slate-200"
                >
                  {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <div className="mt-1.5 text-right">
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setStep(1);
                  }}
                  className="-my-2 py-2 text-sm font-semibold text-brand-700 hover:underline dark:text-brand-400"
                >
                  Quên mật khẩu?
                </button>
              </div>
            </div>
            {check}
            <button onClick={() => void doLogin()} disabled={busy || !human} className={PRIMARY_BTN}>
              {busy ? <Loader2 size={18} className="animate-spin" /> : <LogIn size={18} />} Đăng nhập
            </button>
          </div>
        )}

        {mode === 'reset' && (
          <div className="space-y-3" data-testid="reset-form">
            <p className="text-center text-sm font-semibold text-slate-700 dark:text-slate-200">Đặt mật khẩu mới</p>
            {resetDead ? (
              <div className="space-y-3">
                <p role="alert" className="rounded-xl bg-amber-50 px-3 py-2.5 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                  {ERROR_MESSAGES.RESET_LINK_INVALID}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setResetToken('');
                    setMode('forgot');
                    setStep(1);
                  }}
                  className={PRIMARY_BTN}
                >
                  <Mail size={18} /> Nhận mã qua email
                </button>
              </div>
            ) : (
              <>
                <p className="text-center text-xs text-slate-500 dark:text-slate-400">Nhập mật khẩu mới hai lần; xong là vào hệ thống luôn.</p>
                <div>
                  <label htmlFor="reset-new" className={ui.label}>Mật khẩu mới</label>
                  <input
                    id="reset-new"
                    type="password"
                    autoComplete="new-password"
                    value={newPass}
                    onChange={(e) => setNewPass(e.target.value)}
                    placeholder="Tối thiểu 8 ký tự"
                    className={FIELD}
                  />
                </div>
                <div>
                  <label htmlFor="reset-confirm" className={ui.label}>Nhập lại mật khẩu</label>
                  <input
                    id="reset-confirm"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPass}
                    onChange={(e) => setConfirmPass(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && void doResetWithLink()}
                    placeholder="Nhập lại mật khẩu mới"
                    className={FIELD}
                  />
                  {confirmPass && newPass !== confirmPass && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">Hai mật khẩu chưa khớp.</p>}
                </div>
                {check}
                <button onClick={() => void doResetWithLink()} disabled={busy || !human} className={PRIMARY_BTN}>
                  {busy ? <Loader2 size={18} className="animate-spin" /> : <KeyRound size={18} />} Đặt mật khẩu &amp; đăng nhập
                </button>
              </>
            )}
          </div>
        )}

        {mode === 'forgot' && (
          <div className="space-y-3">
            <p className="text-center text-xs text-slate-500 dark:text-slate-400">
              {step === 1
                ? 'Nhập email để nhận mã đặt mật khẩu.'
                : 'Nhập mã 6 số đã gửi tới email và đặt mật khẩu mới.'}
            </p>
            {step === 1 ? (
              <>
                <div className="relative">
                  <Mail size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && void doRequestCode()}
                    placeholder="email@hbac.hust"
                    className={`${FIELD} pl-9`}
                  />
                </div>
                {check}
                <button onClick={() => void doRequestCode()} disabled={busy || cooldown > 0 || !human} className={PRIMARY_BTN}>
                  {busy ? <Loader2 size={18} className="animate-spin" /> : <Mail size={18} />}{' '}
                  {cooldown > 0 ? `Gửi lại sau ${cooldown}s` : 'Gửi mã'}
                </button>
              </>
            ) : (
              <>
                <OtpInput value={code} onChange={setCode} length={6} />
                <input
                  type="password"
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  placeholder="Mật khẩu mới (≥ 8 ký tự)"
                  className={FIELD}
                />
                <input
                  type="password"
                  value={confirmPass}
                  onChange={(e) => setConfirmPass(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void doSetPassword()}
                  placeholder="Nhập lại mật khẩu"
                  className={FIELD}
                />
                {check}
                <button onClick={() => void doSetPassword()} disabled={busy || !human} className={PRIMARY_BTN}>
                  {busy ? <Loader2 size={18} className="animate-spin" /> : <KeyRound size={18} />} Đặt mật khẩu & đăng
                  nhập
                </button>
                <button
                  onClick={() => void doRequestCode()}
                  disabled={busy || cooldown > 0 || !human}
                  className="w-full text-center text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  {cooldown > 0 ? `Gửi lại mã sau ${cooldown}s` : 'Gửi lại mã'}
                </button>
              </>
            )}
            <button
              onClick={() => {
                setMode('login');
                setStep(1);
              }}
              className="w-full text-center text-xs font-semibold text-brand-700 hover:underline dark:text-brand-400"
            >
              Quay lại đăng nhập
            </button>
          </div>
        )}
        <Link
          to={publicPaths.home}
          className="block text-center text-xs font-medium text-slate-500 lg:hidden dark:text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
        >
          ← Về trang chủ HBAC
        </Link>
      </div>
      </div>
    </main>
  );
}
