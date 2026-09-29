import { describe, expect, it } from 'vitest';
import { MAX_ZOOM, clampOffset, cropRect, initial, zoomTo } from './avatar';

const landscape = { width: 400, height: 200 };
const VIEW = 200;

describe('initial', () => {
  it('is the first letter of the given name', () => {
    expect(initial('Lê Minh Cường')).toBe('C');
    expect(initial('an')).toBe('A');
    expect(initial('  ')).toBe('?');
  });
});

describe('cropRect', () => {
  it('at zoom 1, centred, takes the middle square of the short side', () => {
    expect(cropRect(landscape, VIEW, 1, { x: 0, y: 0 })).toEqual({ sx: 100, sy: 0, size: 200 });
  });

  it('dragging right shows more of the left of the picture', () => {
    expect(cropRect(landscape, VIEW, 1, { x: 100, y: 0 })).toEqual({ sx: 0, sy: 0, size: 200 });
    expect(cropRect(landscape, VIEW, 1, { x: -100, y: 0 })).toEqual({ sx: 200, sy: 0, size: 200 });
  });

  it('zooming in takes a smaller square around the same centre', () => {
    expect(cropRect(landscape, VIEW, 2, { x: 0, y: 0 })).toEqual({ sx: 150, sy: 50, size: 100 });
  });

  it('never leaves the picture, whatever the drag', () => {
    const r = cropRect(landscape, VIEW, 1, { x: 9999, y: -9999 });
    expect(r.sx).toBe(0);
    expect(r.sy).toBe(0);
    const far = cropRect(landscape, VIEW, 3, { x: -9999, y: 9999 });
    expect(far.sx + far.size).toBeCloseTo(400);
    expect(far.sy).toBeCloseTo(0);
  });
});

describe('clampOffset', () => {
  it('keeps the picture covering the viewport', () => {
    expect(clampOffset(landscape, VIEW, 1, { x: 500, y: 50 })).toEqual({ x: 100, y: 0 });
  });
});

describe('zoomTo', () => {
  it('keeps the centred point centred and stays within the limits', () => {
    const z = zoomTo(landscape, VIEW, 1, 2, { x: 40, y: 0 });
    expect(z).toEqual({ zoom: 2, offset: { x: 80, y: 0 } });
    expect(zoomTo(landscape, VIEW, 1, 99, { x: 0, y: 0 }).zoom).toBe(MAX_ZOOM);
    expect(zoomTo(landscape, VIEW, 2, 0.1, { x: 80, y: 0 })).toEqual({ zoom: 1, offset: { x: 40, y: 0 } });
  });
});
