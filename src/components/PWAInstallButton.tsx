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
        className={`btn-tactile inline-flex items-center justify-center gap-1.5 font-medium rounded-xl whitespace-nowrap shrink-0 cursor-pointer ${
          compact
            ? 'px-2.5 py-1.5 min-h-[36px] text-xs bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200'
            : 'w-full px-3 py-2.5 min-h-[42px] text-xs bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-200/90'
        }`}
      >
        <Download className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
        <span>{compact ? 'ຕິດຕັ້ງແອັບ' : 'ຕິດຕັ້ງແອັບລົງເຄື່ອງ (PWA)'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-zinc-200 p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                  <MonitorSmartphone className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 id="pwa-guide-title" className="text-base font-bold text-zinc-900">
                    ຕິດຕັ້ງແອັບ ຈຳປາ ລາຍວັນ ລົງອຸປະກອນ
                  </h3>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    ຮອງຮັບ iOS, Android, Windows ແລະ Mac
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="ປິດ"
                className="btn-tactile w-10 h-10 flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {isIOS ? (
              <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-4 space-y-2.5 text-sm text-zinc-800">
                <div className="font-semibold text-zinc-900">ສຳລັບ iPhone / iPad (Safari):</div>
                <p className="flex items-center gap-1.5 text-xs text-zinc-700">
                  <span>1. ກົດປຸ່ມ</span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-white border border-zinc-200 rounded-md font-medium">
                    <Share className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" /> ແຊຣ໌ (Share)
                  </span>
                  <span>ຢູ່ແຖບລຸ່ມຂອງ Safari.</span>
                </p>
                <p className="text-xs text-zinc-700">
                  2. ເລື່ອນລົງແລ້ວກົດ <strong>ເພີ່ມໃສ່ໜ້າຈໍຫຼັກ (Add to Home Screen)</strong>.
                </p>
                <p className="text-xs text-zinc-700">
                  3. ກົດ <strong>ເພີ່ມ (Add)</strong> ເພື່ອເປີດໃຊ້ງານເປັນແອັບເຕັມຈໍ.
                </p>
              </div>
            ) : (
              <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-4 space-y-2.5 text-xs text-zinc-700">
                <div>
                  <span className="font-semibold text-zinc-900">Android (Chrome / Edge):</span>{' '}
                  ເປີດຜ່ານລິ້ງແອັບໂດຍກົງ (ນອກກອບຕົວຢ່າງ) ແລ້ວກົດເມນູ <strong>⋮ &gt; ຕິດຕັ້ງແອັບ (Install App)</strong>.
                </div>
                <div>
                  <span className="font-semibold text-zinc-900">ຄອມພິວເຕີ (Chrome / Edge):</span>{' '}
                  ກົດໄອຄອນ <strong>ຕິດຕັ້ງ</strong> ຢູ່ດ້ານຂວາຂອງແຖບທີ່ຢູ່ເວັບ (Address Bar) ເພື່ອຕິດຕັ້ງເປັນໂປຣແກຣມເທິງ Desktop.
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="btn-tactile w-full min-h-[44px] px-4 py-2.5 text-sm font-medium bg-zinc-900 hover:bg-zinc-800 text-amber-50 rounded-xl cursor-pointer"
            >
              ເຂົ້າໃຈແລ້ວ
            </button>
          </div>
        </div>
      )}
    </>
  );
}
