import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/auth';
import { paths } from '../../routes/paths';
import { settingsFromOldAddress } from './account-dialog';
import { visibleGroups } from './settings-sections';

/**
 * /settings was a page until Plan BY; Cài đặt is now the dialog over any screen. Mail already sent
 * and links already shared still say /settings?tab=…: they open it over Cá nhân, at that section.
 */
export function SettingsRedirect() {
  const { can } = useAuth();
  const { search } = useLocation();
  const first = visibleGroups(can)[0]?.sections[0]?.key ?? 'profile';
  const wide = window.matchMedia('(min-width: 1024px)').matches;
  return <Navigate to={`${paths.portal}${settingsFromOldAddress(search, first, wide)}`} replace />;
}
