import { useRef, type ClipboardEvent, type KeyboardEvent, type ChangeEvent } from 'react';

interface Props {
  value: string;
  onChange: (value: string) => void;
  length?: number;
}

/** Segmented code entry: one square per digit, auto-advance, paste-aware. */
export function OtpInput({ value, onChange, length = 6 }: Props) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? '');

  const focusAt = (i: number) => {
    const el = refs.current[i];
    if (el) {
      el.focus();
      el.select();
    }
  };

  const setAt = (i: number, d: string) => {
    const arr = Array.from({ length }, (_, k) => value[k] ?? '');
    arr[i] = d;
    onChange(arr.join('').slice(0, length));
  };

  const handleChange = (i: number, e: ChangeEvent<HTMLInputElement>) => {
    const raw = (e.target.value || '').replace(/\D/g, '');
    if (!raw) {
      setAt(i, '');
      return;
    }
    setAt(i, raw[raw.length - 1] ?? '');
    if (i < length - 1) focusAt(i + 1);
  };

  const handleKeyDown = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[i] && i > 0) {
      focusAt(i - 1);
      setAt(i - 1, '');
      e.preventDefault();
    } else if (e.key === 'ArrowLeft' && i > 0) {
      focusAt(i - 1);
    } else if (e.key === 'ArrowRight' && i < length - 1) {
      focusAt(i + 1);
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLDivElement>) => {
    const pasted = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, length);
    if (pasted) {
      e.preventDefault();
      onChange(pasted);
      focusAt(Math.min(pasted.length, length - 1));
    }
  };

  return (
    <div className="flex justify-center gap-2" onPaste={handlePaste}>
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          value={d}
          onChange={(e) => handleChange(i, e)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          inputMode="numeric"
          maxLength={1}
          autoComplete="one-time-code"
          aria-label={`Số thứ ${i + 1}`}
          className="h-12 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white text-center text-xl font-bold text-slate-800 outline-none transition-shadow focus:border-brand-600 focus:ring-1 focus:ring-brand-600 dark:focus:border-brand-400 dark:focus:ring-brand-400 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-100"
        />
      ))}
    </div>
  );
}
