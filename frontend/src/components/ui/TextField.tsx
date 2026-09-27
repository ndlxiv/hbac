import { useId } from 'react';
import * as ui from './styles';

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
      <label htmlFor={id} className={ui.label}>{label}</label>
      <input
        id={id}
        type={type}
        value={val ?? ''}
        onChange={(e) => onChange(e.target.value)}
        className={ui.field}
      />
    </div>
  );
}
