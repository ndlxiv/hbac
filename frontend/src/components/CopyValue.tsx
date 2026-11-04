import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { copyToClipboard } from '../lib/format';
import * as ui from './ui/styles';

/** One detail of a transfer, its name at the left, its value and a button that copies it at the right. */
export function CopyValue({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <span className="text-slate-500 dark:text-slate-400">{label}</span>
      <span className="flex min-w-0 items-center gap-1.5">
        <strong className="min-w-0 break-all tabular-nums text-slate-800 dark:text-slate-100">{value}</strong>
        <button
          type="button"
          aria-label={`Sao chép ${label.toLowerCase()}`}
          onClick={() => void copyToClipboard(value).then((ok) => { if (ok) { setCopied(true); setTimeout(() => setCopied(false), 1500); } })}
          className={ui.iconButton}
        >
          {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
        </button>
      </span>
    </div>
  );
}
