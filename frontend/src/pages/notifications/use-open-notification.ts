import type { AppNotification } from '@hbac/contract';
import { useNavigate } from 'react-router-dom';
import { useMarkNotificationsRead } from '../../services/queries';

/**
 * Opening a notification: mark it read, then go where it points.
 *
 * The server already restricts links to in-app paths; navigate() keeps it on
 * this origin regardless. A notification with no link just gets marked read.
 */
export function useOpenNotification(after?: () => void) {
  const navigate = useNavigate();
  const markRead = useMarkNotificationsRead();
  return (n: AppNotification) => {
    if (!n.read) markRead.mutate([n.id]);
    after?.();
    if (n.link) navigate(n.link);
  };
}
