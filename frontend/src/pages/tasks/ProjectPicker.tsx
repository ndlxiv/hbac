import type { Project } from '@hbac/contract';
import { Archive, Check, ChevronDown, ChevronRight, Eye, FolderPlus, Search, SquareKanban } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { fold } from '../members/directory-filter';
import type { View } from './task-board';
import * as ui from '../../components/ui/styles';

interface Option {
  view: View;
  label: string;
  /** Unfinished tasks: in the project, or assigned to me for "Việc của tôi". */
  open: number;
  readOnly: boolean;
  archived: boolean;
}

/**
 * Which board to show: "Việc của tôi", then the projects I am in, then the
 * others (read-only for me), then the archived ones (folded away unless
 * searching). A searchable dropdown rather than a row of tabs, so it stays one
 * line however many projects the club has (as in OpenProject).
 */
export function ProjectPicker({ view, projects, meId, openCount, myOpen, onChange, onNewProject, disabled = false }: {
  view: View;
  projects: Project[];
  meId: string;
  /** Unfinished tasks per project id. */
  openCount: Map<number, number>;
  myOpen: number;
  onChange: (v: View) => void;
  /** "Dự án mới" at the foot of the list, for those who may create one. */
  onNewProject?: () => void;
  /** While the board loads: the box stands, nothing to choose yet. */
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const [showArchived, setShowArchived] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);

  const groups = useMemo(() => {
    const needle = fold(q.trim());
    const match = (s: string) => !needle || fold(s).includes(needle);
    const option = (p: Project, readOnly: boolean): Option => ({
      view: p.id, label: p.name, open: p.archivedAt ? 0 : (openCount.get(p.id) ?? 0), readOnly, archived: Boolean(p.archivedAt),
    });
    const live = projects.filter((p) => !p.archivedAt);
    const mine = live.filter((p) => p.members.some((m) => m.memberId === meId));
    const others = live.filter((p) => !mine.includes(p));
    const archived = projects.filter((p) => p.archivedAt && match(p.name));
    return {
      archivedCount: archived.length,
      list: [
        { title: null, items: match('Việc của tôi') ? [{ view: 'mine' as const, label: 'Việc của tôi', open: myOpen, readOnly: false, archived: false }] : [] },
        { title: 'Dự án của tôi', items: mine.filter((p) => match(p.name)).map((p) => option(p, false)) },
        { title: 'Dự án khác', items: others.filter((p) => match(p.name)).map((p) => option(p, true)) },
        { title: 'Đã lưu trữ', items: needle || showArchived ? archived.map((p) => option(p, false)) : [] },
      ].filter((g) => g.items.length > 0),
    };
  }, [projects, meId, openCount, myOpen, q, showArchived]);
  const flat = useMemo(() => groups.list.flatMap((g) => g.items), [groups]);

  const current = view === 'mine' ? 'Việc của tôi' : (projects.find((p) => p.id === view)?.name ?? 'Chọn dự án');
  // As drawn: "Việc của tôi · 4 dự án", the projects one is in.
  const myProjects = projects.filter((p) => !p.archivedAt && p.members.some((m) => m.memberId === meId)).length;

  useEffect(() => {
    if (!open) return;
    setQ('');
    setActive(0);
    setShowArchived(false);
    // Phones: no auto-focus, so the keyboard does not cover the list on opening.
    if (window.matchMedia('(min-width: 640px)').matches) search.current?.focus();
    const outside = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  useEffect(() => setActive(0), [q]);

  const choose = (v: View) => {
    onChange(v);
    setOpen(false);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') setOpen(false);
    else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, flat.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && flat[active]) {
      e.preventDefault();
      choose(flat[active]!.view);
    }
  };

  let index = -1;
  return (
    <div ref={root} className="relative min-w-0" onKeyDown={onKey}>
      {/* A box like a select, as drawn (Plan BF). */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        data-testid="project-picker"
        className="flex h-11 w-full items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-left text-sm font-semibold text-slate-800 transition-colors hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:border-navy-600 dark:bg-navy-800 dark:text-slate-100 dark:focus-visible:ring-brand-400"
      >
        <SquareKanban size={16} aria-hidden className="shrink-0 text-brand-700 dark:text-brand-400" />
        <span className="truncate">{current}</span>
        {view === 'mine' && !disabled && <span className="shrink-0 text-xs font-medium text-slate-500 dark:text-slate-400">({myProjects} dự án)</span>}
        <ChevronDown size={17} aria-hidden className={`ml-auto shrink-0 text-slate-500 dark:text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className={`absolute left-0 top-full z-40 mt-2 w-[min(22rem,calc(100vw-2rem))] ${ui.popover}`}>
          <label className="relative block">
            <span className="sr-only">Tìm dự án</span>
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
            <input
              ref={search}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm dự án"
              aria-controls="project-options"
              className={`${ui.field} pl-8 pr-3`}
            />
          </label>
          <ul id="project-options" role="listbox" aria-label="Dự án" className="mt-2 max-h-[min(55dvh,24rem)] overflow-y-auto">
            {flat.length === 0 && <li className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">Không có dự án khớp</li>}
            {groups.list.map((g) => (
              <li key={g.title ?? 'mine'} role="presentation">
                {g.title && <p className="px-2.5 pb-1 pt-2.5 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{g.title}</p>}
                <ul role="presentation">
                  {g.items.map((o) => {
                    index += 1;
                    const i = index;
                    const selected = o.view === view;
                    return (
                      <li
                        key={String(o.view)}
                        role="option"
                        aria-selected={selected}
                        onPointerEnter={() => setActive(i)}
                        onClick={() => choose(o.view)}
                        className={`flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm ${
                          i === active ? 'bg-slate-100 dark:bg-navy-700' : ''
                        } ${selected ? 'font-bold text-brand-700 dark:text-brand-300' : 'text-slate-700 dark:text-slate-200'}`}
                      >
                        <span className="min-w-0 flex-1 truncate">{o.label}</span>
                        {o.readOnly && <Eye size={14} aria-label="Chỉ xem" className="shrink-0 text-slate-500 dark:text-slate-400" />}
                        {o.archived && <Archive size={14} aria-label="Đã lưu trữ" className="shrink-0 text-slate-500 dark:text-slate-400" />}
                        {o.open > 0 && <span className="shrink-0 text-xs tabular-nums text-slate-500 dark:text-slate-400">{o.open}</span>}
                        <Check size={15} className={`shrink-0 ${selected ? 'text-brand-700 dark:text-brand-400' : 'invisible'}`} />
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
          {!q.trim() && !showArchived && groups.archivedCount > 0 && (
            <button
              type="button"
              onClick={() => setShowArchived(true)}
              className="mt-1 flex w-full items-center gap-1.5 rounded-lg border-t border-slate-100 px-2.5 py-2 text-left text-xs font-bold text-slate-500 dark:text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:border-navy-700 dark:hover:bg-navy-700 dark:hover:text-slate-200"
            >
              <ChevronRight size={14} /> Đã lưu trữ ({groups.archivedCount})
            </button>
          )}
          {onNewProject && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onNewProject();
              }}
              className="mt-1 flex w-full items-center gap-2 rounded-lg border-t border-slate-100 px-2.5 py-2.5 text-left text-sm font-bold text-brand-700 hover:bg-slate-100 dark:border-navy-700 dark:text-brand-300 dark:hover:bg-navy-700"
            >
              <FolderPlus size={15} aria-hidden /> Dự án mới
            </button>
          )}
        </div>
      )}
    </div>
  );
}
