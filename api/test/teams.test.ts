import { readFileSync } from 'node:fs';
import { docAccess, taskAccess } from '@hbac/contract';
import { describe, expect, it } from 'vitest';

const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');

/**
 * Plan AL (decided 30/09/2026): roles alone carry permissions; a Ban (team)
 * only groups members. These hold the line in the code that decides access.
 */
describe('a Ban grants nothing', () => {
  it('never reaches the files that decide who may do what', () => {
    for (const f of ['../src/domain/rbac.ts', '../src/domain/roles.ts', '../src/db/roles.ts', '../src/domain/auth.ts', '../src/index.ts']) {
      expect(src(f), f).not.toMatch(/team_members|teamId|team_id|\bteams\b/);
    }
  });

  it('is not an input of the shared access rules', () => {
    for (const fn of [docAccess, taskAccess]) expect(fn.toString()).not.toMatch(/team/i);
  });
});
