import { Banknote, Building2, Lock, QrCode, WifiOff, X } from 'lucide-react';
import { useState } from 'react';
import { LoanContract, PaymentChannel } from '../types/loan';
import {
  calculateInstallmentLateFee,
  formatCurrency,
  formatDateLao,
  getNextUnpaidInstallment,
  getTodayIso,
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
    lateFee: number
  ) => void;
}

export function CollectPaymentModal({
  loan,
  isOfflineMode,
  onClose,
  onProceedToPin,
}: CollectPaymentModalProps) {
  const [channel, setChannel] = useState<PaymentChannel>('cash');

  if (!loan) return null;
  const next = getNextUnpaidInstallment(loan);
  if (!next) return null;

  const cur = resolveCurrency(loan.currency);
  const todayIso = getTodayIso();
  const { overdueDays, lateFee } = calculateInstallmentLateFee(
    next,
    todayIso,
    loan.dailyPenaltyRate,
    loan.dailyPenaltyAmount,
    cur
  );
  const grandTotal = next.totalDue + lateFee;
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

        <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-4 space-y-2.5 text-sm">
          <div className="flex justify-between">
            <span className="text-zinc-600">ງວດທີຕ້ອງຊຳລະ</span>
            <span className="font-num font-semibold text-zinc-900">
              ງວດທີ {next.installmentNo} / {loan.termCount}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-600">ວັນຄົບກຳນົດ</span>
            <span className="font-num text-zinc-900">{formatDateLao(next.dueDate)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-600">ຊຳລະຕົ້ນທຶນ</span>
            <span className="font-num text-zinc-900">{formatCurrency(next.principalDue, cur)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-600">ຊຳລະດອກເບ້ຍ</span>
            <span className="font-num text-emerald-700">{formatCurrency(next.interestDue, cur)}</span>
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
            <span className="font-semibold text-zinc-900">ຍອດຮັບຊຳລະທັງໝົດ</span>
            <span className="text-lg font-bold font-num text-amber-800">
              {formatCurrency(grandTotal, cur)}
            </span>
          </div>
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
                ອ້າງອີງ: PAY-{loan.id}-{next.installmentNo} · {formatCurrency(grandTotal, cur)}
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
            onClick={() => onProceedToPin(loan, next.installmentNo, channel, lateFee)}
            className="btn-tactile flex-[1.6] min-h-[46px] px-4 py-2.5 text-sm font-medium text-amber-50 bg-zinc-900 hover:bg-zinc-800 rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Lock className="w-4 h-4 shrink-0 text-amber-300" aria-hidden="true" />
            <span>ຢືນຢັນດ້ວຍ PIN / ລາຍນິ້ວມື</span>
          </button>
        </div>
      </div>
    </div>
  );
}
