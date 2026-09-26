import { Mail, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { publicPaths } from '../../routes/paths';
import { CLUB_EMAIL, SocialButtons } from './SocialLinks';

export const CLUB = {
  name: 'HBAC',
  fullName: 'HUST Business Analytics Club',
  tagline: 'Data speak, we listen',
  email: CLUB_EMAIL,
  address: 'Đại học Bách khoa Hà Nội, số 1 Đại Cồ Việt, Hai Bà Trưng, Hà Nội',
} as const;

export function PublicFooter() {
  return (
    <footer id="contact" className="border-t border-slate-200 bg-slate-50 dark:border-navy-800 dark:bg-navy-950">
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-12 md:grid-cols-3 md:px-6">
        <div>
          <div className="flex items-center gap-2.5">
            <img src="/logo/ava.webp" alt="" width={40} height={40} loading="lazy" decoding="async" className="h-10 w-10 rounded-full dark:hidden" />
            <img src="/logo/ava-white.webp" alt="" width={40} height={40} loading="lazy" decoding="async" className="hidden h-10 w-10 rounded-full dark:block" />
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
              <a href={`mailto:${CLUB.email}`} className="-my-1 inline-block break-all py-1 hover:text-brand-600 dark:hover:text-brand-400">
                {CLUB.email}
              </a>
            </li>
            <li className="flex items-start gap-2">
              <MapPin size={15} className="mt-0.5 shrink-0 text-brand-500" />
              <span>{CLUB.address}</span>
            </li>
          </ul>
          <div className="mt-4">
            <SocialButtons variant="light" testIdPrefix="footer" />
          </div>
        </div>

        <div>
          <p className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-400">Liên kết</p>
          <ul className="text-sm text-slate-600 dark:text-slate-300">
            <li><Link to={publicPaths.news} className="inline-block py-1 hover:text-brand-600 dark:hover:text-brand-400">Tin tức</Link></li>
            <li><Link to={publicPaths.competition} className="inline-block py-1 hover:text-brand-600 dark:hover:text-brand-400">Cuộc thi HBAAC</Link></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-slate-200 px-4 py-4 text-center text-xs text-slate-400 dark:border-navy-800">
        © {new Date().getFullYear()} {CLUB.fullName}
      </div>
    </footer>
  );
}
