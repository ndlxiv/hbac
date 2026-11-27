import { describe, expect, it } from 'vitest';
import { modalClass } from './Modal';

describe('modalClass', () => {
  it('keeps the old look and a caller width without a size', () => {
    expect(modalClass(undefined, undefined)).toContain('max-w-md');
    expect(modalClass(undefined, 'max-w-lg')).toContain('max-w-lg');
    expect(modalClass(undefined, 'max-w-lg')).not.toContain('max-w-md');
  });
  it('form and work fill a phone and keep a dark variant', () => {
    for (const size of ['form', 'work'] as const) {
      const c = modalClass(size, undefined);
      expect(c).toContain('h-app');
      expect(c).toContain('rounded-none');
      expect(c).toContain('open:flex');
      expect(c).toContain('dark:bg-navy-800');
    }
  });
  it('work has a fixed height from lg, form does not', () => {
    expect(modalClass('work', undefined)).toMatch(/lg:h-\[/);
    expect(modalClass('form', undefined)).not.toMatch(/lg:h-\[/);
    expect(modalClass('form', undefined)).toContain('40rem');
    expect(modalClass('work', undefined)).toContain('80rem');
  });
});
