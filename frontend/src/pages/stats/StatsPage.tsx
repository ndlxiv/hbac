import { RangeFilter, readDateRange, reportGroup } from '../../components/ui/RangeFilter';
import type { ActivityPeriod } from '@hbac/contract';
import { Download, Loader2 } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/auth';
import { useToast } from '../../contexts/toast';
import { useAppData, useUnpaidDebtSummary } from '../../services/queries';
import { ActivityPanel, PeriodPicker } from '../members/ActivityPanel';
import { ClubActivity } from '../members/ClubActivity';
import { DebtReportModal } from '../dashboard/DebtReportModal';
import { Spinner } from '../../components/ui/Spinner';
import * as ui from '../../components/ui/styles';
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
 * As drawn (Plan BF): the tabs, the period and the Ban on one row above everything.
 */
export function StatsPage() {
  const { can, member } = useAuth();
  const toast = useToast();
  const club = can('members.manage') || can('reports.view');
  // reports.team (Plan AL): the table of one's own Ban, when one is in a Ban.
  const team = !club && can('reports.team') && member?.teamId != null;
  const teams = useAppData().data?.teams ?? [];
  const teamName = teams.find((t) => t.id === member?.teamId)?.name ?? '';
  const fund = can('reports.view');
  const [params, setParams] = useSearchParams();
  const dates = readDateRange(params.get('range'));
  const range = dates ? { ...dates, group: reportGroup(params.get('group')) } : undefined;
  const tab: Tab = fund && params.get('tab') === 'fund' ? 'fund' : 'members';
  const tabs: Array<TabItem<Tab>> = fund ? [{ key: 'members', label: 'Thành viên' }, { key: 'fund', label: 'Quỹ' }] : [];
  const [period, setPeriod] = useState<ActivityPeriod>('gen');
  const [ban, setBan] = useState('all');
  // The per-person debt report (Plan Y), on the Quỹ tab's row.
  const [reportOpen, setReportOpen] = useState(false);
  const report = useUnpaidDebtSummary(reportOpen);
  const table = club || team;

  return (
    <div className={`${ui.page.manage} space-y-4`} data-testid="stats-page">
      {table || tab === 'fund' ? (
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {tabs.length > 1 ? (
            <Tabs label="Thống kê" items={tabs} value={tab} onChange={(k) => setParams((current) => {
              const next = new URLSearchParams(current);
              if (k === 'members') next.delete('tab');
              else next.set('tab', k);
              return next;
            }, { replace: true })} />
          ) : team ? (
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">Ban {teamName}</p>
          ) : <span />}
          {tab === 'fund' ? (
            <button type="button" onClick={() => setReportOpen(true)} disabled={report.isFetching} className={`${ui.button.secondary} self-start lg:self-auto`}>
              {report.isFetching ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Download size={15} aria-hidden />} Báo cáo Thu/Chi
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {!range && <PeriodPicker value={period} onChange={setPeriod} />}
              {club && teams.length > 0 && (
                <select value={ban} onChange={(e) => setBan(e.target.value)} aria-label="Lọc theo ban" className={`${ui.fieldBox} min-h-11 w-44 py-1.5 pr-8 text-sm`}>
                  <option value="all">Mọi ban</option>
                  <option value="none">Chưa có ban</option>
                  {teams.map((t) => (
                    <option key={t.id} value={String(t.id)}>{t.name}</option>
                  ))}
                </select>
              )}
            </div>
          )}
        </div>
      ) : null}

      {tab === 'members' && <RangeFilter grouping defaultLabel="Kỳ có sẵn" />}
      {tab === 'fund' ? (
        <Suspense fallback={<Spinner />}>
          <Dashboard embedded />
        </Suspense>
      ) : club ? (
        <ClubActivity period={period} team={ban} range={range} onClearTeam={() => setBan('all')} />
      ) : team ? (
        <ClubActivity scope="team" period={period} team="all" range={range} />
      ) : member ? (
        <ActivityPanel memberId={member.memberId} range={range} />
      ) : null}

      {reportOpen && report.data && (
        <DebtReportModal rows={report.data} onClose={() => setReportOpen(false)} onDownloaded={() => toast.success('Đã tải file báo cáo (.csv)')} />
      )}
    </div>
  );
}
