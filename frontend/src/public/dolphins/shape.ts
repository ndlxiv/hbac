/**
 * The dolphin of the HBAC logo, taken from the vector original (assets/…logo new.ai,
 * the logo's dolphin shape alone), centred on its box. Its tail-to-nose line rises
 * 51.7° from the horizontal, so a swimmer turns it by DOLPHIN_TILT to face where
 * it goes.
 */
export const DOLPHIN_PATH =
  'M-103.1 -141.8C-102.6 -142.8 -94.4 -143.1 -93.1 -143.2C-90.3 -143.5 -87.5 -143.6 -84.7 -143.5C-80.9 -143.4 -76.8 -142.9 -73.4 -141C-68.4 -138.3 -67.2 -133.2 -68.7 -127.9C-73.1 -113.1 -89.1 -106.5 -99 -96C-104.8 -89.8 -110 -82.9 -114.6 -75.9C-128.3 -55.1 -129.6 -25.6 -127.4 -1.6C-126.6 7.7 -125.2 17.5 -122.1 26.5C-119 36 -113.3 43.6 -108.4 52.2C-104.3 59.5 -101.8 67.4 -100.1 75.6C-98 85.8 -96.9 96.6 -97.5 107L-72.4 161.8L-65.3 121.9C-69.3 112.2 -66.6 108.7 -61 108.5L-57.9 89.4C-66.3 93.5 -72.9 88.2 -72.9 88.2C-110 67.9 -76.9 11.8 -56.3 -8.6C-54.5 -10.4 -21.2 -40.6 -18.4 -36.9L-8.8 -1.2L22.7 -53.5C79.7 -79.7 99.6 -74.8 128.3 -91.9L108.5 -117.6C102.9 -127.7 94.5 -137.4 78.6 -144.1C62.5 -151 32.9 -153.8 13.2 -152.2C3.2 -151.4 -4.5 -150.6 -13.7 -154.7C-22.2 -158.5 -33.7 -160.7 -42.9 -161.4C-46.5 -161.6 -49.8 -161.8 -53 -161.8C-94.4 -161.8 -103.1 -141.8 -103.1 -141.8';

/** Tail to nose, in the path's units. */
export const DOLPHIN_LENGTH = 323.6;

/** Turns the drawing so its tail-to-nose line points along +x. */
export const DOLPHIN_TILT = (51.7 * Math.PI) / 180;
