import { vnDate } from '@hbac/contract';

const vnOptions = { timeZone: 'Asia/Ho_Chi_Minh' } as const;
const hourFormat = new Intl.DateTimeFormat('vi-VN', { ...vnOptions, hour: 'numeric', hourCycle: 'h23' });
const dateFormat = new Intl.DateTimeFormat('vi-VN', { ...vnOptions, weekday: 'long', day: 'numeric', month: 'long' });

export function homeDate(now: number) {
  const label = dateFormat.format(now);
  return label.charAt(0).toLocaleUpperCase('vi-VN') + label.slice(1);
}

export function greetingFor(now: number) {
  const hour = Number(hourFormat.formatToParts(now).find((part) => part.type === 'hour')?.value);
  return hour < 12 ? 'Chào buổi sáng' : hour < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
}

export function weekOf(now: number): string[] {
  const date = new Date(`${vnDate(now)}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(date);
    day.setUTCDate(date.getUTCDate() + index);
    return day.toISOString().slice(0, 10);
  });
}
