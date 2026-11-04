import { describe, expect, it } from 'vitest';

// A phone's filters are one button and a chip saying what is on (Plan BY); the row of pills is for those with room.
const sources = import.meta.glob(
  ['../../pages/bills/BillsPage.tsx', '../../pages/posts/PostsAdmin.tsx', '../../pages/mail/MailPage.tsx', '../../pages/approvals/Approvals.tsx', '../../pages/docs/DocsPage.tsx'],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

describe('filters on a phone', () => {
  it('finds all five lists', () => {
    expect(Object.keys(sources)).toHaveLength(5);
  });

  it.each(Object.entries(sources))('%s offers the button, the chip, and pills only from sm', (_file, source) => {
    expect(source).toContain('<FilterButton');
    expect(source).toContain('<AppliedFilter');
    expect(source).toContain('<FilterPills className="hidden sm:flex"');
    expect(source.match(/<FilterPills(?! className="hidden sm:flex")/g)).toBeNull();
  });
});
