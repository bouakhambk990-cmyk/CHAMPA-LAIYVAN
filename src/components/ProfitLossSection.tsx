import {
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  Check,
  History,
  PencilLine,
  Receipt,
  RotateCcw,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  CurrencyCode,
  OperatingExpenseRecord,
  PnLPeriodMode,
  ProfitAndLossReport,
} from '../types/loan';
import {
  CURRENCY_CODES,
  CURRENCY_CONFIG,
  formatCurrency,
  formatMoneyInputText,
  formatYearMonthKey,
  LAO_MONTH_NAMES,
  parseMoneyInputText,
} from '../utils/loanMath';
import { ScrollReveal } from './ScrollReveal';
import { TactileIconBadge } from './TactileIconBadge';

interface ProfitLossSectionProps {
  report: ProfitAndLossReport;
  availableYears: number[];
  operatingExpenses: Record<string, OperatingExpenseRecord>;
  canEdit?: boolean;
  onChangeMode: (mode: PnLPeriodMode) => void;
  onChangeYear: (year: number) => void;
  onChangeMonth: (month: number) => void;
  onChangeCurrency: (currency: CurrencyCode) => void;
  onSaveOperatingExpense: (params: {
    periodKey: string;
    currency: CurrencyCode;
    amount: number;
    note?: string;
  }) => Promise<void> | void;
  onSaveCarryForward?: (params: {
    year: number;
    currency: CurrencyCode;
    openingBalance: number;
    note?: string;
  }) => Promise<void> | void;
  onDeleteCarryForward?: (params: {
    year: number;
    currency: CurrencyCode;
  }) => Promise<void> | void;
}

function formatSignedAmount(value: number, currency: CurrencyCode): string {
  if (value > 0) return `+${formatCurrency(value, currency)}`;
  if (value < 0) return `−${formatCurrency(Math.abs(value), currency)}`;
  return formatCurrency(0, currency);
}

function getSignedBadgeClasses(value: number): string {
  if (value > 0) return 'bg-emerald-50 text-emerald-700 border border-emerald-200/80';
  if (value < 0) return 'bg-rose-50 text-rose-700 border border-rose-200/80';
  return 'bg-slate-100/80 text-slate-600 border border-slate-200/80';
}

export function ProfitLossSection({
  report,
  availableYears,
  operatingExpenses,
  canEdit = true,
  onChangeMode,
  onChangeYear,
  onChangeMonth,
  onChangeCurrency,
  onSaveOperatingExpense,
  onSaveCarryForward,
  onDeleteCarryForward,
}: ProfitLossSectionProps) {
  const {
    mode,
    year,
    month,
    currency,
    openingCarryForward,
    carryForwardSource,
    carryForwardNote,
    current,
    monthlyRows,
    yearlyTotals,
  } = report;

  const [editMonthForYearly, setEditMonthForYearly] = useState<number>(month);
  useEffect(() => {
    if (mode === 'monthly') {
      setEditMonthForYearly(month);
    }
  }, [mode, month]);

  const targetEditMonth = mode === 'monthly' ? month : editMonthForYearly;
  const targetPeriodKey = formatYearMonthKey(year, targetEditMonth);
  const existingRecord = operatingExpenses[targetPeriodKey];
  const savedAmount = existingRecord?.amountsByCurrency?.[currency] ?? 0;
  const savedNote = existingRecord?.note ?? '';

  const [expenseInput, setExpenseInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setExpenseInput(
      savedAmount > 0 ? formatMoneyInputText(String(savedAmount), false) : ''
    );
    setNoteInput(savedNote);
  }, [savedAmount, savedNote, targetPeriodKey, currency]);

  const handleSaveExpense = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const amount =
        expenseInput.trim() === '' ? 0 : parseMoneyInputText(expenseInput, false);
      await onSaveOperatingExpense({
        periodKey: targetPeriodKey,
        currency,
        amount,
        note: noteInput.trim(),
      });
    } finally {
      setIsSaving(false);
    }
  };

  const [isCarryModalOpen, setIsCarryModalOpen] = useState(false);
  const [carryIsNegative, setCarryIsNegative] = useState(false);
  const [carryAmountInput, setCarryAmountInput] = useState('');
  const [carryNoteInput, setCarryNoteInput] = useState('');
  const [isSavingCarry, setIsSavingCarry] = useState(false);

  const allowDecimals = false;

  const openCarryForwardModal = () => {
    const absVal = Math.abs(openingCarryForward);
    setCarryIsNegative(openingCarryForward < 0);
    setCarryAmountInput(
      absVal > 0 ? formatMoneyInputText(String(absVal), allowDecimals) : ''
    );
    setCarryNoteInput(carryForwardSource === 'manual' ? (carryForwardNote ?? '') : '');
    setIsCarryModalOpen(true);
  };

  const handleCarryAmountChange = (rawValue: string) => {
    const trimmed = rawValue.trimStart();
    if (trimmed.startsWith('-') || trimmed.startsWith('−')) {
      setCarryIsNegative(true);
      setCarryAmountInput(formatMoneyInputText(trimmed.slice(1), allowDecimals));
      return;
    }
    if (trimmed.startsWith('+')) {
      setCarryIsNegative(false);
      setCarryAmountInput(formatMoneyInputText(trimmed.slice(1), allowDecimals));
      return;
    }
    setCarryAmountInput(formatMoneyInputText(rawValue, allowDecimals));
  };

  const handleSaveCarryForward = async () => {
    if (!onSaveCarryForward || isSavingCarry) return;
    setIsSavingCarry(true);
    try {
      const absAmount =
        carryAmountInput.trim() === ''
          ? 0
          : parseMoneyInputText(carryAmountInput, allowDecimals);
      const signed = absAmount === 0 ? 0 : carryIsNegative ? -absAmount : absAmount;
      await onSaveCarryForward({
        year,
        currency,
        openingBalance: signed,
        note: carryNoteInput.trim(),
      });
      setIsCarryModalOpen(false);
    } finally {
      setIsSavingCarry(false);
    }
  };

  const handleResetCarryForward = async () => {
    if (!onDeleteCarryForward || isSavingCarry) return;
    setIsSavingCarry(true);
    try {
      await onDeleteCarryForward({ year, currency });
      setIsCarryModalOpen(false);
    } finally {
      setIsSavingCarry(false);
    }
  };

  const isProfit = current.netProfitLoss > 0;
  const isLoss = current.netProfitLoss < 0;
  const comparisonUnit = mode === 'monthly' ? 'ເດືອນກ່ອນ' : 'ປີກ່ອນ';

  const openingSourceBadge =
    mode === 'monthly' && month > 1
      ? `ຈາກສິ້ນເດືອນ ${LAO_MONTH_NAMES[month - 2]}`
      : carryForwardSource === 'manual'
        ? 'ປ້ອນເອງ'
        : carryForwardSource === 'auto'
          ? `ອັດຕະໂນມັດຈາກປີ ${year - 1}`
          : 'ເລີ່ມຕົ້ນປີ';

  const yearSourceBadge =
    carryForwardSource === 'manual'
      ? 'ປ້ອນເອງ'
      : carryForwardSource === 'auto'
        ? `ຈາກປີ ${year - 1}`
        : 'ເລີ່ມຕົ້ນ';

  return (
    <ScrollReveal delayMs={60}>
      <section
        aria-label="ຜົນກຳໄລ ແລະ ຂາດທຶນ (Profit & Loss)"
        className="glass-surface rounded-3xl p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <TactileIconBadge
              icon={isLoss ? TrendingDown : TrendingUp}
              tone={isLoss ? 'red' : 'emerald'}
              size="sm"
            />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-[#18181B]">
                ຜົນກຳໄລ ແລະ ຂາດທຶນ (Profit &amp; Loss)
              </h2>
              <p className="text-[11px] text-[#6B7280] mt-0.5">
                {current.periodLabel} · {CURRENCY_CONFIG[currency].label}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
            <div className="flex items-center gap-1 p-1 bg-white/65 border border-white/85 rounded-full">
              <button
                type="button"
                onClick={() => onChangeMode('monthly')}
                className={`btn-tactile px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-full cursor-pointer whitespace-nowrap ${
                  mode === 'monthly'
                    ? 'bg-[#18181B] text-white shadow-2xs'
                    : 'text-[#4B5563] hover:text-[#18181B]'
                }`}
              >
                ລາຍເດືອນ
              </button>
              <button
                type="button"
                onClick={() => onChangeMode('yearly')}
                className={`btn-tactile px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-full cursor-pointer whitespace-nowrap ${
                  mode === 'yearly'
                    ? 'bg-[#18181B] text-white shadow-2xs'
                    : 'text-[#4B5563] hover:text-[#18181B]'
                }`}
              >
                ລາຍປີ
              </button>
            </div>

            {mode === 'monthly' && (
              <label className="inline-flex items-center gap-1.5 bg-white/80 border border-white/90 rounded-full px-3 py-1.5 min-h-[40px] shadow-2xs">
                <Calendar className="w-3.5 h-3.5 text-[#D97706] shrink-0" aria-hidden="true" />
                <select
                  aria-label="ເລືອກເດືອນ"
                  value={month}
                  onChange={(e) => onChangeMonth(Number(e.target.value))}
                  className="bg-transparent text-xs font-semibold text-[#18181B] focus:outline-none cursor-pointer pr-1"
                >
                  {LAO_MONTH_NAMES.map((name, idx) => (
                    <option key={name} value={idx + 1}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="inline-flex items-center gap-1.5 bg-white/80 border border-white/90 rounded-full px-3 py-1.5 min-h-[40px] shadow-2xs">
              <span className="text-[11px] font-medium text-[#6B7280]">ປີ</span>
              <select
                aria-label="ເລືອກປີ"
                value={year}
                onChange={(e) => onChangeYear(Number(e.target.value))}
                className="bg-transparent text-xs font-num font-bold text-[#18181B] focus:outline-none cursor-pointer pr-1"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex items-center gap-1 p-1 bg-white/65 border border-white/85 rounded-full">
              {CURRENCY_CODES.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => onChangeCurrency(code)}
                  className={`btn-tactile px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-full cursor-pointer whitespace-nowrap ${
                    currency === code
                      ? 'bg-[#18181B] text-white shadow-2xs'
                      : 'text-[#4B5563] hover:text-[#18181B]'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>

            {canEdit && onSaveCarryForward && (
              <button
                type="button"
                onClick={openCarryForwardModal}
                className="btn-tactile min-h-[40px] px-3.5 py-1.5 bg-white/85 hover:bg-white border border-amber-200/90 text-[#18181B] text-xs font-semibold rounded-full inline-flex items-center gap-1.5 cursor-pointer shadow-2xs whitespace-nowrap"
              >
                <History className="w-3.5 h-3.5 text-[#D97706]" aria-hidden="true" />
                <span>ຕັ້ງຄ່າຍອດຍົກມາຕົ້ນປີ</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 sm:p-5 rounded-2xl bg-white/60 border border-white/85 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#4B5563]">
                ລາຍຮັບທັງໝົດ (Income)
              </span>
              <TactileIconBadge icon={Wallet} tone="emerald" size="xs" />
            </div>
            <div className="text-xl sm:text-2xl font-bold font-num tabular-nums text-[#047857] break-words">
              +{formatCurrency(current.totalIncome, currency)}
            </div>
            <div className="text-[11px] text-[#6B7280] font-num tabular-nums break-words">
              ດອກເບ້ຍ {formatCurrency(current.interestCollected, currency)} · ຄ່າປັບ/ທຳນຽມ{' '}
              {formatCurrency(current.penaltyCollected, currency)}
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-white/60 border border-white/85 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#4B5563]">
                ລາຍຈ່າຍ &amp; ຕັ້ງສຳຮອງ (Expenses)
              </span>
              <TactileIconBadge icon={Receipt} tone="amber" size="xs" />
            </div>
            <div className="text-xl sm:text-2xl font-bold font-num tabular-nums text-[#D97706] break-words">
              −{formatCurrency(current.totalExpenses, currency)}
            </div>
            <div className="text-[11px] text-[#6B7280] font-num tabular-nums break-words">
              ໜີ້ສູນ {formatCurrency(current.badDebtLoss, currency)} · ສຳຮອງ{' '}
              {formatCurrency(current.provisionImpact, currency)} · ດຳເນີນງານ{' '}
              {formatCurrency(current.operatingExpenses, currency)}
            </div>
          </div>

          <div
            className={`p-4 sm:p-5 rounded-2xl border space-y-2 ${
              isProfit
                ? 'bg-emerald-50/85 border-emerald-200/80'
                : isLoss
                  ? 'bg-red-50/85 border-red-200/80'
                  : 'bg-white/60 border-white/85'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-xs font-bold ${
                  isProfit
                    ? 'text-[#047857]'
                    : isLoss
                      ? 'text-[#B91C1C]'
                      : 'text-[#1F2937]'
                }`}
              >
                {isProfit
                  ? 'ກຳໄລສຸດທິ (Net Profit)'
                  : isLoss
                    ? 'ຂາດທຶນສຸດທິ (Net Loss)'
                    : 'ເທົ່າທຶນ (Break-even)'}
              </span>

              {current.hasPreviousData && current.previousChangePct !== null && (
                <span
                  className={`inline-flex items-center gap-0.5 text-[11px] font-bold font-num tabular-nums whitespace-nowrap ${
                    current.previousChangePct >= 0
                      ? 'text-[#047857]'
                      : 'text-[#DC2626]'
                  }`}
                >
                  {current.previousChangePct >= 0 ? (
                    <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                  ) : (
                    <ArrowDownRight className="w-3 h-3" aria-hidden="true" />
                  )}
                  {current.previousChangePct >= 0 ? '+' : ''}
                  {current.previousChangePct}% vs {comparisonUnit}
                </span>
              )}
            </div>

            <div
              className={`text-xl sm:text-2xl font-bold font-num tabular-nums break-words ${
                isProfit
                  ? 'text-[#047857]'
                  : isLoss
                    ? 'text-[#DC2626]'
                    : 'text-[#18181B]'
              }`}
            >
              {isProfit ? '+' : isLoss ? '−' : ''}
              {formatCurrency(Math.abs(current.netProfitLoss), currency)}
            </div>

            <div className="text-[11px] text-[#4B5563] font-num tabular-nums">
              {current.hasPreviousData && current.previousNetProfitLoss !== null
                ? `${comparisonUnit}: ${current.previousNetProfitLoss < 0 ? '−' : ''}${formatCurrency(Math.abs(current.previousNetProfitLoss), currency)}`
                : 'ສູດ: (ດອກເບ້ຍ + ຄ່າປັບ) − (ໜີ້ສູນ + ສຳຮອງ + ຄ່າໃຊ້ຈ່າຍ)'}
            </div>
          </div>
        </div>

        {/* 3-point Carry Forward summary row */}
        <div className="rounded-2xl border border-slate-200/80 bg-gradient-to-br from-white/80 to-slate-50/75 p-3.5 sm:p-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-0 md:divide-x md:divide-slate-200/80">
            <div className="md:pr-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-semibold text-[#4B5563]">ຍອດຍົກມາ</span>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/75 whitespace-nowrap">
                    {openingSourceBadge}
                  </span>
                </div>
                {mode === 'yearly' || month === 1 ? (
                  carryForwardNote && carryForwardSource === 'manual' ? (
                    <p className="text-[11px] text-[#6B7280] mt-0.5 truncate max-w-[200px]">
                      {carryForwardNote}
                    </p>
                  ) : (
                    <p className="text-[11px] text-[#6B7280] mt-0.5">
                      ຕົ້ນປີ {year}
                    </p>
                  )
                ) : (
                  <p className="text-[11px] text-[#6B7280] mt-0.5">
                    ສະສົມຮອດທ້າຍເດືອນ {LAO_MONTH_NAMES[month - 2]}
                  </p>
                )}
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-xs sm:text-sm font-bold font-num tabular-nums whitespace-nowrap text-right shrink-0 ${getSignedBadgeClasses(current.openingBalance)}`}
              >
                {formatSignedAmount(current.openingBalance, currency)}
              </span>
            </div>

            <div className="md:px-4 pt-3 md:pt-0 border-t md:border-t-0 border-slate-200/70 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-xs font-semibold text-[#4B5563] block">
                  ຜົນງານງວດນີ້
                </span>
                <p className="text-[11px] text-[#6B7280] mt-0.5 truncate">
                  {current.periodLabel}
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-xs sm:text-sm font-bold font-num tabular-nums whitespace-nowrap text-right shrink-0 ${getSignedBadgeClasses(current.netProfitLoss)}`}
              >
                {formatSignedAmount(current.netProfitLoss, currency)}
              </span>
            </div>

            <div className="md:pl-4 pt-3 md:pt-0 border-t md:border-t-0 border-slate-200/70 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-xs font-bold text-[#18181B] block">
                  ຍອດສະສົມສຸດທິ
                </span>
                <p className="text-[11px] text-[#6B7280] mt-0.5">
                  ຍອດຍົກມາ + ຜົນງານງວດນີ້
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-sm sm:text-base font-bold font-num tabular-nums whitespace-nowrap text-right shrink-0 ${getSignedBadgeClasses(current.cumulativeNet)}`}
              >
                {formatSignedAmount(current.cumulativeNet, currency)}
              </span>
            </div>
          </div>
        </div>

        {canEdit && (
          <div className="pt-3.5 border-t border-dashed border-zinc-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3 print:hidden">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[#1F2937]">
                ຄ່າໃຊ້ຈ່າຍດຳເນີນງານ / ລາຍຈ່າຍອື່ນໆ:
              </span>
              {mode === 'yearly' ? (
                <select
                  aria-label="ເລືອກເດືອນເພື່ອບັນທຶກຄ່າໃຊ້ຈ່າຍ"
                  value={editMonthForYearly}
                  onChange={(e) => setEditMonthForYearly(Number(e.target.value))}
                  className="px-3 py-1.5 min-h-[36px] text-xs font-semibold bg-white/85 border border-white/95 text-[#1F2937] rounded-full focus:outline-none focus:ring-2 focus:ring-[#D97706] cursor-pointer"
                >
                  {LAO_MONTH_NAMES.map((name, idx) => (
                    <option key={name} value={idx + 1}>
                      {name} {year}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-xs font-semibold text-[#D97706]">
                  {LAO_MONTH_NAMES[month - 1]} {year}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                value={expenseInput}
                onChange={(e) =>
                  setExpenseInput(formatMoneyInputText(e.target.value, false))
                }
                placeholder={`ຈຳນວນ (${CURRENCY_CONFIG[currency].unitName})`}
                aria-label="ຄ່າໃຊ້ຈ່າຍດຳເນີນງານ"
                className="w-40 px-3.5 py-1.5 min-h-[40px] text-xs font-num font-semibold tabular-nums bg-white/85 border border-white/95 text-[#1F2937] rounded-full placeholder:text-[#6B7280] placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-[#D97706] shadow-2xs"
              />
              <input
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value.slice(0, 120))}
                placeholder="ໝາຍເຫດ (ເຊັ່ນ: ຄ່າໄຟ, ເງິນເດືອນ...)"
                aria-label="ໝາຍເຫດຄ່າໃຊ້ຈ່າຍດຳເນີນງານ"
                className="w-52 px-3.5 py-1.5 min-h-[40px] text-xs bg-white/85 border border-white/95 text-[#1F2937] rounded-full placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706] shadow-2xs"
              />
              <button
                type="button"
                onClick={handleSaveExpense}
                disabled={isSaving}
                className="btn-tactile min-h-[40px] px-4 py-1.5 text-xs font-semibold text-white bg-[#18181B] hover:bg-[#27272A] rounded-full inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Check className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
                <span>{isSaving ? 'ກຳລັງບັນທຶກ...' : 'ບັນທຶກລາຍຈ່າຍ'}</span>
              </button>
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-white/85 bg-white/65 overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-200/70 bg-white/55 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs sm:text-sm font-bold text-[#18181B]">
              ສະຫຼຸບຜົນກຳໄລ-ຂາດທຶນ 12 ເດືອນ · ປີ {year} ({CURRENCY_CONFIG[currency].label})
            </h3>
            <span className="text-[11px] text-[#6B7280] print:hidden">
              ກົດເລືອກແຖວເດືອນເພື່ອເບິ່ງ/ແກ້ໄຂລາຍລະອຽດເດືອນນັ້ນ
            </span>
          </div>

          <div className="overflow-x-auto overscroll-contain">
            <table className="w-full min-w-[880px] text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200/70 bg-white/45 text-[11px] sm:text-xs font-semibold text-[#4B5563]">
                  <th className="py-2.5 px-3.5">ເດືອນ</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">ດອກເບ້ຍຮັບ</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">ຄ່າປັບ/ທຳນຽມ</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">ລວມລາຍຮັບ</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">ໜີ້ສູນ &amp; ສຳຮອງ</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">ຄ່າໃຊ້ຈ່າຍດຳເນີນງານ</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">ກຳໄລ / ຂາດທຶນສຸດທິ</th>
                  <th className="py-2.5 px-3.5 text-right whitespace-nowrap">ຍອດສະສົມ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200/60 text-xs">
                <tr className="bg-amber-50/55 border-b border-amber-200/60">
                  <td colSpan={7} className="py-2.5 px-3.5 text-[#18181B]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold whitespace-nowrap">
                        ຍອດຍົກມາຕົ້ນປີ {year}
                      </span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/85 text-amber-700 border border-amber-200/80 whitespace-nowrap">
                        {yearSourceBadge}
                      </span>
                      {carryForwardSource === 'manual' && carryForwardNote && (
                        <span className="text-[11px] text-[#6B7280] truncate max-w-[260px]">
                          ({carryForwardNote})
                        </span>
                      )}
                      {canEdit && onSaveCarryForward && (
                        <button
                          type="button"
                          onClick={openCarryForwardModal}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold text-[#D97706] hover:bg-amber-100/80 transition-colors cursor-pointer print:hidden whitespace-nowrap"
                        >
                          <PencilLine className="w-3 h-3" aria-hidden="true" />
                          <span>ແກ້ໄຂ</span>
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                    <span
                      className={`inline-flex items-center justify-end px-2.5 py-0.5 rounded-full font-num tabular-nums font-bold whitespace-nowrap ${getSignedBadgeClasses(openingCarryForward)}`}
                    >
                      {formatSignedAmount(openingCarryForward, currency)}
                    </span>
                  </td>
                </tr>

                {monthlyRows.map((row, idx) => {
                  const mNum = idx + 1;
                  const isSelectedMonth = mode === 'monthly' && month === mNum;
                  const rowRiskLoss = row.badDebtLoss + row.provisionImpact;
                  const rowProfit = row.netProfitLoss > 0;
                  const rowLoss = row.netProfitLoss < 0;

                  return (
                    <tr
                      key={row.periodKey}
                      onClick={() => {
                        onChangeMode('monthly');
                        onChangeMonth(mNum);
                      }}
                      className={`transition-colors cursor-pointer ${
                        isSelectedMonth
                          ? 'bg-amber-50/85 font-semibold'
                          : 'hover:bg-white/75'
                      }`}
                    >
                      <td className="py-2.5 px-3.5 whitespace-nowrap text-[#18181B] font-medium">
                        <span className="inline-flex items-center gap-1.5">
                          {isSelectedMonth && (
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-[#D97706] shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          <span>{LAO_MONTH_NAMES[idx]}</span>
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-num tabular-nums text-[#1F2937] whitespace-nowrap">
                        {formatCurrency(row.interestCollected, currency)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-num tabular-nums text-[#4B5563] whitespace-nowrap">
                        {formatCurrency(row.penaltyCollected, currency)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-num tabular-nums font-semibold text-[#047857] whitespace-nowrap">
                        {formatCurrency(row.totalIncome, currency)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-num tabular-nums text-[#D97706] whitespace-nowrap">
                        {formatCurrency(rowRiskLoss, currency)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-num tabular-nums text-[#4B5563] whitespace-nowrap">
                        {formatCurrency(row.operatingExpenses, currency)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-num tabular-nums font-bold whitespace-nowrap ${
                          rowProfit
                            ? 'text-[#047857]'
                            : rowLoss
                              ? 'text-[#DC2626]'
                              : 'text-[#6B7280]'
                        }`}
                      >
                        {formatSignedAmount(row.netProfitLoss, currency)}
                      </td>
                      <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center justify-end px-2.5 py-0.5 rounded-full font-num tabular-nums font-bold whitespace-nowrap ${getSignedBadgeClasses(row.cumulativeNet)}`}
                        >
                          {formatSignedAmount(row.cumulativeNet, currency)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-zinc-200/80 bg-white/75 text-xs sm:text-sm font-bold text-[#18181B]">
                  <td className="py-3 px-3.5 whitespace-nowrap">ລວມປີ {year}</td>
                  <td className="py-3 px-3 text-right font-num tabular-nums whitespace-nowrap">
                    {formatCurrency(yearlyTotals.interestCollected, currency)}
                  </td>
                  <td className="py-3 px-3 text-right font-num tabular-nums whitespace-nowrap">
                    {formatCurrency(yearlyTotals.penaltyCollected, currency)}
                  </td>
                  <td className="py-3 px-3 text-right font-num tabular-nums text-[#047857] whitespace-nowrap">
                    {formatCurrency(yearlyTotals.totalIncome, currency)}
                  </td>
                  <td className="py-3 px-3 text-right font-num tabular-nums text-[#D97706] whitespace-nowrap">
                    {formatCurrency(
                      yearlyTotals.badDebtLoss + yearlyTotals.provisionImpact,
                      currency
                    )}
                  </td>
                  <td className="py-3 px-3 text-right font-num tabular-nums whitespace-nowrap">
                    {formatCurrency(yearlyTotals.operatingExpenses, currency)}
                  </td>
                  <td
                    className={`py-3 px-3 text-right font-num tabular-nums whitespace-nowrap ${
                      yearlyTotals.netProfitLoss > 0
                        ? 'text-[#047857]'
                        : yearlyTotals.netProfitLoss < 0
                          ? 'text-[#DC2626]'
                          : 'text-[#18181B]'
                    }`}
                  >
                    {formatSignedAmount(yearlyTotals.netProfitLoss, currency)}
                  </td>
                  <td className="py-3 px-3.5 text-right whitespace-nowrap">
                    <span
                      className={`inline-flex items-center justify-end px-2.5 py-1 rounded-full font-num tabular-nums font-bold whitespace-nowrap ${getSignedBadgeClasses(yearlyTotals.cumulativeNet)}`}
                    >
                      {formatSignedAmount(yearlyTotals.cumulativeNet, currency)}
                    </span>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </section>

      {isCarryModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4 print:hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="carry-forward-modal-title"
          onClick={() => !isSavingCarry && setIsCarryModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white/95 backdrop-blur-xl border border-white/90 shadow-2xl p-5 sm:p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="carry-forward-modal-title"
                  className="text-base font-bold text-[#18181B]"
                >
                  ຕັ້ງຄ່າຍອດຍົກມາຕົ້ນປີ {year}
                </h3>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  ສະກຸນເງິນ: {CURRENCY_CONFIG[currency].label} ({currency})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCarryModalOpen(false)}
                disabled={isSavingCarry}
                aria-label="ປິດໜ້າຕ່າງ"
                className="p-2 rounded-full text-[#6B7280] hover:text-[#18181B] hover:bg-slate-100 cursor-pointer transition-colors disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-slate-50/90 border border-slate-200/80 px-3.5 py-2.5 text-xs text-[#4B5563] space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span>ຄ່າປັດຈຸບັນ</span>
                <span
                  className={`px-2 py-0.5 rounded-full font-num tabular-nums font-bold ${getSignedBadgeClasses(openingCarryForward)}`}
                >
                  {formatSignedAmount(openingCarryForward, currency)}
                </span>
              </div>
              <p className="text-[11px] text-[#6B7280]">
                {carryForwardSource === 'manual'
                  ? 'ກຳລັງໃຊ້ຄ່າທີ່ປ້ອນເອງ (ແກ້ໄຂ ຫຼື ກັບໄປໃຊ້ຄ່າອັດຕະໂນມັດໄດ້).'
                  : carryForwardSource === 'auto'
                    ? `ລະບົບຄຳນວນອັດຕະໂນມັດຈາກຍອດສະສົມປີ ${year - 1} ແລະ ກ່ອນໜ້າ.`
                    : `ບໍ່ພົບຂໍ້ມູນປີ ${year - 1} — ທ່ານສາມາດປ້ອນຍອດຍົກມາເພື່ອເລີ່ມຕົ້ນປີໄດ້.`}
              </p>
            </div>

            <div className="space-y-3.5">
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100/90 border border-slate-200/70 rounded-full">
                <button
                  type="button"
                  onClick={() => setCarryIsNegative(false)}
                  className={`py-2 px-3 rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    !carryIsNegative
                      ? 'bg-emerald-600 text-white shadow-2xs'
                      : 'text-[#4B5563] hover:text-[#18181B]'
                  }`}
                >
                  ກຳໄລຍົກມາ (+)
                </button>
                <button
                  type="button"
                  onClick={() => setCarryIsNegative(true)}
                  className={`py-2 px-3 rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    carryIsNegative
                      ? 'bg-rose-600 text-white shadow-2xs'
                      : 'text-[#4B5563] hover:text-[#18181B]'
                  }`}
                >
                  ຂາດທຶນຍົກມາ (−)
                </button>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#1F2937]">
                  ຈຳນວນເງິນຍອດຍົກມາ ({CURRENCY_CONFIG[currency].unitName})
                </span>
                <div className="relative">
                  <span
                    className={`absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold font-num ${
                      carryIsNegative ? 'text-rose-600' : 'text-emerald-600'
                    }`}
                  >
                    {carryIsNegative ? '−' : '+'}
                  </span>
                  <input
                    type="text"
                    inputMode={allowDecimals ? 'decimal' : 'numeric'}
                    value={carryAmountInput}
                    onChange={(e) => handleCarryAmountChange(e.target.value)}
                    placeholder="0"
                    className="w-full pl-8 pr-4 py-2.5 min-h-[44px] text-sm font-num font-bold tabular-nums bg-white border border-slate-200 rounded-2xl text-[#18181B] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
                  />
                </div>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#1F2937]">
                  ໝາຍເຫດ (ບໍ່ບັງຄັບ)
                </span>
                <input
                  type="text"
                  value={carryNoteInput}
                  onChange={(e) => setCarryNoteInput(e.target.value.slice(0, 200))}
                  placeholder={`ເຊັ່ນ: ຍອດຍົກມາຈາກບັນຊີປີ ${year - 1}`}
                  className="w-full px-3.5 py-2.5 min-h-[42px] text-xs bg-white border border-slate-200 rounded-2xl text-[#18181B] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
                />
              </label>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2 pt-2">
              {carryForwardSource === 'manual' && onDeleteCarryForward ? (
                <button
                  type="button"
                  onClick={handleResetCarryForward}
                  disabled={isSavingCarry}
                  className="btn-tactile min-h-[40px] px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-full inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>ໃຊ້ຄ່າອັດຕະໂນມັດ</span>
                </button>
              ) : (
                <div />
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCarryModalOpen(false)}
                  disabled={isSavingCarry}
                  className="btn-tactile min-h-[40px] px-4 py-2 text-xs font-semibold text-[#4B5563] bg-white border border-slate-200 hover:bg-slate-50 rounded-full cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  ຍົກເລີກ
                </button>
                <button
                  type="button"
                  onClick={handleSaveCarryForward}
                  disabled={isSavingCarry}
                  className="btn-tactile min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-[#18181B] hover:bg-[#27272A] rounded-full inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Check className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
                  <span>{isSavingCarry ? 'ກຳລັງບັນທຶກ...' : 'ບັນທຶກຍອດຍົກມາ'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </ScrollReveal>
  );
}
