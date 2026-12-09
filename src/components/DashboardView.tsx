import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Banknote,
  CalendarClock,
  CheckCircle2,
  Eye,
  Landmark,
  Pencil,
  Search,
  ShieldAlert,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { CurrencyCode, LoanContract, LoanStatus } from '../types/loan';
import {
  calculateInstallmentLateFee,
  daysBetweenIso,
  formatCurrency,
  formatDateLao,
  FREQUENCY_SHORT_LABELS,
  getActiveCurrenciesFromLoans,
  getNextUnpaidInstallment,
  getRemainingPrincipal,
  getRowPaidBaseTotal,
  getRowRemainingDue,
  getTodayIso,
  resolveCurrency,
  roundForCurrency,
} from '../utils/loanMath';
import { StatusText } from './StatusText';

interface DashboardViewProps {
  loans: LoanContract[];
  isAdminManager?: boolean;
  onCollectPayment: (loan: LoanContract) => void;
  onEarlyPayoff: (loan: LoanContract) => void;
  onInspectLoan: (loan: LoanContract) => void;
  onEditLoan?: (loan: LoanContract) => void;
  onDeleteLoan?: (loan: LoanContract) => void;
  onNavigateTab: (tab: 'dashboard' | 'contracts' | 'simulator' | 'notifications' | 'reports' | 'audit') => void;
  showPortfolioHeader?: boolean;
}

type StatusFilter = 'all' | LoanStatus;

function createEmptyCurrencyTotals(): Record<CurrencyCode, number> {
  return { LAK: 0, THB: 0, USD: 0 };
}

function MultiCurrencyKpiValue({
  totals,
  activeCurrencies,
  colorClass,
}: {
  totals: Record<CurrencyCode, number>;
  activeCurrencies: CurrencyCode[];
  colorClass: string;
}) {
  if (activeCurrencies.length <= 1) {
    const cur = activeCurrencies[0] ?? 'LAK';
    return (
      <div className={`text-xl sm:text-2xl font-bold font-num tabular-nums break-words ${colorClass}`}>
        {formatCurrency(totals[cur], cur)}
      </div>
    );
  }
  return (
    <div className="space-y-1">
      {activeCurrencies.map((cur) => (
        <div key={cur} className="flex items-baseline justify-between gap-2 min-w-0">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 shrink-0">
            {cur}
          </span>
          <span className={`text-base sm:text-lg font-bold font-num tabular-nums break-words text-right ${colorClass}`}>
            {formatCurrency(totals[cur], cur)}
          </span>
        </div>
      ))}
    </div>
  );
}

export function DashboardView({
  loans,
  isAdminManager = false,
  onCollectPayment,
  onEarlyPayoff,
  onInspectLoan,
  onEditLoan,
  onDeleteLoan,
  onNavigateTab,
  showPortfolioHeader = false,
}: DashboardViewProps) {
  const todayIso = getTodayIso();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const activeCurrencies = useMemo(() => getActiveCurrenciesFromLoans(loans), [loans]);

  const metrics = useMemo(() => {
    const outstandingByCurrency = createEmptyCurrencyTotals();
    const interestByCurrency = createEmptyCurrencyTotals();
    const dueSoonByCurrency = createEmptyCurrencyTotals();
    const nplByCurrency = createEmptyCurrencyTotals();
    let dueSoonCount = 0;
    let nplCount = 0;
    let activeCount = 0;

    for (const loan of loans) {
      const cur = resolveCurrency(loan.currency);
      interestByCurrency[cur] = roundForCurrency(
        interestByCurrency[cur] + loan.totalInterestPaid,
        cur
      );
      const remPrincipal = getRemainingPrincipal(loan);
      if (loan.status !== 'closed') {
        outstandingByCurrency[cur] = roundForCurrency(
          outstandingByCurrency[cur] + remPrincipal,
          cur
        );
        activeCount += 1;
      }

      const nextRow = getNextUnpaidInstallment(loan);
      if (loan.status === 'due_soon' || loan.status === 'overdue') {
        dueSoonCount += 1;
        if (nextRow) {
          dueSoonByCurrency[cur] = roundForCurrency(
            dueSoonByCurrency[cur] + getRowRemainingDue(nextRow),
            cur
          );
        }
      }
      if (loan.status === 'npl') {
        nplCount += 1;
        nplByCurrency[cur] = roundForCurrency(nplByCurrency[cur] + remPrincipal, cur);
      }
    }

    return {
      outstandingByCurrency,
      interestByCurrency,
      dueSoonByCurrency,
      dueSoonCount,
      nplByCurrency,
      nplCount,
      activeCount,
    };
  }, [loans]);

  const urgentNotifications = useMemo(() => {
    return loans
      .filter((l) => l.status === 'due_soon' || l.status === 'overdue' || l.status === 'npl')
      .map((l) => {
        const next = getNextUnpaidInstallment(l);
        const daysDelta = next ? daysBetweenIso(todayIso, next.dueDate) : 0;
        return { loan: l, next, daysDelta };
      })
      .sort((a, b) => a.daysDelta - b.daysDelta)
      .slice(0, 4);
  }, [loans, todayIso]);

  const filteredLoans = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return loans.filter((loan) => {
      if (statusFilter !== 'all' && loan.status !== statusFilter) return false;
      if (!q) return true;
      return (
        loan.id.toLowerCase().includes(q) ||
        loan.customerName.toLowerCase().includes(q) ||
        loan.customerPhone.toLowerCase().includes(q) ||
        loan.villageDistrict.toLowerCase().includes(q)
      );
    });
  }, [loans, searchQuery, statusFilter]);

  const filterButtons: { key: StatusFilter; label: string }[] = [
    { key: 'all', label: 'ທັງໝົດ' },
    { key: 'due_soon', label: 'ໃກ້ຮອດກຳນົດ' },
    { key: 'overdue', label: 'ກາຍກຳນົດ' },
    { key: 'npl', label: 'ໜີ້ເສຍ (NPL)' },
    { key: 'active', label: 'ປົກກະຕິ' },
    { key: 'closed', label: 'ປິດບັນຊີ' },
  ];

  return (
    <div className="space-y-6">
      {!showPortfolioHeader ? (
        <>
          {/* Page Intro */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 tracking-tight text-balance">
                ພາບລວມພອດສິນເຊື່ອ ແລະ ສະຖານະການເງິນ
              </h1>
              <p className="text-sm text-zinc-600 mt-1">
                ຕິດຕາມຕົ້ນທຶນຄົງຄ້າງ, ດອກເບ້ຍຮັບ, ງວດໃກ້ຮອດກຳນົດ ແລະ ຄວາມສ່ຽງໜີ້ເສຍແບບທັນທີ
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('simulator')}
              className="group btn-tactile inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-sm font-medium rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>ສ້າງສັນຍາ ແລະ ຈຳລອງ</span>
              <ArrowUpRight className="w-4 h-4 text-amber-300 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
            </button>
          </div>

          {/* 4 Color-Coded Summary Cards (Blue, Green, Orange, Red) */}
          <section aria-label="ບັດສະຫຼຸບຂໍ້ມູນການເງິນ" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* Blue: ຕົ້ນທຶນລວມ */}
            <div className="bg-white border border-zinc-200/90 hover:border-blue-300 rounded-2xl p-5 flex flex-col justify-between gap-3 transition-colors">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-zinc-600">ຕົ້ນທຶນລວມຄົງຄ້າງ</span>
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                  <Landmark className="w-4.5 h-4.5" aria-hidden="true" />
                </div>
              </div>
              <div>
                <MultiCurrencyKpiValue
                  totals={metrics.outstandingByCurrency}
                  activeCurrencies={activeCurrencies}
                  colorClass="text-blue-950"
                />
                <div className="text-xs text-zinc-500 mt-1.5 flex items-center gap-1.5">
                  <span className="text-blue-700 font-medium">ສີຟ້າ · ທຶນໝູນວຽນ</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-num">{metrics.activeCount} ສັນຍາເປີດຢູ່</span>
                </div>
              </div>
            </div>

            {/* Green: ດອກເບ້ຍຮັບ */}
            <div className="bg-white border border-zinc-200/90 hover:border-emerald-300 rounded-2xl p-5 flex flex-col justify-between gap-3 transition-colors">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-zinc-600">ດອກເບ້ຍຮັບສະສົມ</span>
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <TrendingUp className="w-4.5 h-4.5" aria-hidden="true" />
                </div>
              </div>
              <div>
                <MultiCurrencyKpiValue
                  totals={metrics.interestByCurrency}
                  activeCurrencies={activeCurrencies}
                  colorClass="text-emerald-900"
                />
                <div className="text-xs text-zinc-500 mt-1.5 flex items-center gap-1.5">
                  <span className="text-emerald-700 font-medium">ສີຂຽວ · ລາຍຮັບຈິງ</span>
                  <span aria-hidden="true">·</span>
                  <span>ຊຳລະສຳເລັດແລ້ວ</span>
                </div>
              </div>
            </div>

            {/* Orange: ຍອດໜີ້ຮອດກຳນົດ */}
            <div className="bg-white border border-zinc-200/90 hover:border-amber-300 rounded-2xl p-5 flex flex-col justify-between gap-3 transition-colors">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-zinc-600">ຍອດໜີ້ຮອດກຳນົດຊຳລະ</span>
                <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                  <CalendarClock className="w-4.5 h-4.5" aria-hidden="true" />
                </div>
              </div>
              <div>
                <MultiCurrencyKpiValue
                  totals={metrics.dueSoonByCurrency}
                  activeCurrencies={activeCurrencies}
                  colorClass="text-amber-900"
                />
                <div className="text-xs text-zinc-500 mt-1.5 flex items-center gap-1.5">
                  <span className="text-amber-700 font-medium">ສີສົ້ມ · ຕ້ອງຕິດຕາມ</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-num">{metrics.dueSoonCount} ສັນຍາ</span>
                </div>
              </div>
            </div>

            {/* Red: ໜີ້ເສຍ (NPL) */}
            <div className="bg-white border border-zinc-200/90 hover:border-red-300 rounded-2xl p-5 flex flex-col justify-between gap-3 transition-colors">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-zinc-600">ໜີ້ເສຍ (NPL &gt; 30 ວັນ)</span>
                <div className="w-9 h-9 rounded-xl bg-red-50 text-red-700 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-4.5 h-4.5" aria-hidden="true" />
                </div>
              </div>
              <div>
                <MultiCurrencyKpiValue
                  totals={metrics.nplByCurrency}
                  activeCurrencies={activeCurrencies}
                  colorClass="text-red-800"
                />
                <div className="text-xs text-zinc-500 mt-1.5 flex items-center gap-1.5">
                  <span className="text-red-700 font-medium">ສີແດງ · ຄວາມສ່ຽງສູງ</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-num">{metrics.nplCount} ສັນຍາ</span>
                </div>
              </div>
            </div>
          </section>

          {/* Proactive Notifications Strip */}
          {urgentNotifications.length > 0 && (
            <section className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5">
              <div className="flex items-center justify-between gap-4 mb-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-zinc-900">
                    ການແຈ້ງເຕືອນລ່ວງໜ້າ ແລະ ໜີ້ຕ້ອງເກັບກູ້ດ່ວນ
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('notifications')}
                  className="text-xs font-medium text-amber-800 hover:text-amber-900 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  ເບິ່ງທັງໝົດ
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {urgentNotifications.map(({ loan, next, daysDelta }) => (
                  <div
                    key={loan.id}
                    className="flex items-center justify-between gap-3 py-3 px-3.5 rounded-xl bg-[#FAF9F5] border border-amber-200/60"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-medium text-zinc-900">
                        <span className="break-words">{loan.customerName}</span>
                        <span className="text-zinc-400" aria-hidden="true">·</span>
                        <span className="font-num text-xs text-zinc-500 shrink-0">{loan.id}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <StatusText status={loan.status} daysDelta={daysDelta} />
                        {next && (
                          <>
                            <span className="text-zinc-300" aria-hidden="true">·</span>
                            <span className="text-xs text-zinc-600 font-num tabular-nums">
                              ງວດ {next.installmentNo}:{' '}
                              {formatCurrency(getRowRemainingDue(next), resolveCurrency(loan.currency))}
                              {next.status === 'partial' && ' (ຄ້າງຈ່າຍ)'}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onCollectPayment(loan)}
                      className="btn-tactile px-3.5 py-2 min-h-[44px] bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-xs font-medium rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      ຮັບຊຳລະ
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 tracking-tight">
              ລາຍການສັນຍາສິນເຊື່ອທັງໝົດ
            </h1>
            <p className="text-sm text-zinc-600 mt-1">
              ຈັດການການຮັບຊຳລະ, ກວດສອບຕາຕະລາງຜ່ອນຊຳລະ ແລະ ຊຳລະປິດບັນຊີກ່ອນກຳນົດ
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('simulator')}
            className="group btn-tactile inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-sm font-medium rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>ເພີ່ມສັນຍາໃໝ່</span>
            <ArrowUpRight className="w-4 h-4 text-amber-300 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Search & Segmented Status Filter */}
      <section className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-zinc-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ຄົ້ນຫາລະຫັດສັນຍາ (CP-...), ຊື່ລູກຄ້າ, ເບີໂທ..."
              className="w-full pl-9 pr-3 py-2.5 min-h-[44px] text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
            />
          </div>

          <div className="flex items-center gap-1.5 p-1 bg-zinc-100 rounded-xl overflow-x-auto">
            {filterButtons.map((btn) => (
              <button
                key={btn.key}
                type="button"
                onClick={() => setStatusFilter(btn.key)}
                className={`px-3.5 py-2 min-h-[44px] text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === btn.key
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        {/* Desktop Table View */}
        {filteredLoans.length === 0 ? (
          <div className="p-10 text-center">
            <AlertCircle className="w-8 h-8 text-zinc-400 mx-auto mb-2" aria-hidden="true" />
            <p className="text-sm font-medium text-zinc-900">ບໍ່ພົບສັນຍາສິນເຊື່ອທີ່ຄົ້ນຫາ</p>
            <p className="text-xs text-zinc-500 mt-1">
              ລອງປ່ຽນຄຳຄົ້ນຫາ ຫຼື ເລືອກສະຖານະທັງໝົດເພື່ອສະແດງລາຍການ
            </p>
          </div>
        ) : (
          <>
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50/80 text-xs font-semibold text-zinc-600">
                    <th className="py-3 px-4">ລະຫັດສັນຍາ / ລູກຄ້າ</th>
                    <th className="py-3 px-4">ປະເພດດອກເບ້ຍ</th>
                    <th className="py-3 px-4 text-right">ຕົ້ນທຶນຄົງຄ້າງ</th>
                    <th className="py-3 px-4 text-right">ງວດຖັດໄປ</th>
                    <th className="py-3 px-4">ວັນຄົບກຳນົດ</th>
                    <th className="py-3 px-4">ສະຖານະ</th>
                    <th className="py-3 px-4 text-right">ຈັດການ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-sm">
                  {filteredLoans.map((loan) => {
                    const cur = resolveCurrency(loan.currency);
                    const next = getNextUnpaidInstallment(loan);
                    const remPrincipal = getRemainingPrincipal(loan);
                    const daysDelta = next ? daysBetweenIso(todayIso, next.dueDate) : undefined;
                    const paidCount = loan.schedule.filter((s) => s.status === 'paid').length;
                    const { lateFee } = next
                      ? calculateInstallmentLateFee(
                          next,
                          todayIso,
                          loan.dailyPenaltyRate,
                          loan.dailyPenaltyAmount,
                          cur
                        )
                      : { lateFee: 0 };

                    return (
                      <tr key={loan.id} className="hover:bg-zinc-50/70 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-medium text-zinc-900">{loan.customerName}</div>
                          <div className="text-xs text-zinc-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                            <span className="font-num text-zinc-600">{loan.id}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-zinc-700">{cur}</span>
                            <span aria-hidden="true">·</span>
                            <span>{loan.customerPhone}</span>
                            {loan.creditAnalysis && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-num font-medium text-amber-800">
                                  ເກຣດ {loan.creditAnalysis.riskGrade} (DTI {loan.creditAnalysis.dtiRatio}%)
                                </span>
                              </>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-xs font-medium text-zinc-800">
                            {loan.interestMethod === 'flat' ? 'ຄົງທີ່ (Flat)' : 'ຫຼຸດຕົ້ນຫຼຸດດອກ'}
                          </div>
                          <div className="text-xs text-zinc-500 font-num mt-0.5">
                            {loan.monthlyInterestRate}% / {FREQUENCY_SHORT_LABELS[loan.frequency] ?? 'ລາຍເດືອນ'} · {paidCount}/{loan.termCount}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-num font-semibold text-zinc-900">
                          {formatCurrency(remPrincipal, cur)}
                        </td>
                        <td className="py-3 px-4 text-right font-num text-zinc-800">
                          <div>
                            {next
                              ? formatCurrency(getRowRemainingDue(next), cur)
                              : formatCurrency(0, cur)}
                          </div>
                          {next && next.status === 'partial' && (
                            <div className="text-[11px] text-amber-800 font-medium">
                              ຈ່າຍແລ້ວ {formatCurrency(getRowPaidBaseTotal(next), cur)}
                            </div>
                          )}
                          {lateFee > 0 && (
                            <div className="text-[11px] text-red-700">
                              +ປັບໃໝ {formatCurrency(lateFee, cur)}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-num text-xs text-zinc-600">
                          {next ? formatDateLao(next.dueDate) : 'ສຳເລັດແລ້ວ'}
                        </td>
                        <td className="py-3 px-4">
                          <StatusText status={loan.status} daysDelta={daysDelta} />
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => onInspectLoan(loan)}
                              title="ເບິ່ງຕາຕະລາງຜ່ອນຊຳລະ"
                              className="btn-tactile px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 border border-zinc-200 rounded-lg inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>ຕາຕະລາງ</span>
                            </button>
                            {loan.status !== 'closed' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onCollectPayment(loan)}
                                  className="btn-tactile px-2.5 py-1.5 text-xs font-medium text-amber-50 bg-zinc-900 hover:bg-zinc-800 rounded-lg inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <Banknote className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                                  <span>ຮັບຊຳລະ</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onEarlyPayoff(loan)}
                                  className="btn-tactile px-2.5 py-1.5 text-xs font-medium text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  ປິດບັນຊີກ່ອນກຳນົດ
                                </button>
                              </>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs text-emerald-700 font-medium px-2">
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>ຄົບຖ້ວນ</span>
                              </span>
                            )}
                            {isAdminManager && onEditLoan && (
                              <button
                                type="button"
                                onClick={() => onEditLoan(loan)}
                                title="ແກ້ໄຂຂໍ້ມູນສັນຍາ ແລະ ລູກຄ້າ"
                                className="btn-tactile px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>ແກ້ໄຂ</span>
                              </button>
                            )}
                            {isAdminManager && onDeleteLoan && (
                              <button
                                type="button"
                                onClick={() => onDeleteLoan(loan)}
                                title="ລຶບສັນຍານີ້"
                                className="btn-tactile px-2.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>ລຶບ</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Single-Column Card List View */}
            <div className="lg:hidden grid grid-cols-1 divide-y divide-zinc-200">
              {filteredLoans.map((loan) => {
                const cur = resolveCurrency(loan.currency);
                const next = getNextUnpaidInstallment(loan);
                const remPrincipal = getRemainingPrincipal(loan);
                const daysDelta = next ? daysBetweenIso(todayIso, next.dueDate) : undefined;
                const paidCount = loan.schedule.filter((s) => s.status === 'paid').length;

                return (
                  <div key={loan.id} className="p-4 space-y-3.5">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-base text-zinc-900 break-words leading-snug">
                          {loan.customerName}
                        </div>
                        <div className="text-xs text-zinc-500 mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span className="font-num tabular-nums">{loan.id}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-zinc-700">{cur}</span>
                          <span aria-hidden="true">·</span>
                          <span>{loan.interestMethod === 'flat' ? 'ຄົງທີ່' : 'ຫຼຸດຕົ້ນຫຼຸດດອກ'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-num tabular-nums">
                            {paidCount}/{loan.termCount} ງວດ
                          </span>
                        </div>
                      </div>
                      <div className="shrink-0">
                        <StatusText status={loan.status} daysDelta={daysDelta} />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                      <div className="min-w-0">
                        <div className="text-zinc-500">ຕົ້ນທຶນຄົງຄ້າງ</div>
                        <div className="font-num tabular-nums font-bold text-sm text-zinc-900 mt-0.5 break-words">
                          {formatCurrency(remPrincipal, cur)}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-zinc-500 truncate">
                          {next
                            ? `ງວດທີ ${next.installmentNo} (${formatDateLao(next.dueDate)})`
                            : 'ສະຖານະ'}
                        </div>
                        <div className="font-num tabular-nums font-bold text-sm text-zinc-900 mt-0.5 break-words">
                          {next ? formatCurrency(getRowRemainingDue(next), cur) : 'ປິດບັນຊີແລ້ວ'}
                        </div>
                        {next && next.status === 'partial' && (
                          <div className="text-[11px] text-amber-800 font-medium">
                            ຈ່າຍແລ້ວ {formatCurrency(getRowPaidBaseTotal(next), cur)}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => onInspectLoan(loan)}
                        className="btn-tactile flex-1 min-w-[130px] min-h-[44px] px-3.5 py-2.5 text-xs font-medium text-zinc-700 bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 rounded-xl whitespace-nowrap cursor-pointer"
                      >
                        ເບິ່ງຕາຕະລາງ
                      </button>
                      {loan.status !== 'closed' && (
                        <>
                          <button
                            type="button"
                            onClick={() => onCollectPayment(loan)}
                            className="btn-tactile flex-1 min-w-[130px] min-h-[44px] px-3.5 py-2.5 text-xs font-medium text-amber-50 bg-zinc-900 hover:bg-zinc-800 rounded-xl whitespace-nowrap cursor-pointer"
                          >
                            ຮັບຊຳລະເງິນ
                          </button>
                          <button
                            type="button"
                            onClick={() => onEarlyPayoff(loan)}
                            className="btn-tactile w-full min-h-[44px] px-3.5 py-2.5 text-xs font-medium text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-xl whitespace-nowrap cursor-pointer"
                          >
                            ຊຳລະປິດບັນຊີກ່ອນກຳນົດ
                          </button>
                        </>
                      )}
                      {isAdminManager && onEditLoan && (
                        <button
                          type="button"
                          onClick={() => onEditLoan(loan)}
                          className="btn-tactile flex-1 min-h-[44px] px-3.5 py-2.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>ແກ້ໄຂ</span>
                        </button>
                      )}
                      {isAdminManager && onDeleteLoan && (
                        <button
                          type="button"
                          onClick={() => onDeleteLoan(loan)}
                          className="btn-tactile flex-1 min-h-[44px] px-3.5 py-2.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>ລຶບ</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
