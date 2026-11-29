import type { TeamLead } from '@hbac/contract';
import { useMemo } from 'react';
import { useAppData } from '../services/queries';
import * as ui from './ui/styles';
import { Select } from './ui/Select';

/**
 * Which Ban leads an event or a project, and which others take part (Plan U). A label for the club's reports: it
 * adds nobody, the audience or the members still decide who is in. An archived Ban already on the record stays offered.
 */
export function TeamLeadPicker({ value, onChange, idPrefix }: { value: TeamLead; onChange: (v: TeamLead) => void; idPrefix: string }) {
  const { data: appData } = useAppData();
  const teams = useMemo(() => {
    const had = new Set([...(value.teamId ? [value.teamId] : []), ...value.partnerTeamIds]);
    return (appData?.teams ?? []).filter((t) => !t.archivedAt || had.has(t.id));
    // Offered once when the form opens: what was on the record then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appData?.teams]);
  if (teams.length === 0) return null;

  const setLead = (raw: string) => {
    const teamId = raw ? Number(raw) : null;
    onChange({ teamId, partnerTeamIds: value.partnerTeamIds.filter((id) => id !== teamId) });
  };
  const flip = (id: number) =>
    onChange({
      ...value,
      partnerTeamIds: value.partnerTeamIds.includes(id) ? value.partnerTeamIds.filter((x) => x !== id) : [...value.partnerTeamIds, id].sort((a, b) => a - b),
    });

  return (
    <div className="space-y-3">
      <div>
        <label htmlFor={`${idPrefix}-team`} className={ui.label}>Ban chủ trì</label>
        <Select id={`${idPrefix}-team`} value={value.teamId ?? ''} onChange={(e) => setLead(e.target.value)} className={ui.field}>
          <option value="">Không ghi</option>
          {teams.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </Select>
      </div>
      <fieldset>
        <legend className={ui.label}>Ban phối hợp</legend>
        <div className="flex flex-wrap gap-2">
          {teams.filter((t) => t.id !== value.teamId).map((t) => {
            const on = value.partnerTeamIds.includes(t.id);
            return (
              <label
                key={t.id}
                className={`flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm transition-colors ${
                  on ? 'border-brand-300 bg-brand-50 text-brand-700 dark:border-brand-500/40 dark:bg-brand-500/10 dark:text-brand-300' : 'border-slate-200 text-slate-700 dark:border-navy-700 dark:text-slate-200'
                }`}
              >
                <input type="checkbox" checked={on} onChange={() => flip(t.id)} />
                {t.name}
              </label>
            );
          })}
        </div>
        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">Để thống kê theo ban. Không thêm ai vào danh sách.</p>
      </fieldset>
    </div>
  );
}
