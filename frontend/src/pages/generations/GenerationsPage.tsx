import { friendlyError } from '@hbac/contract';
import { ArrowRight, GitBranch, Loader2, NotebookPen, Pencil, Save, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { paths } from '../../routes/paths';
import { useGenerations, useRoles, useUpdateGeneration } from '../../services/queries';
import { HandoverNotesCard } from '../members/MemberProfilePage';

const INPUT =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-brand-500 dark:border-navy-600 dark:bg-navy-900 dark:text-slate-100';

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

  if (isPending) return <Loader2 size={24} className="mx-auto my-12 animate-spin text-brand-500" />;

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800 dark:text-slate-100">
        <GitBranch size={20} className="text-brand-600 dark:text-brand-400" /> Gen & bàn giao
      </h2>

      {current && (
        <div className="rounded-2xl bg-gradient-to-br from-navy-800 via-navy-700 to-brand-700 p-5 text-white shadow-lg">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-100">Gen hiện tại</p>
          <p className="mt-1 text-2xl font-extrabold" data-testid="current-gen">{current.name}</p>
          <p className="text-sm text-brand-100/90">
            {current.term ? `${current.term} · ` : ''}từ {new Date(current.startedAt).toLocaleDateString('vi-VN')} · {current.memberCount} người gia nhập
          </p>
          <Link
            to={paths.handover}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-navy-900 transition-transform hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            Chuyển sang gen mới <ArrowRight size={16} />
          </Link>
        </div>
      )}

      <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
        <h3 className="mb-3 text-sm font-bold text-slate-700 dark:text-slate-200">Các gen</h3>
        <div className="divide-y divide-slate-100 dark:divide-navy-700/60">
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
                  <button onClick={() => void saveGen()} disabled={update.isPending} aria-label="Lưu" className="rounded-lg bg-brand-600 p-2 text-white hover:bg-brand-700 disabled:opacity-50">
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
                      <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">Hiện tại</span>
                    )}
                  </p>
                  <p className="text-xs text-slate-400">
                    {g.term ? `${g.term} · ` : ''}
                    {new Date(g.startedAt).toLocaleDateString('vi-VN')}
                    {g.endedAt ? ` đến ${new Date(g.endedAt).toLocaleDateString('vi-VN')}` : ''} · {g.memberCount} người gia nhập
                  </p>
                </div>
                <button
                  onClick={() => setEditing({ id: g.id, name: g.name, term: g.term })}
                  aria-label={`Sửa ${g.name}`}
                  className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-navy-700 dark:hover:text-slate-200"
                >
                  <Pencil size={15} />
                </button>
              </div>
            ),
          )}
        </div>
      </div>

      <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200">
          <NotebookPen size={16} className="text-brand-600 dark:text-brand-400" /> Ghi chú bàn giao theo vai trò
        </h3>
        <label className="block">
          <span className="sr-only">Chọn vai trò</span>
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
    </div>
  );
}
