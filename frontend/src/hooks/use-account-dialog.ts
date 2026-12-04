import { useLocation, useNavigate, type To } from 'react-router-dom';
import { assertCurrentTarget, withAccountDialog, type SettingsTarget } from '../pages/settings/account-dialog';

/** How many history entries the open dialog stands on, so closing it goes back past all of them. */
export interface AccountDialogState {
  acct?: number;
  /** A service of Kết nối was opened from its list: the way back is one step of history. */
  conn?: number;
}

/**
 * Opens the Cài đặt dialog over the current screen (Plans BI, BY): a link or a call that adds
 * `?settings=<key>` to the address, so Back closes it again.
 */
export function useAccountDialog() {
  const location = useLocation();
  const navigate = useNavigate();
  const link = (target: SettingsTarget): { to: To; state: unknown } => ({
    to: { pathname: location.pathname, search: withAccountDialog(location.search, assertCurrentTarget(target)) },
    state: { ...((location.state as object | null) ?? {}), acct: 1 },
  });
  const open = (target?: SettingsTarget) => {
    // A phone opens on the list of sections, a computer on Hồ sơ.
    const l = link(target ?? { section: window.matchMedia('(min-width: 1024px)').matches ? 'profile' : 'menu' });
    navigate(l.to, { state: l.state });
  };
  return { link, open };
}
