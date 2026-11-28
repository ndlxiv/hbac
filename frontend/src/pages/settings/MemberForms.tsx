import { fieldOf, friendlyError, type Member } from '@hbac/contract';
import { AlertCircle, Loader2, User, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { getApi } from '../../api';
import { Modal } from '../../components/ui/Modal';
import * as ui from '../../components/ui/styles';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useGenChipsOf } from '../../services/queries';

/**
 * A field that says what is wrong only once the person is done with it (Plan CC, modern-web-guidance
 * "validate-input-after-interaction"): the browser's own constraints (`required`, `type="email"`) decide,
 * nothing shows while typing the first time (validity.valid is read, never checkValidity(), whose invalid
 * event would mark the field as left), then the message stands under the field in words with an
 * icon, is read with it (`aria-describedby`, only while it is wrong) and goes as soon as it is right.
 */
function Field({ label, value, onChange, type = 'text', required = true, message, autoFocus = false, touched, onTouch, refusal = '' }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: 'text' | 'email';
  required?: boolean;
  /** What to say when the browser finds it wrong. */
  message: string;
  autoFocus?: boolean;
  touched: boolean;
  onTouch: () => void;
  /** What the server refused this field for (Plan CN 3): outlined, written under it, focused. */
  refusal?: string;
}) {
  const id = useId();
  const [valid, setValid] = useState(true);
  const input = useRef<HTMLInputElement>(null);
  const wrong = (touched && !valid) || refusal !== '';
  useEffect(() => {
    if (refusal) input.current?.focus();
  }, [refusal]);
  return (
    <div>
      <label htmlFor={id} className={ui.label}>{label}</label>
      <input
        ref={input}
        id={id}
        type={type}
        value={value}
        required={required}
        autoComplete="off"
        data-autofocus={autoFocus || undefined}
        onChange={(e) => {
          onChange(e.target.value);
          setValid(e.target.validity.valid);
        }}
        onBlur={(e) => {
          setValid(e.target.validity.valid);
          onTouch();
        }}
        onInvalid={() => {
          setValid(false);
          onTouch();
        }}
        aria-invalid={wrong || undefined}
        aria-describedby={wrong ? `${id}-error` : undefined}
        className={ui.field}
      />
      {wrong && (
        <p id={`${id}-error`} className="mt-1 flex items-center gap-1 text-[13px] font-medium text-rose-700 dark:text-rose-300">
          <AlertCircle size={14} aria-label="Lỗi" className="shrink-0" /> {refusal || message}
        </p>
      )}
    </div>
  );
}

/** Which fields were left; all of them once a send is tried. */
function useTouched<K extends string>() {
  const [touched, setTouched] = useState<Partial<Record<K, boolean>>>({});
  return {
    touched: (k: K) => Boolean(touched[k]),
    touch: (k: K) => setTouched((t) => (t[k] ? t : { ...t, [k]: true })),
    reset: () => setTouched({}),
  };
}

const NAME_MESSAGE = 'Nhập họ tên';
const EMAIL_MESSAGE = 'Nhập một email đúng dạng, ví dụ ten@gmail.com';

/**
 * Adding one member: name and email only (bank details are theirs to fill in). What stops it is said in the
 * form, beside the field, not only in a toast (ui-conventions); a refusal from the server too.
 */
export function AddMemberForm({ onAdded }: { onAdded: () => void }) {
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<{ field: string | null; message: string } | null>(null);
  const fields = useTouched<'name' | 'email'>();
  const form = useRef<HTMLFormElement>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setRefused(null);
    if (!form.current?.checkValidity()) {
      fields.touch('name');
      fields.touch('email');
      form.current?.querySelector<HTMLElement>(':invalid')?.focus();
      return;
    }
    setBusy(true);
    try {
      await getApi().addMember({ fullName: fullName.trim(), email: email.trim() });
      toast.success(`Đã thêm ${fullName.trim()}`);
      setFullName('');
      setEmail('');
      fields.reset();
      onAdded();
    } catch (err) {
      if (!handleAuthError(err)) setRefused({ field: fieldOf(err), message: friendlyError(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      ref={form}
      id="member-add"
      noValidate
      onSubmit={(e) => void submit(e)}
      className="grid gap-3 rounded-t-2xl border-b border-slate-100 bg-slate-50 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-start dark:border-navy-700 dark:bg-navy-900/60"
      data-testid="member-add-form"
    >
      <Field label="Họ tên" value={fullName} onChange={(v) => { setFullName(v); setRefused((r) => (r?.field === 'fullName' ? null : r)); }} refusal={refused?.field === 'fullName' ? refused.message : ''} message={NAME_MESSAGE} autoFocus touched={fields.touched('name')} onTouch={() => fields.touch('name')} />
      <Field label="Email" type="email" value={email} onChange={(v) => { setEmail(v); setRefused((r) => (r?.field === 'email' ? null : r)); }} refusal={refused?.field === 'email' ? refused.message : ''} message={EMAIL_MESSAGE} touched={fields.touched('email')} onTouch={() => fields.touch('email')} />
      <button type="submit" disabled={busy} className={`${ui.button.primary} sm:mt-[18px]`}>
        {busy ? <Loader2 size={16} className="animate-spin" /> : <User size={16} aria-hidden />} Thêm
      </button>
      {refused && refused.field !== 'fullName' && refused.field !== 'email' && (
        <p role="alert" className="text-sm font-medium text-rose-700 sm:col-span-3 dark:text-rose-300">{refused.message}</p>
      )}
    </form>
  );
}

/**
 * Editing a member's name and email in one dialog, both filled with what they are now. It replaced two
 * questions asked one after the other, each starting empty with the old value only as a grey hint.
 */
export function EditMemberDialog({ member, onClose, onSaved }: { member: Member; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const [fullName, setFullName] = useState(member.fullName);
  const [email, setEmail] = useState(member.email ?? '');
  // The gens they were in (Plan CD), corrected by hand: what was there before could only be guessed.
  const gens = useGenChipsOf().gens;
  const [genIds, setGenIds] = useState<string[]>(member.genIds ?? []);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<{ field: string | null; message: string } | null>(null);
  const fields = useTouched<'name' | 'email'>();
  const form = useRef<HTMLFormElement>(null);
  const gensChanged = [...genIds].sort().join(',') !== [...(member.genIds ?? [])].sort().join(',');
  const changed = fullName.trim() !== member.fullName || email.trim() !== (member.email ?? '') || gensChanged;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setRefused(null);
    if (!form.current?.checkValidity()) {
      fields.touch('name');
      fields.touch('email');
      form.current?.querySelector<HTMLElement>(':invalid')?.focus();
      return;
    }
    setBusy(true);
    try {
      await getApi().updateMemberInfo(member.memberId, fullName.trim(), email.trim(), gensChanged ? genIds : undefined);
      toast.success('Đã cập nhật');
      onSaved();
      onClose();
    } catch (err) {
      if (!handleAuthError(err)) setRefused({ field: fieldOf(err), message: friendlyError(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    // Typed work is not lost to a click outside: Esc or Huỷ only.
    <Modal open onClose={onClose} size="short" labelledBy="member-edit-title" closedBy="closerequest" testId="member-edit">
      <form ref={form} noValidate onSubmit={(e) => void submit(e)} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="flex items-start justify-between gap-4">
          <h2 id="member-edit-title" className="text-lg font-bold text-slate-800 dark:text-slate-100">Sửa tên và email</h2>
          <button type="button" onClick={onClose} aria-label="Đóng" className={`${ui.iconButton} -mr-2 -mt-1`}>
            <X size={18} aria-hidden />
          </button>
        </div>
        <Field label="Họ tên" value={fullName} onChange={(v) => { setFullName(v); setRefused((r) => (r?.field === 'fullName' ? null : r)); }} refusal={refused?.field === 'fullName' ? refused.message : ''} message={NAME_MESSAGE} autoFocus touched={fields.touched('name')} onTouch={() => fields.touch('name')} />
        <Field label="Email" type="email" value={email} onChange={(v) => { setEmail(v); setRefused((r) => (r?.field === 'email' ? null : r)); }} refusal={refused?.field === 'email' ? refused.message : ''} message={EMAIL_MESSAGE} touched={fields.touched('email')} onTouch={() => fields.touch('email')} />
        {gens.length > 0 && (
          <fieldset data-testid="member-edit-gens">
            <legend className={ui.label}>Đã ở các gen</legend>
            <div className="flex flex-wrap gap-2">
              {gens.map((g) => (
                <label key={g.id} className={`flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm ${genIds.includes(g.id) ? 'border-brand-300 bg-brand-50 text-brand-800 dark:border-brand-500/40 dark:bg-brand-500/10 dark:text-brand-200' : 'border-slate-200 text-slate-700 dark:border-navy-700 dark:text-slate-200'}`}>
                  <input type="checkbox" checked={genIds.includes(g.id)} onChange={() => setGenIds((ids) => (ids.includes(g.id) ? ids.filter((x) => x !== g.id) : [...ids, g.id]))} />
                  {g.name}{g.current ? ' (hiện tại)' : ''}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {refused && refused.field !== 'fullName' && refused.field !== 'email' && <p role="alert" className="text-sm font-medium text-rose-700 dark:text-rose-300">{refused.message}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={ui.button.secondary}>Huỷ</button>
          <button type="submit" disabled={busy || !changed} className={ui.button.primary}>
            {busy && <Loader2 size={16} className="animate-spin" />} Lưu
          </button>
        </div>
      </form>
    </Modal>
  );
}
