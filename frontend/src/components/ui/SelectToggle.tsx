import { Check, ListChecks } from 'lucide-react';
import * as ui from './styles';

/**
 * The "Chọn" button at the head of a list (Plan BN): it starts choosing several rows, and while
 * choosing it reads "Xong" and leaves again. Every list with actions on many rows has this one button.
 */
export function SelectToggle({ active, onEnter, onExit, disabled = false, label = 'Chọn nhiều dòng' }: { active: boolean; onEnter: () => void; onExit: () => void; disabled?: boolean; label?: string }) {
  return (
    <button
      type="button"
      onClick={active ? onExit : onEnter}
      disabled={disabled}
      aria-pressed={active}
      aria-label={active ? 'Xong, thoát chế độ chọn' : label}
      className={active ? ui.button.primarySm : ui.button.secondarySm}
      data-testid="select-toggle"
    >
      {active ? <Check size={16} aria-hidden /> : <ListChecks size={16} aria-hidden />} {active ? 'Xong' : 'Chọn'}
    </button>
  );
}
