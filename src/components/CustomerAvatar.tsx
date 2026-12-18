import { ZoomIn } from 'lucide-react';

interface CustomerAvatarProps {
  src?: string;
  name: string;
  size?: 'sm' | 'md' | 'lg';
  onClick?: () => void;
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-10 h-10 rounded-xl text-sm',
  md: 'w-12 h-12 rounded-2xl text-base',
  lg: 'w-14 h-14 sm:w-16 sm:h-16 rounded-2xl text-lg',
};

function getInitialChar(name: string): string {
  const trimmed = (name || '').trim();
  if (!trimmed) return '?';
  return Array.from(trimmed)[0]?.toUpperCase() || '?';
}

export function CustomerAvatar({
  src,
  name,
  size = 'md',
  onClick,
  className = '',
}: CustomerAvatarProps) {
  const sizeClass = SIZE_CLASSES[size];

  if (src) {
    if (onClick) {
      return (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClick();
          }}
          title="ກົດເພື່ອຂະຫຍາຍເບິ່ງຮູບເຕັມຈໍ"
          aria-label={`ຂະຫຍາຍຮູບລູກຄ້າ ${name}`}
          className={`group relative overflow-hidden border border-white/90 bg-white shadow-sm shrink-0 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#D97706] ${sizeClass} ${className}`}
        >
          <img
            src={src}
            alt={`ຮູບລູກຄ້າ ${name}`}
            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
          />
          <span
            aria-hidden="true"
            className="absolute inset-0 bg-zinc-950/0 group-hover:bg-zinc-950/30 transition-colors flex items-center justify-center"
          >
            <ZoomIn className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 transition-opacity drop-shadow" />
          </span>
        </button>
      );
    }

    return (
      <div
        className={`relative overflow-hidden border border-white/90 bg-white shadow-sm shrink-0 ${sizeClass} ${className}`}
      >
        <img
          src={src}
          alt={`ຮູບລູກຄ້າ ${name}`}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`flex items-center justify-center font-bold text-[#B45309] bg-gradient-to-br from-amber-100 via-orange-50 to-amber-200/80 border border-amber-200/80 shadow-2xs shrink-0 select-none ${sizeClass} ${className}`}
    >
      {getInitialChar(name)}
    </div>
  );
}
