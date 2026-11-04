import { ChevronDown, Download, ExternalLink, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../contexts/auth';
import { useToast } from '../contexts/toast';
import { useMediaQuery } from '../hooks/use-media-query';
import { appsInOrder, bankAppLink, preferredApp, qrImageForCanvas, type BankApp, type Transfer } from '../lib/bank-apps';
import * as ui from './ui/styles';

const LAST_APP = 'hbac-bank-app';
const readLast = () => {
  try {
    return localStorage.getItem(LAST_APP);
  } catch {
    return null;
  }
};
const remember = (id: string) => {
  try {
    localStorage.setItem(LAST_APP, id);
  } catch {
    // Blocked storage: it is offered again next time, nothing is lost.
  }
};

/**
 * The QR drawn on a canvas and handed over as a PNG: to the phone's share sheet where there is one
 * (Lưu ảnh on iPhone), else as a download. A bank app can read it from the photos. If the picture cannot
 * be read here, it opens on its own, where a long press saves it.
 */
async function saveQr(qrUrl: string, name: string): Promise<'saved' | 'opened'> {
  const src = qrImageForCanvas(qrUrl);
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((ok, no) => {
      img.onload = () => ok();
      img.onerror = () => no(new Error('load'));
      img.src = src;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 540;
    canvas.height = img.naturalHeight || 640;
    const g = canvas.getContext('2d');
    if (!g) throw new Error('canvas');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'));
    if (!blob) throw new Error('blob');
    const file = new File([blob], name, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
      } catch (e) {
        // Closing the share sheet is a choice, not a failure.
        if ((e as Error).name !== 'AbortError') throw e;
      }
      return 'saved';
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    return 'saved';
  } catch {
    window.open(src, '_blank', 'noopener');
    return 'opened';
  }
}

/**
 * On a phone the QR is on the very screen that would have to scan it (Plan BZ): open the bank's app with
 * the transfer ready, or keep the QR as a picture. The list opens in place, never a dialog over a
 * dialog. Most apps only open: they say so, and the details are there to copy.
 */
export function BankAppActions({ transfer, qrUrl, backTo }: { transfer: Transfer; qrUrl: string; backTo: string }) {
  const phone = useMediaQuery('(max-width: 767px)');
  const { member } = useAuth();
  const toast = useToast();
  const [lastUsed, setLastUsed] = useState(readLast);
  const [choosing, setChoosing] = useState(false);
  const [saving, setSaving] = useState(false);
  if (!phone) return null;

  const first = preferredApp(lastUsed, member?.bankCode);
  const back = `${window.location.origin}${backTo}`;
  const opened = (app: BankApp) => {
    remember(app.id);
    setLastUsed(app.id);
    setChoosing(false);
  };
  const save = async () => {
    setSaving(true);
    const how = await saveQr(qrUrl, `chuyen-khoan-${transfer.content.replace(/\W+/g, '-')}.png`);
    setSaving(false);
    if (how === 'opened') toast.info('Giữ vào ảnh vừa mở để lưu');
  };

  return (
    <div className="mt-3 space-y-2" data-testid="bank-app-actions">
      {first && (
        <a href={bankAppLink(first.id, transfer, back)} target="_blank" rel="noopener noreferrer" onClick={() => opened(first)} className={`${ui.button.primary} w-full`} data-testid="bank-app-open">
          <ExternalLink size={16} aria-hidden /> Mở {first.name}
        </a>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={() => setChoosing((c) => !c)} aria-expanded={choosing} className={`${first ? ui.button.secondary : ui.button.primary} min-w-0 flex-1`} data-testid="bank-app-choose">
          {first ? 'Chọn app khác' : 'Mở app ngân hàng'} <ChevronDown size={16} aria-hidden className={choosing ? 'rotate-180' : ''} />
        </button>
        <button type="button" onClick={() => void save()} disabled={saving} className={`${ui.button.secondary} shrink-0`} data-testid="bank-qr-save">
          {saving ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Download size={16} aria-hidden />} Lưu ảnh QR
        </button>
      </div>
      {first && !first.autofill && !choosing && (
        <p className="text-[13px] text-slate-500 dark:text-slate-400">{first.name} chưa tự điền thông tin: sao chép số tài khoản và nội dung ở dưới.</p>
      )}
      {choosing && (
        <ul className="max-h-60 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 dark:divide-navy-700 dark:border-navy-700" data-testid="bank-app-list">
          {appsInOrder(first).map((app) => (
            <li key={app.id}>
              <a href={bankAppLink(app.id, transfer, back)} target="_blank" rel="noopener noreferrer" onClick={() => opened(app)} className="flex min-h-12 items-center gap-3 px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none dark:text-slate-100 dark:hover:bg-navy-700 dark:focus-visible:bg-navy-700">
                <span className="min-w-0 flex-1 truncate">{app.name}</span>
                {app.autofill && <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">Tự điền</span>}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
