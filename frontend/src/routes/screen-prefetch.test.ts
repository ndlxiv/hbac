import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { qk } from '../services/keys';
import { screenPrefetch } from './screen-prefetch';

const qc = new QueryClient();
const who = (perms: string[], extra: Partial<{ isAlumni: boolean }> = {}) => ({ me: 'm1', isAlumni: false, ...extra, can: (p: string) => perms.includes(p) });
const keys = (path: string, search: string, perms: string[], extra = {}) => screenPrefetch(path, search, who(perms, extra), qc).map((j) => JSON.stringify(j.options.queryKey));

describe('screenPrefetch (Plan DL 4)', () => {
  it('asks for nothing on a screen it does not know', () => {
    expect(keys('/dashboard', '', [])).toEqual([]);
  });
  it('uses the keys the screens use', () => {
    expect(keys('/posts', '', ['posts.manage'])).toEqual([JSON.stringify(qk.allPosts), JSON.stringify(qk.tempGrants)]);
    expect(keys('/home', '', [])).toEqual([JSON.stringify(['me', 'home-projects'])]);
    expect(keys('/bills', '', [])).toEqual([JSON.stringify(qk.myCreatedBills), JSON.stringify(qk.myDebts)]);
    expect(keys('/tasks', '', [])).toEqual([JSON.stringify(qk.tasks)]);
    expect(keys('/notifications', '?filter=unread', [])).toEqual([JSON.stringify(qk.notificationFeed(true))]);
  });
  it('does not ask for what the member may not read', () => {
    expect(keys('/home', '', [], { isAlumni: true })).toEqual([]);
    expect(keys('/home', '?bill=3', [])).toEqual([]);
    expect(keys('/posts', '', [])).toEqual([JSON.stringify(qk.tempGrants)]);
    expect(keys('/tasks', '', [], { isAlumni: true })).toEqual([]);
    expect(keys('/mail', '', ['mail.draft'])).toEqual([JSON.stringify(qk.campaigns)]);
  });
  it('reads only the mail tab in view', () => {
    expect(keys('/mail', '', ['mail.campaigns'])).toEqual([JSON.stringify(qk.campaigns), JSON.stringify([...qk.campaigns, 'budget'])]);
    expect(keys('/mail', '?tab=forms', ['mail.campaigns'])).toEqual([]);
  });
  it('reads the finance section in view and prefetches old links at the new keys', () => {
    expect(keys('/approvals', '', [])).toEqual(keys('/bills', '?section=work', []));
    expect(keys('/bills', '?section=work', [])).toHaveLength(1);
    expect(keys('/approvals', '?tab=done&chip=approved', [])).toHaveLength(1);
    expect(keys('/approvals', '?tab=payments', [])).toEqual(keys('/bills', '?section=work', []));
    expect(keys('/bills', '?scope=club', ['bills.viewAll'])).toEqual([JSON.stringify(qk.clubBills)]);
  });
  it('leaves the other tabs of Thông báo alone', () => {
    expect(keys('/notifications', '?tab=sent', ['notifications.send'])).toEqual([]);
  });
});
