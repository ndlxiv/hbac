import type { WebhookChannelInput, WebhookDraft } from '@hbac/contract';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getApi } from '../api';
import { useAuth } from '../contexts/auth';
import { qk } from './keys';

/** Cài đặt → Kênh ngoài (Plan DV, settings.manage). Its own module: only that section imports it. */
const api = () => getApi();

export function useWebhookChannels() {
  const { can } = useAuth();
  return useQuery({ queryKey: qk.webhooks, queryFn: () => api().listWebhookChannels(), enabled: can('settings.manage') });
}

export function useSaveWebhookChannel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: WebhookChannelInput) => api().saveWebhookChannel(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.webhooks }),
  });
}

export function useDeleteWebhookChannel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api().deleteWebhookChannel(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.webhooks }),
  });
}

/** A test message to the channel as the form stands. One that gets through clears the saved channel's last error. */
export function useTestWebhookChannel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: WebhookDraft) => api().testWebhookChannel(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.webhooks }),
  });
}

export function useFindTelegramChats() {
  return useMutation({ mutationFn: (data: WebhookDraft) => api().findTelegramChats(data) });
}
