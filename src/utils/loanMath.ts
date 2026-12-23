import {
  AgingBucketSummary,
  AuditEntry,
  CapitalReconciliationSummary,
  CollateralType,
  CreditAnalysis,
  CurrencyCode,
  EarlyPayoffCalculation,
  InstallmentRow,
  InterestDiscountMode,
  InterestMethod,
  InterestRateBasis,
  LoanContract,
  LoanStatus,
  OfflineQueueItem,
  OperatingExpenseRecord,
  OverpaymentRule,
  PartialPaymentRecord,
  PaymentChannel,
  PaymentFrequency,
  PnLCarryForwardRecord,
  PnLCarryForwardSource,
  PnLPeriodMode,
  PortfolioAnalytics,
  ProfitAndLossBreakdown,
  ProfitAndLossReport,
  RenewHistoryEntry,
  RiskGrade,
  RolloverMode,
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
    decimals: 0,
    cushionThreshold: 300,
  },
};

export function resolveCurrency(currency?: CurrencyCode): CurrencyCode {
  if (currency === 'THB' || currency === 'USD' || currency === 'LAK') return currency;
  return 'LAK';
}

export function roundForCurrency(amount: number, _currency: CurrencyCode = 'LAK'): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount);
}

export function formatCurrency(amount: number, currency: CurrencyCode = 'LAK'): string {
  const cur = resolveCurrency(currency);
  const cfg = CURRENCY_CONFIG[cur];
  const safe = Number.isFinite(amount) ? amount : 0;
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
  return Math.round(num).toLocaleString('en-US');
}

export function formatNumberToInputText(value: number | undefined, _currency: CurrencyCode = 'LAK'): string {
  if (typeof value !== 'number' || !Number.isFinite(value) || value === 0) return '';
  return formatMoneyInputText(String(Math.round(value)), false);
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

export const FREQUENCY_OPTIONS: PaymentFrequency[] = [
  'daily',
  'every_3_days',
  'every_5_days',
  'weekly',
  'every_10_days',
  'every_14_days',
  'every_15_days',
  'monthly',
  'custom',
];

export const FREQUENCY_LABELS: Record<PaymentFrequency, string> = {
  daily: 'ລາຍວັນ (ທຸກໆ 1 ມື້)',
  every_3_days: 'ທຸກໆ 3 ມື້ / 10 ງວດຕໍ່ເດືອນ',
  every_5_days: 'ທຸກໆ 5 ມື້ / 6 ງວດຕໍ່ເດືອນ',
  weekly: 'ລາຍອາທິດ / 4 ງວດຕໍ່ເດືອນ (ທຸກໆ 7 ມື້)',
  every_10_days: 'ທຸກໆ 10 ມື້ / 3 ງວດຕໍ່ເດືອນ',
  every_14_days: 'ທຸກໆ 2 ອາທິດ / 2 ງວດຕໍ່ເດືອນ (14 ມື້)',
  every_15_days: 'ທຸກໆ 15 ມື້ / 2 ງວດຕໍ່ເດືອນ',
  monthly: 'ລາຍເດືອນ (1 ງວດຕໍ່ເດືອນ)',
  every_n_days: 'ກຳນົດເອງ (ທຸກໆ N ມື້)',
  custom: 'ກຳນົດເອງ (Custom ຈຳນວນມື້)',
};

export const FREQUENCY_SHORT_LABELS: Record<PaymentFrequency, string> = {
  daily: 'ລາຍວັນ',
  every_3_days: 'ທຸກ 3 ມື້',
  every_5_days: 'ທຸກ 5 ມື້',
  weekly: 'ລາຍອາທິດ (7 ມື້)',
  every_10_days: 'ທຸກ 10 ມື້',
  every_14_days: 'ທຸກ 2 ອາທິດ (14 ມື້)',
  every_15_days: 'ທຸກ 15 ມື້',
  monthly: 'ລາຍເດືອນ',
  every_n_days: 'ທຸກ N ມື້',
  custom: 'ກຳນົດເອງ',
};

export const PERIODS_PER_MONTH: Record<PaymentFrequency, number> = {
  daily: 30,
  every_3_days: 10,
  every_5_days: 6,
  weekly: 4,
  every_10_days: 3,
  every_14_days: 2,
  every_15_days: 2,
  monthly: 1,
  every_n_days: 1,
  custom: 1,
};

export const MAX_SCHEDULE_CYCLE_DAYS = 30;

export function normalizeCustomIntervalDays(days?: number): number {
  if (typeof days !== 'number' || !Number.isFinite(days)) return 5;
  return Math.max(1, Math.min(365, Math.round(days)));
}

export interface CustomScheduleValidationResult {
  valid: boolean;
  termCount: number;
  daysPerInstallment: number;
  totalDays: number;
  error: string | null;
}

export function validateCustomScheduleTerms(
  termCountRaw: number,
  daysPerInstallmentRaw: number,
  maxTotalDays: number = MAX_SCHEDULE_CYCLE_DAYS
): CustomScheduleValidationResult {
  const termCount = Number.isFinite(termCountRaw) ? Math.floor(termCountRaw) : 0;
  const daysPerInstallment = Number.isFinite(daysPerInstallmentRaw)
    ? Math.floor(daysPerInstallmentRaw)
    : 0;
  const totalDays = termCount > 0 && daysPerInstallment > 0 ? termCount * daysPerInstallment : 0;

  if (termCount < 1) {
    return {
      valid: false,
      termCount,
      daysPerInstallment,
      totalDays,
      error: 'ກະລຸນາປ້ອນ "ຈຳນວນງວດ" ຢ່າງໜ້ອຍ 1 ງວດ',
    };
  }

  if (daysPerInstallment < 1) {
    return {
      valid: false,
      termCount,
      daysPerInstallment,
      totalDays,
      error: 'ກະລຸນາປ້ອນ "ຈຳນວນວັນຕໍ່ງວດ" ຢ່າງໜ້ອຍ 1 ວັນ',
    };
  }

  if (totalDays > maxTotalDays) {
    return {
      valid: false,
      termCount,
      daysPerInstallment,
      totalDays,
      error: `ຜົນລວມຈຳນວນວັນທັງໝົດ (${termCount} ງວດ × ${daysPerInstallment} ວັນ = ${totalDays} ວັນ) ເກີນ ${maxTotalDays} ວັນຕໍ່ເດືອນ — ກະລຸນາປັບຄ່າໃຫ້ບໍ່ເກີນ ${maxTotalDays} ວັນ`,
    };
  }

  return {
    valid: true,
    termCount,
    daysPerInstallment,
    totalDays,
    error: null,
  };
}

export function formatPaymentScheduleSummary(
  termCount: number,
  daysPerInstallment: number
): string {
  return `ກຳນົດຈ່າຍ ${termCount} ງວດ / ງວດລະ ${daysPerInstallment} ວັນ`;
}

export function getPeriodsPerMonth(
  frequency: PaymentFrequency,
  customIntervalDays?: number
): number {
  if (frequency === 'custom' || frequency === 'every_n_days') {
    return 30 / normalizeCustomIntervalDays(customIntervalDays);
  }
  return PERIODS_PER_MONTH[frequency] ?? 1;
}

export function getAutoTermCount(
  frequency: PaymentFrequency,
  customIntervalDays?: number
): number {
  if (frequency === 'custom' || frequency === 'every_n_days') {
    const days = normalizeCustomIntervalDays(customIntervalDays);
    return Math.max(1, Math.min(365, Math.floor(30 / days)));
  }
  return Math.max(1, Math.min(365, Math.round(PERIODS_PER_MONTH[frequency] ?? 1)));
}

export function getFrequencyShortLabel(
  frequency: PaymentFrequency,
  customIntervalDays?: number,
  firstInstallmentDays?: number
): string {
  if (frequency === 'custom' || frequency === 'every_n_days') {
    const days = normalizeCustomIntervalDays(customIntervalDays);
    if (
      typeof firstInstallmentDays === 'number' &&
      Number.isFinite(firstInstallmentDays) &&
      firstInstallmentDays >= 1 &&
      firstInstallmentDays !== days
    ) {
      return `ງວດລະ ${days} ວັນ (ງວດ 1: ${normalizeCustomIntervalDays(firstInstallmentDays)} ວັນ)`;
    }
    return `ງວດລະ ${days} ວັນ`;
  }
  return FREQUENCY_SHORT_LABELS[frequency] ?? 'ລາຍເດືອນ';
}

export function getRateBasisDisplayText(
  rate: number,
  basis: InterestRateBasis = 'monthly'
): string {
  const safeRate = Number.isFinite(rate) ? rate : 0;
  return basis === 'total_contract'
    ? `${safeRate}% ຕໍ່ສັນຍາ`
    : `${safeRate}% ຕໍ່ເດືອນ`;
}

export function getMonthlyInstallmentEquivalent(
  installmentAmount: number,
  frequency: PaymentFrequency,
  customIntervalDays?: number,
  termCount?: number
): number {
  const periods = getPeriodsPerMonth(frequency, customIntervalDays);
  const effectivePeriods =
    typeof termCount === 'number' && Number.isFinite(termCount) && termCount > 0
      ? Math.min(periods, termCount)
      : periods;
  return installmentAmount * effectivePeriods;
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

export function getFrequencyIntervalDays(
  frequency: PaymentFrequency,
  customIntervalDays?: number
): number {
  if (frequency === 'daily') return 1;
  if (frequency === 'every_3_days') return 3;
  if (frequency === 'every_5_days') return 5;
  if (frequency === 'weekly') return 7;
  if (frequency === 'every_10_days') return 10;
  if (frequency === 'every_14_days') return 14;
  if (frequency === 'every_15_days') return 15;
  if (frequency === 'custom' || frequency === 'every_n_days') {
    return normalizeCustomIntervalDays(customIntervalDays);
  }
  return 30;
}

export function getFirstInstallmentGapDays(
  frequency: PaymentFrequency,
  customIntervalDays?: number
): number {
  const interval = getFrequencyIntervalDays(frequency, customIntervalDays);
  return interval <= 1 ? 1 : interval - 1;
}

export function getScheduleDateRuleSummary(
  frequency: PaymentFrequency,
  customIntervalDays?: number
): string {
  const interval = getFrequencyIntervalDays(frequency, customIntervalDays);
  const firstGap = getFirstInstallmentGapDays(frequency, customIntervalDays);
  if (interval <= 1) {
    return 'ງວດທີ 1 ຫ່າງ 1 ວັນ · ງວດຕໍ່ໄປທຸກໆ 1 ວັນ (ເດືອນ 31 ວັນ ນັບ 30 ວັນ · ກຸມພາ 28–29 ວັນຕາມຈິງ)';
  }
  return `ງວດທີ 1 ຫ່າງ ${firstGap} ວັນ · ງວດຕໍ່ໄປທຸກໆ ${interval} ວັນ (ເດືອນ 31 ວັນ ນັບ 30 ວັນ · ກຸມພາ 28–29 ວັນຕາມຈິງ)`;
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getFebLastDay(year: number): number {
  return isLeapYear(year) ? 29 : 28;
}

/**
 * Month day count for cross-month due-date calculation:
 * - Months with 31 days (Jan, Mar, May, Jul, Aug, Oct, Dec) count strictly as 30 days.
 * - Months with 30 days (Apr, Jun, Sep, Nov) count as 30 days.
 * - February uses its actual calendar days (28 in common years, 29 in leap years).
 */
export function getMonthCycleLength(year: number, month: number): number {
  if (month === 2) return getFebLastDay(year);
  return 30;
}

function formatIsoYmd(year: number, month: number, day: number): string {
  const yyyy = String(year).padStart(4, '0');
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function addDaysStandard30Month(startIso: string, offsetDays: number): string {
  const parts = (startIso || '').split('T')[0].split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return getTodayIso();
  }
  let [year, month, day] = parts;
  if (offsetDays <= 0) return formatIsoYmd(year, month, day);

  let currentMonthLen = getMonthCycleLength(year, month);
  if (day > currentMonthLen) {
    day = currentMonthLen;
  }

  let remaining = Math.round(offsetDays);
  while (remaining > 0) {
    currentMonthLen = getMonthCycleLength(year, month);
    const daysLeftInMonth = currentMonthLen - day;
    if (remaining <= daysLeftInMonth) {
      day += remaining;
      remaining = 0;
    } else {
      remaining -= daysLeftInMonth + 1;
      month += 1;
      if (month > 12) {
        month = 1;
        year += 1;
      }
      day = 1;
    }
  }

  return formatIsoYmd(year, month, day);
}

export function addPeriodDate(
  startIso: string,
  periodIndex: number,
  frequency: PaymentFrequency,
  customIntervalDays?: number
): string {
  if (periodIndex <= 0) return startIso;
  const interval = getFrequencyIntervalDays(frequency, customIntervalDays);
  const firstGap = getFirstInstallmentGapDays(frequency, customIntervalDays);
  const totalOffsetDays = firstGap + (periodIndex - 1) * interval;
  return addDaysStandard30Month(startIso, totalOffsetDays);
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
  customIntervalDays?: number;
  startDate: string;
  currency?: CurrencyCode;
  customDueDates?: Record<number, string>;
}

function computeFlatInstallmentBase(
  totalTarget: number,
  termCount: number,
  currency: CurrencyCode
): number {
  if (termCount <= 1) return Math.max(0, totalTarget);
  if (currency === 'LAK' && totalTarget >= 1000 * termCount) {
    const avg = totalTarget / termCount;
    const nearestK = Math.round(avg / 1000) * 1000;
    const floorK = Math.floor(avg / 1000) * 1000;
    if (nearestK > 0 && nearestK * (termCount - 1) < totalTarget) {
      return nearestK;
    }
    return Math.max(0, floorK);
  }
  return Math.floor(totalTarget / termCount);
}

export function solveReducingPeriodRate(
  targetTotalRatePercent: number,
  termCount: number
): number {
  const cleanRate = Number.isFinite(targetTotalRatePercent)
    ? Math.max(0, targetTotalRatePercent)
    : 0;
  const n = Math.max(1, Math.round(termCount));
  if (cleanRate <= 0) return 0;

  const targetRatio = cleanRate / 100;
  if (n === 1) return targetRatio;

  const evalInterestRatio = (r: number): number => {
    if (r <= 0) return 0;
    const denom = 1 - Math.pow(1 + r, -n);
    if (denom <= 0) return Number.POSITIVE_INFINITY;
    return (n * r) / denom - 1;
  };

  let lo = 0;
  let hi = Math.max(targetRatio, 0.01);
  let guard = 0;
  while (evalInterestRatio(hi) < targetRatio && guard < 60) {
    hi *= 2;
    guard += 1;
  }

  for (let iter = 0; iter < 80; iter++) {
    const mid = (lo + hi) / 2;
    if (evalInterestRatio(mid) < targetRatio) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  return (lo + hi) / 2;
}

export function getEffectivePeriodRatePct(
  targetTotalRatePercent: number,
  termCount: number,
  interestMethod: InterestMethod
): number {
  const cleanRate = Number.isFinite(targetTotalRatePercent)
    ? Math.max(0, targetTotalRatePercent)
    : 0;
  const n = Math.max(1, Math.round(termCount));
  if (cleanRate <= 0) return 0;
  if (interestMethod === 'flat') {
    return cleanRate / n;
  }
  return solveReducingPeriodRate(cleanRate, n) * 100;
}

export function calculateEffectiveInterestRatePct(
  principalAmount: number,
  totalInterest: number
): number {
  if (
    !Number.isFinite(principalAmount) ||
    !Number.isFinite(totalInterest) ||
    principalAmount <= 0 ||
    totalInterest <= 0
  ) {
    return 0;
  }
  return Math.round((totalInterest / principalAmount) * 10000) / 100;
}

export function generateAmortizationSchedule(params: SimulationParams): InstallmentRow[] {
  const {
    principalAmount,
    monthlyInterestRate,
    termCount,
    interestMethod,
    frequency,
    customIntervalDays,
    startDate,
    customDueDates,
  } = params;
  const currency = resolveCurrency(params.currency);
  const cleanPrincipal = Math.max(0, Math.round(principalAmount));
  const cleanTerm = Math.max(0, Math.round(termCount));
  if (cleanPrincipal <= 0 || cleanTerm <= 0) return [];

  const cleanRatePercent = Number.isFinite(monthlyInterestRate)
    ? Math.max(0, monthlyInterestRate)
    : 0;
  const totalTargetInterest = Math.round(cleanPrincipal * (cleanRatePercent / 100));

  const resolveDueDate = (installmentNo: number): string => {
    const override = customDueDates?.[installmentNo];
    if (override && /^\d{4}-\d{2}-\d{2}$/.test(override)) {
      return override;
    }
    return addPeriodDate(startDate, installmentNo, frequency, customIntervalDays);
  };

  const rows: InstallmentRow[] = [];
  let balance = cleanPrincipal;

  if (interestMethod === 'flat' || totalTargetInterest <= 0 || cleanTerm === 1) {
    const basePrincipal = computeFlatInstallmentBase(cleanPrincipal, cleanTerm, currency);
    const baseInterest = computeFlatInstallmentBase(totalTargetInterest, cleanTerm, currency);

    let accumulatedPrincipal = 0;
    let accumulatedInterest = 0;

    for (let k = 1; k <= cleanTerm; k++) {
      const isLast = k === cleanTerm;
      const principalDue = isLast
        ? Math.max(0, cleanPrincipal - accumulatedPrincipal)
        : basePrincipal;
      const interestDue = isLast
        ? Math.max(0, totalTargetInterest - accumulatedInterest)
        : baseInterest;
      const totalDue = principalDue + interestDue;
      const endingBalance = isLast ? 0 : Math.max(0, balance - principalDue);

      rows.push({
        installmentNo: k,
        dueDate: resolveDueDate(k),
        beginningBalance: balance,
        principalDue,
        interestDue,
        totalDue,
        endingBalance,
        status: 'pending',
      });

      accumulatedPrincipal += principalDue;
      accumulatedInterest += interestDue;
      balance = endingBalance;
    }
  } else {
    // Reducing Balance calibrated to deliver exact totalTargetInterest across N installments
    const periodRate = solveReducingPeriodRate(cleanRatePercent, cleanTerm);
    const factor = Math.pow(1 + periodRate, -cleanTerm);
    const exactPmt = (cleanPrincipal * periodRate) / (1 - factor);

    const exactPrincipals: number[] = [];
    const exactInterests: number[] = [];
    let exactBal = cleanPrincipal;

    for (let k = 1; k <= cleanTerm; k++) {
      const isLast = k === cleanTerm;
      const exactInt = exactBal * periodRate;
      const exactPrin = isLast ? exactBal : Math.max(0, Math.min(exactBal, exactPmt - exactInt));
      exactInterests.push(exactInt);
      exactPrincipals.push(exactPrin);
      exactBal = isLast ? 0 : Math.max(0, exactBal - exactPrin);
    }

    const useThousandIntStep =
      currency === 'LAK' &&
      totalTargetInterest >= 10000 * cleanTerm &&
      totalTargetInterest % 1000 === 0;
    const useThousandPrinStep =
      currency === 'LAK' &&
      cleanPrincipal >= 10000 * cleanTerm &&
      cleanPrincipal % 1000 === 0;
    const intStep = useThousandIntStep ? 1000 : 1;
    const prinStep = useThousandPrinStep ? 1000 : 1;

    const roundedInterests: number[] = [];
    const roundedPrincipals: number[] = [];
    let cumExactInt = 0;
    let cumRoundedInt = 0;
    let cumExactPrin = 0;
    let cumRoundedPrin = 0;

    for (let k = 1; k <= cleanTerm; k++) {
      const isLast = k === cleanTerm;
      const idx = k - 1;
      cumExactInt += exactInterests[idx];
      cumExactPrin += exactPrincipals[idx];

      let interestDue: number;
      if (isLast) {
        interestDue = Math.max(0, totalTargetInterest - cumRoundedInt);
      } else {
        const targetCumInt =
          intStep > 1 ? Math.round(cumExactInt / intStep) * intStep : Math.round(cumExactInt);
        interestDue = Math.max(
          0,
          Math.min(totalTargetInterest - cumRoundedInt, targetCumInt - cumRoundedInt)
        );
      }
      cumRoundedInt += interestDue;
      roundedInterests.push(interestDue);

      let principalDue: number;
      if (isLast) {
        principalDue = Math.max(0, cleanPrincipal - cumRoundedPrin);
      } else {
        const targetCumPrin =
          prinStep > 1 ? Math.round(cumExactPrin / prinStep) * prinStep : Math.round(cumExactPrin);
        principalDue = Math.max(
          0,
          Math.min(cleanPrincipal - cumRoundedPrin, targetCumPrin - cumRoundedPrin)
        );
      }
      cumRoundedPrin += principalDue;
      roundedPrincipals.push(principalDue);
    }

    // Preserve exact sums while guaranteeing smooth reducing-balance monotonicity
    roundedInterests.sort((a, b) => b - a);
    roundedPrincipals.sort((a, b) => a - b);

    for (let k = 1; k <= cleanTerm; k++) {
      const isLast = k === cleanTerm;
      const idx = k - 1;
      const interestDue = roundedInterests[idx];
      const principalDue = isLast ? balance : Math.min(balance, roundedPrincipals[idx]);
      const totalDue = principalDue + interestDue;
      const endingBalance = isLast ? 0 : Math.max(0, balance - principalDue);

      rows.push({
        installmentNo: k,
        dueDate: resolveDueDate(k),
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

export function getRowPaidInterest(row: InstallmentRow): number {
  const due = Math.max(0, Math.round(row.interestDue));
  if (typeof row.paidInterest === 'number' && Number.isFinite(row.paidInterest)) {
    return Math.min(due, Math.max(0, Math.round(row.paidInterest)));
  }
  if (row.status === 'paid') return due;
  const basePaid = Math.max(0, Math.round((row.paidAmount ?? 0) - (row.lateFeePaid ?? 0)));
  return Math.min(due, basePaid);
}

export function getRowPaidPrincipal(row: InstallmentRow): number {
  const due = Math.max(0, Math.round(row.principalDue));
  if (typeof row.paidPrincipal === 'number' && Number.isFinite(row.paidPrincipal)) {
    return Math.min(due, Math.max(0, Math.round(row.paidPrincipal)));
  }
  if (row.status === 'paid') return due;
  const basePaid = Math.max(0, Math.round((row.paidAmount ?? 0) - (row.lateFeePaid ?? 0)));
  const paidInt = getRowPaidInterest(row);
  return Math.min(due, Math.max(0, basePaid - paidInt));
}

export function getRowPaidBaseTotal(row: InstallmentRow): number {
  return getRowPaidPrincipal(row) + getRowPaidInterest(row);
}

export function getRowRemainingPrincipal(row: InstallmentRow): number {
  if (row.status === 'paid') return 0;
  return Math.max(0, Math.round(row.principalDue) - getRowPaidPrincipal(row));
}

export function getRowRemainingInterest(row: InstallmentRow): number {
  if (row.status === 'paid') return 0;
  return Math.max(0, Math.round(row.interestDue) - getRowPaidInterest(row));
}

export function getRowRemainingDue(row: InstallmentRow): number {
  if (row.status === 'paid') return 0;
  return Math.max(0, getRowRemainingPrincipal(row) + getRowRemainingInterest(row));
}

export function getLoanTotalPaidPrincipal(schedule: InstallmentRow[]): number {
  return schedule.reduce((sum, r) => sum + getRowPaidPrincipal(r), 0);
}

export function getLoanTotalPaidInterest(schedule: InstallmentRow[]): number {
  return schedule.reduce((sum, r) => sum + getRowPaidInterest(r), 0);
}

export function getLoanTotalPaidLateFee(schedule: InstallmentRow[]): number {
  return schedule.reduce((sum, r) => sum + Math.max(0, Math.round(r.lateFeePaid ?? 0)), 0);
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
  const alreadyPaidFee = Math.max(0, Math.round(row.lateFeePaid ?? 0));
  const alreadyDiscountedFee = Math.max(0, Math.round(row.lateFeeDiscountAmount ?? 0));
  const alreadySettledFee = alreadyPaidFee + alreadyDiscountedFee;
  if (typeof dailyPenaltyAmount === 'number') {
    if (dailyPenaltyAmount <= 0) {
      return { overdueDays, lateFee: 0 };
    }
    const accrued = roundForCurrency(dailyPenaltyAmount * overdueDays, currency);
    return {
      overdueDays,
      lateFee: Math.max(0, accrued - alreadySettledFee),
    };
  }
  const unpaidBase = getRowRemainingDue(row);
  const accrued = roundForCurrency(unpaidBase * (dailyPenaltyRate / 100) * overdueDays, currency);
  return { overdueDays, lateFee: Math.max(0, accrued - alreadySettledFee) };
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

export function computeInterestDiscountAmount(
  maxInterest: number,
  mode: InterestDiscountMode,
  rawValue: number,
  currency: CurrencyCode = 'LAK'
): number {
  const cleanMax = Math.max(0, roundForCurrency(maxInterest, currency));
  if (cleanMax <= 0 || !Number.isFinite(rawValue) || rawValue <= 0) return 0;
  if (mode === 'percent') {
    const pct = Math.min(100, Math.max(0, rawValue));
    return Math.min(cleanMax, roundForCurrency((cleanMax * pct) / 100, currency));
  }
  return Math.min(cleanMax, roundForCurrency(Math.max(0, rawValue), currency));
}

export function applyScheduleInterestDiscount(params: {
  schedule: InstallmentRow[];
  enabled: boolean;
  mode: InterestDiscountMode;
  value: number;
  currency?: CurrencyCode;
}): {
  schedule: InstallmentRow[];
  originalTotalInterest: number;
  discountAmount: number;
  netTotalInterest: number;
} {
  const cur = resolveCurrency(params.currency);
  const { schedule, enabled, mode, value } = params;

  const baseOriginalTotal = roundForCurrency(
    schedule.reduce(
      (sum, row) => sum + Math.max(0, Math.round(row.originalInterestDue ?? row.interestDue)),
      0
    ),
    cur
  );

  if (!enabled || value <= 0) {
    const restoredSchedule = schedule.map((row) => {
      const baseInt = Math.max(0, Math.round(row.originalInterestDue ?? row.interestDue));
      const paidInt = getRowPaidInterest(row);
      const nextInt = Math.max(paidInt, baseInt);
      const nextDiscount = Math.max(0, baseInt - nextInt);
      return {
        ...row,
        originalInterestDue: baseInt,
        interestDue: nextInt,
        interestDiscountAmount: nextDiscount,
        totalDue: Math.round(row.principalDue) + nextInt,
      };
    });
    const netTotalInterest = restoredSchedule.reduce((s, r) => s + Math.round(r.interestDue), 0);
    const actualDiscount = Math.max(0, baseOriginalTotal - netTotalInterest);
    return {
      schedule: restoredSchedule,
      originalTotalInterest: baseOriginalTotal,
      discountAmount: actualDiscount,
      netTotalInterest,
    };
  }

  const rowEligibleMax = schedule.map((row) => {
    const baseInt = Math.max(0, Math.round(row.originalInterestDue ?? row.interestDue));
    const paidInt = getRowPaidInterest(row);
    return Math.max(0, baseInt - paidInt);
  });
  const totalEligible = rowEligibleMax.reduce((s, v) => s + v, 0);
  const requestedDiscount = computeInterestDiscountAmount(baseOriginalTotal, mode, value, cur);
  const targetDiscount = Math.min(totalEligible, requestedDiscount);

  if (targetDiscount <= 0 || totalEligible <= 0) {
    const restoredSchedule = schedule.map((row) => {
      const baseInt = Math.max(0, Math.round(row.originalInterestDue ?? row.interestDue));
      const paidInt = getRowPaidInterest(row);
      const nextInt = Math.max(paidInt, baseInt);
      return {
        ...row,
        originalInterestDue: baseInt,
        interestDue: nextInt,
        interestDiscountAmount: Math.max(0, baseInt - nextInt),
        totalDue: Math.round(row.principalDue) + nextInt,
      };
    });
    const netTotalInterest = restoredSchedule.reduce((s, r) => s + Math.round(r.interestDue), 0);
    return {
      schedule: restoredSchedule,
      originalTotalInterest: baseOriginalTotal,
      discountAmount: Math.max(0, baseOriginalTotal - netTotalInterest),
      netTotalInterest,
    };
  }

  const rawAllocations = rowEligibleMax.map((eligible) => {
    const exact = (eligible / totalEligible) * targetDiscount;
    const floored = Math.min(eligible, Math.floor(exact));
    return { eligible, floored, remainder: exact - floored };
  });

  let distributed = rawAllocations.reduce((s, item) => s + item.floored, 0);
  let remaining = Math.max(0, targetDiscount - distributed);
  const orderByRemainder = rawAllocations
    .map((item, idx) => ({ idx, remainder: item.remainder }))
    .sort((a, b) => b.remainder - a.remainder);

  for (const { idx } of orderByRemainder) {
    if (remaining <= 0) break;
    if (rawAllocations[idx].floored < rawAllocations[idx].eligible) {
      rawAllocations[idx].floored += 1;
      remaining -= 1;
      distributed += 1;
    }
  }

  const nextSchedule = schedule.map((row, idx) => {
    const baseInt = Math.max(0, Math.round(row.originalInterestDue ?? row.interestDue));
    const discountHere = rawAllocations[idx].floored;
    const nextInt = Math.max(getRowPaidInterest(row), baseInt - discountHere);
    const actualDiscountHere = Math.max(0, baseInt - nextInt);
    return {
      ...row,
      originalInterestDue: baseInt,
      interestDue: nextInt,
      interestDiscountAmount: actualDiscountHere,
      totalDue: Math.round(row.principalDue) + nextInt,
    };
  });

  const netTotalInterest = nextSchedule.reduce((s, r) => s + Math.round(r.interestDue), 0);
  const discountAmount = Math.max(0, baseOriginalTotal - netTotalInterest);

  return {
    schedule: nextSchedule,
    originalTotalInterest: baseOriginalTotal,
    discountAmount,
    netTotalInterest,
  };
}

export function getLoanInterestSummary(loan: LoanContract): {
  originalTotalInterest: number;
  discountAmount: number;
  netTotalInterest: number;
} {
  const cur = resolveCurrency(loan.currency);
  const scheduleOriginalSum = roundForCurrency(
    loan.schedule.reduce(
      (s, r) => s + Math.max(0, Math.round(r.originalInterestDue ?? r.interestDue)),
      0
    ),
    cur
  );
  const scheduleNetSum = roundForCurrency(
    loan.schedule.reduce((s, r) => s + Math.max(0, Math.round(r.interestDue)), 0),
    cur
  );
  const rowDiscountSum = roundForCurrency(
    loan.schedule.reduce(
      (s, r) =>
        s +
        Math.max(
          0,
          Math.round(
            r.interestDiscountAmount ??
              Math.max(0, (r.originalInterestDue ?? r.interestDue) - r.interestDue)
          )
        ),
      0
    ),
    cur
  );

  // Fallback for legacy early-payoff loans saved prior to row-level discount tracking
  if (rowDiscountSum === 0 && loan.earlyPayoffClosed && (loan.earlyPayoffRebate ?? 0) > 0) {
    const rebate = Math.min(scheduleOriginalSum, Math.round(loan.earlyPayoffRebate ?? 0));
    return {
      originalTotalInterest: scheduleOriginalSum,
      discountAmount: rebate,
      netTotalInterest: Math.max(0, scheduleOriginalSum - rebate),
    };
  }

  return {
    originalTotalInterest: Math.max(scheduleOriginalSum, loan.originalTotalInterest ?? 0),
    discountAmount: Math.max(rowDiscountSum, loan.interestDiscountAmount ?? 0),
    netTotalInterest: scheduleNetSum,
  };
}

export function calculateEarlyPayoff(
  loan: LoanContract,
  _todayIso: string,
  discountOptions?: {
    enabled?: boolean;
    mode?: InterestDiscountMode;
    value?: number;
  }
): EarlyPayoffCalculation {
  const currency = resolveCurrency(loan.currency);
  const unpaid = loan.schedule.filter((r) => r.status !== 'paid');
  if (unpaid.length === 0) {
    return {
      remainingPrincipal: 0,
      originalRemainingInterest: 0,
      currentPeriodInterest: 0,
      unearnedInterestTotal: 0,
      interestRebate: 0,
      netPayoffAmount: 0,
      remainingInstallmentsCount: 0,
    };
  }

  const remainingPrincipal = roundForCurrency(
    unpaid.reduce((sum, r) => sum + getRowRemainingPrincipal(r), 0),
    currency
  );
  const totalScheduledRemainingInterest = roundForCurrency(
    unpaid.reduce((sum, r) => sum + getRowRemainingInterest(r), 0),
    currency
  );

  const interestRebate =
    discountOptions?.enabled && (discountOptions.value ?? 0) > 0
      ? computeInterestDiscountAmount(
          totalScheduledRemainingInterest,
          discountOptions.mode ?? 'amount',
          discountOptions.value ?? 0,
          currency
        )
      : 0;

  const netInterestPayable = Math.max(
    0,
    roundForCurrency(totalScheduledRemainingInterest - interestRebate, currency)
  );
  const netPayoffAmount = roundForCurrency(remainingPrincipal + netInterestPayable, currency);

  return {
    remainingPrincipal,
    originalRemainingInterest: totalScheduledRemainingInterest,
    currentPeriodInterest: netInterestPayable,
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
      .reduce((sum, r) => sum + getRowRemainingPrincipal(r), 0),
    currency
  );
}

export interface LoanRemainingTotals {
  remainingPrincipal: number;
  remainingInterest: number;
  remainingTotal: number;
}

export function getLoanRemainingTotals(loan: LoanContract): LoanRemainingTotals {
  const currency = resolveCurrency(loan.currency);
  const unpaid = loan.schedule.filter((r) => r.status !== 'paid');
  const remainingPrincipal = roundForCurrency(
    unpaid.reduce((sum, r) => sum + getRowRemainingPrincipal(r), 0),
    currency
  );
  const remainingInterest = roundForCurrency(
    unpaid.reduce((sum, r) => sum + getRowRemainingInterest(r), 0),
    currency
  );
  const remainingTotal = roundForCurrency(remainingPrincipal + remainingInterest, currency);
  return {
    remainingPrincipal,
    remainingInterest,
    remainingTotal,
  };
}

export interface ScheduleRunningBalance {
  remainingPrincipalAfter: number;
  remainingInterestAfter: number;
  remainingTotalAfter: number;
}

export function computeScheduleRunningBalances(
  schedule: InstallmentRow[]
): ScheduleRunningBalance[] {
  let remPrincipal = schedule.reduce(
    (sum, r) => sum + Math.max(0, Math.round(r.principalDue)),
    0
  );
  let remInterest = schedule.reduce(
    (sum, r) => sum + Math.max(0, Math.round(r.interestDue)),
    0
  );

  return schedule.map((r) => {
    remPrincipal = Math.max(0, remPrincipal - Math.max(0, Math.round(r.principalDue)));
    remInterest = Math.max(0, remInterest - Math.max(0, Math.round(r.interestDue)));
    return {
      remainingPrincipalAfter: remPrincipal,
      remainingInterestAfter: remInterest,
      remainingTotalAfter: remPrincipal + remInterest,
    };
  });
}

export function getTotalRemainingContractPayable(loan: LoanContract, todayIso: string): number {
  const cur = resolveCurrency(loan.currency);
  return loan.schedule
    .filter((r) => r.status !== 'paid')
    .reduce((sum, r) => {
      const { lateFee } = calculateInstallmentLateFee(
        r,
        todayIso,
        loan.dailyPenaltyRate,
        loan.dailyPenaltyAmount,
        cur
      );
      return sum + getRowRemainingDue(r) + lateFee;
    }, 0);
}

export interface ApplyLoanPaymentParams {
  loan: LoanContract;
  installmentNo: number;
  paymentAmount: number;
  lateFee: number;
  interestDiscount?: number;
  lateFeeDiscount?: number;
  channel: PaymentChannel;
  overpaymentRule: OverpaymentRule;
  receiptNo: string;
  nowIso: string;
  todayIso: string;
}

export interface ApplyLoanPaymentResult {
  updatedLoan: LoanContract;
  principalPaid: number;
  interestPaid: number;
  originalInterestDueTarget: number;
  interestDiscountApplied: number;
  lateFeePaid: number;
  originalLateFeeTarget: number;
  lateFeeDiscountApplied: number;
  totalApplied: number;
  changeReturned: number;
  remainingInstallmentBalanceAfter: number;
  isPartialPayment: boolean;
  affectedInstallments: number[];
  excessAppliedNote?: string;
}

export function applyLoanPayment(params: ApplyLoanPaymentParams): ApplyLoanPaymentResult {
  const {
    loan,
    installmentNo,
    paymentAmount,
    lateFee,
    interestDiscount = 0,
    lateFeeDiscount = 0,
    channel,
    overpaymentRule,
    receiptNo,
    nowIso,
    todayIso,
  } = params;
  const cur = resolveCurrency(loan.currency);
  const cleanPayment = Math.max(0, Math.round(paymentAmount));
  let remainingCash = cleanPayment;

  const schedule: InstallmentRow[] = loan.schedule.map((r) => ({
    ...r,
    partialPayments: r.partialPayments ? [...r.partialPayments] : undefined,
  }));

  const targetIdx = schedule.findIndex((r) => r.installmentNo === installmentNo);
  if (targetIdx === -1) {
    return {
      updatedLoan: loan,
      principalPaid: 0,
      interestPaid: 0,
      originalInterestDueTarget: 0,
      interestDiscountApplied: 0,
      lateFeePaid: 0,
      originalLateFeeTarget: 0,
      lateFeeDiscountApplied: 0,
      totalApplied: 0,
      changeReturned: cleanPayment,
      remainingInstallmentBalanceAfter: 0,
      isPartialPayment: false,
      affectedInstallments: [],
    };
  }

  // Apply optional collection-time interest discount & late fee discount onto target installment first
  const initialTargetRow = schedule[targetIdx];
  const originalInterestDueTarget = getRowRemainingInterest(initialTargetRow);
  const cleanDiscountApplied = Math.min(
    originalInterestDueTarget,
    Math.max(0, Math.round(interestDiscount))
  );
  const originalLateFeeTarget = Math.max(0, Math.round(lateFee));
  const cleanLateFeeDiscountApplied = Math.min(
    originalLateFeeTarget,
    Math.max(0, Math.round(lateFeeDiscount))
  );
  const netTargetLateFee = Math.max(0, originalLateFeeTarget - cleanLateFeeDiscountApplied);

  if (remainingCash <= 0 && cleanDiscountApplied <= 0 && cleanLateFeeDiscountApplied <= 0) {
    return {
      updatedLoan: loan,
      principalPaid: 0,
      interestPaid: 0,
      originalInterestDueTarget,
      interestDiscountApplied: 0,
      lateFeePaid: 0,
      originalLateFeeTarget,
      lateFeeDiscountApplied: 0,
      totalApplied: 0,
      changeReturned: 0,
      remainingInstallmentBalanceAfter: getRowRemainingDue(initialTargetRow),
      isPartialPayment: false,
      affectedInstallments: [],
    };
  }

  if (cleanDiscountApplied > 0 || cleanLateFeeDiscountApplied > 0) {
    const baseOrigRowInt = Math.max(
      0,
      Math.round(initialTargetRow.originalInterestDue ?? initialTargetRow.interestDue)
    );
    const nextRowIntDue = Math.max(
      getRowPaidInterest(initialTargetRow),
      Math.round(initialTargetRow.interestDue) - cleanDiscountApplied
    );
    const prevDiscountAmt = Math.max(0, Math.round(initialTargetRow.interestDiscountAmount ?? 0));
    const prevLateFeeDiscountAmt = Math.max(
      0,
      Math.round(initialTargetRow.lateFeeDiscountAmount ?? 0)
    );
    schedule[targetIdx] = {
      ...initialTargetRow,
      ...(cleanDiscountApplied > 0
        ? {
            originalInterestDue: baseOrigRowInt,
            interestDiscountAmount: prevDiscountAmt + cleanDiscountApplied,
            interestDue: nextRowIntDue,
            totalDue: Math.round(initialTargetRow.principalDue) + nextRowIntDue,
          }
        : {}),
      ...(cleanLateFeeDiscountApplied > 0
        ? {
            lateFeeDiscountAmount: prevLateFeeDiscountAmt + cleanLateFeeDiscountApplied,
          }
        : {}),
    };
  }

  let txPrincipalPaid = 0;
  let txInterestPaid = 0;
  let txLateFeePaid = 0;
  const affectedInstallments: number[] = [];

  const allocateToRow = (
    idx: number,
    rowLateFee: number,
    note?: string,
    discountMeta?: { origIntBefore: number; discountAmt: number },
    lateFeeDiscountMeta?: { origLateFeeBefore: number; discountAmt: number }
  ) => {
    const row = schedule[idx];
    const cleanLateFee = Math.max(0, Math.round(rowLateFee));
    const payLateFee = Math.min(remainingCash, cleanLateFee);
    remainingCash -= payLateFee;

    const remInterest = getRowRemainingInterest(row);
    const payInterest = Math.min(remainingCash, remInterest);
    remainingCash -= payInterest;

    const remPrincipal = getRowRemainingPrincipal(row);
    const payPrincipal = Math.min(remainingCash, remPrincipal);
    remainingCash -= payPrincipal;

    const appliedOnRow = payLateFee + payInterest + payPrincipal;
    const hasInterestWaiver = Boolean(discountMeta && discountMeta.discountAmt > 0);
    const hasLateFeeWaiver = Boolean(lateFeeDiscountMeta && lateFeeDiscountMeta.discountAmt > 0);
    if (appliedOnRow <= 0 && !hasInterestWaiver && !hasLateFeeWaiver) return;

    const nextPaidPrincipal = getRowPaidPrincipal(row) + payPrincipal;
    const nextPaidInterest = getRowPaidInterest(row) + payInterest;
    const nextLateFeePaid = Math.max(0, Math.round(row.lateFeePaid ?? 0)) + payLateFee;
    const nextPaidAmount = Math.max(0, Math.round(row.paidAmount ?? 0)) + appliedOnRow;
    const remAfter = Math.max(
      0,
      Math.round(row.principalDue) - nextPaidPrincipal + (Math.round(row.interestDue) - nextPaidInterest)
    );

    const nextStatus: InstallmentRow['status'] =
      remAfter <= 0
        ? 'paid'
        : nextPaidPrincipal + nextPaidInterest + nextLateFeePaid > 0
          ? 'partial'
          : row.dueDate < todayIso
            ? 'overdue'
            : 'pending';

    const txRecord: PartialPaymentRecord = {
      id: `PMT-${Date.now()}-${row.installmentNo}-${Math.floor(Math.random() * 1000)}`,
      timestamp: nowIso,
      amount: appliedOnRow,
      principalPaid: payPrincipal,
      interestPaid: payInterest,
      ...(payLateFee > 0 ? { lateFeePaid: payLateFee } : {}),
      ...(hasLateFeeWaiver
        ? {
            originalLateFeeBefore: lateFeeDiscountMeta!.origLateFeeBefore,
            lateFeeDiscountApplied: lateFeeDiscountMeta!.discountAmt,
          }
        : {}),
      ...(hasInterestWaiver
        ? {
            originalInterestDueBefore: discountMeta!.origIntBefore,
            interestDiscountApplied: discountMeta!.discountAmt,
          }
        : {}),
      channel,
      receiptNo,
      ...(note ? { note } : {}),
    };

    const existingRecords = row.partialPayments ? [...row.partialPayments] : [];
    existingRecords.push(txRecord);

    schedule[idx] = {
      ...row,
      status: nextStatus,
      paidAmount: nextPaidAmount,
      paidPrincipal: nextPaidPrincipal,
      paidInterest: nextPaidInterest,
      ...(nextLateFeePaid > 0 ? { lateFeePaid: nextLateFeePaid } : {}),
      paidAt: nowIso,
      partialPayments: existingRecords,
    };

    txPrincipalPaid += payPrincipal;
    txInterestPaid += payInterest;
    txLateFeePaid += payLateFee;
    affectedInstallments.push(row.installmentNo);
  };

  const discountNotes: string[] = [];
  if (cleanDiscountApplied > 0) {
    discountNotes.push(`ຫຼຸດດອກເບ້ຍ ${formatCurrency(cleanDiscountApplied, cur)}`);
  }
  if (cleanLateFeeDiscountApplied > 0) {
    discountNotes.push(`ຫຼຸດຄ່າປັບໃໝ ${formatCurrency(cleanLateFeeDiscountApplied, cur)}`);
  }

  // 1. Apply to target installment
  allocateToRow(
    targetIdx,
    netTargetLateFee,
    discountNotes.length > 0 ? discountNotes.join(' · ') : undefined,
    cleanDiscountApplied > 0
      ? { origIntBefore: originalInterestDueTarget, discountAmt: cleanDiscountApplied }
      : undefined,
    cleanLateFeeDiscountApplied > 0
      ? { origLateFeeBefore: originalLateFeeTarget, discountAmt: cleanLateFeeDiscountApplied }
      : undefined
  );

  const targetAfter = schedule[targetIdx];
  const remainingInstallmentBalanceAfter = getRowRemainingDue(targetAfter);
  const isPartialPayment = targetAfter.status === 'partial' && remainingInstallmentBalanceAfter > 0;

  let excessAppliedNote: string | undefined;

  // 2. Apply excess if customer paid more than target installment
  if (remainingCash > 0) {
    if (overpaymentRule === 'reduce_principal') {
      const totalFutureRemPrincipal = schedule
        .slice(targetIdx + 1)
        .filter((r) => r.status !== 'paid')
        .reduce((sum, r) => sum + getRowRemainingPrincipal(r), 0);

      const principalCut = Math.min(remainingCash, totalFutureRemPrincipal);
      if (principalCut > 0) {
        remainingCash -= principalCut;
        let toCut = principalCut;

        // Cut principal from last unpaid installments backward
        for (let i = schedule.length - 1; i > targetIdx && toCut > 0; i--) {
          const row = schedule[i];
          if (row.status === 'paid') continue;
          const rowRemPrin = getRowRemainingPrincipal(row);
          if (rowRemPrin <= 0) continue;

          const cutHere = Math.min(toCut, rowRemPrin);
          toCut -= cutHere;

          const newPrincipalDue = Math.max(0, Math.round(row.principalDue) - cutHere);
          const alreadyPaidPrin = getRowPaidPrincipal(row);
          const alreadyPaidInt = getRowPaidInterest(row);

          let newInterestDue = Math.round(row.interestDue);
          if (loan.interestMethod === 'reducing' && newPrincipalDue === 0) {
            newInterestDue = alreadyPaidInt;
          }
          const newTotalDue = newPrincipalDue + newInterestDue;
          const newStatus: InstallmentRow['status'] =
            newPrincipalDue - alreadyPaidPrin + (newInterestDue - alreadyPaidInt) <= 0
              ? 'paid'
              : row.status;

          schedule[i] = {
            ...row,
            principalDue: newPrincipalDue,
            interestDue: newInterestDue,
            totalDue: newTotalDue,
            status: newStatus,
            ...(newStatus === 'paid' && !row.paidAt ? { paidAt: nowIso } : {}),
          };
        }

        // Reflect curtailed principal on the target installment so sum(principalDue) === loan.principalAmount 100%
        const updatedTarget = schedule[targetIdx];
        const updatedRecords = updatedTarget.partialPayments
          ? [...updatedTarget.partialPayments]
          : [];
        if (updatedRecords.length > 0) {
          const lastIdx = updatedRecords.length - 1;
          updatedRecords[lastIdx] = {
            ...updatedRecords[lastIdx],
            amount: updatedRecords[lastIdx].amount + principalCut,
            principalPaid: updatedRecords[lastIdx].principalPaid + principalCut,
            note: `ຕັດຕົ້ນທຶນຄົງຄ້າງ +${formatCurrency(principalCut, cur)}`,
          };
        }

        schedule[targetIdx] = {
          ...updatedTarget,
          principalDue: Math.round(updatedTarget.principalDue) + principalCut,
          totalDue: Math.round(updatedTarget.totalDue) + principalCut,
          paidPrincipal: getRowPaidPrincipal(updatedTarget) + principalCut,
          paidAmount: Math.round(updatedTarget.paidAmount ?? 0) + principalCut,
          partialPayments: updatedRecords,
        };

        // Recompute running beginning/ending balances smoothly across schedule
        let runningBalance = Math.round(loan.principalAmount);
        for (let i = 0; i < schedule.length; i++) {
          const r = schedule[i];
          const ending = Math.max(0, runningBalance - Math.round(r.principalDue));
          schedule[i] = {
            ...r,
            beginningBalance: runningBalance,
            endingBalance: ending,
          };
          runningBalance = ending;
        }

        txPrincipalPaid += principalCut;
        excessAppliedNote = `ສ່ວນເກີນ ${formatCurrency(principalCut, cur)} ຖືກນຳໄປຕັດຕົ້ນທຶນຄົງຄ້າງ`;
      }
    } else {
      // 'next_installment': cascade excess through subsequent unpaid installments
      const excessStartTotal = remainingCash;
      for (let i = targetIdx + 1; i < schedule.length && remainingCash > 0; i++) {
        const row = schedule[i];
        if (row.status === 'paid') continue;
        const { lateFee: nextLateFee } = calculateInstallmentLateFee(
          row,
          todayIso,
          loan.dailyPenaltyRate,
          loan.dailyPenaltyAmount,
          cur
        );
        allocateToRow(i, nextLateFee, `ຫັກຍອດເກີນຈາກງວດທີ #${installmentNo}`);
      }
      const appliedExcess = excessStartTotal - remainingCash;
      if (appliedExcess > 0) {
        const nextList = affectedInstallments
          .filter((n) => n !== installmentNo)
          .map((n) => `#${n}`)
          .join(', ');
        excessAppliedNote = `ສ່ວນເກີນ ${formatCurrency(appliedExcess, cur)} ຖືກຫັກເຂົ້າງວດ ${nextList}`;
      }
    }
  }

  const totalApplied = txPrincipalPaid + txInterestPaid + txLateFeePaid;
  const totalOriginalScheduleInterest = schedule.reduce(
    (s, r) => s + Math.max(0, Math.round(r.originalInterestDue ?? r.interestDue)),
    0
  );
  const totalScheduleDiscount = schedule.reduce(
    (s, r) => s + Math.max(0, Math.round(r.interestDiscountAmount ?? 0)),
    0
  );
  const updatedLoan: LoanContract = {
    ...loan,
    schedule,
    totalPrincipalPaid: getLoanTotalPaidPrincipal(schedule),
    totalInterestPaid: getLoanTotalPaidInterest(schedule),
    totalLateFeePaid: getLoanTotalPaidLateFee(schedule),
    ...(totalScheduleDiscount > 0
      ? {
          originalTotalInterest: Math.max(
            loan.originalTotalInterest ?? 0,
            totalOriginalScheduleInterest
          ),
          interestDiscountAmount: totalScheduleDiscount,
        }
      : {}),
    status: deriveLoanStatus(schedule, todayIso),
  };

  return {
    updatedLoan,
    principalPaid: txPrincipalPaid,
    interestPaid: txInterestPaid,
    originalInterestDueTarget,
    interestDiscountApplied: cleanDiscountApplied,
    lateFeePaid: txLateFeePaid,
    originalLateFeeTarget,
    lateFeeDiscountApplied: cleanLateFeeDiscountApplied,
    totalApplied,
    changeReturned: Math.max(0, remainingCash),
    remainingInstallmentBalanceAfter,
    isPartialPayment,
    affectedInstallments,
    excessAppliedNote,
  };
}

export function formatInstallmentRangeLabel(installmentNos: number[]): string {
  const uniqueSorted = Array.from(
    new Set(
      installmentNos
        .map((n) => Math.round(Number(n)))
        .filter((n) => Number.isFinite(n) && n >= 1)
    )
  ).sort((a, b) => a - b);

  if (uniqueSorted.length === 0) return 'ບໍ່ມີງວດ';
  if (uniqueSorted.length === 1) return `ງວດທີ ${uniqueSorted[0]}`;

  const parts: string[] = [];
  let start = uniqueSorted[0];
  let prev = uniqueSorted[0];

  for (let i = 1; i < uniqueSorted.length; i++) {
    const curr = uniqueSorted[i];
    if (curr === prev + 1) {
      prev = curr;
    } else {
      parts.push(start === prev ? `${start}` : `${start}–${prev}`);
      start = curr;
      prev = curr;
    }
  }
  parts.push(start === prev ? `${start}` : `${start}–${prev}`);

  return `ງວດທີ ${parts.join(', ')}`;
}

export type BulkOverpaymentMode = 'cascade_next' | 'selected_only';

export interface BulkSelectionSummary {
  validInstallmentNos: number[];
  skippedAlreadyPaid: number[];
  installmentRangeLabel: string;
  principalDue: number;
  interestDue: number;
  lateFeeDue: number;
  totalDue: number;
  rowBreakdown: Array<{
    installmentNo: number;
    dueDate: string;
    status: InstallmentRow['status'];
    remainingPrincipal: number;
    remainingInterest: number;
    lateFee: number;
    lateDays: number;
    remainingTotal: number;
  }>;
}

export function calculateBulkSelectionSummary(params: {
  loan: LoanContract;
  installmentNos: number[];
  todayIso: string;
  includeLateFees?: boolean;
}): BulkSelectionSummary {
  const { loan, installmentNos, todayIso, includeLateFees = true } = params;
  const cur = resolveCurrency(loan.currency);
  const uniqueSorted = Array.from(
    new Set(
      installmentNos
        .map((n) => Math.round(Number(n)))
        .filter((n) => Number.isFinite(n) && n >= 1)
    )
  ).sort((a, b) => a - b);

  const validInstallmentNos: number[] = [];
  const skippedAlreadyPaid: number[] = [];
  const rowBreakdown: BulkSelectionSummary['rowBreakdown'] = [];
  let principalDue = 0;
  let interestDue = 0;
  let lateFeeDue = 0;

  for (const no of uniqueSorted) {
    const row = loan.schedule.find((r) => r.installmentNo === no);
    if (!row) continue;
    if (row.status === 'paid' || getRowRemainingDue(row) <= 0) {
      skippedAlreadyPaid.push(no);
      continue;
    }
    const remPrincipal = getRowRemainingPrincipal(row);
    const remInterest = getRowRemainingInterest(row);
    const lateCalc = includeLateFees
      ? calculateInstallmentLateFee(
          row,
          todayIso,
          loan.dailyPenaltyRate,
          loan.dailyPenaltyAmount,
          cur
        )
      : { overdueDays: 0, lateFee: 0 };

    const rowTotal = remPrincipal + remInterest + lateCalc.lateFee;
    validInstallmentNos.push(no);
    principalDue += remPrincipal;
    interestDue += remInterest;
    lateFeeDue += lateCalc.lateFee;
    rowBreakdown.push({
      installmentNo: no,
      dueDate: row.dueDate,
      status: row.status,
      remainingPrincipal: remPrincipal,
      remainingInterest: remInterest,
      lateFee: lateCalc.lateFee,
      lateDays: lateCalc.overdueDays,
      remainingTotal: rowTotal,
    });
  }

  return {
    validInstallmentNos,
    skippedAlreadyPaid,
    installmentRangeLabel: formatInstallmentRangeLabel(validInstallmentNos),
    principalDue,
    interestDue,
    lateFeeDue,
    totalDue: principalDue + interestDue + lateFeeDue,
    rowBreakdown,
  };
}

export interface ApplyBulkLoanPaymentParams {
  loan: LoanContract;
  installmentNos: number[];
  paymentAmount: number;
  includeLateFees?: boolean;
  channel: PaymentChannel;
  overpaymentMode?: BulkOverpaymentMode;
  receiptNo: string;
  nowIso: string;
  todayIso: string;
}

export interface ApplyBulkLoanPaymentResult {
  updatedLoan: LoanContract;
  principalPaid: number;
  interestPaid: number;
  lateFeePaid: number;
  totalApplied: number;
  changeReturned: number;
  affectedInstallments: number[];
  fullyPaidInstallments: number[];
  partialInstallments: number[];
  skippedAlreadyPaidInstallments: number[];
  installmentRangeLabel: string;
  isPartialSettlement: boolean;
  remainingPrincipalAfter: number;
  remainingInterestAfter: number;
  remainingTotalAfter: number;
  excessAppliedNote?: string;
}

export function applyBulkLoanPayment(
  params: ApplyBulkLoanPaymentParams
): ApplyBulkLoanPaymentResult {
  const {
    loan,
    installmentNos,
    paymentAmount,
    includeLateFees = true,
    channel,
    overpaymentMode = 'cascade_next',
    receiptNo,
    nowIso,
    todayIso,
  } = params;

  const cur = resolveCurrency(loan.currency);
  const cleanPayment = Math.max(0, Math.round(paymentAmount));
  const selection = calculateBulkSelectionSummary({
    loan,
    installmentNos,
    todayIso,
    includeLateFees,
  });

  const remBefore = getLoanRemainingTotals(loan);
  if (selection.validInstallmentNos.length === 0 || cleanPayment <= 0) {
    return {
      updatedLoan: loan,
      principalPaid: 0,
      interestPaid: 0,
      lateFeePaid: 0,
      totalApplied: 0,
      changeReturned: cleanPayment,
      affectedInstallments: [],
      fullyPaidInstallments: [],
      partialInstallments: [],
      skippedAlreadyPaidInstallments: selection.skippedAlreadyPaid,
      installmentRangeLabel: selection.installmentRangeLabel,
      isPartialSettlement: false,
      remainingPrincipalAfter: remBefore.remainingPrincipal,
      remainingInterestAfter: remBefore.remainingInterest,
      remainingTotalAfter: remBefore.remainingTotal,
    };
  }

  const schedule: InstallmentRow[] = loan.schedule.map((r) => ({
    ...r,
    partialPayments: r.partialPayments ? [...r.partialPayments] : undefined,
  }));

  let remainingCash = cleanPayment;
  let txPrincipalPaid = 0;
  let txInterestPaid = 0;
  let txLateFeePaid = 0;
  const affectedInstallments: number[] = [];
  const fullyPaidInstallments: number[] = [];
  const partialInstallments: number[] = [];
  const cascadedInstallments: number[] = [];

  const allocateToScheduleIndex = (idx: number, rowLateFee: number, noteText: string) => {
    const row = schedule[idx];
    if (!row || row.status === 'paid') return 0;

    const cleanLateFee = Math.max(0, Math.round(rowLateFee));
    const payLateFee = Math.min(remainingCash, cleanLateFee);
    remainingCash -= payLateFee;

    const remInterest = getRowRemainingInterest(row);
    const payInterest = Math.min(remainingCash, remInterest);
    remainingCash -= payInterest;

    const remPrincipal = getRowRemainingPrincipal(row);
    const payPrincipal = Math.min(remainingCash, remPrincipal);
    remainingCash -= payPrincipal;

    const appliedOnRow = payLateFee + payInterest + payPrincipal;
    if (appliedOnRow <= 0) return 0;

    const nextPaidPrincipal = getRowPaidPrincipal(row) + payPrincipal;
    const nextPaidInterest = getRowPaidInterest(row) + payInterest;
    const nextLateFeePaid = Math.max(0, Math.round(row.lateFeePaid ?? 0)) + payLateFee;
    const nextPaidAmount = Math.max(0, Math.round(row.paidAmount ?? 0)) + appliedOnRow;
    const remAfter = Math.max(
      0,
      Math.round(row.principalDue) -
        nextPaidPrincipal +
        (Math.round(row.interestDue) - nextPaidInterest)
    );

    const nextStatus: InstallmentRow['status'] =
      remAfter <= 0
        ? 'paid'
        : nextPaidPrincipal + nextPaidInterest + nextLateFeePaid > 0
          ? 'partial'
          : row.dueDate < todayIso
            ? 'overdue'
            : 'pending';

    const txRecord: PartialPaymentRecord = {
      id: `PMT-${Date.now()}-${row.installmentNo}-${Math.floor(Math.random() * 10000)}`,
      timestamp: nowIso,
      amount: appliedOnRow,
      principalPaid: payPrincipal,
      interestPaid: payInterest,
      ...(payLateFee > 0 ? { lateFeePaid: payLateFee } : {}),
      channel,
      receiptNo,
      note: noteText,
    };

    const existingRecords = row.partialPayments ? [...row.partialPayments] : [];
    existingRecords.push(txRecord);

    schedule[idx] = {
      ...row,
      status: nextStatus,
      paidAmount: nextPaidAmount,
      paidPrincipal: nextPaidPrincipal,
      paidInterest: nextPaidInterest,
      ...(nextLateFeePaid > 0 ? { lateFeePaid: nextLateFeePaid } : {}),
      paidAt: nowIso,
      partialPayments: existingRecords,
    };

    txPrincipalPaid += payPrincipal;
    txInterestPaid += payInterest;
    txLateFeePaid += payLateFee;
    affectedInstallments.push(row.installmentNo);
    if (nextStatus === 'paid') {
      fullyPaidInstallments.push(row.installmentNo);
    } else if (nextStatus === 'partial') {
      partialInstallments.push(row.installmentNo);
    }
    return appliedOnRow;
  };

  const selectedSet = new Set(selection.validInstallmentNos);
  const selectedBreakdownMap = new Map(
    selection.rowBreakdown.map((b) => [b.installmentNo, b])
  );
  const baseBatchNote = `ຊຳລະຫຼາຍງວດ (${selection.installmentRangeLabel})`;

  // 1. Allocate sequentially across all selected unpaid installments in ascending order
  for (const no of selection.validInstallmentNos) {
    if (remainingCash <= 0) break;
    const idx = schedule.findIndex((r) => r.installmentNo === no);
    if (idx === -1) continue;
    const breakdown = selectedBreakdownMap.get(no);
    allocateToScheduleIndex(idx, breakdown?.lateFee ?? 0, baseBatchNote);
  }

  // 2. If overpayment and cascade_next mode is active, apply remaining cash to subsequent unpaid rows
  let excessAppliedNote: string | undefined;
  if (remainingCash > 0 && overpaymentMode === 'cascade_next') {
    const excessStart = remainingCash;
    for (let i = 0; i < schedule.length && remainingCash > 0; i++) {
      const row = schedule[i];
      if (row.status === 'paid' || selectedSet.has(row.installmentNo)) continue;
      const lateFee = includeLateFees
        ? calculateInstallmentLateFee(
            row,
            todayIso,
            loan.dailyPenaltyRate,
            loan.dailyPenaltyAmount,
            cur
          ).lateFee
        : 0;
      const appliedHere = allocateToScheduleIndex(
        i,
        lateFee,
        `ຊຳລະຫຼາຍງວດ (ຫັກຍອດເກີນຈາກ ${selection.installmentRangeLabel})`
      );
      if (appliedHere > 0) {
        cascadedInstallments.push(row.installmentNo);
      }
    }
    const excessApplied = excessStart - remainingCash;
    if (excessApplied > 0 && cascadedInstallments.length > 0) {
      excessAppliedNote = `ສ່ວນເກີນ ${formatCurrency(excessApplied, cur)} ຖືກຫັກເຂົ້າ ${formatInstallmentRangeLabel(cascadedInstallments)}`;
    }
  }

  const totalApplied = txPrincipalPaid + txInterestPaid + txLateFeePaid;
  const finalRangeLabel = formatInstallmentRangeLabel(affectedInstallments);

  // Harmonize note label across all rows of this receipt so the exact final range is visible everywhere
  if (affectedInstallments.length > 0 && finalRangeLabel !== selection.installmentRangeLabel) {
    for (let i = 0; i < schedule.length; i++) {
      const row = schedule[i];
      if (!row.partialPayments) continue;
      schedule[i] = {
        ...row,
        partialPayments: row.partialPayments.map((p) =>
          p.receiptNo === receiptNo
            ? { ...p, note: `ຊຳລະຫຼາຍງວດ (${finalRangeLabel})` }
            : p
        ),
      };
    }
  }

  const updatedLoan: LoanContract = {
    ...loan,
    schedule,
    totalPrincipalPaid: getLoanTotalPaidPrincipal(schedule),
    totalInterestPaid: getLoanTotalPaidInterest(schedule),
    totalLateFeePaid: getLoanTotalPaidLateFee(schedule),
    status: deriveLoanStatus(schedule, todayIso),
  };

  const remAfter = getLoanRemainingTotals(updatedLoan);
  const isPartialSettlement =
    partialInstallments.length > 0 ||
    affectedInstallments.length < selection.validInstallmentNos.length;

  return {
    updatedLoan,
    principalPaid: txPrincipalPaid,
    interestPaid: txInterestPaid,
    lateFeePaid: txLateFeePaid,
    totalApplied,
    changeReturned: Math.max(0, remainingCash),
    affectedInstallments,
    fullyPaidInstallments,
    partialInstallments,
    skippedAlreadyPaidInstallments: selection.skippedAlreadyPaid,
    installmentRangeLabel: finalRangeLabel,
    isPartialSettlement,
    remainingPrincipalAfter: remAfter.remainingPrincipal,
    remainingInterestAfter: remAfter.remainingInterest,
    remainingTotalAfter: remAfter.remainingTotal,
    excessAppliedNote,
  };
}

export interface LoanPaymentBatchSummary {
  receiptNo: string;
  timestamp: string;
  installments: number[];
  installmentRangeLabel: string;
  totalAmount: number;
  principalPaid: number;
  interestPaid: number;
  lateFeePaid: number;
  channel: PaymentChannel;
  note?: string;
  isBulk: boolean;
}

export function extractLoanPaymentBatches(loan: LoanContract): LoanPaymentBatchSummary[] {
  const byReceipt = new Map<
    string,
    {
      receiptNo: string;
      timestamp: string;
      installments: Set<number>;
      totalAmount: number;
      principalPaid: number;
      interestPaid: number;
      lateFeePaid: number;
      channel: PaymentChannel;
      note?: string;
    }
  >();

  for (const row of loan.schedule) {
    if (!row.partialPayments || row.partialPayments.length === 0) continue;
    for (const p of row.partialPayments) {
      const key = p.receiptNo?.trim();
      if (!key) continue;
      const existing = byReceipt.get(key);
      if (existing) {
        existing.installments.add(row.installmentNo);
        existing.totalAmount += Math.max(0, Math.round(p.amount || 0));
        existing.principalPaid += Math.max(0, Math.round(p.principalPaid || 0));
        existing.interestPaid += Math.max(0, Math.round(p.interestPaid || 0));
        existing.lateFeePaid += Math.max(0, Math.round(p.lateFeePaid || 0));
        if (p.timestamp && p.timestamp > existing.timestamp) {
          existing.timestamp = p.timestamp;
        }
        if (!existing.note && p.note) {
          existing.note = p.note;
        }
      } else {
        byReceipt.set(key, {
          receiptNo: key,
          timestamp: p.timestamp || row.paidAt || loan.createdAt,
          installments: new Set([row.installmentNo]),
          totalAmount: Math.max(0, Math.round(p.amount || 0)),
          principalPaid: Math.max(0, Math.round(p.principalPaid || 0)),
          interestPaid: Math.max(0, Math.round(p.interestPaid || 0)),
          lateFeePaid: Math.max(0, Math.round(p.lateFeePaid || 0)),
          channel: p.channel,
          note: p.note,
        });
      }
    }
  }

  return Array.from(byReceipt.values())
    .map((b) => {
      const sorted = Array.from(b.installments).sort((a, c) => a - c);
      const isBulk = sorted.length >= 2 || Boolean(b.note?.includes('ຊຳລະຫຼາຍງວດ'));
      return {
        receiptNo: b.receiptNo,
        timestamp: b.timestamp,
        installments: sorted,
        installmentRangeLabel: formatInstallmentRangeLabel(sorted),
        totalAmount: b.totalAmount,
        principalPaid: b.principalPaid,
        interestPaid: b.interestPaid,
        lateFeePaid: b.lateFeePaid,
        channel: b.channel,
        note: b.note,
        isBulk,
      };
    })
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

export interface RevertPaymentByReceiptResult {
  found: boolean;
  updatedLoan: LoanContract;
  revertedAmount: number;
  revertedPrincipal: number;
  revertedInterest: number;
  revertedLateFee: number;
  revertedInstallments: number[];
  installmentRangeLabel: string;
}

export function revertPaymentByReceiptNo(
  loan: LoanContract,
  receiptNo: string,
  todayIso: string
): RevertPaymentByReceiptResult {
  const cleanReceipt = receiptNo.trim();
  if (!cleanReceipt) {
    return {
      found: false,
      updatedLoan: loan,
      revertedAmount: 0,
      revertedPrincipal: 0,
      revertedInterest: 0,
      revertedLateFee: 0,
      revertedInstallments: [],
      installmentRangeLabel: 'ບໍ່ມີງວດ',
    };
  }

  let revertedAmount = 0;
  let revertedPrincipal = 0;
  let revertedInterest = 0;
  let revertedLateFee = 0;
  const revertedInstallments: number[] = [];

  const updatedSchedule: InstallmentRow[] = loan.schedule.map((row) => {
    if (!row.partialPayments || row.partialPayments.length === 0) return row;

    const matching = row.partialPayments.filter((p) => p.receiptNo?.trim() === cleanReceipt);
    if (matching.length === 0) return row;

    const remainingPayments = row.partialPayments.filter(
      (p) => p.receiptNo?.trim() !== cleanReceipt
    );

    const rowRemAmt = matching.reduce((s, p) => s + Math.max(0, Math.round(p.amount || 0)), 0);
    const rowRemPrin = matching.reduce(
      (s, p) => s + Math.max(0, Math.round(p.principalPaid || 0)),
      0
    );
    const rowRemInt = matching.reduce(
      (s, p) => s + Math.max(0, Math.round(p.interestPaid || 0)),
      0
    );
    const rowRemFee = matching.reduce(
      (s, p) => s + Math.max(0, Math.round(p.lateFeePaid || 0)),
      0
    );
    const rowRemIntDiscount = matching.reduce(
      (s, p) => s + Math.max(0, Math.round(p.interestDiscountApplied || 0)),
      0
    );
    const rowRemFeeDiscount = matching.reduce(
      (s, p) => s + Math.max(0, Math.round(p.lateFeeDiscountApplied || 0)),
      0
    );

    revertedAmount += rowRemAmt;
    revertedPrincipal += rowRemPrin;
    revertedInterest += rowRemInt;
    revertedLateFee += rowRemFee;
    revertedInstallments.push(row.installmentNo);

    const restoredInterestDue =
      rowRemIntDiscount > 0
        ? Math.round(row.interestDue) + rowRemIntDiscount
        : Math.round(row.interestDue);
    const restoredTotalDue = Math.round(row.principalDue) + restoredInterestDue;
    const restoredIntDiscountAmount = Math.max(
      0,
      Math.round(row.interestDiscountAmount ?? 0) - rowRemIntDiscount
    );
    const restoredFeeDiscountAmount = Math.max(
      0,
      Math.round(row.lateFeeDiscountAmount ?? 0) - rowRemFeeDiscount
    );

    const nextPaidPrincipal = Math.max(0, getRowPaidPrincipal(row) - rowRemPrin);
    const nextPaidInterest = Math.max(0, getRowPaidInterest(row) - rowRemInt);
    const nextLateFeePaid = Math.max(0, Math.round(row.lateFeePaid ?? 0) - rowRemFee);
    const nextPaidAmount = Math.max(0, Math.round(row.paidAmount ?? 0) - rowRemAmt);

    const remDueAfter = Math.max(
      0,
      Math.round(row.principalDue) - nextPaidPrincipal + (restoredInterestDue - nextPaidInterest)
    );

    const hasAnyPaymentLeft =
      nextPaidPrincipal + nextPaidInterest + nextLateFeePaid > 0 || remainingPayments.length > 0;

    const nextStatus: InstallmentRow['status'] =
      remDueAfter <= 0
        ? 'paid'
        : hasAnyPaymentLeft
          ? 'partial'
          : row.dueDate < todayIso
            ? 'overdue'
            : 'pending';

    const latestRemainingTs =
      remainingPayments.length > 0
        ? remainingPayments[remainingPayments.length - 1].timestamp
        : undefined;

    return {
      ...row,
      interestDue: restoredInterestDue,
      totalDue: restoredTotalDue,
      interestDiscountAmount: restoredIntDiscountAmount > 0 ? restoredIntDiscountAmount : undefined,
      lateFeeDiscountAmount: restoredFeeDiscountAmount > 0 ? restoredFeeDiscountAmount : undefined,
      status: nextStatus,
      paidAmount: hasAnyPaymentLeft ? nextPaidAmount : undefined,
      paidPrincipal: hasAnyPaymentLeft ? nextPaidPrincipal : undefined,
      paidInterest: hasAnyPaymentLeft ? nextPaidInterest : undefined,
      lateFeePaid: nextLateFeePaid > 0 ? nextLateFeePaid : undefined,
      paidAt: hasAnyPaymentLeft ? latestRemainingTs ?? row.paidAt : undefined,
      partialPayments: remainingPayments.length > 0 ? remainingPayments : undefined,
    };
  });

  if (revertedInstallments.length === 0) {
    return {
      found: false,
      updatedLoan: loan,
      revertedAmount: 0,
      revertedPrincipal: 0,
      revertedInterest: 0,
      revertedLateFee: 0,
      revertedInstallments: [],
      installmentRangeLabel: 'ບໍ່ມີງວດ',
    };
  }

  const allPaidNow = updatedSchedule.every((r) => r.status === 'paid');
  const nextOriginalTotalInterest = updatedSchedule.reduce(
    (s, r) => s + Math.max(0, Math.round(r.originalInterestDue ?? r.interestDue)),
    0
  );
  const nextInterestDiscountAmount = updatedSchedule.reduce(
    (s, r) => s + Math.max(0, Math.round(r.interestDiscountAmount ?? 0)),
    0
  );

  const updatedLoan: LoanContract = {
    ...loan,
    schedule: updatedSchedule,
    totalPrincipalPaid: getLoanTotalPaidPrincipal(updatedSchedule),
    totalInterestPaid: getLoanTotalPaidInterest(updatedSchedule),
    totalLateFeePaid: getLoanTotalPaidLateFee(updatedSchedule),
    originalTotalInterest: nextOriginalTotalInterest,
    interestDiscountAmount: nextInterestDiscountAmount,
    earlyPayoffClosed: allPaidNow ? loan.earlyPayoffClosed : false,
    earlyPayoffRebate: allPaidNow ? loan.earlyPayoffRebate : 0,
    status: deriveLoanStatus(updatedSchedule, todayIso),
  };

  return {
    found: true,
    updatedLoan,
    revertedAmount,
    revertedPrincipal,
    revertedInterest,
    revertedLateFee,
    revertedInstallments: revertedInstallments.sort((a, b) => a - b),
    installmentRangeLabel: formatInstallmentRangeLabel(revertedInstallments),
  };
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

export function createInternalLoanId(): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `LID-${Date.now()}-${rand}`;
}

export function getLoanDocKey(
  loan: Pick<LoanContract, 'id' | 'internalId' | 'firestoreDocId'>
): string {
  const firestoreDocId = loan.firestoreDocId?.trim();
  if (firestoreDocId) return firestoreDocId;
  const internal = loan.internalId?.trim();
  return internal ? internal : loan.id;
}

export function formatSequentialContractId(year: number, seq: number): string {
  const safeSeq = Math.max(1, Math.floor(seq));
  const seqStr = safeSeq < 100 ? String(safeSeq).padStart(2, '0') : String(safeSeq);
  return `CP-${year}-${seqStr}`;
}

export interface RecycledContractIdResult {
  id: string;
  isRecycled: boolean;
  recycledFromLoan?: LoanContract;
}

export function generateRecycledContractId(
  existingLoans: LoanContract[],
  targetYear: number = new Date().getFullYear()
): RecycledContractIdResult {
  const prefixRegex = new RegExp(`^CP-${targetYear}-(\\d+)$`, 'i');

  const occupiedExactIds = new Set<string>();
  const occupiedNormalizedCodes = new Set<string>();
  const recyclableBySeq = new Map<number, LoanContract>();
  let maxSequentialNum = 0;

  for (const loan of existingLoans) {
    const trimmedId = (loan.id || '').trim();
    const match = prefixRegex.exec(trimmedId);
    if (!match) continue;

    const seqDigits = match[1];
    const seqNum = parseInt(seqDigits, 10);
    if (!Number.isFinite(seqNum) || seqNum <= 0) continue;

    // Sequential IDs use 01..99, 100..; ignore legacy 4-digit zero-padded random codes like 0104
    const isSequentialStyle = !/^0\d{2,}$/.test(seqDigits);
    if (isSequentialStyle && seqNum > maxSequentialNum) {
      maxSequentialNum = seqNum;
    }

    const isFreeClosedCandidate =
      loan.status === 'closed' && !loan.isDeleted && loan.isArchived !== true;

    if (!isFreeClosedCandidate && loan.isArchived !== true) {
      occupiedExactIds.add(trimmedId.toUpperCase());
      occupiedNormalizedCodes.add(formatSequentialContractId(targetYear, seqNum).toUpperCase());
    }
  }

  for (const loan of existingLoans) {
    if (loan.isDeleted || loan.isArchived === true || loan.status !== 'closed') continue;
    const trimmedId = (loan.id || '').trim();
    const match = prefixRegex.exec(trimmedId);
    if (!match) continue;
    const seqNum = parseInt(match[1], 10);
    if (!Number.isFinite(seqNum) || seqNum <= 0) continue;
    const exactUpper = trimmedId.toUpperCase();
    const normUpper = formatSequentialContractId(targetYear, seqNum).toUpperCase();
    if (occupiedExactIds.has(exactUpper) || occupiedNormalizedCodes.has(normUpper)) continue;
    if (!recyclableBySeq.has(seqNum)) {
      recyclableBySeq.set(seqNum, loan);
    }
  }

  // Scan from 1 upward so both deleted-contract gaps (e.g., CP-2026-01 deleted) and closed recyclable contracts reuse the smallest slot
  let nextSeq = 1;
  const maxScan = Math.max(maxSequentialNum + existingLoans.length + 5, 10);
  while (nextSeq <= maxScan) {
    const candidate = formatSequentialContractId(targetYear, nextSeq);
    const candidateUpper = candidate.toUpperCase();
    const isOccupied =
      occupiedExactIds.has(candidateUpper) || occupiedNormalizedCodes.has(candidateUpper);

    if (!isOccupied) {
      const recyclable = recyclableBySeq.get(nextSeq);
      if (recyclable) {
        return {
          id: recyclable.id.trim(),
          isRecycled: true,
          recycledFromLoan: recyclable,
        };
      }
      return {
        id: candidate,
        isRecycled: false,
      };
    }
    nextSeq += 1;
  }

  let fallbackSeq = maxSequentialNum + 1;
  let fallback = formatSequentialContractId(targetYear, fallbackSeq);
  while (
    occupiedExactIds.has(fallback.toUpperCase()) ||
    occupiedNormalizedCodes.has(fallback.toUpperCase())
  ) {
    fallbackSeq += 1;
    fallback = formatSequentialContractId(targetYear, fallbackSeq);
  }

  return {
    id: fallback,
    isRecycled: false,
  };
}

export function generateUniqueContractId(existingLoans: LoanContract[]): string {
  return generateRecycledContractId(existingLoans).id;
}

export function calculateCapitalReconciliation(
  loans: LoanContract[],
  capitalByCurrency: Partial<Record<CurrencyCode, number>>,
  actualBalanceByCurrency: Partial<Record<CurrencyCode, number>> | undefined,
  currency: CurrencyCode,
  operatingExpenses?: Record<string, OperatingExpenseRecord>,
  carryForwards?: Record<string, PnLCarryForwardRecord>
): CapitalReconciliationSummary {
  const scopedLoans = loans.filter(
    (l) => !l.isDeleted && resolveCurrency(l.currency) === currency
  );

  let totalDisbursed = 0;
  let totalPrincipalCollected = 0;
  let totalInterestCollected = 0;
  let totalLateFeeCollected = 0;
  let activePrincipalOutstanding = 0;

  for (const loan of scopedLoans) {
    totalDisbursed = roundForCurrency(
      totalDisbursed + getLoanCashDisbursedAmount(loan),
      currency
    );
    totalPrincipalCollected = roundForCurrency(
      totalPrincipalCollected + (loan.totalPrincipalPaid || 0),
      currency
    );
    totalInterestCollected = roundForCurrency(
      totalInterestCollected + (loan.totalInterestPaid || 0),
      currency
    );
    totalLateFeeCollected = roundForCurrency(
      totalLateFeeCollected + (loan.totalLateFeePaid || 0),
      currency
    );
    if (loan.status !== 'closed') {
      activePrincipalOutstanding = roundForCurrency(
        activePrincipalOutstanding + getRemainingPrincipal(loan),
        currency
      );
    }
  }

  const initialCapital = Math.max(0, roundForCurrency(capitalByCurrency[currency] ?? 0, currency));
  const totalCollected = roundForCurrency(
    totalPrincipalCollected + totalInterestCollected + totalLateFeeCollected,
    currency
  );
  // Keep Expected Capital Balance strictly unchanged (must NOT subtract operating expenses)
  const expectedBalance = roundForCurrency(
    initialCapital - totalDisbursed + totalCollected,
    currency
  );

  // Sum recorded operating expenses strictly for the selected currency
  let totalOperatingExpenses = 0;
  if (operatingExpenses) {
    for (const rec of Object.values(operatingExpenses)) {
      const rawAmt = rec?.amountsByCurrency?.[currency] ?? 0;
      const amt = Math.max(0, roundForCurrency(rawAmt, currency));
      if (amt > 0) {
        totalOperatingExpenses = roundForCurrency(totalOperatingExpenses + amt, currency);
      }
    }
  }

  // Apply earliest explicit manual carry-forward for this currency to avoid double-counting recorded years
  let carryForwardAdjustment = 0;
  let carryForwardYear: number | null = null;
  if (carryForwards) {
    const manualRecords = Object.values(carryForwards)
      .filter(
        (rec) =>
          rec &&
          rec.currency === currency &&
          Number.isFinite(rec.year) &&
          Number.isFinite(rec.openingBalance)
      )
      .sort((a, b) => a.year - b.year);
    if (manualRecords.length > 0) {
      const earliest = manualRecords[0];
      carryForwardAdjustment = roundForCurrency(earliest.openingBalance, currency);
      carryForwardYear = Math.floor(earliest.year);
    }
  }

  const accountCashBalance = roundForCurrency(
    expectedBalance + carryForwardAdjustment - totalOperatingExpenses,
    currency
  );

  const rawActual = actualBalanceByCurrency?.[currency];
  const actualBalance =
    typeof rawActual === 'number' && Number.isFinite(rawActual) && rawActual >= 0
      ? roundForCurrency(rawActual, currency)
      : null;
  const discrepancy =
    actualBalance !== null ? roundForCurrency(actualBalance - expectedBalance, currency) : null;

  return {
    currency,
    initialCapital,
    totalDisbursed,
    totalPrincipalCollected,
    totalInterestCollected,
    totalLateFeeCollected,
    totalCollected,
    expectedBalance,
    totalOperatingExpenses,
    carryForwardAdjustment,
    carryForwardYear,
    accountCashBalance,
    actualBalance,
    discrepancy,
    contractCount: scopedLoans.length,
    activePrincipalOutstanding,
  };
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

export function getContractPhoneDisplay(phone?: string): string {
  const trimmed = (phone ?? '').trim();
  if (!trimmed || trimmed === '020 0000 0000') return '';
  return trimmed;
}

export function getContractAddressDisplay(address?: string): string {
  return (address ?? '').trim();
}

export function getContractPurposeDisplay(purpose?: string): string {
  return (purpose ?? '').trim();
}

export function hasContractCreditAnalysis(
  loan: Pick<LoanContract, 'creditAnalysis'> | null | undefined
): boolean {
  return Boolean(loan?.creditAnalysis && loan.creditAnalysis.monthlyIncome > 0);
}

export function hasContractCollateral(
  loan: Pick<LoanContract, 'collateral'> | null | undefined
): boolean {
  if (!loan?.collateral || loan.collateral.type === 'none') return false;
  return (
    loan.collateral.description.trim() !== '' || loan.collateral.estimatedValue > 0
  );
}

export const LAO_MONTH_NAMES: readonly string[] = [
  'ມັງກອນ',
  'ກຸມພາ',
  'ມີນາ',
  'ເມສາ',
  'ພຶດສະພາ',
  'ມິຖຸນາ',
  'ກໍລະກົດ',
  'ສິງຫາ',
  'ກັນຍາ',
  'ຕຸລາ',
  'ພະຈິກ',
  'ທັນວາ',
];

export function formatYearMonthKey(year: number, month: number): string {
  const safeMonth = Math.max(1, Math.min(12, Math.floor(month)));
  return `${Math.floor(year)}-${String(safeMonth).padStart(2, '0')}`;
}

export function formatCarryForwardKey(year: number, currency: CurrencyCode): string {
  return `${Math.floor(year)}_${currency}`;
}

function toYearMonth(iso?: string): string | null {
  if (!iso || typeof iso !== 'string') return null;
  const m = /^(\d{4})-(\d{2})/.exec(iso.trim());
  if (!m) return null;
  const mon = Number(m[2]);
  if (mon < 1 || mon > 12) return null;
  return `${m[1]}-${m[2]}`;
}

function shiftYearMonth(ym: string, deltaMonths: number): string {
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return ym;
  const d = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function getMonthEndIso(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const lastDay = new Date(Date.UTC(y, m, 0));
  return `${lastDay.getUTCFullYear()}-${String(lastDay.getUTCMonth() + 1).padStart(2, '0')}-${String(lastDay.getUTCDate()).padStart(2, '0')}`;
}

export function getAvailablePnLYears(
  loans: LoanContract[],
  operatingExpenses: Record<string, OperatingExpenseRecord>,
  todayIso: string,
  carryForwards?: Record<string, PnLCarryForwardRecord>
): number[] {
  const currentYear = Number(todayIso.slice(0, 4)) || new Date().getFullYear();
  const years = new Set<number>([currentYear, currentYear - 1]);

  for (const loan of loans) {
    if (loan.isDeleted) continue;
    const sy = Number(loan.startDate?.slice(0, 4));
    if (Number.isFinite(sy) && sy >= 2000 && sy <= 2100) years.add(sy);
    for (const row of loan.schedule) {
      const dy = Number(row.dueDate?.slice(0, 4));
      if (Number.isFinite(dy) && dy >= 2000 && dy <= 2100) years.add(dy);
      const py = Number(row.paidAt?.slice(0, 4));
      if (Number.isFinite(py) && py >= 2000 && py <= 2100) years.add(py);
      if (row.partialPayments) {
        for (const p of row.partialPayments) {
          const pmy = Number(p.timestamp?.slice(0, 4));
          if (Number.isFinite(pmy) && pmy >= 2000 && pmy <= 2100) years.add(pmy);
        }
      }
    }
  }

  for (const key of Object.keys(operatingExpenses)) {
    const oy = Number(key.slice(0, 4));
    if (Number.isFinite(oy) && oy >= 2000 && oy <= 2100) years.add(oy);
  }

  if (carryForwards) {
    for (const rec of Object.values(carryForwards)) {
      if (rec && Number.isFinite(rec.year) && rec.year >= 2000 && rec.year <= 2100) {
        years.add(Math.floor(rec.year));
      }
    }
  }

  return Array.from(years).sort((a, b) => b - a);
}

function computePortfolioProvisionReserveAsOf(
  scopedLoans: LoanContract[],
  asOfIso: string,
  currency: CurrencyCode
): number {
  let totalReserve = 0;

  for (const loan of scopedLoans) {
    if (loan.startDate && loan.startDate.slice(0, 10) > asOfIso) continue;
    // Exclude rolled-over old contracts on/after rollover date to prevent double-counting carried principal
    if (loan.isRolledOver && loan.rolledOverAt && loan.rolledOverAt.slice(0, 10) <= asOfIso) {
      continue;
    }

    let remPrincipalAsOf = 0;
    let earliestUnpaidDue: string | null = null;

    for (const row of loan.schedule) {
      const prinDue = Math.max(0, Math.round(row.principalDue));
      let paidPrinByDate = 0;

      if (row.partialPayments && row.partialPayments.length > 0) {
        for (const p of row.partialPayments) {
          const pDate = (p.timestamp || row.paidAt || row.dueDate).slice(0, 10);
          if (pDate <= asOfIso) {
            paidPrinByDate += Math.max(0, Math.round(p.principalPaid || 0));
          }
        }
        paidPrinByDate = Math.min(prinDue, paidPrinByDate);
      } else {
        const paidDate = (row.paidAt || row.dueDate).slice(0, 10);
        if (paidDate <= asOfIso) {
          paidPrinByDate = getRowPaidPrincipal(row);
        }
      }

      const rowRem = Math.max(0, prinDue - paidPrinByDate);
      if (rowRem > 0) {
        remPrincipalAsOf += rowRem;
        if (!earliestUnpaidDue || row.dueDate < earliestUnpaidDue) {
          earliestUnpaidDue = row.dueDate;
        }
      }
    }

    if (remPrincipalAsOf <= 0 || !earliestUnpaidDue) continue;

    const dpd = Math.max(0, daysBetweenIso(earliestUnpaidDue, asOfIso));
    // >90 days overdue is captured 100% in badDebtLoss (Write-off), so exclude from active reserve to prevent double-counting
    if (dpd >= 91) continue;

    const rate = dpd >= 31 ? 50 : dpd >= 8 ? 25 : dpd >= 1 ? 5 : 1;
    totalReserve = roundForCurrency(totalReserve + (remPrincipalAsOf * rate) / 100, currency);
  }

  return totalReserve;
}

export function calculateProfitAndLossReport(params: {
  loans: LoanContract[];
  operatingExpenses: Record<string, OperatingExpenseRecord>;
  carryForwards?: Record<string, PnLCarryForwardRecord>;
  mode: PnLPeriodMode;
  year: number;
  month: number;
  currency: CurrencyCode;
  todayIso: string;
}): ProfitAndLossReport {
  const {
    loans,
    operatingExpenses,
    carryForwards = {},
    mode,
    year,
    month,
    currency,
    todayIso,
  } = params;
  const scopedLoans = loans.filter(
    (l) => !l.isDeleted && resolveCurrency(l.currency) === currency
  );
  const currentYm = toYearMonth(todayIso) ?? formatYearMonthKey(year, month);

  const interestByYm: Record<string, number> = {};
  const penaltyByYm: Record<string, number> = {};
  const badDebtByYm: Record<string, number> = {};

  const addToMap = (map: Record<string, number>, ym: string | null, amount: number) => {
    if (!ym || amount <= 0) return;
    map[ym] = roundForCurrency((map[ym] ?? 0) + amount, currency);
  };

  for (const loan of scopedLoans) {
    let attributedInt = 0;
    let attributedFee = 0;
    let latestPaidYm: string | null = null;

    for (const row of loan.schedule) {
      const rowPaidYm = toYearMonth(row.paidAt);
      if (rowPaidYm && (!latestPaidYm || rowPaidYm > latestPaidYm)) {
        latestPaidYm = rowPaidYm;
      }

      if (row.partialPayments && row.partialPayments.length > 0) {
        for (const pmt of row.partialPayments) {
          const pYm = toYearMonth(pmt.timestamp) ?? rowPaidYm ?? toYearMonth(row.dueDate);
          if (pYm && (!latestPaidYm || pYm > latestPaidYm)) {
            latestPaidYm = pYm;
          }
          const intAmt = roundForCurrency(pmt.interestPaid || 0, currency);
          const feeAmt = roundForCurrency(pmt.lateFeePaid || 0, currency);
          addToMap(interestByYm, pYm, intAmt);
          addToMap(penaltyByYm, pYm, feeAmt);
          attributedInt += intAmt;
          attributedFee += feeAmt;
        }
      } else {
        const rowInt = roundForCurrency(getRowPaidInterest(row), currency);
        const rowFee = roundForCurrency(Math.max(0, Math.round(row.lateFeePaid ?? 0)), currency);
        if (rowInt > 0 || rowFee > 0) {
          const targetYm = rowPaidYm ?? toYearMonth(row.dueDate);
          addToMap(interestByYm, targetYm, rowInt);
          addToMap(penaltyByYm, targetYm, rowFee);
          attributedInt += rowInt;
          attributedFee += rowFee;
        }
      }
    }

    // Reconcile any remaining loan-level interest/fees (e.g., early payoff interest)
    const unattributedInt = roundForCurrency(
      Math.max(0, (loan.totalInterestPaid || 0) - attributedInt),
      currency
    );
    const unattributedFee = roundForCurrency(
      Math.max(0, (loan.totalLateFeePaid || 0) - attributedFee),
      currency
    );
    const fallbackYm =
      latestPaidYm ??
      toYearMonth(loan.createdAt) ??
      toYearMonth(loan.startDate) ??
      currentYm;
    if (unattributedInt > 0) addToMap(interestByYm, fallbackYm, unattributedInt);
    if (unattributedFee > 0) addToMap(penaltyByYm, fallbackYm, unattributedFee);

    // Bad debt write-off (>90 days overdue uncollected principal)
    if (loan.status !== 'closed') {
      const remPrincipal = getRemainingPrincipal(loan);
      const earliestUnpaid = getNextUnpaidInstallment(loan);
      if (remPrincipal > 0 && earliestUnpaid) {
        const lossTriggerDate = shiftDaysIso(earliestUnpaid.dueDate, 91);
        if (lossTriggerDate <= todayIso) {
          addToMap(badDebtByYm, toYearMonth(lossTriggerDate), remPrincipal);
        }
      }
    }
  }

  const reserveCache = new Map<string, number>();
  const getReserveAtEndOfMonth = (ym: string): number => {
    if (ym > currentYm) return 0;
    if (reserveCache.has(ym)) return reserveCache.get(ym)!;
    const monthEnd = getMonthEndIso(ym);
    const effectiveEnd = monthEnd > todayIso ? todayIso : monthEnd;
    const val = computePortfolioProvisionReserveAsOf(scopedLoans, effectiveEnd, currency);
    reserveCache.set(ym, val);
    return val;
  };

  const buildRawMonth = (ym: string, monthNum: number): ProfitAndLossBreakdown => {
    const interestCollected = interestByYm[ym] ?? 0;
    const penaltyCollected = penaltyByYm[ym] ?? 0;
    const totalIncome = roundForCurrency(interestCollected + penaltyCollected, currency);

    const badDebtLoss = badDebtByYm[ym] ?? 0;
    const provisionImpact =
      ym <= currentYm
        ? Math.max(
            0,
            roundForCurrency(
              getReserveAtEndOfMonth(ym) - getReserveAtEndOfMonth(shiftYearMonth(ym, -1)),
              currency
            )
          )
        : 0;
    const opRecord = operatingExpenses[ym];
    const operatingExpenseVal = roundForCurrency(
      Math.max(0, opRecord?.amountsByCurrency?.[currency] ?? 0),
      currency
    );
    const totalExpenses = roundForCurrency(
      badDebtLoss + provisionImpact + operatingExpenseVal,
      currency
    );
    const netProfitLoss = roundForCurrency(totalIncome - totalExpenses, currency);

    return {
      periodKey: ym,
      periodLabel: `${LAO_MONTH_NAMES[monthNum - 1]} ${ym.slice(0, 4)}`,
      monthNumber: monthNum,
      currency,
      interestCollected,
      penaltyCollected,
      totalIncome,
      badDebtLoss,
      provisionImpact,
      operatingExpenses: operatingExpenseVal,
      operatingExpenseNote: opRecord?.note,
      totalExpenses,
      netProfitLoss,
      openingBalance: 0,
      cumulativeNet: netProfitLoss,
      previousNetProfitLoss: null,
      previousChangePct: null,
      hasPreviousData: false,
    };
  };

  const computeComparison = (
    current: ProfitAndLossBreakdown,
    prev: ProfitAndLossBreakdown
  ): ProfitAndLossBreakdown => {
    const hasPrev = prev.totalIncome > 0 || prev.totalExpenses > 0;
    const pct =
      hasPrev && prev.netProfitLoss !== 0
        ? Math.round(((current.netProfitLoss - prev.netProfitLoss) / Math.abs(prev.netProfitLoss)) * 1000) / 10
        : null;
    return {
      ...current,
      previousNetProfitLoss: hasPrev ? prev.netProfitLoss : null,
      previousChangePct: pct,
      hasPreviousData: hasPrev,
    };
  };

  const buildYearMonths = (targetYear: number): ProfitAndLossBreakdown[] => {
    const rows: ProfitAndLossBreakdown[] = [];
    for (let m = 1; m <= 12; m++) {
      const ym = formatYearMonthKey(targetYear, m);
      const raw = buildRawMonth(ym, m);
      const prevYm = shiftYearMonth(ym, -1);
      const prevMonthNum = Number(prevYm.slice(5, 7)) || 12;
      const prevRaw = buildRawMonth(prevYm, prevMonthNum);
      rows.push(computeComparison(raw, prevRaw));
    }
    return rows;
  };

  const rollupYear = (targetYear: number, months: ProfitAndLossBreakdown[]): ProfitAndLossBreakdown => {
    const interestCollected = roundForCurrency(
      months.reduce((s, r) => s + r.interestCollected, 0),
      currency
    );
    const penaltyCollected = roundForCurrency(
      months.reduce((s, r) => s + r.penaltyCollected, 0),
      currency
    );
    const totalIncome = roundForCurrency(interestCollected + penaltyCollected, currency);
    const badDebtLoss = roundForCurrency(
      months.reduce((s, r) => s + r.badDebtLoss, 0),
      currency
    );
    const provisionImpact = roundForCurrency(
      months.reduce((s, r) => s + r.provisionImpact, 0),
      currency
    );
    const operatingExpenseTotal = roundForCurrency(
      months.reduce((s, r) => s + r.operatingExpenses, 0),
      currency
    );
    const totalExpenses = roundForCurrency(
      badDebtLoss + provisionImpact + operatingExpenseTotal,
      currency
    );
    const netProfitLoss = roundForCurrency(totalIncome - totalExpenses, currency);

    return {
      periodKey: String(targetYear),
      periodLabel: `ປີ ${targetYear}`,
      currency,
      interestCollected,
      penaltyCollected,
      totalIncome,
      badDebtLoss,
      provisionImpact,
      operatingExpenses: operatingExpenseTotal,
      totalExpenses,
      netProfitLoss,
      openingBalance: 0,
      cumulativeNet: netProfitLoss,
      previousNetProfitLoss: null,
      previousChangePct: null,
      hasPreviousData: false,
    };
  };

  const applyCarryForwardToYear = (
    months: ProfitAndLossBreakdown[],
    opening: number
  ): ProfitAndLossBreakdown[] => {
    let running = roundForCurrency(opening, currency);
    return months.map((row) => {
      const openingBalance = running;
      const cumulativeNet = roundForCurrency(openingBalance + row.netProfitLoss, currency);
      running = cumulativeNet;
      return {
        ...row,
        openingBalance,
        cumulativeNet,
      };
    });
  };

  const resolveOpeningCarryForward = (targetYear: number): {
    amount: number;
    source: PnLCarryForwardSource;
    note?: string;
    key: string;
  } => {
    const key = formatCarryForwardKey(targetYear, currency);
    const manual = carryForwards[key];
    if (manual && Number.isFinite(manual.openingBalance)) {
      return {
        amount: roundForCurrency(manual.openingBalance, currency),
        source: 'manual',
        note: manual.note,
        key,
      };
    }

    let minYear: number | null = null;
    const considerYear = (y: number | null | undefined) => {
      if (typeof y !== 'number' || !Number.isFinite(y)) return;
      const yi = Math.floor(y);
      if (yi >= 2000 && yi <= 2100 && yi < targetYear) {
        if (minYear === null || yi < minYear) minYear = yi;
      }
    };

    for (const loan of scopedLoans) {
      considerYear(Number(loan.startDate?.slice(0, 4)));
      considerYear(Number(loan.createdAt?.slice(0, 4)));
      for (const row of loan.schedule) {
        considerYear(Number(row.dueDate?.slice(0, 4)));
        considerYear(Number(row.paidAt?.slice(0, 4)));
        if (row.partialPayments) {
          for (const p of row.partialPayments) {
            considerYear(Number(p.timestamp?.slice(0, 4)));
          }
        }
      }
    }

    for (const [ymKey, rec] of Object.entries(operatingExpenses)) {
      if ((rec?.amountsByCurrency?.[currency] ?? 0) > 0) {
        considerYear(Number(ymKey.slice(0, 4)));
      }
    }

    for (const rec of Object.values(carryForwards)) {
      if (rec && rec.currency === currency && Number.isFinite(rec.openingBalance)) {
        considerYear(rec.year);
      }
    }

    if (minYear === null) {
      return { amount: 0, source: 'none', key };
    }

    let running = 0;
    let hasPriorActivity = false;
    for (let y = minYear; y < targetYear; y++) {
      const yKey = formatCarryForwardKey(y, currency);
      const yManual = carryForwards[yKey];
      if (yManual && Number.isFinite(yManual.openingBalance)) {
        running = roundForCurrency(yManual.openingBalance, currency);
        hasPriorActivity = true;
      }
      const yMonths = buildYearMonths(y);
      const yTotals = rollupYear(y, yMonths);
      if (yTotals.totalIncome > 0 || yTotals.totalExpenses > 0) {
        hasPriorActivity = true;
      }
      running = roundForCurrency(running + yTotals.netProfitLoss, currency);
    }

    return {
      amount: roundForCurrency(running, currency),
      source: hasPriorActivity ? 'auto' : 'none',
      key,
    };
  };

  const openingInfo = resolveOpeningCarryForward(year);
  const rawMonthlyRows = buildYearMonths(year);
  const monthlyRows = applyCarryForwardToYear(rawMonthlyRows, openingInfo.amount);
  const rawYearlyTotals = rollupYear(year, rawMonthlyRows);
  const prevYearMonths = buildYearMonths(year - 1);
  const prevYearlyTotals = rollupYear(year - 1, prevYearMonths);
  const comparedYearlyTotals = computeComparison(rawYearlyTotals, prevYearlyTotals);
  const yearlyTotals: ProfitAndLossBreakdown = {
    ...comparedYearlyTotals,
    openingBalance: openingInfo.amount,
    cumulativeNet: roundForCurrency(openingInfo.amount + comparedYearlyTotals.netProfitLoss, currency),
  };

  const safeMonth = Math.max(1, Math.min(12, Math.floor(month)));
  const current = mode === 'monthly' ? monthlyRows[safeMonth - 1] : yearlyTotals;

  return {
    mode,
    year,
    month: safeMonth,
    currency,
    carryForwardKey: openingInfo.key,
    openingCarryForward: openingInfo.amount,
    carryForwardSource: openingInfo.source,
    carryForwardNote: openingInfo.note,
    current,
    monthlyRows,
    yearlyTotals,
  };
}

export function getLoanCashDisbursedAmount(
  loan: Pick<LoanContract, 'principalAmount' | 'carriedPrincipalFromPrevious'>
): number {
  const principal = Math.max(0, Math.round(loan.principalAmount || 0));
  const carried = Math.max(0, Math.round(loan.carriedPrincipalFromPrevious || 0));
  return Math.max(0, principal - Math.min(principal, carried));
}

export function getRootContractId(contractId: string): string {
  const trimmed = (contractId || '').trim();
  const stripped = trimmed.replace(/-R\d+$/i, '');
  return stripped || trimmed;
}

export function getNextRolloverRound(loan: LoanContract, allLoans: LoanContract[]): number {
  const rootId = getRootContractId(loan.rootContractId || loan.id);
  let maxRound = Math.max(1, loan.rolloverRound ?? 1);
  if (Array.isArray(loan.renewHistory)) {
    for (const h of loan.renewHistory) {
      if (typeof h.roundNumber === 'number' && Number.isFinite(h.roundNumber)) {
        maxRound = Math.max(maxRound, Math.round(h.roundNumber));
      }
    }
  }
  const roundSuffixRegex = new RegExp(`^${rootId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-R(\\d+)$`, 'i');
  for (const other of allLoans) {
    const otherRoot = getRootContractId(other.rootContractId || other.id);
    if (otherRoot.toUpperCase() === rootId.toUpperCase()) {
      maxRound = Math.max(maxRound, Math.max(1, other.rolloverRound ?? 1));
    }
    const m = other.id.match(roundSuffixRegex);
    if (m?.[1]) {
      maxRound = Math.max(maxRound, Number(m[1]));
    }
  }
  return Math.min(999, maxRound + 1);
}

export function suggestRolloverContractId(
  loan: LoanContract,
  allLoans: LoanContract[],
  keepExactOldId = false
): string {
  const rootId = getRootContractId(loan.rootContractId || loan.id);
  if (keepExactOldId) {
    return rootId.slice(0, 64);
  }
  const nextRound = getNextRolloverRound(loan, allLoans);
  const candidate = `${rootId}-R${nextRound}`;
  return candidate.slice(0, 64);
}

export interface BuildRolloverContractsParams {
  oldLoan: LoanContract;
  allLoans: LoanContract[];
  mode: RolloverMode;
  newContractId: string;
  newPrincipalAmount: number; // for close_and_reopen
  topUpAmount: number; // for carry_forward
  collectedOldInterest: number; // optional cash interest collected on old round at rollover
  collectedOldLateFee: number; // optional cash late fee collected on old round at rollover
  monthlyInterestRate: number;
  interestRateBasis: InterestRateBasis;
  interestMethod: InterestMethod;
  frequency: PaymentFrequency;
  customIntervalDays?: number;
  termCount: number;
  startDate: string;
  keepCustomerPhoto: boolean;
  keepCollateral: boolean;
  purpose: string;
  note?: string;
  channel: PaymentChannel;
  createdBy: string;
  officerName: string;
  nowIso?: string;
  todayIso?: string;
}

export interface BuildRolloverContractsResult {
  closedOldLoan: LoanContract;
  newLoan: LoanContract;
  renewHistoryEntry: RenewHistoryEntry;
  summaryText: string;
}

export function buildRolloverContracts(
  params: BuildRolloverContractsParams
): BuildRolloverContractsResult {
  const {
    oldLoan,
    allLoans,
    mode,
    newContractId,
    monthlyInterestRate,
    interestRateBasis,
    interestMethod,
    frequency,
    customIntervalDays,
    termCount,
    startDate,
    keepCustomerPhoto,
    keepCollateral,
    purpose,
    note,
    channel,
    createdBy,
    officerName,
  } = params;

  const cur = resolveCurrency(oldLoan.currency);
  const nowIso = params.nowIso || new Date().toISOString();
  const todayIso = params.todayIso || getTodayIso();
  const oldDocKey = getLoanDocKey(oldLoan);
  const rootContractId = getRootContractId(oldLoan.rootContractId || oldLoan.id);
  const currentRound = Math.max(1, oldLoan.rolloverRound ?? 1);
  const nextRound = getNextRolloverRound(oldLoan, allLoans);
  const newInternalId = createInternalLoanId();
  const cleanNewId = (newContractId || suggestRolloverContractId(oldLoan, allLoans))
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 64);

  const oldRemPrincipal = oldLoan.status === 'closed' ? 0 : getRemainingPrincipal(oldLoan);
  const oldRemTotals = getLoanRemainingTotals(oldLoan);
  const cleanCollectedInt = Math.max(0, Math.round(params.collectedOldInterest || 0));
  const cleanCollectedFee = Math.max(0, Math.round(params.collectedOldLateFee || 0));

  const carriedPrincipal = mode === 'carry_forward' ? oldRemPrincipal : 0;
  const resolvedTopUp =
    mode === 'carry_forward'
      ? Math.max(0, Math.round(params.topUpAmount || 0))
      : Math.max(1, Math.round(params.newPrincipalAmount || 0));
  const resolvedNewPrincipal =
    mode === 'carry_forward' ? Math.max(1, carriedPrincipal + resolvedTopUp) : resolvedTopUp;

  const rolloverNote = (note || '').trim().slice(0, 200);
  const receiptTag = `ROL-${cleanNewId.replace(/[^a-zA-Z0-9]/g, '').slice(-8)}-${Date.now().toString().slice(-4)}`;

  // Clone old schedule safely so prior payment records are NEVER lost
  const updatedOldSchedule: InstallmentRow[] = oldLoan.schedule.map((r) => ({
    ...r,
    partialPayments: r.partialPayments ? r.partialPayments.map((p) => ({ ...p })) : undefined,
  }));

  let addedOldPrincipal = 0;
  let addedOldInterest = 0;
  let addedOldLateFee = 0;

  if (mode === 'close_and_reopen' && oldLoan.status !== 'closed') {
    // Settle remaining principal + optional collected interest/late fee on the old contract
    let intBudget = Math.min(oldRemTotals.remainingInterest, cleanCollectedInt);
    let feeBudget = cleanCollectedFee;

    for (let i = 0; i < updatedOldSchedule.length; i++) {
      const row = updatedOldSchedule[i];
      if (row.status === 'paid') continue;

      const remP = getRowRemainingPrincipal(row);
      const remI = getRowRemainingInterest(row);
      const payI = Math.min(remI, intBudget);
      const waiveI = Math.max(0, remI - payI);
      intBudget -= payI;

      const payFee = feeBudget > 0 ? feeBudget : 0;
      feeBudget = 0;

      const nextPaidP = getRowPaidPrincipal(row) + remP;
      const nextPaidI = getRowPaidInterest(row) + payI;
      const nextLateFeePaid = Math.max(0, Math.round(row.lateFeePaid ?? 0)) + payFee;
      const nextOrigInt = Math.max(0, Math.round(row.originalInterestDue ?? row.interestDue));
      const nextIntDue = waiveI > 0 ? nextPaidI : Math.round(row.interestDue);
      const nextDiscount = Math.max(0, nextOrigInt - nextIntDue);
      const txTotal = remP + payI + payFee;

      addedOldPrincipal += remP;
      addedOldInterest += payI;
      addedOldLateFee += payFee;

      const nextPartials = row.partialPayments ? [...row.partialPayments] : [];
      if (txTotal > 0 || waiveI > 0) {
        nextPartials.push({
          id: `PMT-${Date.now()}-${row.installmentNo}-ROL`,
          timestamp: nowIso,
          amount: txTotal,
          principalPaid: remP,
          interestPaid: payI,
          ...(payFee > 0 ? { lateFeePaid: payFee } : {}),
          ...(waiveI > 0
            ? {
                originalInterestDueBefore: remI,
                interestDiscountApplied: waiveI,
              }
            : {}),
          channel,
          receiptNo: receiptTag,
          note: rolloverNote
            ? `ປິດຍອດອ່ວຍບັນຊີ -> ${cleanNewId} · ${rolloverNote}`.slice(0, 200)
            : `ປິດຍອດອ່ວຍບັນຊີ -> ${cleanNewId}`,
        });
      }

      updatedOldSchedule[i] = {
        ...row,
        originalInterestDue: nextOrigInt,
        interestDue: nextIntDue,
        ...(nextDiscount > 0 ? { interestDiscountAmount: nextDiscount } : {}),
        totalDue: Math.round(row.principalDue) + nextIntDue,
        status: 'paid',
        paidPrincipal: nextPaidP,
        paidInterest: nextPaidI,
        paidAmount: Math.max(0, Math.round(row.paidAmount ?? 0)) + txTotal,
        ...(nextLateFeePaid > 0 ? { lateFeePaid: nextLateFeePaid } : {}),
        paidAt: nowIso,
        partialPayments: nextPartials,
      };
    }
  } else if (mode === 'carry_forward' && (cleanCollectedInt > 0 || cleanCollectedFee > 0)) {
    // Record real interest / late fee cash collected at rollover WITHOUT fabricating principal payoff
    let intBudget = Math.min(oldRemTotals.remainingInterest, cleanCollectedInt);
    let feeBudget = cleanCollectedFee;

    for (let i = 0; i < updatedOldSchedule.length; i++) {
      if (intBudget <= 0 && feeBudget <= 0) break;
      const row = updatedOldSchedule[i];
      if (row.status === 'paid') continue;

      const remI = getRowRemainingInterest(row);
      const payI = Math.min(remI, intBudget);
      const payFee = feeBudget > 0 ? feeBudget : 0;
      intBudget -= payI;
      feeBudget = 0;

      if (payI <= 0 && payFee <= 0) continue;

      addedOldInterest += payI;
      addedOldLateFee += payFee;

      const nextPaidP = getRowPaidPrincipal(row);
      const nextPaidI = getRowPaidInterest(row) + payI;
      const nextLateFeePaid = Math.max(0, Math.round(row.lateFeePaid ?? 0)) + payFee;
      const txTotal = payI + payFee;
      const nextPartials = row.partialPayments ? [...row.partialPayments] : [];
      nextPartials.push({
        id: `PMT-${Date.now()}-${row.installmentNo}-ROLFEE`,
        timestamp: nowIso,
        amount: txTotal,
        principalPaid: 0,
        interestPaid: payI,
        ...(payFee > 0 ? { lateFeePaid: payFee } : {}),
        channel,
        receiptNo: receiptTag,
        note: rolloverNote
          ? `ເກັບດອກ/ປັບໃໝຕອນອ່ວຍບັນຊີ -> ${cleanNewId} · ${rolloverNote}`.slice(0, 200)
          : `ເກັບດອກ/ປັບໃໝຕອນອ່ວຍບັນຊີ -> ${cleanNewId}`,
      });

      updatedOldSchedule[i] = {
        ...row,
        status: row.status === 'pending' ? 'partial' : row.status,
        paidPrincipal: nextPaidP,
        paidInterest: nextPaidI,
        paidAmount: Math.max(0, Math.round(row.paidAmount ?? 0)) + txTotal,
        ...(nextLateFeePaid > 0 ? { lateFeePaid: nextLateFeePaid } : {}),
        paidAt: nowIso,
        partialPayments: nextPartials,
      };
    }
  }

  const closedOldTotalPrincipalPaid =
    mode === 'close_and_reopen'
      ? Math.max(0, Math.round(oldLoan.totalPrincipalPaid || 0) + addedOldPrincipal)
      : Math.max(0, Math.round(oldLoan.totalPrincipalPaid || 0));
  const closedOldTotalInterestPaid = Math.max(
    0,
    Math.round(oldLoan.totalInterestPaid || 0) + addedOldInterest
  );
  const closedOldTotalLateFeePaid = Math.max(
    0,
    Math.round(oldLoan.totalLateFeePaid || 0) + addedOldLateFee
  );

  const closedOldLoan: LoanContract = {
    ...oldLoan,
    rootContractId,
    rolloverRound: currentRound,
    status: 'closed',
    isRolledOver: true,
    rolledOverAt: nowIso,
    rolloverMode: mode,
    renewedToInternalId: newInternalId,
    renewedToContractId: cleanNewId,
    schedule: updatedOldSchedule,
    totalPrincipalPaid: closedOldTotalPrincipalPaid,
    totalInterestPaid: closedOldTotalInterestPaid,
    totalLateFeePaid: closedOldTotalLateFeePaid,
  };

  const renewHistoryEntry: RenewHistoryEntry = {
    roundNumber: currentRound,
    previousContractId: oldLoan.id,
    previousInternalId: oldDocKey,
    renewedAt: nowIso,
    mode,
    originalPrincipal: Math.max(0, Math.round(oldLoan.principalAmount || 0)),
    carriedPrincipal,
    topUpAmount: resolvedTopUp,
    newPrincipalAmount: resolvedNewPrincipal,
    monthlyInterestRate: oldLoan.monthlyInterestRate,
    interestRateBasis: oldLoan.interestRateBasis ?? 'total_contract',
    interestMethod: oldLoan.interestMethod,
    termCount: oldLoan.termCount,
    frequency: oldLoan.frequency,
    ...(typeof oldLoan.customIntervalDays === 'number'
      ? { customIntervalDays: oldLoan.customIntervalDays }
      : {}),
    startDate: oldLoan.startDate,
    closedDate: todayIso,
    totalPrincipalPaid: closedOldTotalPrincipalPaid,
    totalInterestPaid: closedOldTotalInterestPaid,
    totalLateFeePaid: closedOldTotalLateFeePaid,
    ...(rolloverNote ? { note: rolloverNote } : {}),
    previousSchedule: updatedOldSchedule,
  };

  const combinedHistory: RenewHistoryEntry[] = [
    ...(Array.isArray(oldLoan.renewHistory) ? oldLoan.renewHistory : []),
    renewHistoryEntry,
  ].slice(-20);

  const cleanTerm = Math.max(1, Math.min(365, Math.round(termCount)));
  const isIntervalFreq = frequency === 'custom' || frequency === 'every_n_days';
  const normalizedCustomDays = isIntervalFreq
    ? normalizeCustomIntervalDays(customIntervalDays)
    : undefined;

  const newSchedule = generateAmortizationSchedule({
    principalAmount: resolvedNewPrincipal,
    monthlyInterestRate: Math.max(0, Math.min(100, monthlyInterestRate)),
    termCount: cleanTerm,
    interestMethod,
    frequency,
    customIntervalDays: normalizedCustomDays,
    startDate: startDate || todayIso,
    currency: cur,
  });

  const newLoan: LoanContract = {
    id: cleanNewId,
    internalId: newInternalId,
    firestoreDocId: newInternalId,
    rootContractId,
    rolloverRound: nextRound,
    rolloverMode: mode,
    renewedFromInternalId: oldDocKey,
    renewedFromContractId: oldLoan.id,
    carriedPrincipalFromPrevious: carriedPrincipal,
    topUpAmount: resolvedTopUp,
    renewHistory: combinedHistory,
    customerName: oldLoan.customerName,
    customerPhone: oldLoan.customerPhone || '',
    ...(keepCustomerPhoto && oldLoan.customerPhoto
      ? { customerPhoto: oldLoan.customerPhoto }
      : {}),
    villageDistrict: oldLoan.villageDistrict || '',
    purpose: (purpose || oldLoan.purpose || `ອ່ວຍບັນຊີຈາກ ${oldLoan.id}`).slice(0, 250),
    currency: cur,
    principalAmount: resolvedNewPrincipal,
    monthlyInterestRate: Math.max(0, Math.min(100, monthlyInterestRate)),
    interestRateBasis,
    termCount: cleanTerm,
    interestMethod,
    frequency,
    ...(isIntervalFreq && normalizedCustomDays
      ? { customIntervalDays: normalizedCustomDays }
      : {}),
    startDate: startDate || todayIso,
    createdAt: nowIso,
    createdBy,
    officerName,
    schedule: newSchedule,
    status: deriveLoanStatus(newSchedule, todayIso),
    totalInterestPaid: 0,
    totalPrincipalPaid: 0,
    totalLateFeePaid: 0,
    dailyPenaltyRate: oldLoan.dailyPenaltyRate ?? DEFAULT_DAILY_PENALTY_RATE,
    ...(typeof oldLoan.dailyPenaltyAmount === 'number'
      ? { dailyPenaltyAmount: oldLoan.dailyPenaltyAmount }
      : {}),
    ...(keepCollateral && oldLoan.collateral
      ? {
          collateral: {
            ...oldLoan.collateral,
            ltvRatio:
              oldLoan.collateral.estimatedValue > 0
                ? Math.round((resolvedNewPrincipal / oldLoan.collateral.estimatedValue) * 1000) / 10
                : oldLoan.collateral.ltvRatio,
          },
        }
      : {}),
    approvalStatus: 'approved',
    approvedBy: officerName,
    approvedAt: nowIso,
  };

  const summaryText =
    mode === 'carry_forward'
      ? `ອ່ວຍບັນຊີຕໍ່ຍອດ ${oldLoan.id} → ${cleanNewId} (ຄົງຄ້າງເກົ່າ ${formatCurrency(carriedPrincipal, cur)} + ເພີ່ມ ${formatCurrency(resolvedTopUp, cur)} = ${formatCurrency(resolvedNewPrincipal, cur)}, ${cleanTerm} ງວດ)`
      : `ປິດບັນຊີເກົ່າ & ເປີດຮອບໃໝ່ ${oldLoan.id} → ${cleanNewId} (ວົງເງິນໃໝ່ ${formatCurrency(resolvedNewPrincipal, cur)}, ${cleanTerm} ງວດ)`;

  return {
    closedOldLoan,
    newLoan,
    renewHistoryEntry,
    summaryText,
  };
}




