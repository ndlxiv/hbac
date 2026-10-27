import { useEffect, useRef } from 'react';

/**
 * The tick at the start of a row while choosing (Plan BN). The whole 44 px corner is the target, not
 * the 18 px box alone. `some` draws the dash of "choose all" when only part of the rows are chosen.
 * A row that cannot be chosen keeps its place, greyed, and says why in its title.
 */
export function SelectBox({ checked, onChange, label, some = false, disabled = false, why, compact = false }: { checked: boolean; onChange: () => void; label: string; some?: boolean; disabled?: boolean; why?: string; compact?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = some && !checked;
  }, [some, checked]);
  return (
    <label title={disabled ? why : undefined} className={`grid shrink-0 place-items-center ${compact ? 'h-10 w-10' : 'h-11 w-11'} ${disabled ? 'cursor-not-allowed opacity-40' : 'cursor-pointer'}`} onClick={(e) => e.stopPropagation()}>
      <input ref={ref} type="checkbox" checked={checked} onChange={onChange} disabled={disabled} aria-label={label} />
    </label>
  );
}
