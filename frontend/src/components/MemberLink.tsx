import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useProfileHref } from '../services/queries';

/**
 * A member's name (or picture and name) that opens their profile (Plan CX, 29/11/2026), wherever a screen names
 * someone: a task's people, a khoản's people and history, an announcement's sender and readers. The address comes
 * from the members the app already holds, so no request is made. Plain text for someone no longer in the club's list
 * and while rows are being chosen (`plain`: a row being chosen holds no link, Plan BN). A press does not reach the
 * row or card around it, which may open something else.
 */
export function MemberLink({ memberId, children, className = '', plain = false, testId = 'member-link' }: { memberId: string | number | null | undefined; children: ReactNode; className?: string; plain?: boolean; testId?: string }) {
  const href = useProfileHref()(memberId);
  if (!href || plain) return <span className={className}>{children}</span>;
  return (
    <Link
      to={href}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      className={`${className} rounded hover:text-brand-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:hover:text-brand-300 dark:focus-visible:ring-brand-400`}
      data-testid={testId}
    >
      {children}
    </Link>
  );
}
