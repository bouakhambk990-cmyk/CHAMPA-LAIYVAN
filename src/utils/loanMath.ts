import {
  EarlyPayoffCalculation,
  InstallmentRow,
  InterestMethod,
  LoanContract,
  LoanStatus,
  PaymentFrequency,
} from '../types/loan';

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

  // Period rate: monthly uses monthlyInterestRate/100; daily divides monthly rate by 30 days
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
    // Reducing Balance (Annuity / PMT formula)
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

  // diffDays < 0 means overdue
  if (diffDays <= -30) return 'npl';
  if (diffDays < 0) return 'overdue';
  if (diffDays <= 7) return 'due_soon';
  return 'active';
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

  // First unpaid installment's interest applies if it is already due or within the active current cycle;
  // all future installments' interest is unearned and automatically waived (100% rebate on future periods).
  const firstUnpaid = unpaid[0];
  const daysUntilFirst = daysBetweenIso(todayIso, firstUnpaid.dueDate);
  const currentPeriodInterest =
    daysUntilFirst <= 0
      ? firstUnpaid.interestDue
      : Math.round(firstUnpaid.interestDue * 0.25); // pro-rata accrued fraction for current cycle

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
