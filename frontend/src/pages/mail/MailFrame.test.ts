import { describe, expect, it } from 'vitest';
import { DESKTOP_WIDTH, PHONE_WIDTH, fitScale, mailDocument } from './MailFrame';

// Plan CG 6: a mail is previewed at a computer's reading width and a phone's, shrunk to the column, never enlarged.
describe('the mail frame', () => {
  it('draws at 1024 px for a computer and 390 px for a phone', () => {
    expect([DESKTOP_WIDTH, PHONE_WIDTH]).toEqual([1024, 390]);
  });

  it('shrinks to the room it has and never grows past its own size', () => {
    expect(fitScale(512, 1024)).toBe(0.5);
    expect(fitScale(1400, 1024)).toBe(1);
    expect(fitScale(0, 1024)).toBe(1);
  });

  it('wraps a bare body as a document, and leaves a whole one as it is', () => {
    expect(mailDocument('<p>Chào</p>')).toMatch(/^<!doctype html><meta charset="utf-8">.*<body[^>]*><p>Chào<\/p><\/body>$/);
    const whole = '<!doctype html><html><body>x</body></html>';
    expect(mailDocument(whole)).toBe(whole);
  });
});
