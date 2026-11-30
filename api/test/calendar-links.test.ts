import { describe, expect, it } from 'vitest';
import { calendarLinks } from '../src/mail/calendar-links';
import { templates } from '../src/mail/templates';
import { checkInNote } from '../src/domain/event-reminders';

// Plan DI F: the reminder's "Thêm vào lịch" links and its check-in note.
describe('calendar links', () => {
  const e = { title: 'Họp CLB tháng 12', startsAt: '2026-12-01 19:00:00', endsAt: null, location: 'D9-201', details: 'https://hbac.io.vn/portal' };

  it('fills Google Calendar in Vietnam time, two hours when there is no end', () => {
    const g = new URL(calendarLinks(e)!.google);
    expect(g.origin + g.pathname).toBe('https://calendar.google.com/calendar/render');
    expect(g.searchParams.get('action')).toBe('TEMPLATE');
    expect(g.searchParams.get('text')).toBe('Họp CLB tháng 12');
    expect(g.searchParams.get('dates')).toBe('20261201T190000/20261201T210000');
    expect(g.searchParams.get('ctz')).toBe('Asia/Ho_Chi_Minh');
    expect(g.searchParams.get('location')).toBe('D9-201');
  });

  it('fills Outlook with the +07:00 offset and keeps a given end', () => {
    const o = new URL(calendarLinks({ ...e, startsAt: '2026-12-01T23:30', endsAt: '2026-12-02 01:00' })!.outlook);
    expect(o.searchParams.get('startdt')).toBe('2026-12-01T23:30:00+07:00');
    expect(o.searchParams.get('enddt')).toBe('2026-12-02T01:00:00+07:00');
    expect(o.searchParams.get('subject')).toBe('Họp CLB tháng 12');
  });

  it('gives nothing for a time it cannot read, and ignores an end before the start', () => {
    expect(calendarLinks({ ...e, startsAt: 'soon' })).toBeNull();
    expect(new URL(calendarLinks({ ...e, endsAt: '2026-12-01 18:00' })!.google).searchParams.get('dates')).toBe('20261201T190000/20261201T210000');
  });

  it('puts both links under the button, escaped, and in the text part', () => {
    const links = calendarLinks(e)!;
    const mail = templates.notification({ fullName: 'A', title: 'Sự kiện ngày mai: Họp', body: 'x', link: '/portal?event=1', action: 'Xem sự kiện', appUrl: 'https://hbac.io.vn', calendar: links }, 'HBAC');
    expect(mail.html).toContain('Thêm vào lịch');
    expect(mail.html).toContain('Google Calendar');
    expect(mail.html).toContain(links.google.replace(/&/g, '&amp;'));
    expect(mail.text).toContain(`Thêm vào Google Calendar: ${links.google}`);
    expect(mail.text).toContain(`Thêm vào Outlook: ${links.outlook}`);
    const plain = templates.notification({ fullName: 'A', title: 't', body: 'x', link: '/bills', appUrl: 'https://hbac.io.vn' }, 'HBAC');
    expect(plain.html).not.toContain('Thêm vào lịch');
  });
});

describe('check-in note', () => {
  it('says how to check in and from when it is late', () => {
    expect(checkInNote('2026-12-01 19:00', 15)).toBe('Điểm danh: khi đến nơi, quét mã QR trên màn hình của sự kiện bằng điện thoại đã đăng nhập. Đến sau 19:15 (quá 15 phút từ lúc bắt đầu) sẽ tính là đi muộn.');
    expect(checkInNote('2026-12-01T19:50', 20)).toContain('Đến sau 20:10');
    expect(checkInNote('2026-12-01 19:00', 0)).toContain('Đến sau 19:00 sẽ tính là đi muộn.');
  });
});
