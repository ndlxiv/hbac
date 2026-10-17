import { friendlyError } from '@hbac/contract';
import { ChevronRight, Loader2, Pencil, Save, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { paths } from '../../routes/paths';
import { useGenerations, useRoles, useUpdateGeneration } from '../../services/queries';
import { HandoverNotesCard } from '../members/MemberProfilePage';
import * as ui from '../../components/ui/styles';
import { dayVN } from '../../lib/format';
import { Spinner } from '../../components/ui/Spinner';

const INPUT = ui.field;

/** Gens of the club, and the entry point to moving to the next one. */
export function GenerationsPage() {
  const { data: gens, isPending } = useGenerations();
  const { data: roles } = useRoles();
  const update = useUpdateGeneration();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const [editing, setEditing] = useState<{ id: number; name: string; term: string } | null>(null);
  const [notesRole, setNotesRole] = useState<number | null>(null);

  const current = gens?.find((g) => g.status === 'current');

  const saveGen = async () => {
    if (!editing) return;
    try {
      await update.mutateAsync({ genId: editing.id, data: { name: editing.name, term: editing.term } });
      toast.success('Đã lưu');
      setEditing(null);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  if (isPending) return <Spinner area="page" />;

  return (
    // As drawn (Plan BF): a list's width, the current gen on a flat navy band with its button at the
    // right, then the gens and the handover notes as cards with their titles over a line.
    <div className={`${ui.page.feed} space-y-4`}>
      {current && (
        <div className="flex flex-col gap-4 rounded-2xl bg-navy-900 p-5 text-white sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-brand-200">Gen hiện tại</p>
            <p className="text-[28px] font-extrabold leading-9" data-testid="current-gen">{current.name}</p>
            <p className="text-sm text-slate-300">
              {current.term ? `${current.term} · ` : ''}từ {dayVN(current.startedAt)} · {current.memberCount} người gia nhập
            </p>
          </div>
          <Link
            to={paths.handover}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 self-start rounded-xl bg-white px-4 text-sm font-bold text-navy-900 transition-colors hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 sm:self-auto dark:bg-brand-700 dark:text-white dark:hover:bg-brand-800"
          >
            Chuyển sang gen mới <ChevronRight size={16} aria-hidden />
          </Link>
        </div>
      )}

      <section aria-labelledby="gens-title" className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm dark:border-navy-700 dark:bg-navy-800">
        <h3 id="gens-title" className="border-b border-slate-100 px-5 py-4 text-sm font-bold text-slate-800 dark:border-navy-700 dark:text-slate-100">Các gen</h3>
        <div className="divide-y divide-slate-100 px-5 dark:divide-navy-700/60">
          {gens?.map((g) =>
            editing?.id === g.id ? (
              <div key={g.id} className="grid gap-2 py-3 sm:grid-cols-[1fr_1fr_auto]">
                <label>
                  <span className="sr-only">Tên gen</span>
                  <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} maxLength={40} className={INPUT} />
                </label>
                <label>
                  <span className="sr-only">Nhiệm kỳ</span>
                  <input value={editing.term} onChange={(e) => setEditing({ ...editing, term: e.target.value })} maxLength={40} placeholder="2026-2027" className={INPUT} />
                </label>
                <div className="flex gap-1">
                  <button onClick={() => void saveGen()} disabled={update.isPending} aria-label="Lưu" className="rounded-lg bg-brand-700 p-2 text-white hover:bg-brand-800 disabled:opacity-50">
                    {update.isPending ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                  </button>
                  <button onClick={() => setEditing(null)} aria-label="Huỷ" className="rounded-lg bg-slate-100 p-2 text-slate-600 hover:bg-slate-200 dark:bg-navy-700 dark:text-slate-200">
                    <X size={16} />
                  </button>
                </div>
              </div>
            ) : (
              <div key={g.id} className="flex items-center justify-between gap-3 py-3" data-testid="gen-row">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800 dark:text-slate-100">
                    {g.name}
                    {g.status === 'current' && (
                      <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">Hiện tại</span>
                    )}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {g.term ? `${g.term} · ` : ''}từ {dayVN(g.startedAt)}
                    {g.endedAt ? ` đến ${dayVN(g.endedAt)}` : ' đến nay'} · {g.memberCount} người gia nhập
                  </p>
                </div>
                <button
                  onClick={() => setEditing({ id: g.id, name: g.name, term: g.term })}
                  aria-label={`Sửa ${g.name}`}
                  className="rounded-lg p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-navy-700 dark:hover:text-slate-200"
                >
                  <Pencil size={15} />
                </button>
              </div>
            ),
          )}
        </div>
      </section>

      <section aria-labelledby="notes-title" className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm dark:border-navy-700 dark:bg-navy-800">
        <h3 id="notes-title" className="border-b border-slate-100 px-5 py-4 text-sm font-bold text-slate-800 dark:border-navy-700 dark:text-slate-100">Ghi chú bàn giao theo vai trò</h3>
        <div className="space-y-3 p-5">
        <label className="block">
          <span className={ui.label}>Vai trò</span>
          <select value={notesRole ?? ''} onChange={(e) => setNotesRole(e.target.value ? Number(e.target.value) : null)} className={`${INPUT} pr-9`}>
            <option value="">Chọn vai trò…</option>
            {roles?.filter((r) => !r.isSystem).map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
        {notesRole !== null && <HandoverNotesCard roleId={notesRole} />}
        </div>
      </section>
    </div>
  );
}
