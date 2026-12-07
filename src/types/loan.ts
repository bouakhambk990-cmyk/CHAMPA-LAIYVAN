export type InterestMethod = 'flat' | 'reducing';
export type PaymentFrequency = 'monthly' | 'daily';
export type LoanStatus = 'active' | 'due_soon' | 'overdue' | 'npl' | 'closed';
export type PaymentChannel = 'cash' | 'transfer';

export interface StaffOfficer {
  id: string;
  name: string;
  role: 'ຜູ້ຈັດການສາຂາ' | 'ພະນັກງານສິນເຊື່ອພາກສະໜາມ' | 'ພະນັກງານການເງິນ';
  branch: string;
  pin: string;
}

export interface InstallmentRow {
  installmentNo: number;
  dueDate: string; // YYYY-MM-DD
  beginningBalance: number;
  principalDue: number;
  interestDue: number;
  totalDue: number;
  endingBalance: number;
  status: 'paid' | 'pending' | 'overdue';
  paidAmount?: number;
  paidAt?: string;
}

export interface LoanContract {
  id: string;
  customerName: string;
  customerPhone: string;
  villageDistrict: string;
  purpose: string;
  principalAmount: number;
  monthlyInterestRate: number; // % per month
  termCount: number; // number of installments
  interestMethod: InterestMethod;
  frequency: PaymentFrequency;
  startDate: string; // YYYY-MM-DD
  createdAt: string;
  createdBy: string;
  officerName: string;
  schedule: InstallmentRow[];
  status: LoanStatus;
  totalInterestPaid: number;
  totalPrincipalPaid: number;
  earlyPayoffClosed?: boolean;
  earlyPayoffRebate?: number;
}

export interface EarlyPayoffCalculation {
  remainingPrincipal: number;
  currentPeriodInterest: number;
  unearnedInterestTotal: number;
  interestRebate: number;
  netPayoffAmount: number;
  remainingInstallmentsCount: number;
}

export type AuditActionType =
  | 'CREATE_LOAN'
  | 'COLLECT_PAYMENT'
  | 'EARLY_PAYOFF'
  | 'EDIT_LOAN'
  | 'OFFLINE_SYNC';

export interface AuditEntry {
  id: string;
  timestamp: string;
  officerId: string;
  officerName: string;
  officerRole: string;
  actionType: AuditActionType;
  loanId: string;
  customerName: string;
  summary: string;
  amount?: number;
  verifiedMethod?: 'PIN' | 'BIOMETRIC' | 'SYSTEM';
  syncedFromOffline?: boolean;
}

export interface PaymentReceipt {
  receiptNo: string;
  timestamp: string;
  loanId: string;
  customerName: string;
  customerPhone: string;
  installmentLabel: string;
  principalPaid: number;
  interestPaid: number;
  rebateGiven?: number;
  totalPaid: number;
  remainingPrincipalAfter: number;
  channel: PaymentChannel;
  officerName: string;
  isEarlyPayoff: boolean;
  isOfflinePending: boolean;
}

export interface OfflineQueueItem {
  id: string;
  queuedAt: string;
  type: 'PAYMENT' | 'EARLY_PAYOFF' | 'NEW_LOAN';
  loanId: string;
  customerName: string;
  amount: number;
  description: string;
  payload: {
    installmentNo?: number;
    channel?: PaymentChannel;
    receipt?: PaymentReceipt;
    newLoan?: LoanContract;
    verifiedMethod: 'PIN' | 'BIOMETRIC';
  };
}
