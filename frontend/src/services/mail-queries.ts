import type { CampaignInput } from '@hbac/contract';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getApi } from '../api';
import { useAuth } from '../contexts/auth';
import { qk } from './keys';

/**
 * Mail to a list (Plan AB). Its own module, like public-queries.ts: only the
 * mail screens import it, so the first load of the app does not carry it.
 */
const api = () => getApi();

export function useCampaigns() {
  const { can } = useAuth();
  return useQuery({ queryKey: qk.campaigns, queryFn: () => api().listCampaigns(), enabled: can('mail.campaigns') });
}

/** One campaign; refreshed every 10 s while it is sending so the progress moves. */
export function useCampaign(id: number) {
  const { can } = useAuth();
  return useQuery({
    queryKey: qk.campaign(id),
    queryFn: () => api().getCampaign(id),
    enabled: can('mail.campaigns') && id > 0,
    refetchInterval: (q) => (q.state.data?.status === 'sending' || q.state.data?.status === 'paused' ? 10_000 : false),
  });
}

export function useCampaignPreview(id: number, index: number) {
  return useQuery({ queryKey: qk.campaignPreview(id, index), queryFn: () => api().previewCampaign(id, index), enabled: id > 0 });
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
  return useMutation({
    mutationFn: async (v: { id: number; action: 'test' | 'send' | 'retry' | 'delete' }) => {
      if (v.action === 'test') return api().sendCampaignTest(v.id);
      if (v.action === 'send') return api().sendCampaign(v.id);
      if (v.action === 'retry') return api().retryCampaign(v.id);
      return api().deleteCampaign(v.id);
    },
    onSuccess: (_r, v) => invalidate(v.id),
  });
}

