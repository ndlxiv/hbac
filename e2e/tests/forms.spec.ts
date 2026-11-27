import { expect, test } from '@playwright/test';
import { SHEETS, call, mailedTo, sql, tick, until } from '../support/harness';

// A Google Form watched through its responses Sheet, Google being server.mjs's stand-in.

const SHEET_ID = 'e2eSheetForFormsAbcdefghij';
const URL_ = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit`;
const HEAD = ['Dấu thời gian', 'Họ tên', 'Email'];

const setSheet = (rows: string[][]) => fetch(`${SHEETS}/__sheet/${SHEET_ID}`, { method: 'PUT', body: JSON.stringify({ rows }) });

test('new answers get a confirmation and tell the organisers; those already there do not', async () => {
  await setSheet([HEAD, ['1', 'Cũ', 'formold@e2e.test']]);
  const made = await call<{ id: number }>('POST', '/mail/forms', {
    data: {
      name: 'Đăng ký thử', sheetUrl: URL_, emailColumn: 'Email', nameColumn: 'Họ tên', confirmEnabled: true,
      confirmSubject: 'Đã nhận, {{Họ tên}}', confirmBody: '<p>Chào {{Họ tên}}</p>', confirmFormat: 'html', notifyEmails: ['formbtc@e2e.test'], enabled: true, dailyCap: 200,
    },
  });
  expect(made.ok).toBe(true);

  await setSheet([HEAD, ['1', 'Cũ', 'formold@e2e.test'], ['2', 'Mới', 'formnew@e2e.test'], ['3', 'Sai', 'khong-hop-le']]);
  await tick();
  await until('đã gửi xác nhận', async () => (await mailedTo('formnew')).length === 1);
  await until('đã báo ban tổ chức cho cả hai câu trả lời', async () => (await mailedTo('formbtc')).length === 2);
  expect(await mailedTo('formold')).toEqual([]);

  // Read again: nothing is mailed twice.
  await tick();
  await tick();
  expect(await mailedTo('formnew')).toHaveLength(1);
  await call('DELETE', `/mail/forms/${made.data.id}`);
});

test('confirmations past the day\'s cap wait for a later day, none lost; failed ones can go again', async () => {
  const id2 = 'e2eSheetForCapsAbcdefghijkl';
  const url = `https://docs.google.com/spreadsheets/d/${id2}/edit`;
  const put = (rows: string[][]) => fetch(`${SHEETS}/__sheet/${id2}`, { method: 'PUT', body: JSON.stringify({ rows }) });
  await put([HEAD]);
  const made = await call<{ id: number }>('POST', '/mail/forms', {
    data: { name: 'Có giới hạn', sheetUrl: url, emailColumn: 'Email', nameColumn: '', confirmEnabled: true, confirmSubject: 'Đã nhận', confirmBody: '<p>Chào</p>', confirmFormat: 'html', notifyEmails: [], enabled: true, dailyCap: 1 },
  });
  await put([HEAD, ['1', 'A', 'capa@e2e.test'], ['2', 'B', 'capb@e2e.test'], ['3', 'C', 'fail+capc@e2e.test'], ['4', 'D', 'hong']]);
  await tick();
  await until('một người trong giới hạn', async () => (await mailedTo('capa')).length === 1);
  const form = async () => (await call<Array<{ id: number; waiting: number; failed: number; badAddresses: number; sentToday: number }>>('GET', '/mail/forms')).data.find((f) => f.id === made.data.id)!;
  await until('hai người chờ', async () => (await form()).waiting === 2);
  expect(await form()).toMatchObject({ badAddresses: 1, sentToday: 1 });
  expect(await mailedTo('capb')).toEqual([]);

  // The next day: the one waiting goes first, within the cap.
  sql(`UPDATE mail_recipients SET created_at = datetime('now', '+7 hours', '-1 day'), released_at = NULL WHERE form_id = ${made.data.id}`);
  await tick();
  await until('người chờ được gửi', async () => (await mailedTo('capb')).length === 1);
  sql(`UPDATE mail_recipients SET created_at = datetime('now', '+7 hours', '-1 day'), released_at = NULL WHERE form_id = ${made.data.id}`);
  await tick();
  await until('địa chỉ lỗi đã thử', async () => (await form()).failed === 1);
  const failures = await call<Array<{ email: string; error: string }>>('GET', `/mail/forms/${made.data.id}/failures`);
  expect(failures.data[0]!.email).toBe('fail+capc@e2e.test');
  expect(failures.data[0]!.error).toContain('giả lập');
  const link = `/mail?tab=forms&form=${made.data.id}`;
  const notices = () => sql<{ member_id: number; link: string; body: string }>(
    `SELECT member_id, link, body FROM notifications WHERE kind = 'MAIL_FORM_ISSUE'
      AND link IN ('${link}', '${link}&failures=1') ORDER BY id`,
  );
  await until('người tạo nhận cả hai thông báo', async () => notices().length === 2);
  expect(notices()).toEqual([
    { member_id: 1, link, body: expect.stringContaining('email không hợp lệ') },
    { member_id: 1, link: `${link}&failures=1`, body: expect.stringContaining('thư gửi lỗi') },
  ]);


  sql(`UPDATE mail_recipients SET email = 'capfixed@e2e.test' WHERE form_id = ${made.data.id} AND status = 'failed'`);
  expect((await call<{ retried: number }>('POST', `/mail/forms/${made.data.id}/retry`, {})).data.retried).toBe(1);
  await until('gửi lại xong', async () => (await mailedTo('capfixed')).length === 1);
  expect((await form()).failed).toBe(0);
  await call('DELETE', `/mail/forms/${made.data.id}`);
});
