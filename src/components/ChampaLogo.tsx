import { useState } from 'react';

interface ChampaLogoProps {
  size?: number;
  className?: string;
}

export const CHAMPA_LOGO_SRC =
  '/assets/aistudio/476315139_1153929753105264_3349096019411939827_n_a5cdbee6.jpg';

export function loadChampaLogoImage(): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = CHAMPA_LOGO_SRC;
  });
}

export function drawChampaLogoOnCanvas(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  size: number
) {
  ctx.save();
  const radius = Math.max(8, Math.round(size * 0.28));

  // Soft pastel amber-sky glow behind the medallion
  const glowGrad = ctx.createRadialGradient(
    x + size / 2,
    y + size / 2,
    size * 0.12,
    x + size / 2,
    y + size / 2,
    size * 0.78
  );
  glowGrad.addColorStop(0, 'rgba(217, 119, 6, 0.22)');
  glowGrad.addColorStop(0.65, 'rgba(56, 189, 248, 0.10)');
  glowGrad.addColorStop(1, 'rgba(217, 119, 6, 0)');
  ctx.fillStyle = glowGrad;
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size * 0.78, 0, Math.PI * 2);
  ctx.fill();

  const traceMedallion = (inset = 0) => {
    const bx = x + inset;
    const by = y + inset;
    const bSize = size - inset * 2;
    const r = Math.max(4, radius - inset);
    ctx.beginPath();
    ctx.roundRect(bx, by, bSize, bSize, r);
  };

  // Soft shadow + frosted white glass base
  ctx.save();
  ctx.shadowColor = 'rgba(24, 24, 27, 0.14)';
  ctx.shadowBlur = Math.max(10, Math.round(size * 0.24));
  ctx.shadowOffsetY = Math.max(4, Math.round(size * 0.09));
  traceMedallion(0);
  const glassGrad = ctx.createLinearGradient(x, y, x + size, y + size);
  glassGrad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
  glassGrad.addColorStop(1, 'rgba(248, 250, 252, 0.90)');
  ctx.fillStyle = glassGrad;
  ctx.fill();
  ctx.restore();

  // Outer warm gold rim
  traceMedallion(0.5);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(217, 119, 6, 0.42)';
  ctx.stroke();

  // Top-left crisp inner highlight rim
  traceMedallion(1.5);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.stroke();

  if (img && img.complete && img.naturalWidth > 0) {
    traceMedallion(3);
    ctx.clip();
    const pad = Math.max(4, Math.round(size * 0.1));
    const drawArea = size - pad * 2;
    const scale = Math.min(drawArea / img.naturalWidth, drawArea / img.naturalHeight);
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;
    const drawX = x + (size - drawW) / 2;
    const drawY = y + (size - drawH) / 2;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
  } else {
    ctx.fillStyle = '#18181B';
    ctx.font = `bold ${Math.round(size * 0.34)}px Phetsarath, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ຈປ', x + size / 2, y + size / 2);
  }
  ctx.restore();
}

export function ChampaLogo({ size = 40, className = '' }: ChampaLogoProps) {
  const [imgError, setImgError] = useState(false);
  const roundedClass = size >= 36 ? 'rounded-2xl' : 'rounded-xl';
  const innerPadClass = size >= 48 ? 'p-1.5' : 'p-1';

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
    >
      {/* Soft pastel ambient glow behind medallion */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute -inset-1 ${roundedClass} bg-gradient-to-br from-amber-300/35 via-sky-200/30 to-rose-200/30 blur-md opacity-85 print:hidden`}
      />

      {/* Frosted Pastel Glass Medallion */}
      <div
        className={`relative w-full h-full ${roundedClass} bg-white/85 backdrop-blur-xl border border-white/90 shadow-[0_10px_22px_-10px_rgba(24,24,27,0.16),0_3px_8px_-3px_rgba(217,119,6,0.14),inset_0_1px_0_rgba(255,255,255,0.98)] overflow-hidden flex items-center justify-center print:shadow-none print:bg-white print:border-zinc-300`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/60 to-transparent print:hidden"
        />
        {!imgError ? (
          <img
            src={CHAMPA_LOGO_SRC}
            alt="ໂລໂກ້ ຈຳປາ ລາຍວັນ"
            crossOrigin="anonymous"
            loading="eager"
            decoding="sync"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className={`relative w-full h-full object-contain ${innerPadClass}`}
          />
        ) : (
          <span className="relative text-xs font-bold text-[#18181B] tracking-tight">ຈປ</span>
        )}
      </div>
    </div>
  );
}
