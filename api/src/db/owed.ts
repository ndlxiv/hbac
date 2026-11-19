/**
 * The day a khoản began to be owed (Plan AR): the day it opened (created open, or approved), `bills.opened_at`;
 * the khoản's own date for one opened before that column existed. Reminders, "quá hạn" and the overdue
 * figures count from it, so a khoản that waited a week for approval is not a week late the moment it opens.
 * For a SELECT over `bills b`.
 */
export const OWED_FROM = "COALESCE(substr(b.opened_at, 1, 10), b.bill_date)";
