import { expect, test } from '@playwright/test';
import { call, mailedTo, person, setConfig, signIn, sql, tick, until } from '../support/harness';

// The mail that reminds the people invited of an event a fixed time before it starts (1 hour by default), once each,
// not those checked in; run by the minute job, no per-event switch.

const VN_OFFSET_MS = 7 * 3600_000;
const vn = (ms: number) => new Date(ms + VN_OFFSET_MS).toISOString();

test.afterAll(() => {
  sql("DELETE FROM system_config WHERE key IN ('EVENT_REMINDER_ENABLED', 'EVENT_REMINDER_OFFSETS')");
});

test('the minute job reminds each invited member once, not the one already checked in', async () => {
  const a = await person('evrem-a@e2e.test', 'Người Nhắc A');
  const b = await person('evrem-b@e2e.test', 'Người Nhắc B');
  // 40 minutes from now, Vietnam time: the one-hour moment has passed and it has not started.
  const startsAt = vn(Date.now() + 40 * 60_000).slice(0, 16);
  const made = await call<{ id: number }>('POST', '/events', {
    data: { title: 'Họp nhắc thử', kind: 'meeting', location: 'D9-201', startsAt, lateMinutes: 15, audience: { kind: 'members', memberIds: [a.id, b.id] } },
  });
  expect(made.ok).toBe(true);
  const eventId = made.data.id;
  sql(`INSERT INTO event_checkins (event_id, member_id, method) VALUES (${eventId}, ${b.id}, 'manual')`);

  setConfig('EVENT_REMINDER_ENABLED', 'true');
  setConfig('EVENT_REMINDER_OFFSETS', '60');
  await tick();
  await until('the reminder is mailed', async () => (await mailedTo('evrem-')).length >= 1);
  expect(await mailedTo('evrem-')).toEqual(['evrem-a@e2e.test']);
  expect(sql<{ n: number }>(`SELECT COUNT(*) AS n FROM event_reminder_marks WHERE event_id = ${eventId}`)[0]!.n).toBe(1);
  expect(sql<{ n: number }>("SELECT COUNT(*) AS n FROM notifications WHERE kind = 'EVENT_REMINDER' AND title LIKE '%Họp nhắc thử'")[0]!.n).toBe(1);

  // The next minute mails nobody again.
  await tick();
  expect(await mailedTo('evrem-')).toHaveLength(1);
});

test('the editor has no reminder tick: the mail is the club\'s setting', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/events');
  await page.getByRole('button', { name: /Tạo sự kiện/ }).first().click();
  await expect(page.getByLabel('Tên sự kiện').first()).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /Gửi mail nhắc trước/ })).toHaveCount(0);
});
