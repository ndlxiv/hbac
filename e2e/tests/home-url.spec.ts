import { expect, test } from '@playwright/test';
import { signIn } from '../support/harness';

// The member home is /home (02/12/2026). /portal, in mail and notifications already out, answers 301 with its query.

test('the old /portal address redirects to /home and keeps the query', async ({ request }) => {
  const res = await request.get('/portal?bill=abc&day=2031-03-10', { maxRedirects: 0 });
  expect(res.status()).toBe(301);
  expect(res.headers().location).toBe('/home?bill=abc&day=2031-03-10');
  expect((await request.get('/portal', { maxRedirects: 0 })).headers().location).toBe('/home');
});

test('signing in lands on /home, and the menu says Trang chủ', async ({ page }) => {
  await signIn(page);
  await page.goto('/portal');
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByTestId('member-home')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Trang chủ' }).first()).toHaveAttribute('href', '/home');
});
