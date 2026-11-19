import type { PeriodInput } from '@hbac/contract';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getApi } from '../api';
import { useAuth } from '../contexts/auth';

/**
 * Data for the club's analysis (Plan U, parts 2 and 3): periods, export keys, the nightly CSV build. Its own module:
 * only Cài đặt → Dữ liệu phân tích imports it.
 */
const api = () => getApi();
const KEYS = {
  periods: ['analytics', 'periods'] as const,
  keys: ['analytics', 'keys'] as const,
  status: ['analytics', 'status'] as const,
};

export function usePeriods() {
  const { can } = useAuth();
  return useQuery({ queryKey: KEYS.periods, queryFn: () => api().listPeriods(), enabled: can('analytics.manage') });
}

export function useSavePeriod() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: number | null; data: PeriodInput }) => (v.id ? api().updatePeriod(v.id, v.data) : api().createPeriod(v.data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEYS.periods }),
  });
}

export function useDeletePeriod() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: number) => api().deletePeriod(id), onSuccess: () => qc.invalidateQueries({ queryKey: KEYS.periods }) });
}

export function useExportKeys() {
  const { can } = useAuth();
  return useQuery({ queryKey: KEYS.keys, queryFn: () => api().listExportKeys(), enabled: can('analytics.manage') });
}

export function useCreateExportKey() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (name: string) => api().createExportKey(name), onSuccess: () => qc.invalidateQueries({ queryKey: KEYS.keys }) });
}

export function useRevokeExportKey() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: number) => api().revokeExportKey(id), onSuccess: () => qc.invalidateQueries({ queryKey: KEYS.keys }) });
}

export function useExportStatus() {
  const { can } = useAuth();
  return useQuery({ queryKey: KEYS.status, queryFn: () => api().getExportStatus(), enabled: can('analytics.manage') });
}

export function useBuildExport() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: () => api().buildExportNow(), onSuccess: (data) => qc.setQueryData(KEYS.status, data) });
}
