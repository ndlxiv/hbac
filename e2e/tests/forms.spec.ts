import { expect, test } from '@playwright/test';
import { SHEETS, call, mailedTo, tick, until } from '../support/harness';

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
