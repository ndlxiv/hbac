import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// Words the club retired (docs/wording.md, Plan BS, 27/10/2026): "nợ" is "cần thanh toán" or
// "chưa thanh toán", and a bill is a "khoản" (the create button is "Thu/Chi"). Every string,
// template part and JSX text of the app is read; comments may keep the old words.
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

// A word on its own that a reader sees; "bill" inside an identifier, address or test id is code.
const RETIRED = /(?<![A-Za-z_\-/.:?=])(?:nợ|Nợ|[Bb]ill)(?![A-Za-z_\-=]|\.[A-Za-z])/;
const CODE = /^['"`]bill['"`]$|bill=|FROM bills|SELECT |INSERT INTO|UPDATE |DELETE FROM/;

function offenders(file: string, src: string): string[] {
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: string[] = [];
  const visit = (node: ts.Node) => {
    if (TEXT.has(node.kind)) {
      const text = node.getText(sf);
      if (RETIRED.test(text) && !CODE.test(text)) out.push(`frontend/src/${file.slice(2)}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

describe('retired words', () => {
  it('finds neither "nợ" nor "bill" in what people read', () => {
    const found = Object.entries(sources).flatMap(([file, src]) => offenders(file, src));
    expect(found, `Write "cần thanh toán", "chưa thanh toán" or "khoản" (docs/wording.md) in:\n${found.join('\n')}`).toEqual([]);
  });

  it('would catch one in a string, but not in a comment or an address', () => {
    const sample = "// nợ\nconst a = 'Còn nợ';\nconst b = 'Duyệt bill';\nconst c = '/portal?bill=1';\nconst d = 'bill-draft';\n";
    expect(offenders('./sample.ts', sample)).toEqual(['frontend/src/sample.ts:2', 'frontend/src/sample.ts:3']);
  });
});

// Plan BE (decided 27/10/2026): "việc" not "task", "điểm danh" not "check-in", "liên kết" not "link", "quản trị viên"
// not "admin", in what a person reads in Vietnamese; money is formatMoney's "100.000 đ"; a number is never written
// with the browser's own locale.
const VI = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđĐ]/i;
const BE_RETIRED = /(?<![A-Za-z_\-/.:?=#])(?:[Tt]asks?|[Ll]inks?|admin)(?![A-Za-z_\-=(]|\.[A-Za-z])|[Cc]heck-in/;
const BE_CODE = /SELECT |INSERT INTO|UPDATE |FROM |data-testid/;

function beOffenders(file: string, src: string): string[] {
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: string[] = [];
  const visit = (node: ts.Node) => {
    if (TEXT.has(node.kind)) {
      const text = node.getText(sf);
      const read = VI.test(text) || node.kind === ts.SyntaxKind.JsxText;
      if (read && !BE_CODE.test(text) && (BE_RETIRED.test(text) || /(?<!\\u00a)\d\}?đ(?![a-zà-ỹ])/.test(text))) {
        out.push(`frontend/src/${file.slice(2)}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}: ${text.slice(0, 60)}`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

describe('the words of Plan BE', () => {
  it('says việc, điểm danh, liên kết, quản trị viên, and writes money with a space before đ', () => {
    const found = Object.entries(sources).filter(([f]) => !f.includes('mock-transport')).flatMap(([file, src]) => beOffenders(file, src));
    expect(found, `See docs/wording.md:\n${found.join('\n')}`).toEqual([]);
  });

  it('never formats a number with the browser\'s own locale', () => {
    const bare = Object.entries(sources).filter(([, src]) => /toLocaleString\(\)/.test(src)).map(([f]) => f);
    expect(bare).toEqual([]);
  });

  it('would catch them in Vietnamese, not in code', () => {
    const sample = "const a = 'Tạo task';\nconst b = 'Quét để check-in';\nconst c = '300.000đ';\nconst d = `${n}đ mỗi người`;\nconst e = 'task-board';\nconst f = { link: linkTo(1) };\n";
    expect(beOffenders('./sample.ts', sample).map((x) => x.split(':')[1])).toEqual(['1', '2', '3']);
  });
});
