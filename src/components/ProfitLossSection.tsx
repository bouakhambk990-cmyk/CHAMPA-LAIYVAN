import {
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  Check,
  Receipt,
  TrendingDown,
  TrendingUp,
  Wallet,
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
}: ProfitLossSectionProps) {
  const { mode, year, month, currency, current, monthlyRows, yearlyTotals } = report;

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

  const isProfit = current.netProfitLoss > 0;
  const isLoss = current.netProfitLoss < 0;
  const comparisonUnit = mode === 'monthly' ? 'ເດືອນກ່ອນ' : 'ປີກ່ອນ';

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
            <table className="w-full min-w-[760px] text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200/70 bg-white/45 text-[11px] sm:text-xs font-semibold text-[#4B5563]">
                  <th className="py-2.5 px-3.5">ເດືອນ</th>
                  <th className="py-2.5 px-3 text-right">ດອກເບ້ຍຮັບ</th>
                  <th className="py-2.5 px-3 text-right">ຄ່າປັບ/ທຳນຽມ</th>
                  <th className="py-2.5 px-3 text-right">ລວມລາຍຮັບ</th>
                  <th className="py-2.5 px-3 text-right">ໜີ້ສູນ &amp; ສຳຮອງ</th>
                  <th className="py-2.5 px-3 text-right">ຄ່າໃຊ້ຈ່າຍດຳເນີນງານ</th>
                  <th className="py-2.5 px-3.5 text-right">ກຳໄລ / ຂາດທຶນສຸດທິ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200/60 text-xs">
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
                        className={`py-2.5 px-3.5 text-right font-num tabular-nums font-bold whitespace-nowrap ${
                          rowProfit
                            ? 'text-[#047857]'
                            : rowLoss
                              ? 'text-[#DC2626]'
                              : 'text-[#6B7280]'
                        }`}
                      >
                        {rowProfit ? '+' : rowLoss ? '−' : ''}
                        {formatCurrency(Math.abs(row.netProfitLoss), currency)}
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
                    className={`py-3 px-3.5 text-right font-num tabular-nums whitespace-nowrap ${
                      yearlyTotals.netProfitLoss > 0
                        ? 'text-[#047857]'
                        : yearlyTotals.netProfitLoss < 0
                          ? 'text-[#DC2626]'
                          : 'text-[#18181B]'
                    }`}
                  >
                    {yearlyTotals.netProfitLoss > 0
                      ? '+'
                      : yearlyTotals.netProfitLoss < 0
                        ? '−'
                        : ''}
                    {formatCurrency(Math.abs(yearlyTotals.netProfitLoss), currency)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </section>
    </ScrollReveal>
  );
}
