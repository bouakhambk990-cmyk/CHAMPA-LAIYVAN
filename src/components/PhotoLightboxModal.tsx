import { X } from 'lucide-react';
import { useEffect } from 'react';

interface PhotoLightboxModalProps {
  src: string | null;
  customerName?: string;
  subtitle?: string;
  onClose: () => void;
}

export function PhotoLightboxModal({
  src,
  customerName,
  subtitle,
  onClose,
}: PhotoLightboxModalProps) {
  useEffect(() => {
    if (!src) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [src, onClose]);

  if (!src) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={customerName ? `ຮູບລູກຄ້າ: ${customerName}` : 'ເບິ່ງຮູບລູກຄ້າເຕັມຈໍ'}
      onClick={onClose}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-zinc-950/80 backdrop-blur-md p-4 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-2xl flex flex-col items-center gap-3"
      >
        <div className="w-full flex items-center justify-between gap-3 px-1">
          <div className="min-w-0">
            {customerName && (
              <div className="text-sm sm:text-base font-bold text-white truncate">
                {customerName}
              </div>
            )}
            {subtitle && (
              <div className="text-xs text-zinc-300 font-num tabular-nums truncate">
                {subtitle}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ປິດຮູບເຕັມຈໍ"
            className="btn-tactile min-w-[44px] min-h-[44px] rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="w-full rounded-3xl overflow-hidden bg-zinc-900/90 border border-white/20 shadow-2xl flex items-center justify-center">
          <img
            src={src}
            alt={customerName ? `ຮູບລູກຄ້າ ${customerName}` : 'ຮູບລູກຄ້າ'}
            className="max-h-[78vh] w-auto max-w-full object-contain select-none"
          />
        </div>
      </div>
    </div>
  );
}
