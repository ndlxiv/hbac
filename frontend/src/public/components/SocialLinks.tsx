import { Facebook } from 'lucide-react';

/** The club's real community links. Edited here only. */
export const SOCIAL = {
  facebook: { href: 'https://www.facebook.com/hbac.bkhn', label: 'Fanpage HBAC', handle: 'facebook.com/hbac.bkhn' },
  discord: { href: 'https://discord.gg/jRRy5eHskw', label: 'Discord HBAC', handle: 'discord.gg/jRRy5eHskw' },
} as const;

/** Discord's mark. lucide ships no brand icons for it, so it is inlined. */
export function DiscordIcon({ size = 16, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
      <path d="M20.32 4.37A19.8 19.8 0 0 0 15.43 2.85a.07.07 0 0 0-.08.04c-.21.38-.44.87-.61 1.25a18.3 18.3 0 0 0-5.49 0 12.6 12.6 0 0 0-.62-1.25.08.08 0 0 0-.08-.04 19.7 19.7 0 0 0-4.89 1.52.07.07 0 0 0-.03.03C.53 9.05-.32 13.58.1 18.06a.08.08 0 0 0 .03.06 19.9 19.9 0 0 0 6 3.03.08.08 0 0 0 .08-.03c.46-.63.87-1.3 1.23-1.99a.08.08 0 0 0-.04-.1 13.1 13.1 0 0 1-1.87-.9.08.08 0 0 1-.01-.13c.13-.09.25-.19.37-.29a.07.07 0 0 1 .08-.01c3.93 1.79 8.18 1.79 12.06 0a.07.07 0 0 1 .08.01c.12.1.25.2.37.29a.08.08 0 0 1-.01.13c-.6.35-1.22.65-1.87.9a.08.08 0 0 0-.04.1c.36.7.78 1.36 1.23 1.99a.08.08 0 0 0 .08.03 19.8 19.8 0 0 0 6-3.03.08.08 0 0 0 .03-.06c.5-5.18-.84-9.67-3.55-13.66a.06.06 0 0 0-.03-.03ZM8.02 15.33c-1.18 0-2.16-1.09-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.33-.96 2.42-2.16 2.42Zm7.97 0c-1.18 0-2.15-1.09-2.15-2.42 0-1.33.95-2.42 2.15-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.33-.95 2.42-2.16 2.42Z" />
    </svg>
  );
}

const external = { target: '_blank', rel: 'noreferrer noopener' } as const;

/** Two icon-only buttons, for dark hero backgrounds. The name lives in aria-label and title. */
export function SocialButtons() {
  const icon =
    'inline-flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-white ring-1 ring-white/20 transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60';
  return (
    <div className="flex flex-wrap gap-2">
      <a
        href={SOCIAL.facebook.href}
        {...external}
        aria-label={SOCIAL.facebook.label}
        title={SOCIAL.facebook.label}
        className={icon}
        data-testid="social-facebook"
      >
        <Facebook size={20} />
      </a>
      <a
        href={SOCIAL.discord.href}
        {...external}
        aria-label={SOCIAL.discord.label}
        title={SOCIAL.discord.label}
        className={icon}
        data-testid="social-discord"
      >
        <DiscordIcon size={20} />
      </a>
    </div>
  );
}

export { external as externalLinkProps };
