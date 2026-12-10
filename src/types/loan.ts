export type InterestMethod = 'flat' | 'reducing';
export type CurrencyCode = 'LAK' | 'THB' | 'USD';
export type PaymentFrequency =
  | 'daily'
  | 'every_3_days'
  | 'every_5_days'
  | 'weekly'
  | 'every_10_days'
  | 'every_14_days'
  | 'every_15_days'
  | 'monthly'
  | 'custom';
export type LoanStatus = 'active' | 'due_soon' | 'overdue' | 'npl' | 'closed';
export type PaymentChannel = 'cash' | 'transfer';
export type CollateralType = 'land_title' | 'vehicle_reg' | 'savings_asset' | 'guarantor' | 'none';
export type RiskGrade = 'A' | 'B' | 'C' | 'D';
export type ApprovalStatus = 'pending_review' | 'reviewed' | 'approved' | 'rejected';
export type WorkspaceMemberRole = 'owner' | 'manager' | 'reviewer' | 'officer';

export interface WorkspaceMember {
  id: string;
  uid?: string;
  email?: string;
  displayName: string;
  role: WorkspaceMemberRole;
  createdAt: string;
  updatedAt?: string;
}

export interface WorkspaceMeta {
  id: string;
  name: string;
  ownerId: string;
}

export interface StaffOfficer {
  id: string;
  name: string;
  email?: string;
  roleCode: 'officer' | 'reviewer' | 'manager';
  role: 'ຜູ້ຈັດການສາຂາ' | 'ພະນັກງານສິນເຊື່ອພາກສະໜາມ' | 'ຜູ້ກວດກາ ແລະ ການເງິນ';
  branch: string;
  pin: string;
  isAuthenticated: boolean;
}

export interface CollateralInfo {
  type: CollateralType;
  description: string;
  estimatedValue: number;
  ltvRatio: number; // % Loan-to-Value
  verified: boolean;
}

export interface CreditAnalysis {
  monthlyIncome: number;
  monthlyExpenses: number;
  dtiRatio: number; // % Debt-to-Income
  creditScore: number; // 0 - 100
  riskGrade: RiskGrade;
  recommendation: string;
}

export type OverpaymentRule = 'next_installment' | 'reduce_principal';

export interface PartialPaymentRecord {
  id: string;
  timestamp: string;
  amount: number;
  principalPaid: number;
  interestPaid: number;
  lateFeePaid?: number;
  channel: PaymentChannel;
  receiptNo?: string;
  note?: string;
}

export interface InstallmentRow {
  installmentNo: number;
  dueDate: string; // YYYY-MM-DD
  beginningBalance: number;
  principalDue: number;
  interestDue: number;
  totalDue: number;
  endingBalance: number;
  status: 'paid' | 'partial' | 'pending' | 'overdue';
  paidAmount?: number;
  paidPrincipal?: number;
  paidInterest?: number;
  lateFeePaid?: number;
  paidAt?: string;
  partialPayments?: PartialPaymentRecord[];
}

export interface LoanContract {
  id: string;
  customerName: string;
  customerPhone: string;
  villageDistrict: string;
  purpose: string;
  currency?: CurrencyCode;
  principalAmount: number;
  monthlyInterestRate: number; // % per month
  termCount: number; // number of installments
  interestMethod: InterestMethod;
  frequency: PaymentFrequency;
  customIntervalDays?: number;
  startDate: string; // YYYY-MM-DD
  createdAt: string;
  createdBy: string;
  officerName: string;
  schedule: InstallmentRow[];
  status: LoanStatus;
  totalInterestPaid: number;
  totalPrincipalPaid: number;
  totalLateFeePaid?: number;
  dailyPenaltyRate?: number; // % per overdue day
  dailyPenaltyAmount?: number; // fixed penalty amount per overdue day in contract currency
  earlyPayoffClosed?: boolean;
  earlyPayoffRebate?: number;
  creditAnalysis?: CreditAnalysis;
  collateral?: CollateralInfo;
  approvalStatus?: ApprovalStatus;
  reviewedBy?: string;
  approvedBy?: string;
  approvedAt?: string;
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
  expiresAt?: string;
}

export interface EarlyPayoffCalculation {
  remainingPrincipal: number;
  currentPeriodInterest: number;
  unearnedInterestTotal: number;
  interestRebate: number;
  netPayoffAmount: number;
  remainingInstallmentsCount: number;
}

export type ResetDataScope = 'sample' | 'all';

export type AuditActionType =
  | 'CREATE_LOAN'
  | 'REVIEW_LOAN'
  | 'APPROVE_LOAN'
  | 'REJECT_LOAN'
  | 'COLLECT_PAYMENT'
  | 'EARLY_PAYOFF'
  | 'EDIT_LOAN'
  | 'SOFT_DELETE_LOAN'
  | 'RESTORE_LOAN'
  | 'PERMANENT_DELETE_LOAN'
  | 'AUTO_PURGE_LOAN'
  | 'DELETE_AUDIT'
  | 'DELETE_MEMBER'
  | 'MIGRATE_CONTRACT_IDS'
  | 'OFFLINE_SYNC'
  | 'RESET_DATA';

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
  currency?: CurrencyCode;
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
  currency?: CurrencyCode;
  principalPaid: number;
  interestPaid: number;
  lateFeePaid?: number;
  rebateGiven?: number;
  totalPaid: number;
  remainingPrincipalAfter: number;
  remainingInstallmentBalanceAfter?: number;
  isPartialPayment?: boolean;
  excessAppliedNote?: string;
  channel: PaymentChannel;
  officerName: string;
  isEarlyPayoff: boolean;
  isOfflinePending: boolean;
}

export interface OfflineQueueItem {
  id: string;
  queuedAt: string;
  type:
    | 'PAYMENT'
    | 'EARLY_PAYOFF'
    | 'NEW_LOAN'
    | 'RESET_DATA'
    | 'EDIT_LOAN'
    | 'DELETE_LOAN'
    | 'SOFT_DELETE_LOAN'
    | 'RESTORE_LOAN'
    | 'PERMANENT_DELETE_LOAN'
    | 'EDIT_AUDIT'
    | 'DELETE_AUDIT';
  loanId: string;
  customerName: string;
  amount: number;
  currency?: CurrencyCode;
  description: string;
  payload: {
    installmentNo?: number;
    channel?: PaymentChannel;
    paymentAmount?: number;
    overpaymentRule?: OverpaymentRule;
    receipt?: PaymentReceipt;
    newLoan?: LoanContract;
    auditEntry?: AuditEntry;
    resetScope?: ResetDataScope;
    verifiedMethod: 'PIN' | 'BIOMETRIC';
  };
}

export interface AgingBucketSummary {
  key: 'current' | 'dpd_1_7' | 'dpd_8_30' | 'dpd_31_90' | 'dpd_90_plus';
  label: string;
  classification: string;
  provisionRate: number; // %
  loanCount: number;
  outstandingPrincipal: number;
  provisionRequired: number;
  sharePct: number;
}

export interface PortfolioAnalytics {
  currency: CurrencyCode;
  totalActivePrincipal: number;
  par1Amount: number;
  par1Pct: number;
  par30Amount: number;
  par30Pct: number;
  totalProvisionRequired: number;
  totalCollateralValue: number;
  collateralCoveragePct: number;
  avgCreditScore: number;
  avgDtiRatio: number;
  onTimeInstallmentPct: number;
  totalLateFeesAccrued: number;
  agingBuckets: AgingBucketSummary[];
}
