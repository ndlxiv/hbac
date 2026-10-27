/** Row shapes as they come out of D1, before mapping to contract types. */

export interface MemberRow {
  id: number;
  full_name: string;
  email: string;
  bank_code: string;
  bank_number: string;
  bank_owner: string;
  /** Legacy column, no longer read. Roles live in member_roles. */
  role?: 'admin' | 'member';
  active: number;
  /** 'alumni' = left the club. */
  status: 'active' | 'alumni';
  gen_id: number | null;
  /** Joined from generations where the query selects it. */
  gen_name?: string | null;
  left_at?: string | null;
  left_reason?: string;
  password_hash: string | null;
  token_version: number;
  /** R2 key of their picture (Plan AA). */
  avatar_key?: string | null;
  /** Their current Ban (Plan AL), where the query selects it. */
  team_id?: number | null;
}

export interface BillRow {
  id: number;
  description: string;
  total_amount: number;
  paid_by_member_id: number;
  split_type: number;
  bill_date: string;
  status: 'OPEN' | 'DONE' | 'PENDING_APPROVAL' | 'REJECTED' | 'CANCELLED';
  cancelled_at?: string | null;
  cancelled_by?: number | null;
  cancel_reason?: string | null;
  reminder_sent_at: string | null;
  created_by: number;
  /** Vietnam time, 'YYYY-MM-DD HH:MM:SS'. */
  created_at: string;
  kind: 'split' | 'reimburse';
  event_id: number | null;
  project_id: number | null;
  reimbursed_at: string | null;
  reimbursed_by: number | null;
  /** Who approved it and when (Plan BV); empty for a khoản that never waited for approval. */
  approved_by?: number | null;
  approved_at?: string | null;
}

export interface SplitRow {
  bill_id: number;
  member_id: number;
  amount: number;
  transfer_content: string;
  paid_status: 'PAID' | 'UNPAID' | 'PENDING';
  paid_date: string | null;
  reminder_count: number;
}
