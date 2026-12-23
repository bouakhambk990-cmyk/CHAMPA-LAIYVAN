import {
  BarChart3,
  Download,
  Landmark,
  Printer,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  CapitalSettings,
  CurrencyCode,
  LoanContract,
  OperatingExpenseRecord,
  PnLCarryForwardRecord,
  PnLPeriodMode,
} from '../types/loan';
import {
  calculatePortfolioAnalytics,
  calculateProfitAndLossReport,
  CURRENCY_CONFIG,
  formatCurrency,
  getActiveCurrenciesFromLoans,
  getAvailablePnLYears,
  getContractPhoneDisplay,
  getTodayIso,
  hasContractCollateral,
  LAO_MONTH_NAMES,
  resolveCurrency,
} from '../utils/loanMath';
import { CapitalReconciliationPanel } from './CapitalReconciliationPanel';
import { ProfitLossSection } from './ProfitLossSection';
import { ScrollReveal } from './ScrollReveal';
import { TactileIconBadge } from './TactileIconBadge';

interface ReportsViewProps {
  loans: LoanContract[];
  capitalSettings: CapitalSettings;
  operatingExpenses: Record<string, OperatingExpenseRecord>;
  pnlCarryForwards?: Record<string, PnLCarryForwardRecord>;
  canEditCapital?: boolean;
  onUpdateCapitalSettings: (params: {
    currency: CurrencyCode;
    newCapital: number;
    note?: string;
  }) => Promise<void> | void;
  onUpdateActualBalance: (
    currency: CurrencyCode,
    actualAmount: number | null
  ) => Promise<void> | void;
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

export function ReportsView({
  loans,
  capitalSettings,
  operatingExpenses,
  pnlCarryForwards = {},
  canEditCapital = true,
  onUpdateCapitalSettings,
  onUpdateActualBalance,
  onSaveOperatingExpense,
  onSaveCarryForward,
  onDeleteCarryForward,
}: ReportsViewProps) {
  const todayIso = getTodayIso();
  const activeCurrencies = useMemo(() => getActiveCurrenciesFromLoans(loans), [loans]);
  const [selectedCurrency, setSelectedCurrency] = useState<CurrencyCode>('LAK');

  const currentYear = Number(todayIso.slice(0, 4)) || new Date().getFullYear();
  const currentMonth = Number(todayIso.slice(5, 7)) || new Date().getMonth() + 1;
  const [pnlMode, setPnlMode] = useState<PnLPeriodMode>('monthly');
  const [pnlYear, setPnlYear] = useState<number>(currentYear);
  const [pnlMonth, setPnlMonth] = useState<number>(currentMonth);
  const [pnlCurrency, setPnlCurrency] = useState<CurrencyCode>('LAK');

  const availablePnlYears = useMemo(
    () => getAvailablePnLYears(loans, operatingExpenses, todayIso, pnlCarryForwards),
    [loans, operatingExpenses, todayIso, pnlCarryForwards]
  );

  const pnlReport = useMemo(
    () =>
      calculateProfitAndLossReport({
        loans,
        operatingExpenses,
        carryForwards: pnlCarryForwards,
        mode: pnlMode,
        year: pnlYear,
        month: pnlMonth,
        currency: pnlCurrency,
        todayIso,
      }),
    [loans, operatingExpenses, pnlCarryForwards, pnlMode, pnlYear, pnlMonth, pnlCurrency, todayIso]
  );

  const effectiveCurrency = activeCurrencies.includes(selectedCurrency)
    ? selectedCurrency
    : activeCurrencies[0];

  const analytics = useMemo(
    () => calculatePortfolioAnalytics(loans, todayIso, effectiveCurrency),
    [loans, todayIso, effectiveCurrency]
  );

  const perCurrencyOverview = useMemo(() => {
    return activeCurrencies.map((cur) => calculatePortfolioAnalytics(loans, todayIso, cur));
  }, [activeCurrencies, loans, todayIso]);

  const handleExportCsv = () => {
    const header = [
      'ລະຫັດສັນຍາ',
      'ຊື່ລູກຄ້າ',
      'ເບີໂທ',
      'ສະກຸນເງິນ',
      'ວົງເງິນກູ້',
      'ອັດຕາດອກເບ້ຍ',
      'ຄ່າປັບໃໝ/ມື້',
      'ຄະແນນສິນເຊື່ອ',
      'DTI (%)',
      'ຫຼັກຊັບຄ້ຳປະກັນ',
      'ສະຖານະໜີ້',
    ].join(',');

    const rows = loans.map((l) => {
      const cur = resolveCurrency(l.currency);
      return [
        l.id,
        `"${l.customerName}"`,
        `"${getContractPhoneDisplay(l.customerPhone)}"`,
        cur,
        l.principalAmount,
        `${l.monthlyInterestRate}%`,
        typeof l.dailyPenaltyAmount === 'number' && l.dailyPenaltyAmount > 0
          ? `${l.dailyPenaltyAmount} ${cur}`
          : `${l.dailyPenaltyRate ?? 0}%`,
        l.creditAnalysis?.creditScore ?? '-',
        l.creditAnalysis?.dtiRatio ?? '-',
        `"${hasContractCollateral(l) ? l.collateral!.description : ''}"`,
        l.status,
      ].join(',');
    });

    const pnlHeader = [
      `ສະຫຼຸບຜົນກຳໄລ-ຂາດທຶນ (${pnlReport.current.periodLabel} - ${pnlCurrency})`,
      'ດອກເບ້ຍຮັບ',
      'ຄ່າປັບ/ທຳນຽມ',
      'ລວມລາຍຮັບ',
      'ໜີ້ສູນ (>90 ມື້)',
      'ສຳຮອງໜີ້ສູນເພີ່ມ',
      'ຄ່າໃຊ້ຈ່າຍດຳເນີນງານ',
      'ລວມລາຍຈ່າຍ',
      'ຍອດຍົກມາ',
      'ກຳໄລ/ຂາດທຶນສຸດທິ',
      'ຍອດສະສົມ',
    ].join(',');

    const pnlOpeningRow = [
      `ຍອດຍົກມາຕົ້ນປີ ${pnlYear}`,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      pnlReport.openingCarryForward,
      '',
      pnlReport.openingCarryForward,
    ].join(',');

    const pnlMonthCsvRows = pnlReport.monthlyRows.map((m, idx) =>
      [
        `${LAO_MONTH_NAMES[idx]} ${pnlYear}`,
        m.interestCollected,
        m.penaltyCollected,
        m.totalIncome,
        m.badDebtLoss,
        m.provisionImpact,
        m.operatingExpenses,
        m.totalExpenses,
        m.openingBalance,
        m.netProfitLoss,
        m.cumulativeNet,
      ].join(',')
    );

    const pnlYearRow = [
      `ລວມທັງໝົດປີ ${pnlYear}`,
      pnlReport.yearlyTotals.interestCollected,
      pnlReport.yearlyTotals.penaltyCollected,
      pnlReport.yearlyTotals.totalIncome,
      pnlReport.yearlyTotals.badDebtLoss,
      pnlReport.yearlyTotals.provisionImpact,
      pnlReport.yearlyTotals.operatingExpenses,
      pnlReport.yearlyTotals.totalExpenses,
      pnlReport.yearlyTotals.openingBalance,
      pnlReport.yearlyTotals.netProfitLoss,
      pnlReport.yearlyTotals.cumulativeNet,
    ].join(',');

    const csv =
      '\uFEFF' +
      [pnlHeader, pnlOpeningRow, ...pnlMonthCsvRows, pnlYearRow, '', header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `champa-laiyvan-report-${todayIso}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="editorial-kicker text-[11px] font-semibold text-[#D97706] mb-1">
            ການວິເຄາະພອດສິນເຊື່ອ &amp; ບັນຊີ
          </p>
          <h1 className="text-2xl sm:text-[28px] font-bold text-[#18181B] tracking-tight">
            ລາຍງານ & ວິເຄາະພອດສິນເຊື່ອ
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0 print:hidden">
          <button
            type="button"
            onClick={handleExportCsv}
            className="btn-tactile min-h-[44px] px-4 py-2 bg-white/80 hover:bg-white border border-white/90 text-[#1F2937] text-xs font-semibold rounded-full inline-flex items-center gap-1.5 cursor-pointer shadow-2xs whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-[#D97706]" aria-hidden="true" />
            <span>ດາວໂຫຼດ CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-tactile min-h-[44px] px-4 py-2 bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-semibold rounded-full inline-flex items-center gap-1.5 cursor-pointer shadow-sm whitespace-nowrap"
          >
            <Printer className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />
            <span>ພິມບົດລາຍງານ</span>
          </button>
        </div>
      </div>

      {/* Capital Balance & Cash Flow Reconciliation Panel */}
      <CapitalReconciliationPanel
        loans={loans}
        capitalSettings={capitalSettings}
        operatingExpenses={operatingExpenses}
        pnlCarryForwards={pnlCarryForwards}
        canEditCapital={canEditCapital}
        onUpdateCapitalSettings={onUpdateCapitalSettings}
        onUpdateActualBalance={onUpdateActualBalance}
      />

      {/* Profit & Loss (Monthly / Yearly) Analytics */}
      <ProfitLossSection
        report={pnlReport}
        availableYears={availablePnlYears}
        operatingExpenses={operatingExpenses}
        canEdit={canEditCapital}
        onChangeMode={setPnlMode}
        onChangeYear={setPnlYear}
        onChangeMonth={setPnlMonth}
        onChangeCurrency={setPnlCurrency}
        onSaveOperatingExpense={onSaveOperatingExpense}
        onSaveCarryForward={onSaveCarryForward}
        onDeleteCarryForward={onDeleteCarryForward}
      />

      {activeCurrencies.length > 1 && (
        <ScrollReveal delayMs={100}>
          <section className="glass-surface rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-xs font-semibold text-[#4B5563]">
                ສະກຸນເງິນວິເຄາະ
              </h2>
              <div className="flex items-center gap-1 p-1 bg-white/65 border border-white/85 rounded-full overflow-x-auto">
                {activeCurrencies.map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setSelectedCurrency(cur)}
                    className={`btn-tactile px-3.5 py-2 min-h-[40px] text-xs font-semibold rounded-full whitespace-nowrap cursor-pointer ${
                      effectiveCurrency === cur
                        ? 'bg-[#18181B] text-white shadow-sm'
                        : 'text-[#4B5563] hover:text-[#18181B]'
                    }`}
                  >
                    {CURRENCY_CONFIG[cur].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {perCurrencyOverview.map((item) => (
                <button
                  key={item.currency}
                  type="button"
                  onClick={() => setSelectedCurrency(item.currency)}
                  className={`btn-tactile text-left p-4 rounded-2xl border cursor-pointer glass-card-hover ${
                    effectiveCurrency === item.currency
                      ? 'bg-amber-50/85 border-amber-300/80 shadow-sm'
                      : 'bg-white/60 border-white/85'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-[#6B7280]">
                    <span className="font-semibold text-[#18181B]">
                      {CURRENCY_CONFIG[item.currency].label}
                    </span>
                    <span className="font-num text-[#DC2626] font-semibold tabular-nums">
                      PAR30+: {item.par30Pct}%
                    </span>
                  </div>
                  <div className="text-base font-bold font-num text-[#18181B] mt-1 tabular-nums">
                    {formatCurrency(item.totalActivePrincipal, item.currency)}
                  </div>
                  <div className="text-[11px] text-[#6B7280] font-num mt-0.5 tabular-nums">
                    ສຳຮອງໜີ້: {formatCurrency(item.totalProvisionRequired, item.currency)}
                  </div>
                </button>
              ))}
            </div>
          </section>
        </ScrollReveal>
      )}

      <ScrollReveal delayMs={140}>
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
          <div className="glass-surface glass-card-hover rounded-3xl p-5 sm:p-6 space-y-2">
            <div className="flex items-center justify-between text-xs text-[#4B5563] font-medium">
              <span>ຄວາມສ່ຽງ PAR 1+</span>
              <TactileIconBadge icon={BarChart3} tone="orange" size="md" rounded="2xl" />
            </div>
            <div className="text-2xl font-bold font-num text-[#EA580C] tabular-nums">
              {analytics.par1Pct}%
            </div>
            <div className="text-xs text-[#6B7280] font-num tabular-nums">
              {formatCurrency(analytics.par1Amount, effectiveCurrency)}
            </div>
          </div>

          <div className="glass-surface glass-card-hover rounded-3xl p-5 sm:p-6 space-y-2">
            <div className="flex items-center justify-between text-xs text-[#4B5563] font-medium">
              <span>ໜີ້ເສຍ PAR 30+</span>
              <TactileIconBadge icon={ShieldAlert} tone="red" size="md" rounded="2xl" />
            </div>
            <div className="text-2xl font-bold font-num text-[#DC2626] tabular-nums">
              {analytics.par30Pct}%
            </div>
            <div className="text-xs text-[#6B7280] font-num tabular-nums">
              {formatCurrency(analytics.par30Amount, effectiveCurrency)}
            </div>
          </div>

          <div className="glass-surface glass-card-hover rounded-3xl p-5 sm:p-6 space-y-2">
            <div className="flex items-center justify-between text-xs text-[#4B5563] font-medium">
              <span>ສຳຮອງໜີ້ສູນເສຍ</span>
              <TactileIconBadge icon={ShieldCheck} tone="amber" size="md" rounded="2xl" />
            </div>
            <div className="text-2xl font-bold font-num text-[#D97706] tabular-nums">
              {formatCurrency(analytics.totalProvisionRequired, effectiveCurrency)}
            </div>
            <div className="text-xs text-[#6B7280]">
              {CURRENCY_CONFIG[effectiveCurrency].label}
            </div>
          </div>

          <div className="glass-surface glass-card-hover rounded-3xl p-5 sm:p-6 space-y-2">
            <div className="flex items-center justify-between text-xs text-[#4B5563] font-medium">
              <span>ຫຼັກຊັບຄຸ້ມຄອງໜີ້</span>
              <TactileIconBadge icon={Landmark} tone="emerald" size="md" rounded="2xl" />
            </div>
            <div className="text-2xl font-bold font-num text-[#047857] tabular-nums">
              {analytics.collateralCoveragePct}%
            </div>
            <div className="text-xs text-[#6B7280] font-num tabular-nums">
              {formatCurrency(analytics.totalCollateralValue, effectiveCurrency)}
            </div>
          </div>
        </section>
      </ScrollReveal>

      <ScrollReveal delayMs={180}>
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <div className="glass-surface glass-card-hover rounded-3xl p-5 flex items-center justify-between">
            <div>
              <div className="text-xs text-[#4B5563]">ຄະແນນສິນເຊື່ອສະເລ່ຍ</div>
              <div className="text-lg font-bold font-num text-[#18181B] mt-0.5 tabular-nums">
                {analytics.avgCreditScore} / 100
              </div>
            </div>
            <span className="text-xs font-semibold text-[#D97706] font-num tabular-nums">
              DTI {analytics.avgDtiRatio}%
            </span>
          </div>

          <div className="glass-surface glass-card-hover rounded-3xl p-5 flex items-center justify-between">
            <div>
              <div className="text-xs text-[#4B5563]">ຊຳລະກົງເວລາ</div>
              <div className="text-lg font-bold font-num text-[#047857] mt-0.5 tabular-nums">
                {analytics.onTimeInstallmentPct}%
              </div>
            </div>
            <span className="text-xs text-[#6B7280]">ງວດຕາມກຳນົດ</span>
          </div>

          <div className="glass-surface glass-card-hover rounded-3xl p-5 flex items-center justify-between">
            <div>
              <div className="text-xs text-[#4B5563]">ຄ່າປັບໃໝຄ້າງຮັບ</div>
              <div className="text-lg font-bold font-num text-[#DC2626] mt-0.5 tabular-nums">
                {formatCurrency(analytics.totalLateFeesAccrued, effectiveCurrency)}
              </div>
            </div>
            <span className="text-xs text-[#6B7280] font-num">
              {CURRENCY_CONFIG[effectiveCurrency].unitName}
            </span>
          </div>
        </section>
      </ScrollReveal>

      <ScrollReveal delayMs={220}>
        <section className="glass-surface rounded-3xl overflow-hidden">
          <div className="p-5 sm:px-6 border-b border-zinc-200/70 bg-white/50 flex items-center justify-between">
            <h2 className="text-base font-bold text-[#18181B]">
              ອາຍຸໜີ້ & ການສຳຮອງໜີ້ ({CURRENCY_CONFIG[effectiveCurrency].label})
            </h2>
          </div>

          <div className="overflow-x-auto overscroll-contain">
            <table className="w-full min-w-[640px] text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200/70 bg-white/45 text-xs font-semibold text-[#4B5563]">
                  <th className="py-3 px-4">ຊ່ວງອາຍຸໜີ້</th>
                  <th className="py-3 px-4">ການຈັດຊັ້ນໜີ້</th>
                  <th className="py-3 px-4 text-right">ຈຳນວນສັນຍາ</th>
                  <th className="py-3 px-4 text-right">ຕົ້ນທຶນຄົງຄ້າງ</th>
                  <th className="py-3 px-4 text-right">ສັດສ່ວນ (%)</th>
                  <th className="py-3 px-4 text-right">ອັດຕາສຳຮອງ</th>
                  <th className="py-3 px-4 text-right">ເງິນສຳຮອງຕ້ອງຕັ້ງ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200/60 text-xs sm:text-sm">
                {analytics.agingBuckets.map((bucket) => (
                  <tr key={bucket.key} className="hover:bg-white/65">
                    <td className="py-3 px-4 font-semibold text-[#18181B] whitespace-nowrap">
                      {bucket.label}
                    </td>
                    <td className="py-3 px-4 text-[#4B5563]">{bucket.classification}</td>
                    <td className="py-3 px-4 text-right font-num text-[#18181B] tabular-nums">
                      {bucket.loanCount}
                    </td>
                    <td className="py-3 px-4 text-right font-num font-medium text-[#18181B] whitespace-nowrap tabular-nums">
                      {formatCurrency(bucket.outstandingPrincipal, effectiveCurrency)}
                    </td>
                    <td className="py-3 px-4 text-right font-num text-[#4B5563] tabular-nums">
                      {bucket.sharePct}%
                    </td>
                    <td className="py-3 px-4 text-right font-num text-[#D97706] font-semibold tabular-nums">
                      {bucket.provisionRate}%
                    </td>
                    <td className="py-3 px-4 text-right font-num font-semibold text-[#18181B] whitespace-nowrap tabular-nums">
                      {formatCurrency(bucket.provisionRequired, effectiveCurrency)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-zinc-200/80 bg-white/75 text-sm font-bold text-[#18181B]">
                  <td className="py-3 px-4" colSpan={3}>
                    ລວມທັງໝົດ ({CURRENCY_CONFIG[effectiveCurrency].label})
                  </td>
                  <td className="py-3 px-4 text-right font-num whitespace-nowrap tabular-nums">
                    {formatCurrency(analytics.totalActivePrincipal, effectiveCurrency)}
                  </td>
                  <td className="py-3 px-4 text-right font-num tabular-nums">100%</td>
                  <td className="py-3 px-4 text-right font-num text-[#6B7280]">—</td>
                  <td className="py-3 px-4 text-right font-num text-[#D97706] whitespace-nowrap tabular-nums">
                    {formatCurrency(analytics.totalProvisionRequired, effectiveCurrency)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      </ScrollReveal>
    </div>
  );
}
