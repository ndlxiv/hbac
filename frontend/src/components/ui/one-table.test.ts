import { describe, expect, it } from 'vitest';

// Every list of rows with columns is DataTable (Plan CY 3, 29/11/2026, after eoffice's AppTable), held by reading the
// source: a hand-written `<table>` brings back its own sticky head, sort, states and phone layout.
const sources = import.meta.glob(['../../**/*.tsx', '!../../**/*.test.tsx'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const files = Object.entries(sources).map(([k, v]) => [new URL(k, 'file:///src/components/ui/').pathname.slice('/src/'.length), v] as const);

// Tables that are content, not lists: a chart's figures, and Markdown written in an article or a document.
const CONTENT = ['components/ui/DataTable.tsx', 'components/charts/ChartCard.tsx', 'public/components/ArticleView.tsx', 'pages/docs/DocMarkdown.tsx'];

describe('one table', () => {
  it('finds the sources', () => {
    expect(files.length).toBeGreaterThan(100);
  });

  it('no list writes its own <table>', () => {
    const own = files.filter(([f, s]) => /<table\b/.test(s) && !CONTENT.includes(f)).map(([f]) => f);
    expect(own).toEqual([]);
  });

  it('the screens moved to it use it', () => {
    const using = files.filter(([, s]) => s.includes('<DataTable')).map(([f]) => f).sort();
    for (const f of [
      'pages/settings/MembersPanel.tsx',
      'pages/settings/BanksPanel.tsx',
      'pages/logs/Logs.tsx',
      'pages/members/ClubActivity.tsx',
      'pages/dashboard/DebtReportModal.tsx',
      'pages/bills/MyPayments.tsx',
      'pages/settings/ImportMembersDialog.tsx',
      'pages/tasks/TasksPage.tsx',
    ]) expect(using).toContain(f);
  });
});
