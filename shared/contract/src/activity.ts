/**
 * A member's activity in the club (Plan R part 2): attendance, tasks, money.
 * Computed from what is already recorded (check-ins, tasks, bills); nothing is
 * stored for it. A member sees their own; holders of members.manage or
 * reports.view see anyone's and the club table.
 */

/** 'gen': since the current gen started. */
export type ActivityPeriod = 'gen' | '3m' | '6m' | 'all';

export const ACTIVITY_PERIOD_LABEL: Record<ActivityPeriod, string> = {
  gen: 'Gen hiện tại',
  '3m': '3 tháng',
  '6m': '6 tháng',
  all: 'Tất cả',
};

export interface AttendanceStats {
  /** Past events they were expected at (or checked in to anyway). */
  invited: number;
  present: number;
  late: number;
  absent: number;
  /** (present + late) / invited, 0..1; null with nothing to count. */
  rate: number | null;
}

export interface TaskStats {
  /** Tasks they are on, created or finished in the period. */
  assigned: number;
  done: number;
  /** Of the finished tasks that had a deadline, how many met it. */
  doneWithDue: number;
  doneOnTime: number;
  /** Not finished yet. */
  open: number;
  /** Not finished and past their deadline. */
  overdue: number;
  /** Open projects they are in. */
  projects: number;
}

export interface MoneyStats {
  /** Their own share of shared bills, paid, in the period. */
  sharePaid: number;
  /** What they owe right now (not limited to the period). */
  owesNow: number;
  /** Others' shares on bills they fronted, in the period. */
  frontedForOthers: number;
  /** Reimbursements the club approved for them, and how much of it was paid back. */
  reimburseApproved: number;
  reimbursePaid: number;
  /** Average days from a bill to their payment; null with none paid. */
  avgDaysToPay: number | null;
}

export interface ActivityMonth {
  /** 'YYYY-MM'. */
  month: string;
  invited: number;
  attended: number;
  tasksDone: number;
}

export interface MemberActivity {
  memberId: string;
  fullName: string;
  period: ActivityPeriod;
  /** 'YYYY-MM-DD', where the period starts. */
  from: string;
  /** False for someone in a Ban left out of attendance (Plan DI C): the figures below read "Không tính", not 0%. */
  countsAttendance: boolean;
  attendance: AttendanceStats;
  meetings: AttendanceStats;
  tasks: TaskStats;
  money: MoneyStats;
  /** The last six months, oldest first. */
  months: ActivityMonth[];
}

/** One row of the club table. */
export interface ClubActivityRow {
  memberId: string;
  fullName: string;
  genName: string | null;
  /** Their Ban (Plan AL): lets the table be filtered by team. */
  teamId: number | null;
  /** False for someone in a Ban left out of attendance (Plan DI C); their attendance is empty and out of the averages. */
  countsAttendance: boolean;
  attendance: AttendanceStats;
  meetings: AttendanceStats;
  tasks: TaskStats;
  sharePaid: number;
  /** What they owe right now and in how many shares (not limited to the period; Plan BF). */
  owesNow: number;
  owesCount: number;
}

/**
 * The club table's figures that its rows cannot give (Plan BF, as drawn): how many meetings were
 * held in the period, and attendance over the same people in the period before it (the previous
 * gen, or as many days before), to say "↑ 6 điểm so với gen trước".
 */
export interface ActivityOverview {
  /** 'YYYY-MM-DD', where the period starts. */
  from: string;
  /** The current gen's name, for the period 'gen'. */
  genName: string | null;
  meetingsHeld: number;
  /** 0..1; null with nothing to compare (the period 'all', no earlier events). */
  previousRate: number | null;
}
