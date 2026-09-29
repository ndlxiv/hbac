/**
 * Member pictures (Plan AA): the initial shown when there is none, and the
 * crop the editor makes. The editor shows the picture in a square viewport it
 * always covers; the member zooms and drags, and what the viewport shows is
 * what is saved. Pure, so it is tested without a canvas.
 */

/** The letter shown in place of a picture: the first letter of the given name (the last word, in Vietnamese). */
export function initial(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  return (parts[parts.length - 1]?.[0] ?? '?').toUpperCase();
}

export interface Size {
  width: number;
  height: number;
}

export interface Offset {
  x: number;
  y: number;
}

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;

/** Pixels of the viewport per pixel of the picture: at zoom 1 its short side exactly fills the viewport. */
export function scaleFor(img: Size, view: number, zoom: number): number {
  return (view / Math.min(img.width, img.height)) * zoom;
}

/** Keeps the dragged picture covering the whole viewport, so the saved square never has an empty edge. */
export function clampOffset(img: Size, view: number, zoom: number, offset: Offset): Offset {
  const s = scaleFor(img, view, zoom);
  const maxX = Math.max(0, (img.width * s - view) / 2);
  const maxY = Math.max(0, (img.height * s - view) / 2);
  const clamp = (v: number, m: number) => Math.min(m, Math.max(-m, v)) || 0;
  return { x: clamp(offset.x, maxX), y: clamp(offset.y, maxY) };
}

/** The square of the source picture the viewport shows, in the picture's own pixels. */
export function cropRect(img: Size, view: number, zoom: number, offset: Offset): { sx: number; sy: number; size: number } {
  const s = scaleFor(img, view, zoom);
  const o = clampOffset(img, view, zoom, offset);
  const size = view / s;
  // The viewport's top-left corner, measured from the picture's top-left, back in picture pixels.
  const edge = (side: number, shift: number) => Math.max(0, Math.min(side - size, ((side * s) / 2 - view / 2 - shift) / s));
  return { sx: edge(img.width, o.x), sy: edge(img.height, o.y), size };
}

/** Zooming about the viewport's centre: the offset grows with the scale so the centred point stays put. */
export function zoomTo(img: Size, view: number, from: number, to: number, offset: Offset): { zoom: number; offset: Offset } {
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, to));
  const k = zoom / from;
  return { zoom, offset: clampOffset(img, view, zoom, { x: offset.x * k, y: offset.y * k }) };
}
