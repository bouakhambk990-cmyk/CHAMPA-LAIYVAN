import type { LucideIcon } from 'lucide-react';

export type TactileIconTone =
  | 'amber'
  | 'blue'
  | 'emerald'
  | 'red'
  | 'orange'
  | 'zinc'
  | 'dark';

export type TactileIconSize = 'xs' | 'sm' | 'md' | 'lg';
export type TactileIconRounded = 'lg' | 'xl' | '2xl' | 'full';

interface TactileIconBadgeProps {
  icon: LucideIcon;
  tone?: TactileIconTone;
  size?: TactileIconSize;
  rounded?: TactileIconRounded;
  className?: string;
  iconClassName?: string;
  strokeWidth?: number;
}

const TONE_CLASSES: Record<TactileIconTone, string> = {
  amber:
    'bg-gradient-to-br from-amber-300/45 via-amber-400/25 to-amber-500/35 text-amber-800 border-white/75 border-t-white/95 border-l-white/95 shadow-[0_6px_14px_-5px_rgba(217,119,6,0.34),inset_0_1.5px_1px_rgba(255,255,255,0.92)]',
  blue:
    'bg-gradient-to-br from-sky-300/45 via-blue-400/25 to-indigo-400/30 text-blue-700 border-white/75 border-t-white/95 border-l-white/95 shadow-[0_6px_14px_-5px_rgba(37,99,235,0.28),inset_0_1.5px_1px_rgba(255,255,255,0.92)]',
  emerald:
    'bg-gradient-to-br from-emerald-300/45 via-teal-400/25 to-emerald-500/30 text-emerald-700 border-white/75 border-t-white/95 border-l-white/95 shadow-[0_6px_14px_-5px_rgba(16,185,129,0.3),inset_0_1.5px_1px_rgba(255,255,255,0.92)]',
  red:
    'bg-gradient-to-br from-rose-300/45 via-red-400/25 to-rose-500/30 text-red-700 border-white/75 border-t-white/95 border-l-white/95 shadow-[0_6px_14px_-5px_rgba(220,38,38,0.28),inset_0_1.5px_1px_rgba(255,255,255,0.92)]',
  orange:
    'bg-gradient-to-br from-orange-300/45 via-amber-400/25 to-orange-500/30 text-orange-700 border-white/75 border-t-white/95 border-l-white/95 shadow-[0_6px_14px_-5px_rgba(234,88,12,0.3),inset_0_1.5px_1px_rgba(255,255,255,0.92)]',
  zinc:
    'bg-gradient-to-br from-white/85 via-slate-100/80 to-zinc-200/70 text-zinc-700 border-white/75 border-t-white/95 border-l-white/95 shadow-[0_6px_14px_-5px_rgba(15,23,42,0.16),inset_0_1.5px_1px_rgba(255,255,255,0.95)]',
  dark:
    'bg-gradient-to-br from-zinc-800 via-zinc-900 to-zinc-950 text-amber-300 border-white/20 border-t-white/35 border-l-white/30 shadow-[0_8px_16px_-6px_rgba(15,23,42,0.42),inset_0_1px_1px_rgba(255,255,255,0.24)]',
};

const SIZE_CLASSES: Record<TactileIconSize, { box: string; icon: string }> = {
  xs: { box: 'w-6 h-6', icon: 'w-3.5 h-3.5' },
  sm: { box: 'w-8 h-8', icon: 'w-4 h-4' },
  md: { box: 'w-10 h-10', icon: 'w-5 h-5' },
  lg: { box: 'w-12 h-12', icon: 'w-6 h-6' },
};

const ROUNDED_CLASSES: Record<TactileIconRounded, string> = {
  lg: 'rounded-lg',
  xl: 'rounded-xl',
  '2xl': 'rounded-2xl',
  full: 'rounded-full',
};

export function TactileIconBadge({
  icon: Icon,
  tone = 'amber',
  size = 'sm',
  rounded = 'xl',
  className = '',
  iconClassName = '',
  strokeWidth = 1.9,
}: TactileIconBadgeProps) {
  const s = SIZE_CLASSES[size];
  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 border backdrop-blur-md transition-transform duration-200 print:bg-none print:shadow-none print:border-zinc-300 ${s.box} ${ROUNDED_CLASSES[rounded]} ${TONE_CLASSES[tone]} ${className}`}
      aria-hidden="true"
    >
      <Icon className={`${s.icon} ${iconClassName}`} strokeWidth={strokeWidth} />
    </span>
  );
}
