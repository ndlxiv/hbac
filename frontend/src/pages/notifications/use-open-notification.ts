import type { AppNotification } from '@hbac/contract';
import { useNavigate } from 'react-router-dom';
import { useMarkNotificationsRead } from '../../services/queries';

/**
 * Opening a notification: mark it read, then go where it points.
 *
 * An announcement that asks for confirmation is not read by opening it: a press on its row (in
 * the bell, its text cut to two lines) confirmed it unread, which made the confirmation mean
 * nothing (17/10/2026). Only its own button, under the whole text, reads it.
 *
 * The server already restricts links to in-app paths; navigate() keeps it on
 * this origin regardless. A notification with no link just gets marked read.
 */
export function useOpenNotification(after?: () => void) {
  const navigate = useNavigate();
  const markRead = useMarkNotificationsRead();
  return (n: AppNotification) => {
    if (!n.read && !n.requiresAck) markRead.mutate([n.id]);
    after?.();
    if (n.link) navigate(n.link);
  };
}
