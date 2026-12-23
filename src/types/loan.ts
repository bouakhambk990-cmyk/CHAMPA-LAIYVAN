export type InterestMethod = 'flat' | 'reducing';
export type InterestRateBasis = 'monthly' | 'total_contract';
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
  | 'every_n_days'
  | 'custom';
export type LoanStatus = 'active' | 'due_soon' | 'overdue' | 'npl' | 'closed';
export type PaymentChannel = 'cash' | 'transfer';
export type CollateralType = 'land_title' | 'vehicle_reg' | 'savings_asset' | 'guarantor' | 'none';
export type RiskGrade = 'A' | 'B' | 'C' | 'D';
export type ApprovalStatus = 'pending_review' | 'reviewed' | 'approved' | 'rejected';
export type WorkspaceMemberRole = 'owner' | 'manager' | 'reviewer' | 'officer';
export type InterestDiscountMode = 'amount' | 'percent';
export type RolloverMode = 'close_and_reopen' | 'carry_forward';

export interface RenewHistoryEntry {
  roundNumber: number;
  previousContractId: string;
  previousInternalId?: string;
  renewedAt: string;
  mode: RolloverMode;
  originalPrincipal: number;
  carriedPrincipal: number;
  topUpAmount: number;
  newPrincipalAmount: number;
  monthlyInterestRate: number;
  interestRateBasis?: InterestRateBasis;
  interestMethod: InterestMethod;
  termCount: number;
  frequency: PaymentFrequency;
  customIntervalDays?: number;
  startDate: string;
  closedDate: string;
  totalPrincipalPaid: number;
  totalInterestPaid: number;
  totalLateFeePaid: number;
  note?: string;
  previousSchedule: InstallmentRow[];
}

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

export interface AssignedWorkspaceSummary {
  workspaceId: string;
  workspaceName: string;
  memberId: string;
  role: WorkspaceMemberRole;
  displayName: string;
  updatedAt?: string;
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
  originalLateFeeBefore?: number;
  lateFeeDiscountApplied?: number;
  originalInterestDueBefore?: number;
  interestDiscountApplied?: number;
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
  originalInterestDue?: number;
  interestDiscountAmount?: number;
  totalDue: number;
  endingBalance: number;
  status: 'paid' | 'partial' | 'pending' | 'overdue';
  paidAmount?: number;
  paidPrincipal?: number;
  paidInterest?: number;
  lateFeePaid?: number;
  lateFeeDiscountAmount?: number;
  paidAt?: string;
  partialPayments?: PartialPaymentRecord[];
}

export interface LoanContract {
  id: string;
  internalId?: string;
  firestoreDocId?: string;
  isArchived?: boolean;
  archivedAt?: string;
  recycledToInternalId?: string;
  customerName: string;
  customerPhone: string;
  customerPhoto?: string;
  villageDistrict: string;
  purpose: string;
  currency?: CurrencyCode;
  principalAmount: number;
  monthlyInterestRate: number; // % per month (or total contract % when interestRateBasis === 'total_contract')
  interestRateBasis?: InterestRateBasis;
  termCount: number; // number of installments
  interestMethod: InterestMethod;
  frequency: PaymentFrequency;
  customIntervalDays?: number;
  firstInstallmentDays?: number;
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
  interestDiscountEnabled?: boolean;
  interestDiscountMode?: InterestDiscountMode;
  interestDiscountValue?: number;
  originalTotalInterest?: number;
  interestDiscountAmount?: number;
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
  rolloverMode?: RolloverMode;
  rolloverRound?: number;
  rootContractId?: string;
  renewedFromInternalId?: string;
  renewedFromContractId?: string;
  renewedToInternalId?: string;
  renewedToContractId?: string;
  isRolledOver?: boolean;
  rolledOverAt?: string;
  carriedPrincipalFromPrevious?: number;
  topUpAmount?: number;
  renewHistory?: RenewHistoryEntry[];
}

export interface CapitalSettings {
  id: 'capital';
  capitalByCurrency: Record<CurrencyCode, number>;
  actualBalanceByCurrency?: Partial<Record<CurrencyCode, number>>;
  updatedAt?: string;
  updatedBy?: string;
}

export interface CapitalReconciliationSummary {
  currency: CurrencyCode;
  initialCapital: number;
  totalDisbursed: number;
  totalPrincipalCollected: number;
  totalInterestCollected: number;
  totalLateFeeCollected: number;
  totalCollected: number;
  expectedBalance: number;
  totalOperatingExpenses: number;
  carryForwardAdjustment: number;
  carryForwardYear: number | null;
  accountCashBalance: number;
  actualBalance: number | null;
  discrepancy: number | null;
  contractCount: number;
  activePrincipalOutstanding: number;
}

export interface EarlyPayoffCalculation {
  remainingPrincipal: number;
  originalRemainingInterest: number;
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
  | 'REVERT_PAYMENT'
  | 'EARLY_PAYOFF'
  | 'ROLLOVER_LOAN'
  | 'EDIT_LOAN'
  | 'UPDATE_CAPITAL'
  | 'UPDATE_OPERATING_EXPENSE'
  | 'UPDATE_PNL_CARRY_FORWARD'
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
  firestoreDocId?: string;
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
  receiptNo?: string;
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
  originalInterest?: number;
  interestDiscount?: number;
  lateFeePaid?: number;
  originalLateFee?: number;
  lateFeeDiscount?: number;
  rebateGiven?: number;
  totalPaid: number;
  remainingPrincipalAfter: number;
  remainingInterestAfter?: number;
  remainingTotalAfter?: number;
  remainingInstallmentBalanceAfter?: number;
  isPartialPayment?: boolean;
  isBulkPayment?: boolean;
  bulkInstallments?: number[];
  loanDocKey?: string;
  excessAppliedNote?: string;
  channel: PaymentChannel;
  officerName: string;
  isEarlyPayoff: boolean;
  isOfflinePending: boolean;
}

export interface OfflineQueueItem {
  id: string;
  workspaceId?: string;
  queuedAt: string;
  type:
    | 'PAYMENT'
    | 'BULK_PAYMENT'
    | 'REVERT_PAYMENT'
    | 'EARLY_PAYOFF'
    | 'ROLLOVER_LOAN'
    | 'NEW_LOAN'
    | 'RESET_DATA'
    | 'EDIT_LOAN'
    | 'DELETE_LOAN'
    | 'SOFT_DELETE_LOAN'
    | 'RESTORE_LOAN'
    | 'PERMANENT_DELETE_LOAN'
    | 'EDIT_AUDIT'
    | 'DELETE_AUDIT'
    | 'UPDATE_CAPITAL'
    | 'UPDATE_OPERATING_EXPENSE'
    | 'UPDATE_PNL_CARRY_FORWARD';
  loanId: string;
  customerName: string;
  amount: number;
  currency?: CurrencyCode;
  description: string;
  payload: {
    installmentNo?: number;
    installmentNos?: number[];
    receiptNo?: string;
    channel?: PaymentChannel;
    paymentAmount?: number;
    interestDiscount?: number;
    lateFeeDiscount?: number;
    interestDiscountMode?: InterestDiscountMode;
    interestDiscountValue?: number;
    overpaymentRule?: OverpaymentRule;
    receipt?: PaymentReceipt;
    newLoan?: LoanContract;
    closedOldLoan?: LoanContract;
    auditEntry?: AuditEntry;
    resetScope?: ResetDataScope;
    capitalSettings?: CapitalSettings;
    operatingExpense?: OperatingExpenseRecord;
    pnlCarryForward?: PnLCarryForwardRecord;
    deleteCarryForwardKey?: string;
    verifiedMethod: 'PIN' | 'BIOMETRIC' | 'SYSTEM';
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

export interface OperatingExpenseRecord {
  id: string; // YYYY-MM e.g. 2026-12
  periodKey: string; // YYYY-MM
  amountsByCurrency: Partial<Record<CurrencyCode, number>>;
  note?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export type PnLCarryForwardSource = 'manual' | 'auto' | 'none';

export interface PnLCarryForwardRecord {
  id: string; // YYYY_CURRENCY e.g. 2026_LAK
  year: number;
  currency: CurrencyCode;
  openingBalance: number; // May be positive, zero, or negative
  note?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export type PnLPeriodMode = 'monthly' | 'yearly';

export interface ProfitAndLossBreakdown {
  periodKey: string; // YYYY-MM or YYYY
  periodLabel: string;
  monthNumber?: number; // 1..12
  currency: CurrencyCode;
  interestCollected: number;
  penaltyCollected: number;
  totalIncome: number;
  badDebtLoss: number;
  provisionImpact: number;
  operatingExpenses: number;
  operatingExpenseNote?: string;
  totalExpenses: number;
  netProfitLoss: number;
  openingBalance: number;
  cumulativeNet: number;
  previousNetProfitLoss: number | null;
  previousChangePct: number | null;
  hasPreviousData: boolean;
}

export interface ProfitAndLossReport {
  mode: PnLPeriodMode;
  year: number;
  month: number;
  currency: CurrencyCode;
  carryForwardKey: string;
  openingCarryForward: number;
  carryForwardSource: PnLCarryForwardSource;
  carryForwardNote?: string;
  current: ProfitAndLossBreakdown;
  monthlyRows: ProfitAndLossBreakdown[];
  yearlyTotals: ProfitAndLossBreakdown;
}
