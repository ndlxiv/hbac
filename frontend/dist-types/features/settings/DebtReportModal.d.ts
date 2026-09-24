import type { UnpaidDebtSummaryRow } from '@hbac/contract';
interface Props {
    rows: UnpaidDebtSummaryRow[];
    onClose: () => void;
    onDownloaded: () => void;
}
export declare function DebtReportModal({ rows, onClose, onDownloaded }: Props): import("react").JSX.Element;
export {};
//# sourceMappingURL=DebtReportModal.d.ts.map