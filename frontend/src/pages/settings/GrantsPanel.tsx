import { TEMP_GRANT_PERMISSION, type TempGrantKind } from '@hbac/contract';
import { LendBody } from '../../components/LendDialog';
import { useAuth } from '../../contexts/auth';

const KINDS: readonly TempGrantKind[] = ['post', 'campaign'];

/**
 * Cài đặt → Cấp tạm (Plan DG C, 29/11/2026; the list is `LendBody` since Plan DI B): a lead lets one member of their
 * Ban write and publish one article, or send one campaign without approval; a holder of members.manage lends to anyone.
 * Each grant ends once used, after TEMP_GRANT_DAYS days unused, or when taken back. Both kinds, with a search and
 * the Đang mở / Gần đây filter; Bài viết and Gửi mail open the same list for their own kind.
 */
export function GrantsPanel() {
  const { can } = useAuth();
  return <LendBody kinds={KINDS.filter((k) => can(TEMP_GRANT_PERMISSION[k]))} withFilter />;
}
