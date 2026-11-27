import type { BankAdminRow, BankInput, Me, Ok } from '@hbac/contract';
import { logEvent } from '../db/log';
import type { Env } from '../env';
import { badRequest, notFound, fieldError } from '../lib/errors';

/**
 * The banks members pick from for their own account, and that transfer QR
 * codes are built from (img.vietqr.io takes the bank code). Managed by
 * settings.manage.
 *
 * The code is the key: members' accounts store it, so it never changes once
 * created, and a bank someone uses cannot be deleted.
 */

const CODE = /^[A-Z0-9]{2,20}$/;
const BIN = /^\d{6}$/;

/** Validates bank input, or throws with a reason an admin can act on. `code` is ignored on update. */
export function sanitizeBank(raw: unknown): BankInput {
  const d = (raw ?? {}) as Partial<Record<keyof BankInput, unknown>>;
  const code = String(d.code ?? '').trim().toUpperCase();
  const name = String(d.name ?? '').trim().replace(/\s+/g, ' ');
  const vietqrId = String(d.vietqrId ?? '').trim();
  if (!CODE.test(code)) throw badRequest('Mã ngân hàng gồm 2 đến 20 chữ cái hoặc chữ số, ví dụ VCB, TCB, MB.');
  if (!name) throw badRequest('Thiếu tên ngân hàng.');
  if (name.length > 100) throw badRequest('Tên ngân hàng tối đa 100 ký tự.');
  if (vietqrId && !BIN.test(vietqrId)) throw badRequest('Mã BIN (VietQR) gồm đúng 6 chữ số, ví dụ 970436, hoặc để trống.');
  return { code, name, vietqrId };
}

/**
 * A member's own account, or throws. The number goes into every transfer QR
 * built for them, so a typo (a letter for a digit, a stray symbol) would send
 * people who owe them money to a code no bank app reads. Digits, or the
 * letters some banks allow in alias accounts; spaces and dashes are dropped.
 * All three empty clears the account.
 */
export function sanitizeMemberBank(raw: unknown): { bankCode: string; bankNumber: string; bankOwner: string } {
  const d = (raw ?? {}) as Record<string, unknown>;
  const bankCode = String(d.bankCode ?? '').trim().toUpperCase();
  const bankNumber = String(d.bankNumber ?? '').replace(/[\s.-]/g, '').toUpperCase();
  const bankOwner = String(d.bankOwner ?? '').trim().replace(/\s+/g, ' ');
  if (!bankCode && !bankNumber && !bankOwner) return { bankCode, bankNumber, bankOwner };
  if (!bankCode) throw fieldError('bankCode', 'Chọn ngân hàng.');
  if (!/^[A-Z0-9]{4,30}$/.test(bankNumber)) throw fieldError('bankNumber', 'Số tài khoản chỉ gồm chữ số (hoặc chữ cái với tài khoản định danh), 4 đến 30 ký tự.');
  if (!bankOwner) throw fieldError('bankOwner', 'Thiếu tên chủ tài khoản.');
  if (bankOwner.length > 100 || /[<>{}]/.test(bankOwner)) throw fieldError('bankOwner', 'Tên chủ tài khoản không hợp lệ.');
  return { bankCode, bankNumber, bankOwner };
}

interface Row {
  code: string;
  name: string;
  vietqr_id: string | null;
  member_count: number;
}

const toRow = (r: Row): BankAdminRow => ({ code: r.code, name: r.name, vietqrId: r.vietqr_id ?? '', memberCount: r.member_count });

const SELECT = `
  SELECT b.code, b.name, b.vietqr_id,
         (SELECT COUNT(*) FROM members m WHERE m.bank_code = b.code) AS member_count
  FROM banks b`;

export async function listBanksAdmin(env: Env): Promise<BankAdminRow[]> {
  const { results } = await env.DB.prepare(`${SELECT} ORDER BY b.name`).all<Row>();
  return results.map(toRow);
}

async function mustGet(env: Env, code: string): Promise<BankAdminRow> {
  const row = await env.DB.prepare(`${SELECT} WHERE b.code = ?`).bind(code).first<Row>();
  if (!row) throw notFound(`Không có ngân hàng mã ${code}.`);
  return toRow(row);
}

export async function createBank(env: Env, me: Me, raw: unknown): Promise<BankAdminRow> {
  const b = sanitizeBank(raw);
  const dup = await env.DB.prepare('SELECT name FROM banks WHERE code = ? COLLATE NOCASE').bind(b.code).first<{ name: string }>();
  if (dup) throw badRequest(`Mã ${b.code} đã có (${dup.name}).`);
  await env.DB.prepare('INSERT INTO banks (code, name, vietqr_id) VALUES (?, ?, ?)').bind(b.code, b.name, b.vietqrId || null).run();
  await logEvent(env.DB, 'INFO', 'CREATE_BANK', `${b.code} ${b.name}`, me.fullName);
  return mustGet(env, b.code);
}

export async function updateBank(env: Env, me: Me, codeParam: string, raw: unknown): Promise<BankAdminRow> {
  const code = String(codeParam ?? '').toUpperCase();
  const before = await mustGet(env, code);
  // The code in the body is ignored: it is the key members' accounts point at.
  const b = sanitizeBank({ ...(raw as object), code });
  await env.DB.prepare('UPDATE banks SET name = ?, vietqr_id = ? WHERE code = ?').bind(b.name, b.vietqrId || null, code).run();
  await logEvent(env.DB, 'INFO', 'UPDATE_BANK_ENTRY', `${code}: ${before.name} → ${b.name}${b.vietqrId ? ` (BIN ${b.vietqrId})` : ''}`, me.fullName);
  return mustGet(env, code);
}

export async function deleteBank(env: Env, me: Me, codeParam: string): Promise<Ok> {
  const code = String(codeParam ?? '').toUpperCase();
  const bank = await mustGet(env, code);
  if (bank.memberCount > 0) {
    const { results } = await env.DB.prepare('SELECT full_name FROM members WHERE bank_code = ? ORDER BY full_name LIMIT 5').bind(code).all<{ full_name: string }>();
    const names = results.map((r) => r.full_name).join(', ');
    throw badRequest(`${bank.memberCount} thành viên đang dùng ${code} (${names}${bank.memberCount > 5 ? ', …' : ''}). Họ cần đổi ngân hàng trước khi xoá.`);
  }
  await env.DB.prepare('DELETE FROM banks WHERE code = ?').bind(code).run();
  await logEvent(env.DB, 'WARN', 'DELETE_BANK', `${code} ${bank.name}`, me.fullName);
  return { success: true };
}

/** A member's own bank form: the code must be one of the listed banks, or empty to clear. */
export async function assertKnownBank(env: Env, code: string): Promise<void> {
  if (!code) return;
  const hit = await env.DB.prepare('SELECT 1 FROM banks WHERE code = ?').bind(code).first();
  if (!hit) throw fieldError('bankCode', 'Ngân hàng không có trong danh sách. Chọn lại từ danh sách, hoặc nhờ quản trị viên thêm ngân hàng.');
}
