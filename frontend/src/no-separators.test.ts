import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// The middle dot and the em dash never reach a reader (decided 18/10/2026): every string,
// template part and JSX text in the app is checked. Comments may keep them.
const sources = import.meta.glob(['./**/*.{ts,tsx}', '!./**/*.test.*', '!./**/*.d.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const TEXT = new Set([
  ts.SyntaxKind.StringLiteral,
  ts.SyntaxKind.NoSubstitutionTemplateLiteral,
  ts.SyntaxKind.TemplateHead,
  ts.SyntaxKind.TemplateMiddle,
  ts.SyntaxKind.TemplateTail,
  ts.SyntaxKind.JsxText,
]);

function offenders(file: string, src: string): string[] {
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: string[] = [];
  const visit = (node: ts.Node) => {
    if (TEXT.has(node.kind) && /[·—]/.test(node.getText(sf))) {
      out.push(`frontend/src/${file.slice(2)}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

describe('no middle dot or em dash in what people read', () => {
  it('reads the source files', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(100);
  });

  it('finds none in any string, template or JSX text', () => {
    const found = Object.entries(sources).flatMap(([file, src]) => offenders(file, src));
    expect(found, `Write a comma, a colon or parentheses instead in:\n${found.join('\n')}`).toEqual([]);
  });

  it('would catch one in JSX text or a template, but not in a comment', () => {
    const sample = '// a · b\nconst x = `${1} · ${2}`;\nconst y = <p>a — b</p>;\n';
    expect(offenders('./sample.tsx', sample)).toEqual(['frontend/src/sample.tsx:2', 'frontend/src/sample.tsx:3']);
  });
});
