// utif ships no types; only what lib/image-decode.ts uses.
declare module 'utif' {
  interface Page {
    width: number;
    height: number;
  }
  const UTIF: {
    decode(buf: ArrayBuffer): Page[];
    decodeImage(buf: ArrayBuffer, page: Page): void;
    toRGBA8(page: Page): Uint8Array;
  };
  export default UTIF;
}
