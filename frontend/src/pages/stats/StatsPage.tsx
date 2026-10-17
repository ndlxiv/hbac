import { PieChart } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/auth';
import { useAppData } from '../../services/queries';
import { ActivityPanel } from '../members/ActivityPanel';
import { ClubActivity } from '../members/ClubActivity';
import { Spinner } from '../../components/ui/Spinner';
import * as ui from '../../components/ui/styles';
import { PageHeader } from '../../components/ui/PageHeader';
import { Tabs, type TabItem } from '../../components/ui/Tabs';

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
  const tabs: Array<TabItem<Tab>> = fund ? [{ key: 'members', label: 'Thành viên' }, { key: 'fund', label: 'Quỹ' }] : [];

  return (
    <div className={`${ui.page.manage} space-y-4`} data-testid="stats-page">
      {/* The tabs at the left, where the eye starts (as drawn, Plan BD). */}
      <PageHeader icon={PieChart} title="Thống kê">
        {tabs.length > 1 && (
          <Tabs label="Thống kê" items={tabs} value={tab} onChange={(k) => setParams(k === 'members' ? {} : { tab: k }, { replace: true })} />
        )}
      </PageHeader>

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
