import { AlertTriangle } from 'lucide-react';

const BOX = 'flex gap-2 rounded-xl bg-amber-50 px-3 py-2 text-[13px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-200';

/** What stops every outside channel at once: the system switch and the missing key. Shown once, above the cards or the list. */
export function WebhookWarnings({ enabled, canStore }: { enabled: boolean; canStore: boolean }) {
  return (
    <>
      {!enabled && (
        <p role="status" className={BOX}>
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden /> Việc gửi tin ra kênh ngoài đang tắt cho cả hệ thống, nên chưa kênh nào nhận tin.
        </p>
      )}
      {!canStore && (
        <p role="status" className={BOX}>
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden /> Hệ thống chưa có CONFIG_ENCRYPTION_KEY nên chưa lưu được token hay khoá của kênh.
        </p>
      )}
    </>
  );
}
