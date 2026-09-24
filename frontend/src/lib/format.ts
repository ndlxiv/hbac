/** Vietnamese đồng, e.g. 1250000 -> "1.250.000 đ". */
export const formatCurrency = (n: number): string => `${(n || 0).toLocaleString('vi-VN')} đ`;

/** Copies text, reporting success so the caller can toast appropriately. */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(String(text));
    return true;
  } catch {
    return false;
  }
}
