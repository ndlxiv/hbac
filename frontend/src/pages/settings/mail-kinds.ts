/** "Khoản chờ duyệt (gửi người duyệt)" as a row: the name, and who gets it as the line under it. */
export function kindRow(label: string): { title: string; hint?: string } {
  const m = /^(.*\S)\s*\((.+)\)$/.exec(label);
  if (!m) return { title: label };
  const who = m[2]!;
  return { title: m[1]!, hint: `${who.charAt(0).toUpperCase()}${who.slice(1)}.` };
}
