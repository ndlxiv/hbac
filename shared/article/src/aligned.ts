import type { Align, ImageSize } from '@hbac/contract';

/** Literal classes (Tailwind only generates what it can read in the source: it reads this package too). */
export const ALIGN_CLASS: Record<Align, string> = {
  left: 'text-left',
  center: 'text-center [&_img]:mx-auto',
  right: 'text-right [&_img]:ml-auto',
  justify: 'text-justify',
};

export const SIZE_CLASS: Record<ImageSize, string> = {
  small: '[&_img]:w-1/2 sm:[&_img]:w-2/5',
  medium: '[&_img]:w-4/5 sm:[&_img]:w-3/5',
  full: '[&_img]:w-full',
};
