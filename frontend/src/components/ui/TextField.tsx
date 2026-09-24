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
  return (
    <div>
      <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">{label}</label>
      <input
        type={type}
        value={val ?? ''}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition-shadow focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-100"
      />
    </div>
  );
}
