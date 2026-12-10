import {
  BarChart3,
  Download,
  Landmark,
  Printer,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { CurrencyCode, LoanContract } from '../types/loan';
import {
  calculatePortfolioAnalytics,
  CURRENCY_CONFIG,
  formatCurrency,
  getActiveCurrenciesFromLoans,
  getContractPhoneDisplay,
  getTodayIso,
  hasContractCollateral,
  resolveCurrency,
} from '../utils/loanMath';
import { TactileIconBadge } from './TactileIconBadge';

interface ReportsViewProps {
  loans: LoanContract[];
}

export function ReportsView({ loans }: ReportsViewProps) {
  const todayIso = getTodayIso();
  const activeCurrencies = useMemo(() => getActiveCurrenciesFromLoans(loans), [loans]);
  const [selectedCurrency, setSelectedCurrency] = useState<CurrencyCode>('LAK');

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

    const csv = '\uFEFF' + [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `champa-laiyvan-report-${todayIso}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 tracking-tight">
          ລາຍງານ & ວິເຄາະພອດສິນເຊື່ອ
        </h1>
        <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
          <button
            type="button"
            onClick={handleExportCsv}
            className="btn-tactile min-h-[44px] px-4 py-2 bg-white/75 backdrop-blur-md hover:bg-white border border-white/90 text-zinc-800 text-xs font-medium rounded-full inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <Download className="w-4 h-4 text-amber-700" aria-hidden="true" />
            <span>ດາວໂຫຼດ CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-tactile min-h-[44px] px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-xs font-medium rounded-full inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <Printer className="w-4 h-4 text-amber-300" aria-hidden="true" />
            <span>ພິມບົດລາຍງານ</span>
          </button>
        </div>
      </div>

      {/* Multi-Currency Selector & Overview Strip */}
      {activeCurrencies.length > 1 && (
        <section className="glass-surface rounded-3xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-xs font-semibold text-zinc-700">
              ສະກຸນເງິນວິເຄາະ
            </h2>
            <div className="flex items-center gap-1 p-1 bg-white/60 border border-white/85 rounded-full overflow-x-auto">
              {activeCurrencies.map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setSelectedCurrency(cur)}
                  className={`px-3.5 py-2 min-h-[44px] text-xs font-semibold rounded-full transition-all whitespace-nowrap cursor-pointer ${
                    effectiveCurrency === cur
                      ? 'bg-zinc-900 text-amber-50 shadow-sm'
                      : 'text-zinc-600 hover:text-zinc-900 hover:bg-white/70'
                  }`}
                >
                  {CURRENCY_CONFIG[cur].label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {perCurrencyOverview.map((item) => (
              <button
                key={item.currency}
                type="button"
                onClick={() => setSelectedCurrency(item.currency)}
                className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer glass-card-hover ${
                  effectiveCurrency === item.currency
                    ? 'bg-amber-500/14 border-amber-500/35 shadow-[0_10px_24px_-10px_rgba(217,119,6,0.22),inset_0_1px_1px_rgba(255,255,255,0.85)]'
                    : 'bg-white/55 border-white/60 border-t-white/95 border-l-white/95 shadow-[inset_0_1px_1px_rgba(255,255,255,0.85)]'
                }`}
              >
                <div className="flex items-center justify-between text-xs text-zinc-600">
                  <span className="font-semibold text-zinc-900">
                    {CURRENCY_CONFIG[item.currency].label}
                  </span>
                  <span className="font-num text-red-700 font-semibold tabular-nums">
                    PAR30+: {item.par30Pct}%
                  </span>
                </div>
                <div className="text-base font-bold font-num text-zinc-900 mt-1 tabular-nums">
                  {formatCurrency(item.totalActivePrincipal, item.currency)}
                </div>
                <div className="text-[11px] text-zinc-500 font-num mt-0.5 tabular-nums">
                  ສຳຮອງໜີ້: {formatCurrency(item.totalProvisionRequired, item.currency)}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Top Portfolio Quality KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="glass-surface glass-card-hover rounded-3xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-600 font-medium">
            <span>ຄວາມສ່ຽງ PAR 1+</span>
            <TactileIconBadge icon={BarChart3} tone="orange" size="md" rounded="2xl" />
          </div>
          <div className="text-2xl font-bold font-num text-orange-700 tabular-nums">
            {analytics.par1Pct}%
          </div>
          <div className="text-xs text-zinc-500 font-num tabular-nums">
            {formatCurrency(analytics.par1Amount, effectiveCurrency)}
          </div>
        </div>

        <div className="glass-surface glass-card-hover rounded-3xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-600 font-medium">
            <span>ໜີ້ເສຍ PAR 30+</span>
            <TactileIconBadge icon={ShieldAlert} tone="red" size="md" rounded="2xl" />
          </div>
          <div className="text-2xl font-bold font-num text-red-700 tabular-nums">
            {analytics.par30Pct}%
          </div>
          <div className="text-xs text-zinc-500 font-num tabular-nums">
            {formatCurrency(analytics.par30Amount, effectiveCurrency)}
          </div>
        </div>

        <div className="glass-surface glass-card-hover rounded-3xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-600 font-medium">
            <span>ສຳຮອງໜີ້ສູນເສຍ</span>
            <TactileIconBadge icon={ShieldCheck} tone="amber" size="md" rounded="2xl" />
          </div>
          <div className="text-2xl font-bold font-num text-zinc-900 tabular-nums">
            {formatCurrency(analytics.totalProvisionRequired, effectiveCurrency)}
          </div>
          <div className="text-xs text-zinc-500">
            {CURRENCY_CONFIG[effectiveCurrency].label}
          </div>
        </div>

        <div className="glass-surface glass-card-hover rounded-3xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-600 font-medium">
            <span>ຫຼັກຊັບຄຸ້ມຄອງໜີ້</span>
            <TactileIconBadge icon={Landmark} tone="emerald" size="md" rounded="2xl" />
          </div>
          <div className="text-2xl font-bold font-num text-emerald-700 tabular-nums">
            {analytics.collateralCoveragePct}%
          </div>
          <div className="text-xs text-zinc-500 font-num tabular-nums">
            {formatCurrency(analytics.totalCollateralValue, effectiveCurrency)}
          </div>
        </div>
      </section>

      {/* Secondary Quality Benchmarks */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-surface glass-card-hover rounded-3xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-zinc-600">ຄະແນນສິນເຊື່ອສະເລ່ຍ</div>
            <div className="text-lg font-bold font-num text-zinc-900 mt-0.5 tabular-nums">
              {analytics.avgCreditScore} / 100
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-amber-500/12 border border-amber-500/20 text-xs font-semibold text-amber-800 font-num tabular-nums">
            DTI {analytics.avgDtiRatio}%
          </span>
        </div>

        <div className="glass-surface glass-card-hover rounded-3xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-zinc-600">ຊຳລະກົງເວລາ</div>
            <div className="text-lg font-bold font-num text-emerald-700 mt-0.5 tabular-nums">
              {analytics.onTimeInstallmentPct}%
            </div>
          </div>
          <span className="text-xs text-zinc-500">ງວດຕາມກຳນົດ</span>
        </div>

        <div className="glass-surface glass-card-hover rounded-3xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-zinc-600">ຄ່າປັບໃໝຄ້າງຮັບ</div>
            <div className="text-lg font-bold font-num text-red-700 mt-0.5 tabular-nums">
              {formatCurrency(analytics.totalLateFeesAccrued, effectiveCurrency)}
            </div>
          </div>
          <span className="text-xs text-zinc-500 font-num">
            {CURRENCY_CONFIG[effectiveCurrency].unitName}
          </span>
        </div>
      </section>

      {/* Aging Report & Loan Loss Provisioning Table */}
      <section className="glass-surface rounded-3xl overflow-hidden">
        <div className="p-5 border-b border-zinc-200/60 flex items-center justify-between">
          <h2 className="text-base font-semibold text-zinc-900">
            ອາຍຸໜີ້ & ການສຳຮອງໜີ້ ({CURRENCY_CONFIG[effectiveCurrency].label})
          </h2>
        </div>

        <div className="overflow-x-auto overscroll-contain">
          <table className="w-full min-w-[640px] text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-200/60 bg-white/50 text-xs font-semibold text-zinc-600">
                <th className="py-3 px-4">ຊ່ວງອາຍຸໜີ້</th>
                <th className="py-3 px-4">ການຈັດຊັ້ນໜີ້</th>
                <th className="py-3 px-4 text-right">ຈຳນວນສັນຍາ</th>
                <th className="py-3 px-4 text-right">ຕົ້ນທຶນຄົງຄ້າງ</th>
                <th className="py-3 px-4 text-right">ສັດສ່ວນ (%)</th>
                <th className="py-3 px-4 text-right">ອັດຕາສຳຮອງ</th>
                <th className="py-3 px-4 text-right">ເງິນສຳຮອງຕ້ອງຕັ້ງ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200/50 text-xs sm:text-sm">
              {analytics.agingBuckets.map((bucket) => (
                <tr key={bucket.key} className="hover:bg-white/60">
                  <td className="py-3 px-4 font-semibold text-zinc-900 whitespace-nowrap">
                    {bucket.label}
                  </td>
                  <td className="py-3 px-4 text-zinc-700">{bucket.classification}</td>
                  <td className="py-3 px-4 text-right font-num text-zinc-800 tabular-nums">
                    {bucket.loanCount}
                  </td>
                  <td className="py-3 px-4 text-right font-num font-medium text-zinc-900 whitespace-nowrap tabular-nums">
                    {formatCurrency(bucket.outstandingPrincipal, effectiveCurrency)}
                  </td>
                  <td className="py-3 px-4 text-right font-num text-zinc-600 tabular-nums">
                    {bucket.sharePct}%
                  </td>
                  <td className="py-3 px-4 text-right font-num text-amber-800 font-medium tabular-nums">
                    {bucket.provisionRate}%
                  </td>
                  <td className="py-3 px-4 text-right font-num font-semibold text-zinc-900 whitespace-nowrap tabular-nums">
                    {formatCurrency(bucket.provisionRequired, effectiveCurrency)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-zinc-200/70 bg-white/60 text-sm font-bold text-zinc-900">
                <td className="py-3 px-4" colSpan={3}>
                  ລວມທັງໝົດ ({CURRENCY_CONFIG[effectiveCurrency].label})
                </td>
                <td className="py-3 px-4 text-right font-num whitespace-nowrap tabular-nums">
                  {formatCurrency(analytics.totalActivePrincipal, effectiveCurrency)}
                </td>
                <td className="py-3 px-4 text-right font-num tabular-nums">100%</td>
                <td className="py-3 px-4 text-right font-num text-zinc-500">—</td>
                <td className="py-3 px-4 text-right font-num text-amber-800 whitespace-nowrap tabular-nums">
                  {formatCurrency(analytics.totalProvisionRequired, effectiveCurrency)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
}
