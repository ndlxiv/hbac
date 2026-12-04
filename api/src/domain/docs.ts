import { noteActivity } from '../db/archive';
import {
  DOC_CATEGORIES, docAccess, foldText, type Doc, type DocCategory, type DocInput, type DocSummary, type DocViewer, type Me, type Ok,
  type RoleSummary, vnIso } from '@hbac/contract';
import { activeHoldersOf } from '../db/notification-delivery';
import { deliver } from './inbox';
import { logEvent } from '../db/log';
import { listRoleSummaries } from '../db/roles';
import type { Env } from '../env';
import { badRequest, forbidden, notFound, fieldError } from '../lib/errors';
import { slugify } from './posts';
import { assertCanGrant, can, changedRoleIds, sanitizeRoleIds } from './rbac';
import { sanitizeLinks } from './task-rules';

/**
 * Club documents (Plan S): processes, forms, guides, rules. Members only.
 *
 * Reading and editing are decided per document by `docAccess` (contract). A
 * document the caller may not read answers 404, never 403, so a limited
 * document does not reveal that it exists.
 */

export const DOC_TITLE_MAX = 120;
export const DOC_SUMMARY_MAX = 300;
export const DOC_BODY_MAX = 50_000;
const ROLES_MAX = 30;

/** Slugs the SPA uses for its own pages under /docs. */
const RESERVED_SLUGS = new Set(['new']);

export function sanitizeDoc(raw: unknown): DocInput {
  const d = (raw ?? {}) as Partial<Record<keyof DocInput, unknown>>;
  const title = String(d.title ?? '').trim().replace(/\s+/g, ' ');
  if (!title) throw fieldError('title', 'Tài liệu cần có tiêu đề.');
  if (title.length > DOC_TITLE_MAX) throw fieldError('title', `Tiêu đề tối đa ${DOC_TITLE_MAX} ký tự.`);
  const category = String(d.category ?? '') as DocCategory;
  if (!DOC_CATEGORIES.includes(category)) throw badRequest('Nhóm tài liệu không hợp lệ.');
  const summary = String(d.summary ?? '').trim().replace(/\s+/g, ' ');
  if (summary.length > DOC_SUMMARY_MAX) throw fieldError('summary', `Tóm tắt tối đa ${DOC_SUMMARY_MAX} ký tự.`);
  const body = String(d.body ?? '').replace(/\r\n/g, '\n').trim();
  if (body.length > DOC_BODY_MAX) throw fieldError('body', `Nội dung tối đa ${DOC_BODY_MAX.toLocaleString('vi-VN')} ký tự.`);
  const editorRoleIds = sanitizeRoleIds(d.editorRoleIds ?? []);
  const readerRoleIds = sanitizeRoleIds(d.readerRoleIds ?? []);
  if (editorRoleIds.length > ROLES_MAX || readerRoleIds.length > ROLES_MAX) throw badRequest(`Tối đa ${ROLES_MAX} vai trò.`);
  return { title, category, summary, body, links: sanitizeLinks(d.links), pinned: d.pinned === true, ...(d.notifyReaders === true ? { notifyReaders: true } : {}), editorRoleIds, readerRoleIds };
}

/** The first of base, base-2, base-3… nobody has taken. */
export function pickSlug(base: string, taken: ReadonlySet<string>): string {
  const b = base || 'tai-lieu';
  if (!taken.has(b) && !RESERVED_SLUGS.has(b)) return b;
  for (let n = 2; ; n++) if (!taken.has(`${b}-${n}`)) return `${b}-${n}`;
}

/** What the search box matches: every word of the query, diacritics ignored. */
export const searchText = (d: Pick<DocInput, 'title' | 'summary' | 'body' | 'links'>) =>
  foldText([d.title, d.summary, d.body, ...d.links.map((l) => l.title)].join(' ')).replace(/\s+/g, ' ');

export function viewerOf(me: Me): DocViewer {
  return { current: me.status === 'active' && me.active, manage: can(me, 'docs.manage'), roleIds: me.roles.map((r) => r.id) };
}

interface DocRow {
  id: number;
  slug: string;
  title: string;
  category: DocCategory;
  summary: string;
  body?: string;
  links?: string;
  pinned: number;
  created_at: string;
  created_name: string;
  updated_at: string;
  updated_name: string;
  editor_ids: string | null;
  reader_ids: string | null;
}

const ids = (s: string | null) => (s ? s.split(',').map(Number) : []);

const SELECT = (withBody: boolean) => `
  SELECT d.id, d.slug, d.title, d.category, d.summary, d.pinned, d.created_at, d.updated_at,
         ${withBody ? 'd.body, d.links,' : ''}
         c.full_name AS created_name, u.full_name AS updated_name,
         (SELECT group_concat(role_id) FROM doc_editor_roles WHERE doc_id = d.id) AS editor_ids,
         (SELECT group_concat(role_id) FROM doc_reader_roles WHERE doc_id = d.id) AS reader_ids
    FROM docs d JOIN members c ON c.id = d.created_by JOIN members u ON u.id = d.updated_by`;

const iso = (s: string) => vnIso(s);

function toSummary(r: DocRow): DocSummary {
  return {
    id: r.id, slug: r.slug, title: r.title, category: r.category, summary: r.summary, pinned: r.pinned === 1,
    restricted: Boolean(r.reader_ids), updatedAt: iso(r.updated_at), updatedByName: r.updated_name,
  };
}

function toDoc(r: DocRow, viewer: DocViewer): Doc {
  const editorRoleIds = ids(r.editor_ids);
  const readerRoleIds = ids(r.reader_ids);
  let links: Doc['links'] = [];
  try {
    links = JSON.parse(r.links ?? '[]');
  } catch {
    links = [];
  }
  return {
    ...toSummary(r), body: r.body ?? '', links, createdAt: iso(r.created_at), createdByName: r.created_name,
    editorRoleIds, readerRoleIds, canEdit: docAccess({ editorRoleIds, readerRoleIds }, viewer).edit, canManage: viewer.manage,
  };
}

const readable = (r: DocRow, viewer: DocViewer) => docAccess({ editorRoleIds: ids(r.editor_ids), readerRoleIds: ids(r.reader_ids) }, viewer).read;

function mustBeCurrent(me: Me): DocViewer {
  const viewer = viewerOf(me);
  if (!viewer.current) throw forbidden('docs: not a current member');
  return viewer;
}

export async function listDocs(env: Env, me: Me, q: unknown): Promise<DocSummary[]> {
  const viewer = mustBeCurrent(me);
  const words = foldText(String(q ?? '')).split(/\s+/).filter(Boolean).slice(0, 8);
  const where = words.map(() => "d.search_text LIKE ? ESCAPE '\\'").join(' AND ');
  const binds = words.map((w) => `%${w.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
  const { results } = await env.DB.prepare(`${SELECT(false)} ${where ? `WHERE ${where}` : ''} ORDER BY d.pinned DESC, d.updated_at DESC, d.id DESC`)
    .bind(...binds)
    .all<DocRow>();
  return results.filter((r) => readable(r, viewer)).map(toSummary);
}

async function loadDoc(env: Env, where: 'slug' | 'id', value: string | number): Promise<DocRow | null> {
  return env.DB.prepare(`${SELECT(true)} WHERE d.${where} = ?`).bind(value).first<DocRow>();
}

export async function getDoc(env: Env, me: Me, slug: unknown): Promise<Doc> {
  const viewer = mustBeCurrent(me);
  const row = await loadDoc(env, 'slug', String(slug ?? ''));
  if (!row || !readable(row, viewer)) throw notFound('Không tìm thấy tài liệu.');
  await noteActivity(env, Number(me.memberId), 'open_doc', row.id);
  return toDoc(row, viewer);
}

/**
 * Role ids must exist; and like every other place roles are handed out, you
 * may only add or remove an editor role whose permissions you hold yourself.
 */
async function checkRoles(env: Env, actor: Me, input: DocInput, before: { editorRoleIds: number[] }): Promise<void> {
  const all = await listRoleSummaries(env.DB);
  const byId = new Map<number, RoleSummary>(all.map((r) => [r.id, r]));
  for (const id of [...input.editorRoleIds, ...input.readerRoleIds]) if (!byId.has(id)) throw badRequest('Vai trò không tồn tại.');
  for (const id of changedRoleIds(before.editorRoleIds, input.editorRoleIds)) {
    const role = byId.get(id);
    if (role) assertCanGrant(actor, role);
  }
}

function roleStatements(env: Env, docId: number, input: DocInput): D1PreparedStatement[] {
  return [
    env.DB.prepare('DELETE FROM doc_editor_roles WHERE doc_id = ?').bind(docId),
    env.DB.prepare('DELETE FROM doc_reader_roles WHERE doc_id = ?').bind(docId),
    ...input.editorRoleIds.map((r) => env.DB.prepare('INSERT INTO doc_editor_roles (doc_id, role_id) VALUES (?, ?)').bind(docId, r)),
    ...input.readerRoleIds.map((r) => env.DB.prepare('INSERT INTO doc_reader_roles (doc_id, role_id) VALUES (?, ?)').bind(docId, r)),
  ];
}

/** Resolve readers after the save, using the same role rules as the document itself. */
async function notifyDocReaders(env: Env, me: Me, doc: Doc, created: boolean): Promise<void> {
  try {
    const [members, managers] = await Promise.all([
      env.DB.prepare(`SELECT m.id, group_concat(mr.role_id) AS role_ids FROM members m
        LEFT JOIN member_roles mr ON mr.member_id = m.id
        WHERE m.active = 1 AND m.status = 'active' AND m.id != ? GROUP BY m.id`)
        .bind(Number(me.memberId)).all<{ id: number; role_ids: string | null }>(),
      activeHoldersOf(env.DB, 'docs.manage'),
    ]);
    const manage = new Set(managers);
    const recipients = members.results.filter((m) => docAccess(doc, {
      current: true, manage: manage.has(m.id), roleIds: ids(m.role_ids),
    }).read).map((m) => m.id);
    await deliver(env, recipients, {
      kind: 'DOC_UPDATED',
      title: created ? `Tài liệu mới: ${doc.title}` : `Tài liệu đã cập nhật: ${doc.title}`,
      body: `${me.fullName} đã lưu tài liệu. Mở để đọc nội dung.`,
      webhookBody: 'Mở để đọc nội dung.',
      link: `/docs/${doc.slug}`,
      // Plan DV: a document every member may read can be announced on the club's channels; a restricted one never is.
      ...(doc.readerRoleIds.length === 0 ? { audience: { kind: 'all' as const } } : {}),
    });
  } catch (error) {
    console.warn('document notification failed:', error);
  }
}

async function savedDoc(env: Env, me: Me, viewer: DocViewer, id: number, input: DocInput, created: boolean): Promise<Doc> {
  const doc = toDoc((await loadDoc(env, 'id', id))!, viewer);
  if (doc.pinned || (viewer.manage && input.notifyReaders)) {
    const notice = notifyDocReaders(env, me, doc, created);
    if (env.defer) env.defer(notice);
    else await notice;
  }
  return doc;
}

export async function createDoc(env: Env, me: Me, data: unknown): Promise<Doc> {
  const viewer = mustBeCurrent(me);
  const input = sanitizeDoc(data);
  await checkRoles(env, me, input, { editorRoleIds: [] });

  const base = slugify(input.title);
  const { results } = await env.DB.prepare('SELECT slug FROM docs WHERE slug = ? OR slug LIKE ?').bind(base, `${base}-%`).all<{ slug: string }>();
  const slug = pickSlug(base, new Set(results.map((r) => r.slug)));

  let docId: number;
  try {
    const res = await env.DB.prepare(
      `INSERT INTO docs (slug, title, category, summary, body, links, pinned, search_text, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(slug, input.title, input.category, input.summary, input.body, JSON.stringify(input.links), input.pinned ? 1 : 0,
        searchText(input), Number(me.memberId), Number(me.memberId))
      .run();
    docId = Number(res.meta.last_row_id);
  } catch (e) {
    if (String(e).includes('UNIQUE')) throw badRequest('Vừa có tài liệu trùng đường dẫn, hãy lưu lại.');
    throw e;
  }
  await env.DB.batch(roleStatements(env, docId, input));
  await logEvent(env.DB, 'INFO', 'CREATE_DOC', `#${docId} ${input.title}`, me.fullName);
  return savedDoc(env, me, viewer, docId, input, true);
}

export async function updateDoc(env: Env, me: Me, docId: unknown, data: unknown): Promise<Doc> {
  const viewer = mustBeCurrent(me);
  const row = await loadDoc(env, 'id', Number(docId));
  if (!row || !readable(row, viewer)) throw notFound('Không tìm thấy tài liệu.');
  const current = toDoc(row, viewer);
  if (!current.canEdit) throw forbidden(`${me.fullName} không được sửa tài liệu #${row.id}`);

  const input = sanitizeDoc(data);
  // Editing by role changes the content only: pinning and who reads or edits stay with docs.manage.
  if (!viewer.manage) {
    input.pinned = current.pinned;
    input.editorRoleIds = current.editorRoleIds;
    input.readerRoleIds = current.readerRoleIds;
  } else {
    await checkRoles(env, me, input, current);
  }

  await env.DB.batch([
    env.DB.prepare(
      `UPDATE docs SET title = ?, category = ?, summary = ?, body = ?, links = ?, pinned = ?, search_text = ?,
              updated_by = ?, updated_at = datetime('now', '+7 hours')
        WHERE id = ?`,
    ).bind(input.title, input.category, input.summary, input.body, JSON.stringify(input.links), input.pinned ? 1 : 0,
      searchText(input), Number(me.memberId), row.id),
    ...roleStatements(env, row.id, input),
  ]);
  await logEvent(env.DB, 'INFO', 'UPDATE_DOC', `#${row.id} ${input.title}`, me.fullName);
  return savedDoc(env, me, viewer, row.id, input, false);
}

export async function deleteDoc(env: Env, me: Me, docId: unknown): Promise<Ok> {
  mustBeCurrent(me);
  const row = await env.DB.prepare('SELECT id, title FROM docs WHERE id = ?').bind(Number(docId)).first<{ id: number; title: string }>();
  if (!row) throw notFound('Không tìm thấy tài liệu.');
  // Role rows go with it (ON DELETE CASCADE).
  await env.DB.prepare('DELETE FROM docs WHERE id = ?').bind(row.id).run();
  await logEvent(env.DB, 'INFO', 'DELETE_DOC', `#${row.id} ${row.title}`, me.fullName);
  return { success: true };
}
