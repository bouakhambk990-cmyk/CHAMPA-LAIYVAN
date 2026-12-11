import { Download, MonitorSmartphone, Share, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="ຕິດຕັ້ງເປັນແອັບລົງອຸປະກອນ (Android / iOS / PC)"
        className={`btn-tactile inline-flex items-center justify-center gap-1.5 font-medium rounded-full whitespace-nowrap shrink-0 cursor-pointer ${
          compact
            ? 'px-3 py-2 min-h-[44px] text-xs bg-amber-50/90 hover:bg-amber-100/90 text-[#B45309] border border-amber-200/80'
            : 'w-full px-3.5 py-2.5 min-h-[44px] text-xs bg-amber-50/90 hover:bg-amber-100/90 text-[#B45309] border border-amber-200/80'
        }`}
      >
        <Download className="w-3.5 h-3.5 text-[#D97706] shrink-0" aria-hidden="true" />
        <span className={compact ? 'hidden sm:inline' : ''}>
          {compact ? 'ຕິດຕັ້ງແອັບ' : 'ຕິດຕັ້ງແອັບ (PWA)'}
        </span>
        {compact && <span className="sm:hidden">ແອັບ</span>}
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/40 backdrop-blur-sm p-2.5 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-[95vw] sm:w-full sm:max-w-md max-h-[88vh] overflow-y-auto overscroll-contain bg-white/88 backdrop-blur-2xl rounded-3xl border border-white/90 p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-amber-50/90 border border-amber-200/80 text-[#D97706] flex items-center justify-center shrink-0">
                  <MonitorSmartphone className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 id="pwa-guide-title" className="text-base font-bold text-[#18181B]">
                    ຕິດຕັ້ງແອັບ ຈຳປາ ລາຍວັນ ລົງອຸປະກອນ
                  </h3>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    ຮອງຮັບ iOS, Android, Windows ແລະ Mac
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="ປິດ"
                className="btn-tactile min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-white/75 border border-white/90 text-[#4B5563] hover:text-[#18181B] hover:bg-white cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {isIOS ? (
              <div className="bg-white/65 border border-white/85 rounded-2xl p-4 space-y-2.5 text-sm text-[#1F2937]">
                <div className="font-semibold text-[#18181B]">ສຳລັບ iPhone / iPad (Safari):</div>
                <p className="flex items-center gap-1.5 text-xs text-[#4B5563]">
                  <span>1. ກົດປຸ່ມ</span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-white border border-zinc-200/80 rounded-md font-medium text-[#18181B]">
                    <Share className="w-3.5 h-3.5 text-[#D97706]" aria-hidden="true" /> ແຊຣ໌ (Share)
                  </span>
                  <span>ຢູ່ແຖບລຸ່ມຂອງ Safari.</span>
                </p>
                <p className="text-xs text-[#4B5563]">
                  2. ເລື່ອນລົງແລ້ວກົດ <strong className="text-[#18181B]">ເພີ່ມໃສ່ໜ້າຈໍຫຼັກ (Add to Home Screen)</strong>.
                </p>
                <p className="text-xs text-[#4B5563]">
                  3. ກົດ <strong className="text-[#18181B]">ເພີ່ມ (Add)</strong> ເພື່ອເປີດໃຊ້ງານເປັນແອັບເຕັມຈໍ.
                </p>
              </div>
            ) : (
              <div className="bg-white/65 border border-white/85 rounded-2xl p-4 space-y-2.5 text-xs text-[#4B5563]">
                <div>
                  <span className="font-semibold text-[#18181B]">Android (Chrome / Edge):</span>{' '}
                  ເປີດຜ່ານລິ້ງແອັບໂດຍກົງ (ນອກກອບຕົວຢ່າງ) ແລ້ວກົດເມນູ <strong className="text-[#18181B]">⋮ &gt; ຕິດຕັ້ງແອັບ (Install App)</strong>.
                </div>
                <div>
                  <span className="font-semibold text-[#18181B]">ຄອມພິວເຕີ (Chrome / Edge):</span>{' '}
                  ກົດໄອຄອນ <strong className="text-[#18181B]">ຕິດຕັ້ງ</strong> ຢູ່ດ້ານຂວາຂອງແຖບທີ່ຢູ່ເວັບ (Address Bar) ເພື່ອຕິດຕັ້ງເປັນໂປຣແກຣມເທິງ Desktop.
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="btn-tactile w-full min-h-[44px] px-4 py-2.5 text-sm font-medium bg-[#18181B] hover:bg-[#27272A] text-white rounded-full cursor-pointer"
            >
              ເຂົ້າໃຈແລ້ວ
            </button>
          </div>
        </div>
      )}
    </>
  );
}
