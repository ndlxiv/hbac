/** dd/mm/yyyy from the stored `YYYY-MM-DD HH:MM:SS`, which is already Vietnam time: its date is the day to show. */
export function formatPostDate(value: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(value ?? '');
}
