import { expect, test, type Page } from '@playwright/test';
import { call, signIn } from '../support/harness';

// A scrollbar never runs into a rounded corner (Plan CP 5, 28/11/2026: "đè vào phần UI góc dưới ở nhiều màn hình và
// modal"). The track stops 12px from each end (index.css); a corner curves in over at most 10px at the bar's edge
// while it is rounded 28px or less. So: every area that scrolls and meets a rounded corner meets one of 28px at most.

async function offenders(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const radius = (el: Element, corner: 'TopRight' | 'BottomRight' | 'BottomLeft') => parseFloat(getComputedStyle(el)[`border${corner}Radius` as 'borderTopRightRadius']) || 0;
    const clips = (el: Element) => el.tagName === 'DIALOG' || getComputedStyle(el).overflow !== 'visible';
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('*'))) {
      const cs = getComputedStyle(el);
      const ys = /(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1;
      const xs = /(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1;
      if ((!ys && !xs) || !el.offsetParent && el.tagName !== 'DIALOG' || el.tagName === 'MAIN' || el === document.documentElement || el === document.body) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      // The element itself and every clipping box around it whose corner it reaches.
      for (let a: Element | null = el; a && a !== document.body; a = a.parentElement) {
        if (a !== el && !clips(a)) continue;
        const b = a.getBoundingClientRect();
        const right = Math.abs(b.right - r.right) < 2;
        const bottom = Math.abs(b.bottom - r.bottom) < 2;
        const top = Math.abs(b.top - r.top) < 2;
        const left = Math.abs(b.left - r.left) < 2;
        const hit = [ys && right && bottom && radius(a, 'BottomRight'), ys && right && top && radius(a, 'TopRight'), xs && bottom && left && radius(a, 'BottomLeft'), xs && bottom && right && radius(a, 'BottomRight')].filter((v): v is number => typeof v === 'number' && v > 28);
        if (hit.length) out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)} meets a ${Math.max(...hit)}px corner`);
      }
    }
    return out;
  });
}

for (const [label, width, height] of [['computer', 1280, 720], ['phone', 390, 700]] as const) {
  test(`no scrollbar runs into a rounded corner, ${label}`, async ({ page }) => {
    test.setTimeout(120_000);
    await signIn(page);
    await page.setViewportSize({ width, height });
    const problems: string[] = [];
    const bill = await call<Array<{ billId: number }>>('GET', '/me/bills');
    for (const path of ['/portal?settings=profile', '/portal?settings=roles', '/portal?settings=members', '/portal?settings=teams', '/mail?new=1', '/docs', '/notifications', ...(bill.ok && bill.data[0] ? [`/bills?bill=${bill.data[0].billId}`] : [])]) {
      await page.goto(path);
      await page.waitForTimeout(1000);
      for (const p of await offenders(page)) problems.push(`${path}: ${p}`);
    }
    await page.goto('/portal?settings=roles');
    await page.getByRole('button', { name: 'Tạo vai trò' }).first().click();
    await page.waitForTimeout(600);
    for (const p of await offenders(page)) problems.push(`Tạo vai trò: ${p}`);
    expect(problems).toEqual([]);
  });
}

test('the track stops 12px from each end', async ({ page }) => {
  await page.goto('/login');
  const css = await page.evaluate(async () => {
    const sheets = Array.from(document.styleSheets);
    return sheets.flatMap((s) => { try { return Array.from(s.cssRules).map((r) => r.cssText); } catch { return []; } }).join('\n');
  });
  expect(css).toMatch(/::-webkit-scrollbar-track\s*\{\s*margin: 12px;/);
});
