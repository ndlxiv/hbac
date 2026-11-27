/**
 * Club documents (Plan S): processes, forms, guides and rules, for members only.
 *
 * Who reads and who edits is decided by `docAccess`, a pure function the
 * server uses to decide and the UI uses to offer only what will succeed.
 */

import type { TaskLink } from './tasks.js';

export type DocCategory = 'process' | 'form' | 'guide' | 'rule' | 'other';

export const DOC_CATEGORIES: readonly DocCategory[] = ['process', 'form', 'guide', 'rule', 'other'];

export const DOC_CATEGORY_LABEL: Record<DocCategory, string> = {
  process: 'Quy trình',
  form: 'Biểu mẫu',
  guide: 'Hướng dẫn',
  rule: 'Quy định',
  other: 'Khác',
};

/** A form or file a document points at: https only, never uploaded. Same shape as a task's links. */
export type DocLink = TaskLink;

/** A row of the list. */
export interface DocSummary {
  id: number;
  slug: string;
  title: string;
  category: DocCategory;
  summary: string;
  pinned: boolean;
  /** Limited to some roles: shown with a lock to those who can see it. */
  restricted: boolean;
  updatedAt: string;
  updatedByName: string;
}

export interface Doc extends DocSummary {
  body: string;
  links: DocLink[];
  createdAt: string;
  createdByName: string;
  editorRoleIds: number[];
  readerRoleIds: number[];
  /** The viewer may change the content. */
  canEdit: boolean;
  /** The viewer holds docs.manage: may delete, pin, and choose who reads and edits. */
  canManage: boolean;
}

export interface DocInput {
  /** Notify eligible readers once for this save. */
  notifyReaders?: boolean;
  title: string;
  category: DocCategory;
  summary: string;
  body: string;
  links: DocLink[];
  /** The next three are kept as they are when the editor lacks docs.manage. */
  pinned: boolean;
  editorRoleIds: number[];
  readerRoleIds: number[];
}

export interface DocViewer {
  /** Alumni read no documents: they are for members of the club now. */
  current: boolean;
  /** Holds docs.manage (the system role always does). */
  manage: boolean;
  roleIds: readonly number[];
}

export interface DocAccess {
  read: boolean;
  edit: boolean;
}

/**
 * Who may read and edit one document.
 *
 * docs.manage reads and edits everything. Otherwise a member edits when they
 * hold one of its editor roles, and reads when it is open to everyone, when
 * they hold one of its reader roles, or when they may edit it.
 */
export function docAccess(doc: { editorRoleIds: readonly number[]; readerRoleIds: readonly number[] }, viewer: DocViewer): DocAccess {
  if (!viewer.current) return { read: false, edit: false };
  if (viewer.manage) return { read: true, edit: true };
  const holds = (ids: readonly number[]) => ids.some((id) => viewer.roleIds.includes(id));
  const edit = holds(doc.editorRoleIds);
  const read = edit || doc.readerRoleIds.length === 0 || holds(doc.readerRoleIds);
  return { read, edit };
}

/** Lower case without Vietnamese diacritics: "Quy trình mượn phòng" → "quy trinh muon phong". */
export function foldText(s: string): string {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}
