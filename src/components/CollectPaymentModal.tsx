import { AlertCircle, Banknote, Building2, CheckCircle2, Lock, QrCode, WifiOff, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { LoanContract, OverpaymentRule, PaymentChannel } from '../types/loan';
import {
  calculateInstallmentLateFee,
  formatCurrency,
  formatDateLao,
  formatMoneyInputText,
  formatNumberToInputText,
  getNextUnpaidInstallment,
  getRowPaidBaseTotal,
  getRowRemainingDue,
  getRowRemainingInterest,
  getRowRemainingPrincipal,
  getTodayIso,
  getTotalRemainingContractPayable,
  parseMoneyInputText,
  resolveCurrency,
} from '../utils/loanMath';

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
    overpaymentRule: OverpaymentRule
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
  const [overpaymentRule, setOverpaymentRule] = useState<OverpaymentRule>('next_installment');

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
  const remainingDue = next ? getRowRemainingDue(next) : 0;
  const alreadyPaidBase = next ? getRowPaidBaseTotal(next) : 0;
  const grandTotal = remainingDue + lateFee;

  useEffect(() => {
    if (!loan || !next) return;
    setAmountInput(formatNumberToInputText(grandTotal, cur));
    setOverpaymentRule('next_installment');
  }, [loan?.id, next?.installmentNo, grandTotal, cur]);

  if (!loan || !next) return null;

  const unitName = cur === 'LAK' ? 'ກີບ' : cur === 'THB' ? 'ບາດ' : 'ໂດລາ';
  const enteredAmount = parseMoneyInputText(amountInput, false);
  const halfGrandTotal = Math.max(1, Math.round(grandTotal / 2));
  const totalContractPayable = getTotalRemainingContractPayable(loan, todayIso);
  const isPartial = enteredAmount > 0 && enteredAmount < grandTotal;
  const isOverpayment = enteredAmount > grandTotal;
  const remainingAfterPartial = Math.max(0, grandTotal - enteredAmount);
  const excessAmount = Math.max(0, enteredAmount - grandTotal);
  const changeAmount = Math.max(0, enteredAmount - totalContractPayable);

  const penaltyRateLabel =
    typeof loan.dailyPenaltyAmount === 'number' && loan.dailyPenaltyAmount > 0
      ? `${formatCurrency(loan.dailyPenaltyAmount, cur)}/ມື້`
      : `${loan.dailyPenaltyRate ?? 0.15}%/ມື້`;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-zinc-950/50 backdrop-blur-xs p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="collect-modal-title"
    >
      <div className="w-[95vw] sm:w-full sm:max-w-md bg-white rounded-2xl border border-zinc-200 p-4 sm:p-6 space-y-4 max-h-[88vh] overflow-y-auto overscroll-contain shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="collect-modal-title" className="text-base sm:text-lg font-bold text-zinc-900">
              ຮັບຊຳລະຄ່າງວດສິນເຊື່ອ
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5 break-words">
              {loan.customerName} · <span className="font-num">{loan.id}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ປິດ"
            className="btn-tactile min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {isOfflineMode && (
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
            <WifiOff className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              ກຳລັງໃຊ້ງານໃນໂໝດອອບລາຍ (Offline Mode): ລາຍການຮັບເງິນນີ້ຈະຖືກບັນທຶກໄວ້ໃນເຄື່ອງ ແລະ ຊິ້ງຂໍ້ມູນອັດຕະໂນມັດເມື່ອມີອິນເຕີເນັດ.
            </span>
          </div>
        )}

        <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-4 space-y-2 text-sm">
          <div className="flex justify-between items-center gap-2">
            <span className="text-zinc-600">ງວດທີຕ້ອງຊຳລະ</span>
            <span className="font-num font-semibold text-zinc-900">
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
                <span className="font-num">{formatCurrency(next.totalDue, cur)}</span>
              </div>
              <div className="flex justify-between text-xs text-emerald-700">
                <span>ຈ່າຍຍ່ອຍມາກ່ອນແລ້ວ</span>
                <span className="font-num font-medium">-{formatCurrency(alreadyPaidBase, cur)}</span>
              </div>
            </>
          )}
          <div className="flex justify-between">
            <span className="text-zinc-600">{alreadyPaidBase > 0 ? 'ຕົ້ນທຶນຄ້າງງວດນີ້' : 'ຊຳລະຕົ້ນທຶນ'}</span>
            <span className="font-num text-zinc-900">{formatCurrency(remainingPrincipal, cur)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-600">{alreadyPaidBase > 0 ? 'ດອກເບ້ຍຄ້າງງວດນີ້' : 'ຊຳລະດອກເບ້ຍ'}</span>
            <span className="font-num text-emerald-700">{formatCurrency(remainingInterest, cur)}</span>
          </div>
          {lateFee > 0 && (
            <div className="flex justify-between text-red-700">
              <span>
                ຄ່າປັບໃໝຊັກຊ້າ (<span className="font-num">{overdueDays}</span> ວັນ ·{' '}
                <span className="font-num">{penaltyRateLabel}</span>)
              </span>
              <span className="font-num font-semibold">+{formatCurrency(lateFee, cur)}</span>
            </div>
          )}
          <div className="pt-2 border-t border-zinc-200 flex justify-between items-baseline">
            <span className="font-semibold text-zinc-900">ຍອດຄ້າງຊຳລະງວດນີ້</span>
            <span className="text-lg font-bold font-num text-amber-800">
              {formatCurrency(grandTotal, cur)}
            </span>
          </div>
        </div>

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
            onChange={(e) => setAmountInput(formatMoneyInputText(e.target.value, false))}
            placeholder={`ປ້ອນຍອດເງິນທີ່ຮັບຕົວຈິງ (${unitName})`}
            className="w-full px-3.5 py-2.5 min-h-[48px] text-base font-num font-bold text-zinc-900 bg-white border border-zinc-300 rounded-xl placeholder:text-zinc-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-amber-600"
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setAmountInput(formatNumberToInputText(grandTotal, cur))}
              className={`btn-tactile min-h-[44px] px-3 py-2 text-xs font-semibold rounded-xl border cursor-pointer transition-colors ${
                enteredAmount === grandTotal
                  ? 'bg-zinc-900 text-amber-50 border-zinc-900'
                  : 'bg-zinc-50 hover:bg-zinc-100 text-zinc-800 border-zinc-200'
              }`}
            >
              ຈ່າຍເຕັມງວດ ({formatCurrency(grandTotal, cur)})
            </button>
            <button
              type="button"
              onClick={() => setAmountInput(formatNumberToInputText(halfGrandTotal, cur))}
              className={`btn-tactile min-h-[44px] px-3 py-2 text-xs font-semibold rounded-xl border cursor-pointer transition-colors ${
                enteredAmount === halfGrandTotal && halfGrandTotal < grandTotal
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-200'
              }`}
            >
              ຈ່າຍເຄິ່ງໜຶ່ງ ({formatCurrency(halfGrandTotal, cur)})
            </button>
          </div>

          {/* Live Payment Impact Feedback */}
          {enteredAmount <= 0 ? (
            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>ກະລຸນາປ້ອນຈຳນວນເງິນທີ່ລູກຄ້າຈ່າຍຫຼາຍກວ່າ 0</span>
            </div>
          ) : isPartial ? (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-1 text-xs">
              <div className="flex items-center justify-between font-semibold text-amber-900">
                <span>ສະຖານະຫຼັງຊຳລະ: ຈ່າຍບາງສ່ວນ (Partial)</span>
                <span className="font-num">{formatCurrency(enteredAmount, cur)}</span>
              </div>
              <div className="flex items-center justify-between text-amber-800">
                <span>ຍອດຄົງເຫຼືອງວດທີ #{next.installmentNo} ທີ່ຍັງຄ້າງ:</span>
                <span className="font-num font-bold text-red-700">
                  {formatCurrency(remainingAfterPartial, cur)}
                </span>
              </div>
            </div>
          ) : isOverpayment ? (
            <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2.5 text-xs">
              <div className="flex items-center justify-between font-semibold text-blue-900">
                <span>ຊຳລະເກີນຍອດງວດປັດຈຸບັນ</span>
                <span className="font-num">+{formatCurrency(excessAmount, cur)}</span>
              </div>
              <div>
                <div className="text-blue-800 mb-1.5 font-medium">
                  ເລືອກວິທີຈັດການຍອດເງິນສ່ວນເກີນ:
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setOverpaymentRule('next_installment')}
                    className={`min-h-[44px] px-2.5 py-2 rounded-lg border font-medium cursor-pointer transition-colors ${
                      overpaymentRule === 'next_installment'
                        ? 'bg-blue-700 text-white border-blue-700'
                        : 'bg-white text-blue-900 border-blue-200 hover:bg-blue-100/60'
                    }`}
                  >
                    ຫັກເຂົ້າງວດຖັດໄປ
                  </button>
                  <button
                    type="button"
                    onClick={() => setOverpaymentRule('reduce_principal')}
                    className={`min-h-[44px] px-2.5 py-2 rounded-lg border font-medium cursor-pointer transition-colors ${
                      overpaymentRule === 'reduce_principal'
                        ? 'bg-blue-700 text-white border-blue-700'
                        : 'bg-white text-blue-900 border-blue-200 hover:bg-blue-100/60'
                    }`}
                  >
                    ຕັດຕົ້ນທຶນຄົງຄ້າງ
                  </button>
                </div>
              </div>
              {changeAmount > 0 && (
                <div className="text-emerald-800 font-medium pt-0.5">
                  ໝາຍເຫດ: ຍອດເກີນມູນຄ່າສັນຍາທັງໝົດ · ເງິນທອນ{' '}
                  <span className="font-num font-bold">{formatCurrency(changeAmount, cur)}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>ຊຳລະຄົບຍອດງວດທີ {next.installmentNo} ພ້ອມປິດງວດສຳເລັດ</span>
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
              className={`btn-tactile flex items-center justify-center gap-2 min-h-[46px] px-3 py-2.5 rounded-xl border text-xs font-medium cursor-pointer ${
                channel === 'cash'
                  ? 'bg-amber-50 border-amber-500 text-zinc-900'
                  : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
              }`}
            >
              <Banknote className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>ເງິນສົດ (Cash)</span>
            </button>
            <button
              type="button"
              onClick={() => setChannel('transfer')}
              className={`btn-tactile flex items-center justify-center gap-2 min-h-[46px] px-3 py-2.5 rounded-xl border text-xs font-medium cursor-pointer ${
                channel === 'transfer'
                  ? 'bg-amber-50 border-amber-500 text-zinc-900'
                  : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
              }`}
            >
              <Building2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Mobile Banking / LAO QR</span>
            </button>
          </div>
        </div>

        {channel === 'transfer' && (
          <div className="bg-[#FAF9F5] border border-amber-200 rounded-xl p-3.5 flex items-center gap-3.5">
            <div className="w-16 h-16 rounded-xl bg-white border border-zinc-200 flex items-center justify-center shrink-0">
              <QrCode className="w-11 h-11 text-zinc-900" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1 text-xs space-y-1">
              <div className="font-bold text-zinc-900">LAO QR — BCEL One / LDB Trust</div>
              <div className="text-zinc-600">
                ບັນຊີ: <span className="font-semibold text-zinc-900">ຈຳປາ ລາຍວັນ (CHAMPA LAIYVAN)</span>
              </div>
              <div className="font-num text-amber-800 font-semibold">
                ອ້າງອີງ: PAY-{loan.id}-{next.installmentNo} · {formatCurrency(enteredAmount, cur)}
              </div>
            </div>
          </div>
        )}

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile flex-1 min-h-[46px] px-4 py-2.5 text-sm font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-xl cursor-pointer"
          >
            ຍົກເລີກ
          </button>
          <button
            type="button"
            disabled={enteredAmount <= 0}
            onClick={() =>
              onProceedToPin(
                loan,
                next.installmentNo,
                channel,
                lateFee,
                enteredAmount,
                overpaymentRule
              )
            }
            className="btn-tactile flex-[1.6] min-h-[46px] px-4 py-2.5 text-sm font-medium text-amber-50 bg-zinc-900 hover:bg-zinc-800 rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Lock className="w-4 h-4 shrink-0 text-amber-300" aria-hidden="true" />
            <span>ຢືນຢັນດ້ວຍ PIN / ລາຍນິ້ວມື</span>
          </button>
        </div>
      </div>
    </div>
  );
}
