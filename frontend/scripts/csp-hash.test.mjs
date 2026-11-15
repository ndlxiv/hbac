import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { PLACEHOLDER, pinInlineScripts } from './csp-hash.mjs';

const page = (eol) => [`<meta content="script-src 'self' ${PLACEHOLDER}">`, '<script>', 'var a = 1;', '</script>', '<script src="/x.js"></script>'].join(eol);
const sha = (s) => `'sha256-${createHash('sha256').update(s, 'utf8').digest('base64')}'`;

describe('pinning the inline scripts in the CSP', () => {
  it('hashes what a browser hashes: LF, even from a CRLF checkout', () => {
    const fromLf = pinInlineScripts(page('\n'));
    const fromCrlf = pinInlineScripts(page('\r\n'));
    expect(fromCrlf.hashes).toBe(sha('\nvar a = 1;\n'));
    expect(fromCrlf.hashes).toBe(fromLf.hashes);
    expect(fromCrlf.html).toBe(fromLf.html);
    expect(fromCrlf.html).not.toContain('\r');
  });

  it('counts only inline scripts', () => {
    expect(pinInlineScripts(page('\n')).count).toBe(1);
  });

  it('refuses a page with no placeholder or no inline script, rather than shipping a CSP that protects nothing', () => {
    expect(pinInlineScripts('<script>1</script>').error).toMatch(/placeholder/);
    expect(pinInlineScripts(`<meta content="${PLACEHOLDER}"><script src="/x.js"></script>`).error).toMatch(/no inline/);
  });
});
