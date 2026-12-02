import { infiniteQueryOptions, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { getApi } from '../api';

export const homeProjectsQuery = () => ({
  queryKey: ['me', 'home-projects'],
  queryFn: () => getApi().getMyProjects(),
});

export const homeActivityQuery = () => infiniteQueryOptions({
  queryKey: ['me', 'home-activity'],
  initialPageParam: undefined as string | undefined,
  queryFn: ({ pageParam }) => getApi().getHomeActivity(pageParam),
  getNextPageParam: (last) => last.next ?? undefined,
});

export const useHomeProjects = (enabled: boolean) => useQuery({ ...homeProjectsQuery(), enabled });
export const useHomeActivity = (enabled: boolean) => useInfiniteQuery({ ...homeActivityQuery(), enabled });
