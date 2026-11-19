import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { formatMoney } from '@hbac/contract';

// Plan BE (decided 27/10/2026): mail, in-app notifications and the server's messages say "việc" not "task",
// "điểm danh" not "check-in", "liên kết" not "link", "quản trị viên" not "admin", and write money as formatMoney
// does. Read in every Vietnamese string of the server and the contract; comments and code keep their words.
const ROOTS = ['api/src', 'shared/contract/src'];
const repo = fileURLToPath(new URL('../../', import.meta.url));
const TEXT = new Set([
  ts.SyntaxKind.StringLiteral, ts.SyntaxKind.NoSubstitutionTemplateLiteral, ts.SyntaxKind.TemplateHead,
  ts.SyntaxKind.TemplateMiddle, ts.SyntaxKind.TemplateTail,
]);
const VI = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđĐ]/i;
const RETIRED = /(?<![A-Za-z_\-/.:?=#])(?:[Tt]asks?|[Ll]inks?|admin)(?![A-Za-z_\-=(]|\.[A-Za-z])|[Cc]heck-in/;
const CODE = /SELECT |INSERT INTO|UPDATE |FROM /;
// The public pages keep their own voice (the HBAAC prize copy), so site-content's defaults are left as written.
const SKIP = /site-content\.ts$/;

function files(dir: string): string[] {
  return readdirSync(repo + dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(`${dir}/${e.name}`) : /\.ts$/.test(e.name) && !/\.test\.|\.d\.ts$/.test(e.name) ? [`${dir}/${e.name}`] : [],
  );
}

function offenders(file: string, src: string): string[] {
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const out: string[] = [];
  const visit = (node: ts.Node) => {
    if (TEXT.has(node.kind)) {
      const text = node.getText(sf);
      if (VI.test(text) && !CODE.test(text) && (RETIRED.test(text) || /(?<!\\u00a)\d\}?đ(?![a-zà-ỹ])/.test(text))) {
        out.push(`${file}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}: ${text.slice(0, 60)}`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

describe('the words of Plan BE on the server', () => {
  it('says việc, điểm danh, liên kết, quản trị viên, and writes money with a space before đ', () => {
    const found = ROOTS.flatMap(files).filter((f) => !SKIP.test(f)).flatMap((f) => offenders(f, readFileSync(repo + f, 'utf8')));
    expect(found, `See docs/wording.md:\n${found.join('\n')}`).toEqual([]);
  });

  it('writes money as "100.000 đ", a space that never breaks', () => {
    expect(formatMoney(1250000)).toBe('1.250.000 đ');
    expect(formatMoney(0)).toBe('0 đ');
    expect(formatMoney(99.6)).toBe('100 đ');
  });
});
