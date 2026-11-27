import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { vnDate } from '@hbac/contract';
import * as ui from './styles';

const day = /^\d{4}-\d{2}-\d{2}$/;
export function readDateRange(value: string | null, now = Date.now()): { from: string; to: string } | undefined {
  if (value === '7d' || value === '30d') return { from: vnDate(now - (value === '7d' ? 6 : 29) * 86_400_000), to: vnDate(now) };
  const [from, to, extra] = (value ?? '').split('..');
  if (!extra && from && to && day.test(from) && day.test(to) && from <= to) return { from, to };
}

export function RangeFilter() {
  const [params, setParams] = useSearchParams();
  const [invalid, setInvalid] = useState(false);
  const value = params.get('range');
  const range = readDateRange(value);
  const update = (next: string) => {
    setInvalid(false);
    const query = new URLSearchParams(params);
    if (next) query.set('range', next);
    else query.delete('range');
    setParams(query, { replace: true });
  };
  return (
    <div className="flex flex-wrap gap-2">
      {[['', 'Tất cả'], ['7d', '7 ngày'], ['30d', '30 ngày']].map(([key, label]) => (
        <button key={key} type="button" aria-pressed={(value ?? '') === key} className={ui.button.secondarySm} onClick={() => update(key!)}>{label}</button>
      ))}
      <details>
        <summary className={ui.button.secondarySm}>Tuỳ chọn</summary>
        <form key={value} className="mt-2 flex flex-wrap items-end gap-2" onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const next = [form.get('from'), form.get('to')].join('..');
          if (readDateRange(next)) update(next);
          else setInvalid(true);
        }}>
          <label>Từ ngày<input className={ui.field} name="from" type="date" required defaultValue={range?.from} /></label>
          <label>Đến ngày<input className={ui.field} name="to" type="date" required defaultValue={range?.to} /></label>
          {invalid && <p role="alert" className="w-full text-sm text-rose-700 dark:text-rose-300">Ngày kết thúc phải từ ngày bắt đầu trở đi.</p>}
          <button type="submit" className={ui.button.primary}>Áp dụng</button>
        </form>
      </details>
    </div>
  );
}
