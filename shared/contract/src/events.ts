import type { Audience } from './notifications.js';

/**
 * Events and meetings with QR check-in (Plan J).
 *
 * Who is expected is an Audience, the same shape and the same server rules as
 * an announcement's recipients, resolved when asked (alumni are never in it).
 * Times the editor types are Vietnam wall-clock strings, 'YYYY-MM-DDTHH:mm',
 * like the site content; check-in times are ISO instants.
 */

export type EventKind = 'meeting' | 'event' | 'other';

export const EVENT_KIND_LABEL: Record<EventKind, string> = { meeting: 'Họp', event: 'Sự kiện', other: 'Khác' };

export interface EventInput {
  title: string;
  /** Defaults to 'event'. Meetings get their own attendance rate in the statistics. */
  kind: EventKind;
  location: string;
  /** 'YYYY-MM-DDTHH:mm', Vietnam time. */
  startsAt: string;
  /** Checked in more than this many minutes after the start counts as late. */
  lateMinutes: number;
  audience: Audience;
  /** 'YYYY-MM-DDTHH:mm', Vietnam time, after the start; optional (Plan U). */
  endsAt?: string | null;
  /** The Ban leading it and the Ban taking part (Plan U): labels for the reports, the audience is still `audience`. */
  teamId?: number | null;
  partnerTeamIds?: number[];
  /** Plan DI F: mail the people invited the day before (the job in Cài đặt, Thông báo tự động); the form offers it on for a Họp. */
  remindByMail?: boolean;
  /**
   * Its project (Plan DI D): none, an existing one it is linked to, or a new one made with it. Left out, the link is
   * not touched. `new` needs `projects.create`; `link` a project the caller manages.
   */
  project?: EventProjectChoice;
}

export interface EventProjectChoice {
  mode: 'none' | 'link' | 'new';
  projectId?: number;
}

export interface ClubEvent extends EventInput {
  id: number;
  /** Stable UUIDv4 used in links; `id` remains the internal database key. */
  publicId: string;
  endsAt: string | null;
  teamId: number | null;
  partnerTeamIds: number[];
  remindByMail: boolean;
  /** e.g. "Cả CLB", "Vai trò: Thủ quỹ". */
  audienceLabel: string;
  checkedInCount: number;
  /** How many current members its audience reaches (Plan BF: "37/42"). */
  invitedCount: number;
  /** The presentation screen is open right now (its QR works). */
  live: boolean;
  createdByName: string;
  /** The project linked to it (Plan DI D), if any. */
  projectId: number | null;
  projectPublicId: string | null;
  projectName: string | null;
}

export type AttendanceStatus = 'present' | 'late' | 'absent';

export interface AttendanceRow {
  memberId: string;
  fullName: string;
  genName: string | null;
  status: AttendanceStatus;
  /** ISO instant; null when absent. */
  checkedInAt: string | null;
  /** How they were checked in; null when absent. */
  method: 'qr' | 'manual' | null;
}

export interface EventDetail {
  event: ClubEvent;
  /** Everyone expected, plus anyone checked in who is no longer in the audience. */
  rows: AttendanceRow[];
  /**
   * A ticket to the event's live channel (Plan AE 4.2), fresh with every read,
   * so the report shows check-ins as they happen; null while the channel is off.
   */
  liveTicket?: string | null;
}

/** What the presentation screen shows, refreshed with each keep-alive. */
export interface PresentState {
  /** The code in the QR while the screen stays open; null once stopped. */
  code: string | null;
  checkedInCount: number;
  expectedCount: number;
  /** Everyone checked in so far (up to 200), most recent first: the screen's live list. */
  recent: PresentCheckin[];
  /**
   * A short-lived ticket (2 minutes) that opens the live channel for this event
   * only: /api/live/events/:id?ticket=…, a WebSocket that pushes each check-in
   * the moment it happens. Null when the channel is switched off
   * (LIVE_CHECKIN_ENABLED = false); the screen then relies on the keep-alive.
   */
  liveTicket: string | null;
}

/** One line of the screen's live list. Names only: nothing about money or contact details. */
export interface PresentCheckin {
  memberId: string;
  fullName: string;
  checkedInAt: string;
  late: boolean;
}

/** What the live channel pushes to the presentation screen (Plan T). */
export type LiveMessage =
  | ({ type: 'checkin' } & PresentCheckin)
  /** A check-in undone by hand on the event page. */
  | { type: 'undo'; memberId: string }
  /** Another screen of this event was closed and the code with it: fetch the new one now. */
  | { type: 'refresh' };

export interface CheckInResult {
  eventTitle: string;
  checkedInAt: string;
  late: boolean;
  /** The event's start (wall clock) and late mark, for "Muộn sau 14:15" (Plan BF). */
  startsAt: string;
  lateMinutes: number;
  /** Already checked in before this scan: nothing changed. */
  already: boolean;
}

/** One line of a member's own attendance history. */
export interface MyAttendanceRow {
  eventId: number;
  title: string;
  startsAt: string;
  status: AttendanceStatus;
}

/**
 * What is coming for the caller (Plan BF, Cá nhân's "Sắp tới"): their own next events (those
 * they are expected at, not started before today) and their own unfinished tasks with the
 * nearest deadlines, three of each. Nothing about anyone else.
 */
export interface MyUpcoming {
  events: Array<{ eventId: number; title: string; startsAt: string; location: string; kind: EventKind }>;
  tasks: Array<{ taskId: number; publicId: string; title: string; projectName: string; dueDate: string }>;
}

/**
 * Cá nhân's month calendar (Plan DI E): the caller's own events (they are in the audience, any day of the month,
 * past ones too) and unfinished tasks due in it. `month` is `YYYY-MM`. Nothing about anyone else.
 */
export interface MyCalendar {
  month: string;
  events: Array<{ eventId: number; title: string; startsAt: string; kind: EventKind; location?: string }>;
  tasks: Array<{ taskId: number; publicId: string; title: string; dueDate: string }>;
}

/** A `YYYY-MM` month with a real month number. */
export const isCalendarMonth = (s: string): boolean => /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
