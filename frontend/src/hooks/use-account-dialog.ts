import { useLocation, useNavigate, type To } from 'react-router-dom';
import { withAccountDialog, type AccountSectionKey } from '../pages/settings/account-dialog';

/** How many history entries the open dialog stands on, so closing it goes back past all of them. */
export interface AccountDialogState {
  acct?: number;
}

/**
 * Opens the account settings dialog over the current screen (Plan BI): a link or a call that adds
 * `?settings=<key>` to the address, so Back closes it again.
 */
export function useAccountDialog() {
  const location = useLocation();
  const navigate = useNavigate();
  const link = (key: AccountSectionKey | 'menu'): { to: To; state: unknown } => ({
    to: { pathname: location.pathname, search: withAccountDialog(location.search, key) },
    state: { ...((location.state as object | null) ?? {}), acct: 1 },
  });
  const open = (key?: AccountSectionKey) => {
    // A phone opens on the list of sections, a computer on Hồ sơ.
    const l = link(key ?? (window.matchMedia('(min-width: 1024px)').matches ? 'profile' : 'menu'));
    navigate(l.to, { state: l.state });
  };
  return { link, open };
}
