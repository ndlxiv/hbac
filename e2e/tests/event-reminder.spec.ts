import { expect, test } from '@playwright/test';
import { call, hourly, mailedTo, person, setConfig, signIn, sql, until } from '../support/harness';

// Plan DI F: the mail that reminds the people invited of an event the day before, once each, not those checked in.

const VN_OFFSET_MS = 7 * 3600_000;
const vn = (ms: number) => new Date(ms + VN_OFFSET_MS).toISOString();

test.afterAll(() => {
  sql("DELETE FROM system_config WHERE key IN ('EVENT_REMINDER_ENABLED', 'EVENT_REMINDER_TIME', 'EVENT_REMINDER_DAYS_BEFORE')");
});

test('the events job reminds each invited member once, not the one already checked in', async () => {
  const a = await person('evrem-a@e2e.test', 'Người Nhắc A');
  const b = await person('evrem-b@e2e.test', 'Người Nhắc B');
  const now = Date.now();
  // Tomorrow, Vietnam time, whatever the hour the suite runs at.
  const startsAt = `${vn(now + 24 * 3600_000).slice(0, 10)}T19:00`;
  const made = await call<{ id: number; remindByMail: boolean }>('POST', '/events', {
    data: { title: 'Họp nhắc thử', kind: 'meeting', location: 'D9-201', startsAt, lateMinutes: 15, audience: { kind: 'members', memberIds: [a.id, b.id] }, remindByMail: true },
  });
  expect(made.ok).toBe(true);
  expect(made.data.remindByMail).toBe(true);
  const eventId = made.data.id;
  sql(`INSERT INTO event_checkins (event_id, member_id, method) VALUES (${eventId}, ${b.id}, 'manual')`);

  setConfig('EVENT_REMINDER_ENABLED', 'true');
  setConfig('EVENT_REMINDER_TIME', String(Number(vn(now).slice(11, 13))));
  setConfig('EVENT_REMINDER_DAYS_BEFORE', '1');
  const run = async () => {
    // Through the harness, which retries once when wrangler dev drops a kept-alive socket.
    expect((await hourly()).ok).toBe(true);
  };
  await run();
  await until('the reminder is mailed', async () => (await mailedTo('evrem-')).length >= 1);
  expect(await mailedTo('evrem-')).toEqual(['evrem-a@e2e.test']);
  expect(sql<{ n: number }>(`SELECT COUNT(*) AS n FROM event_reminders WHERE event_id = ${eventId}`)[0]!.n).toBe(1);
  expect(sql<{ n: number }>("SELECT COUNT(*) AS n FROM notifications WHERE kind = 'EVENT_REMINDER' AND title LIKE '%Họp nhắc thử'")[0]!.n).toBe(1);

  // A rerun the same day (the job claims the day, and the rows claim the people) mails nobody again.
  await run();
  expect(await mailedTo('evrem-')).toHaveLength(1);
});

test('the editor offers the reminder on for a Họp and off for an event', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/events');
  await page.getByRole('button', { name: /Tạo sự kiện/ }).first().click();
  const box = page.getByRole('checkbox', { name: /Gửi mail nhắc trước/ });
  await expect(box).not.toBeChecked();
  await page.getByRole('radio', { name: 'Họp' }).click();
  await expect(box).toBeChecked();
  await page.getByRole('radio', { name: 'Sự kiện' }).click();
  await expect(box).not.toBeChecked();
});
