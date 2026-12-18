export const MAX_CUSTOMER_PHOTO_DIMENSION = 800;
export const DEFAULT_CUSTOMER_PHOTO_QUALITY = 0.75;
export const MAX_CUSTOMER_PHOTO_DATA_URL_LENGTH = 220_000;
export const FIRESTORE_CUSTOMER_PHOTO_MAX_LENGTH = 250_000;
export const ACCEPTED_PHOTO_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

export interface CompressedPhotoResult {
  dataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
  qualityUsed: number;
}

export function isValidCustomerPhotoDataUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (trimmed.length < 30 || trimmed.length > FIRESTORE_CUSTOMER_PHOTO_MAX_LENGTH) {
    return false;
  }
  return (
    trimmed.startsWith('data:image/jpeg;base64,') ||
    trimmed.startsWith('data:image/png;base64,') ||
    trimmed.startsWith('data:image/webp;base64,')
  );
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const base64Len = dataUrl.length - (commaIdx + 1);
  return Math.round((base64Len * 3) / 4);
}

export function formatPhotoSizeKb(dataUrl: string): string {
  const kb = Math.max(1, Math.round(estimateDataUrlBytes(dataUrl) / 1024));
  return `${kb} KB`;
}

export function loadImageFromSrc(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('ບໍ່ສາມາດອ່ານໄຟລ໌ຮູບພາບໄດ້'));
      }
    };
    reader.onerror = () => reject(new Error('ເກີດຂໍ້ຜິດພາດໃນການອ່ານໄຟລ໌ຮູບພາບ'));
    reader.readAsDataURL(file);
  });
}

async function decodeImageFile(file: File): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to FileReader + HTMLImageElement below
    }
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImageFromSrc(rawDataUrl);
  if (!img || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
    throw new Error('ໄຟລ໌ຮູບພາບບໍ່ຖືກຕ້ອງ ຫຼື ເສຍຫາຍ');
  }
  return {
    source: img,
    width: img.naturalWidth,
    height: img.naturalHeight,
    cleanup: () => {},
  };
}

function renderCompressedCanvas(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  maxDimension: number,
  quality: number
): { dataUrl: string; width: number; height: number } {
  const longestSide = Math.max(srcWidth, srcHeight);
  const scale = longestSide > maxDimension ? maxDimension / longestSide : 1;
  const targetWidth = Math.max(1, Math.round(srcWidth * scale));
  const targetHeight = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('ບຣາວເຊີບໍ່ຮອງຮັບການບີບອັດຮູບພາບ');
  }

  // White backdrop so transparent PNG/WEBP exports cleanly as JPEG
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, targetWidth, targetHeight);

  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  return { dataUrl, width: targetWidth, height: targetHeight };
}

export async function compressCustomerPhotoFile(
  file: File,
  options?: {
    maxDimension?: number;
    quality?: number;
    maxDataUrlLength?: number;
  }
): Promise<CompressedPhotoResult> {
  const mime = (file.type || '').toLowerCase();
  const extMatch = /\.(jpe?g|png|webp)$/i.test(file.name || '');
  if (!ACCEPTED_PHOTO_MIME_TYPES.includes(mime) && !extMatch) {
    throw new Error('ຮອງຮັບສະເພາະໄຟລ໌ຮູບພາບ JPG, PNG ຫຼື WEBP ເທົ່ານັ້ນ');
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error('ຂະໜາດໄຟລ໌ຕົ້ນສະບັບໃຫຍ່ເກີນ 20MB — ກະລຸນາເລືອກຮູບອື່ນ');
  }

  const maxDimension = options?.maxDimension ?? MAX_CUSTOMER_PHOTO_DIMENSION;
  const initialQuality = options?.quality ?? DEFAULT_CUSTOMER_PHOTO_QUALITY;
  const maxDataUrlLength = options?.maxDataUrlLength ?? MAX_CUSTOMER_PHOTO_DATA_URL_LENGTH;

  const decoded = await decodeImageFile(file);
  try {
    const attempts: Array<{ dim: number; q: number }> = [
      { dim: maxDimension, q: initialQuality },
      { dim: maxDimension, q: 0.65 },
      { dim: maxDimension, q: 0.55 },
      { dim: 640, q: 0.65 },
      { dim: 520, q: 0.55 },
      { dim: 420, q: 0.5 },
    ];

    let best: { dataUrl: string; width: number; height: number; q: number } | null = null;

    for (const attempt of attempts) {
      const rendered = renderCompressedCanvas(
        decoded.source,
        decoded.width,
        decoded.height,
        attempt.dim,
        attempt.q
      );
      best = { ...rendered, q: attempt.q };
      if (rendered.dataUrl.length <= maxDataUrlLength) {
        break;
      }
    }

    if (!best || !isValidCustomerPhotoDataUrl(best.dataUrl)) {
      throw new Error('ບໍ່ສາມາດບີບອັດຮູບພາບໃຫ້ຢູ່ໃນຂະໜາດທີ່ກຳນົດໄດ້');
    }

    return {
      dataUrl: best.dataUrl,
      width: best.width,
      height: best.height,
      sizeBytes: estimateDataUrlBytes(best.dataUrl),
      qualityUsed: best.q,
    };
  } finally {
    decoded.cleanup();
  }
}

/**
 * Draws a center-cropped rounded portrait onto a 2D export canvas with crisp border.
 */
export function drawCustomerPhotoOnCanvas(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  size: number,
  radius = 18
): void {
  if (!img || img.naturalWidth <= 0 || img.naturalHeight <= 0) return;

  ctx.save();
  ctx.shadowColor = 'rgba(24, 24, 27, 0.14)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, radius);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, radius);
  ctx.clip();

  const srcW = img.naturalWidth;
  const srcH = img.naturalHeight;
  const srcRatio = srcW / srcH;
  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;

  if (srcRatio > 1) {
    sw = srcH;
    sx = (srcW - sw) / 2;
  } else if (srcRatio < 1) {
    sh = srcW;
    sy = (srcH - sh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, x, y, size, size);
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = 'rgba(217, 119, 6, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, radius);
  ctx.stroke();
  ctx.restore();
}
