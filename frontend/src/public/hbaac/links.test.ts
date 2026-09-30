import { describe, expect, it } from 'vitest';
import { messengerLink } from './links';

describe('messengerLink', () => {
  it('opens a chat with the page named in the Fanpage link', () => {
    expect(messengerLink('https://www.facebook.com/hbac.bkhn')).toBe('https://m.me/hbac.bkhn');
    expect(messengerLink('https://facebook.com/hbac.bkhn/')).toBe('https://m.me/hbac.bkhn');
    expect(messengerLink('https://m.facebook.com/hbac.bkhn?ref=xyz')).toBe('https://m.me/hbac.bkhn');
    expect(messengerLink('https://fb.com/hbac.bkhn')).toBe('https://m.me/hbac.bkhn');
  });

  it('reads a page known only by its number', () => {
    expect(messengerLink('https://www.facebook.com/profile.php?id=101952968913627')).toBe('https://m.me/101952968913627');
    expect(messengerLink('https://www.facebook.com/people/HBAC/101952968913627/')).toBe('https://m.me/101952968913627');
    expect(messengerLink('https://www.facebook.com/pages/HBAC/101952968913627')).toBe('https://m.me/101952968913627');
  });

  it('keeps a link Messenger already understands', () => {
    expect(messengerLink('https://m.me/hbac.bkhn')).toBe('https://m.me/hbac.bkhn');
    expect(messengerLink('https://www.messenger.com/t/hbac.bkhn')).toBe('https://www.messenger.com/t/hbac.bkhn');
  });

  it('gives nothing when no page is named, so the Fanpage itself is used', () => {
    expect(messengerLink('')).toBeNull();
    expect(messengerLink('https://www.facebook.com/')).toBeNull();
    expect(messengerLink('https://www.facebook.com/groups/123')).toBeNull();
    expect(messengerLink('https://www.facebook.com/events/456')).toBeNull();
    expect(messengerLink('https://www.facebook.com/profile.php')).toBeNull();
    expect(messengerLink('https://example.com/hbac')).toBeNull();
    expect(messengerLink('http://www.facebook.com/hbac.bkhn')).toBeNull();
  });
});
