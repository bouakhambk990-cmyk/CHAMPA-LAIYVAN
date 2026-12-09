import {
  Banknote,
  CheckCircle2,
  Clock,
  Landmark,
  Pencil,
  Printer,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { InstallmentRow, LoanContract, StaffOfficer } from '../types/loan';
import {
  calculateInstallmentLateFee,
  COLLATERAL_LABELS,
  CURRENCY_CONFIG,
  daysBetweenIso,
  formatCurrency,
  formatDateLao,
  getNextUnpaidInstallment,
  getRemainingPrincipal,
  getTodayIso,
  resolveCurrency,
} from '../utils/loanMath';
import { StatusText } from './StatusText';

interface LoanDetailDrawerProps {
  loan: LoanContract | null;
  currentOfficer: StaffOfficer;
  onClose: () => void;
  onCollectPayment: (loan: LoanContract) => void;
  onEarlyPayoff: (loan: LoanContract) => void;
  onPrintContract: (loan: LoanContract) => void;
  onEditLoan?: (loan: LoanContract) => void;
  onDeleteLoan?: (loan: LoanContract) => void;
  onEditInstallment?: (loan: LoanContract, row: InstallmentRow) => void;
  onDeleteInstallmentPayment?: (loan: LoanContract, row: InstallmentRow) => void;
}

export function LoanDetailDrawer({
  loan,
  currentOfficer,
  onClose,
  onCollectPayment,
  onEarlyPayoff,
  onPrintContract,
  onEditLoan,
  onDeleteLoan,
  onEditInstallment,
  onDeleteInstallmentPayment,
}: LoanDetailDrawerProps) {
  if (!loan) return null;

  const cur = resolveCurrency(loan.currency);
  const isAdminManager = currentOfficer.roleCode === 'manager';
  const todayIso = getTodayIso();
  const next = getNextUnpaidInstallment(loan);
  const daysDelta = next ? daysBetweenIso(todayIso, next.dueDate) : undefined;
  const remPrincipal = getRemainingPrincipal(loan);
  const paidCount = loan.schedule.filter((r) => r.status === 'paid').length;
  const progressPct = Math.round((paidCount / loan.termCount) * 100);
  const penaltyText =
    typeof loan.dailyPenaltyAmount === 'number' && loan.dailyPenaltyAmount > 0
      ? `${formatCurrency(loan.dailyPenaltyAmount, cur)}/ມື້ (${loan.dailyPenaltyRate ?? 0}%)`
      : `${loan.dailyPenaltyRate ?? 0.15}%/ມື້`;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center sm:items-stretch justify-center sm:justify-end bg-zinc-950/50 backdrop-blur-xs p-2.5 sm:p-0"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-loan-title"
    >
      <div className="w-[95vw] sm:w-full max-w-2xl bg-white max-h-[88vh] sm:max-h-none sm:h-full flex flex-col rounded-2xl sm:rounded-none border border-zinc-200 sm:border-0 sm:border-l shadow-xl overflow-hidden">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-zinc-200 flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="drawer-loan-title" className="text-base sm:text-lg font-bold text-zinc-900 break-words">
                {loan.customerName}
              </h2>
              <span className="text-zinc-300" aria-hidden="true">·</span>
              <span className="text-xs font-num text-zinc-600">{loan.id}</span>
              <span className="text-zinc-300" aria-hidden="true">·</span>
              <span className="text-xs font-semibold text-amber-800">{CURRENCY_CONFIG[cur].label}</span>
            </div>
            <div className="text-xs text-zinc-500 mt-1 flex flex-wrap items-center gap-2">
              <span className="break-words">{loan.villageDistrict}</span>
              <span aria-hidden="true">·</span>
              <span className="font-num">{loan.customerPhone}</span>
              <span aria-hidden="true">·</span>
              <StatusText status={loan.status} daysDelta={daysDelta} />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
            {isAdminManager && onEditLoan && (
              <button
                type="button"
                onClick={() => onEditLoan(loan)}
                className="btn-tactile px-3 py-2 min-h-[44px] bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                <span>ແກ້ໄຂ</span>
              </button>
            )}
            {isAdminManager && onDeleteLoan && (
              <button
                type="button"
                onClick={() => onDeleteLoan(loan)}
                className="btn-tactile px-3 py-2 min-h-[44px] bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>ລຶບ</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onPrintContract(loan)}
              className="btn-tactile px-3 py-2 min-h-[44px] bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">ພິມສັນຍາ</span>
              <span className="sm:hidden">ພິມ</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="ປິດລາຍລະອຽດ"
              className="btn-tactile min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Summary, Risk & Collateral */}
        <div className="p-4 sm:p-5 bg-zinc-50 border-b border-zinc-200 space-y-4 overflow-y-auto max-h-[38vh] sm:max-h-none shrink-0 overscroll-contain">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="min-w-0">
              <div className="text-zinc-500">ວົງເງິນກູ້ເລີ່ມຕົ້ນ</div>
              <div className="font-num font-semibold text-sm text-zinc-900 mt-0.5 tabular-nums break-words">
                {formatCurrency(loan.principalAmount, cur)}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-zinc-500">ຕົ້ນທຶນຄົງຄ້າງ</div>
              <div className="font-num font-semibold text-sm text-blue-800 mt-0.5 tabular-nums break-words">
                {formatCurrency(remPrincipal, cur)}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-zinc-500">ດອກເບ້ຍຮັບແລ້ວ</div>
              <div className="font-num font-semibold text-sm text-emerald-700 mt-0.5 tabular-nums break-words">
                {formatCurrency(loan.totalInterestPaid, cur)}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-zinc-500">ອັດຕາດອກເບ້ຍ</div>
              <div className="font-num font-semibold text-sm text-zinc-900 mt-0.5 tabular-nums">
                {loan.monthlyInterestRate}% ({loan.interestMethod === 'flat' ? 'ຄົງທີ່' : 'ຫຼຸດຕົ້ນຫຼຸດດອກ'})
              </div>
            </div>
          </div>

          {/* Credit Scoring & Collateral Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="bg-white border border-zinc-200 rounded-xl p-3 space-y-1">
              <div className="flex items-center justify-between font-semibold text-zinc-900">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                  <span>ການປະເມີນຄວາມສ່ຽງ (Credit Score)</span>
                </span>
                {loan.creditAnalysis && (
                  <span className="font-num text-amber-800">
                    ເກຣດ {loan.creditAnalysis.riskGrade} ({loan.creditAnalysis.creditScore}/100)
                  </span>
                )}
              </div>
              {loan.creditAnalysis ? (
                <div className="text-zinc-600 font-num">
                  DTI: {loan.creditAnalysis.dtiRatio}% · ລາຍຮັບ {formatCurrency(loan.creditAnalysis.monthlyIncome, cur)}/ເດືອນ
                </div>
              ) : (
                <div className="text-zinc-500">ຍັງບໍ່ໄດ້ບັນທຶກຄະແນນ DTI</div>
              )}
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-3 space-y-1">
              <div className="flex items-center justify-between font-semibold text-zinc-900">
                <span className="inline-flex items-center gap-1.5">
                  <Landmark className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                  <span>ຫຼັກຊັບຄ້ຳປະກັນ</span>
                </span>
                {loan.collateral && loan.collateral.estimatedValue > 0 && (
                  <span className="font-num text-zinc-700">LTV {loan.collateral.ltvRatio}%</span>
                )}
              </div>
              {loan.collateral ? (
                <div className="text-zinc-600 truncate" title={loan.collateral.description}>
                  {COLLATERAL_LABELS[loan.collateral.type]} · {loan.collateral.description}
                </div>
              ) : (
                <div className="text-zinc-500">ບໍ່ມີຂໍ້ມູນຫຼັກຊັບ</div>
              )}
            </div>
          </div>

          {/* Contract Metadata Strip */}
          <div className="bg-white border border-zinc-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 font-medium text-zinc-800">
              <UserCheck className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
              <span>ຜູ້ຮັບຜິດຊອບສັນຍາ: {loan.officerName}</span>
            </div>
            <div className="text-zinc-600 font-num">
              ຄ່າປັບໃໝຊັກຊ້າ: <span className="font-semibold text-zinc-900">{penaltyText}</span>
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
        <div className="flex-1 overflow-x-auto overflow-y-auto overscroll-contain">
          <table className="w-full min-w-[560px] text-left border-collapse">
            <thead className="sticky top-0 bg-white border-b border-zinc-200 text-xs font-semibold text-zinc-600">
              <tr>
                <th className="py-2.5 px-4">ງວດ</th>
                <th className="py-2.5 px-3">ວັນຄົບກຳນົດ</th>
                <th className="py-2.5 px-3 text-right">ຕົ້ນທຶນ</th>
                <th className="py-2.5 px-3 text-right">ດອກເບ້ຍ</th>
                <th className="py-2.5 px-3 text-right">ລວມ / ປັບໃໝ</th>
                <th className="py-2.5 px-4">ສະຖານະ</th>
                {isAdminManager && <th className="py-2.5 px-3 text-right">ຈັດການ</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 text-xs">
              {loan.schedule.map((row) => {
                const { overdueDays, lateFee } = calculateInstallmentLateFee(
                  row,
                  todayIso,
                  loan.dailyPenaltyRate,
                  loan.dailyPenaltyAmount,
                  cur
                );
                return (
                  <tr key={row.installmentNo} className={row.status === 'paid' ? 'bg-zinc-50/60' : ''}>
                    <td className="py-2.5 px-4 font-num font-medium text-zinc-800">
                      #{row.installmentNo}
                    </td>
                    <td className="py-2.5 px-3 font-num text-zinc-600 whitespace-nowrap">
                      {formatDateLao(row.dueDate)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-num text-zinc-800 whitespace-nowrap">
                      {formatCurrency(row.principalDue, cur)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-num text-emerald-700 whitespace-nowrap">
                      {formatCurrency(row.interestDue, cur)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-num whitespace-nowrap">
                      <div className="font-semibold text-zinc-900">{formatCurrency(row.totalDue, cur)}</div>
                      {lateFee > 0 && (
                        <div className="text-[11px] text-red-700">
                          +{formatCurrency(lateFee, cur)} ({overdueDays} ວັນ)
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      {row.status === 'paid' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>ຈ່າຍແລ້ວ</span>
                        </span>
                      ) : row.status === 'overdue' || overdueDays > 0 ? (
                        <span className="inline-flex items-center gap-1 text-red-700 font-medium">
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>ກາຍກຳນົດ {overdueDays} ວັນ</span>
                        </span>
                      ) : (
                        <span className="text-zinc-500">ລໍຖ້າຊຳລະ</span>
                      )}
                    </td>
                    {isAdminManager && (
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {onEditInstallment && (
                            <button
                              type="button"
                              onClick={() => onEditInstallment(loan, row)}
                              title="ແກ້ໄຂງວດຊຳລະ"
                              className="btn-tactile min-h-[44px] px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>ແກ້ໄຂ</span>
                            </button>
                          )}
                          {row.status === 'paid' && onDeleteInstallmentPayment && (
                            <button
                              type="button"
                              onClick={() => onDeleteInstallmentPayment(loan, row)}
                              title="ລຶບປະຫວັດການຊຳລະງວດນີ້"
                              className="btn-tactile min-h-[44px] px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>ລຶບ</span>
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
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
