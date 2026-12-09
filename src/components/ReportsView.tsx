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
  getTodayIso,
  resolveCurrency,
} from '../utils/loanMath';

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
        `"${l.customerPhone}"`,
        cur,
        l.principalAmount,
        `${l.monthlyInterestRate}%`,
        typeof l.dailyPenaltyAmount === 'number' && l.dailyPenaltyAmount > 0
          ? `${l.dailyPenaltyAmount} ${cur}`
          : `${l.dailyPenaltyRate ?? 0}%`,
        l.creditAnalysis?.creditScore ?? '-',
        l.creditAnalysis?.dtiRatio ?? '-',
        `"${l.collateral?.description ?? 'ບໍ່ມີ'}"`,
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
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 tracking-tight">
            ລາຍງານຂັ້ນສູງ, ອາຍຸໜີ້ (Aging) ແລະ ການສຳຮອງໜີ້ (Provisioning)
          </h1>
          <p className="text-sm text-zinc-600 mt-1">
            ວິເຄາະຄຸນນະພາບພອດສິນເຊື່ອ (PAR 1+ / PAR 30+), ມູນຄ່າຫຼັກຊັບຄ້ຳປະກັນ ແລະ ເງິນສຳຮອງໜີ້ແຍກຕາມສະກຸນເງິນ
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
          <button
            type="button"
            onClick={handleExportCsv}
            className="btn-tactile min-h-[44px] px-3.5 py-2 bg-white hover:bg-zinc-50 border border-zinc-200 text-zinc-800 text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4 text-amber-700" aria-hidden="true" />
            <span>ດາວໂຫຼດ CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-tactile min-h-[44px] px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4 text-amber-300" aria-hidden="true" />
            <span>ພິມບົດລາຍງານ</span>
          </button>
        </div>
      </div>

      {/* Multi-Currency Selector & Overview Strip */}
      {activeCurrencies.length > 1 && (
        <section className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-xs font-semibold text-zinc-700">
                ເລືອກສະກຸນເງິນເພື່ອວິເຄາະລາຍລະອຽດ (ແຍກຍອດຕາມສະກຸນເງິນຢ່າງຊັດເຈນ)
              </h2>
            </div>
            <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-xl overflow-x-auto">
              {activeCurrencies.map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setSelectedCurrency(cur)}
                  className={`px-3.5 py-2 min-h-[44px] text-xs font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                    effectiveCurrency === cur
                      ? 'bg-white text-zinc-900 shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-900'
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
                className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                  effectiveCurrency === item.currency
                    ? 'bg-amber-50/70 border-amber-300'
                    : 'bg-zinc-50 border-zinc-200 hover:bg-zinc-100/70'
                }`}
              >
                <div className="flex items-center justify-between text-xs text-zinc-600">
                  <span className="font-semibold text-zinc-900">
                    {CURRENCY_CONFIG[item.currency].label}
                  </span>
                  <span className="font-num text-red-700 font-medium">
                    PAR30+: {item.par30Pct}%
                  </span>
                </div>
                <div className="text-base font-bold font-num text-zinc-900 mt-1">
                  {formatCurrency(item.totalActivePrincipal, item.currency)}
                </div>
                <div className="text-[11px] text-zinc-500 font-num mt-0.5">
                  ສຳຮອງໜີ້: {formatCurrency(item.totalProvisionRequired, item.currency)}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Top Portfolio Quality KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-600 font-medium">
            <span>ຄວາມສ່ຽງ PAR 1+ ({effectiveCurrency})</span>
            <BarChart3 className="w-4 h-4 text-orange-600" aria-hidden="true" />
          </div>
          <div className="text-2xl font-bold font-num text-orange-700">
            {analytics.par1Pct}%
          </div>
          <div className="text-xs text-zinc-500 font-num">
            ຍອດສ່ຽງ {formatCurrency(analytics.par1Amount, effectiveCurrency)}
          </div>
        </div>

        <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-600 font-medium">
            <span>ໜີ້ເສຍ PAR 30+ ({effectiveCurrency})</span>
            <ShieldAlert className="w-4 h-4 text-red-600" aria-hidden="true" />
          </div>
          <div className="text-2xl font-bold font-num text-red-700">
            {analytics.par30Pct}%
          </div>
          <div className="text-xs text-zinc-500 font-num">
            ຍອດໜີ້ເສຍ {formatCurrency(analytics.par30Amount, effectiveCurrency)}
          </div>
        </div>

        <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-600 font-medium">
            <span>ສຳຮອງໜີ້ສົງໄສຈະສູນເສຍ</span>
            <ShieldCheck className="w-4 h-4 text-amber-700" aria-hidden="true" />
          </div>
          <div className="text-2xl font-bold font-num text-zinc-900">
            {formatCurrency(analytics.totalProvisionRequired, effectiveCurrency)}
          </div>
          <div className="text-xs text-zinc-500">
            ຄິດໄລ່ຕາມມາດຕະຖານ 5 ຊັ້ນໜີ້ ({CURRENCY_CONFIG[effectiveCurrency].label})
          </div>
        </div>

        <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-600 font-medium">
            <span>ຫຼັກຊັບຄຸ້ມຄອງໜີ້ (Coverage)</span>
            <Landmark className="w-4 h-4 text-emerald-700" aria-hidden="true" />
          </div>
          <div className="text-2xl font-bold font-num text-emerald-700">
            {analytics.collateralCoveragePct}%
          </div>
          <div className="text-xs text-zinc-500 font-num">
            ມູນຄ່າຫຼັກຊັບ {formatCurrency(analytics.totalCollateralValue, effectiveCurrency)}
          </div>
        </div>
      </section>

      {/* Secondary Quality Benchmarks */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#FAF9F5] border border-amber-200/80 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-zinc-600">ຄະແນນສິນເຊື່ອສະເລ່ຍ (Avg Score)</div>
            <div className="text-lg font-bold font-num text-zinc-900 mt-0.5">
              {analytics.avgCreditScore} / 100
            </div>
          </div>
          <span className="text-xs font-medium text-amber-800 font-num">
            DTI ສະເລ່ຍ {analytics.avgDtiRatio}%
          </span>
        </div>

        <div className="bg-[#FAF9F5] border border-amber-200/80 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-zinc-600">ອັດຕາການຊຳລະກົງເວລາ</div>
            <div className="text-lg font-bold font-num text-emerald-700 mt-0.5">
              {analytics.onTimeInstallmentPct}%
            </div>
          </div>
          <span className="text-xs text-zinc-500">ງວດທີ່ຊຳລະຕາມກຳນົດ</span>
        </div>

        <div className="bg-[#FAF9F5] border border-amber-200/80 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-zinc-600">ຄ່າປັບໃໝຊັກຊ້າຄ້າງຮັບສະສົມ</div>
            <div className="text-lg font-bold font-num text-red-700 mt-0.5">
              {formatCurrency(analytics.totalLateFeesAccrued, effectiveCurrency)}
            </div>
          </div>
          <span className="text-xs text-zinc-500 font-num">
            ສະກຸນເງິນ {CURRENCY_CONFIG[effectiveCurrency].unitName}
          </span>
        </div>
      </section>

      {/* Aging Report & Loan Loss Provisioning Table */}
      <section className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-zinc-200">
          <h2 className="text-base font-semibold text-zinc-900">
            ບົດລາຍງານອາຍຸໜີ້ (Aging Report) ແລະ ການສຳຮອງໜີ້ ({CURRENCY_CONFIG[effectiveCurrency].label})
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            ຈຳແນກຍອດຕົ້ນທຶນຄົງຄ້າງຕາມຈຳນວນວັນຄ້າງຊຳລະ ແລະ ອັດຕາຕັ້ງສຳຮອງຕາມມາດຕະຖານການບັນຊີ
          </p>
        </div>

        <div className="overflow-x-auto overscroll-contain">
          <table className="w-full min-w-[640px] text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-600">
                <th className="py-3 px-4">ຊ່ວງອາຍຸໜີ້</th>
                <th className="py-3 px-4">ການຈັດຊັ້ນໜີ້</th>
                <th className="py-3 px-4 text-right">ຈຳນວນສັນຍາ</th>
                <th className="py-3 px-4 text-right">ຕົ້ນທຶນຄົງຄ້າງ</th>
                <th className="py-3 px-4 text-right">ສັດສ່ວນ (%)</th>
                <th className="py-3 px-4 text-right">ອັດຕາສຳຮອງ</th>
                <th className="py-3 px-4 text-right">ເງິນສຳຮອງຕ້ອງຕັ້ງ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 text-xs sm:text-sm">
              {analytics.agingBuckets.map((bucket) => (
                <tr key={bucket.key} className="hover:bg-zinc-50/70">
                  <td className="py-3 px-4 font-semibold text-zinc-900 whitespace-nowrap">
                    {bucket.label}
                  </td>
                  <td className="py-3 px-4 text-zinc-700">{bucket.classification}</td>
                  <td className="py-3 px-4 text-right font-num text-zinc-800">
                    {bucket.loanCount}
                  </td>
                  <td className="py-3 px-4 text-right font-num font-medium text-zinc-900 whitespace-nowrap">
                    {formatCurrency(bucket.outstandingPrincipal, effectiveCurrency)}
                  </td>
                  <td className="py-3 px-4 text-right font-num text-zinc-600">
                    {bucket.sharePct}%
                  </td>
                  <td className="py-3 px-4 text-right font-num text-amber-800 font-medium">
                    {bucket.provisionRate}%
                  </td>
                  <td className="py-3 px-4 text-right font-num font-semibold text-zinc-900 whitespace-nowrap">
                    {formatCurrency(bucket.provisionRequired, effectiveCurrency)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-zinc-200 bg-zinc-50 text-sm font-bold text-zinc-900">
                <td className="py-3 px-4" colSpan={3}>
                  ລວມທັງໝົດພອດສິນເຊື່ອ ({CURRENCY_CONFIG[effectiveCurrency].label})
                </td>
                <td className="py-3 px-4 text-right font-num whitespace-nowrap">
                  {formatCurrency(analytics.totalActivePrincipal, effectiveCurrency)}
                </td>
                <td className="py-3 px-4 text-right font-num">100%</td>
                <td className="py-3 px-4 text-right font-num text-zinc-500">—</td>
                <td className="py-3 px-4 text-right font-num text-amber-800 whitespace-nowrap">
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
