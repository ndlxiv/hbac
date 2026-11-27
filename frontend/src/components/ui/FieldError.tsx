import { AlertCircle } from 'lucide-react';

/** The sentence under the input that is wrong (Plan CN 3). Renders nothing without a message. */
export function FieldError({ id, message }: { id: string; message: string | null }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="mt-1 flex items-start gap-1 text-[13px] font-medium text-rose-700 dark:text-rose-300">
      <AlertCircle size={14} aria-label="Lỗi" className="mt-0.5 shrink-0" /> <span>{message}</span>
    </p>
  );
}

/** An error that names no input, at the top of the form: stays until the next submit. */
export function FormError({ id, message }: { id: string; message: string | null }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" tabIndex={-1} className="mb-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700 outline-none dark:border-rose-400/40 dark:bg-rose-500/10 dark:text-rose-300">
      <AlertCircle size={16} aria-label="Lỗi" className="mt-0.5 shrink-0" /> <span>{message}</span>
    </p>
  );
}
