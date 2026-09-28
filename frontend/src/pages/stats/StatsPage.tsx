import { Loader2, PieChart } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/auth';
import { ActivityPanel } from '../members/ActivityPanel';
import { ClubActivity } from '../members/ClubActivity';

// The fund figures pull in the charts (the biggest chunk): only fetched when that tab opens.
const Dashboard = lazy(() => import('../dashboard/Dashboard').then((m) => ({ default: m.Dashboard })));

type Tab = 'members' | 'fund';

/**
 * Thống kê (Plan X2). Two tabs:
 *   Thành viên: attendance, tasks and money per member. Everyone sees their own;
 *     members.manage or reports.view see the whole club (the server decides the
 *     same). Once teams exist, team leaders will see their team.
 *   Quỹ: the fund's figures, reports.view only.
 */
export function StatsPage() {
  const { can, member } = useAuth();
  const club = can('members.manage') || can('reports.view');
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
        <Suspense fallback={<Loader2 size={24} className="mx-auto my-10 animate-spin text-brand-500" />}>
          <Dashboard embedded />
        </Suspense>
      ) : club ? (
        <ClubActivity />
      ) : member ? (
        <ActivityPanel memberId={member.memberId} />
      ) : null}
    </div>
  );
}
