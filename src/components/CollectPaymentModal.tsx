import { AlertCircle, Banknote, Building2, CheckCircle2, Lock, QrCode, WifiOff, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  InterestDiscountMode,
  LoanContract,
  OverpaymentRule,
  PaymentChannel,
} from '../types/loan';
import {
  calculateInstallmentLateFee,
  computeInterestDiscountAmount,
  formatCurrency,
  formatDateLao,
  formatMoneyInputText,
  formatNumberToInputText,
  getNextUnpaidInstallment,
  getRowPaidBaseTotal,
  getRowRemainingInterest,
  getRowRemainingPrincipal,
  getTodayIso,
  getTotalRemainingContractPayable,
  parseMoneyInputText,
  resolveCurrency,
} from '../utils/loanMath';
import { InterestDiscountControl, parseInterestDiscountInput } from './InterestDiscountControl';
import { TactileIconBadge } from './TactileIconBadge';

interface CollectPaymentModalProps {
  loan: LoanContract | null;
  isOfflineMode: boolean;
  onClose: () => void;
  onProceedToPin: (
    loan: LoanContract,
    installmentNo: number,
    channel: PaymentChannel,
    lateFee: number,
    paymentAmount: number,
    overpaymentRule: OverpaymentRule,
    interestDiscount: number
  ) => void;
}

export function CollectPaymentModal({
  loan,
  isOfflineMode,
  onClose,
  onProceedToPin,
}: CollectPaymentModalProps) {
  const [channel, setChannel] = useState<PaymentChannel>('cash');
  const [amountInput, setAmountInput] = useState('');
  const [hasEditedAmount, setHasEditedAmount] = useState(false);
  const [overpaymentRule, setOverpaymentRule] = useState<OverpaymentRule>('next_installment');

  const [discountEnabled, setDiscountEnabled] = useState(false);
  const [discountMode, setDiscountMode] = useState<InterestDiscountMode>('amount');
  const [discountValueInput, setDiscountValueInput] = useState('');

  const cur = resolveCurrency(loan?.currency);
  const next = loan ? getNextUnpaidInstallment(loan) : undefined;
  const todayIso = getTodayIso();
  const { overdueDays, lateFee } =
    loan && next
      ? calculateInstallmentLateFee(
          next,
          todayIso,
          loan.dailyPenaltyRate,
          loan.dailyPenaltyAmount,
          cur
        )
      : { overdueDays: 0, lateFee: 0 };

  const remainingPrincipal = next ? getRowRemainingPrincipal(next) : 0;
  const remainingInterest = next ? getRowRemainingInterest(next) : 0;
  const alreadyPaidBase = next ? getRowPaidBaseTotal(next) : 0;

  const parsedDiscountVal = parseInterestDiscountInput(discountMode, discountValueInput);
  const interestDiscountApplied = discountEnabled
    ? computeInterestDiscountAmount(remainingInterest, discountMode, parsedDiscountVal, cur)
    : 0;
  const netRemainingInterest = Math.max(0, remainingInterest - interestDiscountApplied);
  const netRemainingDue = remainingPrincipal + netRemainingInterest;
  const grandTotal = netRemainingDue + lateFee;

  useEffect(() => {
    if (!loan || !next) return;
    setDiscountEnabled(false);
    setDiscountMode('amount');
    setDiscountValueInput('');
    setHasEditedAmount(false);
    setOverpaymentRule('next_installment');
    const baseGrand = remainingPrincipal + remainingInterest + lateFee;
    setAmountInput(baseGrand > 0 ? formatNumberToInputText(baseGrand, cur) : '0');
  }, [loan?.id, next?.installmentNo]);

  useEffect(() => {
    if (!loan || !next || hasEditedAmount) return;
    setAmountInput(grandTotal > 0 ? formatNumberToInputText(grandTotal, cur) : '0');
  }, [grandTotal, cur, hasEditedAmount, loan, next]);

  if (!loan || !next) return null;

  const unitName = cur === 'LAK' ? 'ກີບ' : cur === 'THB' ? 'ບາດ' : 'ໂດລາ';
  const enteredAmount = parseMoneyInputText(amountInput, false);
  const halfGrandTotal = Math.max(1, Math.round(grandTotal / 2));
  const totalContractPayable = Math.max(
    0,
    getTotalRemainingContractPayable(loan, todayIso) - interestDiscountApplied
  );
  const isZeroInterestWaiverOnly = grandTotal === 0 && interestDiscountApplied > 0 && enteredAmount === 0;
  const isPartial = enteredAmount > 0 && enteredAmount < grandTotal;
  const isOverpayment = enteredAmount > grandTotal;
  const remainingAfterPartial = Math.max(0, grandTotal - enteredAmount);
  const excessAmount = Math.max(0, enteredAmount - grandTotal);
  const changeAmount = Math.max(0, enteredAmount - totalContractPayable);
  const canSubmit = enteredAmount > 0 || isZeroInterestWaiverOnly;

  const penaltyRateLabel =
    typeof loan.dailyPenaltyAmount === 'number' && loan.dailyPenaltyAmount > 0
      ? `${formatCurrency(loan.dailyPenaltyAmount, cur)}/ມື້`
      : `${loan.dailyPenaltyRate ?? 0.15}%/ມື້`;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-zinc-950/35 backdrop-blur-sm p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="collect-modal-title"
    >
      <div className="w-[95vw] sm:w-full sm:max-w-md bg-white/85 backdrop-blur-xl rounded-3xl border border-white/90 p-4 sm:p-6 space-y-4 max-h-[88vh] overflow-y-auto overscroll-contain shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <TactileIconBadge icon={Banknote} tone="amber" size="md" rounded="2xl" />
            <div className="min-w-0">
              <h2 id="collect-modal-title" className="text-base sm:text-lg font-bold text-zinc-900">
                ຮັບຊຳລະຄ່າງວດສິນເຊື່ອ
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
              ໂໝດອອບລາຍ: ລາຍການຮັບເງິນນີ້ຈະຖືກບັນທຶກໄວ້ໃນເຄື່ອງ ແລະ ຊິ້ງອັດຕະໂນມັດເມື່ອອອນລາຍ.
            </span>
          </div>
        )}

        <div className="bg-white/60 border border-white/80 rounded-2xl p-4 space-y-2 text-sm shadow-2xs">
          <div className="flex justify-between items-center gap-2">
            <span className="text-zinc-600">ງວດທີຕ້ອງຊຳລະ</span>
            <span className="font-num font-semibold text-zinc-900 tabular-nums">
              ງວດທີ {next.installmentNo} / {loan.termCount}
              {next.status === 'partial' && (
                <span className="ml-1.5 text-xs font-medium text-amber-700">(ຈ່າຍບາງສ່ວນແລ້ວ)</span>
              )}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-600">ວັນຄົບກຳນົດ</span>
            <span className="font-num text-zinc-900">{formatDateLao(next.dueDate)}</span>
          </div>
          {alreadyPaidBase > 0 && (
            <>
              <div className="flex justify-between text-xs text-zinc-500">
                <span>ຍອດງວດເຕັມຕາມສັນຍາ</span>
                <span className="font-num tabular-nums">{formatCurrency(next.totalDue, cur)}</span>
              </div>
              <div className="flex justify-between text-xs text-emerald-700">
                <span>ຈ່າຍຍ່ອຍມາກ່ອນແລ້ວ</span>
                <span className="font-num font-medium tabular-nums">-{formatCurrency(alreadyPaidBase, cur)}</span>
              </div>
            </>
          )}
          <div className="flex justify-between">
            <span className="text-zinc-600">{alreadyPaidBase > 0 ? 'ຕົ້ນທຶນຄ້າງງວດນີ້' : 'ຊຳລະຕົ້ນທຶນ'}</span>
            <span className="font-num text-zinc-900 tabular-nums">{formatCurrency(remainingPrincipal, cur)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-600">
              {interestDiscountApplied > 0
                ? 'ດອກເບ້ຍເດີມງວດນີ້'
                : alreadyPaidBase > 0
                  ? 'ດອກເບ້ຍຄ້າງງວດນີ້'
                  : 'ຊຳລະດອກເບ້ຍ'}
            </span>
            <span
              className={`font-num tabular-nums ${
                interestDiscountApplied > 0 ? 'text-zinc-500 line-through' : 'text-emerald-700'
              }`}
            >
              {formatCurrency(remainingInterest, cur)}
            </span>
          </div>
          {interestDiscountApplied > 0 && (
            <>
              <div className="flex justify-between text-emerald-700">
                <span>ສ່ວນຫຼຸດດອກເບ້ຍ</span>
                <span className="font-num font-semibold tabular-nums">
                  -{formatCurrency(interestDiscountApplied, cur)}
                </span>
              </div>
              <div className="flex justify-between font-medium">
                <span className="text-zinc-700">ດອກເບ້ຍສຸດທິທີ່ຕ້ອງຈ່າຍ</span>
                <span className="font-num text-emerald-700 font-bold tabular-nums">
                  {formatCurrency(netRemainingInterest, cur)}
                </span>
              </div>
            </>
          )}
          {lateFee > 0 && (
            <div className="flex justify-between text-red-700">
              <span>
                ຄ່າປັບໃໝຊັກຊ້າ (<span className="font-num">{overdueDays}</span> ວັນ ·{' '}
                <span className="font-num">{penaltyRateLabel}</span>)
              </span>
              <span className="font-num font-semibold tabular-nums">+{formatCurrency(lateFee, cur)}</span>
            </div>
          )}
          <div className="pt-2 border-t border-zinc-200/60 flex justify-between items-baseline">
            <span className="font-semibold text-zinc-900">ຍອດຄ້າງຊຳລະງວດນີ້</span>
            <span className="text-lg font-bold font-num text-amber-800 tabular-nums">
              {formatCurrency(grandTotal, cur)}
            </span>
          </div>
        </div>

        {/* Interest Discount Control */}
        <InterestDiscountControl
          title="ຕົວເລືອກການຫຼຸດດອກເບ້ຍງວດນີ້"
          currency={cur}
          maxInterest={remainingInterest}
          enabled={discountEnabled}
          mode={discountMode}
          valueInput={discountValueInput}
          onChangeEnabled={(nextEnabled) => {
            setDiscountEnabled(nextEnabled);
            setHasEditedAmount(false);
          }}
          onChangeMode={(nextMode) => {
            setDiscountMode(nextMode);
            setHasEditedAmount(false);
          }}
          onChangeValueInput={(nextVal) => {
            setDiscountValueInput(nextVal);
            setHasEditedAmount(false);
          }}
          compact
        />

        {/* Flexible Actual Payment Amount Input & Presets */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="collect-amount-input" className="text-xs font-semibold text-zinc-800">
              ຈຳນວນເງິນທີ່ລູກຄ້າຈ່າຍຕົວຈິງ ({unitName})
            </label>
            <span className="text-[11px] text-zinc-500">ປ້ອນຈ່າຍຍ່ອຍ ຫຼື ເຕັມງວດໄດ້</span>
          </div>

          <input
            id="collect-amount-input"
            type="text"
            inputMode="numeric"
            value={amountInput}
            onChange={(e) => {
              setHasEditedAmount(true);
              setAmountInput(formatMoneyInputText(e.target.value, false));
            }}
            placeholder={`ປ້ອນຍອດເງິນທີ່ຮັບຕົວຈິງ (${unitName})`}
            className="w-full px-4 py-2.5 min-h-[48px] text-base font-num font-bold text-zinc-900 bg-white/80 border border-white/95 rounded-2xl placeholder:text-zinc-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white shadow-sm tabular-nums"
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setHasEditedAmount(true);
                setAmountInput(grandTotal > 0 ? formatNumberToInputText(grandTotal, cur) : '0');
              }}
              className={`btn-tactile min-h-[44px] px-3 py-2 text-xs font-semibold rounded-full border cursor-pointer transition-colors ${
                enteredAmount === grandTotal
                  ? 'bg-zinc-900 text-amber-50 border-zinc-900 shadow-sm'
                  : 'bg-white/65 hover:bg-white text-zinc-800 border-white/85'
              }`}
            >
              ຈ່າຍເຕັມ ({formatCurrency(grandTotal, cur)})
            </button>
            <button
              type="button"
              disabled={grandTotal <= 0}
              onClick={() => {
                setHasEditedAmount(true);
                setAmountInput(formatNumberToInputText(halfGrandTotal, cur));
              }}
              className={`btn-tactile min-h-[44px] px-3 py-2 text-xs font-semibold rounded-full border cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                enteredAmount === halfGrandTotal && halfGrandTotal < grandTotal
                  ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                  : 'bg-amber-500/12 hover:bg-amber-500/22 text-amber-900 border-amber-500/25'
              }`}
            >
              ຈ່າຍເຄິ່ງ ({formatCurrency(grandTotal > 0 ? halfGrandTotal : 0, cur)})
            </button>
          </div>

          {/* Live Payment Impact Feedback */}
          {!canSubmit ? (
            <div className="flex items-center gap-2 p-2.5 rounded-2xl bg-red-500/10 border border-red-500/25 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>ກະລຸນາປ້ອນຈຳນວນເງິນທີ່ລູກຄ້າຈ່າຍຫຼາຍກວ່າ 0</span>
            </div>
          ) : isPartial ? (
            <div className="p-3 rounded-2xl bg-amber-500/12 border border-amber-500/25 space-y-1 text-xs">
              <div className="flex items-center justify-between font-semibold text-amber-900">
                <span>ສະຖານະ: ຈ່າຍບາງສ່ວນ (Partial)</span>
                <span className="font-num tabular-nums">{formatCurrency(enteredAmount, cur)}</span>
              </div>
              <div className="flex items-center justify-between text-amber-800">
                <span>ຍອດຄ້າງງວດທີ #{next.installmentNo}:</span>
                <span className="font-num font-bold text-red-700 tabular-nums">
                  {formatCurrency(remainingAfterPartial, cur)}
                </span>
              </div>
            </div>
          ) : isOverpayment ? (
            <div className="p-3 rounded-2xl bg-sky-500/10 border border-sky-500/20 space-y-2.5 text-xs">
              <div className="flex items-center justify-between font-semibold text-sky-900">
                <span>ຊຳລະເກີນຍອດງວດປັດຈຸບັນ</span>
                <span className="font-num tabular-nums">+{formatCurrency(excessAmount, cur)}</span>
              </div>
              <div>
                <div className="text-sky-800 mb-1.5 font-medium">
                  ເລືອກວິທີຈັດການຍອດເງິນສ່ວນເກີນ:
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setOverpaymentRule('next_installment')}
                    className={`min-h-[44px] px-2.5 py-2 rounded-full border font-medium cursor-pointer transition-colors ${
                      overpaymentRule === 'next_installment'
                        ? 'bg-sky-700 text-white border-sky-700'
                        : 'bg-white/75 text-sky-900 border-sky-500/25 hover:bg-white'
                    }`}
                  >
                    ຫັກເຂົ້າງວດຖັດໄປ
                  </button>
                  <button
                    type="button"
                    onClick={() => setOverpaymentRule('reduce_principal')}
                    className={`min-h-[44px] px-2.5 py-2 rounded-full border font-medium cursor-pointer transition-colors ${
                      overpaymentRule === 'reduce_principal'
                        ? 'bg-sky-700 text-white border-sky-700'
                        : 'bg-white/75 text-sky-900 border-sky-500/25 hover:bg-white'
                    }`}
                  >
                    ຕັດຕົ້ນທຶນຄົງຄ້າງ
                  </button>
                </div>
              </div>
              {changeAmount > 0 && (
                <div className="text-emerald-800 font-medium pt-0.5">
                  ຍອດເກີນມູນຄ່າສັນຍາທັງໝົດ · ເງິນທອນ{' '}
                  <span className="font-num font-bold tabular-nums">{formatCurrency(changeAmount, cur)}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 p-2.5 rounded-2xl bg-emerald-500/12 border border-emerald-500/25 text-xs text-emerald-800 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {isZeroInterestWaiverOnly
                  ? `ຫຼຸດດອກເບ້ຍ 100% ພ້ອມປິດງວດທີ ${next.installmentNo}`
                  : `ຊຳລະຄົບຍອດງວດທີ ${next.installmentNo} ພ້ອມປິດງວດສຳເລັດ`}
              </span>
            </div>
          )}
        </div>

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
              <Banknote className="w-4 h-4 shrink-0" aria-hidden="true" />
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
              <Building2 className="w-4 h-4 shrink-0" aria-hidden="true" />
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
                ບັນຊີ: <span className="font-semibold text-zinc-900">ຈຳປາ ລາຍວັນ (CHAMPA LAIYVAN)</span>
              </div>
              <div className="font-num text-amber-800 font-semibold tabular-nums">
                ອ້າງອີງ: PAY-{loan.id}-{next.installmentNo} · {formatCurrency(enteredAmount, cur)}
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
            disabled={!canSubmit}
            onClick={() =>
              onProceedToPin(
                loan,
                next.installmentNo,
                channel,
                lateFee,
                enteredAmount,
                overpaymentRule,
                interestDiscountApplied
              )
            }
            className="btn-tactile flex-[1.6] min-h-[46px] px-4 py-2.5 text-sm font-medium text-amber-50 bg-zinc-900 hover:bg-zinc-800 rounded-full inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-md"
          >
            <Lock className="w-4 h-4 shrink-0 text-amber-300" aria-hidden="true" />
            <span>ຢືນຢັນດ້ວຍ PIN / ລາຍນິ້ວມື</span>
          </button>
        </div>
      </div>
    </div>
  );
}
