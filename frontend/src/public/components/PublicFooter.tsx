import { Facebook, Mail, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { publicPaths } from '../../routes/paths';
import { DiscordIcon, SOCIAL, externalLinkProps } from './SocialLinks';

export const CLUB = {
  name: 'HBAC',
  fullName: 'HUST Business Analytics Club',
  tagline: 'Data speak, we listen',
  email: 'hbac@hust.edu.vn',
  address: 'Đại học Bách khoa Hà Nội, số 1 Đại Cồ Việt, Hai Bà Trưng, Hà Nội',
} as const;

const SOCIAL_ICON =
  'inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white text-slate-500 ring-1 ring-slate-200 transition-colors hover:text-brand-600 hover:ring-brand-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 dark:bg-navy-900 dark:text-slate-300 dark:ring-navy-700 dark:hover:text-brand-300 dark:hover:ring-brand-500/40';

export function PublicFooter() {
  return (
    <footer id="lien-he" className="border-t border-slate-200 bg-slate-50 dark:border-navy-800 dark:bg-navy-950">
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-12 md:grid-cols-3 md:px-6">
        <div>
          <div className="flex items-center gap-2.5">
            <img src="/logo/ava.png" alt="" className="h-10 w-10 rounded-full dark:hidden" />
            <img src="/logo/ava-white.png" alt="" className="hidden h-10 w-10 rounded-full dark:block" />
            <div>
              <p className="text-base font-bold text-slate-800 dark:text-white">{CLUB.name}</p>
              <p className="text-[11px] font-medium text-slate-400">{CLUB.fullName}</p>
            </div>
          </div>
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{CLUB.tagline}</p>
        </div>

        <div>
          <p className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-400">Liên hệ</p>
          <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
            <li className="flex items-start gap-2">
              <Mail size={15} className="mt-0.5 shrink-0 text-brand-500" />
              <a href={`mailto:${CLUB.email}`} className="hover:text-brand-600 dark:hover:text-brand-400">
                {CLUB.email}
              </a>
            </li>
            <li className="flex items-start gap-2">
              <MapPin size={15} className="mt-0.5 shrink-0 text-brand-500" />
              <span>{CLUB.address}</span>
            </li>
          </ul>
          <div className="mt-4 flex gap-2">
            <a
              href={SOCIAL.facebook.href}
              {...externalLinkProps}
              aria-label={SOCIAL.facebook.label}
              title={SOCIAL.facebook.label}
              data-testid="footer-facebook"
              className={SOCIAL_ICON}
            >
              <Facebook size={18} />
            </a>
            <a
              href={SOCIAL.discord.href}
              {...externalLinkProps}
              aria-label={SOCIAL.discord.label}
              title={SOCIAL.discord.label}
              data-testid="footer-discord"
              className={SOCIAL_ICON}
            >
              <DiscordIcon size={18} />
            </a>
          </div>
        </div>

        <div>
          <p className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-400">Liên kết</p>
          <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
            <li><Link to={publicPaths.news} className="hover:text-brand-600 dark:hover:text-brand-400">Tin tức</Link></li>
            <li><Link to={publicPaths.competition} className="hover:text-brand-600 dark:hover:text-brand-400">Cuộc thi HBAAC</Link></li>
            <li><Link to={publicPaths.login} className="hover:text-brand-600 dark:hover:text-brand-400">Đăng nhập hệ thống</Link></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-slate-200 px-4 py-4 text-center text-xs text-slate-400 dark:border-navy-800">
        © {new Date().getFullYear()} {CLUB.fullName}
      </div>
    </footer>
  );
}
