/**
 * The shapes a preview is drawn in (Plan CT, 28/11/2026): a computer's screen at 16:9, a phone's at 9:16. What is
 * previewed is laid out at the device's real width, then the whole screen is shrunk to the room there is, never
 * enlarged. Pure, tested.
 */
export type Device = 'desktop' | 'phone';

/** An iPhone 14 to 16 in CSS pixels, 9:16. */
export const PHONE_SCREEN = { width: 390, height: 693 } as const;

/** The device's screen in CSS pixels: a phone's fixed, a computer's `desktopWidth` wide and 9/16 of it tall. */
export function deviceSize(device: Device, desktopWidth: number): { width: number; height: number } {
  return device === 'phone' ? { ...PHONE_SCREEN } : { width: desktopWidth, height: Math.round((desktopWidth * 9) / 16) };
}

/** How much a screen of `size` is shrunk to fit `room` (a height of Infinity leaves only the width to fit). */
export function fitDevice(room: { width: number; height: number }, size: { width: number; height: number }): number {
  if (!(room.width > 0) || !(size.width > 0) || !(size.height > 0)) return 1;
  const h = room.height > 0 ? room.height / size.height : Infinity;
  return Math.min(1, room.width / size.width, h);
}
