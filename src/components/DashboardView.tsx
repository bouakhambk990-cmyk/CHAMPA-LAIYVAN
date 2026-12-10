import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Archive,
  Banknote,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Eye,
  FileText,
  Landmark,
  Pencil,
  ReceiptText,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { CapitalSettings, CurrencyCode, LoanContract, LoanStatus } from '../types/loan';
import {
  calculateCapitalReconciliation,
  calculateInstallmentLateFee,
  CURRENCY_CODES,
  CURRENCY_CONFIG,
  daysBetweenIso,
  formatCurrency,
  getActiveCurrenciesFromLoans,
  getContractAddressDisplay,
  getContractPhoneDisplay,
  getFrequencyShortLabel,
  getLoanDocKey,
  getNextUnpaidInstallment,
  getRemainingPrincipal,
  getRowPaidBaseTotal,
  getRowRemainingDue,
  getTodayIso,
  resolveCurrency,
  roundForCurrency,
} from '../utils/loanMath';
import { CapitalReconciliationModal } from './CapitalReconciliationPanel';
import { StatusText } from './StatusText';
import { TactileIconBadge } from './TactileIconBadge';

interface DashboardViewProps {
  loans: LoanContract[];
  capitalSettings: CapitalSettings;
  canEditCapital?: boolean;
  isAdminManager?: boolean;
  onUpdateCapitalSettings: (params: {
    currency: CurrencyCode;
    newCapital: number;
    note?: string;
  }) => Promise<void> | void;
  onUpdateActualBalance: (
    currency: CurrencyCode,
    actualAmount: number | null
  ) => Promise<void> | void;
  onCollectPayment: (loan: LoanContract) => void;
  onEarlyPayoff: (loan: LoanContract) => void;
  onInspectLoan: (loan: LoanContract) => void;
  onOpenReceipt?: (loan: LoanContract) => void;
  onPrintContract?: (loan: LoanContract) => void;
  onEditLoan?: (loan: LoanContract) => void;
  onDeleteLoan?: (loan: LoanContract) => void;
  onNavigateTab: (tab: 'dashboard' | 'contracts' | 'simulator' | 'notifications' | 'reports' | 'audit') => void;
  showPortfolioHeader?: boolean;
}

type StatusFilter = 'all' | LoanStatus | 'archived';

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
      <div className={`text-2xl sm:text-[26px] font-bold font-num tabular-nums break-words leading-tight ${colorClass}`}>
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

function hasAnyPayment(loan: LoanContract): boolean {
  return loan.schedule.some(
    (r) =>
      r.status === 'paid' ||
      r.status === 'partial' ||
      (r.paidAmount ?? 0) > 0 ||
      (r.partialPayments && r.partialPayments.length > 0)
  );
}

export function DashboardView({
  loans,
  capitalSettings,
  canEditCapital = true,
  isAdminManager = false,
  onUpdateCapitalSettings,
  onUpdateActualBalance,
  onCollectPayment,
  onEarlyPayoff,
  onInspectLoan,
  onOpenReceipt,
  onPrintContract,
  onEditLoan,
  onDeleteLoan,
  onNavigateTab,
  showPortfolioHeader = false,
}: DashboardViewProps) {
  const todayIso = getTodayIso();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const activeCurrencies = useMemo(() => getActiveCurrenciesFromLoans(loans), [loans]);
  const [capitalCurrency, setCapitalCurrency] = useState<CurrencyCode>(
    () => activeCurrencies[0] ?? 'LAK'
  );
  const [isReconciliationModalOpen, setIsReconciliationModalOpen] = useState(false);

  const selectedCapitalCurrency = CURRENCY_CODES.includes(capitalCurrency)
    ? capitalCurrency
    : activeCurrencies[0] ?? 'LAK';

  const capitalReconciliation = useMemo(
    () =>
      calculateCapitalReconciliation(
        loans,
        capitalSettings.capitalByCurrency,
        capitalSettings.actualBalanceByCurrency,
        selectedCapitalCurrency
      ),
    [loans, capitalSettings, selectedCapitalCurrency]
  );

  const archivedCount = useMemo(
    () => loans.filter((l) => l.isArchived === true).length,
    [loans]
  );

  const metrics = useMemo(() => {
    const outstandingByCurrency = createEmptyCurrencyTotals();
    const interestByCurrency = createEmptyCurrencyTotals();
    const dueSoonByCurrency = createEmptyCurrencyTotals();
    const nplByCurrency = createEmptyCurrencyTotals();
    let dueSoonCount = 0;
    let nplCount = 0;
    let activeCount = 0;
    let interestLoanCount = 0;

    for (const loan of loans) {
      const cur = resolveCurrency(loan.currency);
      if (loan.totalInterestPaid > 0) {
        interestLoanCount += 1;
      }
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
      interestLoanCount,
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
      if (statusFilter === 'archived') {
        if (loan.isArchived !== true) return false;
      } else {
        if (loan.isArchived === true) return false;
        if (statusFilter !== 'all' && loan.status !== statusFilter) return false;
      }
      if (!q) return true;
      return (
        loan.id.toLowerCase().includes(q) ||
        loan.customerName.toLowerCase().includes(q) ||
        getContractPhoneDisplay(loan.customerPhone).toLowerCase().includes(q) ||
        getContractAddressDisplay(loan.villageDistrict).toLowerCase().includes(q)
      );
    });
  }, [loans, searchQuery, statusFilter]);

  const filterButtons: { key: StatusFilter; label: string }[] = [
    { key: 'all', label: 'ທັງໝົດ' },
    { key: 'due_soon', label: 'ໃກ້ກຳນົດ' },
    { key: 'overdue', label: 'ຄ້າງຈ່າຍ' },
    { key: 'npl', label: 'ໜີ້ເສຍ' },
    { key: 'active', label: 'ປົກກະຕິ' },
    { key: 'closed', label: 'ສຳເລັດ' },
    ...(archivedCount > 0
      ? [{ key: 'archived' as const, label: `ປະຫວັດເກົ່າ (${archivedCount})` }]
      : []),
  ];

  return (
    <div className="space-y-6">
      {!showPortfolioHeader ? (
        <>
          {/* Concise Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 tracking-tight text-balance">
              ພາບລວມພອດສິນເຊື່ອ
            </h1>
            <button
              type="button"
              onClick={() => onNavigateTab('simulator')}
              className="group btn-tactile inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-sm font-medium rounded-full whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              <span>ສ້າງສັນຍາໃໝ່</span>
              <ArrowUpRight className="w-4 h-4 text-amber-300 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
            </button>
          </div>

          {/* 4 High-Craft Glassmorphism KPI Cards with 3D Icon Badges */}
          <section aria-label="ບັດສະຫຼຸບຂໍ້ມູນການເງິນ" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* Blue: ຕົ້ນທຶນຄົງຄ້າງ */}
            <div className="glass-surface glass-card-hover rounded-3xl p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-zinc-700">ຕົ້ນທຶນຄົງຄ້າງ</span>
                <TactileIconBadge icon={Landmark} tone="blue" size="md" rounded="2xl" />
              </div>
              <div className="space-y-2.5">
                <MultiCurrencyKpiValue
                  totals={metrics.outstandingByCurrency}
                  activeCurrencies={activeCurrencies}
                  colorClass="text-blue-950"
                />
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold font-num tabular-nums bg-blue-500/12 text-blue-800 border border-blue-500/20">
                  {metrics.activeCount} ສັນຍາ
                </span>
              </div>
            </div>

            {/* Green: ດອກເບ້ຍຮັບແລ້ວ */}
            <div className="glass-surface glass-card-hover rounded-3xl p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-zinc-700">ດອກເບ້ຍຮັບແລ້ວ</span>
                <TactileIconBadge icon={TrendingUp} tone="emerald" size="md" rounded="2xl" />
              </div>
              <div className="space-y-2.5">
                <MultiCurrencyKpiValue
                  totals={metrics.interestByCurrency}
                  activeCurrencies={activeCurrencies}
                  colorClass="text-emerald-900"
                />
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold font-num tabular-nums bg-emerald-500/12 text-emerald-800 border border-emerald-500/20">
                  {metrics.interestLoanCount} ສັນຍາ
                </span>
              </div>
            </div>

            {/* Amber: ໜີ້ຮອດກຳນົດ */}
            <div className="glass-surface glass-card-hover rounded-3xl p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-zinc-700">ໜີ້ຮອດກຳນົດ</span>
                <TactileIconBadge icon={CalendarClock} tone="amber" size="md" rounded="2xl" />
              </div>
              <div className="space-y-2.5">
                <MultiCurrencyKpiValue
                  totals={metrics.dueSoonByCurrency}
                  activeCurrencies={activeCurrencies}
                  colorClass="text-amber-900"
                />
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold font-num tabular-nums bg-amber-500/15 text-amber-900 border border-amber-500/25">
                  {metrics.dueSoonCount} ສັນຍາ
                </span>
              </div>
            </div>

            {/* Red: ໜີ້ເສຍ (NPL) */}
            <div className="glass-surface glass-card-hover rounded-3xl p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-zinc-700">ໜີ້ເສຍ (NPL)</span>
                <TactileIconBadge icon={ShieldAlert} tone="red" size="md" rounded="2xl" />
              </div>
              <div className="space-y-2.5">
                <MultiCurrencyKpiValue
                  totals={metrics.nplByCurrency}
                  activeCurrencies={activeCurrencies}
                  colorClass="text-red-800"
                />
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold font-num tabular-nums bg-red-500/12 text-red-800 border border-red-500/20">
                  {metrics.nplCount} ສັນຍາ
                </span>
              </div>
            </div>
          </section>

          {/* Compact 1-Row Capital Balance Summary Bar */}
          <section
            aria-label="ສະຫຼຸບຍອດເງິນບັນຊີ (Capital Balance)"
            className="glass-surface rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5"
          >
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0">
              <div className="flex items-center gap-2 shrink-0">
                <TactileIconBadge icon={Wallet} tone="blue" size="xs" />
                <span className="text-xs font-bold text-zinc-900 whitespace-nowrap">
                  ຍອດບັນຊີ
                </span>
              </div>

              <div className="flex items-center gap-0.5 p-0.5 bg-zinc-900/5 border border-white/80 rounded-full shrink-0">
                {CURRENCY_CODES.map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setCapitalCurrency(code)}
                    className={`px-2.5 py-1 min-h-[28px] text-[11px] font-semibold rounded-full transition-all cursor-pointer whitespace-nowrap ${
                      selectedCapitalCurrency === code
                        ? 'bg-zinc-900 text-amber-50 shadow-2xs'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    {code}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
                <span className="text-xs text-zinc-600 whitespace-nowrap">
                  ຄວນຈະມີ:{' '}
                  <strong
                    className={`font-num tabular-nums font-bold text-sm ${
                      capitalReconciliation.expectedBalance < 0
                        ? 'text-red-800'
                        : 'text-zinc-900'
                    }`}
                  >
                    {capitalReconciliation.expectedBalance < 0 ? '−' : ''}
                    {formatCurrency(
                      Math.abs(capitalReconciliation.expectedBalance),
                      selectedCapitalCurrency
                    )}
                  </strong>
                </span>

                {capitalReconciliation.discrepancy !== null ? (
                  capitalReconciliation.discrepancy === 0 ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/14 text-emerald-900 border border-emerald-500/25 whitespace-nowrap">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                      <span>ຕົງກັນ</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-500/14 text-red-900 border border-red-500/25 font-num tabular-nums whitespace-nowrap">
                      <AlertTriangle className="w-3.5 h-3.5 text-red-700 shrink-0" aria-hidden="true" />
                      <span>
                        ຜິດດ່ຽງ {capitalReconciliation.discrepancy > 0 ? '+' : '−'}
                        {formatCurrency(
                          Math.abs(capitalReconciliation.discrepancy),
                          selectedCapitalCurrency
                        )}
                      </span>
                    </span>
                  )
                ) : capitalReconciliation.expectedBalance < 0 ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-500/14 text-red-900 border border-red-500/25 font-num tabular-nums whitespace-nowrap">
                    <AlertTriangle className="w-3.5 h-3.5 text-red-700 shrink-0" aria-hidden="true" />
                    <span>
                      ເກີນທຶນ {formatCurrency(Math.abs(capitalReconciliation.expectedBalance), selectedCapitalCurrency)}
                    </span>
                  </span>
                ) : capitalReconciliation.initialCapital === 0 &&
                  capitalReconciliation.totalDisbursed > 0 ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/14 text-amber-900 border border-amber-500/25 whitespace-nowrap">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
                    <span>ຍັງບໍ່ກຳນົດທຶນ</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/14 text-emerald-900 border border-emerald-500/25 whitespace-nowrap">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                    <span>ສົມດຸນ</span>
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsReconciliationModalOpen(true)}
                className="btn-tactile min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-blue-950 bg-blue-500/12 hover:bg-blue-500/20 border border-blue-500/25 rounded-full inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-blue-700 shrink-0" aria-hidden="true" />
                <span>ກວດທຽບ</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('reports')}
                className="btn-tactile min-h-[38px] px-3.5 py-1.5 text-xs font-medium text-zinc-700 bg-white/75 hover:bg-white border border-white/90 rounded-full inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-2xs"
              >
                <BarChart3 className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
                <span>ລາຍງານ</span>
              </button>
            </div>
          </section>

          {/* Compact Urgent Alerts Glass Panel */}
          {urgentNotifications.length > 0 && (
            <section className="glass-surface rounded-3xl p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <TactileIconBadge icon={AlertTriangle} tone="orange" size="sm" />
                  <h2 className="text-sm font-bold text-zinc-900">ຕ້ອງຕິດຕາມດ່ວນ</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('notifications')}
                  className="text-xs font-semibold text-amber-800 hover:text-amber-950 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  ເບິ່ງທັງໝົດ
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {urgentNotifications.map(({ loan, next, daysDelta }) => (
                  <div
                    key={getLoanDocKey(loan)}
                    className="glass-card-hover flex items-center justify-between gap-3 py-3 px-3.5 rounded-2xl bg-white/55 border border-white/60 border-t-white/95 border-l-white/95 shadow-[0_8px_20px_-10px_rgba(15,23,42,0.1),inset_0_1px_1px_rgba(255,255,255,0.85)]"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-semibold text-zinc-900">
                        <span className="break-words">{loan.customerName}</span>
                        <span className="font-num tabular-nums text-xs font-medium text-zinc-500 shrink-0">{loan.id}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusText status={loan.status} daysDelta={daysDelta} compact />
                        {next && (
                          <span className="text-xs font-bold text-zinc-900 font-num tabular-nums">
                            {formatCurrency(getRowRemainingDue(next), resolveCurrency(loan.currency))}
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onCollectPayment(loan)}
                      className="btn-tactile px-3.5 py-2 min-h-[44px] bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-xs font-medium rounded-full whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
                    >
                      ຮັບເງິນ
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 tracking-tight">
            ລາຍການສັນຍາ
          </h1>
          <button
            type="button"
            onClick={() => onNavigateTab('simulator')}
            className="group btn-tactile inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-sm font-medium rounded-full whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
          >
            <span>ສ້າງສັນຍາໃໝ່</span>
            <ArrowUpRight className="w-4 h-4 text-amber-300 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Search & Status Filter Glass Bar */}
      <section className="space-y-4">
        <div className="glass-surface rounded-3xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ຄົ້ນຫາຊື່ລູກຄ້າ ຫຼື CP-..."
              className="w-full pl-10 pr-3.5 py-2.5 min-h-[44px] text-sm bg-white/70 border border-white/90 rounded-full placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white shadow-[inset_0_1px_2px_rgba(15,23,42,0.04)]"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-zinc-900/5 backdrop-blur-sm border border-white/70 rounded-full overflow-x-auto">
            {filterButtons.map((btn) => (
              <button
                key={btn.key}
                type="button"
                onClick={() => setStatusFilter(btn.key)}
                className={`px-3.5 py-2 min-h-[40px] text-xs font-medium rounded-full transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === btn.key
                    ? 'bg-white text-zinc-900 shadow-xs font-semibold border border-white/90'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        {/* Contracts Glass Cards Grid */}
        {filteredLoans.length === 0 ? (
          <div className="glass-surface rounded-3xl p-10 text-center space-y-2.5">
            <TactileIconBadge icon={AlertCircle} tone="zinc" size="lg" rounded="2xl" className="mx-auto" />
            <p className="text-sm font-semibold text-zinc-900">ບໍ່ພົບລາຍການສັນຍາ</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredLoans.map((loan) => {
              const cur = resolveCurrency(loan.currency);
              const next = getNextUnpaidInstallment(loan);
              const remPrincipal = getRemainingPrincipal(loan);
              const daysDelta = next ? daysBetweenIso(todayIso, next.dueDate) : undefined;
              const paidCount = loan.schedule.filter((s) => s.status === 'paid').length;
              const paidFlag = hasAnyPayment(loan);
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
                <article
                  key={getLoanDocKey(loan)}
                  className="glass-surface glass-card-hover rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-4"
                >
                  {/* Top: Customer Name + Contract ID + Status Badge */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <h3 className="text-base sm:text-lg font-bold text-zinc-900 leading-snug break-words">
                        {loan.customerName}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500">
                        <span className="font-num tabular-nums font-semibold text-zinc-700 whitespace-nowrap">
                          {loan.id}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-num tabular-nums whitespace-nowrap">
                          {paidCount}/{loan.termCount} ງວດ
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="whitespace-nowrap">
                          {getFrequencyShortLabel(loan.frequency, loan.customIntervalDays)}
                        </span>
                        {loan.isArchived && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-zinc-600 font-medium">
                              <Archive className="w-3 h-3" aria-hidden="true" />
                              <span>ປະຫວັດເກົ່າ</span>
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0">
                      <StatusText status={loan.status} daysDelta={daysDelta} compact />
                    </div>
                  </div>

                  {/* Middle: Large Clear Financial Figures */}
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-zinc-500">ຕົ້ນທຶນຄົງຄ້າງ</div>
                      <div className="text-lg sm:text-xl font-bold font-num tabular-nums text-zinc-900 mt-0.5 break-words">
                        {formatCurrency(remPrincipal, cur)}
                      </div>
                    </div>

                    <div className="min-w-0 text-right">
                      <div className="text-[11px] font-medium text-zinc-500 truncate">
                        {next ? `ງວດທີ ${next.installmentNo}` : 'ສະຖານະ'}
                      </div>
                      <div className="text-lg sm:text-xl font-bold font-num tabular-nums text-amber-800 mt-0.5 break-words">
                        {next ? formatCurrency(getRowRemainingDue(next), cur) : formatCurrency(loan.principalAmount, cur)}
                      </div>
                      {next && next.status === 'partial' && (
                        <div className="text-[11px] font-medium text-emerald-700 font-num tabular-nums">
                          ຈ່າຍແລ້ວ {formatCurrency(getRowPaidBaseTotal(next), cur)}
                        </div>
                      )}
                      {lateFee > 0 && (
                        <div className="text-[11px] font-medium text-red-700 font-num tabular-nums">
                          +ປັບ {formatCurrency(lateFee, cur)}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Bottom: Pill Action Controls (Detail / Collect / Receipt / Admin Edit-Delete) */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-zinc-900/6">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onInspectLoan(loan)}
                        title="ເບິ່ງລາຍລະອຽດ ແລະ ຕາຕະລາງ"
                        className="btn-tactile min-h-[44px] sm:min-h-[38px] px-3.5 py-2 text-xs font-medium text-zinc-800 bg-white/80 hover:bg-white border border-white/90 rounded-full inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-2xs"
                      >
                        <Eye className="w-3.5 h-3.5 text-zinc-600 shrink-0" aria-hidden="true" />
                        <span>ລາຍລະອຽດ</span>
                      </button>

                      {loan.status !== 'closed' ? (
                        <button
                          type="button"
                          onClick={() => onCollectPayment(loan)}
                          className="btn-tactile min-h-[44px] sm:min-h-[38px] px-3.5 py-2 text-xs font-semibold text-amber-50 bg-zinc-900 hover:bg-zinc-800 rounded-full inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-xs"
                        >
                          <Banknote className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                          <span>ຮັບເງິນ</span>
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 px-2">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>ຄົບຖ້ວນ</span>
                        </span>
                      )}

                      {paidFlag && onOpenReceipt ? (
                        <button
                          type="button"
                          onClick={() => onOpenReceipt(loan)}
                          title="ເປີດໃບບິນຮັບເງິນລ່າສຸດ"
                          className="btn-tactile min-h-[44px] sm:min-h-[38px] px-3.5 py-2 text-xs font-medium text-amber-900 bg-amber-500/14 hover:bg-amber-500/22 border border-amber-500/25 rounded-full inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <ReceiptText className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
                          <span>ໃບບິນ</span>
                        </button>
                      ) : (
                        onPrintContract && (
                          <button
                            type="button"
                            onClick={() => onPrintContract(loan)}
                            title="ເບິ່ງໃບສັນຍາ"
                            className="btn-tactile min-h-[44px] sm:min-h-[38px] px-3.5 py-2 text-xs font-medium text-amber-900 bg-amber-500/14 hover:bg-amber-500/22 border border-amber-500/25 rounded-full inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
                            <span>ໃບສັນຍາ</span>
                          </button>
                        )
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {loan.status !== 'closed' && (
                        <button
                          type="button"
                          onClick={() => onEarlyPayoff(loan)}
                          title="ປິດບັນຊີກ່ອນກຳນົດ"
                          className="btn-tactile min-h-[44px] sm:min-h-[38px] px-3 py-2 text-xs font-medium text-zinc-700 bg-white/75 hover:bg-white border border-white/90 rounded-full whitespace-nowrap cursor-pointer shadow-2xs"
                        >
                          ປິດບັນຊີ
                        </button>
                      )}
                      {isAdminManager && onEditLoan && (
                        <button
                          type="button"
                          onClick={() => onEditLoan(loan)}
                          title="ແກ້ໄຂສັນຍາ"
                          aria-label={`ແກ້ໄຂ ${loan.customerName}`}
                          className="btn-tactile min-w-[44px] min-h-[44px] sm:min-w-[38px] sm:min-h-[38px] flex items-center justify-center text-blue-700 bg-blue-500/12 hover:bg-blue-500/22 border border-blue-500/20 rounded-full cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                      {isAdminManager && onDeleteLoan && (
                        <button
                          type="button"
                          onClick={() => onDeleteLoan(loan)}
                          title="ລຶບສັນຍາ"
                          aria-label={`ລຶບ ${loan.customerName}`}
                          className="btn-tactile min-w-[44px] min-h-[44px] sm:min-w-[38px] sm:min-h-[38px] flex items-center justify-center text-red-700 bg-red-500/12 hover:bg-red-500/22 border border-red-500/20 rounded-full cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <CapitalReconciliationModal
        isOpen={isReconciliationModalOpen}
        loans={loans}
        capitalSettings={capitalSettings}
        canEditCapital={canEditCapital}
        selectedCurrency={selectedCapitalCurrency}
        onSelectCurrency={setCapitalCurrency}
        onUpdateCapitalSettings={onUpdateCapitalSettings}
        onUpdateActualBalance={onUpdateActualBalance}
        onClose={() => setIsReconciliationModalOpen(false)}
      />
    </div>
  );
}
