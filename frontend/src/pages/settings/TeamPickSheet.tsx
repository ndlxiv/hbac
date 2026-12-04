import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Modal } from '../../components/ui/Modal';
import * as ui from '../../components/ui/styles';
import { useAccountDialog } from '../../hooks/use-account-dialog';
import { SETTINGS_LINKS } from './account-dialog';
import { useAppData } from '../../services/queries';

/** The choice "in no Ban", next to the Ban ids. */
const NONE = 0;

/**
 * Picking a Ban (Plan DM), for one member from their ⋯ and for several from Chọn. For one, their Ban is marked
 * "Đang ở" and chosen already, "Không ở ban nào" takes them out, and Chuyển is on only for another choice.
 * Making, renaming or archiving a Ban itself stays in Cài đặt → Ban, a link away.
 */
export function TeamPickSheet({ title, current, onPick, onClose, note }: {
  title: string;
  /** One member's Ban (`null`: in none); left out for several. */
  current?: number | null;
  onPick: (teamId: number | null, teamName: string) => void;
  onClose: () => void;
  note: string;
}) {
  const teams = (useAppData().data?.teams ?? []).filter((t) => !t.archivedAt);
  const single = current !== undefined;
  const start = current === undefined || current === null ? null : current;
  const [picked, setPicked] = useState<number | null>(start);
  const { link } = useAccountDialog();
  const manage = link(SETTINGS_LINKS.teams);
  const team = teams.find((t) => t.id === picked);
  const changed = single ? picked !== (current ?? NONE) && picked !== null : !!team;
  const row = 'flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 hover:bg-slate-50 dark:hover:bg-navy-700';
  return (
    <Modal open onClose={onClose} size="list" label={title} className="space-y-3 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]" testId="team-pick">
      <p className="font-bold text-slate-800 dark:text-slate-100">{title}</p>
      <div className="max-h-72 space-y-1 overflow-y-auto" role="radiogroup" aria-label="Ban">
        {teams.map((t) => (
          <label key={t.id} className={row}>
            <input type="radio" name="team-pick" checked={picked === t.id} onChange={() => setPicked(t.id)} />
            <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{t.name}</span>
            {single && t.id === current && <span className="ml-auto text-xs text-slate-500 dark:text-slate-400">Đang ở</span>}
          </label>
        ))}
        {single && current !== null && (
          <label className={row}>
            <input type="radio" name="team-pick" checked={picked === NONE} onChange={() => setPicked(NONE)} />
            <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Không ở ban nào</span>
          </label>
        )}
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        {note}{' '}
        <Link to={manage.to} state={manage.state} className="font-semibold text-brand-700 underline-offset-2 hover:underline dark:text-brand-300">Quản lý ban</Link>
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onClose} className={ui.button.secondary}>Huỷ</button>
        <button
          type="button"
          disabled={!changed}
          onClick={() => {
            if (picked === NONE) onPick(null, '');
            else if (team) onPick(team.id, team.name);
          }}
          className={ui.button.primary}
        >
          Chuyển
        </button>
      </div>
    </Modal>
  );
}
