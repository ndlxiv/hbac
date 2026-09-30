/**
 * Actions whose arguments carry files (Plan AM): the browser sends them as
 * multipart/form-data, a part "json" with the arguments, where each file stands
 * as { "$blob": n }, and the files as parts "blob0", "blob1"… Put back here as
 * Uint8Array, so a handler sees the same arguments either way and decodeUpload
 * takes the bytes without any base64.
 */

/** Files in one request, all together: well above any upload the actions take (5 × 5 MB receipts). */
const MAX_TOTAL = 30 * 1024 * 1024;

export async function multipartBody(request: Request): Promise<Record<string, unknown>> {
  const form = await request.formData();
  const json = form.get('json');
  if (typeof json !== 'string') return {};
  let total = 0;
  const files = new Map<number, Uint8Array>();
  for (const [name, value] of form.entries() as Iterable<[string, unknown]>) {
    const m = /^blob(\d{1,3})$/.exec(name);
    if (!m || typeof value === 'string' || !value) continue;
    const file = value as Blob;
    total += file.size;
    if (total > MAX_TOTAL) throw new Error('UPLOAD_TOO_LARGE');
    files.set(Number(m[1]), new Uint8Array(await file.arrayBuffer()));
  }
  return restoreBlobs(JSON.parse(json), files) as Record<string, unknown>;
}

/** Replaces every { $blob: n } with file n (anything else untouched). Pure. */
export function restoreBlobs(value: unknown, files: Map<number, Uint8Array>): unknown {
  if (Array.isArray(value)) return value.map((v) => restoreBlobs(v, files));
  if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>;
    const keys = Object.keys(o);
    if (keys.length === 1 && keys[0] === '$blob' && typeof o.$blob === 'number') return files.get(o.$blob) ?? null;
    return Object.fromEntries(keys.map((k) => [k, restoreBlobs(o[k], files)]));
  }
  return value;
}
