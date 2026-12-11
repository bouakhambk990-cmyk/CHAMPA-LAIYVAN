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
    'bg-amber-50/90 text-[#D97706] border-amber-200/80 shadow-[0_6px_14px_-8px_rgba(217,119,6,0.28),inset_0_1px_0_rgba(255,255,255,0.95)]',
  blue:
    'bg-sky-50/90 text-[#0284C7] border-sky-200/80 shadow-[0_6px_14px_-8px_rgba(2,132,199,0.24),inset_0_1px_0_rgba(255,255,255,0.95)]',
  emerald:
    'bg-emerald-50/90 text-[#059669] border-emerald-200/80 shadow-[0_6px_14px_-8px_rgba(5,150,105,0.24),inset_0_1px_0_rgba(255,255,255,0.95)]',
  red:
    'bg-red-50/90 text-[#DC2626] border-red-200/80 shadow-[0_6px_14px_-8px_rgba(220,38,38,0.24),inset_0_1px_0_rgba(255,255,255,0.95)]',
  orange:
    'bg-orange-50/90 text-[#EA580C] border-orange-200/80 shadow-[0_6px_14px_-8px_rgba(234,88,12,0.24),inset_0_1px_0_rgba(255,255,255,0.95)]',
  zinc:
    'bg-white/85 text-[#4B5563] border-white/90 shadow-[0_6px_14px_-8px_rgba(24,24,27,0.12),inset_0_1px_0_rgba(255,255,255,0.98)]',
  dark:
    'bg-[#18181B] text-[#F59E0B] border-zinc-700/60 shadow-[0_8px_18px_-6px_rgba(24,24,27,0.36),inset_0_1px_0_rgba(255,255,255,0.18)]',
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
      className={`inline-flex items-center justify-center shrink-0 border transition-transform duration-200 print:bg-none print:shadow-none print:border-zinc-300 ${s.box} ${ROUNDED_CLASSES[rounded]} ${TONE_CLASSES[tone]} ${className}`}
      aria-hidden="true"
    >
      <Icon className={`${s.icon} ${iconClassName}`} strokeWidth={strokeWidth} />
    </span>
  );
}
