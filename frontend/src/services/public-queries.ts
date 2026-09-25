import type { PostCategory } from '@hbac/contract';
import { useQuery } from '@tanstack/react-query';
import { getApi } from '../api';

/**
 * Reads for the public site.
 *
 * Kept apart from services/queries.ts on purpose: everything in that file is
 * gated on `useAuth`, and these must run with no session at all. Mixing them
 * would make it easy to attach an `enabled: Boolean(token)` that silently
 * blanks the public pages for anonymous visitors.
 */

export interface PublicPostFilter {
  category?: PostCategory;
  limit?: number;
  offset?: number;
}

export const publicKeys = {
  posts: (f: PublicPostFilter) => ['public', 'posts', f] as const,
  post: (slug: string) => ['public', 'post', slug] as const,
};

export function usePublicPosts(filter: PublicPostFilter = {}) {
  return useQuery({
    queryKey: publicKeys.posts(filter),
    queryFn: () => getApi().listPublishedPosts(filter),
    // Published articles change rarely; this keeps repeat visits instant and
    // keeps bots from hammering D1.
    staleTime: 5 * 60 * 1000,
  });
}

export function usePublicPost(slug: string | undefined) {
  return useQuery({
    queryKey: publicKeys.post(slug ?? ''),
    queryFn: () => getApi().getPublishedPost(slug as string),
    enabled: Boolean(slug),
    staleTime: 5 * 60 * 1000,
    // A missing slug is a 404, not a transient failure — retrying just delays
    // showing the not-found page.
    retry: false,
  });
}
