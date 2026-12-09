import {
  AgingBucketSummary,
  AuditEntry,
  CollateralType,
  CreditAnalysis,
  CurrencyCode,
  EarlyPayoffCalculation,
  InstallmentRow,
  InterestMethod,
  LoanContract,
  LoanStatus,
  OfflineQueueItem,
  PaymentFrequency,
  PortfolioAnalytics,
  RiskGrade,
} from '../types/loan';

export const DEFAULT_DAILY_PENALTY_RATE = 0.15; // 0.15% ຕໍ່ມື້ຊັກຊ້າ

export const CURRENCY_CODES: CurrencyCode[] = ['LAK', 'THB', 'USD'];

export const CURRENCY_CONFIG: Record<
  CurrencyCode,
  {
    code: CurrencyCode;
    label: string;
    unitName: string;
    symbol: string;
    decimals: number;
    cushionThreshold: number;
  }
> = {
  LAK: {
    code: 'LAK',
    label: 'ກີບ (LAK)',
    unitName: 'ກີບ',
    symbol: '₭',
    decimals: 0,
    cushionThreshold: 3000000,
  },
  THB: {
    code: 'THB',
    label: 'ບາດ (THB)',
    unitName: 'ບາດ',
    symbol: '฿',
    decimals: 0,
    cushionThreshold: 10000,
  },
  USD: {
    code: 'USD',
    label: 'ໂດລາ (USD)',
    unitName: 'ໂດລາ',
    symbol: '$',
    decimals: 2,
    cushionThreshold: 300,
  },
};

export function resolveCurrency(currency?: CurrencyCode): CurrencyCode {
  if (currency === 'THB' || currency === 'USD' || currency === 'LAK') return currency;
  return 'LAK';
}

export function roundForCurrency(amount: number, currency: CurrencyCode = 'LAK'): number {
  if (!Number.isFinite(amount)) return 0;
  if (currency === 'USD') {
    return Math.round(amount * 100) / 100;
  }
  return Math.round(amount);
}

export function formatCurrency(amount: number, currency: CurrencyCode = 'LAK'): string {
  const cur = resolveCurrency(currency);
  const cfg = CURRENCY_CONFIG[cur];
  const safe = Number.isFinite(amount) ? amount : 0;
  if (cur === 'USD') {
    const rounded = Math.round(safe * 100) / 100;
    const isWhole = Math.abs(rounded - Math.round(rounded)) < 0.005;
    const formatted = isWhole
      ? Math.round(rounded).toLocaleString('en-US')
      : rounded.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${formatted} ${cfg.symbol}`;
  }
  return `${Math.round(safe).toLocaleString('en-US')} ${cfg.symbol}`;
}

export function formatMoneyInputText(raw: string, allowDecimals = false): string {
  if (!raw) return '';
  if (allowDecimals) {
    const cleaned = raw.replace(/[^0-9.]/g, '');
    if (!cleaned) return '';
    const dotIdx = cleaned.indexOf('.');
    const intPartRaw = dotIdx === -1 ? cleaned : cleaned.slice(0, dotIdx);
    const decPartRaw = dotIdx === -1 ? '' : cleaned.slice(dotIdx + 1).replace(/\./g, '').slice(0, 2);
    const intNum = intPartRaw ? Number(intPartRaw) : 0;
    if (!intPartRaw && dotIdx !== -1) {
      return `0.${decPartRaw}`;
    }
    if (!Number.isFinite(intNum)) return '';
    const intFormatted = intNum.toLocaleString('en-US');
    return dotIdx !== -1 ? `${intFormatted}.${decPartRaw}` : intFormatted;
  }
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  const num = Number(digits);
  if (!Number.isFinite(num)) return '';
  return num.toLocaleString('en-US');
}

export function formatNumberToInputText(value: number | undefined, currency: CurrencyCode = 'LAK'): string {
  if (typeof value !== 'number' || !Number.isFinite(value) || value === 0) return '';
  return formatMoneyInputText(String(value), currency === 'USD');
}

export function parseMoneyInputText(formatted: string, allowDecimals = false): number {
  if (!formatted) return 0;
  if (allowDecimals) {
    const cleaned = formatted.replace(/,/g, '').replace(/[^0-9.]/g, '');
    if (!cleaned) return 0;
    const num = Number(cleaned);
    return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
  }
  const digits = formatted.replace(/\D/g, '');
  if (!digits) return 0;
  const num = Number(digits);
  return Number.isFinite(num) ? num : 0;
}

export const COLLATERAL_LABELS: Record<CollateralType, string> = {
  land_title: 'ໃບຕາດິນ / ອະສັງຫາລິມະຊັບ',
  vehicle_reg: 'ທະບຽນລົດ / ຍານພາຫະນະ',
  savings_asset: 'ເງິນຝາກ / ຊັບສິນມີຄ່າ',
  guarantor: 'ຜູ້ຄ້ຳປະກັນບຸກຄົນ',
  none: 'ບໍ່ມີຫຼັກຊັບຄ້ຳປະກັນ',
};

export const FREQUENCY_LABELS: Record<PaymentFrequency, string> = {
  daily: 'ລາຍວັນ (ຈ່າຍທຸກໆມື້)',
  weekly: 'ລາຍອາທິດ / 4 ງວດຕໍ່ເດືອນ (ທຸກໆ 7 ມື້)',
  every_10_days: 'ທຸກໆ 10 ມື້ / 3 ງວດຕໍ່ເດືອນ',
  every_15_days: 'ທຸກໆ 15 ມື້ / 2 ງວດຕໍ່ເດືອນ',
  monthly: 'ລາຍເດືອນ (1 ງວດຕໍ່ເດືອນ)',
};

export const FREQUENCY_SHORT_LABELS: Record<PaymentFrequency, string> = {
  daily: 'ລາຍວັນ',
  weekly: 'ລາຍອາທິດ (4 ງວດ/ເດືອນ)',
  every_10_days: 'ທຸກ 10 ມື້ (3 ງວດ/ເດືອນ)',
  every_15_days: 'ທຸກ 15 ມື້ (2 ງວດ/ເດືອນ)',
  monthly: 'ລາຍເດືອນ',
};

export const PERIODS_PER_MONTH: Record<PaymentFrequency, number> = {
  daily: 30,
  weekly: 4,
  every_10_days: 3,
  every_15_days: 2,
  monthly: 1,
};

export function getMonthlyInstallmentEquivalent(
  installmentAmount: number,
  frequency: PaymentFrequency
): number {
  return installmentAmount * (PERIODS_PER_MONTH[frequency] ?? 1);
}

export function formatLAK(amount: number): string {
  return formatCurrency(amount, 'LAK');
}

export function formatDateLao(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('T')[0].split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatDateTimeLao(isoDateTime: string): string {
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) return isoDateTime;
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export function addPeriodDate(startIso: string, periodIndex: number, frequency: PaymentFrequency): string {
  const [y, m, d] = startIso.split('-').map(Number);
  const base = new Date(y, m - 1, d);
  if (frequency === 'daily') {
    base.setDate(base.getDate() + periodIndex);
  } else if (frequency === 'weekly') {
    base.setDate(base.getDate() + periodIndex * 7);
  } else if (frequency === 'every_10_days') {
    base.setDate(base.getDate() + periodIndex * 10);
  } else if (frequency === 'every_15_days') {
    base.setDate(base.getDate() + periodIndex * 15);
  } else {
    base.setMonth(base.getMonth() + periodIndex);
  }
  const yyyy = base.getFullYear();
  const mm = String(base.getMonth() + 1).padStart(2, '0');
  const dd = String(base.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getTodayIso(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function shiftDaysIso(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function daysBetweenIso(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = fromIso.split('-').map(Number);
  const [y2, m2, d2] = toIso.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
}

export interface SimulationParams {
  principalAmount: number;
  monthlyInterestRate: number;
  termCount: number;
  interestMethod: InterestMethod;
  frequency: PaymentFrequency;
  startDate: string;
  currency?: CurrencyCode;
}

export function generateAmortizationSchedule(params: SimulationParams): InstallmentRow[] {
  const { principalAmount, monthlyInterestRate, termCount, interestMethod, frequency, startDate } = params;
  const currency = resolveCurrency(params.currency);
  if (principalAmount <= 0 || termCount <= 0) return [];

  const periodsPerMonth = PERIODS_PER_MONTH[frequency] ?? 1;
  const periodRate = monthlyInterestRate / 100 / periodsPerMonth;

  const rows: InstallmentRow[] = [];
  let balance = principalAmount;

  if (interestMethod === 'flat') {
    const basePrincipal = roundForCurrency(principalAmount / termCount, currency);
    const totalInterest = roundForCurrency(principalAmount * periodRate * termCount, currency);
    const baseInterest = roundForCurrency(totalInterest / termCount, currency);

    let accumulatedPrincipal = 0;
    let accumulatedInterest = 0;

    for (let k = 1; k <= termCount; k++) {
      const isLast = k === termCount;
      const principalDue = isLast
        ? Math.max(0, roundForCurrency(principalAmount - accumulatedPrincipal, currency))
        : basePrincipal;
      const interestDue = isLast
        ? Math.max(0, roundForCurrency(totalInterest - accumulatedInterest, currency))
        : baseInterest;
      const totalDue = roundForCurrency(principalDue + interestDue, currency);
      const endingBalance = Math.max(0, roundForCurrency(balance - principalDue, currency));

      rows.push({
        installmentNo: k,
        dueDate: addPeriodDate(startDate, k, frequency),
        beginningBalance: balance,
        principalDue,
        interestDue,
        totalDue,
        endingBalance,
        status: 'pending',
      });

      accumulatedPrincipal = roundForCurrency(accumulatedPrincipal + principalDue, currency);
      accumulatedInterest = roundForCurrency(accumulatedInterest + interestDue, currency);
      balance = endingBalance;
    }
  } else {
    let pmt = 0;
    if (periodRate === 0) {
      pmt = principalAmount / termCount;
    } else {
      const factor = Math.pow(1 + periodRate, -termCount);
      pmt = (principalAmount * periodRate) / (1 - factor);
    }

    for (let k = 1; k <= termCount; k++) {
      const isLast = k === termCount;
      const interestDue = roundForCurrency(balance * periodRate, currency);
      let principalDue = isLast ? balance : roundForCurrency(pmt - interestDue, currency);
      if (principalDue > balance) {
        principalDue = balance;
      }
      const totalDue = roundForCurrency(principalDue + interestDue, currency);
      const endingBalance = Math.max(0, roundForCurrency(balance - principalDue, currency));

      rows.push({
        installmentNo: k,
        dueDate: addPeriodDate(startDate, k, frequency),
        beginningBalance: balance,
        principalDue,
        interestDue,
        totalDue,
        endingBalance,
        status: 'pending',
      });

      balance = endingBalance;
    }
  }

  return rows;
}

export function deriveLoanStatus(schedule: InstallmentRow[], todayIso: string): LoanStatus {
  const unpaid = schedule.filter((r) => r.status !== 'paid');
  if (unpaid.length === 0) return 'closed';

  const earliestDue = unpaid[0];
  const diffDays = daysBetweenIso(todayIso, earliestDue.dueDate);

  if (diffDays <= -30) return 'npl';
  if (diffDays < 0) return 'overdue';
  if (diffDays <= 7) return 'due_soon';
  return 'active';
}

export function calculateInstallmentLateFee(
  row: InstallmentRow,
  todayIso: string,
  dailyPenaltyRate: number = DEFAULT_DAILY_PENALTY_RATE,
  dailyPenaltyAmount?: number,
  currency: CurrencyCode = 'LAK'
): { overdueDays: number; lateFee: number } {
  if (row.status === 'paid') {
    return { overdueDays: 0, lateFee: 0 };
  }
  const overdueDays = Math.max(0, daysBetweenIso(row.dueDate, todayIso));
  if (overdueDays <= 0) {
    return { overdueDays: 0, lateFee: 0 };
  }
  if (typeof dailyPenaltyAmount === 'number') {
    if (dailyPenaltyAmount <= 0) {
      return { overdueDays, lateFee: 0 };
    }
    return {
      overdueDays,
      lateFee: roundForCurrency(dailyPenaltyAmount * overdueDays, currency),
    };
  }
  const lateFee = roundForCurrency(row.totalDue * (dailyPenaltyRate / 100) * overdueDays, currency);
  return { overdueDays, lateFee };
}

export function calculatePenaltyPercent(penaltyAmount: number, referenceAmount: number): number {
  if (
    !Number.isFinite(penaltyAmount) ||
    !Number.isFinite(referenceAmount) ||
    penaltyAmount <= 0 ||
    referenceAmount <= 0
  ) {
    return 0;
  }
  const pct = (penaltyAmount / referenceAmount) * 100;
  return Math.round(pct * 100) / 100;
}

export function calculateEarlyPayoff(loan: LoanContract, todayIso: string): EarlyPayoffCalculation {
  const currency = resolveCurrency(loan.currency);
  const unpaid = loan.schedule.filter((r) => r.status !== 'paid');
  if (unpaid.length === 0) {
    return {
      remainingPrincipal: 0,
      currentPeriodInterest: 0,
      unearnedInterestTotal: 0,
      interestRebate: 0,
      netPayoffAmount: 0,
      remainingInstallmentsCount: 0,
    };
  }

  const remainingPrincipal = roundForCurrency(
    unpaid.reduce((sum, r) => sum + r.principalDue, 0),
    currency
  );
  const totalScheduledRemainingInterest = roundForCurrency(
    unpaid.reduce((sum, r) => sum + r.interestDue, 0),
    currency
  );

  const firstUnpaid = unpaid[0];
  const daysUntilFirst = daysBetweenIso(todayIso, firstUnpaid.dueDate);
  const currentPeriodInterest =
    daysUntilFirst <= 0
      ? firstUnpaid.interestDue
      : roundForCurrency(firstUnpaid.interestDue * 0.25, currency);

  const interestRebate = Math.max(
    0,
    roundForCurrency(totalScheduledRemainingInterest - currentPeriodInterest, currency)
  );
  const netPayoffAmount = roundForCurrency(remainingPrincipal + currentPeriodInterest, currency);

  return {
    remainingPrincipal,
    currentPeriodInterest,
    unearnedInterestTotal: totalScheduledRemainingInterest,
    interestRebate,
    netPayoffAmount,
    remainingInstallmentsCount: unpaid.length,
  };
}

export function getNextUnpaidInstallment(loan: LoanContract): InstallmentRow | undefined {
  return loan.schedule.find((r) => r.status !== 'paid');
}

export function getRemainingPrincipal(loan: LoanContract): number {
  const currency = resolveCurrency(loan.currency);
  return roundForCurrency(
    loan.schedule
      .filter((r) => r.status !== 'paid')
      .reduce((sum, r) => sum + r.principalDue, 0),
    currency
  );
}

export function calculateCreditAnalysis(params: {
  monthlyIncome: number;
  monthlyExpenses: number;
  monthlyInstallmentEquivalent: number;
  principalAmount: number;
  collateralValue: number;
  collateralType: CollateralType;
  currency?: CurrencyCode;
}): CreditAnalysis {
  const currency = resolveCurrency(params.currency);
  const income = Math.max(0, params.monthlyIncome);
  const expenses = Math.max(0, params.monthlyExpenses);
  const newMonthlyDebt = Math.max(0, params.monthlyInstallmentEquivalent);

  const rawDti = income > 0 ? ((expenses + newMonthlyDebt) / income) * 100 : 100;
  const dtiRatio = Math.min(200, Math.round(rawDti * 10) / 10);

  const ltv =
    params.collateralType === 'none' || params.collateralValue <= 0
      ? 120
      : (params.principalAmount / params.collateralValue) * 100;

  let score = 55;

  // DTI Component (up to +28 or -28)
  if (dtiRatio <= 25) score += 28;
  else if (dtiRatio <= 35) score += 20;
  else if (dtiRatio <= 45) score += 8;
  else if (dtiRatio <= 60) score -= 10;
  else score -= 28;

  // Collateral / LTV Component (up to +20 or -14)
  if (params.collateralType === 'land_title' || params.collateralType === 'savings_asset') {
    score += ltv <= 60 ? 20 : ltv <= 85 ? 12 : 4;
  } else if (params.collateralType === 'vehicle_reg') {
    score += ltv <= 70 ? 14 : 6;
  } else if (params.collateralType === 'guarantor') {
    score += 5;
  } else {
    score -= 14;
  }

  // Disposable Income Cushion (scaled by currency)
  const disposableAfter = income - expenses - newMonthlyDebt;
  const cushionThreshold = CURRENCY_CONFIG[currency].cushionThreshold;
  if (disposableAfter >= cushionThreshold) score += 5;
  else if (disposableAfter < 0) score -= 12;

  const creditScore = Math.max(10, Math.min(99, Math.round(score)));

  let riskGrade: RiskGrade = 'D';
  let recommendation = 'ຄວາມສ່ຽງສູງ — ຄວນຫຼຸດວົງເງິນ ຫຼື ເພີ່ມຫຼັກຊັບຄ້ຳປະກັນ';

  if (creditScore >= 80) {
    riskGrade = 'A';
    recommendation = 'ຄວາມສ່ຽງຕ່ຳ — ຄວາມສາມາດຊຳລະໜີ້ດີຫຼາຍ, ເໝາະສົມປ່ອຍສິນເຊື່ອ';
  } else if (creditScore >= 65) {
    riskGrade = 'B';
    recommendation = 'ຄວາມສ່ຽງປານກາງ-ຕ່ຳ — ຜ່ານເກນມາດຕະຖານສິນເຊື່ອ';
  } else if (creditScore >= 48) {
    riskGrade = 'C';
    recommendation = 'ຄວາມສ່ຽງປານກາງ — ຄວນຕິດຕາມການຊຳລະຢ່າງໃກ້ຊິດ ຫຼື ເພີ່ມຫຼັກຊັບຄ້ຳປະກັນ';
  }

  return {
    monthlyIncome: income,
    monthlyExpenses: expenses,
    dtiRatio,
    creditScore,
    riskGrade,
    recommendation,
  };
}

export function getActiveCurrenciesFromLoans(loans: LoanContract[]): CurrencyCode[] {
  const seen = new Set<CurrencyCode>();
  for (const loan of loans) {
    seen.add(resolveCurrency(loan.currency));
  }
  const ordered = CURRENCY_CODES.filter((c) => seen.has(c));
  return ordered.length > 0 ? ordered : ['LAK'];
}

export function calculatePortfolioAnalytics(
  loans: LoanContract[],
  todayIso: string,
  currencyFilter: CurrencyCode = 'LAK'
): PortfolioAnalytics {
  const scopedLoans = loans.filter((l) => resolveCurrency(l.currency) === currencyFilter);
  const openLoans = scopedLoans.filter((l) => l.status !== 'closed');

  const buckets: AgingBucketSummary[] = [
    {
      key: 'current',
      label: 'ປົກກະຕິ (0 ວັນ)',
      classification: 'ໜີ້ຊັ້ນປົກກະຕິ (Normal)',
      provisionRate: 1,
      loanCount: 0,
      outstandingPrincipal: 0,
      provisionRequired: 0,
      sharePct: 0,
    },
    {
      key: 'dpd_1_7',
      label: 'ຊັກຊ້າ 1–7 ວັນ',
      classification: 'ໜີ້ຕ້ອງເອົາໃຈໃສ່ (Special Mention)',
      provisionRate: 5,
      loanCount: 0,
      outstandingPrincipal: 0,
      provisionRequired: 0,
      sharePct: 0,
    },
    {
      key: 'dpd_8_30',
      label: 'ຊັກຊ້າ 8–30 ວັນ',
      classification: 'ໜີ້ຕ່ຳກວ່າມາດຕະຖານ (Substandard)',
      provisionRate: 25,
      loanCount: 0,
      outstandingPrincipal: 0,
      provisionRequired: 0,
      sharePct: 0,
    },
    {
      key: 'dpd_31_90',
      label: 'ຊັກຊ້າ 31–90 ວັນ (NPL)',
      classification: 'ໜີ້ສົງໄສຈະສູນເສຍ (Doubtful)',
      provisionRate: 50,
      loanCount: 0,
      outstandingPrincipal: 0,
      provisionRequired: 0,
      sharePct: 0,
    },
    {
      key: 'dpd_90_plus',
      label: 'ຊັກຊ້າ > 90 ວັນ (NPL)',
      classification: 'ໜີ້ສູນເສຍ (Loss)',
      provisionRate: 100,
      loanCount: 0,
      outstandingPrincipal: 0,
      provisionRequired: 0,
      sharePct: 0,
    },
  ];

  let totalActivePrincipal = 0;
  let par1Amount = 0;
  let par30Amount = 0;
  let totalCollateralValue = 0;
  let totalLateFeesAccrued = 0;

  let scoreSum = 0;
  let scoreCount = 0;
  let dtiSum = 0;
  let dtiCount = 0;

  let paidOnTimeCount = 0;
  let totalPaidOrDueCount = 0;

  for (const loan of scopedLoans) {
    if (loan.creditAnalysis) {
      scoreSum += loan.creditAnalysis.creditScore;
      scoreCount += 1;
      dtiSum += loan.creditAnalysis.dtiRatio;
      dtiCount += 1;
    }
    for (const row of loan.schedule) {
      if (row.status === 'paid') {
        totalPaidOrDueCount += 1;
        if (!row.paidAt || row.paidAt.split('T')[0] <= row.dueDate) {
          paidOnTimeCount += 1;
        }
      } else if (row.dueDate < todayIso) {
        totalPaidOrDueCount += 1;
      }
    }
  }

  for (const loan of openLoans) {
    const remPrincipal = getRemainingPrincipal(loan);
    totalActivePrincipal = roundForCurrency(totalActivePrincipal + remPrincipal, currencyFilter);
    if (loan.collateral && loan.collateral.estimatedValue > 0) {
      totalCollateralValue = roundForCurrency(
        totalCollateralValue + loan.collateral.estimatedValue,
        currencyFilter
      );
    }

    const penaltyRate = loan.dailyPenaltyRate ?? DEFAULT_DAILY_PENALTY_RATE;
    for (const row of loan.schedule) {
      if (row.status !== 'paid') {
        totalLateFeesAccrued = roundForCurrency(
          totalLateFeesAccrued +
            calculateInstallmentLateFee(
              row,
              todayIso,
              penaltyRate,
              loan.dailyPenaltyAmount,
              currencyFilter
            ).lateFee,
          currencyFilter
        );
      }
    }

    const next = getNextUnpaidInstallment(loan);
    const overdueDays = next ? Math.max(0, daysBetweenIso(next.dueDate, todayIso)) : 0;

    if (overdueDays >= 1) {
      par1Amount = roundForCurrency(par1Amount + remPrincipal, currencyFilter);
    }
    if (overdueDays >= 30) {
      par30Amount = roundForCurrency(par30Amount + remPrincipal, currencyFilter);
    }

    let bucketIndex = 0;
    if (overdueDays >= 91) bucketIndex = 4;
    else if (overdueDays >= 31) bucketIndex = 3;
    else if (overdueDays >= 8) bucketIndex = 2;
    else if (overdueDays >= 1) bucketIndex = 1;

    buckets[bucketIndex].loanCount += 1;
    buckets[bucketIndex].outstandingPrincipal = roundForCurrency(
      buckets[bucketIndex].outstandingPrincipal + remPrincipal,
      currencyFilter
    );
  }

  let totalProvisionRequired = 0;
  for (const b of buckets) {
    b.provisionRequired = roundForCurrency(
      (b.outstandingPrincipal * b.provisionRate) / 100,
      currencyFilter
    );
    b.sharePct =
      totalActivePrincipal > 0
        ? Math.round((b.outstandingPrincipal / totalActivePrincipal) * 1000) / 10
        : 0;
    totalProvisionRequired = roundForCurrency(
      totalProvisionRequired + b.provisionRequired,
      currencyFilter
    );
  }

  return {
    currency: currencyFilter,
    totalActivePrincipal,
    par1Amount,
    par1Pct: totalActivePrincipal > 0 ? Math.round((par1Amount / totalActivePrincipal) * 1000) / 10 : 0,
    par30Amount,
    par30Pct: totalActivePrincipal > 0 ? Math.round((par30Amount / totalActivePrincipal) * 1000) / 10 : 0,
    totalProvisionRequired,
    totalCollateralValue,
    collateralCoveragePct:
      totalActivePrincipal > 0
        ? Math.round((totalCollateralValue / totalActivePrincipal) * 1000) / 10
        : 0,
    avgCreditScore: scoreCount > 0 ? Math.round(scoreSum / scoreCount) : 0,
    avgDtiRatio: dtiCount > 0 ? Math.round((dtiSum / dtiCount) * 10) / 10 : 0,
    onTimeInstallmentPct:
      totalPaidOrDueCount > 0 ? Math.round((paidOnTimeCount / totalPaidOrDueCount) * 1000) / 10 : 100,
    totalLateFeesAccrued,
    agingBuckets: buckets,
  };
}

export const TRASH_RETENTION_DAYS = 30;
const MS_PER_DAY = 1000 * 60 * 60 * 24;

export function generateUniqueContractId(existingLoans: { id: string }[]): string {
  const year = new Date().getFullYear();
  const usedIds = new Set(existingLoans.map((l) => l.id.toUpperCase()));
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    const candidate = `CP-${year}-${code}`;
    if (!usedIds.has(candidate.toUpperCase())) {
      return candidate;
    }
  }
  let seq = 10000 + existingLoans.length + 1;
  while (usedIds.has(`CP-${year}-${seq}`.toUpperCase())) {
    seq += 1;
  }
  return `CP-${year}-${seq}`;
}

export function isLegacyLoanId(id: string): boolean {
  return /^LN-/i.test((id || '').trim());
}

export function convertLegacyLoanId(id: string): string {
  const trimmed = (id || '').trim();
  if (/^LN-/i.test(trimmed)) {
    return `CP-${trimmed.slice(3)}`;
  }
  return trimmed;
}

export function replaceLegacyLoanIdsInText(text: string): string {
  if (!text) return text;
  return text.replace(/\bLN-([a-zA-Z0-9_-]+)\b/gi, 'CP-$1');
}

export function buildLegacyLoanIdMap(loans: { id: string }[]): Record<string, string> {
  const used = new Set(
    loans.filter((l) => !isLegacyLoanId(l.id)).map((l) => l.id.toUpperCase())
  );
  const idMap: Record<string, string> = {};
  for (const loan of loans) {
    if (!isLegacyLoanId(loan.id)) continue;
    const baseTarget = convertLegacyLoanId(loan.id);
    let candidate = baseTarget;
    let suffix = 1;
    while (used.has(candidate.toUpperCase())) {
      candidate = `${baseTarget}-${suffix}`;
      suffix += 1;
    }
    used.add(candidate.toUpperCase());
    idMap[loan.id] = candidate;
  }
  return idMap;
}

export function hasLegacyLoanPrefix(
  loans: { id: string }[],
  auditLogs: { loanId: string; summary: string }[] = [],
  queue: { loanId: string; description: string }[] = []
): boolean {
  if (loans.some((l) => isLegacyLoanId(l.id))) return true;
  if (auditLogs.some((a) => isLegacyLoanId(a.loanId) || /\bLN-[a-zA-Z0-9_-]+\b/i.test(a.summary))) {
    return true;
  }
  if (queue.some((q) => isLegacyLoanId(q.loanId) || /\bLN-[a-zA-Z0-9_-]+\b/i.test(q.description))) {
    return true;
  }
  return false;
}

export function migrateLocalPortfolioIds(params: {
  loans: LoanContract[];
  auditLogs: AuditEntry[];
  offlineQueue: OfflineQueueItem[];
}): {
  changed: boolean;
  idMap: Record<string, string>;
  loans: LoanContract[];
  auditLogs: AuditEntry[];
  offlineQueue: OfflineQueueItem[];
} {
  const idMap = buildLegacyLoanIdMap(params.loans);

  const mapLoanId = (rawId: string): string => {
    if (!rawId) return rawId;
    if (idMap[rawId]) return idMap[rawId];
    return isLegacyLoanId(rawId) ? convertLegacyLoanId(rawId) : rawId;
  };

  let changed = Object.keys(idMap).length > 0;

  const loans = params.loans.map((loan) => {
    const nextId = mapLoanId(loan.id);
    if (nextId !== loan.id) {
      changed = true;
      return { ...loan, id: nextId };
    }
    return loan;
  });

  const auditLogs = params.auditLogs.map((entry) => {
    const nextLoanId = mapLoanId(entry.loanId);
    const nextSummary = replaceLegacyLoanIdsInText(entry.summary);
    if (nextLoanId !== entry.loanId || nextSummary !== entry.summary) {
      changed = true;
      return { ...entry, loanId: nextLoanId, summary: nextSummary };
    }
    return entry;
  });

  const offlineQueue = params.offlineQueue.map((item) => {
    const nextLoanId = mapLoanId(item.loanId);
    const nextDescription = replaceLegacyLoanIdsInText(item.description);
    let nextPayload = item.payload;
    let payloadChanged = false;

    if (item.payload.newLoan && mapLoanId(item.payload.newLoan.id) !== item.payload.newLoan.id) {
      payloadChanged = true;
      nextPayload = {
        ...nextPayload,
        newLoan: {
          ...item.payload.newLoan,
          id: mapLoanId(item.payload.newLoan.id),
        },
      };
    }
    if (item.payload.receipt && mapLoanId(item.payload.receipt.loanId) !== item.payload.receipt.loanId) {
      payloadChanged = true;
      nextPayload = {
        ...nextPayload,
        receipt: {
          ...item.payload.receipt,
          loanId: mapLoanId(item.payload.receipt.loanId),
        },
      };
    }
    if (item.payload.auditEntry) {
      const ae = item.payload.auditEntry;
      const aeLoanId = mapLoanId(ae.loanId);
      const aeSummary = replaceLegacyLoanIdsInText(ae.summary);
      if (aeLoanId !== ae.loanId || aeSummary !== ae.summary) {
        payloadChanged = true;
        nextPayload = {
          ...nextPayload,
          auditEntry: { ...ae, loanId: aeLoanId, summary: aeSummary },
        };
      }
    }

    if (nextLoanId !== item.loanId || nextDescription !== item.description || payloadChanged) {
      changed = true;
      return {
        ...item,
        loanId: nextLoanId,
        description: nextDescription,
        payload: nextPayload,
      };
    }
    return item;
  });

  return { changed, idMap, loans, auditLogs, offlineQueue };
}

export function computeTrashExpiryIso(deletedAtIso?: string): string {
  const baseMs = deletedAtIso ? Date.parse(deletedAtIso) : Date.now();
  const safeBase = Number.isFinite(baseMs) ? baseMs : Date.now();
  return new Date(safeBase + TRASH_RETENTION_DAYS * MS_PER_DAY).toISOString();
}

export function getTrashRemainingDays(expiresAtIso?: string, deletedAtIso?: string): number {
  const nowMs = Date.now();
  let expMs = expiresAtIso ? Date.parse(expiresAtIso) : NaN;
  if (!Number.isFinite(expMs)) {
    const delMs = deletedAtIso ? Date.parse(deletedAtIso) : nowMs;
    expMs = (Number.isFinite(delMs) ? delMs : nowMs) + TRASH_RETENTION_DAYS * MS_PER_DAY;
  }
  const diff = expMs - nowMs;
  if (diff <= 0) return 0;
  return Math.max(1, Math.ceil(diff / MS_PER_DAY));
}

export function isTrashItemExpired(
  loan: { isDeleted?: boolean; expiresAt?: string; deletedAt?: string },
  nowMs = Date.now()
): boolean {
  if (!loan.isDeleted) return false;
  let expMs = loan.expiresAt ? Date.parse(loan.expiresAt) : NaN;
  if (!Number.isFinite(expMs)) {
    if (!loan.deletedAt) return false;
    const delMs = Date.parse(loan.deletedAt);
    if (!Number.isFinite(delMs)) return false;
    expMs = delMs + TRASH_RETENTION_DAYS * MS_PER_DAY;
  }
  return expMs <= nowMs;
}

