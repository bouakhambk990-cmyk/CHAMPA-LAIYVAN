import {
  AgingBucketSummary,
  CollateralType,
  CreditAnalysis,
  EarlyPayoffCalculation,
  InstallmentRow,
  InterestMethod,
  LoanContract,
  LoanStatus,
  PaymentFrequency,
  PortfolioAnalytics,
  RiskGrade,
} from '../types/loan';

export const DEFAULT_DAILY_PENALTY_RATE = 0.15; // 0.15% ຕໍ່ມື້ຊັກຊ້າ

export const COLLATERAL_LABELS: Record<CollateralType, string> = {
  land_title: 'ໃບຕາດິນ / ອະສັງຫາລິມະຊັບ',
  vehicle_reg: 'ທະບຽນລົດ / ຍານພາຫະນະ',
  savings_asset: 'ເງິນຝາກ / ຊັບສິນມີຄ່າ',
  guarantor: 'ຜູ້ຄ້ຳປະກັນບຸກຄົນ',
  none: 'ບໍ່ມີຫຼັກຊັບຄ້ຳປະກັນ',
};

export function formatLAK(amount: number): string {
  const rounded = Math.round(amount);
  return `${rounded.toLocaleString('en-US')} ₭`;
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
}

export function generateAmortizationSchedule(params: SimulationParams): InstallmentRow[] {
  const { principalAmount, monthlyInterestRate, termCount, interestMethod, frequency, startDate } = params;
  if (principalAmount <= 0 || termCount <= 0) return [];

  const periodRate =
    frequency === 'monthly' ? monthlyInterestRate / 100 : monthlyInterestRate / 100 / 30;

  const rows: InstallmentRow[] = [];
  let balance = principalAmount;

  if (interestMethod === 'flat') {
    const basePrincipal = Math.round(principalAmount / termCount);
    const totalInterest = Math.round(principalAmount * periodRate * termCount);
    const baseInterest = Math.round(totalInterest / termCount);

    let accumulatedPrincipal = 0;
    let accumulatedInterest = 0;

    for (let k = 1; k <= termCount; k++) {
      const isLast = k === termCount;
      const principalDue = isLast ? principalAmount - accumulatedPrincipal : basePrincipal;
      const interestDue = isLast ? Math.max(0, totalInterest - accumulatedInterest) : baseInterest;
      const totalDue = principalDue + interestDue;
      const endingBalance = Math.max(0, balance - principalDue);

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

      accumulatedPrincipal += principalDue;
      accumulatedInterest += interestDue;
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
      const interestDue = Math.round(balance * periodRate);
      let principalDue = isLast ? balance : Math.round(pmt - interestDue);
      if (principalDue > balance) {
        principalDue = balance;
      }
      const totalDue = principalDue + interestDue;
      const endingBalance = Math.max(0, balance - principalDue);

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
  dailyPenaltyRate: number = DEFAULT_DAILY_PENALTY_RATE
): { overdueDays: number; lateFee: number } {
  if (row.status === 'paid') {
    return { overdueDays: 0, lateFee: 0 };
  }
  const overdueDays = Math.max(0, daysBetweenIso(row.dueDate, todayIso));
  if (overdueDays <= 0) {
    return { overdueDays: 0, lateFee: 0 };
  }
  const lateFee = Math.round(row.totalDue * (dailyPenaltyRate / 100) * overdueDays);
  return { overdueDays, lateFee };
}

export function calculateEarlyPayoff(loan: LoanContract, todayIso: string): EarlyPayoffCalculation {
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

  const remainingPrincipal = unpaid.reduce((sum, r) => sum + r.principalDue, 0);
  const totalScheduledRemainingInterest = unpaid.reduce((sum, r) => sum + r.interestDue, 0);

  const firstUnpaid = unpaid[0];
  const daysUntilFirst = daysBetweenIso(todayIso, firstUnpaid.dueDate);
  const currentPeriodInterest =
    daysUntilFirst <= 0
      ? firstUnpaid.interestDue
      : Math.round(firstUnpaid.interestDue * 0.25);

  const interestRebate = Math.max(0, totalScheduledRemainingInterest - currentPeriodInterest);
  const netPayoffAmount = remainingPrincipal + currentPeriodInterest;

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
  return loan.schedule
    .filter((r) => r.status !== 'paid')
    .reduce((sum, r) => sum + r.principalDue, 0);
}

export function calculateCreditAnalysis(params: {
  monthlyIncome: number;
  monthlyExpenses: number;
  monthlyInstallmentEquivalent: number;
  principalAmount: number;
  collateralValue: number;
  collateralType: CollateralType;
}): CreditAnalysis {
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

  // DTI Component (up to +30 or -30)
  if (dtiRatio <= 25) score += 28;
  else if (dtiRatio <= 35) score += 20;
  else if (dtiRatio <= 45) score += 8;
  else if (dtiRatio <= 60) score -= 10;
  else score -= 28;

  // Collateral / LTV Component (up to +20 or -15)
  if (params.collateralType === 'land_title' || params.collateralType === 'savings_asset') {
    score += ltv <= 60 ? 20 : ltv <= 85 ? 12 : 4;
  } else if (params.collateralType === 'vehicle_reg') {
    score += ltv <= 70 ? 14 : 6;
  } else if (params.collateralType === 'guarantor') {
    score += 5;
  } else {
    score -= 14;
  }

  // Disposable Income Cushion
  const disposableAfter = income - expenses - newMonthlyDebt;
  if (disposableAfter >= 3000000) score += 5;
  else if (disposableAfter < 0) score -= 12;

  const creditScore = Math.max(10, Math.min(99, Math.round(score)));

  let riskGrade: RiskGrade = 'D';
  let recommendation = 'ຄວາມສ່ຽງສູງ — ຄວນຫຼຸດວົງເງິນ ຫຼື ເພີ່ມຫຼັກຊັບຄ້ຳປະກັນ';

  if (creditScore >= 80) {
    riskGrade = 'A';
    recommendation = 'ຄວາມສ່ຽງຕ່ຳ — ຄວາມສາມາດຊຳລະໜີ້ດີຫຼາຍ, ເໝາະສົມອະນຸມັດ';
  } else if (creditScore >= 65) {
    riskGrade = 'B';
    recommendation = 'ຄວາມສ່ຽງປານກາງ-ຕ່ຳ — ຜ່ານເກນມາດຕະຖານສິນເຊື່ອ';
  } else if (creditScore >= 48) {
    riskGrade = 'C';
    recommendation = 'ຄວາມສ່ຽງປານກາງ — ຕ້ອງຜ່ານການກວດກາ ແລະ ອະນຸມັດຈາກຜູ້ຈັດການ';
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

export function calculatePortfolioAnalytics(loans: LoanContract[], todayIso: string): PortfolioAnalytics {
  const openLoans = loans.filter((l) => l.status !== 'closed' && l.approvalStatus !== 'rejected');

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

  for (const loan of loans) {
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
    totalActivePrincipal += remPrincipal;
    if (loan.collateral && loan.collateral.estimatedValue > 0) {
      totalCollateralValue += loan.collateral.estimatedValue;
    }

    const penaltyRate = loan.dailyPenaltyRate ?? DEFAULT_DAILY_PENALTY_RATE;
    for (const row of loan.schedule) {
      if (row.status !== 'paid') {
        totalLateFeesAccrued += calculateInstallmentLateFee(row, todayIso, penaltyRate).lateFee;
      }
    }

    const next = getNextUnpaidInstallment(loan);
    const overdueDays = next ? Math.max(0, daysBetweenIso(next.dueDate, todayIso)) : 0;

    if (overdueDays >= 1) par1Amount += remPrincipal;
    if (overdueDays >= 30) par30Amount += remPrincipal;

    let bucketIndex = 0;
    if (overdueDays >= 91) bucketIndex = 4;
    else if (overdueDays >= 31) bucketIndex = 3;
    else if (overdueDays >= 8) bucketIndex = 2;
    else if (overdueDays >= 1) bucketIndex = 1;

    buckets[bucketIndex].loanCount += 1;
    buckets[bucketIndex].outstandingPrincipal += remPrincipal;
  }

  let totalProvisionRequired = 0;
  for (const b of buckets) {
    b.provisionRequired = Math.round((b.outstandingPrincipal * b.provisionRate) / 100);
    b.sharePct = totalActivePrincipal > 0 ? Math.round((b.outstandingPrincipal / totalActivePrincipal) * 1000) / 10 : 0;
    totalProvisionRequired += b.provisionRequired;
  }

  return {
    totalActivePrincipal,
    par1Amount,
    par1Pct: totalActivePrincipal > 0 ? Math.round((par1Amount / totalActivePrincipal) * 1000) / 10 : 0,
    par30Amount,
    par30Pct: totalActivePrincipal > 0 ? Math.round((par30Amount / totalActivePrincipal) * 1000) / 10 : 0,
    totalProvisionRequired,
    totalCollateralValue,
    collateralCoveragePct:
      totalActivePrincipal > 0 ? Math.round((totalCollateralValue / totalActivePrincipal) * 1000) / 10 : 0,
    avgCreditScore: scoreCount > 0 ? Math.round(scoreSum / scoreCount) : 0,
    avgDtiRatio: dtiCount > 0 ? Math.round((dtiSum / dtiCount) * 10) / 10 : 0,
    onTimeInstallmentPct:
      totalPaidOrDueCount > 0 ? Math.round((paidOnTimeCount / totalPaidOrDueCount) * 1000) / 10 : 100,
    totalLateFeesAccrued,
    agingBuckets: buckets,
  };
}
