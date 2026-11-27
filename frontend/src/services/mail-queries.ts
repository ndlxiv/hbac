import type { ReportRange } from '@hbac/contract';
import type { CampaignInput, CampaignSummary, MailFormInput, MailStyle, MailTemplate, MailTemplateInput, RecipientsQuery } from '@hbac/contract';
import { roundDone, roundStalled, STALLED_WAIT_MS } from '../lib/campaign-pump';
import { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getApi } from '../api';
import { every, spreadFor } from '../lib/jitter';
import { useAuth } from '../contexts/auth';
import { qk } from './keys';

/**
 * Mail to a list (Plan AB). Its own module, like public-queries.ts: only the
 * mail screens import it, so the first load of the app does not carry it.
 */
const api = () => getApi();

export function useCampaigns() {
  const { can } = useAuth();
  // An approver who only reviews reads the list too: the server gives them the campaigns waiting for approval.
  return useQuery({ queryKey: qk.campaigns, queryFn: () => api().listCampaigns(), enabled: can('mail.campaigns') || can('mail.approve') });
}

/** The rolling day's sending budget, over the campaign list (Plan BF). Moves with every send, so read again each minute. */
export function useMailBudget(history?: ReportRange) {
  const { can } = useAuth();
  return useQuery({ queryKey: [...qk.campaigns, 'budget', history], queryFn: () => api().getMailBudget(history), enabled: can('mail.campaigns'), staleTime: 60_000 });
}

/**
 * One campaign. While it sends, every 3 s for a minute after a click (the
 * first round goes out in the background then), every 15 s after that; a
 * paused one is looked at every minute, since a quota pause lasts an hour, and
 * so is one waiting for its hour.
 */
export function useCampaign(id: string | number, fast = false) {
  const { can } = useAuth();
  return useQuery({
    queryKey: qk.campaign(id),
    queryFn: () => api().getCampaign(id),
    // An approver who only reviews opens what waits for them too (Plan CL 5); the server refuses the rest.
    enabled: (can('mail.campaigns') || can('mail.approve')) && Boolean(id),
    refetchInterval: (q) => {
      const status = q.state.data?.status;
      if (status === 'sending') return spreadFor(fast ? 3_000 : 15_000, q.state.dataUpdatedAt);
      // One waiting for its hour goes by itself: the screen follows it.
      return status === 'paused' || q.state.data?.scheduledAt ? spreadFor(60_000, q.state.dataUpdatedAt) : false;
    },
  });
}

/** The mail one recipient gets; the previous one stays on screen while the next loads. */
export function useCampaignPreview(id: number, recipientId: number | null) {
  return useQuery({
    queryKey: qk.campaignPreview(id, recipientId ?? 0),
    queryFn: () => api().previewCampaign(id, recipientId),
    enabled: id > 0,
    placeholderData: keepPreviousData,
  });
}

/** The recipient table: search, status, page. Follows the campaign's own refreshes. */
export function useCampaignRecipients(id: number, query: RecipientsQuery, poll: number | false) {
  return useQuery({
    queryKey: [...qk.campaign(id), 'recipients', query],
    queryFn: () => api().listCampaignRecipients(id, query),
    enabled: id > 0,
    placeholderData: keepPreviousData,
    refetchInterval: poll,
  });
}

function useInvalidateCampaign() {
  const qc = useQueryClient();
  return (id: number) => Promise.all([qc.invalidateQueries({ queryKey: qk.campaigns }), qc.invalidateQueries({ queryKey: qk.campaign(id) })]);
}

export function useCreateCampaign() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (data: CampaignInput) => api().createCampaign(data), onSuccess: () => qc.invalidateQueries({ queryKey: qk.campaigns }) });
}

export function useSaveCampaign() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: number; data: CampaignInput }) => api().saveCampaign(v.id, v.data),
    // The preview follows what was saved.
    onSuccess: (_r, v) => Promise.all([qc.invalidateQueries({ queryKey: ['mail', 'campaigns', v.id, 'preview'] }), qc.invalidateQueries({ queryKey: qk.campaigns })]),
  });
}

export function useSetCampaignRecipients() {
  const invalidate = useInvalidateCampaign();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: number; text: string; emailColumn?: string }) => api().setCampaignRecipients(v.id, v.text, v.emailColumn),
    onSuccess: (_r, v) => Promise.all([invalidate(v.id), qc.invalidateQueries({ queryKey: ['mail', 'campaigns', v.id, 'preview'] })]),
  });
}

export function useCampaignAction() {
  const invalidate = useInvalidateCampaign();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { id: number; action: 'test' | 'send' | 'retry' | 'pause' | 'duplicate' | 'rest' | 'schedule' | 'unschedule' | 'delete' | 'request' | 'withdraw' | 'approve' | 'reject'; recipientId?: number | null; recipientIds?: number[]; at?: string; note?: string }) => {
      // Plan CL 5: ask for approval, take it back, and an approver's decision.
      if (v.action === 'request') return api().requestCampaignApproval(v.id);
      if (v.action === 'withdraw') return api().withdrawCampaignApproval(v.id);
      if (v.action === 'approve') return api().decideCampaign(v.id, true, '');
      if (v.action === 'reject') return api().decideCampaign(v.id, false, v.note ?? '');
      if (v.action === 'test') return api().sendCampaignTest(v.id, v.recipientId ?? null);
      if (v.action === 'send') return api().sendCampaign(v.id);
      if (v.action === 'retry') return api().retryCampaign(v.id, v.recipientIds);
      if (v.action === 'pause') return api().pauseCampaign(v.id);
      if (v.action === 'duplicate') return api().duplicateCampaign(v.id);
      if (v.action === 'rest') return api().moveCampaignRest(v.id);
      if (v.action === 'schedule') return api().scheduleCampaign(v.id, v.at ?? '');
      if (v.action === 'unschedule') return api().unscheduleCampaign(v.id);
      return api().deleteCampaign(v.id);
    },
    onSuccess: (_r, v) => {
      if (v.action !== 'delete') return invalidate(v.id);
      // Gone at once from the list the page returns to, not after its refetch.
      qc.setQueryData<CampaignSummary[]>(qk.campaigns, (list) => list?.filter((c) => c.id !== v.id));
      return qc.invalidateQueries({ queryKey: qk.campaigns });
    },
  });
}


// --- Google Sheets and forms (Plan AB part 2) --------------------------------------

export function useGoogleStatus() {
  const { can } = useAuth();
  return useQuery({ queryKey: qk.googleStatus, queryFn: () => api().getGoogleStatus(), enabled: can('mail.campaigns'), staleTime: 5 * 60_000 });
}

export function useCheckSheet() {
  return useMutation({ mutationFn: (url: string) => api().checkSheet(url) });
}

export function useSetCampaignRecipientsFromSheet() {
  const invalidate = useInvalidateCampaign();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: number; url: string; emailColumn?: string }) => api().setCampaignRecipientsFromSheet(v.id, v.url, v.emailColumn),
    onSuccess: (_r, v) => Promise.all([invalidate(v.id), qc.invalidateQueries({ queryKey: ['mail', 'campaigns', v.id, 'preview'] })]),
  });
}

/** Forms that mail by themselves; refreshed every minute so "last checked" moves. */
export function useMailForms() {
  const { can } = useAuth();
  return useQuery({ queryKey: qk.mailForms, queryFn: () => api().listMailForms(), enabled: can('mail.campaigns'), refetchInterval: every(60_000) });
}

/** A form's failed mails, read when their dialog opens. */
export function useMailFormFailures(id: number) {
  return useQuery({ queryKey: [...qk.mailForms, id, 'failures'], queryFn: () => api().listMailFormFailures(id) });
}

export function useMailFormAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { action: 'create'; data: MailFormInput } | { action: 'update'; id: number; data: MailFormInput } | { action: 'delete' | 'check' | 'retry'; id: number }) => {
      if (v.action === 'create') return api().createMailForm(v.data);
      if (v.action === 'update') return api().updateMailForm(v.id, v.data);
      if (v.action === 'check') return api().checkMailFormNow(v.id);
      if (v.action === 'retry') return api().retryMailForm(v.id);
      return api().deleteMailForm(v.id);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.mailForms }),
  });
}

// --- Cài đặt → Google (Plan AF, settings.manage) ---------------------------------

export function useGoogleSettings() {
  const { can } = useAuth();
  return useQuery({ queryKey: qk.googleSettings, queryFn: () => api().getGoogleSettings(), enabled: can('settings.manage') });
}

/** Saves or removes the key; the Gửi mail screens follow (they ask getGoogleStatus). */
export function useGoogleKeyAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { action: 'save'; key: string } | { action: 'remove' }) => (v.action === 'save' ? api().saveGoogleKey(v.key) : api().removeGoogleKey()),
    onSuccess: (data) => {
      qc.setQueryData(qk.googleSettings, data);
      return qc.invalidateQueries({ queryKey: qk.googleStatus });
    },
  });
}

export function useTestGoogleSheet() {
  return useMutation({ mutationFn: (url: string) => api().testGoogleSheet(url) });
}

/** The club's mail templates (Plan AM): read once, rarely change. */
export function useMailTemplates() {
  const { can } = useAuth();
  return useQuery({ queryKey: qk.mailTemplates, queryFn: () => api().listMailTemplates(), enabled: can('mail.campaigns'), staleTime: 5 * 60_000 });
}

/** Create (id null) or edit a template; the list on screen takes the answer, no second read. */
export function useSaveMailTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number | null; data: MailTemplateInput }) =>
      id === null ? api().createMailTemplate(data) : api().updateMailTemplate(id, data),
    onSuccess: (t) =>
      qc.setQueryData<MailTemplate[]>(qk.mailTemplates, (list) => (list ? (list.some((x) => x.id === t.id) ? list.map((x) => (x.id === t.id ? t : x)) : [...list, t]) : list)),
  });
}

export function useDeleteMailTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api().deleteMailTemplate(id),
    onSuccess: (_r, id) => qc.setQueryData<MailTemplate[]>(qk.mailTemplates, (list) => list?.filter((t) => t.id !== id)),
  });
}

/**
 * An HTML body as it will be sent (Plan AY): made safe on the server, what was taken
 * out, its size. Asked again a moment after typing stops; the last answer stays on
 * screen meanwhile, so the preview never blanks.
 */
export function useMailHtmlCheck(html: string, enabled = true) {
  const [settled, setSettled] = useState(html);
  useEffect(() => {
    const t = window.setTimeout(() => setSettled(html), 450);
    return () => window.clearTimeout(t);
  }, [html]);
  return useQuery({
    queryKey: ['mail-html-check', settled],
    queryFn: () => api().checkMailHtml(settled),
    enabled: enabled && settled.trim() !== '',
    placeholderData: keepPreviousData,
    staleTime: Infinity,
  });
}

/** A Markdown mail written out in HTML, frame included, to carry on from (Plan AY). */
export function useConvertMailToHtml() {
  return useMutation({ mutationFn: (data: { body: string; style?: MailStyle }) => api().convertMailToHtml(data) });
}

// --- Replies (Plan CG 7) ---------------------------------------------------------------------------------------

const threadsKey = [...qk.campaigns, 'threads'] as const;

/** The conversations, read again every minute while the mail screen is open. */
export function useMailThreads(archived = false) {
  const { can } = useAuth();
  return useQuery({ queryKey: [...threadsKey, { archived }], queryFn: () => api().listMailThreads(archived || undefined), enabled: can('mail.campaigns'), refetchInterval: 60_000 });
}

export function useMailThread(id: number | null) {
  return useQuery({ queryKey: [...threadsKey, id], queryFn: () => api().getMailThread(id as number), enabled: id !== null });
}

export function useReadMailThread() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: number) => api().readMailThread(id), onSuccess: () => qc.invalidateQueries({ queryKey: threadsKey }) });
}

export function useReplyMailThread() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: number; text: string; account?: number | null }) => api().replyMailThread(v.id, v.text, v.account),
    onSuccess: (thread, v) => {
      qc.setQueryData([...threadsKey, v.id], thread);
      return qc.invalidateQueries({ queryKey: threadsKey });
    },
  });
}

export function useArchiveMailThread() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, archived }: { id: number; archived: boolean }) => api().archiveMailThread(id, archived),
    onSuccess: () => qc.invalidateQueries({ queryKey: threadsKey }),
  });
}

/** A reply's file, saved as the browser saves a download. */
export async function downloadMailThreadFile(threadId: number, messageId: number, index: number): Promise<void> {
  const f = await api().getMailThreadFile(threadId, messageId, index);
  const bin = atob(f.dataBase64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([bytes], { type: f.contentType }));
  a.download = f.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

/**
 * Keeps a sending campaign going while a screen shows it (Plan CI, 27/11/2026): asks for the next round as soon as one
 * ends, reads the campaign again after each, and stops once it is paused, done or the screen goes. A failed round waits
 * a few seconds; the job sends every minute whatever no screen is there for.
 */
export function useCampaignPump(id: number | null, active: boolean): void {
  const qc = useQueryClient();
  useEffect(() => {
    if (!active || id === null) return;
    let stopped = false;
    let lastDone: number | null = null;
    void (async () => {
      while (!stopped) {
        try {
          const r = await api().sendCampaignRound(id);
          // Every campaign key starts with qk.campaigns, so this reads again the page's copy whatever ref keys it.
          await qc.invalidateQueries({ queryKey: qk.campaigns });
          if (r.status !== 'sending' || r.pending === 0) return;
          // Nothing moved (another round or the job holds the rest): a short wait, never a loop of empty calls.
          const stalled = roundStalled(lastDone, r);
          lastDone = roundDone(r);
          if (stalled) await new Promise((done) => setTimeout(done, STALLED_WAIT_MS));
        } catch {
          await new Promise((done) => setTimeout(done, 5_000));
        }
      }
    })();
    return () => {
      stopped = true;
    };
  }, [id, active, qc]);
}
