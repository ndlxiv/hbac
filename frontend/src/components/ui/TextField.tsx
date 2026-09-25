import { useId } from 'react';

interface Props {
  label: string;
  val: string | number | undefined;
  onChange: (value: string) => void;
  type?: string;
}

/**
 * Settings text input.
 *
 * Declared at module scope on purpose: defining it inside SettingsTab would
 * create a new component type on every render, remounting the input and losing
 * focus on each keystroke.
 */
export function TextField({ label, val, onChange, type = 'text' }: Props) {
  // The label must point at its input: screen readers announce it, and a
  // click on it focuses the field.
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs text-slate-500 dark:text-slate-400">{label}</label>
      <input
        id={id}
        type={type}
        value={val ?? ''}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition-shadow focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-100"
      />
    </div>
  );
}
