import { expect, test } from '@playwright/test';
import { BODY, call, campaign, clearQuotaHold, drain, mailedTo, makeCampaign, people, setConfig, sql, tick, until } from '../support/harness';

// The queue through the API, as the screen drives it, against the real Worker and D1.

const send = (id: number) => call('POST', `/mail/campaigns/${id}/send`, {});
const retry = (id: number, recipientIds?: number[]) => call('POST', `/mail/campaigns/${id}/retry`, { recipientIds });
const pause = (id: number) => call('POST', `/mail/campaigns/${id}/pause`, {});

test('a campaign goes out in rounds and everyone gets one mail', async () => {
  const id = await makeCampaign('Trọn đợt', people('rounds', 60));
  expect((await send(id)).ok).toBe(true);
  await until('vòng đầu 20 mail', async () => (await campaign(id)).sent === 20);
  expect((await campaign(id)).status).toBe('sending');
  const end = await drain(id);
  expect(end).toMatchObject({ status: 'done', sent: 60, failed: 0 });
  const to = await mailedTo('rounds');
  expect(to).toHaveLength(60);
  expect(new Set(to).size).toBe(60);
});

test('pressing Gửi while the job runs mails nobody twice', async () => {
  const id = await makeCampaign('Đua', people('race', 65));
  await Promise.all([send(id), tick(), tick()]);
  await tick();
  await drain(id);
  const to = await mailedTo('race');
  expect(to).toHaveLength(65);
  expect(new Set(to).size).toBe(65);
});

test('a pause holds the rest until Gửi tiếp', async () => {
  const id = await makeCampaign('Tạm dừng', people('hold', 45));
  await send(id);
  await pause(id);
  await new Promise((r) => setTimeout(r, 1500));
  const held = await campaign(id);
  expect(held.status).toBe('paused');
  await tick();
  await new Promise((r) => setTimeout(r, 500));
  expect((await campaign(id)).sent).toBe(held.sent);
  await send(id);
  const end = await drain(id);
  expect(end).toMatchObject({ status: 'done', sent: 45 });
  expect(new Set(await mailedTo('hold')).size).toBe(45);
});

test('five failures in a row pause it, and the rest are held', async () => {
  const list = `Họ tên,Email\n${[0, 1, 2, 3, 4].map((i) => `F${i},fail+five${i}@e2e.test`).join('\n')}\nA,fiveok0@e2e.test\nB,fiveok1@e2e.test`;
  const id = await makeCampaign('Năm lỗi', list);
  await send(id);
  await until('tự tạm dừng', async () => (await campaign(id)).status === 'paused');
  const c = await campaign(id);
  expect(c).toMatchObject({ failed: 5, sent: 0, pending: 0 });
  expect(c.pausedReason).toContain('5 mail liên tiếp');
  expect(await mailedTo('fiveok')).toEqual([]);

  // Sending the failed ones again on a paused campaign releases nobody who was held.
  await retry(id);
  await new Promise((r) => setTimeout(r, 800));
  await tick();
  expect((await campaign(id)).status).toBe('paused');
  expect(await mailedTo('fiveok')).toEqual([]);
  await call('DELETE', `/mail/campaigns/${id}`);
});

test('a chosen retry sends exactly the ones named', async () => {
  const id = await makeCampaign('Gửi lại vài người', `Họ tên,Email\nA,chosenok@e2e.test\nB,fail+chosen1@e2e.test\nC,fail+chosen2@e2e.test`);
  await send(id);
  await until('xong', async () => (await campaign(id)).status === 'done');
  const page = await call<{ items: Array<{ id: number; email: string; status: string }> }>('GET', `/mail/campaigns/${id}/recipients`, undefined, [{ status: 'failed' }]);
  expect(page.data.items).toHaveLength(2);
  const one = page.data.items[0]!;
  sql(`UPDATE mail_recipients SET email = 'chosenfixed@e2e.test' WHERE id = ${one.id}`);
  expect((await retry(id, [one.id])).ok).toBe(true);
  await until('gửi xong người đã chọn', async () => (await campaign(id)).sent === 2);
  expect(await campaign(id)).toMatchObject({ status: 'done', failed: 1 });
  expect(await mailedTo('chosenfixed')).toHaveLength(1);
});

test('a campaign with nobody left finishes, and can be deleted', async () => {
  const list = `Họ tên,Email\n${[0, 1, 2, 3, 4].map((i) => `F${i},fail+left${i}@e2e.test`).join('\n')}`;
  const id = await makeCampaign('Không còn ai', list);
  await send(id);
  await until('tự tạm dừng', async () => (await campaign(id)).failed === 5);
  const out = await send(id).catch(() => null);
  if ((await campaign(id)).status !== 'done') expect(out?.ok).toBe(true);
  expect((await campaign(id)).status).toBe('done');
  expect((await call('DELETE', `/mail/campaigns/${id}`)).ok).toBe(true);
});

test('the job frees a campaign already stuck as Đang gửi', async () => {
  const id = await makeCampaign('Kẹt', people('stuck', 2));
  sql(`UPDATE mail_recipients SET status = 'sent', sent_at = datetime('now', '+7 hours') WHERE campaign_id = ${id}; UPDATE mail_campaigns SET status = 'sending' WHERE id = ${id}`);
  await tick();
  await until('thành xong', async () => (await campaign(id)).status === 'done');
});

test('a quota answer holds every queue, and they carry on by themselves', async () => {
  const id = await makeCampaign('Hạn mức nhà cung cấp', `Họ tên,Email\nA,quotaok0@e2e.test\nB,quota+q@e2e.test\nC,quotaok1@e2e.test`);
  try {
    await send(id);
    await until('tạm dừng vì quota', async () => (await campaign(id)).status === 'paused');
    const c = await campaign(id);
    expect(c.pausedReason).toContain('giới hạn gửi mail');
    expect(c.pending).toBe(2);
    await tick();
    expect((await campaign(id)).sent).toBe(c.sent);

    sql(`UPDATE mail_recipients SET email = 'quotaok2@e2e.test' WHERE campaign_id = ${id} AND email = 'quota+q@e2e.test'`);
    clearQuotaHold();
    const end = await drain(id);
    expect(end).toMatchObject({ status: 'done', sent: 3 });
    expect(new Set(await mailedTo('quotaok')).size).toBe(3);
  } finally {
    clearQuotaHold();
  }
});

test('the day\'s budget stops the queue, which carries on when there is room', async () => {
  const before = (await call<{ sent24h: number }>('GET', '/mail/budget')).data.sent24h;
  const id = await makeCampaign('Ngân sách', people('budget', 5));
  try {
    setConfig('MAIL_DAILY_BUDGET', String(before + 2));
    await send(id);
    await until('dừng ở hạn mức', async () => (await campaign(id)).status === 'paused');
    const c = await campaign(id);
    expect(c).toMatchObject({ sent: 2, pending: 3 });
    expect(c.pausedReason).toContain('hạn mức');
    await tick();
    expect((await campaign(id)).sent).toBe(2);
    setConfig('MAIL_DAILY_BUDGET', '5000');
    expect(await drain(id)).toMatchObject({ status: 'done', sent: 5 });
  } finally {
    setConfig('MAIL_DAILY_BUDGET', '5000');
  }
});

test('with no sending account nothing is accepted, and everyone is told', async () => {
  const id = await makeCampaign('Chưa cấu hình', people('nomail', 2));
  try {
    setConfig('MAIL_PROVIDER', 'smtp');
    expect((await campaign(id)).mailProblem).toBeTruthy();
    expect((await call<{ problem: string | null }>('GET', '/mail/budget')).data.problem).toBeTruthy();
    const refused = await send(id);
    expect(refused.ok).toBe(false);
    expect(refused.http).toBe(400);
    expect((await campaign(id)).status).toBe('draft');
  } finally {
    setConfig('MAIL_PROVIDER', 'log');
  }
  await call('DELETE', `/mail/campaigns/${id}`);
});

test('a list keeps the good rows and reports the others', async () => {
  const made = await call<{ id: number }>('POST', '/mail/campaigns', { data: { name: 'Danh sách hỏng', subject: 'x', body: BODY, format: 'html' } });
  const r = await call<{ total: number; skipped: Array<{ row: number; reason: string }> }>('POST', `/mail/campaigns/${made.data.id}/recipients`, {
    text: 'Họ tên\tEmail\nAn\tan@e2e.test\nBình\tkhong-hop-le\nChi\tan@e2e.test\nDũng\t',
  });
  expect(r.data.total).toBe(1);
  expect(r.data.skipped.map((s) => s.row)).toEqual([3, 4, 5]);
  await call('DELETE', `/mail/campaigns/${made.data.id}`);
});

test('a list over the limit is refused whole', async () => {
  const made = await call<{ id: number }>('POST', '/mail/campaigns', { data: { name: 'Quá dài', subject: 'x', body: BODY, format: 'html' } });
  const r = await call('POST', `/mail/campaigns/${made.data.id}/recipients`, { text: people('limit', 1001) });
  expect(r.ok).toBe(false);
  expect(r.error).toContain('1000');
  await call('DELETE', `/mail/campaigns/${made.data.id}`);
});

test('what is sent is made safe, in the mail and in what a list fills it with', async () => {
  const body = '<!doctype html><html><body><script>alert(1)</script><a href="javascript:alert(2)" onclick="alert(3)">x</a><p>{{Họ tên}}</p><a href="{{Link}}">y</a></body></html>';
  const id = await makeCampaign('Độc hại', 'Họ tên,Email,Link\n"<img src=x onerror=alert(4)>",xss@e2e.test,javascript:alert(5)', { body });
  const r = await call<{ html: string }>('GET', `/mail/campaigns/${id}/preview`, undefined, [null]);
  expect(r.data.html).not.toMatch(/<script|<img[^>]*onerror|onclick|href="javascript/);
  expect(r.data.html).toContain('&lt;img');
  await call('DELETE', `/mail/campaigns/${id}`);
});

test('a campaign set for later goes at its time, each person once', async () => {
  const id = await makeCampaign('Hẹn giờ', people('sched', 3));
  const tomorrow = new Date(Date.now() + 7 * 3_600_000 + 86_400_000).toISOString().slice(0, 16);
  const yesterday = new Date(Date.now() + 7 * 3_600_000 - 86_400_000).toISOString().slice(0, 16);
  expect((await call('POST', `/mail/campaigns/${id}/schedule`, { at: yesterday })).ok).toBe(false);
  expect((await call('POST', `/mail/campaigns/${id}/schedule`, { at: tomorrow })).ok).toBe(true);

  // Waiting: nothing goes, and it cannot be changed under what was checked.
  await tick();
  expect(await campaign(id)).toMatchObject({ status: 'draft', sent: 0 });
  expect(await mailedTo('sched')).toEqual([]);
  expect((await call('PATCH', `/mail/campaigns/${id}`, { data: { name: 'x', subject: 'y', body: BODY, format: 'html' } })).ok).toBe(false);

  // Its time comes.
  sql(`UPDATE mail_campaigns SET scheduled_at = datetime('now', '+7 hours', '-1 minute') WHERE id = ${id}`);
  await Promise.all([tick(), tick()]);
  const end = await drain(id);
  expect(end).toMatchObject({ status: 'done', sent: 3 });
  expect(end.scheduledAt).toBeNull();
  const to = await mailedTo('sched');
  expect(to).toHaveLength(3);
  expect(new Set(to).size).toBe(3);
});

test('a campaign whose time comes with no sending account pauses and says why', async () => {
  const id = await makeCampaign('Hẹn giờ không gửi được', people('schednomail', 2));
  const tomorrow = new Date(Date.now() + 7 * 3_600_000 + 86_400_000).toISOString().slice(0, 16);
  await call('POST', `/mail/campaigns/${id}/schedule`, { at: tomorrow });
  sql(`UPDATE mail_campaigns SET scheduled_at = datetime('now', '+7 hours', '-1 minute') WHERE id = ${id}`);
  try {
    setConfig('MAIL_PROVIDER', 'smtp');
    await tick();
    await until('tạm dừng', async () => (await campaign(id)).status === 'paused');
    expect((await campaign(id)).pausedReason).toContain('Đến giờ hẹn');
  } finally {
    setConfig('MAIL_PROVIDER', 'log');
  }
  await send(id);
  expect(await drain(id)).toMatchObject({ status: 'done', sent: 2 });
});

test('moving the rest to a new draft mails nobody twice', async () => {
  const id = await makeCampaign('Sửa giữa chừng', people('rest', 45));
  await send(id);
  await pause(id);
  await new Promise((r) => setTimeout(r, 1500));
  const stopped = await campaign(id);
  const moved = await call<{ id: number; moved: number }>('POST', `/mail/campaigns/${id}/rest`, {});
  expect(moved.ok).toBe(true);
  expect(moved.data.moved).toBe(45 - stopped.sent);
  expect((await campaign(id)).status).toBe('done');
  await call('PATCH', `/mail/campaigns/${moved.data.id}`, { data: { name: 'Bản sửa', subject: 'Đã sửa {{Họ tên}}', body: BODY, format: 'html' } });
  await send(moved.data.id);
  await drain(moved.data.id);
  const to = await mailedTo('rest');
  expect(to).toHaveLength(45);
  expect(new Set(to).size).toBe(45);
});

test('empty cells and likely typos are reported, and the list is kept', async () => {
  const made = await call<{ id: number }>('POST', '/mail/campaigns', { data: { name: 'Ô trống', subject: 'Chào {{Họ tên}}', body: BODY, format: 'html' } });
  const r = await call<{ total: number; typos: Array<{ suggest: string }> }>('POST', `/mail/campaigns/${made.data.id}/recipients`, { text: 'Họ tên,Email\nAn,a@gmail.con\n,b@e2e.test\nChi,c@gmail..com' });
  expect(r.data.total).toBe(2);
  expect(r.data.typos.map((t) => t.suggest)).toEqual(['a@gmail.com']);
  expect((await call<{ blankCounts: Record<string, number> }>('GET', `/mail/campaigns/${made.data.id}`)).data.blankCounts).toEqual({ 'Họ tên': 1 });
  await call('DELETE', `/mail/campaigns/${made.data.id}`);
});

test('a column written the macOS way still fills its variable', async () => {
  const name = 'Họ tên'.normalize('NFD');
  const id = await makeCampaign('Unicode', `${name},Email\nAn,nfd@e2e.test`, { subject: 'Chào {{Họ tên}}' });
  const r = await call<{ subject: string }>('GET', `/mail/campaigns/${id}/preview`, undefined, [null]);
  expect(r.data.subject).toBe('Chào An');
  await call('DELETE', `/mail/campaigns/${id}`);
});

test('deleting a campaign gives no mails back to the budget, and every mail counts', async () => {
  const budget = async () => (await call<{ sent24h: number }>('GET', '/mail/budget')).data.sent24h;
  const id = await makeCampaign('Xoá không trả hạn mức', people('nogiveback', 2));
  const before = await budget();
  await send(id);
  await until('gửi xong', async () => (await campaign(id)).status === 'done');
  expect(await budget()).toBe(before + 2);
  await call('DELETE', `/mail/campaigns/${id}`);
  expect(await budget()).toBe(before + 2);
  const other = await makeCampaign('Thử cũng tính', people('testcounts', 1));
  await call('POST', `/mail/campaigns/${other}/test`, { recipientId: null });
  expect(await budget()).toBe(before + 3);
  await call('DELETE', `/mail/campaigns/${other}`);
});
