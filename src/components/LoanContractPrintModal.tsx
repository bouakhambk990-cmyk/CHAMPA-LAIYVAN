import { Printer, X } from 'lucide-react';
import { LoanContract } from '../types/loan';
import {
  COLLATERAL_LABELS,
  CURRENCY_CONFIG,
  formatCurrency,
  formatDateLao,
  FREQUENCY_SHORT_LABELS,
  getRowPaidBaseTotal,
  getRowRemainingDue,
  resolveCurrency,
} from '../utils/loanMath';
import { ChampaLogo } from './ChampaLogo';

interface LoanContractPrintModalProps {
  loan: LoanContract | null;
  onClose: () => void;
}

export function LoanContractPrintModal({ loan, onClose }: LoanContractPrintModalProps) {
  if (!loan) return null;

  const cur = resolveCurrency(loan.currency);
  const totalScheduledInterest = loan.schedule.reduce((s, r) => s + r.interestDue, 0);
  const totalScheduledPayable = loan.schedule.reduce((s, r) => s + r.totalDue, 0);
  const penaltyClauseText =
    typeof loan.dailyPenaltyAmount === 'number' && loan.dailyPenaltyAmount > 0
      ? `${formatCurrency(loan.dailyPenaltyAmount, cur)} ຕໍ່ມື້ (${loan.dailyPenaltyRate ?? 0}%)`
      : `${loan.dailyPenaltyRate ?? 0.15}% ຕໍ່ມື້`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-2.5 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contract-print-title"
    >
      <div className="w-[95vw] sm:w-full max-w-3xl bg-white rounded-2xl border border-zinc-200 overflow-hidden shadow-xl my-auto max-h-[88vh] sm:max-h-[92vh] flex flex-col">
        {/* Modal Header (hidden during print) */}
        <div className="p-4 border-b border-zinc-200 flex items-center justify-between gap-3 print:hidden">
          <div className="min-w-0">
            <h2 id="contract-print-title" className="text-sm sm:text-base font-bold text-zinc-900">
              ສັນຍາເງິນກູ້ຢືມສະບັບທາງການ (ພ້ອມພິມ)
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5 font-num">{loan.id}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="btn-tactile min-h-[44px] px-3.5 sm:px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">ພິມສັນຍາ / ບັນທຶກ PDF</span>
              <span className="sm:hidden">ພິມສັນຍາ</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="ປິດ"
              className="btn-tactile min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="p-4 sm:p-8 overflow-y-auto overscroll-contain space-y-6 text-sm text-zinc-900">
          {/* Official Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4 border-b border-zinc-300 pb-4">
            <div className="flex items-center gap-3 min-w-0">
              <ChampaLogo size={46} />
              <div className="min-w-0">
                <div className="text-base sm:text-lg font-bold tracking-tight">ຈຳປາ ລາຍວັນ (CHAMPA LAIYVAN)</div>
                <div className="text-xs text-zinc-600">
                  ສະຖາບັນບໍລິການສິນເຊື່ອເງິນດ່ວນ ລາຍວັນ-ລາຍເດືອນ
                </div>
              </div>
            </div>
            <div className="sm:text-right text-xs space-y-0.5 shrink-0">
              <div className="font-semibold whitespace-nowrap">
                ເລກທີສັນຍາ: <span className="font-num">{loan.id}</span>
              </div>
              <div className="text-zinc-600 whitespace-nowrap">
                ວັນທີເລີ່ມສັນຍາ: <span className="font-num">{formatDateLao(loan.startDate)}</span>
              </div>
              <div className="text-zinc-600 whitespace-nowrap">
                ສະກຸນເງິນ: <span className="font-semibold">{CURRENCY_CONFIG[cur].label}</span>
              </div>
            </div>
          </div>

          <h3 className="text-center text-base font-bold">ສັນຍາເງິນກູ້ຢືມ ແລະ ຕາຕະລາງການຜ່ອນຊຳລະ</h3>

          {/* Borrower & Loan Terms */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#FAF9F5] border border-amber-200/70 rounded-xl p-4 text-xs">
            <div className="space-y-1.5">
              <div className="font-bold text-zinc-900 mb-1">ຂໍ້ມູນຜູ້ກູ້ຢືມ (Borrower)</div>
              <div>ຊື່ ແລະ ນາມສະກຸນ: <span className="font-semibold break-words">{loan.customerName}</span></div>
              <div>ເບີໂທຕິດຕໍ່: <span className="font-num whitespace-nowrap">{loan.customerPhone}</span></div>
              <div>ທີ່ຢູ່: <span className="break-words">{loan.villageDistrict}</span></div>
              <div>ຈຸດປະສົງ: <span className="break-words">{loan.purpose}</span></div>
            </div>
            <div className="space-y-1.5">
              <div className="font-bold text-zinc-900 mb-1">ເງື່ອນໄຂທາງການເງິນ (Terms)</div>
              <div>ວົງເງິນຕົ້ນທຶນ: <span className="font-num font-bold">{formatCurrency(loan.principalAmount, cur)}</span></div>
              <div>
                ອັດຕາດອກເບ້ຍ:{' '}
                <span className="font-num font-semibold">
                  {loan.monthlyInterestRate}%/ເດືອນ ({loan.interestMethod === 'flat' ? 'ຄົງທີ່ Flat Rate' : 'ຫຼຸດຕົ້ນຫຼຸດດອກ'})
                </span>
              </div>
              <div>
                ໄລຍະເວລາ:{' '}
                <span className="font-num">
                  {loan.termCount} ງວດ ({FREQUENCY_SHORT_LABELS[loan.frequency] ?? 'ລາຍເດືອນ'})
                </span>
              </div>
              <div>
                ດອກເບ້ຍທັງໝົດ: <span className="font-num">{formatCurrency(totalScheduledInterest, cur)}</span> · ລວມຕ້ອງຊຳລະ:{' '}
                <span className="font-num font-bold">{formatCurrency(totalScheduledPayable, cur)}</span>
              </div>
            </div>
          </div>

          {/* Collateral & Penalty Clause */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border border-zinc-200 rounded-xl p-4 text-xs">
            <div>
              <div className="font-bold text-zinc-900 mb-1">ຫຼັກຊັບຄ້ຳປະກັນ</div>
              {loan.collateral ? (
                <div className="space-y-1">
                  <div>ປະເພດ: {COLLATERAL_LABELS[loan.collateral.type]}</div>
                  <div>ລາຍລະອຽດ: {loan.collateral.description}</div>
                  {loan.collateral.estimatedValue > 0 && (
                    <div>
                      ມູນຄ່າປະເມີນ:{' '}
                      <span className="font-num font-semibold">{formatCurrency(loan.collateral.estimatedValue, cur)}</span>{' '}
                      (LTV <span className="font-num">{loan.collateral.ltvRatio}%</span>)
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-zinc-500">ບໍ່ມີຂໍ້ມູນຫຼັກຊັບຄ້ຳປະກັນ</div>
              )}
            </div>
            <div>
              <div className="font-bold text-zinc-900 mb-1">ຂໍ້ກຳນົດຄ່າປັບໃໝຊັກຊ້າ</div>
              <p className="text-zinc-700 leading-relaxed">
                ຫາກຜູ້ກູ້ຢືມຊຳລະຊ້າກວ່າວັນຄົບກຳນົດ ຈະຖືກຄິດໄລ່ຄ່າປັບໃໝຊັກຊ້າ{' '}
                <span className="font-num font-semibold">{penaltyClauseText}</span>{' '}
                ສຳລັບງວດທີ່ຄ້າງຊຳລະ. ກໍລະນີປິດບັນຊີກ່ອນກຳນົດ ຈະໄດ້ຮັບສ່ວນຫຼຸດດອກເບ້ຍທີ່ຍັງບໍ່ທອດຜົນຕາມລະບຽບ.
              </p>
            </div>
          </div>

          {/* Amortization Schedule Compact */}
          <div>
            <div className="text-xs font-bold mb-2">ຕາຕະລາງຜ່ອນຊຳລະປະກອບສັນຍາ</div>
            <div className="overflow-x-auto overscroll-contain border border-zinc-200 rounded-lg">
              <table className="w-full min-w-[600px] text-left border-collapse text-xs">
                <thead className="bg-zinc-50">
                  <tr>
                    <th className="py-2 px-2.5 border-b border-zinc-200">ງວດ</th>
                    <th className="py-2 px-2.5 border-b border-zinc-200">ວັນຄົບກຳນົດ</th>
                    <th className="py-2 px-2.5 border-b border-zinc-200 text-right">ຕົ້ນທຶນ</th>
                    <th className="py-2 px-2.5 border-b border-zinc-200 text-right">ດອກເບ້ຍ</th>
                    <th className="py-2 px-2.5 border-b border-zinc-200 text-right">ລວມຕ້ອງຊຳລະ</th>
                    <th className="py-2 px-2.5 border-b border-zinc-200 text-right">ຍອດຄົງເຫຼືອ</th>
                    <th className="py-2 px-2.5 border-b border-zinc-200">ສະຖານະ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {loan.schedule.map((r) => {
                    const paidBase = getRowPaidBaseTotal(r);
                    const remDue = getRowRemainingDue(r);
                    return (
                      <tr key={r.installmentNo}>
                        <td className="py-1.5 px-2.5 font-num align-top">#{r.installmentNo}</td>
                        <td className="py-1.5 px-2.5 font-num whitespace-nowrap align-top">{formatDateLao(r.dueDate)}</td>
                        <td className="py-1.5 px-2.5 text-right font-num whitespace-nowrap align-top">{formatCurrency(r.principalDue, cur)}</td>
                        <td className="py-1.5 px-2.5 text-right font-num whitespace-nowrap align-top">{formatCurrency(r.interestDue, cur)}</td>
                        <td className="py-1.5 px-2.5 text-right font-num font-semibold whitespace-nowrap align-top">
                          <div>{formatCurrency(r.totalDue, cur)}</div>
                          {r.status === 'partial' && (
                            <div className="text-[10px] font-normal text-amber-800">
                              ຈ່າຍ {formatCurrency(paidBase, cur)} · ຄ້າງ {formatCurrency(remDue, cur)}
                            </div>
                          )}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-num text-zinc-600 whitespace-nowrap align-top">{formatCurrency(r.endingBalance, cur)}</td>
                        <td className="py-1.5 px-2.5 whitespace-nowrap align-top">
                          {r.status === 'paid' ? (
                            <span className="text-emerald-700 font-semibold">ຈ່າຍແລ້ວ</span>
                          ) : r.status === 'partial' ? (
                            <div className="space-y-0.5">
                              <span className="text-amber-800 font-semibold">ຈ່າຍບາງສ່ວນ</span>
                              {r.partialPayments?.map((p) => (
                                <div key={p.id} className="text-[10px] text-zinc-500 font-num">
                                  {formatDateLao(p.timestamp)}: +{formatCurrency(p.amount, cur)}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="text-zinc-500">ລໍຖ້າຊຳລະ</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Signatures (Borrower & Institution — no user/staff names) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-8 pt-6 text-center text-xs print:grid-cols-2">
            <div className="space-y-10">
              <div className="font-semibold">ລາຍເຊັນຜູ້ກູ້ຢືມ</div>
              <div className="border-t border-zinc-400 pt-1 text-zinc-600">{loan.customerName}</div>
            </div>
            <div className="space-y-10">
              <div className="font-semibold">ໃນນາມສະຖາບັນ (ຜູ້ໃຫ້ກູ້)</div>
              <div className="border-t border-zinc-400 pt-1 text-zinc-600">
                ຈຳປາ ລາຍວັນ (CHAMPA LAIYVAN)
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
