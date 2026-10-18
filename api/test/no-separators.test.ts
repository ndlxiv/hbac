import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// The middle dot and the em dash never reach a reader (decided 18/10/2026): log lines on the
// Nhật ký screen, mail and page copy are built from these strings. Comments may keep them.
const ROOTS = ['api/src', 'shared/contract/src'];
const repo = fileURLToPath(new URL('../../', import.meta.url));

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
      out.push(`${file}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

const files = ROOTS.flatMap((root) =>
  (readdirSync(repo + root, { recursive: true }) as string[])
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.|\.d\.ts$/.test(f))
    .map((f) => `${root}/${f}`),
);

describe('no middle dot or em dash in what people read', () => {
  it('reads the source files', () => {
    expect(files.length).toBeGreaterThan(50);
  });

  it('finds none in any string or template in the API or the contract', () => {
    const found = files.flatMap((f) => offenders(f, readFileSync(repo + f, 'utf8')));
    expect(found, `Write a comma, a colon or parentheses instead in:\n${found.join('\n')}`).toEqual([]);
  });

  it('would catch one in a template part, but not in a comment', () => {
    const sample = '// a · b\nconst x = `#${1} · ${2}`;\nconst y = \'a — b\';\n';
    expect(offenders('sample.ts', sample)).toEqual(['sample.ts:2', 'sample.ts:3']);
  });
});
