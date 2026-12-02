import { claimProblem, commentChangeProblem } from '@hbac/contract';
import { readFileSync } from 'node:fs';
import { canCreateTask, canEditTask, canManageProject, taskAccess, taskLinkKind, taskMoveProblem, type TaskInput, type TaskStatus } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import {
  ASSIGNEES_MAX, LINKS_MAX, PROJECT_MEMBERS_MAX, changedFields, editSummary, sanitizeProject, isCalendarDate, moveEvent, sanitizeComment, sanitizeMove, sanitizeTask, vnDate,
} from '../src/domain/task-rules';

const assignee = { isAssignee: true, isReviewer: false };
const reviewer = { isAssignee: false, isReviewer: true };
const both = { isAssignee: true, isReviewer: true };
const stranger = { isAssignee: false, isReviewer: false };

describe('taskMoveProblem: who may move a task where', () => {
  const ok = (from: TaskStatus, to: TaskStatus, actor = assignee, note = '') => taskMoveProblem(from, to, actor, note) === null;

  it('lets an assignee start, pause and submit', () => {
    expect(ok('todo', 'doing')).toBe(true);
    expect(ok('doing', 'todo')).toBe(true);
    expect(ok('doing', 'review')).toBe(true);
    expect(ok('todo', 'review')).toBe(true);
  });

  it('keeps approving and reopening to the reviewer', () => {
    expect(ok('review', 'done')).toBe(false);
    expect(ok('doing', 'done')).toBe(false);
    expect(ok('done', 'doing')).toBe(false);
    expect(ok('review', 'done', reviewer)).toBe(true);
    expect(ok('done', 'doing', reviewer)).toBe(true);
  });

  it('lets only the reviewer send a submitted task back, and only with a note', () => {
    expect(ok('review', 'doing')).toBe(false);
    expect(ok('review', 'doing', reviewer)).toBe(false);
    expect(ok('review', 'doing', reviewer, '   ')).toBe(false);
    expect(ok('review', 'doing', reviewer, 'Thiếu số liệu tháng 9')).toBe(true);
    expect(ok('review', 'todo', both, 'Làm lại')).toBe(true);
  });

  it('refuses anyone not on the task, and a move to the same column', () => {
    for (const [f, t] of [['todo', 'doing'], ['doing', 'review'], ['review', 'done']] as const) {
      expect(ok(f, t, stranger)).toBe(false);
    }
    expect(taskMoveProblem('doing', 'doing', both)).toBe('Việc đã ở cột này.');
  });
});

describe('moveEvent: which moves notify someone', () => {
  it('names submissions, approvals and returns, and nothing else', () => {
    expect(moveEvent('doing', 'review')).toBe('submitted');
    expect(moveEvent('review', 'done')).toBe('approved');
    expect(moveEvent('review', 'doing')).toBe('returned');
    expect(moveEvent('todo', 'doing')).toBeNull();
    expect(moveEvent('done', 'doing')).toBe('reopened');
    expect(moveEvent('doing', 'todo')).toBeNull();
  });
});

describe('sanitizeTask', () => {
  const base = { title: ' Báo cáo quý ', description: '', assigneeIds: ['3', '3', '5'], dueDate: '2026-10-05', priority: 'high', links: [] };

  it('trims, de-duplicates assignees and keeps a valid task', () => {
    expect(sanitizeTask(base)).toEqual({
      title: 'Báo cáo quý', description: '', assigneeIds: ['3', '5'], dueDate: '2026-10-05', dueTime: null, priority: 'high', links: [],
    });
  });

  it('defaults priority and treats an empty due date as none', () => {
    const t = sanitizeTask({ ...base, priority: undefined, dueDate: '' });
    expect(t.priority).toBe('normal');
    expect(t.dueDate).toBeNull();
  });

  it('refuses a missing title, bad ids, bad dates and bad priorities; nobody assigned yet is allowed (Plan DE A)', () => {
    expect(() => sanitizeTask({ ...base, title: '  ' })).toThrow('tiêu đề');
    expect(sanitizeTask({ ...base, assigneeIds: [] }).assigneeIds).toEqual([]);
    expect(() => sanitizeTask({ ...base, assigneeIds: ['1 OR 1=1'] })).toThrow('không hợp lệ');
    expect(() => sanitizeTask({ ...base, dueDate: '2026-02-31' })).toThrow('Hạn chót');
    expect(() => sanitizeTask({ ...base, priority: 'urgent' })).toThrow('ưu tiên');
    expect(() => sanitizeTask({ ...base, title: 'x'.repeat(121) })).toThrow('120');
    const many = Array.from({ length: ASSIGNEES_MAX + 1 }, (_, i) => String(i + 1));
    expect(() => sanitizeTask({ ...base, assigneeIds: many })).toThrow(String(ASSIGNEES_MAX));
  });

  it('accepts https links only, at most ten', () => {
    const sheet = { url: 'https://docs.google.com/spreadsheets/d/abc/edit', title: 'Số liệu' };
    expect(sanitizeTask({ ...base, links: [sheet] }).links).toEqual([sheet]);
    for (const url of ['http://example.com', 'javascript:alert(1)', 'data:text/html,x', 'ftp://x', 'docs.google.com/x', '']) {
      expect(() => sanitizeTask({ ...base, links: [{ url, title: '' }] }), url).toThrow('https://');
    }
    const eleven = Array.from({ length: LINKS_MAX + 1 }, () => sheet);
    expect(() => sanitizeTask({ ...base, links: eleven })).toThrow(String(LINKS_MAX));
  });
});

describe('taskLinkKind', () => {
  it('recognises Google files from the address alone', () => {
    expect(taskLinkKind('https://docs.google.com/spreadsheets/d/1/edit')).toBe('sheet');
    expect(taskLinkKind('https://docs.google.com/document/d/1/edit')).toBe('doc');
    expect(taskLinkKind('https://docs.google.com/presentation/d/1/edit')).toBe('slides');
    expect(taskLinkKind('https://docs.google.com/forms/d/e/1/viewform')).toBe('form');
    expect(taskLinkKind('https://forms.gle/abc')).toBe('form');
    expect(taskLinkKind('https://drive.google.com/drive/folders/1')).toBe('drive');
  });

  it('falls back to a plain link, including look-alike hosts', () => {
    expect(taskLinkKind('https://docs.google.com.evil.io/spreadsheets/1')).toBe('link');
    expect(taskLinkKind('https://github.com/x')).toBe('link');
    expect(taskLinkKind('not a url')).toBe('link');
  });
});

describe('comments and moves', () => {
  it('refuses empty and over-long comments', () => {
    expect(sanitizeComment('  Xong phần 1 ')).toBe('Xong phần 1');
    expect(() => sanitizeComment('   ')).toThrow('trống');
    expect(() => sanitizeComment('x'.repeat(2001))).toThrow('2000');
  });

  it('accepts only known columns', () => {
    expect(sanitizeMove({ from: 'doing', to: 'review' })).toEqual({ from: 'doing', to: 'review', note: '' });
    expect(() => sanitizeMove({ from: 'doing', to: 'archived' })).toThrow('Trạng thái');
  });
});

describe('editSummary', () => {
  const before: TaskInput = { title: 'A', description: '', assigneeIds: ['1', '2'], dueDate: null, priority: 'normal', links: [] };
  const names = new Map([['1', 'An'], ['2', 'Bình'], ['3', 'Cường']]);

  it('says nothing when nothing changed', () => {
    expect(editSummary(before, { ...before }, names)).toBe('');
  });

  it('counts only details as changed fields, not who is assigned', () => {
    expect(changedFields(before, { ...before, assigneeIds: ['3'] })).toEqual([]);
    expect(changedFields(before, { ...before, priority: 'high', links: [{ url: 'https://a.io', title: '' }] })).toEqual(['ưu tiên', 'link']);
  });

  it('lists changed fields and who was added or removed', () => {
    const after = { ...before, title: 'B', dueDate: '2026-10-01', assigneeIds: ['2', '3'] };
    expect(editSummary(before, after, names)).toBe('Sửa tiêu đề, hạn chót. Giao thêm: Cường. Bỏ giao: An');
  });
});

describe('dates', () => {
  it('checks real calendar dates', () => {
    expect(isCalendarDate('2026-02-28')).toBe(true);
    expect(isCalendarDate('2026-02-29')).toBe(false);
    expect(isCalendarDate('2026-9-1')).toBe(false);
  });

  it('computes tomorrow in Vietnam time, not UTC', () => {
    // 23:30 UTC on 30/09 is already 06:30 on 01/10 in Vietnam.
    const now = Date.parse('2026-09-30T23:30:00Z');
    expect(vnDate(now)).toBe('2026-10-01');
    expect(vnDate(now, 1)).toBe('2026-10-02');
  });
});

describe('taskAccess: what a project role allows (Plan M)', () => {
  it('lets anyone outside the project only read', () => {
    expect(taskAccess(null, false, false)).toEqual({ isAssignee: false, isReviewer: false, canComment: false });
    // Even if they were once assigned: outside the project, they only read.
    expect(taskAccess(null, false, true).isAssignee).toBe(false);
  });

  it('lets a member comment and work on what they are assigned, but not review', () => {
    expect(taskAccess('member', false, true)).toEqual({ isAssignee: true, isReviewer: false, canComment: true });
    expect(taskAccess('member', false, false).isAssignee).toBe(false);
  });

  it('makes managers and tasks.manage holders reviewers', () => {
    expect(taskAccess('manager', false, false)).toEqual({ isAssignee: false, isReviewer: true, canComment: true });
    expect(taskAccess(null, true, false)).toEqual({ isAssignee: false, isReviewer: true, canComment: true });
  });

  it('lets only managers and tasks.manage holders manage a project', () => {
    expect(canManageProject('manager', false)).toBe(true);
    expect(canManageProject(null, true)).toBe(true);
    expect(canManageProject('member', false)).toBe(false);
    expect(canManageProject(null, false)).toBe(false);
  });

  it('lets nobody change anything in an archived project, managers included', () => {
    for (const [role, all] of [['manager', false], ['member', false], [null, true]] as const) {
      expect(taskAccess(role, all, true, true)).toEqual({ isAssignee: false, isReviewer: false, canComment: false });
    }
  });

  it('combines with the move rule: a reader cannot move anything', () => {
    const reader = taskAccess(null, false, false);
    expect(taskMoveProblem('todo', 'doing', reader)).not.toBeNull();
  });
});

describe('who adds, edits and deletes tasks (Plan AS, option A)', () => {
  const member = taskAccess('member', false, false);
  const manager = taskAccess('manager', false, false);
  const outsider = taskAccess(null, false, false);
  const archived = taskAccess('manager', true, false, true);

  it('lets anyone in the project add tasks, and tasks.manage holders; nobody in an archived project', () => {
    expect(canCreateTask('member', false)).toBe(true);
    expect(canCreateTask('manager', false)).toBe(true);
    expect(canCreateTask(null, true)).toBe(true);
    expect(canCreateTask(null, false)).toBe(false);
    expect(canCreateTask('manager', true, true)).toBe(false);
  });

  it('lets a member edit their own task until it is submitted, never someone else\'s', () => {
    expect(canEditTask(member, true, 'todo')).toBe(true);
    expect(canEditTask(member, true, 'doing')).toBe(true);
    expect(canEditTask(member, true, 'review')).toBe(false);
    expect(canEditTask(member, true, 'done')).toBe(false);
    expect(canEditTask(member, false, 'todo')).toBe(false);
  });

  it('lets reviewers edit every task in every column', () => {
    for (const s of ['todo', 'doing', 'review', 'done'] as const) {
      expect(canEditTask(manager, false, s)).toBe(true);
      expect(canEditTask(taskAccess(null, true, false), false, s)).toBe(true);
    }
  });

  it('gives nothing to a creator who has left the project, or in an archived project', () => {
    expect(canEditTask(outsider, true, 'todo')).toBe(false);
    expect(canEditTask(archived, true, 'todo')).toBe(false);
  });
});

describe('sanitizeProject', () => {
  const base = { name: '  Truyền   thông HBAAC ', description: ' Poster, video ', members: [{ memberId: '3', role: 'manager' }, { memberId: '4', role: 'member' }] };

  it('trims, collapses spaces and keeps members with their roles', () => {
    expect(sanitizeProject(base)).toEqual({
      name: 'Truyền thông HBAAC',
      description: 'Poster, video',
      kind: 'event',
      startsOn: null,
      endsOn: null,
      members: [{ memberId: '3', role: 'manager' }, { memberId: '4', role: 'member' }],
      teamId: null,
      partnerTeamIds: [],
    });
  });

  it('keeps one entry per member, the last role winning', () => {
    const p = sanitizeProject({ ...base, members: [...base.members, { memberId: '4', role: 'manager' }] });
    expect(p.members).toEqual([{ memberId: '3', role: 'manager' }, { memberId: '4', role: 'manager' }]);
  });

  it('refuses no name, no manager, bad roles and bad ids', () => {
    expect(() => sanitizeProject({ ...base, name: ' ' })).toThrow('tên');
    expect(() => sanitizeProject({ ...base, members: [{ memberId: '4', role: 'member' }] })).toThrow('người quản lý');
    expect(() => sanitizeProject({ ...base, members: [{ memberId: '4', role: 'owner' }] })).toThrow('không hợp lệ');
    expect(() => sanitizeProject({ ...base, members: [{ memberId: '4; DROP', role: 'manager' }] })).toThrow('không hợp lệ');
    expect(() => sanitizeProject({ ...base, name: 'x'.repeat(81) })).toThrow('80');
  });

  it('keeps an event\'s dates, in order, and drops dates from a team project', () => {
    expect(sanitizeProject({ ...base, kind: 'event', startsOn: '2026-10-01', endsOn: '2026-11-30' })).toMatchObject({
      kind: 'event', startsOn: '2026-10-01', endsOn: '2026-11-30',
    });
    expect(sanitizeProject({ ...base, kind: 'event', endsOn: '2026-11-30' })).toMatchObject({ startsOn: null, endsOn: '2026-11-30' });
    expect(sanitizeProject({ ...base, kind: 'team', startsOn: '2026-10-01', endsOn: '2026-11-30' })).toMatchObject({
      kind: 'team', startsOn: null, endsOn: null,
    });
  });

  it('refuses an unknown kind, an impossible date and an end before the start', () => {
    expect(() => sanitizeProject({ ...base, kind: 'club' })).toThrow('Loại dự án');
    expect(() => sanitizeProject({ ...base, kind: 'event', startsOn: '2026-02-31' })).toThrow('bắt đầu');
    expect(() => sanitizeProject({ ...base, kind: 'event', startsOn: '2026-11-30', endsOn: '2026-10-01' })).toThrow('sau ngày bắt đầu');
  });
});

describe("D1's 100-parameter limit (01/10/2026)", () => {
  // A project holds up to 200 people; one placeholder each failed past 99 with
  // "too many SQL variables". Only a task's assignees (30 at most) may still
  // take one placeholder each; member lists go as one JSON parameter. A project's partner Ban are 10 at most
  // (PARTNER_TEAMS_MAX, Plan U).
  const src = readFileSync(new URL('../src/db/tasks.ts', import.meta.url), 'utf8');

  it('binds project member lists as one parameter', () => {
    const perPerson = src.split('\n').filter((l) => l.includes("map(() => '?')") || l.includes('map(() => `('));
    expect(perPerson.length).toBeGreaterThan(0);
    for (const line of perPerson) expect(line).toMatch(/task_assignees|releaseMember|const list|MEMBERS_PER_INSERT|chunk|project_partner_teams/);
  });

  it('keeps a task under the limit with every assignee', () => {
    // updateTaskRow binds the task id and each assignee twice at most.
    expect(ASSIGNEES_MAX * 2 + 1).toBeLessThan(100);
    expect(PROJECT_MEMBERS_MAX).toBeGreaterThan(99);
  });
});

describe('claimProblem (Plan DE A)', () => {
  const t = { inProject: true, assignees: 0, status: 'todo' as const, archived: false };
  it('lets someone in the project take a task nobody has, to do or being done', () => {
    expect(claimProblem(t)).toBeNull();
    expect(claimProblem({ ...t, status: 'doing' })).toBeNull();
  });
  it('refuses someone outside the project, a task someone has, one submitted or done, an archived project', () => {
    expect(claimProblem({ ...t, inProject: false })).toMatch('trong dự án');
    expect(claimProblem({ ...t, assignees: 1 })).toMatch('đã có người');
    expect(claimProblem({ ...t, status: 'review' })).toMatch('đã nộp');
    expect(claimProblem({ ...t, status: 'done' })).toMatch('đã nộp');
    expect(claimProblem({ ...t, archived: true })).toMatch('lưu trữ');
  });
});

describe('commentChangeProblem (Plan DE B)', () => {
  const sent = '2026-11-29T10:00:00+07:00';
  const at = Date.parse(sent);
  const mine = { kind: 'comment' as const, mine: true, at: sent };
  it('lets the writer edit within five minutes, to the second, and delete at any time', () => {
    expect(commentChangeProblem('edit', mine, false, at + 60_000)).toBeNull();
    expect(commentChangeProblem('edit', mine, false, at + 5 * 60_000)).toBeNull();
    expect(commentChangeProblem('edit', mine, false, at + 5 * 60_000 + 1)).toMatch('5 phút');
    expect(commentChangeProblem('delete', mine, false, at + 30 * 86_400_000)).toBeNull();
  });
  it('refuses someone else, a line of history, a missing line and an archived project', () => {
    expect(commentChangeProblem('edit', { ...mine, mine: false }, false, at)).toMatch('người viết');
    expect(commentChangeProblem('delete', { ...mine, mine: false }, false, at)).toMatch('người viết');
    expect(commentChangeProblem('delete', { ...mine, kind: 'status' }, false, at)).toMatch('Không tìm thấy');
    expect(commentChangeProblem('edit', null, false, at)).toMatch('Không tìm thấy');
    expect(commentChangeProblem('delete', mine, true, at)).toMatch('lưu trữ');
  });
});
