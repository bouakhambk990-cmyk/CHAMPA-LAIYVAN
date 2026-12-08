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
  XCircle,
} from 'lucide-react';
import { ApprovalStatus, InstallmentRow, LoanContract, StaffOfficer } from '../types/loan';
import {
  calculateInstallmentLateFee,
  COLLATERAL_LABELS,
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
  currentOfficer: StaffOfficer;
  onClose: () => void;
  onCollectPayment: (loan: LoanContract) => void;
  onEarlyPayoff: (loan: LoanContract) => void;
  onPrintContract: (loan: LoanContract) => void;
  onUpdateApproval: (loan: LoanContract, nextStatus: ApprovalStatus) => void;
  onEditLoan?: (loan: LoanContract) => void;
  onDeleteLoan?: (loan: LoanContract) => void;
  onEditInstallment?: (loan: LoanContract, row: InstallmentRow) => void;
  onDeleteInstallmentPayment?: (loan: LoanContract, row: InstallmentRow) => void;
}

const APPROVAL_LABELS: Record<ApprovalStatus, string> = {
  pending_review: 'ລໍຖ້າຜູ້ກວດກາ',
  reviewed: 'ຜ່ານການກວດກາ (ລໍຖ້າອະນຸມັດ)',
  approved: 'ອະນຸມັດແລ້ວ',
  rejected: 'ປະຕິເສດຄຳຮ້ອງ',
};

export function LoanDetailDrawer({
  loan,
  currentOfficer,
  onClose,
  onCollectPayment,
  onEarlyPayoff,
  onPrintContract,
  onUpdateApproval,
  onEditLoan,
  onDeleteLoan,
  onEditInstallment,
  onDeleteInstallmentPayment,
}: LoanDetailDrawerProps) {
  if (!loan) return null;

  const isAdminManager = currentOfficer.roleCode === 'manager';
  const todayIso = getTodayIso();
  const next = getNextUnpaidInstallment(loan);
  const daysDelta = next ? daysBetweenIso(todayIso, next.dueDate) : undefined;
  const remPrincipal = getRemainingPrincipal(loan);
  const paidCount = loan.schedule.filter((r) => r.status === 'paid').length;
  const progressPct = Math.round((paidCount / loan.termCount) * 100);
  const approvalStatus: ApprovalStatus = loan.approvalStatus ?? 'approved';

  const canReview =
    approvalStatus === 'pending_review' &&
    (currentOfficer.roleCode === 'reviewer' || currentOfficer.roleCode === 'manager');
  const canApprove =
    (approvalStatus === 'pending_review' || approvalStatus === 'reviewed') &&
    currentOfficer.roleCode === 'manager';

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
          <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
            {isAdminManager && onEditLoan && (
              <button
                type="button"
                onClick={() => onEditLoan(loan)}
                className="btn-tactile px-3 py-2 min-h-[40px] bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                <span>ແກ້ໄຂ</span>
              </button>
            )}
            {isAdminManager && onDeleteLoan && (
              <button
                type="button"
                onClick={() => onDeleteLoan(loan)}
                className="btn-tactile px-3 py-2 min-h-[40px] bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>ລຶບ</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onPrintContract(loan)}
              className="btn-tactile px-3 py-2 min-h-[40px] bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>ພິມສັນຍາ</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="ປິດລາຍລະອຽດ"
              className="btn-tactile w-10 h-10 flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Summary, Risk, Collateral & Approval */}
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
                  DTI: {loan.creditAnalysis.dtiRatio}% · ລາຍຮັບ {formatLAK(loan.creditAnalysis.monthlyIncome)}/ເດືອນ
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

          {/* Approval Workflow Banner */}
          <div className="bg-white border border-zinc-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 font-semibold text-zinc-900">
                <UserCheck className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                <span>ຂັ້ນຕອນອະນຸມັດ: {APPROVAL_LABELS[approvalStatus]}</span>
              </div>
              <div className="text-zinc-500">
                ຜູ້ສ້າງ: {loan.officerName}
                {loan.reviewedBy ? ` · ຜູ້ກວດກາ: ${loan.reviewedBy}` : ''}
                {loan.approvedBy ? ` · ຜູ້ອະນຸມັດ: ${loan.approvedBy}` : ''}
              </div>
            </div>

            {(canReview || canApprove) && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {canReview && (
                  <button
                    type="button"
                    onClick={() => onUpdateApproval(loan, 'reviewed')}
                    className="btn-tactile px-3 py-1.5 min-h-[36px] bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-lg font-medium cursor-pointer"
                  >
                    ຢືນຢັນການກວດກາ
                  </button>
                )}
                {canApprove && (
                  <>
                    <button
                      type="button"
                      onClick={() => onUpdateApproval(loan, 'approved')}
                      className="btn-tactile px-3 py-1.5 min-h-[36px] bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-medium cursor-pointer"
                    >
                      ອະນຸມັດສັນຍາ
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateApproval(loan, 'rejected')}
                      className="btn-tactile px-2.5 py-1.5 min-h-[36px] bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-lg font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>ປະຕິເສດ</span>
                    </button>
                  </>
                )}
              </div>
            )}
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
                  loan.dailyPenaltyRate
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
                      {formatLAK(row.principalDue)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-num text-emerald-700 whitespace-nowrap">
                      {formatLAK(row.interestDue)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-num whitespace-nowrap">
                      <div className="font-semibold text-zinc-900">{formatLAK(row.totalDue)}</div>
                      {lateFee > 0 && (
                        <div className="text-[11px] text-red-700">
                          +{formatLAK(lateFee)} ({overdueDays} ວັນ)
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
                        <div className="inline-flex items-center gap-1">
                          {onEditInstallment && (
                            <button
                              type="button"
                              onClick={() => onEditInstallment(loan, row)}
                              title="ແກ້ໄຂງວດຊຳລະ"
                              className="btn-tactile px-2 py-1 text-[11px] font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" aria-hidden="true" />
                              <span>ແກ້ໄຂ</span>
                            </button>
                          )}
                          {row.status === 'paid' && onDeleteInstallmentPayment && (
                            <button
                              type="button"
                              onClick={() => onDeleteInstallmentPayment(loan, row)}
                              title="ລຶບປະຫວັດການຊຳລະງວດນີ້"
                              className="btn-tactile px-2 py-1 text-[11px] font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-md inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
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
        {loan.status !== 'closed' && approvalStatus !== 'rejected' && (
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
