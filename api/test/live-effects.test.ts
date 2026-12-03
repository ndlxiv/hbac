import { readFileSync } from 'node:fs';
import { ACTIONS, LIVE_TOPICS } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { LIVE_EFFECTS, TOPIC_READERS } from '../src/live/effects';
import { pushStale, readersSql } from '../src/live/stale-push';
import type { Env } from '../src/env';
import { sqliteD1 } from './support/sqlite-d1';

/** Plan LIVE: every write says what it does to other people's open screens, and only readers are told. */

describe('the table of live effects', () => {
  const writes = Object.entries(ACTIONS).filter(([, s]) => s.method !== 'GET').map(([n]) => n);

  it('lists every write of the contract, and nothing else', () => {
    expect(Object.keys(LIVE_EFFECTS).sort()).toEqual([...writes].sort());
  });

  it('declares who receives a notification or why every write is quiet', () => {
    // User-facing notifications and emails, independent of the live invalidations above.
    const recipients = {
      requestPasswordCode: 'The owner of the address requesting a code',
      confirmMyPayment: 'Member who fronted the bill',
      reviewPayment: 'Member whose payment was reviewed',
      settleOnBehalf: 'Member whose payment was recorded on their behalf',
      settlePayment: 'Member whose payment was recorded',
      revokePayment: 'Member whose payment was reversed',
      approveBill: 'Bill creator and participants when the bill opens',
      rejectBill: 'Bill creator, with the reason for rejection',
      createBill: 'Approvers or participants, depending on approval and how the bill opens',
      updateBill: 'Participants affected by a change to an open bill',
      cancelBill: 'Participants affected by the cancellation',
      deleteBill: 'Participants and the member who fronted the deleted bill',
      markReimbursed: 'Member who fronted the reimbursement',
      undoReimbursed: 'Member who fronted the reimbursement when it is reopened',
      triggerBillAction: 'Members currently owing, for a reminder',
      sendBillMail: 'The selected bill recipients',
      setMemberRoles: 'Members gaining or losing roles',
      setMemberActive: 'Member whose account is locked or unlocked, by email',
      updateMemberInfo: 'Old and new addresses if the sign-in email changes',
      sendPasswordResetLinks: 'Members selected to receive password reset links',
      startNewGeneration: 'Members affected by handover and role changes',
      sendAnnouncement: 'The announcement audience',
      emailAnnouncement: 'The announcement audience, by email',
      createEvent: 'Invited members',
      updateEvent: 'Invited members when the time or place changes',
      deleteEvent: 'Members invited to the cancelled event',
      setAttendance: 'Member whose attendance was recorded or corrected by someone else',
      setMembersTeam: 'Members who joined or left a team',
      createProject: 'Members added to the project',
      updateProject: 'Members newly added to the project',
      createTask: 'Members assigned to the task',
      updateTask: 'New assignees, or the people waiting on a status change',
      moveTask: 'The assignees or reviewers affected by the new status',
      commentTask: 'Assignees and participants in the discussion, excluding the author',
      claimTask: 'The task\'s creator, when someone else takes it (Plan DE A)',
      grantTemp: 'The member given a one-time grant (Plan DG C)',
      createDoc: 'Eligible readers if pinned or explicitly announced',
      updateDoc: 'Eligible readers if pinned or explicitly announced',
      sendTestEmail: 'The caller, with a configuration test email',
      replyMailThread: 'The sender of the message being answered',
      sendCampaignTest: 'The caller, with a sample campaign email',
      sendCampaign: 'Selected addresses, the creator on completion, and other approvers if self-approved',
      pauseCampaign: 'The creator if someone else pauses a send in progress',
      sendCampaignRound: 'Addresses in this round and the creator on completion or automatic pause',
      retryCampaign: 'Selected failed recipients when their mail is tried again',
      requestCampaignApproval: 'Eligible campaign approvers',
      decideCampaign: 'The campaign creator',
      checkMailFormNow: 'Form recipients and the creator if there are delivery issues',
      retryMailForm: 'Failed form recipients and the creator if there are delivery issues',
    };

    const quiet = [
      {
        reason: 'Private session, preference, draft or read state. The caller sees the result.',
        actions: 'login changePassword updateMyBank setPasswordWithCode resetPasswordWithLink setMyMailPrefs markNotificationsRead saveBillDraft deleteBillDraft readMailThread archiveMailThread savePostDraft deletePostDraft',
      },
      {
        reason: 'Updates shared records or configuration. The refreshed view carries the change.',
        actions: 'setMyAvatar removeMyAvatar uploadBillAttachment deleteBillAttachment addMember addMembers deleteMember setMemberStatus updateGeneration createRole updateRole deleteRole deleteAnnouncement presentEvent checkIn createTeam updateTeam archiveTeam deleteTeam createPeriod updatePeriod deletePeriod createExportKey revokeExportKey buildExportNow deleteProject archiveProject deleteTask deleteDoc updateSettings toggleReminderTrigger createBank updateBank deleteBank saveGoogleKey removeGoogleKey saveWebhookChannel deleteWebhookChannel testWebhookChannel updateMailSettings removeMailAccount setMailAccountOrder createPost updatePost setPostStatus deletePost uploadImage deleteMedia',
      },
      {
        reason: 'Its writer edits or deletes their own comment (Plan DE B). Open screens get the change; nobody is told.',
        actions: 'editTaskComment deleteTaskComment',
      },
      {
        reason: 'Hides or shows a sent campaign from the members (Plan DG B). Their lists read again; nobody is told.',
        actions: 'setCampaignHidden',
      },
      {
        reason: 'Takes back a one-time grant (Plan DG C): it only stops being usable.',
        actions: 'revokeTemp',
      },
      {
        reason: 'Previews and validates input without delivering anything.',
        actions: 'previewHandover testGoogleSheet findTelegramChats checkSheet checkMailHtml convertMailToHtml',
      },
      {
        reason: 'Edits drafts, recipient preparation or queue controls. The mail screen shows the current state.',
        actions: 'createCampaign saveCampaign deleteCampaign setCampaignRecipients duplicateCampaign moveCampaignRest unscheduleCampaign withdrawCampaignApproval setCampaignRecipientsFromSheet createMailTemplate updateMailTemplate deleteMailTemplate createMailForm updateMailForm deleteMailForm',
      },
      {
        reason: 'Scheduling updates the date now. The author is notified when the scheduled post publishes.',
        actions: 'schedulePost',
      },
      {
        reason: 'Scheduling updates the queue now. The creator is notified when sending finishes or is automatically paused.',
        actions: 'scheduleCampaign',
      },
    ];

    const decisions = [...Object.keys(recipients), ...quiet.flatMap(({ actions }) => actions.split(' '))];
    expect(decisions.sort()).toEqual([...writes].sort());
  });

  it('sends every write under /bills through the bill push, and nothing else there', () => {
    for (const [name, spec] of Object.entries(ACTIONS)) {
      if (spec.method === 'GET') continue;
      const effect = (LIVE_EFFECTS as Record<string, object>)[name]!;
      expect([name, 'via' in effect && (effect as { via: string }).via === 'bill']).toEqual([name, spec.path.startsWith('/bills')]);
    }
  });

  it('says why when a write tells nobody', () => {
    for (const effect of Object.values(LIVE_EFFECTS) as object[]) if ('none' in effect) expect((effect as { none: string }).none.length).toBeGreaterThan(10);
  });

  it('knows who reads every topic', () => {
    expect(Object.keys(TOPIC_READERS).sort()).toEqual([...LIVE_TOPICS].sort());
  });

  it('is pushed by the router after a write, never on a read', () => {
    const index = readFileSync(new URL('../src/index.ts', import.meta.url), 'utf8');
    expect(index).toMatch(/const effect = spec\.method !== 'GET' \? liveEffectOf\(name\) : undefined;/);
    expect(index).toMatch(/if \(effect && 'topics' in effect\) deferOn\(c, pushStale\(env, effect\.topics\)\)/);
  });
});

describe('who is told', () => {
  function setup() {
    const db = sqliteD1();
    db.raw.exec(`INSERT INTO members (id, full_name, email, active, status) VALUES
      (1, 'Gửi thông báo', 'a@x.vn', 1, 'active'), (2, 'Thành viên', 'b@x.vn', 1, 'active'),
      (3, 'Cựu', 'c@x.vn', 1, 'alumni'), (4, 'Bị khoá', 'd@x.vn', 0, 'active'), (5, 'Quản trị', 'e@x.vn', 1, 'active');
      INSERT INTO roles (id, name, is_system) VALUES (70, 'Thông báo', 0);
      INSERT INTO role_permissions (role_id, permission) VALUES (70, 'notifications.send');
      INSERT INTO member_roles (member_id, role_id) VALUES (1, 70), (3, 70), (4, 70), (5, (SELECT id FROM roles WHERE is_system = 1));`);
    const who = (topics: Parameters<typeof readersSql>[0]) =>
      (db.raw.prepare(readersSql(topics)).all() as Array<{ id: number }>).map((r) => r.id).sort();
    return { db, who };
  }

  it('the members list: everyone who can sign in, alumni too, never the locked', () => {
    expect(setup().who(['members'])).toEqual([1, 2, 3, 5]);
  });

  it('events and documents: current members only', () => {
    expect(setup().who(['events'])).toEqual([1, 2, 5]);
    expect(setup().who(['docs'])).toEqual([1, 2, 5]);
  });

  it('a permission topic: its current holders and the system role, not a former or locked holder', () => {
    expect(setup().who(['announcements'])).toEqual([1, 5]);
    expect(setup().who(['analytics'])).toEqual([5]);
    // Every current member reads the sent campaigns and the articles (Plan DG B).
    expect(setup().who(['mail'])).toEqual([1, 2, 5]);
    expect(setup().who(['posts'])).toEqual([1, 2, 5]);
  });

  it('several topics: each person once', () => {
    expect(setup().who(['announcements', 'events'])).toEqual([1, 2, 5]);
  });

  it('sends the topics alone to the club hub, and nothing when the channel is off', async () => {
    const { db } = setup();
    const sent: string[] = [];
    const hub = { fetch: async (_u: string, init: { body: string }) => void sent.push(init.body) };
    const env = { DB: db, TASK_HUB: { idFromName: () => 'club', get: () => hub } } as unknown as Env;
    await pushStale(env, ['announcements']);
    expect(JSON.parse(sent[0]!)).toEqual([[1, '{"kind":"stale","topics":["announcements"]}'], [5, '{"kind":"stale","topics":["announcements"]}']]);
    db.raw.exec("INSERT INTO system_config (key, value) VALUES ('TASKS_LIVE_ENABLED', 'false')");
    await pushStale(env, ['announcements']);
    expect(sent).toHaveLength(1);
  });
});
