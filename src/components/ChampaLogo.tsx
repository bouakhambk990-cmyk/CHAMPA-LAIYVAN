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
  const radius = Math.round(size * 0.22);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + size - radius, y);
  ctx.quadraticCurveTo(x + size, y, x + size, y + radius);
  ctx.lineTo(x + size, y + size - radius);
  ctx.quadraticCurveTo(x + size, y + size, x + size - radius, y + size);
  ctx.lineTo(x + radius, y + size);
  ctx.quadraticCurveTo(x, y + size, x, y + size - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();

  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#FCD34D';
  ctx.stroke();

  if (img && img.complete && img.naturalWidth > 0) {
    ctx.clip();
    const pad = Math.max(3, Math.round(size * 0.06));
    const drawArea = size - pad * 2;
    const scale = Math.min(drawArea / img.naturalWidth, drawArea / img.naturalHeight);
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;
    const drawX = x + (size - drawW) / 2;
    const drawY = y + (size - drawH) / 2;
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

  return (
    <div
      style={{ width: size, height: size }}
      className={`rounded-xl bg-white border border-amber-300/70 shadow-xs overflow-hidden flex items-center justify-center shrink-0 ${className}`}
    >
      {!imgError ? (
        <img
          src={CHAMPA_LOGO_SRC}
          alt="ໂລໂກ້ ຈຳປາ ລາຍວັນ"
          crossOrigin="anonymous"
          loading="eager"
          decoding="sync"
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
