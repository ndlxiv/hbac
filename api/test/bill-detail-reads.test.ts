import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Opening a khoản is one D1 round trip (Plan CO 2, 28/11/2026): it was the slowest read of the app at 297 ms, its
// reads waiting on each other in three steps.
describe('getBillDetail', () => {
  const src = readFileSync(fileURLToPath(new URL('../src/domain/bill-edit.ts', import.meta.url)), 'utf8');
  const body = src.slice(src.indexOf('export async function getBillDetail'), src.indexOf('\nexport async function updateBill'));

  it('reads everything in one batch', () => {
    expect(body.match(/db\.batch\(/g)).toHaveLength(1);
    expect(body).not.toMatch(/await (env\.DB|db)\.prepare/);
    expect(body).not.toMatch(/await (loadBill|listAttachments|listBillEvents|billMailStatus|hasTransferProof|getConfigValue)\(/);
  });
});
