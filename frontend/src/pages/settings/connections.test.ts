import { describe, expect, it } from 'vitest';
import { channelState, CONNECTIONS, connectionOf, emailState, googleState } from './connections';

const ch = (over: Partial<{ enabled: boolean; disabledReason: string | null; lastError: string | null }> = {}) => ({ enabled: true, disabledReason: null, lastError: null, ...over });

describe('the cards of Kết nối', () => {
  it('has six cards with unique ids, a label and a line, and the four channels name their provider', () => {
    expect(CONNECTIONS.map((c) => c.id)).toEqual(['email', 'google', 'ntfy', 'discord', 'telegram', 'webhook']);
    expect(CONNECTIONS.every((c) => c.label && c.about)).toBe(true);
    expect(CONNECTIONS.filter((c) => c.provider).map((c) => c.provider)).toEqual(['ntfy', 'discord', 'telegram', 'generic']);
  });

  it('opens a card by the id in the address, anything else is the grid', () => {
    expect(connectionOf('discord')?.provider).toBe('discord');
    expect(connectionOf('webhook')?.provider).toBe('generic');
    expect(connectionOf('nonsense')).toBeNull();
    expect(connectionOf(null)).toBeNull();
  });

  it('says Email from the sending accounts', () => {
    expect(emailState(undefined).tone).toBe('wait');
    expect(emailState([{ configured: false }])).toMatchObject({ text: 'Chưa kết nối', action: 'Kết nối' });
    expect(emailState([{ configured: true, enabled: true }, { configured: false }])).toMatchObject({ tone: 'ok', text: 'Đã kết nối', action: 'Cấu hình' });
    expect(emailState([{ configured: true, enabled: false }])).toMatchObject({ tone: 'warn', text: 'Đang tắt' });
  });

  it('says Google from its status', () => {
    expect(googleState(undefined).tone).toBe('wait');
    expect(googleState('none')).toMatchObject({ text: 'Chưa kết nối', action: 'Kết nối' });
    expect(googleState('database')).toMatchObject({ text: 'Đã kết nối', action: 'Cấu hình' });
  });

  it('says a channel card from its provider’s channels: none, a count, a problem', () => {
    expect(channelState(undefined).tone).toBe('wait');
    expect(channelState([])).toMatchObject({ text: 'Chưa kết nối', action: 'Kết nối' });
    expect(channelState([ch(), ch()])).toMatchObject({ tone: 'ok', text: '2 kênh', action: 'Cấu hình' });
    expect(channelState([ch({ enabled: false })])).toMatchObject({ tone: 'warn', text: '1 kênh, đang tắt' });
    expect(channelState([ch(), ch({ lastError: 'HTTP 500' })])).toMatchObject({ tone: 'error', text: 'Có lỗi' });
    expect(channelState([ch({ enabled: false, disabledReason: '5 lần lỗi liên tiếp' })])).toMatchObject({ tone: 'error', text: 'Có lỗi' });
  });
});
