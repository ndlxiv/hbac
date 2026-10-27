import { Check, ListChecks } from 'lucide-react';
import * as ui from './styles';

/** A text button with no fill, for a list whose head is calm (the khoản's people): the choice is not its main act. */
const QUIET =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 disabled:opacity-60 sm:min-h-9 dark:text-brand-300 dark:hover:bg-navy-700 dark:focus-visible:ring-brand-400';

/**
 * The "Chọn" button at the head of a list (Plan BN): it starts choosing several rows, and while
 * choosing it reads "Xong" and leaves again. Every list with actions on many rows has this one button.
 */
export function SelectToggle({ active, onEnter, onExit, disabled = false, label = 'Chọn nhiều dòng', quiet = false }: { active: boolean; onEnter: () => void; onExit: () => void; disabled?: boolean; label?: string; quiet?: boolean }) {
  return (
    <button
      type="button"
      onClick={active ? onExit : onEnter}
      disabled={disabled}
      aria-pressed={active}
      aria-label={active ? 'Xong, thoát chế độ chọn' : label}
      className={active ? ui.button.primarySm : quiet ? QUIET : ui.button.secondarySm}
      data-testid="select-toggle"
    >
      {active ? <Check size={16} aria-hidden /> : <ListChecks size={16} aria-hidden />} {active ? 'Xong' : 'Chọn'}
    </button>
  );
}
