import { Banknote, CheckCircle2, Clock, X } from 'lucide-react';
import { LoanContract } from '../types/loan';
import {
  daysBetweenIso,
  formatDateLao,
  formatLAK,
  getNextUnpaidInstallment,
  getRemainingPrincipal,
  getTodayIso,
} from '../utils/loanMath';
import { StatusText } from './StatusText';

interface LoanDetailDrawerProps {
  loan: LoanContract | null;
  onClose: () => void;
  onCollectPayment: (loan: LoanContract) => void;
  onEarlyPayoff: (loan: LoanContract) => void;
}

export function LoanDetailDrawer({
  loan,
  onClose,
  onCollectPayment,
  onEarlyPayoff,
}: LoanDetailDrawerProps) {
  if (!loan) return null;

  const todayIso = getTodayIso();
  const next = getNextUnpaidInstallment(loan);
  const daysDelta = next ? daysBetweenIso(todayIso, next.dueDate) : undefined;
  const remPrincipal = getRemainingPrincipal(loan);
  const paidCount = loan.schedule.filter((r) => r.status === 'paid').length;
  const progressPct = Math.round((paidCount / loan.termCount) * 100);

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-zinc-950/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-loan-title"
    >
      <div className="w-full max-w-2xl bg-white h-full flex flex-col border-l border-zinc-200 shadow-xl">
        {/* Header */}
        <div className="p-5 border-b border-zinc-200 flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="drawer-loan-title" className="text-lg font-bold text-zinc-900">
                {loan.customerName}
              </h2>
              <span className="text-zinc-300" aria-hidden="true">·</span>
              <span className="text-xs font-num text-zinc-600">{loan.id}</span>
            </div>
            <div className="text-xs text-zinc-500 mt-1 flex flex-wrap items-center gap-2">
              <span>{loan.villageDistrict}</span>
              <span aria-hidden="true">·</span>
              <span className="font-num">{loan.customerPhone}</span>
              <span aria-hidden="true">·</span>
              <StatusText status={loan.status} daysDelta={daysDelta} />
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ປິດລາຍລະອຽດ"
            className="btn-tactile w-10 h-10 flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Summary & Progress */}
        <div className="p-5 bg-zinc-50 border-b border-zinc-200 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <div className="text-zinc-500">ວົງເງິນກູ້ເລີ່ມຕົ້ນ</div>
              <div className="font-num font-semibold text-sm text-zinc-900 mt-0.5">
                {formatLAK(loan.principalAmount)}
              </div>
            </div>
            <div>
              <div className="text-zinc-500">ຕົ້ນທຶນຄົງຄ້າງ</div>
              <div className="font-num font-semibold text-sm text-blue-800 mt-0.5">
                {formatLAK(remPrincipal)}
              </div>
            </div>
            <div>
              <div className="text-zinc-500">ດອກເບ້ຍຮັບແລ້ວ</div>
              <div className="font-num font-semibold text-sm text-emerald-700 mt-0.5">
                {formatLAK(loan.totalInterestPaid)}
              </div>
            </div>
            <div>
              <div className="text-zinc-500">ອັດຕາດອກເບ້ຍ</div>
              <div className="font-num font-semibold text-sm text-zinc-900 mt-0.5">
                {loan.monthlyInterestRate}% ({loan.interestMethod === 'flat' ? 'ຄົງທີ່' : 'ຫຼຸດຕົ້ນຫຼຸດດອກ'})
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-zinc-600">
              <span>ຄວາມຄືບໜ້າການຜ່ອນຊຳລະ</span>
              <span className="font-num font-medium">
                {paidCount} / {loan.termCount} ງວດ ({progressPct}%)
              </span>
            </div>
            <div className="w-full h-2 bg-zinc-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-amber-600 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Schedule Table */}
        <div className="flex-1 overflow-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-white border-b border-zinc-200 text-xs font-semibold text-zinc-600">
              <tr>
                <th className="py-2.5 px-4">ງວດ</th>
                <th className="py-2.5 px-3">ວັນຄົບກຳນົດ</th>
                <th className="py-2.5 px-3 text-right">ຕົ້ນທຶນ</th>
                <th className="py-2.5 px-3 text-right">ດອກເບ້ຍ</th>
                <th className="py-2.5 px-3 text-right">ລວມ</th>
                <th className="py-2.5 px-4">ສະຖານະ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 text-xs">
              {loan.schedule.map((row) => (
                <tr key={row.installmentNo} className={row.status === 'paid' ? 'bg-zinc-50/60' : ''}>
                  <td className="py-2.5 px-4 font-num font-medium text-zinc-800">
                    #{row.installmentNo}
                  </td>
                  <td className="py-2.5 px-3 font-num text-zinc-600 whitespace-nowrap">
                    {formatDateLao(row.dueDate)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-num text-zinc-800 whitespace-nowrap">
                    {formatLAK(row.principalDue)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-num text-emerald-700 whitespace-nowrap">
                    {formatLAK(row.interestDue)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-num font-semibold text-zinc-900 whitespace-nowrap">
                    {formatLAK(row.totalDue)}
                  </td>
                  <td className="py-2.5 px-4 whitespace-nowrap">
                    {row.status === 'paid' ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>ຈ່າຍແລ້ວ</span>
                      </span>
                    ) : row.status === 'overdue' ? (
                      <span className="inline-flex items-center gap-1 text-red-700 font-medium">
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>ກາຍກຳນົດ</span>
                      </span>
                    ) : (
                      <span className="text-zinc-500">ລໍຖ້າຊຳລະ</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Footer Actions */}
        {loan.status !== 'closed' && (
          <div className="p-4 border-t border-zinc-200 bg-white flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onCollectPayment(loan);
              }}
              className="btn-tactile flex-1 min-h-[46px] px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-sm font-medium rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Banknote className="w-4 h-4 text-amber-300" aria-hidden="true" />
              <span>ຮັບຊຳລະງວດຖັດໄປ</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onEarlyPayoff(loan);
              }}
              className="btn-tactile flex-1 min-h-[46px] px-4 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-sm font-medium rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>ຊຳລະປິດບັນຊີກ່ອນກຳນົດ</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
