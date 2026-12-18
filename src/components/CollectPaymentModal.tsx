import { AlertCircle, Banknote, Building2, CheckCircle2, Loader2, Lock, QrCode, WifiOff, X } from 'lucide-react';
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
  isCloudSignedIn?: boolean;
  hasConfiguredPin?: boolean;
  isSubmitting?: boolean;
  submitError?: string | null;
  connectionWarning?: string | null;
  onEnableOfflineMode?: () => void;
  onClose: () => void;
  onProceedToPin: (
    loan: LoanContract,
    installmentNo: number,
    channel: PaymentChannel,
    lateFee: number,
    paymentAmount: number,
    overpaymentRule: OverpaymentRule,
    interestDiscount: number,
    lateFeeDiscount: number
  ) => void;
}

export function CollectPaymentModal({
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
}: CollectPaymentModalProps) {
  const [channel, setChannel] = useState<PaymentChannel>('cash');
  const [amountInput, setAmountInput] = useState('');
  const [hasEditedAmount, setHasEditedAmount] = useState(false);
  const [overpaymentRule, setOverpaymentRule] = useState<OverpaymentRule>('next_installment');

  const [discountEnabled, setDiscountEnabled] = useState(false);
  const [discountMode, setDiscountMode] = useState<InterestDiscountMode>('amount');
  const [discountValueInput, setDiscountValueInput] = useState('');

  const [lateFeeDiscountEnabled, setLateFeeDiscountEnabled] = useState(false);
  const [lateFeeDiscountMode, setLateFeeDiscountMode] = useState<InterestDiscountMode>('amount');
  const [lateFeeDiscountValueInput, setLateFeeDiscountValueInput] = useState('');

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

  const parsedLateFeeDiscountVal = parseInterestDiscountInput(
    lateFeeDiscountMode,
    lateFeeDiscountValueInput
  );
  const lateFeeDiscountApplied =
    lateFee > 0 && lateFeeDiscountEnabled
      ? computeInterestDiscountAmount(lateFee, lateFeeDiscountMode, parsedLateFeeDiscountVal, cur)
      : 0;
  const netLateFee = Math.max(0, lateFee - lateFeeDiscountApplied);

  const netRemainingDue = remainingPrincipal + netRemainingInterest;
  const grandTotal = netRemainingDue + netLateFee;

  useEffect(() => {
    if (!loan || !next) return;
    setDiscountEnabled(false);
    setDiscountMode('amount');
    setDiscountValueInput('');
    setLateFeeDiscountEnabled(false);
    setLateFeeDiscountMode('amount');
    setLateFeeDiscountValueInput('');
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
    getTotalRemainingContractPayable(loan, todayIso) -
      interestDiscountApplied -
      lateFeeDiscountApplied
  );
  const isZeroWaiverOnly =
    grandTotal === 0 &&
    (interestDiscountApplied > 0 || lateFeeDiscountApplied > 0) &&
    enteredAmount === 0;
  const isPartial = enteredAmount > 0 && enteredAmount < grandTotal;
  const isOverpayment = enteredAmount > grandTotal;
  const remainingAfterPartial = Math.max(0, grandTotal - enteredAmount);
  const excessAmount = Math.max(0, enteredAmount - grandTotal);
  const changeAmount = Math.max(0, enteredAmount - totalContractPayable);
  const canSubmit = enteredAmount > 0 || isZeroWaiverOnly;

  const penaltyRateLabel =
    typeof loan.dailyPenaltyAmount === 'number' && loan.dailyPenaltyAmount > 0
      ? `${formatCurrency(loan.dailyPenaltyAmount, cur)}/ມື້`
      : `${loan.dailyPenaltyRate ?? 0.15}%/ມື້`;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-zinc-900/40 backdrop-blur-sm p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="collect-modal-title"
    >
      <div className="w-[95vw] sm:w-full sm:max-w-md bg-white/88 backdrop-blur-2xl rounded-3xl border border-white/90 p-4 sm:p-6 space-y-4 max-h-[88vh] overflow-y-auto overscroll-contain shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <TactileIconBadge icon={Banknote} tone="amber" size="md" rounded="2xl" />
            <div className="min-w-0">
              <h2 id="collect-modal-title" className="text-base sm:text-lg font-bold text-[#18181B]">
                ຮັບຊຳລະຄ່າງວດສິນເຊື່ອ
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
              ໂໝດອອບລາຍ: ລາຍການຮັບເງິນນີ້ຈະຖືກບັນທຶກໄວ້ໃນເຄື່ອງ ແລະ ຊິ້ງອັດຕະໂນມັດເມື່ອອອນລາຍ.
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
                ສະຫຼັບເປັນໂໝດອອບລາຍເພື່ອຮັບເງິນຕໍ່
              </button>
            )}
          </div>
        )}

        {!isOfflineMode && !isCloudSignedIn && !connectionWarning && (
          <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-sky-50/85 border border-sky-200/80 text-xs text-[#0369A1]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              ຍັງບໍ່ໄດ້ລັອກອິນ Google Cloud: ການຮັບເງິນນີ້ຈະບັນທຶກໄວ້ໃນເຄື່ອງກ່ອນ ຈົນກວ່າຈະເຊື່ອມຕໍ່ບັນຊີ Google.
            </span>
          </div>
        )}

        <div className="bg-white/55 border border-white/85 rounded-2xl p-4 space-y-2 text-sm shadow-2xs">
          <div className="flex justify-between items-center gap-2">
            <span className="text-[#4B5563]">ງວດທີຕ້ອງຊຳລະ</span>
            <span className="font-num font-semibold text-[#18181B] tabular-nums">
              ງວດທີ {next.installmentNo} / {loan.termCount}
              {next.status === 'partial' && (
                <span className="ml-1.5 text-xs font-medium text-[#B45309]">(ຈ່າຍບາງສ່ວນແລ້ວ)</span>
              )}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#4B5563]">ວັນຄົບກຳນົດ</span>
            <span className="font-num text-[#18181B]">{formatDateLao(next.dueDate)}</span>
          </div>
          {alreadyPaidBase > 0 && (
            <>
              <div className="flex justify-between text-xs text-[#4B5563]">
                <span>ຍອດງວດເຕັມຕາມສັນຍາ</span>
                <span className="font-num tabular-nums">{formatCurrency(next.totalDue, cur)}</span>
              </div>
              <div className="flex justify-between text-xs text-[#047857]">
                <span>ຈ່າຍຍ່ອຍມາກ່ອນແລ້ວ</span>
                <span className="font-num font-medium tabular-nums">-{formatCurrency(alreadyPaidBase, cur)}</span>
              </div>
            </>
          )}
          <div className="flex justify-between">
            <span className="text-[#4B5563]">{alreadyPaidBase > 0 ? 'ຕົ້ນທຶນຄ້າງງວດນີ້' : 'ຊຳລະຕົ້ນທຶນ'}</span>
            <span className="font-num text-[#18181B] tabular-nums">{formatCurrency(remainingPrincipal, cur)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#4B5563]">
              {interestDiscountApplied > 0
                ? 'ດອກເບ້ຍເດີມງວດນີ້'
                : alreadyPaidBase > 0
                  ? 'ດອກເບ້ຍຄ້າງງວດນີ້'
                  : 'ຊຳລະດອກເບ້ຍ'}
            </span>
            <span
              className={`font-num tabular-nums ${
                interestDiscountApplied > 0 ? 'text-[#6B7280] line-through' : 'text-[#047857]'
              }`}
            >
              {formatCurrency(remainingInterest, cur)}
            </span>
          </div>
          {interestDiscountApplied > 0 && (
            <>
              <div className="flex justify-between text-[#047857]">
                <span>ສ່ວນຫຼຸດດອກເບ້ຍ</span>
                <span className="font-num font-semibold tabular-nums">
                  -{formatCurrency(interestDiscountApplied, cur)}
                </span>
              </div>
              <div className="flex justify-between font-medium">
                <span className="text-[#18181B]">ດອກເບ້ຍສຸດທິທີ່ຕ້ອງຈ່າຍ</span>
                <span className="font-num text-[#047857] font-bold tabular-nums">
                  {formatCurrency(netRemainingInterest, cur)}
                </span>
              </div>
            </>
          )}
          {lateFee > 0 && (
            <>
              <div className="flex justify-between text-[#DC2626]">
                <span>
                  {lateFeeDiscountApplied > 0 ? 'ຄ່າປັບໃໝຊັກຊ້າເດີມ' : 'ຄ່າປັບໃໝຊັກຊ້າ'} (
                  <span className="font-num">{overdueDays}</span> ວັນ ·{' '}
                  <span className="font-num">{penaltyRateLabel}</span>)
                </span>
                <span
                  className={`font-num font-semibold tabular-nums ${
                    lateFeeDiscountApplied > 0 ? 'text-[#6B7280] line-through' : ''
                  }`}
                >
                  +{formatCurrency(lateFee, cur)}
                </span>
              </div>
              {lateFeeDiscountApplied > 0 && (
                <>
                  <div className="flex justify-between text-[#047857]">
                    <span>ສ່ວນຫຼຸດຄ່າປັບໃໝ</span>
                    <span className="font-num font-semibold tabular-nums">
                      -{formatCurrency(lateFeeDiscountApplied, cur)}
                    </span>
                  </div>
                  <div className="flex justify-between font-medium text-[#DC2626]">
                    <span>ຄ່າປັບໃໝສຸດທິທີ່ຕ້ອງຈ່າຍ</span>
                    <span className="font-num font-bold tabular-nums">
                      +{formatCurrency(netLateFee, cur)}
                    </span>
                  </div>
                </>
              )}
            </>
          )}
          <div className="pt-2 border-t border-zinc-200/70 flex justify-between items-baseline">
            <span className="font-semibold text-[#18181B]">ຍອດຄ້າງຊຳລະງວດນີ້</span>
            <span className="text-lg font-bold font-num text-[#B45309] tabular-nums">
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

        {/* Late Fee Discount Control */}
        {lateFee > 0 && (
          <InterestDiscountControl
            title="ການຫຼຸດຄ່າປັບໃໝງວດນີ້"
            currency={cur}
            maxInterest={lateFee}
            enabled={lateFeeDiscountEnabled}
            mode={lateFeeDiscountMode}
            valueInput={lateFeeDiscountValueInput}
            disableLabel="ບໍ່ຫຼຸດຄ່າປັບໃໝ"
            enableLabel="ຫຼຸດຄ່າປັບໃໝ"
            originalLabel="ຄ່າປັບໃໝເດີມ:"
            discountLabel="ສ່ວນຫຼຸດຄ່າປັບໃໝ:"
            netLabel="ຄ່າປັບໃໝສຸດທິ:"
            exceedsPrefix="ຈຳນວນສ່ວນຫຼຸດຖືກຈຳກັດບໍ່ໃຫ້ເກີນຄ່າປັບໃໝເດີມ"
            waive100Label="ຍົກເວັ້ນທັງໝົດ 100%"
            onChangeEnabled={(nextEnabled) => {
              setLateFeeDiscountEnabled(nextEnabled);
              setHasEditedAmount(false);
            }}
            onChangeMode={(nextMode) => {
              setLateFeeDiscountMode(nextMode);
              setHasEditedAmount(false);
            }}
            onChangeValueInput={(nextVal) => {
              setLateFeeDiscountValueInput(nextVal);
              setHasEditedAmount(false);
            }}
            compact
          />
        )}

        {/* Flexible Actual Payment Amount Input & Presets */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="collect-amount-input" className="text-xs font-semibold text-[#18181B]">
              ຈຳນວນເງິນທີ່ລູກຄ້າຈ່າຍຕົວຈິງ ({unitName})
            </label>
            <span className="text-[11px] text-[#4B5563]">ປ້ອນຈ່າຍຍ່ອຍ ຫຼື ເຕັມງວດໄດ້</span>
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
            className="w-full px-4 py-2.5 min-h-[48px] text-base font-num font-bold text-[#18181B] bg-white/85 border border-white/90 rounded-2xl placeholder:text-[#6B7280] placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-[#D97706] shadow-sm tabular-nums"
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
                  ? 'bg-[#18181B] text-white border-[#18181B] shadow-sm'
                  : 'bg-white/80 hover:bg-white text-[#18181B] border-white/90'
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
                  ? 'bg-[#D97706] text-white border-[#D97706] shadow-sm'
                  : 'bg-amber-50/90 hover:bg-amber-100/90 text-[#B45309] border-amber-200/80'
              }`}
            >
              ຈ່າຍເຄິ່ງ ({formatCurrency(grandTotal > 0 ? halfGrandTotal : 0, cur)})
            </button>
          </div>

          {/* Live Payment Impact Feedback */}
          {!canSubmit ? (
            <div className="flex items-center gap-2 p-2.5 rounded-2xl bg-red-50/85 border border-red-200/80 text-xs text-[#DC2626]">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>ກະລຸນາປ້ອນຈຳນວນເງິນທີ່ລູກຄ້າຈ່າຍຫຼາຍກວ່າ 0</span>
            </div>
          ) : isPartial ? (
            <div className="p-3 rounded-2xl bg-amber-50/85 border border-amber-200/80 space-y-1 text-xs">
              <div className="flex items-center justify-between font-semibold text-[#B45309]">
                <span>ສະຖານະ: ຈ່າຍບາງສ່ວນ (Partial)</span>
                <span className="font-num tabular-nums">{formatCurrency(enteredAmount, cur)}</span>
              </div>
              <div className="flex items-center justify-between text-[#4B5563]">
                <span>ຍອດຄ້າງງວດທີ #{next.installmentNo}:</span>
                <span className="font-num font-bold text-[#DC2626] tabular-nums">
                  {formatCurrency(remainingAfterPartial, cur)}
                </span>
              </div>
            </div>
          ) : isOverpayment ? (
            <div className="p-3 rounded-2xl bg-sky-50/85 border border-sky-200/80 space-y-2.5 text-xs">
              <div className="flex items-center justify-between font-semibold text-[#0369A1]">
                <span>ຊຳລະເກີນຍອດງວດປັດຈຸບັນ</span>
                <span className="font-num tabular-nums">+{formatCurrency(excessAmount, cur)}</span>
              </div>
              <div>
                <div className="text-[#0369A1] mb-1.5 font-medium">
                  ເລືອກວິທີຈັດການຍອດເງິນສ່ວນເກີນ:
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setOverpaymentRule('next_installment')}
                    className={`min-h-[44px] px-2.5 py-2 rounded-full border font-medium cursor-pointer transition-colors ${
                      overpaymentRule === 'next_installment'
                        ? 'bg-[#18181B] text-white border-[#18181B]'
                        : 'bg-white/85 text-[#18181B] border-white/90 hover:bg-white'
                    }`}
                  >
                    ຫັກເຂົ້າງວດຖັດໄປ
                  </button>
                  <button
                    type="button"
                    onClick={() => setOverpaymentRule('reduce_principal')}
                    className={`min-h-[44px] px-2.5 py-2 rounded-full border font-medium cursor-pointer transition-colors ${
                      overpaymentRule === 'reduce_principal'
                        ? 'bg-[#18181B] text-white border-[#18181B]'
                        : 'bg-white/85 text-[#18181B] border-white/90 hover:bg-white'
                    }`}
                  >
                    ຕັດຕົ້ນທຶນຄົງຄ້າງ
                  </button>
                </div>
              </div>
              {changeAmount > 0 && (
                <div className="text-[#0369A1] font-medium pt-0.5">
                  ຍອດເກີນມູນຄ່າສັນຍາທັງໝົດ · ເງິນທອນ{' '}
                  <span className="font-num font-bold tabular-nums">{formatCurrency(changeAmount, cur)}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 p-2.5 rounded-2xl bg-emerald-50/85 border border-emerald-200/80 text-xs text-[#047857] font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {isZeroWaiverOnly
                  ? interestDiscountApplied > 0 && lateFeeDiscountApplied > 0
                    ? `ຫຼຸດດອກເບ້ຍ ແລະ ຄ່າປັບໃໝ 100% ພ້ອມປິດງວດທີ ${next.installmentNo}`
                    : lateFeeDiscountApplied > 0
                      ? `ຍົກເວັ້ນຄ່າປັບໃໝ 100% ພ້ອມປິດງວດທີ ${next.installmentNo}`
                      : `ຫຼຸດດອກເບ້ຍ 100% ພ້ອມປິດງວດທີ ${next.installmentNo}`
                  : `ຊຳລະຄົບຍອດງວດທີ ${next.installmentNo} ພ້ອມປິດງວດສຳເລັດ`}
              </span>
            </div>
          )}
        </div>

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
                ບັນຊີ: <span className="font-semibold text-[#18181B]">ຈຳປາ ລາຍວັນ (CHAMPA LAIYVAN)</span>
              </div>
              <div className="font-num text-[#B45309] font-semibold tabular-nums">
                ອ້າງອີງ: PAY-{loan.id}-{next.installmentNo} · {formatCurrency(enteredAmount, cur)}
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
                ສະຫຼັບເປັນໂໝດອອບລາຍເພື່ອຮັບຊຳລະຕໍ່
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
            disabled={!canSubmit || isSubmitting}
            onClick={() =>
              onProceedToPin(
                loan,
                next.installmentNo,
                channel,
                lateFee,
                enteredAmount,
                overpaymentRule,
                interestDiscountApplied,
                lateFeeDiscountApplied
              )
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
                <span>ຢືນຢັນດ້ວຍ PIN / ລາຍນິ້ວມື</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[#F59E0B]" aria-hidden="true" />
                <span>ຢືນຢັນ ແລະ ບັນທຶກການຮັບຊຳລະ</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
