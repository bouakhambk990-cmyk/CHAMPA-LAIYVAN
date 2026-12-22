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
  RefreshCw,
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
import { CustomerAvatar } from './CustomerAvatar';
import { PhotoLightboxModal } from './PhotoLightboxModal';
import { ScrollReveal } from './ScrollReveal';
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
  onRolloverLoan?: (loan: LoanContract) => void;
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
  size = 'md',
  labelClass = 'text-[#4B5563]',
}: {
  totals: Record<CurrencyCode, number>;
  activeCurrencies: CurrencyCode[];
  colorClass: string;
  size?: 'hero' | 'md' | 'sm';
  labelClass?: string;
}) {
  const singleSize =
    size === 'hero'
      ? 'text-3xl sm:text-[38px]'
      : size === 'sm'
        ? 'text-lg sm:text-xl'
        : 'text-2xl sm:text-[28px]';
  const multiSize =
    size === 'hero'
      ? 'text-lg sm:text-xl'
      : size === 'sm'
        ? 'text-sm sm:text-base'
        : 'text-base sm:text-lg';

  if (activeCurrencies.length <= 1) {
    const cur = activeCurrencies[0] ?? 'LAK';
    return (
      <div className={`${singleSize} font-bold font-num tabular-nums break-words leading-tight ${colorClass}`}>
        {formatCurrency(totals[cur], cur)}
      </div>
    );
  }
  return (
    <div className="space-y-1.5">
      {activeCurrencies.map((cur) => (
        <div key={cur} className="flex items-baseline justify-between gap-2 min-w-0">
          <span className={`text-[11px] font-semibold tracking-wider uppercase shrink-0 ${labelClass}`}>
            {cur}
          </span>
          <span className={`${multiSize} font-bold font-num tabular-nums break-words text-right ${colorClass}`}>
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
  onRolloverLoan,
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
  const [showClosedLoans, setShowClosedLoans] = useState(false);
  const [lightboxLoan, setLightboxLoan] = useState<LoanContract | null>(null);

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

  const closedCount = useMemo(
    () => loans.filter((l) => l.status === 'closed' && l.isArchived !== true).length,
    [loans]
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
        if (statusFilter === 'all') {
          if (!showClosedLoans && loan.status === 'closed') return false;
        } else if (loan.status !== statusFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        loan.id.toLowerCase().includes(q) ||
        loan.customerName.toLowerCase().includes(q) ||
        getContractPhoneDisplay(loan.customerPhone).toLowerCase().includes(q) ||
        getContractAddressDisplay(loan.villageDistrict).toLowerCase().includes(q)
      );
    });
  }, [loans, searchQuery, statusFilter, showClosedLoans]);

  const filterButtons: { key: StatusFilter; label: string }[] = [
    { key: 'all', label: 'ທັງໝົດ' },
    { key: 'due_soon', label: 'ໃກ້ກຳນົດ' },
    { key: 'overdue', label: 'ຄ້າງຈ່າຍ' },
    { key: 'npl', label: 'ໜີ້ເສຍ' },
    { key: 'active', label: 'ປົກກະຕິ' },
    { key: 'closed', label: closedCount > 0 ? `ສຳເລັດ (${closedCount})` : 'ສຳເລັດ' },
    ...(archivedCount > 0
      ? [{ key: 'archived' as const, label: `ປະຫວັດເກົ່າ (${archivedCount})` }]
      : []),
  ];

  const handleToggleShowClosed = () => {
    setShowClosedLoans((prev) => {
      const next = !prev;
      if (next && statusFilter !== 'all' && statusFilter !== 'closed') {
        setStatusFilter('all');
      } else if (!next && statusFilter === 'closed') {
        setStatusFilter('all');
      }
      return next;
    });
  };

  return (
    <div className="space-y-7">
      {!showPortfolioHeader ? (
        <>
          {/* Page Header */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-[#D97706] editorial-kicker">
                ຈຳປາ ລາຍວັນ · ສະຖານະການເງິນ
              </div>
              <h1 className="text-2xl sm:text-[28px] font-bold text-[#18181B] tracking-tight leading-snug text-balance">
                ພາບລວມພອດສິນເຊື່ອ
              </h1>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('simulator')}
              className="group btn-tactile inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] bg-[#18181B] hover:bg-[#27272A] text-white text-sm font-medium rounded-full whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              <span>ສ້າງສັນຍາໃໝ່</span>
              <ArrowUpRight className="w-4 h-4 text-[#F59E0B] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
            </button>
          </div>

          {/* Layered Frosted Glass Cards: Hero Card (Left 7 cols) + Secondary Stack (Right 5 cols) */}
          <ScrollReveal
            as="section"
            ariaLabel="ບັດສະຫຼຸບຂໍ້ມູນການເງິນ"
            className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch"
          >
            {/* Dominant Hero Card: ຕົ້ນທຶນຄົງຄ້າງ */}
            <div className="xl:col-span-7 editorial-hero-card glass-card-hover rounded-3xl p-6 sm:p-7 flex flex-col justify-between gap-6 relative overflow-hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-12 -top-12 w-48 h-48 rounded-full border border-amber-300/35"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-4 -top-4 w-32 h-32 rounded-full border border-white/75"
              />

              <div className="flex items-start justify-between gap-4 relative z-10">
                <div className="space-y-1">
                  <span className="block text-xs font-semibold text-[#D97706] editorial-kicker">
                    ຍອດຫຼັກພອດສິນເຊື່ອ
                  </span>
                  <h2 className="text-base sm:text-lg font-bold text-[#18181B]">
                    ຕົ້ນທຶນຄົງຄ້າງ
                  </h2>
                </div>
                <TactileIconBadge icon={Landmark} tone="amber" size="md" rounded="2xl" />
              </div>

              <div className="relative z-10 py-1">
                <MultiCurrencyKpiValue
                  totals={metrics.outstandingByCurrency}
                  activeCurrencies={activeCurrencies}
                  colorClass="text-[#18181B]"
                  labelClass="text-[#D97706]"
                  size="hero"
                />
              </div>

              <div className="relative z-10 pt-4 border-t border-zinc-200/70 flex flex-wrap items-center justify-between gap-3 text-xs text-[#4B5563]">
                <div className="flex flex-wrap items-center gap-2 font-num tabular-nums">
                  <span className="font-semibold text-[#D97706]">{metrics.activeCount} ສັນຍາ</span>
                  <span aria-hidden="true">·</span>
                  <span>ກຳລັງເຄື່ອນໄຫວ</span>
                  <span aria-hidden="true">·</span>
                  <span>ທັງໝົດ {loans.length} ສັນຍາ</span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('contracts')}
                  className="btn-tactile inline-flex items-center gap-1 text-xs font-semibold text-[#18181B] hover:text-[#D97706] whitespace-nowrap cursor-pointer"
                >
                  <span>ເບິ່ງສັນຍາ</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Rhythmic Layered Secondary Cards */}
            <div className="xl:col-span-5 flex flex-col gap-4">
              {/* Featured Top Card: ດອກເບ້ຍຮັບແລ້ວ */}
              <div className="glass-surface glass-card-hover rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <span className="block text-[11px] font-semibold text-[#059669] editorial-kicker">
                      ລາຍຮັບດອກເບ້ຍຈິງ
                    </span>
                    <span className="block text-sm font-bold text-[#1F2937]">ດອກເບ້ຍຮັບແລ້ວ</span>
                  </div>
                  <TactileIconBadge icon={TrendingUp} tone="emerald" size="md" rounded="2xl" />
                </div>

                <MultiCurrencyKpiValue
                  totals={metrics.interestByCurrency}
                  activeCurrencies={activeCurrencies}
                  colorClass="text-[#047857]"
                  labelClass="text-[#6B7280]"
                />

                <div className="pt-2.5 border-t border-zinc-200/70 flex items-center justify-between gap-2 text-xs text-[#4B5563] font-num tabular-nums">
                  <span>ລວມຫຼັງຫັກສ່ວນຫຼຸດ</span>
                  <span className="font-semibold text-[#047857]">{metrics.interestLoanCount} ສັນຍາ</span>
                </div>
              </div>

              {/* Bottom Asymmetric Pair: ໜີ້ຮອດກຳນົດ + ໜີ້ເສຍ (NPL) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
                <div className="glass-surface glass-card-hover rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#1F2937]">ໜີ້ຮອດກຳນົດ</span>
                    <TactileIconBadge icon={CalendarClock} tone="amber" size="sm" rounded="xl" />
                  </div>
                  <MultiCurrencyKpiValue
                    totals={metrics.dueSoonByCurrency}
                    activeCurrencies={activeCurrencies}
                    colorClass="text-[#D97706]"
                    labelClass="text-[#6B7280]"
                    size="sm"
                  />
                  <div className="text-[11px] font-medium text-[#6B7280] font-num tabular-nums">
                    {metrics.dueSoonCount} ສັນຍາ
                  </div>
                </div>

                <div className="glass-surface glass-card-hover rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#1F2937]">ໜີ້ເສຍ (NPL)</span>
                    <TactileIconBadge icon={ShieldAlert} tone="red" size="sm" rounded="xl" />
                  </div>
                  <MultiCurrencyKpiValue
                    totals={metrics.nplByCurrency}
                    activeCurrencies={activeCurrencies}
                    colorClass="text-[#DC2626]"
                    labelClass="text-[#6B7280]"
                    size="sm"
                  />
                  <div className="text-[11px] font-medium text-[#6B7280] font-num tabular-nums">
                    {metrics.nplCount} ສັນຍາ
                  </div>
                </div>
              </div>
            </div>
          </ScrollReveal>

          {/* Compact 1-Row Capital Balance Summary Bar (preserved) */}
          <ScrollReveal
            as="section"
            delayMs={45}
            ariaLabel="ສະຫຼຸບຍອດເງິນບັນຊີ (Capital Balance)"
            className="glass-surface rounded-2xl px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
          >
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="flex items-center gap-2 shrink-0">
                <TactileIconBadge icon={Wallet} tone="blue" size="xs" />
                <span className="text-xs font-bold text-[#1F2937] whitespace-nowrap">
                  ຍອດບັນຊີ
                </span>
              </div>

              <div className="flex items-center gap-0.5 p-0.5 bg-white/65 border border-white/85 rounded-full shrink-0">
                {CURRENCY_CODES.map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setCapitalCurrency(code)}
                    className={`btn-tactile px-2.5 py-1 min-h-[28px] text-[11px] font-semibold rounded-full transition-all cursor-pointer whitespace-nowrap ${
                      selectedCapitalCurrency === code
                        ? 'bg-[#18181B] text-white shadow-2xs'
                        : 'text-[#4B5563] hover:text-[#18181B]'
                    }`}
                  >
                    {code}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
                <span className="text-xs text-[#4B5563] whitespace-nowrap">
                  ຄວນຈະມີ:{' '}
                  <strong
                    className={`font-num tabular-nums font-bold text-sm ${
                      capitalReconciliation.expectedBalance < 0
                        ? 'text-[#DC2626]'
                        : 'text-[#18181B]'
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
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#047857] whitespace-nowrap">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#059669] shrink-0" aria-hidden="true" />
                      <span>ຕົງກັນ</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#DC2626] font-num tabular-nums whitespace-nowrap">
                      <AlertTriangle className="w-3.5 h-3.5 text-[#DC2626] shrink-0" aria-hidden="true" />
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
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#DC2626] font-num tabular-nums whitespace-nowrap">
                    <AlertTriangle className="w-3.5 h-3.5 text-[#DC2626] shrink-0" aria-hidden="true" />
                    <span>
                      ເກີນທຶນ {formatCurrency(Math.abs(capitalReconciliation.expectedBalance), selectedCapitalCurrency)}
                    </span>
                  </span>
                ) : capitalReconciliation.initialCapital === 0 &&
                  capitalReconciliation.totalDisbursed > 0 ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B45309] whitespace-nowrap">
                    <AlertCircle className="w-3.5 h-3.5 text-[#D97706] shrink-0" aria-hidden="true" />
                    <span>ຍັງບໍ່ກຳນົດທຶນ</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#047857] whitespace-nowrap">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#059669] shrink-0" aria-hidden="true" />
                    <span>ສົມດຸນ</span>
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsReconciliationModalOpen(true)}
                className="btn-tactile min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-[#0369A1] bg-sky-50/90 hover:bg-sky-100/90 border border-sky-200/80 rounded-full inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#0284C7] shrink-0" aria-hidden="true" />
                <span>ກວດທຽບ</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('reports')}
                className="btn-tactile min-h-[38px] px-3.5 py-1.5 text-xs font-medium text-[#1F2937] bg-white/80 hover:bg-white border border-white/90 rounded-full inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BarChart3 className="w-3.5 h-3.5 text-[#D97706] shrink-0" aria-hidden="true" />
                <span>ລາຍງານ</span>
              </button>
            </div>
          </ScrollReveal>

          {/* Compact Urgent Alerts Panel */}
          {urgentNotifications.length > 0 && (
            <ScrollReveal as="section" delayMs={80} className="glass-surface rounded-3xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <TactileIconBadge icon={AlertTriangle} tone="orange" size="sm" />
                  <h2 className="text-sm sm:text-base font-bold text-[#1F2937]">ຕ້ອງຕິດຕາມດ່ວນ</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('notifications')}
                  className="btn-tactile text-xs font-semibold text-[#EA580C] hover:text-[#18181B] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  ເບິ່ງທັງໝົດ
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {urgentNotifications.map(({ loan, next, daysDelta }) => (
                  <div
                    key={getLoanDocKey(loan)}
                    className="glass-card-hover flex items-center justify-between gap-3 py-3.5 px-4 rounded-2xl bg-white/65 border border-white/85"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <CustomerAvatar
                        src={loan.customerPhoto}
                        name={loan.customerName}
                        size="sm"
                        onClick={loan.customerPhoto ? () => setLightboxLoan(loan) : undefined}
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-bold text-[#18181B]">
                          <span className="break-words">{loan.customerName}</span>
                          <span className="font-num tabular-nums text-xs font-medium text-[#6B7280] shrink-0">{loan.id}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusText status={loan.status} daysDelta={daysDelta} compact />
                          {next && (
                            <span className="text-xs font-bold text-[#1F2937] font-num tabular-nums">
                              {formatCurrency(getRowRemainingDue(next), resolveCurrency(loan.currency))}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onCollectPayment(loan)}
                      className="btn-tactile px-4 py-2 min-h-[44px] bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-medium rounded-full whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
                    >
                      ຮັບເງິນ
                    </button>
                  </div>
                ))}
              </div>
            </ScrollReveal>
          )}
        </>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-[#D97706] editorial-kicker">
              ຈຳປາ ລາຍວັນ · ທະບຽນສັນຍາ
            </div>
            <h1 className="text-2xl sm:text-[28px] font-bold text-[#18181B] tracking-tight">
              ລາຍການສັນຍາ
            </h1>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('simulator')}
            className="group btn-tactile inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] bg-[#18181B] hover:bg-[#27272A] text-white text-sm font-medium rounded-full whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
          >
            <span>ສ້າງສັນຍາໃໝ່</span>
            <ArrowUpRight className="w-4 h-4 text-[#F59E0B] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Search & Status Filter Bar */}
      <section className="space-y-5">
        <ScrollReveal delayMs={90} className="glass-surface rounded-3xl p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search
                className="w-4 h-4 text-[#D97706] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ຄົ້ນຫາຊື່ລູກຄ້າ ຫຼື CP-..."
                className="w-full pl-10 pr-4 py-2.5 min-h-[44px] text-sm bg-white/85 border border-white/95 rounded-full placeholder:text-[#6B7280] text-[#1F2937] focus:outline-none focus:ring-2 focus:ring-[#D97706] transition-colors shadow-2xs"
              />
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={showClosedLoans || statusFilter === 'closed'}
              onClick={handleToggleShowClosed}
              className={`btn-tactile min-h-[40px] px-3.5 py-2 rounded-full border text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                showClosedLoans || statusFilter === 'closed'
                  ? 'bg-[#18181B] text-white border-[#18181B] shadow-xs'
                  : 'bg-white/75 text-[#4B5563] border-white/90 hover:bg-white hover:text-[#18181B]'
              }`}
            >
              <CheckCircle2
                className={`w-3.5 h-3.5 shrink-0 ${
                  showClosedLoans || statusFilter === 'closed' ? 'text-[#34D399]' : 'text-[#059669]'
                }`}
                aria-hidden="true"
              />
              <span>ສະແດງສັນຍາທີ່ສຳເລັດແລ້ວ</span>
              {closedCount > 0 && (
                <span
                  className={`font-num tabular-nums ${
                    showClosedLoans || statusFilter === 'closed'
                      ? 'text-[#F59E0B]'
                      : 'text-[#6B7280]'
                  }`}
                >
                  ({closedCount})
                </span>
              )}
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 bg-white/65 border border-white/85 rounded-full overflow-x-auto">
            {filterButtons.map((btn) => (
              <button
                key={btn.key}
                type="button"
                onClick={() => setStatusFilter(btn.key)}
                className={`btn-tactile px-3.5 py-2 min-h-[40px] text-xs font-medium rounded-full transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === btn.key
                    ? 'bg-[#18181B] text-white shadow-xs font-semibold'
                    : 'text-[#4B5563] hover:text-[#18181B] hover:bg-white/85'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </ScrollReveal>

        {/* Contracts Cards Grid */}
        {filteredLoans.length === 0 ? (
          <div className="glass-surface rounded-3xl p-12 text-center space-y-3">
            <TactileIconBadge icon={AlertCircle} tone="zinc" size="lg" rounded="2xl" className="mx-auto" />
            <p className="text-sm font-semibold text-[#1F2937]">
              {statusFilter === 'all' && !showClosedLoans && closedCount > 0 && !searchQuery.trim()
                ? 'ບໍ່ມີສັນຍາທີ່ກຳລັງດຳເນີນການໃນຂະນະນີ້'
                : 'ບໍ່ພົບລາຍການສັນຍາ'}
            </p>
            {statusFilter === 'all' && !showClosedLoans && closedCount > 0 && !searchQuery.trim() && (
              <button
                type="button"
                onClick={() => setStatusFilter('closed')}
                className="btn-tactile min-h-[40px] px-4 py-2 text-xs font-semibold text-[#047857] bg-emerald-50/90 hover:bg-emerald-100/90 border border-emerald-200/80 rounded-full inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>ເບິ່ງສັນຍາທີ່ສຳເລັດແລ້ວ ({closedCount})</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredLoans.map((loan, idx) => {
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
                <ScrollReveal
                  as="article"
                  key={getLoanDocKey(loan)}
                  delayMs={Math.min(idx, 5) * 45}
                  className="glass-surface glass-card-hover rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4"
                >
                  {/* Top: Customer Avatar + Name + Clean Metadata + Status */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <CustomerAvatar
                        src={loan.customerPhoto}
                        name={loan.customerName}
                        size="md"
                        onClick={loan.customerPhoto ? () => setLightboxLoan(loan) : undefined}
                        className="mt-0.5"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <h3 className="text-lg font-bold text-[#18181B] leading-snug break-words">
                          {loan.customerName}
                        </h3>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#4B5563]">
                          <span className="font-num tabular-nums font-semibold text-[#18181B] whitespace-nowrap">
                            {loan.id}
                          </span>
                          {((loan.rolloverRound ?? 1) > 1 || (loan.renewHistory?.length ?? 0) > 0) && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100/90 text-[#B45309] border border-amber-300/80 whitespace-nowrap font-num">
                              R{loan.rolloverRound ?? (loan.renewHistory?.length ?? 0) + 1}
                            </span>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="font-num tabular-nums whitespace-nowrap">
                            {paidCount}/{loan.termCount} ງວດ
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="whitespace-nowrap">
                            {getFrequencyShortLabel(
                              loan.frequency,
                              loan.customIntervalDays,
                              loan.firstInstallmentDays
                            )}
                          </span>
                          {loan.isArchived && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-[#6B7280] font-medium">
                                <Archive className="w-3 h-3" aria-hidden="true" />
                                <span>ປະຫວັດເກົ່າ</span>
                              </span>
                            </>
                          )}
                        </div>
                        {loan.isRolledOver && loan.renewedToContractId && (
                          <div className="text-[11px] font-medium text-[#B45309] flex items-center gap-1 pt-0.5">
                            <RefreshCw className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span className="truncate">
                              ອ່ວຍບັນຊີແລ້ວ → {loan.renewedToContractId}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0">
                      <StatusText
                        status={loan.status}
                        daysDelta={daysDelta}
                        compact
                        isRolledOver={loan.isRolledOver}
                      />
                    </div>
                  </div>

                  {/* Middle: Dedicated Translucent Financial Ledger Zone */}
                  <div className="rounded-2xl bg-white/60 border border-white/85 p-3.5 sm:p-4 grid grid-cols-2 gap-4">
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-[#6B7280] editorial-kicker">
                        ຕົ້ນທຶນຄົງຄ້າງ
                      </div>
                      <div className="text-lg sm:text-xl font-bold font-num tabular-nums text-[#18181B] mt-1 break-words">
                        {formatCurrency(remPrincipal, cur)}
                      </div>
                    </div>

                    <div className="min-w-0 text-right border-l border-zinc-200/70 pl-3">
                      <div className="text-[11px] font-medium text-[#6B7280] truncate editorial-kicker">
                        {next ? `ງວດທີ ${next.installmentNo}` : 'ວົງເງິນສັນຍາ'}
                      </div>
                      <div className="text-lg sm:text-xl font-bold font-num tabular-nums text-[#D97706] mt-1 break-words">
                        {next ? formatCurrency(getRowRemainingDue(next), cur) : formatCurrency(loan.principalAmount, cur)}
                      </div>
                      {next && next.status === 'partial' && (
                        <div className="text-[11px] font-medium text-[#047857] font-num tabular-nums mt-0.5">
                          ຈ່າຍແລ້ວ {formatCurrency(getRowPaidBaseTotal(next), cur)}
                        </div>
                      )}
                      {lateFee > 0 && (
                        <div className="text-[11px] font-medium text-[#DC2626] font-num tabular-nums mt-0.5">
                          +ປັບ {formatCurrency(lateFee, cur)}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Bottom: Clean Tactile Action Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-200/70">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onInspectLoan(loan)}
                        title="ເບິ່ງລາຍລະອຽດ ແລະ ຕາຕະລາງ"
                        className="btn-tactile min-h-[44px] sm:min-h-[38px] px-3.5 py-2 text-xs font-medium text-[#1F2937] bg-white/80 hover:bg-white border border-white/90 rounded-full inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#4B5563] shrink-0" aria-hidden="true" />
                        <span>ລາຍລະອຽດ</span>
                      </button>

                      {loan.status !== 'closed' ? (
                        <button
                          type="button"
                          onClick={() => onCollectPayment(loan)}
                          className="btn-tactile min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs font-semibold text-white bg-[#18181B] hover:bg-[#27272A] rounded-full inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-xs"
                        >
                          <Banknote className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" aria-hidden="true" />
                          <span>ຮັບເງິນ</span>
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#047857] px-2">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>ຄົບຖ້ວນ</span>
                        </span>
                      )}

                      {paidFlag && onOpenReceipt ? (
                        <button
                          type="button"
                          onClick={() => onOpenReceipt(loan)}
                          title="ເປີດໃບບິນຮັບເງິນລ່າສຸດ"
                          className="btn-tactile min-h-[44px] sm:min-h-[38px] px-3.5 py-2 text-xs font-medium text-[#B45309] bg-amber-50/90 hover:bg-amber-100/90 border border-amber-200/80 rounded-full inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <ReceiptText className="w-3.5 h-3.5 text-[#D97706] shrink-0" aria-hidden="true" />
                          <span>ໃບບິນ</span>
                        </button>
                      ) : (
                        onPrintContract && (
                          <button
                            type="button"
                            onClick={() => onPrintContract(loan)}
                            title="ເບິ່ງໃບສັນຍາ"
                            className="btn-tactile min-h-[44px] sm:min-h-[38px] px-3.5 py-2 text-xs font-medium text-[#B45309] bg-amber-50/90 hover:bg-amber-100/90 border border-amber-200/80 rounded-full inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5 text-[#D97706] shrink-0" aria-hidden="true" />
                            <span>ໃບສັນຍາ</span>
                          </button>
                        )
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {onRolloverLoan && !loan.isRolledOver && (
                        <button
                          type="button"
                          onClick={() => onRolloverLoan(loan)}
                          title="ອ່ວຍບັນຊີ / ເປີດໃໝ່"
                          className="btn-tactile min-h-[44px] sm:min-h-[38px] px-3 py-2 text-xs font-semibold text-[#B45309] bg-amber-50/95 hover:bg-amber-100/95 border border-amber-300/80 rounded-full inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>ອ່ວຍບັນຊີ / ເປີດໃໝ່</span>
                        </button>
                      )}
                      {loan.status !== 'closed' && (
                        <button
                          type="button"
                          onClick={() => onEarlyPayoff(loan)}
                          title="ປິດບັນຊີກ່ອນກຳນົດ"
                          className="btn-tactile min-h-[44px] sm:min-h-[38px] px-3 py-2 text-xs font-medium text-[#1F2937] bg-white/80 hover:bg-white border border-white/90 rounded-full whitespace-nowrap cursor-pointer"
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
                          className="btn-tactile min-w-[44px] min-h-[44px] sm:min-w-[38px] sm:min-h-[38px] flex items-center justify-center text-[#0369A1] bg-sky-50/90 hover:bg-sky-100/90 border border-sky-200/80 rounded-full cursor-pointer"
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
                          className="btn-tactile min-w-[44px] min-h-[44px] sm:min-w-[38px] sm:min-h-[38px] flex items-center justify-center text-[#DC2626] bg-red-50/90 hover:bg-red-100/90 border border-red-200/80 rounded-full cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                </ScrollReveal>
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

      <PhotoLightboxModal
        src={lightboxLoan?.customerPhoto ?? null}
        customerName={lightboxLoan?.customerName}
        subtitle={lightboxLoan ? `ສັນຍາ ${lightboxLoan.id}` : undefined}
        onClose={() => setLightboxLoan(null)}
      />
    </div>
  );
}
