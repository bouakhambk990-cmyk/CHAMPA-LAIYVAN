import {
  AlertCircle,
  Camera,
  ImagePlus,
  Loader2,
  RefreshCw,
  Trash2,
  UserRound,
  ZoomIn,
} from 'lucide-react';
import { ChangeEvent, useRef, useState } from 'react';
import {
  compressCustomerPhotoFile,
  formatPhotoSizeKb,
} from '../utils/imageCompression';
import { PhotoLightboxModal } from './PhotoLightboxModal';

interface CustomerPhotoPickerProps {
  value?: string;
  customerName?: string;
  onChange: (nextPhoto: string | undefined) => void;
  disabled?: boolean;
  compact?: boolean;
}

export function CustomerPhotoPicker({
  value,
  customerName,
  onChange,
  disabled = false,
  compact = false,
}: CustomerPhotoPickerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [isCompressing, setIsCompressing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const handleFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input value so selecting the same file again still triggers onChange
    e.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    setIsCompressing(true);
    try {
      const compressed = await compressCustomerPhotoFile(file);
      onChange(compressed.dataUrl);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ບໍ່ສາມາດໂຫຼດ ຫຼື ບີບອັດຮູບພາບໄດ້'
      );
    } finally {
      setIsCompressing(false);
    }
  };

  const handleRemove = () => {
    if (disabled || isCompressing) return;
    setErrorMsg(null);
    onChange(undefined);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-medium text-[#4B5563]">
          ຮູບລູກຄ້າໃນສັນຍາ (ບໍ່ບັງຄັບ)
        </label>
        {value && (
          <span className="text-[11px] font-num tabular-nums font-medium text-[#047857]">
            ບີບອັດແລ້ວ · {formatPhotoSizeKb(value)}
          </span>
        )}
      </div>

      {/* Hidden inputs: gallery picker (JPG/PNG/WEBP) + camera capture */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileSelected}
        className="hidden"
        disabled={disabled || isCompressing}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileSelected}
        className="hidden"
        disabled={disabled || isCompressing}
      />

      <div
        className={`rounded-2xl bg-white/70 border border-white/90 ${
          compact ? 'p-3' : 'p-3.5'
        } flex flex-col sm:flex-row sm:items-center gap-3.5 shadow-2xs`}
      >
        {/* Rounded Portrait Preview Frame */}
        <div className="flex items-center gap-3 shrink-0">
          {value ? (
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              title="ກົດເພື່ອຂະຫຍາຍເບິ່ງຮູບ"
              aria-label="ຂະຫຍາຍຮູບຕົວຢ່າງລູກຄ້າ"
              className={`group relative ${
                compact ? 'w-16 h-16' : 'w-20 h-20'
              } rounded-2xl overflow-hidden border-2 border-amber-300/80 bg-white shadow-sm cursor-pointer shrink-0 focus:outline-none focus:ring-2 focus:ring-[#D97706]`}
            >
              <img
                src={value}
                alt="ພາບຕົວຢ່າງຮູບລູກຄ້າ"
                className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
              />
              <span
                aria-hidden="true"
                className="absolute inset-0 bg-zinc-950/0 group-hover:bg-zinc-950/35 transition-colors flex items-center justify-center"
              >
                <ZoomIn className="w-5 h-5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
              </span>
            </button>
          ) : (
            <div
              className={`${
                compact ? 'w-16 h-16' : 'w-20 h-20'
              } rounded-2xl border border-dashed border-amber-300/90 bg-amber-50/60 flex flex-col items-center justify-center text-[#B45309] shrink-0`}
            >
              {isCompressing ? (
                <Loader2 className="w-5 h-5 animate-spin text-[#D97706]" aria-hidden="true" />
              ) : (
                <UserRound className="w-7 h-7 text-[#D97706]/80" aria-hidden="true" />
              )}
            </div>
          )}

          <div className="sm:hidden min-w-0 flex-1">
            <div className="text-xs font-semibold text-[#18181B]">
              {isCompressing
                ? 'ກຳລັງບີບອັດຮູບ...'
                : value
                  ? 'ແນບຮູບລູກຄ້າແລ້ວ'
                  : 'ຍັງບໍ່ມີຮູບລູກຄ້າ'}
            </div>
            <p className="text-[11px] text-[#6B7280] leading-snug mt-0.5">
              {value
                ? 'ກົດທີ່ຮູບເພື່ອຂະຫຍາຍເບິ່ງເຕັມຈໍ'
                : 'ຮອງຮັບ JPG, PNG, WEBP · ບີບອັດອັດຕະໂນມັດ'}
            </p>
          </div>
        </div>

        {/* Action Buttons & Caption */}
        <div className="flex-1 min-w-0 space-y-2">
          <div className="hidden sm:block">
            <div className="text-xs font-semibold text-[#18181B]">
              {isCompressing
                ? 'ກຳລັງບີບອັດຂະໜາດຮູບພາບ...'
                : value
                  ? 'ແນບຮູບລູກຄ້າແລ້ວ (ກົດທີ່ຮູບເພື່ອຂະຫຍາຍ)'
                  : 'ເພີ່ມຮູບລູກຄ້າເພື່ອຢືນຢັນຕົວຕົນໃນສັນຍາ'}
            </div>
            <p className="text-[11px] text-[#6B7280] mt-0.5">
              ຮອງຮັບ JPG, PNG, WEBP · ປັບຂະໜາດສູງສຸດ 800px ອັດຕະໂນມັດ
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={disabled || isCompressing}
              onClick={() => fileInputRef.current?.click()}
              className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] text-xs font-medium text-[#18181B] bg-white hover:bg-amber-50/80 border border-zinc-200/90 rounded-full whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs"
            >
              {value ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 text-[#D97706] shrink-0" aria-hidden="true" />
                  <span>ປ່ຽນຮູບ</span>
                </>
              ) : (
                <>
                  <ImagePlus className="w-3.5 h-3.5 text-[#D97706] shrink-0" aria-hidden="true" />
                  <span>ເລືອກຮູບລູກຄ້າ</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={disabled || isCompressing}
              onClick={() => cameraInputRef.current?.click()}
              className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] text-xs font-medium text-[#B45309] bg-amber-50/90 hover:bg-amber-100/90 border border-amber-200/80 rounded-full whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Camera className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{value ? 'ຖ່າຍໃໝ່' : 'ຖ່າຍຮູບ'}</span>
            </button>

            {value && (
              <button
                type="button"
                disabled={disabled || isCompressing}
                onClick={handleRemove}
                className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] text-xs font-medium text-[#DC2626] bg-red-50/90 hover:bg-red-100/90 border border-red-200/80 rounded-full whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>ລຶບຮູບ</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 p-2.5 rounded-xl bg-red-50/95 border border-red-200/90 text-xs text-[#DC2626]"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      <PhotoLightboxModal
        src={lightboxOpen && value ? value : null}
        customerName={customerName?.trim() || 'ຮູບລູກຄ້າ'}
        subtitle={value ? `ຂະໜາດ ${formatPhotoSizeKb(value)}` : undefined}
        onClose={() => setLightboxOpen(false)}
      />
    </div>
  );
}
