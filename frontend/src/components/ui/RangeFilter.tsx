import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { vnDate, type ReportGroup } from '@hbac/contract';
import { BottomSheet, afterSheetClosed } from './BottomSheet';
import { useMediaQuery } from '../../hooks/use-media-query';
import * as ui from './styles';

const day = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(value).toJSON()?.slice(0, 10) === value;
export function readDateRange(value: string | null, now = Date.now()): { from: string; to: string } | undefined {
  if (value === '7d' || value === '30d') return { from: vnDate(now - (value === '7d' ? 6 : 29) * 86_400_000), to: vnDate(now) };
  const [from, to, extra] = (value ?? '').split('..');
  if (extra === undefined && from && to && day(from) && day(to) && from <= to) return { from, to };
}

export function reportGroup(value: string | null): ReportGroup {
  return value === 'day' || value === 'week' ? value : 'month';
}

export function RangeFilter({ grouping = false, defaultLabel = 'Tất cả' }: { grouping?: boolean; defaultLabel?: string }) {
  const [params, setParams] = useSearchParams();
  const [invalid, setInvalid] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const desktop = useMediaQuery('(min-width: 640px)');
  const close = () => {
    setCustomOpen(false);
    setInvalid(false);
  };
  const value = params.get('range');
  const range = readDateRange(value);
  const update = (next: string) => {
    setInvalid(false);
    setParams((current) => {
      const query = new URLSearchParams(current);
      if (next) query.set('range', next);
      else query.delete('range');
      return query;
    }, { replace: true });
  };
  const customForm = (
        <form key={value} className="flex flex-wrap items-end gap-2 p-2" onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const next = [form.get('from'), form.get('to')].join('..');
          if (!readDateRange(next)) {
            setInvalid(true);
            return;
          }
          close();
          if (desktop) update(next);
          else afterSheetClosed(() => update(next));
        }}>
          <label>Từ ngày<input className={ui.field} name="from" type="date" required defaultValue={range?.from} /></label>
          <label>Đến ngày<input className={ui.field} name="to" type="date" required defaultValue={range?.to} /></label>
          {invalid && <p role="alert" className="w-full text-sm text-rose-700 dark:text-rose-300">Chọn ngày hợp lệ và ngày kết thúc từ ngày bắt đầu trở đi.</p>}
          <button type="submit" className={ui.button.primary}>Áp dụng</button>
        </form>
  );
  return (
    <div className="flex flex-wrap gap-2">
      {[['', defaultLabel], ['7d', '7 ngày'], ['30d', '30 ngày']].map(([key, label]) => (
        <button key={key} type="button" aria-pressed={(value ?? '') === key} className={ui.button.secondarySm} onClick={() => update(key!)}>{label}</button>
      ))}
      {range && value?.includes('..') && (
        <span className="self-center text-sm text-slate-600 dark:text-slate-300">
          {range.from.split('-').reverse().join('/')} đến {range.to.split('-').reverse().join('/')}
        </span>
      )}
      {grouping && range && (
        <label className="flex items-center gap-2 text-sm">
          Nhóm theo
          <select className={ui.fieldBox} value={reportGroup(params.get('group'))} onChange={(event) => {
            const query = new URLSearchParams(params);
            query.set('group', event.target.value);
            setParams(query, { replace: true });
          }}>
            <option value="day">Ngày</option>
            <option value="week">Tuần</option>
            <option value="month">Tháng</option>
          </select>
        </label>
      )}
      <div className="relative">
        <button type="button" className={ui.button.secondarySm} aria-expanded={customOpen}
          onClick={() => customOpen ? close() : setCustomOpen(true)}>Tuỳ chọn</button>
        {customOpen && (desktop ? (
          <div className={`${ui.card} absolute left-0 top-full z-20 mt-1 w-72`}>{customForm}</div>
        ) : <BottomSheet title="Chọn khoảng ngày" onClose={close}>{customForm}</BottomSheet>)}
      </div>
    </div>
  );
}
