import {
  AlertTriangle,
  Banknote,
  Building2,
  Check,
  CheckSquare,
  Layers,
  Loader2,
  ShieldCheck,
  Square,
  WifiOff,
  X,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { CurrencyCode, LoanContract, PaymentChannel } from '../types/loan';
import {
  applyBulkLoanPayment,
  BulkOverpaymentMode,
  calculateBulkSelectionSummary,
  calculateInstallmentLateFee,
  CURRENCY_CONFIG,
  formatCurrency,
  formatDateLao,
  getRowRemainingDue,
  getRowRemainingInterest,
  getRowRemainingPrincipal,
  getTodayIso,
  resolveCurrency,
} from '../utils/loanMath';
import { TactileIconBadge } from './TactileIconBadge';

interface BulkPaymentModalProps {
  loan: LoanContract | null;
  isOfflineMode: boolean;
  isCloudSignedIn?: boolean;
  hasConfiguredPin?: boolean;
  isSubmitting?: boolean;
  submitError?: string | null;
  connectionWarning?: string | null;
  onEnableOfflineMode?: () => void;
  onClose: () => void;
  onProceedToConfirm: (params: {
    loan: LoanContract;
    installmentNos: number[];
    paymentAmount: number;
    includeLateFees: boolean;
    channel: PaymentChannel;
    overpaymentMode: BulkOverpaymentMode;
  }) => void;
}

const CURRENCY_BADGE_LABELS: Record<CurrencyCode, string> = {
  LAK: 'ກີບ (LAK)',
  THB: 'ບາດ (THB)',
  USD: 'ໂດລາ (USD)',
};

export function BulkPaymentModal({
  loan,
  isOfflineMode,
  isCloudSignedIn = false,
  hasConfiguredPin = false,
  isSubmitting = false,
  submitError = null,
  connectionWarning = null,
  onEnableOfflineMode,
  onClose,
  onProceedToConfirm,
}: BulkPaymentModalProps) {
  const todayIso = getTodayIso();
  const [selectedNos, setSelectedNos] = useState<number[]>([]);
  const [countInput, setCountInput] = useState<string>('');
  const [includeLateFees, setIncludeLateFees] = useState<boolean>(true);
  const [amountInput, setAmountInput] = useState<string>('');
  const [isAmountCustom, setIsAmountCustom] = useState<boolean>(false);
  const [channel, setChannel] = useState<PaymentChannel>('cash');
  const [overpaymentMode, setOverpaymentMode] = useState<BulkOverpaymentMode>('cascade_next');
  const [showPaidRows, setShowPaidRows] = useState<boolean>(false);

  const cur = resolveCurrency(loan?.currency);
  const curOption = CURRENCY_CONFIG[cur];

  const unpaidRows = useMemo(() => {
    if (!loan) return [];
    return loan.schedule.filter((r) => r.status !== 'paid' && getRowRemainingDue(r) > 0);
  }, [loan]);

  const paidRows = useMemo(() => {
    if (!loan) return [];
    return loan.schedule.filter((r) => r.status === 'paid' || getRowRemainingDue(r) <= 0);
  }, [loan]);

  // Initialize default selection (first 2 unpaid installments, or all if fewer than 2)
  useEffect(() => {
    if (!loan) return;
    const unpaid = loan.schedule.filter((r) => r.status !== 'paid' && getRowRemainingDue(r) > 0);
    const defaultCount = Math.min(unpaid.length, unpaid.length >= 2 ? 2 : 1);
    const defaults = unpaid.slice(0, defaultCount).map((r) => r.installmentNo);
    setSelectedNos(defaults);
    setCountInput(defaultCount > 0 ? String(defaultCount) : '');
    setIncludeLateFees(true);
    setIsAmountCustom(false);
    setChannel('cash');
    setOverpaymentMode('cascade_next');
    setShowPaidRows(false);
  }, [loan]);

  const selectionSummary = useMemo(() => {
    if (!loan) return null;
    return calculateBulkSelectionSummary({
      loan,
      installmentNos: selectedNos,
      todayIso,
      includeLateFees,
    });
  }, [loan, selectedNos, todayIso, includeLateFees]);

  // Keep amountInput synced with auto-calculated total unless user manually edited it
  useEffect(() => {
    if (!selectionSummary) return;
    if (!isAmountCustom) {
      setAmountInput(selectionSummary.totalDue > 0 ? String(selectionSummary.totalDue) : '');
    }
  }, [selectionSummary?.totalDue, isAmountCustom]);

  const parsedAmount = useMemo(() => {
    const cleaned = amountInput.replace(/[^0-9.]/g, '');
    const n = Number(cleaned);
    return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
  }, [amountInput]);

  // Live allocation preview (pure, zero side effects)
  const preview = useMemo(() => {
    if (!loan || !selectionSummary || selectionSummary.validInstallmentNos.length === 0 || parsedAmount <= 0) {
      return null;
    }
    return applyBulkLoanPayment({
      loan,
      installmentNos: selectionSummary.validInstallmentNos,
      paymentAmount: parsedAmount,
      includeLateFees,
      channel,
      overpaymentMode,
      receiptNo: 'PREVIEW',
      nowIso: new Date().toISOString(),
      todayIso,
    });
  }, [loan, selectionSummary, parsedAmount, includeLateFees, channel, overpaymentMode, todayIso]);

  if (!loan || !selectionSummary) return null;

  const selectedSet = new Set(selectionSummary.validInstallmentNos);
  const exactTotalDue = selectionSummary.totalDue;
  const isOverpayment = parsedAmount > exactTotalDue && exactTotalDue > 0;
  const isShortfall = parsedAmount > 0 && parsedAmount < exactTotalDue;
  const shortfallDiff = Math.max(0, exactTotalDue - parsedAmount);
  const overpaymentDiff = Math.max(0, parsedAmount - exactTotalDue);

  const selectFirstNUnpaid = (count: number) => {
    const clamped = Math.max(0, Math.min(unpaidRows.length, Math.round(count)));
    const next = unpaidRows.slice(0, clamped).map((r) => r.installmentNo);
    setSelectedNos(next);
    setCountInput(clamped > 0 ? String(clamped) : '');
    setIsAmountCustom(false);
  };

  const handleToggleInstallment = (installmentNo: number) => {
    setSelectedNos((prev) => {
      const exists = prev.includes(installmentNo);
      const next = exists
        ? prev.filter((n) => n !== installmentNo)
        : [...prev, installmentNo].sort((a, b) => a - b);
      setCountInput(next.length > 0 ? String(next.length) : '');
      return next;
    });
    setIsAmountCustom(false);
  };

  const handleCountInputChange = (raw: string) => {
    const digitsOnly = raw.replace(/[^0-9]/g, '');
    setCountInput(digitsOnly);
    if (!digitsOnly) {
      setSelectedNos([]);
      setIsAmountCustom(false);
      return;
    }
    const n = parseInt(digitsOnly, 10);
    if (!Number.isFinite(n) || n <= 0) {
      setSelectedNos([]);
      setIsAmountCustom(false);
      return;
    }
    selectFirstNUnpaid(n);
  };

  const canSubmit =
    !isSubmitting &&
    selectionSummary.validInstallmentNos.length > 0 &&
    parsedAmount > 0 &&
    Boolean(preview && preview.totalApplied > 0);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    onProceedToConfirm({
      loan,
      installmentNos: selectionSummary.validInstallmentNos,
      paymentAmount: parsedAmount,
      includeLateFees,
      channel,
      overpaymentMode,
    });
  };

  const quickCounts = [2, 3, 5].filter((n) => n < unpaidRows.length);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/45 backdrop-blur-md p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-payment-title"
    >
      <div className="w-[95vw] sm:w-full sm:max-w-2xl max-h-[92vh] bg-white/94 backdrop-blur-2xl border border-white/95 rounded-3xl shadow-[0_24px_48px_-12px_rgba(24,24,27,0.18)] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-200/70 bg-white/75 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <TactileIconBadge icon={Layers} tone="emerald" size="md" rounded="2xl" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="bulk-payment-title"
                  className="text-base sm:text-lg font-bold text-[#18181B] tracking-tight"
                >
                  ຈ່າຍຫຼາຍງວດ (ລົງເທື່ອດ່ຽວ)
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 border border-amber-200/90 text-[#B45309]">
                  {CURRENCY_BADGE_LABELS[cur]}
                </span>
              </div>
              <p className="text-xs text-[#4B5563] truncate mt-0.5">
                {loan.customerName} · <span className="font-num font-semibold text-[#B45309]">{loan.id}</span> · ຄົງເຫຼືອ{' '}
                <span className="font-num font-semibold text-[#18181B]">{unpaidRows.length}</span> /{' '}
                <span className="font-num">{loan.termCount}</span> ງວດ
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="ປິດໜ້າຕ່າງ"
            className="btn-tactile min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-white/85 hover:bg-white border border-zinc-200/80 text-[#4B5563] hover:text-[#18181B] cursor-pointer disabled:opacity-50 shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-5">
            {/* Offline / Warning / Error Notices */}
            {isOfflineMode && (
              <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200/90 flex items-start gap-2.5 text-xs text-[#92400E]">
                <WifiOff className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" aria-hidden="true" />
                <span>
                  ໂໝດອອບລາຍ: ລາຍການຊຳລະຫຼາຍງວດຈະຖືກບັນທຶກໄວ້ໃນເຄື່ອງ ແລະ ຄິວລໍຖ້າຊິ້ງຂຶ້ນ Cloud ອັດຕະໂນມັດເມື່ອກັບມາອອນລາຍ.
                </span>
              </div>
            )}

            {connectionWarning && !isOfflineMode && (
              <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-[#92400E]">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" aria-hidden="true" />
                  <span>{connectionWarning}</span>
                </div>
                {onEnableOfflineMode && (
                  <button
                    type="button"
                    onClick={onEnableOfflineMode}
                    className="btn-tactile px-3.5 py-1.5 min-h-[38px] rounded-full bg-[#18181B] text-white text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    ສະຫຼັບເປັນອອບລາຍ
                  </button>
                )}
              </div>
            )}

            {submitError && (
              <div className="p-3.5 rounded-2xl bg-red-50/95 border border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-[#B91C1C]">
                <div className="flex items-start gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span className="break-words">{submitError}</span>
                </div>
                {onEnableOfflineMode && !isOfflineMode && (
                  <button
                    type="button"
                    onClick={onEnableOfflineMode}
                    className="btn-tactile px-3.5 py-1.5 min-h-[38px] rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    ບັນທຶກແບບອອບລາຍແທນ
                  </button>
                )}
              </div>
            )}

            {/* Quick Count Selector */}
            <div className="p-4 rounded-2xl bg-zinc-50/85 border border-zinc-200/75 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label
                  htmlFor="bulk-installment-count"
                  className="text-xs sm:text-sm font-semibold text-[#18181B]"
                >
                  ຈຳນວນງວດທີ່ຕ້ອງການຈ່າຍ (ລວດດຽວ)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="bulk-installment-count"
                    type="text"
                    inputMode="numeric"
                    value={countInput}
                    onChange={(e) => handleCountInputChange(e.target.value)}
                    placeholder={`1–${unpaidRows.length}`}
                    className="w-24 px-3 py-2 min-h-[42px] text-center font-num font-bold text-sm bg-white border border-zinc-300 rounded-xl text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#059669]"
                  />
                  <span className="text-xs font-medium text-[#4B5563] whitespace-nowrap">
                    / {unpaidRows.length} ງວດຄ້າງ
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {quickCounts.map((n) => {
                  const isActive =
                    selectionSummary.validInstallmentNos.length === n &&
                    unpaidRows
                      .slice(0, n)
                      .every((r) => selectedSet.has(r.installmentNo));
                  return (
                    <button
                      key={n}
                      type="button"
                      onClick={() => selectFirstNUnpaid(n)}
                      className={`btn-tactile px-3.5 py-1.5 min-h-[38px] text-xs font-semibold rounded-full border cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-[#18181B] text-white border-[#18181B] shadow-xs'
                          : 'bg-white hover:bg-zinc-100 text-[#18181B] border-zinc-200/90'
                      }`}
                    >
                      ຈ່າຍ {n} ງວດ
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => selectFirstNUnpaid(unpaidRows.length)}
                  className={`btn-tactile px-3.5 py-1.5 min-h-[38px] text-xs font-semibold rounded-full border cursor-pointer transition-colors ${
                    selectionSummary.validInstallmentNos.length === unpaidRows.length &&
                    unpaidRows.length > 0
                      ? 'bg-[#059669] text-white border-[#059669] shadow-xs'
                      : 'bg-emerald-50/90 hover:bg-emerald-100 text-[#047857] border-emerald-200/90'
                  }`}
                >
                  ເລືອກທັງໝົດ ({unpaidRows.length} ງວດ)
                </button>
                {selectionSummary.validInstallmentNos.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedNos([]);
                      setCountInput('');
                      setIsAmountCustom(false);
                    }}
                    className="btn-tactile px-3 py-1.5 min-h-[38px] text-xs font-medium rounded-full text-[#6B7280] hover:text-[#18181B] hover:bg-white border border-transparent hover:border-zinc-200 cursor-pointer"
                  >
                    ລ້າງການເລືອກ
                  </button>
                )}
              </div>
            </div>

            {/* Interactive Unpaid Installments Checklist */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-[#4B5563] uppercase tracking-wider">
                  ເລືອກງວດທີ່ຍັງຄ້າງຊຳລະ ({selectionSummary.validInstallmentNos.length} ງວດທີ່ເລືອກ)
                </h3>
                {paidRows.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowPaidRows((v) => !v)}
                    className="text-[11px] font-medium text-[#047857] hover:underline cursor-pointer"
                  >
                    {showPaidRows
                      ? 'ເຊື່ອງງວດທີ່ຈ່າຍແລ້ວ'
                      : `ຊຳລະແລ້ວ ${paidRows.length} ງວດ (ລັອກກັນຈ່າຍຊ້ຳ)`}
                  </button>
                )}
              </div>

              <div className="max-h-56 overflow-y-auto overscroll-contain rounded-2xl border border-zinc-200/80 divide-y divide-zinc-100 bg-white/80">
                {unpaidRows.map((row) => {
                  const isChecked = selectedSet.has(row.installmentNo);
                  const remPrin = getRowRemainingPrincipal(row);
                  const remInt = getRowRemainingInterest(row);
                  const lateCalc = includeLateFees
                    ? calculateInstallmentLateFee(
                        row,
                        todayIso,
                        loan.dailyPenaltyRate,
                        loan.dailyPenaltyAmount,
                        cur
                      )
                    : { overdueDays: 0, lateFee: 0 };
                  const rowDueTotal = remPrin + remInt + lateCalc.lateFee;

                  return (
                    <label
                      key={row.installmentNo}
                      className={`flex items-center justify-between gap-3 px-3.5 py-3 cursor-pointer transition-colors select-none ${
                        isChecked ? 'bg-emerald-50/70' : 'hover:bg-zinc-50/80'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleInstallment(row.installmentNo)}
                          className="sr-only"
                        />
                        <span className="mt-0.5 shrink-0">
                          {isChecked ? (
                            <CheckSquare className="w-5 h-5 text-[#059669]" aria-hidden="true" />
                          ) : (
                            <Square className="w-5 h-5 text-zinc-400" aria-hidden="true" />
                          )}
                        </span>
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm">
                            <span className="font-bold text-[#18181B] font-num">
                              ງວດທີ #{row.installmentNo}
                            </span>
                            <span className="text-zinc-300">·</span>
                            <span className="text-xs font-num text-[#4B5563]">
                              {formatDateLao(row.dueDate)}
                            </span>
                            {row.status === 'overdue' && (
                              <span className="text-[11px] font-semibold text-[#DC2626]">
                                · ຄ້າງຊຳລະ
                              </span>
                            )}
                            {row.status === 'partial' && (
                              <span className="text-[11px] font-semibold text-[#B45309]">
                                · ຈ່າຍບາງສ່ວນແລ້ວ
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#6B7280] font-num tabular-nums">
                            ຕົ້ນທຶນ {formatCurrency(remPrin, cur)} + ດອກເບ້ຍ{' '}
                            {formatCurrency(remInt, cur)}
                            {lateCalc.lateFee > 0 && (
                              <span className="text-[#DC2626] font-semibold">
                                {' '}
                                + ປັບໃໝ {formatCurrency(lateCalc.lateFee, cur)} ({lateCalc.overdueDays}{' '}
                                ມື້)
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-num font-bold text-xs sm:text-sm text-[#18181B] tabular-nums">
                          {formatCurrency(rowDueTotal, cur)}
                        </div>
                      </div>
                    </label>
                  );
                })}

                {showPaidRows &&
                  paidRows.map((row) => (
                    <div
                      key={`paid-${row.installmentNo}`}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-zinc-50/90 opacity-60 cursor-not-allowed"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Check className="w-4 h-4 text-[#059669] shrink-0" aria-hidden="true" />
                        <div className="text-xs text-[#4B5563]">
                          <span className="font-num font-semibold">ງວດທີ #{row.installmentNo}</span> ·{' '}
                          <span className="font-num">{formatDateLao(row.dueDate)}</span>
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold text-[#047857] shrink-0">
                        ຊຳລະແລ້ວ (ປ້ອງກັນຈ່າຍຊ້ຳ)
                      </span>
                    </div>
                  ))}
              </div>
            </div>

            {/* Auto-Calculated Breakdown Card */}
            <div className="p-4 rounded-2xl bg-emerald-50/65 border border-emerald-200/80 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#047857]">ລາຍການທີ່ເລືອກ</span>
                <span className="font-num font-bold text-[#18181B]">
                  {selectionSummary.validInstallmentNos.length > 0
                    ? `${selectionSummary.installmentRangeLabel} (${selectionSummary.validInstallmentNos.length} ງວດ)`
                    : 'ກະລຸນາເລືອກຢ່າງໜ້ອຍ 1 ງວດ'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1 text-xs">
                <div className="p-2.5 rounded-xl bg-white/85 border border-white">
                  <div className="text-[11px] text-[#4B5563]">ຕົ້ນທຶນລວມ</div>
                  <div className="font-num font-bold text-sm text-[#18181B] tabular-nums mt-0.5">
                    {formatCurrency(selectionSummary.principalDue, cur)}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-white/85 border border-white">
                  <div className="text-[11px] text-[#4B5563]">ດອກເບ້ຍລວມ</div>
                  <div className="font-num font-bold text-sm text-[#047857] tabular-nums mt-0.5">
                    {formatCurrency(selectionSummary.interestDue, cur)}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-white/85 border border-white col-span-2 sm:col-span-1">
                  <div className="flex items-center justify-between gap-1 text-[11px] text-[#4B5563]">
                    <span>ຄ່າປັບໃໝ</span>
                    {(selectionSummary.lateFeeDue > 0 || !includeLateFees) && (
                      <button
                        type="button"
                        onClick={() => {
                          setIncludeLateFees((v) => !v);
                          setIsAmountCustom(false);
                        }}
                        className="text-[10px] font-semibold text-[#B45309] hover:underline cursor-pointer"
                      >
                        {includeLateFees ? 'ຍົກເວັ້ນ' : 'ຄິດໄລ່ຄືນ'}
                      </button>
                    )}
                  </div>
                  <div
                    className={`font-num font-bold text-sm tabular-nums mt-0.5 ${
                      selectionSummary.lateFeeDue > 0 ? 'text-[#DC2626]' : 'text-[#6B7280]'
                    }`}
                  >
                    {formatCurrency(selectionSummary.lateFeeDue, cur)}
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-emerald-200/70 flex items-baseline justify-between gap-2">
                <span className="text-xs sm:text-sm font-semibold text-[#18181B]">
                  ຍອດລວມຄຳນວນອັດຕະໂນມັດ
                </span>
                <span className="font-num font-bold text-lg sm:text-xl text-[#047857] tabular-nums">
                  {formatCurrency(exactTotalDue, cur)}
                </span>
              </div>
            </div>

            {/* Actual Received Amount Input */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="bulk-actual-amount"
                  className="text-xs sm:text-sm font-semibold text-[#18181B]"
                >
                  ຍອດຮັບຕົວຈິງ ({curOption.symbol} · {cur})
                </label>
                {isAmountCustom && exactTotalDue > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsAmountCustom(false);
                      setAmountInput(String(exactTotalDue));
                    }}
                    className="text-xs font-semibold text-[#B45309] hover:underline cursor-pointer"
                  >
                    ໃຊ້ຍອດພໍດີ ({formatCurrency(exactTotalDue, cur)})
                  </button>
                )}
              </div>

              <div className="relative">
                <input
                  id="bulk-actual-amount"
                  type="text"
                  inputMode="numeric"
                  value={amountInput}
                  onChange={(e) => {
                    setAmountInput(e.target.value.replace(/[^0-9]/g, ''));
                    setIsAmountCustom(true);
                  }}
                  placeholder="ປ້ອນຍອດເງິນທີ່ຮັບຈິງ..."
                  className="w-full px-4 py-3 pr-16 min-h-[50px] text-base sm:text-lg font-num font-bold tabular-nums bg-white border border-zinc-300 rounded-2xl text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#059669]"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-[#4B5563]">
                  {curOption.symbol}
                </span>
              </div>

              {/* Live Allocation Status Preview */}
              {preview && preview.totalApplied > 0 && (
                <div
                  className={`p-3 rounded-2xl text-xs space-y-1.5 border ${
                    isShortfall
                      ? 'bg-amber-50/85 border-amber-200 text-[#92400E]'
                      : isOverpayment
                        ? 'bg-sky-50/85 border-sky-200 text-[#0369A1]'
                        : 'bg-zinc-50/85 border-zinc-200/80 text-[#374151]'
                  }`}
                >
                  <div className="font-semibold">
                    {isShortfall
                      ? `ຈ່າຍບາງສ່ວນ / ຂາດ ${formatCurrency(shortfallDiff, cur)} ຈາກຍອດທີ່ເລືອກ`
                      : isOverpayment
                        ? `ຍອດເກີນ ${formatCurrency(overpaymentDiff, cur)} ຈາກງວດທີ່ເລືອກ`
                        : `ຊຳລະຄົບຕາມຍອດ ${preview.installmentRangeLabel}`}
                  </div>
                  <div className="font-num tabular-nums leading-relaxed">
                    {preview.fullyPaidInstallments.length > 0 && (
                      <span>
                        ປິດຄົບ {preview.fullyPaidInstallments.length} ງວດ (
                        {preview.fullyPaidInstallments.map((n) => `#${n}`).join(', ')})
                      </span>
                    )}
                    {preview.partialInstallments.length > 0 && (
                      <span>
                        {preview.fullyPaidInstallments.length > 0 ? ' · ' : ''}
                        ຈ່າຍບາງສ່ວນງວດ {preview.partialInstallments.map((n) => `#${n}`).join(', ')}
                      </span>
                    )}
                    {preview.changeReturned > 0 && (
                      <span> · ເງິນທອນ {formatCurrency(preview.changeReturned, cur)}</span>
                    )}
                  </div>
                  {preview.excessAppliedNote && (
                    <div className="font-medium">{preview.excessAppliedNote}</div>
                  )}
                  <div className="text-[11px] opacity-85 font-num tabular-nums">
                    ຍອດຄົງຄ້າງສັນຍາຫຼັງຊຳລະ: ຕົ້ນທຶນ{' '}
                    {formatCurrency(preview.remainingPrincipalAfter, cur)} · ລວມ{' '}
                    {formatCurrency(preview.remainingTotalAfter, cur)}
                  </div>
                </div>
              )}

              {/* Overpayment Mode Toggle */}
              {isOverpayment && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setOverpaymentMode('cascade_next')}
                    className={`p-3 rounded-2xl border text-left text-xs transition-colors cursor-pointer ${
                      overpaymentMode === 'cascade_next'
                        ? 'bg-[#18181B] text-white border-[#18181B]'
                        : 'bg-white text-[#18181B] border-zinc-200 hover:bg-zinc-50'
                    }`}
                  >
                    <div className="font-semibold">ຫັກສ່ວນເກີນເຂົ້າງວດຖັດໄປ</div>
                    <div className="text-[11px] opacity-80 mt-0.5">
                      ນຳຍອດເກີນໄປຊຳລະງວດຄ້າງຖັດໄປອັດຕະໂນມັດ
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOverpaymentMode('selected_only')}
                    className={`p-3 rounded-2xl border text-left text-xs transition-colors cursor-pointer ${
                      overpaymentMode === 'selected_only'
                        ? 'bg-[#18181B] text-white border-[#18181B]'
                        : 'bg-white text-[#18181B] border-zinc-200 hover:bg-zinc-50'
                    }`}
                  >
                    <div className="font-semibold">ເກັບສະເພາະງວດທີ່ເລືອກ</div>
                    <div className="text-[11px] opacity-80 mt-0.5">
                      ປິດສະເພາະງວດທີ່ເລືອກ · ສ່ວນເກີນຄືນເງິນທອນ
                    </div>
                  </button>
                </div>
              )}
            </div>

            {/* Payment Channel */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-[#18181B]">ຊ່ອງທາງຮັບເງິນ</span>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setChannel('cash')}
                  className={`btn-tactile min-h-[48px] px-3.5 py-2.5 rounded-2xl border flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold cursor-pointer ${
                    channel === 'cash'
                      ? 'bg-[#18181B] text-white border-[#18181B] shadow-sm'
                      : 'bg-white/85 text-[#18181B] border-zinc-200 hover:bg-white'
                  }`}
                >
                  <Banknote
                    className={`w-4 h-4 shrink-0 ${channel === 'cash' ? 'text-[#34D399]' : 'text-[#059669]'}`}
                    aria-hidden="true"
                  />
                  <span>ເງິນສົດ</span>
                </button>
                <button
                  type="button"
                  onClick={() => setChannel('transfer')}
                  className={`btn-tactile min-h-[48px] px-3.5 py-2.5 rounded-2xl border flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold cursor-pointer ${
                    channel === 'transfer'
                      ? 'bg-[#18181B] text-white border-[#18181B] shadow-sm'
                      : 'bg-white/85 text-[#18181B] border-zinc-200 hover:bg-white'
                  }`}
                >
                  <Building2
                    className={`w-4 h-4 shrink-0 ${channel === 'transfer' ? 'text-[#F59E0B]' : 'text-[#D97706]'}`}
                    aria-hidden="true"
                  />
                  <span>ໂອນຜ່ານທະນາຄານ</span>
                </button>
              </div>
            </div>

            {/* Atomic Save Assurance Note */}
            <div className="flex items-start gap-2 text-[11px] text-[#4B5563] bg-white/75 border border-zinc-200/70 rounded-2xl p-3">
              <ShieldCheck className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {isCloudSignedIn && !isOfflineMode
                  ? 'ລະບົບຈະອັບເດດທຸກງວດທີ່ເລືອກພ້ອມສ້າງໃບຮັບເງິນ ແລະ ປະຫວັດຫຼັກ 1 ລາຍການແບບລົງເທື່ອດ່ຽວ (Atomic Cloud Transaction) ບໍ່ນັບລາຍຮັບຊ້ຳຊ້ອນ ແລະ ສາມາດກົດຍົກເລີກໄດ້ພາຍຫຼັງ.'
                  : 'ລະບົບຈະອັບເດດທຸກງວດທີ່ເລືອກພ້ອມສ້າງໃບຮັບເງິນ ແລະ ປະຫວັດຫຼັກ 1 ລາຍການໃນຄັ້ງດຽວ ບໍ່ນັບລາຍຮັບຊ້ຳຊ້ອນ ແລະ ສາມາດກົດຍົກເລີກໄດ້ພາຍຫຼັງ.'}
              </span>
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="px-5 py-4 border-t border-zinc-200/70 bg-white/90 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="btn-tactile min-h-[46px] px-5 py-2.5 rounded-full bg-white hover:bg-zinc-50 border border-zinc-200 text-xs sm:text-sm font-semibold text-[#4B5563] cursor-pointer disabled:opacity-50"
            >
              ຍົກເລີກ
            </button>

            <button
              type="submit"
              disabled={!canSubmit}
              className="btn-tactile flex-1 sm:flex-initial min-h-[48px] px-6 py-2.5 rounded-full bg-[#059669] hover:bg-[#047857] disabled:bg-zinc-200 disabled:text-zinc-500 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                  <span>ກຳລັງບັນທຶກການຊຳລະ...</span>
                </>
              ) : (
                <>
                  <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {hasConfiguredPin ? 'ຢືນຢັນການຊຳລະ (PIN)' : 'ຢືນຢັນການຊຳລະ'}
                    {preview && preview.totalApplied > 0
                      ? ` · ${formatCurrency(preview.totalApplied, cur)}`
                      : ''}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
