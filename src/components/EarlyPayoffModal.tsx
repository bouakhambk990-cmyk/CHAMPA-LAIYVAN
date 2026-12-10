import { Banknote, Building2, Lock, QrCode, Sparkles, WifiOff, X } from 'lucide-react';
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
      className="fixed inset-0 z-40 flex items-center justify-center bg-zinc-950/35 backdrop-blur-sm p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payoff-modal-title"
    >
      <div className="w-[95vw] sm:w-full sm:max-w-md bg-white/85 backdrop-blur-xl rounded-3xl border border-white/90 p-4 sm:p-6 space-y-4 max-h-[88vh] overflow-y-auto overscroll-contain shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <TactileIconBadge icon={Sparkles} tone="emerald" size="md" rounded="2xl" />
            <div className="min-w-0">
              <h2 id="payoff-modal-title" className="text-base sm:text-lg font-bold text-zinc-900">
                ຊຳລະປິດບັນຊີກ່ອນກຳນົດ
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5 break-words">
                {loan.customerName} · <span className="font-num">{loan.id}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ປິດ"
            className="btn-tactile min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-white/70 border border-white/80 text-zinc-500 hover:text-zinc-800 hover:bg-white cursor-pointer shrink-0 shadow-xs"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {isOfflineMode && (
          <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-amber-500/12 border border-amber-500/25 text-xs text-amber-900">
            <TactileIconBadge icon={WifiOff} tone="amber" size="xs" rounded="lg" className="mt-0.5" />
            <span>
              ໂໝດອອບລາຍ: ລາຍການປິດບັນຊີຈະຖືກບັນທຶກລໍຖ້າຊິ້ງກັບລະບົບຫຼັກ.
            </span>
          </div>
        )}

        <div className="bg-white/60 border border-white/80 rounded-2xl p-4 space-y-2.5 text-sm shadow-2xs">
          <div className="flex justify-between">
            <span className="text-zinc-600">ງວດທີ່ເຫຼືອທັງໝົດ</span>
            <span className="font-num font-medium text-zinc-900 tabular-nums">
              {calc.remainingInstallmentsCount} ງວດ
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-600">ຕົ້ນທຶນຄົງຄ້າງທັງໝົດ</span>
            <span className="font-num font-semibold text-zinc-900 tabular-nums">
              {formatCurrency(calc.remainingPrincipal, cur)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-600">ດອກເບ້ຍເດີມ (ຄົງເຫຼືອຕາມສັນຍາ)</span>
            <span
              className={`font-num tabular-nums ${
                calc.interestRebate > 0 ? 'text-zinc-500 line-through' : 'text-zinc-900'
              }`}
            >
              {formatCurrency(calc.originalRemainingInterest, cur)}
            </span>
          </div>
          {calc.interestRebate > 0 && (
            <div className="flex justify-between text-emerald-700">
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
            <span className="text-zinc-700 font-medium">ດອກເບ້ຍສຸດທິທີ່ຕ້ອງຈ່າຍ</span>
            <span className="font-num font-semibold text-emerald-700 tabular-nums">
              {formatCurrency(calc.currentPeriodInterest, cur)}
            </span>
          </div>
          <div className="pt-2.5 border-t border-zinc-200/60 flex justify-between items-baseline">
            <span className="font-semibold text-zinc-900">ຍອດຕ້ອງຊຳລະປິດບັນຊີສຸດທິ</span>
            <span className="text-xl font-bold font-num text-emerald-700 tabular-nums">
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
          <label className="block text-xs font-medium text-zinc-700 mb-2">
            ຊ່ອງທາງການຮັບຊຳລະ
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setChannel('cash')}
              className={`btn-tactile flex items-center justify-center gap-2 min-h-[46px] px-3 py-2.5 rounded-full border text-xs font-medium cursor-pointer ${
                channel === 'cash'
                  ? 'bg-amber-500/15 border-amber-500/40 text-zinc-900 shadow-xs'
                  : 'bg-white/65 border-white/85 text-zinc-700 hover:bg-white'
              }`}
            >
              <Banknote className={`w-4 h-4 shrink-0 ${channel === 'cash' ? 'text-amber-700' : ''}`} aria-hidden="true" />
              <span>ເງິນສົດ (Cash)</span>
            </button>
            <button
              type="button"
              onClick={() => setChannel('transfer')}
              className={`btn-tactile flex items-center justify-center gap-2 min-h-[46px] px-3 py-2.5 rounded-full border text-xs font-medium cursor-pointer ${
                channel === 'transfer'
                  ? 'bg-amber-500/15 border-amber-500/40 text-zinc-900 shadow-xs'
                  : 'bg-white/65 border-white/85 text-zinc-700 hover:bg-white'
              }`}
            >
              <Building2 className={`w-4 h-4 shrink-0 ${channel === 'transfer' ? 'text-amber-700' : ''}`} aria-hidden="true" />
              <span>Mobile Banking / QR</span>
            </button>
          </div>
        </div>

        {channel === 'transfer' && (
          <div className="bg-amber-500/8 border border-amber-500/20 rounded-2xl p-3.5 flex items-center gap-3.5">
            <div className="w-16 h-16 rounded-2xl bg-white/85 border border-white flex items-center justify-center shrink-0 shadow-xs">
              <QrCode className="w-11 h-11 text-zinc-900" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1 text-xs space-y-1">
              <div className="font-bold text-zinc-900">LAO QR — BCEL One / LDB Trust</div>
              <div className="text-zinc-600">
                ບັນຊີ: <span className="font-semibold text-zinc-900">ຈຳປາ ລາຍວັນ</span>
              </div>
              <div className="font-num text-amber-800 font-semibold tabular-nums">
                ອ້າງອີງ: CLOSE-{loan.id} · {formatCurrency(calc.netPayoffAmount, cur)}
              </div>
            </div>
          </div>
        )}

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile flex-1 min-h-[46px] px-4 py-2.5 text-sm font-medium text-zinc-700 bg-white/75 border border-white/90 hover:bg-white rounded-full cursor-pointer"
          >
            ຍົກເລີກ
          </button>
          <button
            type="button"
            onClick={() =>
              onProceedToPin(loan, channel, {
                enabled: discountEnabled,
                mode: discountMode,
                value: parsedDiscountVal,
              })
            }
            className="btn-tactile flex-[1.6] min-h-[46px] px-4 py-2.5 text-sm font-medium text-amber-50 bg-zinc-900 hover:bg-zinc-800 rounded-full inline-flex items-center justify-center gap-2 cursor-pointer shadow-md"
          >
            <Lock className="w-4 h-4 shrink-0 text-amber-300" aria-hidden="true" />
            <span>ຢືນຢັນປິດບັນຊີດ້ວຍ PIN</span>
          </button>
        </div>
      </div>
    </div>
  );
}
