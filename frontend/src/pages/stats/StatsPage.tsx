import { PieChart } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/auth';
import { useAppData } from '../../services/queries';
import { ActivityPanel } from '../members/ActivityPanel';
import { ClubActivity } from '../members/ClubActivity';
import { Spinner } from '../../components/ui/Spinner';

// The fund figures pull in the charts (the biggest chunk): only fetched when that tab opens.
const Dashboard = lazy(() => import('../dashboard/Dashboard').then((m) => ({ default: m.Dashboard })));

type Tab = 'members' | 'fund';

/**
 * Thống kê (Plan X2). Two tabs:
 *   Thành viên: attendance, tasks and money per member. Everyone sees their own;
 *     members.manage or reports.view see the whole club (the server decides the
 *     same), filtered by Ban at will; reports.team sees one's own Ban (Plan AL).
 *   Quỹ: the fund's figures, reports.view only.
 */
export function StatsPage() {
  const { can, member } = useAuth();
  const club = can('members.manage') || can('reports.view');
  // reports.team (Plan AL): the table of one's own Ban, when one is in a Ban.
  const team = !club && can('reports.team') && member?.teamId != null;
  const teamName = useAppData().data?.teams.find((t) => t.id === member?.teamId)?.name ?? '';
  const fund = can('reports.view');
  const [params, setParams] = useSearchParams();
  const tab: Tab = fund && params.get('tab') === 'fund' ? 'fund' : 'members';
  const tabs: Array<[Tab, string]> = fund ? [['members', 'Thành viên'], ['fund', 'Quỹ']] : [];

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4" data-testid="stats-page">
      <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800 dark:text-slate-100">
        <PieChart size={20} className="text-brand-600 dark:text-brand-400" /> Thống kê
      </h2>
      {tabs.length > 1 && (
        <div role="tablist" aria-label="Thống kê" className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-navy-800">
          {tabs.map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setParams(k === 'members' ? {} : { tab: k }, { replace: true })}
              className={`min-h-9 flex-1 rounded-lg px-3 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
                tab === k ? 'bg-white text-brand-700 shadow-sm dark:bg-navy-700 dark:text-brand-300' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {tab === 'fund' ? (
        <Suspense fallback={<Spinner />}>
          <Dashboard embedded />
        </Suspense>
      ) : club ? (
        <ClubActivity />
      ) : team ? (
        <>
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">Ban {teamName}</p>
          <ClubActivity scope="team" />
        </>
      ) : member ? (
        <ActivityPanel memberId={member.memberId} />
      ) : null}
    </div>
  );
}
