import type { ReactNode } from 'react';
import { SelectBox } from './SelectBox';

/**
 * The picture at the start of a row, which becomes its tick while choosing (Plan BW). The tick takes the
 * picture's own 40 px place, so the row does not shift when Chọn is pressed. A row that cannot be chosen
 * keeps its picture, dimmed with the row.
 */
export function SelectAvatar({ selecting, canSelect, checked, onChange, label, why, children }: { selecting: boolean; canSelect: boolean; checked: boolean; onChange: () => void; label: string; why?: string; children: ReactNode }) {
  if (!selecting || !canSelect) return <span className="grid h-10 w-10 shrink-0 place-items-center">{children}</span>;
  return (
    <span className="grid h-10 w-10 shrink-0 place-items-center">
      <SelectBox checked={checked} onChange={onChange} label={label} why={why} compact />
    </span>
  );
}
