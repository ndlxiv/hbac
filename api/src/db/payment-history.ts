import { foldText, type Me, type PaymentHistoryItem, type PaymentHistoryPage } from '@hbac/contract';
import type { Env } from '../env';
import { rows } from './rows';

const PAGE_SIZES = [10, 20, 50, 100];
const ORDER = 'paidDate DESC, billId DESC';

// SQLite lower() handles ASCII. Map non-ASCII Latin and combining characters with
// the contract's Vietnamese folding rules, including decomposed input from imports.
const LATIN_RANGES = [[0xc0, 0x24f], [0x300, 0x36f], [0x1e00, 0x1eff]] as const;
const FOLD_MAP = JSON.stringify(Object.fromEntries(
  LATIN_RANGES.flatMap(([start, end]) =>
    Array.from({ length: end - start + 1 }, (_, i) => String.fromCodePoint(start + i))
      .flatMap((character) => foldText(character) === character ? [] : [[character, foldText(character)]]),
  ),
));

const SOURCE = `
  SELECT s.bill_id AS billId, b.public_id AS publicId, b.description, s.amount,
         b.bill_date AS date, NULLIF(s.paid_date, '') AS paidDate, p.full_name AS payerName
  FROM splits s JOIN bills b ON b.id = s.bill_id JOIN members p ON p.id = b.paid_by_member_id
  WHERE s.member_id = ? AND s.paid_status = 'PAID' AND b.status IN ('OPEN', 'DONE')`;

// Fold only on searches. instr treats %, _ and other wildcard characters literally.
// The NUL-free separator keeps a match from spanning the description and payer name.
const SEARCH = `,
  mapping AS MATERIALIZED (SELECT key, value FROM json_each(?)),
  letters(billId, rest, folded) AS (
    SELECT billId, description || char(31) || payerName, '' FROM source
    UNION ALL
    SELECT billId, substr(rest, 2),
           folded || CASE WHEN unicode(rest) < 128 THEN lower(substr(rest, 1, 1))
                      ELSE COALESCE((SELECT value FROM mapping WHERE key = substr(rest, 1, 1)), substr(rest, 1, 1))
                     END
    FROM letters WHERE rest <> ''
  ),
  matches AS MATERIALIZED (
    SELECT source.* FROM source JOIN letters USING (billId)
    WHERE rest = '' AND (instr(folded, ?) > 0 OR CAST(billId AS TEXT) = ?)
  )`;

export async function getMyPaymentHistory(
  env: Env, member: Me, page: unknown, size: unknown, q: unknown, focus: unknown,
): Promise<PaymentHistoryPage> {
  const requestedPage = typeof page === 'number' && Number.isSafeInteger(page) && page > 0 ? page : 1;
  const pageSize = typeof size === 'number' && PAGE_SIZES.includes(size) ? size : 20;
  const focusId = typeof focus === 'number' && Number.isSafeInteger(focus) && focus > 0 ? focus : 0;
  const needle = typeof q === 'string' ? foldText(q.slice(0, 150).trim()) : '';
  const args = needle ? [Number(member.memberId), FOLD_MAP, needle, needle.replace(/^#/, '')] : [Number(member.memberId)];
  const from = needle ? 'matches' : 'source';
  const cte = `WITH RECURSIVE source AS (${SOURCE})${needle ? SEARCH : ''}`;
  const result = await env.DB.prepare(`${cte},
    totals AS (SELECT COUNT(*) AS totalCount, COALESCE(SUM(amount), 0) AS totalAmount FROM ${from}),
    ${focusId ? `ranked AS (SELECT billId, ROW_NUMBER() OVER (ORDER BY ${ORDER}) AS position FROM ${from}),
      focus_page AS (SELECT CAST((position - 1) / ? AS INTEGER) + 1 AS page FROM ranked WHERE billId = ?),` : ''}
    target AS (
      SELECT totalCount, totalAmount,
        ${focusId ? 'COALESCE((SELECT page FROM focus_page), fallback)' : 'fallback'} AS actualPage,
        ${focusId ? 'EXISTS(SELECT 1 FROM focus_page)' : '0'} AS focusFound
      FROM (SELECT totals.*, MIN(?, MAX(1, CAST((totalCount + ? - 1) / ? AS INTEGER))) AS fallback FROM totals)
    ),
    page_items AS (
      SELECT * FROM ${from} ORDER BY ${ORDER} LIMIT ? OFFSET ((SELECT actualPage FROM target) - 1) * ?
    )
    SELECT target.*, page_items.* FROM target LEFT JOIN page_items ON 1 ORDER BY ${ORDER}`
  ).bind(...args, ...(focusId ? [pageSize, focusId] : []), requestedPage, pageSize, pageSize, pageSize, pageSize)
    .all<PaymentHistoryItem & { actualPage: number; focusFound: number; totalCount: number; totalAmount: number }>();
  const pageRows = rows(result);
  const summary = pageRows[0];
  return {
    items: pageRows.flatMap(({ billId, publicId, description, amount, date, paidDate, payerName }) =>
      billId === null ? [] : [{ billId, publicId, description, amount, date, paidDate, payerName }]),
    page: summary?.actualPage ?? 1,
    pageSize,
    totalCount: summary?.totalCount ?? 0,
    totalAmount: summary?.totalAmount ?? 0,
    focusFound: summary?.focusFound === 1,
  };
}
