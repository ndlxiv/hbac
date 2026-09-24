import type { UnpaidDebtSummaryRow } from '@hbac/contract';
/**
 * Neutralise CSV formula injection.
 *
 * A cell starting with = + - @ (or a tab/CR/LF) is executed as a formula by
 * Excel and Google Sheets. Member names come from a spreadsheet other people
 * can edit, so prefixing with an apostrophe is what stops a crafted name from
 * running when an admin opens the export.
 */
export declare function escapeCsvCell(v: unknown): string;
/** Builds the CSV body, including the TONG CONG total row. Pure, so it is testable. */
export declare function buildDebtCsv(rows: UnpaidDebtSummaryRow[]): string;
export declare function debtCsvFilename(now?: Date): string;
/** Triggers the browser download. The BOM makes Excel read the Vietnamese as UTF-8. */
export declare function downloadDebtCsv(rows: UnpaidDebtSummaryRow[]): void;
//# sourceMappingURL=debt-csv.d.ts.map