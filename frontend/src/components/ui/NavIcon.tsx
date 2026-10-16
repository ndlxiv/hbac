import type { LucideIcon } from 'lucide-react';

interface Props {
  icon: LucideIcon;
  size?: number;
  strokeWidth?: number;
  className?: string;
  /** > 0 shows the red notification dot. */
  badge?: number;
}

export function NavIcon({ icon: Icon, size, strokeWidth, className, badge = 0 }: Props) {
  return (
    <span className="relative inline-flex">
      <Icon size={size} strokeWidth={strokeWidth} className={className} />
      {badge > 0 && (
        <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-rose-600 ring-2 ring-white dark:ring-navy-900" />
      )}
    </span>
  );
}
