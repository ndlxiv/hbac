import { describe, expect, it, vi } from 'vitest';
import { optionalLoader } from './lazy-optional';

describe('optionalLoader', () => {
  it('loads the part when its file loads', async () => {
    const Part = () => null;
    expect((await optionalLoader(() => Promise.resolve({ default: Part }), 0)()).default).toBe(Part);
  });

  it('tries once more after a failure', async () => {
    const Part = () => null;
    const load = vi.fn().mockRejectedValueOnce(new Error('404')).mockResolvedValueOnce({ default: Part });
    expect((await optionalLoader(load, 0)()).default).toBe(Part);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('leaves the part out when it cannot load, instead of failing the page', async () => {
    const load = vi.fn().mockRejectedValue(new Error('404'));
    const Empty = (await optionalLoader(load, 0)()).default as () => unknown;
    expect(Empty()).toBeNull();
    expect(load).toHaveBeenCalledTimes(2);
  });
});
