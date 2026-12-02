import { PERMISSIONS, type Permission } from '@hbac/contract';
import { Lock } from 'lucide-react';
import { Link } from 'react-router-dom';
import * as ui from '../components/ui/styles';
import { useAuth } from '../contexts/auth';
import { paths } from './paths';

/**
 * Client-side permission guard.
 *
 * Convenience, not security: every guarded endpoint is enforced server-side, and a member who types /events gets a
 * 403 from the API regardless. Since Plan CN 6 it says why instead of moving them away without a word: which
 * permission the screen needs and who gives it, with a way back.
 */
export function RequirePermission({ permission, children }: { permission: Permission | Permission[]; children: React.ReactNode }) {
  const { can } = useAuth();
  // Several: any one of them opens the screen (Gửi mail for writers and for approvers who only review).
  const list = Array.isArray(permission) ? permission : [permission];
  if (!list.some((p) => can(p))) return <NoAccess permission={list[0]!} />;
  return <>{children}</>;
}

function NoAccess({ permission }: { permission: Permission }) {
  const label = PERMISSIONS[permission]?.label ?? permission;
  return (
    <div className={`${ui.page.read} py-10`} data-testid="no-access">
      <div className={`${ui.card} flex flex-col items-center gap-3 text-center`}>
        <span aria-hidden className="grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-300"><Lock size={22} /></span>
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Màn này cần quyền "{label}"</h2>
        <p className="max-w-md text-sm text-slate-600 dark:text-slate-300">
          Tài khoản của bạn chưa có quyền này. Nếu bạn cần dùng, nhờ quản trị viên thêm cho bạn một vai trò có quyền "{label}" trong Cài đặt, Vai trò và quyền.
        </p>
        <Link to={paths.portal} className={ui.button.primary}>Về Trang chủ</Link>
      </div>
    </div>
  );
}

/** Current members only: alumni settle old bills but do not start new ones (the server refuses too). */
export function RequireMember({ children }: { children: React.ReactNode }) {
  const { isAlumni } = useAuth();
  if (isAlumni) return (
    <div className={`${ui.page.read} py-10`}>
      <section className={`${ui.card} space-y-3 text-center`} data-testid="alumni-access">
        <h2 className="font-semibold">Màn này dành cho thành viên đang hoạt động</h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">Bạn vẫn có thể vào Trang chủ để xem và thanh toán các khoản còn lại.</p>
        <Link to={paths.portal} className={ui.button.primary}>Về Trang chủ</Link>
      </section>
    </div>
  );
  return <>{children}</>;
}
