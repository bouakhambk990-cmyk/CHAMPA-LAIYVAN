import { FileText, Landmark, Printer, ShieldAlert, UserCheck, X } from 'lucide-react';
import { LoanContract } from '../types/loan';
import {
  COLLATERAL_LABELS,
  CURRENCY_CONFIG,
  formatCurrency,
  formatDateLao,
  getContractAddressDisplay,
  getContractPhoneDisplay,
  getContractPurposeDisplay,
  getFrequencyShortLabel,
  getLoanInterestSummary,
  getRowPaidBaseTotal,
  getRowRemainingDue,
  hasContractCollateral,
  resolveCurrency,
} from '../utils/loanMath';
import { ChampaLogo } from './ChampaLogo';
import { TactileIconBadge } from './TactileIconBadge';

interface LoanContractPrintModalProps {
  loan: LoanContract | null;
  onClose: () => void;
}

export function LoanContractPrintModal({ loan, onClose }: LoanContractPrintModalProps) {
  if (!loan) return null;

  const cur = resolveCurrency(loan.currency);
  const interestSummary = getLoanInterestSummary(loan);
  const hasInterestDiscount = interestSummary.discountAmount > 0;
  const totalScheduledInterest = interestSummary.netTotalInterest;
  const totalScheduledPayable = loan.schedule.reduce((s, r) => s + r.totalDue, 0);
  const frequencyShortLabel = getFrequencyShortLabel(loan.frequency, loan.customIntervalDays);
  const phoneDisplay = getContractPhoneDisplay(loan.customerPhone);
  const addressDisplay = getContractAddressDisplay(loan.villageDistrict);
  const purposeDisplay = getContractPurposeDisplay(loan.purpose);
  const showCollateral = hasContractCollateral(loan);
  const penaltyClauseText =
    typeof loan.dailyPenaltyAmount === 'number' && loan.dailyPenaltyAmount > 0
      ? `${formatCurrency(loan.dailyPenaltyAmount, cur)} ຕໍ່ມື້ (${loan.dailyPenaltyRate ?? 0}%)`
      : `${loan.dailyPenaltyRate ?? 0.15}% ຕໍ່ມື້`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/35 backdrop-blur-sm p-2.5 sm:p-6 overflow-y-auto print:bg-white print:p-0 print:backdrop-blur-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contract-print-title"
    >
      <div className="w-[95vw] sm:w-full max-w-3xl bg-white/65 backdrop-blur-xl rounded-3xl border border-white/55 border-t-white/90 border-l-white/90 overflow-hidden shadow-[0_24px_48px_-14px_rgba(15,23,42,0.22),inset_0_1px_1px_rgba(255,255,255,0.92)] my-auto max-h-[88vh] sm:max-h-[92vh] flex flex-col print:bg-white print:shadow-none print:border-0 print:rounded-none print:max-h-none print:backdrop-blur-none">
        {/* Modal Header (hidden during print) */}
        <div className="px-4 py-3.5 sm:px-5 bg-white/55 border-b border-dashed border-zinc-400/40 flex items-center justify-between gap-3 print:hidden">
          <div className="min-w-0">
            <h2 id="contract-print-title" className="text-sm sm:text-base font-bold text-zinc-900">
              ໃບສັນຍາເງິນກູ້ຢືມ
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5 font-num tabular-nums">{loan.id}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="btn-tactile min-h-[44px] px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-xs font-medium rounded-full inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Printer className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">ພິມສັນຍາ / PDF</span>
              <span className="sm:hidden">ພິມສັນຍາ</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="ປິດ"
              className="btn-tactile min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-white/75 border border-white/90 text-zinc-500 hover:text-zinc-900 hover:bg-white cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div
          id="printable-contract"
          className="p-4 sm:p-8 overflow-y-auto overscroll-contain space-y-5 text-sm text-zinc-900 bg-white/45 print:bg-white print:p-0"
        >
          {/* Official Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4 border-b border-dashed border-zinc-400/50 pb-4 print:border-solid print:border-zinc-300">
            <div className="flex items-center gap-3.5 min-w-0">
              <ChampaLogo size={48} />
              <div className="min-w-0">
                <div className="text-base sm:text-lg font-bold tracking-tight">ຈຳປາ ລາຍວັນ (CHAMPA LAIYVAN)</div>
                <div className="text-xs text-zinc-600">
                  ສະຖາບັນບໍລິການສິນເຊື່ອເງິນດ່ວນ ລາຍວັນ-ລາຍເດືອນ
                </div>
              </div>
            </div>
            <div className="sm:text-right text-xs space-y-0.5 shrink-0">
              <div className="font-semibold whitespace-nowrap">
                ເລກທີສັນຍາ: <span className="font-num tabular-nums">{loan.id}</span>
              </div>
              <div className="text-zinc-600 whitespace-nowrap">
                ວັນທີເລີ່ມສັນຍາ: <span className="font-num tabular-nums">{formatDateLao(loan.startDate)}</span>
              </div>
              <div className="text-zinc-600 whitespace-nowrap">
                ສະກຸນເງິນ: <span className="font-semibold">{CURRENCY_CONFIG[cur].label}</span>
              </div>
            </div>
          </div>

          <h3 className="text-center text-base font-bold">ສັນຍາເງິນກູ້ຢືມ ແລະ ຕາຕະລາງການຜ່ອນຊຳລະ</h3>

          {/* Borrower & Loan Terms */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-white/60 border border-white/80 border-t-white/95 border-l-white/95 rounded-2xl p-4 text-xs shadow-[inset_0_1px_1px_rgba(255,255,255,0.85)] print:bg-[#FAF9F5] print:border-amber-200/70 print:shadow-none">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-zinc-900 mb-1.5">
                <TactileIconBadge icon={UserCheck} tone="amber" size="xs" rounded="lg" />
                <span>ຂໍ້ມູນຜູ້ກູ້ຢືມ</span>
              </div>
              <div>ຊື່ ແລະ ນາມສະກຸນ: <span className="font-semibold break-words">{loan.customerName}</span></div>
              {phoneDisplay && (
                <div>ເບີໂທຕິດຕໍ່: <span className="font-num tabular-nums whitespace-nowrap">{phoneDisplay}</span></div>
              )}
              {addressDisplay && (
                <div>ທີ່ຢູ່: <span className="break-words">{addressDisplay}</span></div>
              )}
              {purposeDisplay && (
                <div>ຈຸດປະສົງ: <span className="break-words">{purposeDisplay}</span></div>
              )}
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-zinc-900 mb-1.5">
                <TactileIconBadge icon={FileText} tone="blue" size="xs" rounded="lg" />
                <span>ເງື່ອນໄຂທາງການເງິນ</span>
              </div>
              <div>ວົງເງິນຕົ້ນທຶນ: <span className="font-num tabular-nums font-bold">{formatCurrency(loan.principalAmount, cur)}</span></div>
              <div>
                ອັດຕາດອກເບ້ຍ:{' '}
                <span className="font-num tabular-nums font-semibold">
                  {loan.monthlyInterestRate}%/ເດືອນ ({loan.interestMethod === 'flat' ? 'ຄົງທີ່ Flat Rate' : 'ຫຼຸດຕົ້ນຫຼຸດດອກ'})
                </span>
              </div>
              <div>
                ໄລຍະເວລາ:{' '}
                <span className="font-num tabular-nums">
                  {loan.termCount} ງວດ ({frequencyShortLabel})
                </span>
              </div>
              {hasInterestDiscount ? (
                <>
                  <div>
                    ດອກເບ້ຍເດີມ:{' '}
                    <span className="font-num tabular-nums">{formatCurrency(interestSummary.originalTotalInterest, cur)}</span> ·{' '}
                    ສ່ວນຫຼຸດດອກເບ້ຍ:{' '}
                    <span className="font-num tabular-nums font-semibold text-emerald-700">
                      -{formatCurrency(interestSummary.discountAmount, cur)}
                    </span>
                  </div>
                  <div>
                    ດອກເບ້ຍສຸດທິ:{' '}
                    <span className="font-num tabular-nums font-semibold text-emerald-700">
                      {formatCurrency(totalScheduledInterest, cur)}
                    </span>{' '}
                    · ລວມຕ້ອງຊຳລະ:{' '}
                    <span className="font-num tabular-nums font-bold">{formatCurrency(totalScheduledPayable, cur)}</span>
                  </div>
                </>
              ) : (
                <div>
                  ດອກເບ້ຍທັງໝົດ: <span className="font-num tabular-nums">{formatCurrency(totalScheduledInterest, cur)}</span> · ລວມຕ້ອງຊຳລະ:{' '}
                  <span className="font-num tabular-nums font-bold">{formatCurrency(totalScheduledPayable, cur)}</span>
                </div>
              )}
            </div>
          </div>

          {/* Collateral (only if entered) & Penalty Clause */}
          <div
            className={`grid grid-cols-1 ${
              showCollateral ? 'sm:grid-cols-2' : ''
            } gap-4 bg-white/55 border border-white/80 border-t-white/95 border-l-white/95 rounded-2xl p-4 text-xs shadow-[inset_0_1px_1px_rgba(255,255,255,0.85)] print:bg-white print:border-zinc-200 print:shadow-none`}
          >
            {showCollateral && loan.collateral && (
              <div>
                <div className="flex items-center gap-2 font-bold text-zinc-900 mb-1.5">
                  <TactileIconBadge icon={Landmark} tone="emerald" size="xs" rounded="lg" />
                  <span>ຫຼັກຊັບຄ້ຳປະກັນ</span>
                </div>
                <div className="space-y-1">
                  <div>ປະເພດ: {COLLATERAL_LABELS[loan.collateral.type]}</div>
                  {loan.collateral.description && (
                    <div>ລາຍລະອຽດ: {loan.collateral.description}</div>
                  )}
                  {loan.collateral.estimatedValue > 0 && (
                    <div>
                      ມູນຄ່າປະເມີນ:{' '}
                      <span className="font-num tabular-nums font-semibold">{formatCurrency(loan.collateral.estimatedValue, cur)}</span>{' '}
                      (LTV <span className="font-num tabular-nums">{loan.collateral.ltvRatio}%</span>)
                    </div>
                  )}
                </div>
              </div>
            )}
            <div>
              <div className="flex items-center gap-2 font-bold text-zinc-900 mb-1.5">
                <TactileIconBadge icon={ShieldAlert} tone="orange" size="xs" rounded="lg" />
                <span>ຂໍ້ກຳນົດຄ່າປັບໃໝຊັກຊ້າ</span>
              </div>
              <p className="text-zinc-700 leading-relaxed">
                ຫາກຜູ້ກູ້ຢືມຊຳລະຊ້າກວ່າວັນຄົບກຳນົດ ຈະຖືກຄິດໄລ່ຄ່າປັບໃໝຊັກຊ້າ{' '}
                <span className="font-num tabular-nums font-semibold">{penaltyClauseText}</span>{' '}
                ສຳລັບງວດທີ່ຄ້າງຊຳລະ. ກໍລະນີປິດບັນຊີກ່ອນກຳນົດ ຈະໄດ້ຮັບສ່ວນຫຼຸດດອກເບ້ຍທີ່ຍັງບໍ່ທອດຜົນຕາມລະບຽບ.
              </p>
            </div>
          </div>

          {/* Amortization Schedule: Mobile Glass Cards (no overflow) + Desktop/Print Crisp Table */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="text-xs font-bold">ຕາຕະລາງຜ່ອນຊຳລະປະກອບສັນຍາ</div>
              <span className="text-[11px] font-num tabular-nums text-zinc-500">
                {loan.schedule.length} ງວດ · {frequencyShortLabel}
              </span>
            </div>

            {/* Mobile Glass Cards (hidden on md+ and print) */}
            <div className="md:hidden print:hidden space-y-2">
              {loan.schedule.map((r) => {
                const paidBase = getRowPaidBaseTotal(r);
                const remDue = getRowRemainingDue(r);
                const rowOrigInt = r.originalInterestDue ?? r.interestDue;
                const rowDiscount = r.interestDiscountAmount ?? Math.max(0, rowOrigInt - r.interestDue);
                return (
                  <div
                    key={r.installmentNo}
                    className="glass-card-hover rounded-2xl bg-white/60 border border-white/75 border-t-white/95 border-l-white/95 p-3 space-y-1.5 shadow-[0_6px_16px_-10px_rgba(15,23,42,0.12),inset_0_1px_1px_rgba(255,255,255,0.85)]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-zinc-900/6 text-xs font-num tabular-nums font-bold text-zinc-900">
                          #{r.installmentNo}
                        </span>
                        <span className="text-xs font-num tabular-nums text-zinc-600">
                          {formatDateLao(r.dueDate)}
                        </span>
                      </div>
                      <span className="text-xs font-bold font-num tabular-nums text-zinc-900 whitespace-nowrap">
                        {formatCurrency(r.totalDue, cur)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-num tabular-nums text-zinc-600">
                      <span>
                        ຕົ້ນ {formatCurrency(r.principalDue, cur)} ·{' '}
                        {rowDiscount > 0 ? (
                          <>
                            ດອກສຸດທິ{' '}
                            <span className="text-emerald-700 font-semibold">{formatCurrency(r.interestDue, cur)}</span>
                          </>
                        ) : (
                          <>
                            ດອກ{' '}
                            <span className="text-emerald-700">{formatCurrency(r.interestDue, cur)}</span>
                          </>
                        )}{' '}
                        · ເຫຼືອ {formatCurrency(r.endingBalance, cur)}
                      </span>
                      {r.status === 'paid' ? (
                        <span className="text-emerald-700 font-semibold">ຈ່າຍແລ້ວ</span>
                      ) : r.status === 'partial' ? (
                        <span className="text-amber-800 font-semibold">ຈ່າຍບາງສ່ວນ</span>
                      ) : (
                        <span className="text-zinc-500">ລໍຖ້າ</span>
                      )}
                    </div>
                    {rowDiscount > 0 && (
                      <div className="text-[10px] font-num tabular-nums text-zinc-500">
                        ດອກເດີມ {formatCurrency(rowOrigInt, cur)} · ຫຼຸດ{' '}
                        <span className="text-emerald-700 font-semibold">-{formatCurrency(rowDiscount, cur)}</span>
                      </div>
                    )}

                    {r.status === 'partial' && (
                      <div className="text-[11px] font-num tabular-nums text-amber-800 space-y-0.5 pt-0.5">
                        <div>
                          ຈ່າຍ {formatCurrency(paidBase, cur)} · ຄ້າງ {formatCurrency(remDue, cur)}
                        </div>
                        {r.partialPayments?.map((p) => (
                          <div key={p.id} className="text-[10px] text-zinc-500">
                            {formatDateLao(p.timestamp)}: +{formatCurrency(p.amount, cur)}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Screen & Print Table */}
            <div className="hidden md:block print:block bg-white/60 border border-white/80 rounded-2xl overflow-hidden print:bg-white print:border-zinc-300 print:rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-white/75 print:bg-zinc-50">
                  <tr>
                    <th className="py-2.5 px-3 border-b border-zinc-200/80">ງວດ</th>
                    <th className="py-2.5 px-3 border-b border-zinc-200/80">ວັນກຳນົດ</th>
                    <th className="py-2.5 px-3 border-b border-zinc-200/80 text-right">ຕົ້ນທຶນ</th>
                    <th className="py-2.5 px-3 border-b border-zinc-200/80 text-right">ດອກເບ້ຍ</th>
                    <th className="py-2.5 px-3 border-b border-zinc-200/80 text-right">ລວມຕ້ອງຊຳລະ</th>
                    <th className="py-2.5 px-3 border-b border-zinc-200/80 text-right">ຍອດຄົງເຫຼືອ</th>
                    <th className="py-2.5 px-3 border-b border-zinc-200/80">ສະຖານະ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/50 print:divide-zinc-200">
                  {loan.schedule.map((r) => {
                    const paidBase = getRowPaidBaseTotal(r);
                    const remDue = getRowRemainingDue(r);
                    const rowOrigInt = r.originalInterestDue ?? r.interestDue;
                    const rowDiscount = r.interestDiscountAmount ?? Math.max(0, rowOrigInt - r.interestDue);
                    return (
                      <tr key={r.installmentNo} className="hover:bg-white/60 print:hover:bg-transparent">
                        <td className="py-2 px-3 font-num tabular-nums align-top">#{r.installmentNo}</td>
                        <td className="py-2 px-3 font-num tabular-nums whitespace-nowrap align-top">{formatDateLao(r.dueDate)}</td>
                        <td className="py-2 px-3 text-right font-num tabular-nums whitespace-nowrap align-top">{formatCurrency(r.principalDue, cur)}</td>
                        <td className="py-2 px-3 text-right font-num tabular-nums whitespace-nowrap align-top">
                          <div>{formatCurrency(r.interestDue, cur)}</div>
                          {rowDiscount > 0 && (
                            <div className="text-[10px] text-zinc-500">
                              ເດີມ {formatCurrency(rowOrigInt, cur)} · ຫຼຸດ{' '}
                              <span className="text-emerald-700">-{formatCurrency(rowDiscount, cur)}</span>
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right font-num tabular-nums font-semibold whitespace-nowrap align-top">
                          <div>{formatCurrency(r.totalDue, cur)}</div>
                          {r.status === 'partial' && (
                            <div className="text-[10px] font-normal text-amber-800">
                              ຈ່າຍ {formatCurrency(paidBase, cur)} · ຄ້າງ {formatCurrency(remDue, cur)}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right font-num tabular-nums text-zinc-600 whitespace-nowrap align-top">{formatCurrency(r.endingBalance, cur)}</td>
                        <td className="py-2 px-3 whitespace-nowrap align-top">
                          {r.status === 'paid' ? (
                            <span className="text-emerald-700 font-semibold">ຈ່າຍແລ້ວ</span>
                          ) : r.status === 'partial' ? (
                            <div className="space-y-0.5">
                              <span className="text-amber-800 font-semibold">ຈ່າຍບາງສ່ວນ</span>
                              {r.partialPayments?.map((p) => (
                                <div key={p.id} className="text-[10px] text-zinc-500 font-num tabular-nums">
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
