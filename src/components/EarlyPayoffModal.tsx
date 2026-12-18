import { AlertCircle, Banknote, Building2, CheckCircle2, Loader2, Lock, QrCode, Sparkles, WifiOff, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { InterestDiscountMode, LoanContract, PaymentChannel } from '../types/loan';
import { calculateEarlyPayoff, formatCurrency, getTodayIso, resolveCurrency } from '../utils/loanMath';
import { InterestDiscountControl, parseInterestDiscountInput } from './InterestDiscountControl';
import { TactileIconBadge } from './TactileIconBadge';

export interface EarlyPayoffDiscountConfig {
  enabled: boolean;
  mode: InterestDiscountMode;
  value: number;
}

interface EarlyPayoffModalProps {
  loan: LoanContract | null;
  isOfflineMode: boolean;
  isCloudSignedIn?: boolean;
  hasConfiguredPin?: boolean;
  isSubmitting?: boolean;
  submitError?: string | null;
  connectionWarning?: string | null;
  onEnableOfflineMode?: () => void;
  onClose: () => void;
  onProceedToPin: (
    loan: LoanContract,
    channel: PaymentChannel,
    discountConfig: EarlyPayoffDiscountConfig
  ) => void;
}

export function EarlyPayoffModal({
  loan,
  isOfflineMode,
  isCloudSignedIn = true,
  hasConfiguredPin = false,
  isSubmitting = false,
  submitError = null,
  connectionWarning,
  onEnableOfflineMode,
  onClose,
  onProceedToPin,
}: EarlyPayoffModalProps) {
  const [channel, setChannel] = useState<PaymentChannel>('cash');
  const [discountEnabled, setDiscountEnabled] = useState(false);
  const [discountMode, setDiscountMode] = useState<InterestDiscountMode>('amount');
  const [discountValueInput, setDiscountValueInput] = useState('');

  useEffect(() => {
    if (!loan) return;
    setDiscountEnabled(false);
    setDiscountMode('amount');
    setDiscountValueInput('');
  }, [loan?.id]);

  if (!loan) return null;
  const cur = resolveCurrency(loan.currency);
  const parsedDiscountVal = parseInterestDiscountInput(discountMode, discountValueInput);
  const calc = calculateEarlyPayoff(loan, getTodayIso(), {
    enabled: discountEnabled,
    mode: discountMode,
    value: parsedDiscountVal,
  });

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-zinc-900/40 backdrop-blur-sm p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payoff-modal-title"
    >
      <div className="w-[95vw] sm:w-full sm:max-w-md bg-white/88 backdrop-blur-2xl rounded-3xl border border-white/90 p-4 sm:p-6 space-y-4 max-h-[88vh] overflow-y-auto overscroll-contain shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <TactileIconBadge icon={Sparkles} tone="emerald" size="md" rounded="2xl" />
            <div className="min-w-0">
              <h2 id="payoff-modal-title" className="text-base sm:text-lg font-bold text-[#18181B]">
                ຊຳລະປິດບັນຊີກ່ອນກຳນົດ
              </h2>
              <p className="text-xs text-[#4B5563] mt-0.5 break-words">
                {loan.customerName} · <span className="font-num text-[#B45309] font-semibold">{loan.id}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="ປິດ"
            className="btn-tactile min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-white/80 border border-white/90 text-[#4B5563] hover:text-[#18181B] hover:bg-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0 shadow-xs"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {isOfflineMode && (
          <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-amber-50/85 border border-amber-200/80 text-xs text-[#B45309]">
            <TactileIconBadge icon={WifiOff} tone="amber" size="xs" rounded="lg" className="mt-0.5" />
            <span>
              ໂໝດອອບລາຍ: ລາຍການປິດບັນຊີຈະຖືກບັນທຶກລໍຖ້າຊິ້ງກັບລະບົບຫຼັກ.
            </span>
          </div>
        )}

        {!isOfflineMode && connectionWarning && (
          <div className="flex flex-col gap-2 p-3 rounded-2xl bg-red-50/90 border border-red-200/80 text-xs text-[#B91C1C]">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{connectionWarning}</span>
            </div>
            {onEnableOfflineMode && (
              <button
                type="button"
                onClick={onEnableOfflineMode}
                className="self-start px-3 py-1.5 rounded-full bg-[#18181B] text-white text-[11px] font-semibold cursor-pointer"
              >
                ສະຫຼັບເປັນໂໝດອອບລາຍເພື່ອປິດບັນຊີຕໍ່
              </button>
            )}
          </div>
        )}

        {!isOfflineMode && !isCloudSignedIn && !connectionWarning && (
          <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-sky-50/85 border border-sky-200/80 text-xs text-[#0369A1]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              ຍັງບໍ່ໄດ້ລັອກອິນ Google Cloud: ການປິດບັນຊີນີ້ຈະບັນທຶກໄວ້ໃນເຄື່ອງກ່ອນ ຈົນກວ່າຈະເຊື່ອມຕໍ່ບັນຊີ Google.
            </span>
          </div>
        )}

        <div className="bg-white/55 border border-white/85 rounded-2xl p-4 space-y-2.5 text-sm shadow-2xs">
          <div className="flex justify-between">
            <span className="text-[#4B5563]">ງວດທີ່ເຫຼືອທັງໝົດ</span>
            <span className="font-num font-medium text-[#18181B] tabular-nums">
              {calc.remainingInstallmentsCount} ງວດ
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#4B5563]">ຕົ້ນທຶນຄົງຄ້າງທັງໝົດ</span>
            <span className="font-num font-semibold text-[#18181B] tabular-nums">
              {formatCurrency(calc.remainingPrincipal, cur)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#4B5563]">ດອກເບ້ຍເດີມ (ຄົງເຫຼືອຕາມສັນຍາ)</span>
            <span
              className={`font-num tabular-nums ${
                calc.interestRebate > 0 ? 'text-[#6B7280] line-through' : 'text-[#18181B]'
              }`}
            >
              {formatCurrency(calc.originalRemainingInterest, cur)}
            </span>
          </div>
          {calc.interestRebate > 0 && (
            <div className="flex justify-between text-[#047857]">
              <span className="inline-flex items-center gap-1 font-medium">
                <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>ສ່ວນຫຼຸດດອກເບ້ຍ</span>
              </span>
              <span className="font-num font-semibold tabular-nums">
                -{formatCurrency(calc.interestRebate, cur)}
              </span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-[#18181B] font-medium">ດອກເບ້ຍສຸດທິທີ່ຕ້ອງຈ່າຍ</span>
            <span className="font-num font-semibold text-[#047857] tabular-nums">
              {formatCurrency(calc.currentPeriodInterest, cur)}
            </span>
          </div>
          <div className="pt-2.5 border-t border-zinc-200/70 flex justify-between items-baseline">
            <span className="font-semibold text-[#18181B]">ຍອດຕ້ອງຊຳລະປິດບັນຊີສຸດທິ</span>
            <span className="text-xl font-bold font-num text-[#047857] tabular-nums">
              {formatCurrency(calc.netPayoffAmount, cur)}
            </span>
          </div>
        </div>

        {/* User-configurable Interest Discount Toggle & Amount/% */}
        <InterestDiscountControl
          title="ຕົວເລືອກການຫຼຸດດອກເບ້ຍປິດບັນຊີ"
          currency={cur}
          maxInterest={calc.originalRemainingInterest}
          enabled={discountEnabled}
          mode={discountMode}
          valueInput={discountValueInput}
          onChangeEnabled={setDiscountEnabled}
          onChangeMode={setDiscountMode}
          onChangeValueInput={setDiscountValueInput}
          compact
        />

        <div>
          <label className="block text-xs font-medium text-[#4B5563] mb-2">
            ຊ່ອງທາງການຮັບຊຳລະ
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setChannel('cash')}
              className={`btn-tactile flex items-center justify-center gap-2 min-h-[46px] px-3 py-2.5 rounded-full border text-xs font-medium cursor-pointer ${
                channel === 'cash'
                  ? 'bg-[#18181B] border-[#18181B] text-white shadow-sm'
                  : 'bg-white/80 border-white/90 text-[#4B5563] hover:bg-white hover:text-[#18181B]'
              }`}
            >
              <Banknote className={`w-4 h-4 shrink-0 ${channel === 'cash' ? 'text-[#F59E0B]' : ''}`} aria-hidden="true" />
              <span>ເງິນສົດ (Cash)</span>
            </button>
            <button
              type="button"
              onClick={() => setChannel('transfer')}
              className={`btn-tactile flex items-center justify-center gap-2 min-h-[46px] px-3 py-2.5 rounded-full border text-xs font-medium cursor-pointer ${
                channel === 'transfer'
                  ? 'bg-[#18181B] border-[#18181B] text-white shadow-sm'
                  : 'bg-white/80 border-white/90 text-[#4B5563] hover:bg-white hover:text-[#18181B]'
              }`}
            >
              <Building2 className={`w-4 h-4 shrink-0 ${channel === 'transfer' ? 'text-[#F59E0B]' : ''}`} aria-hidden="true" />
              <span>Mobile Banking / QR</span>
            </button>
          </div>
        </div>

        {channel === 'transfer' && (
          <div className="bg-amber-50/85 border border-amber-200/80 rounded-2xl p-3.5 flex items-center gap-3.5">
            <div className="w-16 h-16 rounded-2xl bg-white/90 border border-white/95 flex items-center justify-center shrink-0 shadow-xs">
              <QrCode className="w-11 h-11 text-[#18181B]" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1 text-xs space-y-1">
              <div className="font-bold text-[#18181B]">LAO QR — BCEL One / LDB Trust</div>
              <div className="text-[#4B5563]">
                ບັນຊີ: <span className="font-semibold text-[#18181B]">ຈຳປາ ລາຍວັນ</span>
              </div>
              <div className="font-num text-[#B45309] font-semibold tabular-nums">
                ອ້າງອີງ: CLOSE-{loan.id} · {formatCurrency(calc.netPayoffAmount, cur)}
              </div>
            </div>
          </div>
        )}

        {submitError && (
          <div className="flex flex-col gap-2 p-3 rounded-2xl bg-red-50/95 border border-red-200 text-xs text-[#B91C1C]">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="break-words leading-relaxed">{submitError}</span>
            </div>
            {!isOfflineMode && onEnableOfflineMode && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onEnableOfflineMode}
                className="self-start px-3 py-1.5 rounded-full bg-[#18181B] hover:bg-[#27272A] disabled:opacity-50 text-white text-[11px] font-semibold cursor-pointer"
              >
                ສະຫຼັບເປັນໂໝດອອບລາຍເພື່ອປິດບັນຊີຕໍ່
              </button>
            )}
          </div>
        )}

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="btn-tactile flex-1 min-h-[46px] px-4 py-2.5 text-sm font-medium text-[#18181B] bg-white/80 border border-white/90 hover:bg-white disabled:opacity-50 rounded-full cursor-pointer"
          >
            ຍົກເລີກ
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() =>
              onProceedToPin(loan, channel, {
                enabled: discountEnabled,
                mode: discountMode,
                value: parsedDiscountVal,
              })
            }
            className="btn-tactile flex-[1.6] min-h-[46px] px-4 py-2.5 text-sm font-medium text-white bg-[#18181B] hover:bg-[#27272A] rounded-full inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-md"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 shrink-0 animate-spin text-[#F59E0B]" aria-hidden="true" />
                <span>ກຳລັງບັນທຶກ...</span>
              </>
            ) : hasConfiguredPin ? (
              <>
                <Lock className="w-4 h-4 shrink-0 text-[#F59E0B]" aria-hidden="true" />
                <span>ຢືນຢັນປິດບັນຊີດ້ວຍ PIN</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[#F59E0B]" aria-hidden="true" />
                <span>ຢືນຢັນປິດບັນຊີ ແລະ ບັນທຶກ</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
