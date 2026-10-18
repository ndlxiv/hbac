import { ERROR_MESSAGES, errorCodeOf, friendlyError, isEmail } from '@hbac/contract';
import { ChevronLeft, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { getApi } from '../../api';
import { OtpInput } from '../../components/ui/OtpInput';
import { TurnstileBox, type TurnstileHandle } from '../../components/ui/TurnstileBox';
import { useAuth } from '../../contexts/auth';
import { useToast } from '../../contexts/toast';
import { useKeepAppData } from '../../services/queries';
import { paths } from '../../routes/paths';
import { LoginArt, LoginBand, LoginFooter } from './LoginArt';
import * as ui from '../../components/ui/styles';

const FIELD = ui.auth.field;
const LABEL = ui.auth.label;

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
  // What went wrong is said in the form, under its title (as drawn, Plan BG),
  // and stays until they try again (UX audit, 17/10/2026: a toast gone after 3.5 s).
  const [formError, setFormError] = useState('');
  // The field the error is about, outlined in red (as drawn: a wrong password marks the password).
  const [invalid, setInvalid] = useState<'email' | 'password' | null>(null);
  const fail = (message: string, field: 'email' | 'password' | null = null) => {
    setFormError(message);
    setInvalid(field);
  };
  useEffect(() => {
    setFormError('');
    setInvalid(null);
  }, [mode, step]);
  const check = <TurnstileBox ref={bot} onReady={setHuman} />;

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => c - 1), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const doLogin = async () => {
    if (!human) return;
    if (busy) return;
    if (!isEmail(email)) return fail('Email không đúng định dạng.', 'email');
    if (!password) return fail('Vui lòng nhập mật khẩu.', 'password');
    setBusy(true);
    setFormError('');
    setInvalid(null);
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
        fail(friendlyError(e), errorCodeOf(e) === 'LOGIN_FAILED' ? 'password' : null);
      }
    } finally {
      bot.current?.reset();
      setBusy(false);
    }
  };

  const doRequestCode = async () => {
    if (!human) return;
    if (busy || cooldown > 0) return;
    if (!isEmail(email)) return fail('Email không đúng định dạng.', 'email');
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

  const title = mode === 'login' ? 'Đăng nhập vào HBAC Hub' : mode === 'reset' ? 'Đặt mật khẩu mới' : 'Đặt lại mật khẩu';
  const buttonClass = busy ? `${ui.auth.button} ${ui.auth.busy}` : ui.auth.button;
  const spinner = <Loader2 size={18} className="animate-spin" aria-hidden />;
  const backToLogin = (
    <button
      type="button"
      onClick={() => {
        setResetToken('');
        setMode('login');
        setStep(1);
      }}
      className={`flex w-fit items-center gap-1.5 ${ui.auth.link}`}
    >
      <ChevronLeft size={16} aria-hidden /> Quay lại đăng nhập
    </button>
  );
  const newPasswordFields = (onEnter: () => void) => (
    <>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="new-password" className={LABEL}>Mật khẩu mới</label>
        <input
          id="new-password"
          type="password"
          autoComplete="new-password"
          value={newPass}
          onChange={(e) => setNewPass(e.target.value)}
          placeholder="Ít nhất 8 ký tự"
          disabled={busy}
          className={FIELD}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="confirm-password" className={LABEL}>Nhập lại mật khẩu mới</label>
        <input
          id="confirm-password"
          type="password"
          autoComplete="new-password"
          value={confirmPass}
          onChange={(e) => setConfirmPass(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && onEnter()}
          disabled={busy}
          aria-invalid={!!confirmPass && newPass !== confirmPass}
          className={FIELD}
        />
        {confirmPass && newPass !== confirmPass && <p className="text-xs text-rose-700 dark:text-rose-300">Hai mật khẩu chưa khớp.</p>}
      </div>
    </>
  );

  return (
    // As drawn (Plan BG): from lg the club's dolphins at the left and the form at the right;
    // narrower, a navy band with the club's line and the form in a card over it.
    <main className="relative flex min-h-app flex-col bg-slate-50 lg:grid lg:grid-cols-2 dark:bg-navy-950">
      <LoginArt />
      <LoginBand />
      <div className="relative mx-4 mt-7 flex justify-center lg:m-0 lg:items-center lg:p-12">
        <div className="login-in flex w-full max-w-[400px] flex-col gap-4 rounded-3xl bg-white px-5 py-6 shadow-[0_20px_40px_-20px_rgba(10,37,64,0.45)] lg:gap-5 lg:rounded-none lg:bg-transparent lg:p-0 lg:shadow-none dark:bg-navy-800 lg:dark:bg-transparent">
          <div className="flex flex-col gap-1.5">
            <img src="/logo/ava.webp" alt="HBAC" width={44} height={44} decoding="async" className="mb-2.5 hidden h-11 w-11 rounded-full lg:block dark:lg:hidden" />
            <img src="/logo/ava-white.webp" alt="HBAC" width={44} height={44} decoding="async" className="mb-2.5 hidden h-11 w-11 rounded-full dark:lg:block" />
            {mode !== 'login' && <div className="mb-1">{backToLogin}</div>}
            <h1 className="text-[22px] font-extrabold leading-7 tracking-[-0.02em] text-slate-900 lg:text-[28px] lg:leading-9 dark:text-white">
              {mode === 'login' ? (
                <>
                  <span className="lg:hidden">Đăng nhập</span>
                  <span className="hidden lg:inline">{title}</span>
                </>
              ) : (
                title
              )}
            </h1>
          </div>
          {/* Under the title, as drawn: the first thing read on coming back to the form. */}
          {formError && (
            <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-[13px] leading-5 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200" data-testid="login-error">
              {formError}
            </p>
          )}

          {mode === 'login' && (
            <form
              noValidate
              className="flex flex-col gap-4 lg:gap-5"
              onSubmit={(e) => {
                e.preventDefault();
                void doLogin();
              }}
            >
              <div className="flex flex-col gap-1.5">
                <label htmlFor="login-email" className={LABEL}>Email</label>
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ten@hbac.io.vn"
                  disabled={busy}
                  aria-invalid={invalid === 'email'}
                  className={FIELD}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                {/* "Quên mật khẩu?" at the right of its label, as drawn. */}
                <div className="flex items-baseline justify-between gap-2">
                  <label htmlFor="login-password" className={LABEL}>Mật khẩu</label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setStep(1);
                    }}
                    className={ui.auth.link}
                  >
                    Quên mật khẩu?
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="login-password"
                    name="password"
                    autoComplete="current-password"
                    type={showPwd ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mật khẩu"
                    disabled={busy}
                    aria-invalid={invalid === 'password'}
                    className={`${FIELD} pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((s) => !s)}
                    aria-label={showPwd ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    title={showPwd ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-[10px] text-slate-500 transition-colors hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:text-slate-400 dark:hover:text-slate-200 dark:focus-visible:ring-brand-400"
                  >
                    {showPwd ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
                  </button>
                </div>
              </div>
              {check}
              <button type="submit" disabled={busy || !human} className={buttonClass}>
                {busy ? (
                  <>
                    {spinner} Đang đăng nhập…
                  </>
                ) : (
                  'Đăng nhập'
                )}
              </button>
            </form>
          )}

          {mode === 'reset' && (
            <div className="flex flex-col gap-4 lg:gap-5" data-testid="reset-form">
              {resetDead ? (
                <>
                  <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-[13px] leading-5 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                    {ERROR_MESSAGES.RESET_LINK_INVALID}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setResetToken('');
                      setMode('forgot');
                      setStep(1);
                    }}
                    className={ui.auth.button}
                  >
                    Nhận mã qua email
                  </button>
                </>
              ) : (
                <>
                  {newPasswordFields(() => void doResetWithLink())}
                  {check}
                  <button onClick={() => void doResetWithLink()} disabled={busy || !human} className={buttonClass}>
                    {busy && spinner} Đặt mật khẩu và đăng nhập
                  </button>
                </>
              )}
            </div>
          )}

          {mode === 'forgot' && (
            <div className="flex flex-col gap-4 lg:gap-5">
              {step === 1 ? (
                <>
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="forgot-email" className={LABEL}>Email</label>
                    <input
                      id="forgot-email"
                      type="email"
                      autoComplete="username"
                      inputMode="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && void doRequestCode()}
                      placeholder="ten@hbac.io.vn"
                      disabled={busy}
                      aria-invalid={invalid === 'email'}
                      className={FIELD}
                    />
                  </div>
                  {check}
                  <button onClick={() => void doRequestCode()} disabled={busy || cooldown > 0 || !human} className={buttonClass}>
                    {busy && spinner} {cooldown > 0 ? `Gửi lại sau ${cooldown}s` : 'Gửi mã qua email'}
                  </button>
                </>
              ) : (
                <>
                  <div className="flex flex-col gap-1.5">
                    <span className={LABEL}>Mã 6 số trong email</span>
                    <OtpInput value={code} onChange={setCode} length={6} />
                  </div>
                  {newPasswordFields(() => void doSetPassword())}
                  {check}
                  <button onClick={() => void doSetPassword()} disabled={busy || !human} className={buttonClass}>
                    {busy && spinner} Đặt mật khẩu và đăng nhập
                  </button>
                  <button
                    type="button"
                    onClick={() => void doRequestCode()}
                    disabled={busy || cooldown > 0 || !human}
                    className={`mx-auto ${ui.auth.link} disabled:cursor-not-allowed disabled:text-slate-500 disabled:no-underline dark:disabled:text-slate-400`}
                  >
                    {cooldown > 0 ? `Gửi lại mã sau ${cooldown}s` : 'Gửi lại mã'}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
      <LoginFooter />
    </main>
  );
}
