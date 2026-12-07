import { useState } from 'react';

interface ChampaLogoProps {
  size?: number;
  className?: string;
}

export const CHAMPA_LOGO_SRC =
  '/assets/aistudio/476315139_1153929753105264_3349096019411939827_n_a5cdbee6.jpg';

export function ChampaLogo({ size = 40, className = '' }: ChampaLogoProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <div
      style={{ width: size, height: size }}
      className={`rounded-xl bg-white border border-amber-300/70 shadow-xs overflow-hidden flex items-center justify-center shrink-0 ${className}`}
    >
      {!imgError ? (
        <img
          src={CHAMPA_LOGO_SRC}
          alt="ໂລໂກ້ ຈຳປາ ລາຍວັນ"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-contain p-0.5"
        />
      ) : (
        <span className="text-xs font-bold text-zinc-900 tracking-tight">ຈປ</span>
      )}
    </div>
  );
}
