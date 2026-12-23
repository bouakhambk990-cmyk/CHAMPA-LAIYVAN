import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  BarChart3,
  Bell,
  Calculator,
  Cloud,
  CloudOff,
  FileText,
  Fingerprint,
  LayoutDashboard,
  Lock,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AuditAndSyncView } from './components/AuditAndSyncView';
import { BulkPaymentModal } from './components/BulkPaymentModal';
import { ChampaLogo } from './components/ChampaLogo';
import { CollectPaymentModal } from './components/CollectPaymentModal';
import { DashboardView } from './components/DashboardView';
import {
  DeleteConfirmationModal,
  DeleteConfirmationTarget,
} from './components/DeleteConfirmationModal';
import { DigitalReceiptModal } from './components/DigitalReceiptModal';
import { EarlyPayoffDiscountConfig, EarlyPayoffModal } from './components/EarlyPayoffModal';
import { EditLoanModal } from './components/EditLoanModal';
import { EditAuditModal, EditInstallmentModal } from './components/EditPaymentHistoryModal';
import { LoanContractPrintModal } from './components/LoanContractPrintModal';
import { LoanDetailDrawer } from './components/LoanDetailDrawer';
import { LoanSimulatorView } from './components/LoanSimulatorView';
import { NotificationsView } from './components/NotificationsView';
import { PinVerificationModal } from './components/PinVerificationModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReportsView } from './components/ReportsView';
import { ResetDataModal } from './components/ResetDataModal';
import { RolloverLoanModal, RolloverSubmitPayload } from './components/RolloverLoanModal';
import { TactileIconBadge } from './components/TactileIconBadge';
import { TrashView } from './components/TrashView';
import {
  createInitialAuditLog,
  createInitialLoans,
  SEED_AUDIT_IDS,
  SEED_LOAN_IDS,
} from './data/seedData';
import { auth, googleProvider } from './firebase';
import {
  addWorkspaceMember,
  archiveCloudLoan,
  checkUserHasWorkspaceAccess,
  claimWorkspaceMembershipOnSignIn,
  commitCloudLoanPaymentAtomic,
  createCloudAuditEntry,
  createCloudLoan,
  deleteCloudAuditEntry,
  deleteCloudLoanWithRelatedData,
  ensureWorkspace,
  extractWorkspaceIdFromInput,
  migrateCloudLegacyLoanIds,
  removeWorkspaceMember,
  resetCloudWorkspaceData,
  resolveWorkspaceJoinTarget,
  restoreCloudLoan,
  revertCloudLoanPaymentAtomic,
  rolloverCloudLoan,
  deleteWorkspacePnLCarryForward,
  saveWorkspaceCapitalSettings,
  saveWorkspaceOperatingExpense,
  saveWorkspacePnLCarryForward,
  SHARED_TEAM_WORKSPACE_ID,
  softDeleteCloudLoan,
  subscribeMyAssignedWorkspaces,
  subscribeMyMembershipRole,
  subscribeWorkspaceAuditLogs,
  subscribeWorkspaceCapitalSettings,
  subscribeWorkspaceLoans,
  subscribeWorkspaceMembers,
  subscribeWorkspaceMeta,
  subscribeWorkspaceOperatingExpenses,
  subscribeWorkspacePnLCarryForwards,
  syncExistingWorkspaceMembersAccess,
  updateCloudAuditEntry,
  updateCloudLoan,
  updateWorkspaceMemberRole,
  uploadLocalPortfolioToCloud,
} from './services/firestoreSync';
import {
  AssignedWorkspaceSummary,
  AuditEntry,
  CapitalSettings,
  CurrencyCode,
  InstallmentRow,
  LoanContract,
  OfflineQueueItem,
  OperatingExpenseRecord,
  OverpaymentRule,
  PaymentChannel,
  PaymentReceipt,
  PnLCarryForwardRecord,
  ResetDataScope,
  StaffOfficer,
  WorkspaceMember,
  WorkspaceMemberRole,
  WorkspaceMeta,
} from './types/loan';
import {
  applyBulkLoanPayment,
  applyLoanPayment,
  buildRolloverContracts,
  BulkOverpaymentMode,
  calculateEarlyPayoff,
  computeTrashExpiryIso,
  CURRENCY_CONFIG,
  deriveLoanStatus,
  extractLoanPaymentBatches,
  formatCarryForwardKey,
  formatCurrency,
  formatDateTimeLao,
  getLoanDocKey,
  getLoanRemainingTotals,
  getLoanTotalPaidInterest,
  getLoanTotalPaidLateFee,
  getLoanTotalPaidPrincipal,
  getNextUnpaidInstallment,
  getRateBasisDisplayText,
  getRowPaidBaseTotal,
  getRowPaidInterest,
  getRowRemainingDue,
  getRowRemainingInterest,
  getRowRemainingPrincipal,
  getTodayIso,
  hasLegacyLoanPrefix,
  isTrashItemExpired,
  migrateLocalPortfolioIds,
  resolveCurrency,
  revertPaymentByReceiptNo,
} from './utils/loanMath';

type ActiveTab =
  | 'dashboard'
  | 'contracts'
  | 'simulator'
  | 'reports'
  | 'notifications'
  | 'trash'
  | 'audit';

interface PendingPinAction {
  type: 'PAYMENT' | 'BULK_PAYMENT' | 'EARLY_PAYOFF' | 'RESET_DATA' | 'DELETE_CONFIRM';
  loan?: LoanContract;
  installmentNo?: number;
  installmentNos?: number[];
  includeLateFees?: boolean;
  bulkOverpaymentMode?: BulkOverpaymentMode;
  channel?: PaymentChannel;
  amount: number;
  currency?: CurrencyCode;
  lateFee?: number;
  interestDiscount?: number;
  lateFeeDiscount?: number;
  earlyPayoffDiscount?: EarlyPayoffDiscountConfig;
  overpaymentRule?: OverpaymentRule;
  resetScope?: ResetDataScope;
  deleteTitle?: string;
  deleteSubtitle?: string;
  deleteSummary?: string;
  onVerifiedDelete?: (method: 'PIN' | 'BIOMETRIC') => Promise<void> | void;
}

const STORAGE_KEYS = {
  loans: 'champa_laiyvan_loans_v1',
  audit: 'champa_laiyvan_audit_v1',
  queue: 'champa_laiyvan_offline_queue_v1',
  workspaceId: 'champa_laiyvan_workspace_v1',
  localWorkspaceId: 'champa_laiyvan_local_ws_v1',
  manualWorkspacePrefix: 'champa_laiyvan_manual_ws_v1_',
  poolOverridePrefix: 'champa_laiyvan_pool_override_v2_',
  capital: 'champa_laiyvan_capital_v1',
  operatingExpenses: 'champa_laiyvan_operating_expenses_v1',
  pnlCarryForwards: 'champa_laiyvan_pnl_carry_forwards_v1',
  devicePinPrefix: 'champa_laiyvan_device_pin_v1_',
};

const DEFAULT_CAPITAL_SETTINGS: CapitalSettings = {
  id: 'capital',
  capitalByCurrency: { LAK: 0, THB: 0, USD: 0 },
  actualBalanceByCurrency: {},
};

function makeUniqueAuditId(suffix?: string): string {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `AUD-${Date.now()}-${rand}${suffix ? `-${suffix}` : ''}`;
}

function readStoredDevicePin(uid?: string | null): string | null {
  try {
    const val = localStorage.getItem(`${STORAGE_KEYS.devicePinPrefix}${uid || 'local'}`);
    return val && /^\d{4}$/.test(val) ? val : null;
  } catch {
    return null;
  }
}

function readManualWorkspaceChoice(uid?: string | null): string | null {
  if (!uid) return null;
  try {
    localStorage.removeItem(`${STORAGE_KEYS.manualWorkspacePrefix}${uid}`);
    const val = localStorage.getItem(`${STORAGE_KEYS.poolOverridePrefix}${uid}`);
    const extracted = val ? extractWorkspaceIdFromInput(val) : null;
    return extracted && extracted !== SHARED_TEAM_WORKSPACE_ID ? extracted : null;
  } catch {
    return null;
  }
}

function writeManualWorkspaceChoice(uid: string | null | undefined, wsId: string | null): void {
  if (!uid) return;
  try {
    localStorage.removeItem(`${STORAGE_KEYS.manualWorkspacePrefix}${uid}`);
    const key = `${STORAGE_KEYS.poolOverridePrefix}${uid}`;
    if (wsId && wsId !== SHARED_TEAM_WORKSPACE_ID) {
      localStorage.setItem(key, wsId);
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore
  }
}

function readStoredLocalWorkspaceId(): string {
  try {
    return localStorage.getItem(STORAGE_KEYS.localWorkspaceId) || '';
  } catch {
    return '';
  }
}

function writeStoredLocalWorkspaceId(wsId: string): void {
  try {
    localStorage.setItem(STORAGE_KEYS.localWorkspaceId, wsId);
  } catch {
    // ignore
  }
}

const SEED_LOAN_ID_SET = new Set(SEED_LOAN_IDS);

function isUnmodifiedSeedPortfolio(items: LoanContract[]): boolean {
  if (items.length === 0) return false;
  return items.every(
    (loan) =>
      SEED_LOAN_ID_SET.has(loan.id) &&
      loan.totalPrincipalPaid === 0 &&
      loan.totalInterestPaid === 0 &&
      (loan.totalLateFeePaid ?? 0) === 0 &&
      !loan.isDeleted &&
      !loan.isArchived
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');

  // Firebase Auth & Cloud Workspace state
  const [authReady, setAuthReady] = useState(false);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [isOfflineMode, setIsOfflineMode] = useState<boolean>(() => !navigator.onLine);
  const [hasUrlWorkspaceParam] = useState<boolean>(() => {
    try {
      const wsParam = new URLSearchParams(window.location.search).get('ws');
      return Boolean(wsParam && extractWorkspaceIdFromInput(wsParam));
    } catch {
      return false;
    }
  });
  const [customWorkspaceId, setCustomWorkspaceId] = useState<string | null>(() => {
    try {
      localStorage.removeItem(STORAGE_KEYS.workspaceId);
      const params = new URLSearchParams(window.location.search);
      const wsParam = params.get('ws');
      const extractedParam = wsParam ? extractWorkspaceIdFromInput(wsParam) : null;
      if (extractedParam && extractedParam !== SHARED_TEAM_WORKSPACE_ID) {
        return extractedParam;
      }
    } catch {
      // ignore
    }
    return null;
  });
  const activeWorkspaceId = useMemo(() => {
    if (!cloudUser) return '';
    return customWorkspaceId || SHARED_TEAM_WORKSPACE_ID;
  }, [cloudUser, customWorkspaceId]);

  const [workspaceMeta, setWorkspaceMeta] = useState<WorkspaceMeta | null>(null);
  const [workspaceMembers, setWorkspaceMembers] = useState<WorkspaceMember[]>([]);
  const [assignedWorkspaces, setAssignedWorkspaces] = useState<AssignedWorkspaceSummary[]>([]);
  const [myMembershipRole, setMyMembershipRole] = useState<WorkspaceMemberRole | null>(null);
  const [myMembershipRoleResolved, setMyMembershipRoleResolved] = useState(false);
  const [updatingMemberId, setUpdatingMemberId] = useState<string | null>(null);
  const [cloudLoans, setCloudLoans] = useState<LoanContract[] | null>(null);
  const [cloudAuditLogs, setCloudAuditLogs] = useState<AuditEntry[] | null>(null);
  const [cloudCapitalSettings, setCloudCapitalSettings] = useState<CapitalSettings | null>(null);
  const [cloudOperatingExpenses, setCloudOperatingExpenses] = useState<Record<string, OperatingExpenseRecord> | null>(null);
  const [cloudPnLCarryForwards, setCloudPnLCarryForwards] = useState<Record<string, PnLCarryForwardRecord> | null>(null);
  const [isCloudBusy, setIsCloudBusy] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [cloudRetryTick, setCloudRetryTick] = useState(0);
  const [devicePin, setDevicePin] = useState<string | null>(() => readStoredDevicePin(null));
  const [isPinSubmitting, setIsPinSubmitting] = useState(false);

  const emailLower = cloudUser?.email?.trim().toLowerCase() ?? '';
  const isSharedTeamWorkspace = Boolean(
    cloudUser && activeWorkspaceId === SHARED_TEAM_WORKSPACE_ID
  );
  const isPersonalWorkspace = Boolean(cloudUser && activeWorkspaceId === `ws_${cloudUser.uid}`);
  const isWorkspaceOwner = Boolean(
    cloudUser && (workspaceMeta?.ownerId === cloudUser.uid || isPersonalWorkspace)
  );
  const isSuperAdmin = emailLower === 'bouakham.bk990@gmail.com';
  const isMembershipPending = Boolean(
    cloudUser &&
      !isOfflineMode &&
      !isSharedTeamWorkspace &&
      !isPersonalWorkspace &&
      !isSuperAdmin &&
      !myMembershipRoleResolved
  );
  const hasWorkspaceAccess = useMemo(() => {
    if (!cloudUser) return true;
    return isSharedTeamWorkspace || isWorkspaceOwner || isSuperAdmin || myMembershipRole !== null;
  }, [cloudUser, isSharedTeamWorkspace, isWorkspaceOwner, isSuperAdmin, myMembershipRole]);
  const isWorkspaceAccessConfirmed =
    !cloudUser ||
    isOfflineMode ||
    isSharedTeamWorkspace ||
    isPersonalWorkspace ||
    isSuperAdmin ||
    hasWorkspaceAccess;

  const currentOfficer: StaffOfficer = useMemo(() => {
    const effectivePin = devicePin ?? '1234';
    if (!cloudUser) {
      return {
        id: 'GUEST',
        name: 'ຜູ້ໃຊ້ທົ່ວໄປ (ຍັງບໍ່ໄດ້ລັອກອິນ)',
        roleCode: 'officer',
        role: 'ພະນັກງານສິນເຊື່ອພາກສະໜາມ',
        branch: 'ສາຂານະຄອນຫຼວງວຽງຈັນ',
        pin: effectivePin,
        isAuthenticated: false,
      };
    }

    const effectiveRole: WorkspaceMemberRole =
      isWorkspaceOwner || isSuperAdmin
        ? 'owner'
        : isSharedTeamWorkspace
          ? myMembershipRole === 'owner' || myMembershipRole === 'manager'
            ? myMembershipRole
            : 'officer'
          : myMembershipRoleResolved
            ? (myMembershipRole ?? 'officer')
            : 'officer';

    const roleCode: StaffOfficer['roleCode'] =
      effectiveRole === 'owner' || effectiveRole === 'manager'
        ? 'manager'
        : effectiveRole === 'reviewer'
          ? 'reviewer'
          : 'officer';

    const roleLabel: StaffOfficer['role'] =
      roleCode === 'manager'
        ? 'ຜູ້ຈັດການສາຂາ'
        : roleCode === 'reviewer'
          ? 'ຜູ້ກວດກາ ແລະ ການເງິນ'
          : 'ພະນັກງານສິນເຊື່ອພາກສະໜາມ';

    return {
      id: cloudUser.uid,
      name: cloudUser.displayName || cloudUser.email || 'ຜູ້ໃຊ້ງານ Google',
      email: cloudUser.email || undefined,
      roleCode,
      role: roleLabel,
      branch: workspaceMeta?.name || 'Shared Team Pool · ຈຳປາ ລາຍວັນ',
      pin: effectivePin,
      isAuthenticated: true,
    };
  }, [
    cloudUser,
    isWorkspaceOwner,
    isSuperAdmin,
    isSharedTeamWorkspace,
    myMembershipRole,
    myMembershipRoleResolved,
    workspaceMeta,
    devicePin,
  ]);

  const auditOfficerName = useMemo(() => {
    if (!cloudUser) return currentOfficer.name;
    const namePart = cloudUser.displayName?.trim() || '';
    const emailPart = cloudUser.email?.trim() || '';
    if (namePart && emailPart && namePart.toLowerCase() !== emailPart.toLowerCase()) {
      return `${namePart} (${emailPart})`.slice(0, 120);
    }
    return (namePart || emailPart || currentOfficer.name).slice(0, 120);
  }, [cloudUser, currentOfficer.name]);

  // Local state (acts as immediate fallback & offline-first cache)
  const [localLoans, setLocalLoans] = useState<LoanContract[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.loans);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage errors
    }
    return createInitialLoans();
  });

  const [localAuditLogs, setLocalAuditLogs] = useState<AuditEntry[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.audit);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return createInitialAuditLog();
  });

  const [offlineQueue, setOfflineQueue] = useState<OfflineQueueItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.queue);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return [];
  });

  const [localCapitalSettings, setLocalCapitalSettings] = useState<CapitalSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.capital);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<CapitalSettings>;
        return {
          id: 'capital',
          capitalByCurrency: {
            LAK: Number(parsed.capitalByCurrency?.LAK ?? 0) || 0,
            THB: Number(parsed.capitalByCurrency?.THB ?? 0) || 0,
            USD: Number(parsed.capitalByCurrency?.USD ?? 0) || 0,
          },
          actualBalanceByCurrency: parsed.actualBalanceByCurrency ?? {},
          updatedAt: parsed.updatedAt,
          updatedBy: parsed.updatedBy,
        };
      }
    } catch {
      // ignore
    }
    return DEFAULT_CAPITAL_SETTINGS;
  });

  const [localOperatingExpenses, setLocalOperatingExpenses] = useState<Record<string, OperatingExpenseRecord>>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.operatingExpenses);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // ignore
    }
    return {};
  });

  const [localPnLCarryForwards, setLocalPnLCarryForwards] = useState<Record<string, PnLCarryForwardRecord>>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.pnlCarryForwards);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // ignore
    }
    return {};
  });

  const [isScreenLocked, setIsScreenLocked] = useState<boolean>(false);
  const [unlockPin, setUnlockPin] = useState<string>('');
  const [unlockError, setUnlockError] = useState<string | null>(null);

  const [inspectedLoanId, setInspectedLoanId] = useState<string | null>(null);
  const [printContractLoan, setPrintContractLoan] = useState<LoanContract | null>(null);
  const [collectLoan, setCollectLoan] = useState<LoanContract | null>(null);
  const [bulkPaymentLoan, setBulkPaymentLoan] = useState<LoanContract | null>(null);
  const [isRevertingPayment, setIsRevertingPayment] = useState<boolean>(false);
  const [earlyPayoffLoan, setEarlyPayoffLoan] = useState<LoanContract | null>(null);
  const [rolloverLoan, setRolloverLoan] = useState<LoanContract | null>(null);
  const [editingLoan, setEditingLoan] = useState<LoanContract | null>(null);
  const [editingAuditEntry, setEditingAuditEntry] = useState<AuditEntry | null>(null);
  const [editingInstallment, setEditingInstallment] = useState<{
    loan: LoanContract;
    row: InstallmentRow;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteConfirmationTarget | null>(null);
  const [isResetModalOpen, setIsResetModalOpen] = useState<boolean>(false);
  const [pendingPinAction, setPendingPinAction] = useState<PendingPinAction | null>(null);
  const [paymentSubmitError, setPaymentSubmitError] = useState<string | null>(null);
  const [pinSubmitError, setPinSubmitError] = useState<string | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<PaymentReceipt | null>(null);
  const [toastNotice, setToastNotice] = useState<{
    message: string;
    tone: 'success' | 'error';
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);

  const [pendingLocalMergeLoans, setPendingLocalMergeLoans] = useState<LoanContract[]>([]);

  const migratedCloudWorkspacesRef = useRef<Set<string>>(new Set());
  const purgedTrashIdsRef = useRef<Set<string>>(new Set());
  const syncedMembersKeyRef = useRef<Set<string>>(new Set());
  const autoSwitchedWorkspaceRef = useRef<string | null>(null);
  const pinSubmitLockRef = useRef<boolean>(false);
  const hasSeenCloudLoansRef = useRef<boolean>(false);
  const hasSeenCloudAuditsRef = useRef<boolean>(false);
  const localLoansRef = useRef<LoanContract[]>(localLoans);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isAdminManager = currentOfficer.roleCode === 'manager';
  const canManagePortfolio = !cloudUser || (isWorkspaceAccessConfirmed && isAdminManager);
  // All signed-in Google users and local users can collect payments, close accounts, and create loans immediately without role/workspace blocks.
  const canCollectPayments = true;

  const isWaitingExternalCloudSync = Boolean(
    cloudUser &&
      !isOfflineMode &&
      !isSharedTeamWorkspace &&
      !isPersonalWorkspace &&
      !isSuperAdmin &&
      (!myMembershipRoleResolved || !hasWorkspaceAccess)
  );

  // Effective displayed data: use live Cloud snapshot when authenticated & synced
  const allLoans = useMemo(() => {
    if (isWaitingExternalCloudSync) {
      return [];
    }
    if (cloudUser && cloudLoans !== null && !isOfflineMode) {
      return cloudLoans;
    }
    return localLoans;
  }, [isWaitingExternalCloudSync, cloudUser, cloudLoans, isOfflineMode, localLoans]);

  const loans = useMemo(() => allLoans.filter((l) => !l.isDeleted), [allLoans]);
  const trashedLoans = useMemo(() => allLoans.filter((l) => l.isDeleted === true), [allLoans]);

  const auditLogs = useMemo(() => {
    if (isWaitingExternalCloudSync) {
      return [];
    }
    if (cloudUser && cloudAuditLogs !== null && !isOfflineMode) {
      return cloudAuditLogs;
    }
    return localAuditLogs;
  }, [isWaitingExternalCloudSync, cloudUser, cloudAuditLogs, isOfflineMode, localAuditLogs]);

  const capitalSettings = useMemo(() => {
    if (isWaitingExternalCloudSync) {
      return DEFAULT_CAPITAL_SETTINGS;
    }
    if (cloudUser && cloudCapitalSettings !== null && !isOfflineMode) {
      return cloudCapitalSettings;
    }
    return localCapitalSettings;
  }, [
    isWaitingExternalCloudSync,
    cloudUser,
    cloudCapitalSettings,
    isOfflineMode,
    localCapitalSettings,
  ]);

  const operatingExpenses = useMemo(() => {
    if (isWaitingExternalCloudSync) {
      return {};
    }
    if (cloudUser && cloudOperatingExpenses !== null && !isOfflineMode) {
      return cloudOperatingExpenses;
    }
    return localOperatingExpenses;
  }, [
    isWaitingExternalCloudSync,
    cloudUser,
    cloudOperatingExpenses,
    isOfflineMode,
    localOperatingExpenses,
  ]);

  const pnlCarryForwards = useMemo(() => {
    if (isWaitingExternalCloudSync) {
      return {};
    }
    if (cloudUser && cloudPnLCarryForwards !== null && !isOfflineMode) {
      return cloudPnLCarryForwards;
    }
    return localPnLCarryForwards;
  }, [
    isWaitingExternalCloudSync,
    cloudUser,
    cloudPnLCarryForwards,
    isOfflineMode,
    localPnLCarryForwards,
  ]);

  const hasLegacyIds = useMemo(
    () => hasLegacyLoanPrefix(allLoans, auditLogs, offlineQueue),
    [allLoans, auditLogs, offlineQueue]
  );

  useEffect(() => {
    localLoansRef.current = localLoans;
  }, [localLoans]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCloudUser(user);
      setAuthReady(true);
      setDevicePin(readStoredDevicePin(user?.uid ?? null));
      autoSwitchedWorkspaceRef.current = null;
      if (!user) {
        setWorkspaceMeta(null);
        setWorkspaceMembers([]);
        setAssignedWorkspaces([]);
        setMyMembershipRole(null);
        setMyMembershipRoleResolved(false);
        setCloudLoans(null);
        setCloudAuditLogs(null);
        setCloudCapitalSettings(null);
        setCloudOperatingExpenses(null);
        setCloudPnLCarryForwards(null);
        setPendingLocalMergeLoans([]);
      } else if (!hasUrlWorkspaceParam) {
        const manualChoice = readManualWorkspaceChoice(user.uid);
        setCustomWorkspaceId(
          manualChoice && manualChoice !== SHARED_TEAM_WORKSPACE_ID ? manualChoice : null
        );
      }
    });
    return unsub;
  }, [hasUrlWorkspaceParam]);

  // Clear stale workspace caches immediately when active user or workspace changes
  useEffect(() => {
    hasSeenCloudLoansRef.current = false;
    hasSeenCloudAuditsRef.current = false;
    setWorkspaceMeta(null);
    setWorkspaceMembers([]);
    setMyMembershipRole(null);
    setMyMembershipRoleResolved(false);
    setCloudLoans(null);
    setCloudAuditLogs(null);
    setCloudCapitalSettings(null);
    setCloudOperatingExpenses(null);
    setCloudPnLCarryForwards(null);
    setCloudError(null);
    setPendingLocalMergeLoans([]);

    if (!cloudUser || !activeWorkspaceId) return;

    const prevLocalWs = readStoredLocalWorkspaceId();
    if (prevLocalWs && prevLocalWs !== 'guest' && prevLocalWs !== activeWorkspaceId) {
      setLocalLoans([]);
      setLocalAuditLogs([]);
      setLocalCapitalSettings(DEFAULT_CAPITAL_SETTINGS);
      setLocalOperatingExpenses({});
      setLocalPnLCarryForwards({});
      writeStoredLocalWorkspaceId(activeWorkspaceId);
    } else if (
      (!prevLocalWs || prevLocalWs === 'guest') &&
      activeWorkspaceId !== `ws_${cloudUser.uid}`
    ) {
      if (isUnmodifiedSeedPortfolio(localLoansRef.current)) {
        setLocalLoans([]);
        setLocalAuditLogs([]);
      }
      writeStoredLocalWorkspaceId(activeWorkspaceId);
    }
  }, [cloudUser, activeWorkspaceId]);

  // Auto-heal raw UID workspace overrides and ensure Shared Team Pool default stays clean
  useEffect(() => {
    if (!authReady || !cloudUser || !customWorkspaceId || isOfflineMode) return;
    if (customWorkspaceId === SHARED_TEAM_WORKSPACE_ID) {
      writeManualWorkspaceChoice(cloudUser.uid, null);
      setCustomWorkspaceId(null);
      return;
    }
    if (customWorkspaceId.startsWith('ws_')) return;

    if (`ws_${customWorkspaceId}` === SHARED_TEAM_WORKSPACE_ID || customWorkspaceId === cloudUser.uid) {
      writeManualWorkspaceChoice(cloudUser.uid, null);
      setCustomWorkspaceId(null);
      return;
    }

    let cancelled = false;
    const candidateWsId = `ws_${customWorkspaceId}`;
    checkUserHasWorkspaceAccess(candidateWsId, {
      uid: cloudUser.uid,
      email: cloudUser.email,
    })
      .then((hasPrefixedAccess) => {
        if (cancelled || !hasPrefixedAccess) return;
        writeManualWorkspaceChoice(cloudUser.uid, candidateWsId);
        setCustomWorkspaceId(candidateWsId);
      })
      .catch(() => {
        // ignore transient errors; fallback effect below will handle unauthorized IDs
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, cloudUser, customWorkspaceId, isOfflineMode]);

  // Subscribe to workspaces assigned to the signed-in user (optional advanced view)
  useEffect(() => {
    if (!authReady || !cloudUser || isOfflineMode) {
      setAssignedWorkspaces([]);
      return;
    }

    const unsub = subscribeMyAssignedWorkspaces(
      cloudUser.uid,
      cloudUser.email,
      (list) => setAssignedWorkspaces(list),
      () => {
        // Ignore transient assignment listener errors
      }
    );
    return unsub;
  }, [authReady, cloudUser, isOfflineMode, cloudRetryTick]);

  // Recover gracefully back to Shared Team Pool if an explicit custom Workspace ID lacks access
  useEffect(() => {
    if (!authReady || !cloudUser || isOfflineMode) return;
    if (isSharedTeamWorkspace) return;

    if (
      myMembershipRoleResolved &&
      !hasWorkspaceAccess &&
      activeWorkspaceId !== `ws_${cloudUser.uid}`
    ) {
      writeManualWorkspaceChoice(cloudUser.uid, null);
      setCustomWorkspaceId(null);
      showToast(
        `ບໍ່ມີສິດໃນ Workspace ${activeWorkspaceId} — ກັບຄືນສູ່ Shared Team Pool ກາງອັດຕະໂນມັດແລ້ວ`
      );
    }
  }, [
    authReady,
    cloudUser,
    isOfflineMode,
    isSharedTeamWorkspace,
    myMembershipRoleResolved,
    hasWorkspaceAccess,
    activeWorkspaceId,
  ]);

  // Step 1 of Workspace connection: ensure personal workspace & listen to meta + membership role
  useEffect(() => {
    if (!authReady || !cloudUser || !activeWorkspaceId || isOfflineMode) return;

    let unsubMeta: (() => void) | undefined;
    let unsubMyRole: (() => void) | undefined;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;

    const initMetaAndRole = async () => {
      try {
        setCloudError(null);
        if (activeWorkspaceId === `ws_${cloudUser.uid}`) {
          try {
            await ensureWorkspace(
              activeWorkspaceId,
              {
                uid: cloudUser.uid,
                displayName: cloudUser.displayName,
                email: cloudUser.email,
              },
              `ຈຳປາ ລາຍວັນ (${cloudUser.displayName || 'ສາຂາຫຼັກ'})`
            );
          } catch (ensureErr) {
            if (cancelled) return;
            const msg = ensureErr instanceof Error ? ensureErr.message : String(ensureErr);
            const lowerMsg = msg.toLowerCase();
            const isTransientOffline =
              lowerMsg.includes('offline') || lowerMsg.includes('unavailable');
            if (!isTransientOffline) {
              throw ensureErr;
            }
            setCloudError('ບໍ່ສາມາດເຊື່ອມຕໍ່ Cloud Firestore ໄດ້ຊົ່ວຄາວ — ກຳລັງໃຊ້ຂໍ້ມູນໃນເຄື່ອງ ແລະ ພະຍາຍາມເຊື່ອມຕໍ່ໃໝ່...');
            if (typeof navigator === 'undefined' || navigator.onLine) {
              retryTimer = setTimeout(() => {
                if (!cancelled) {
                  setCloudRetryTick((t) => t + 1);
                }
              }, 5000);
            }
          }
        }
        if (cancelled) return;

        unsubMeta = subscribeWorkspaceMeta(
          activeWorkspaceId,
          (meta) => {
            setWorkspaceMeta(meta);
            setCloudError(null);
          },
          (err) => {
            if (activeWorkspaceId === `ws_${cloudUser.uid}` || activeWorkspaceId === SHARED_TEAM_WORKSPACE_ID) {
              setCloudError(formatCloudActionError(err, 'ເຊື່ອມຕໍ່ຖານຂໍ້ມູນ Cloud'));
            }
          }
        );

        unsubMyRole = subscribeMyMembershipRole(
          activeWorkspaceId,
          cloudUser.uid,
          cloudUser.email,
          (role, resolved) => {
            setMyMembershipRole(role);
            setMyMembershipRoleResolved(resolved);
          }
        );
      } catch (err) {
        if (!cancelled) {
          setCloudError(formatCloudActionError(err, 'ເຊື່ອມຕໍ່ຖານຂໍ້ມູນ Cloud'));
        }
      }
    };

    initMetaAndRole();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (unsubMeta) unsubMeta();
      if (unsubMyRole) unsubMyRole();
    };
  }, [authReady, cloudUser, activeWorkspaceId, isOfflineMode, cloudRetryTick]);

  // Step 2: once authorized (immediate on Shared Team Pool), claim membership if invited and attach live data listeners
  useEffect(() => {
    if (!authReady || !cloudUser || !activeWorkspaceId || isOfflineMode) return;
    const isImmediatelyAuthorized =
      isSharedTeamWorkspace || isPersonalWorkspace || isSuperAdmin;
    if (!isImmediatelyAuthorized && (!myMembershipRoleResolved || !hasWorkspaceAccess)) {
      return;
    }

    if (!isPersonalWorkspace) {
      void claimWorkspaceMembershipOnSignIn(
        activeWorkspaceId,
        {
          uid: cloudUser.uid,
          email: cloudUser.email,
          displayName: cloudUser.displayName,
        },
        workspaceMeta?.name
      );
    }

    const unsubLoans = subscribeWorkspaceLoans(
      activeWorkspaceId,
      (items) => {
        setCloudLoans(items);
        setCloudError(null);

        const prevLocalWs = readStoredLocalWorkspaceId();
        const queuedLoanIds = new Set(offlineQueue.map((q) => q.loanId));

        if (items.length > 0) {
          hasSeenCloudLoansRef.current = true;
          const cloudKeySet = new Set(items.map((l) => getLoanDocKey(l)));
          const guestOnlyLoans =
            prevLocalWs === '' || prevLocalWs === 'guest'
              ? localLoansRef.current.filter(
                  (l) =>
                    !SEED_LOAN_ID_SET.has(l.id) &&
                    !cloudKeySet.has(getLoanDocKey(l)) &&
                    !queuedLoanIds.has(getLoanDocKey(l)) &&
                    !queuedLoanIds.has(l.id)
                )
              : [];

          if (guestOnlyLoans.length > 0) {
            setPendingLocalMergeLoans(guestOnlyLoans);
          } else {
            setPendingLocalMergeLoans([]);
            setLocalLoans(items);
            writeStoredLocalWorkspaceId(activeWorkspaceId);
          }
        } else if (hasSeenCloudLoansRef.current) {
          setPendingLocalMergeLoans([]);
          setLocalLoans([]);
          writeStoredLocalWorkspaceId(activeWorkspaceId);
        } else if (
          (isSharedTeamWorkspace || !isPersonalWorkspace) &&
          isUnmodifiedSeedPortfolio(localLoansRef.current)
        ) {
          setLocalLoans([]);
          setLocalAuditLogs([]);
          writeStoredLocalWorkspaceId(activeWorkspaceId);
        }
      },
      (err) => setCloudError(formatCloudActionError(err, 'ໂຫຼດຂໍ້ມູນສັນຍາຈາກ Cloud'))
    );

    const unsubAudit = subscribeWorkspaceAuditLogs(
      activeWorkspaceId,
      (entries) => {
        setCloudAuditLogs(entries);
        if (entries.length > 0) {
          hasSeenCloudAuditsRef.current = true;
          setLocalAuditLogs(entries);
        } else if (hasSeenCloudAuditsRef.current) {
          setLocalAuditLogs([]);
        }
      },
      (err) => setCloudError(formatCloudActionError(err, 'ໂຫຼດປະຫວັດຈາກ Cloud'))
    );

    const unsubCapital = subscribeWorkspaceCapitalSettings(
      activeWorkspaceId,
      (settings) => {
        setCloudCapitalSettings(settings);
        if (settings) {
          setLocalCapitalSettings(settings);
        }
      },
      (err) => setCloudError(formatCloudActionError(err, 'ໂຫຼດຍອດເງິນທຶນຈາກ Cloud'))
    );

    const unsubExpenses = subscribeWorkspaceOperatingExpenses(
      activeWorkspaceId,
      (map) => {
        setCloudOperatingExpenses(map);
        if (Object.keys(map).length > 0) {
          setLocalOperatingExpenses(map);
        }
      },
      (err) => setCloudError(formatCloudActionError(err, 'ໂຫຼດຄ່າໃຊ້ຈ່າຍຈາກ Cloud'))
    );

    const unsubCarryForwards = subscribeWorkspacePnLCarryForwards(
      activeWorkspaceId,
      (map) => {
        setCloudPnLCarryForwards(map);
        setLocalPnLCarryForwards(map);
      },
      (err) => setCloudError(formatCloudActionError(err, 'ໂຫຼດຍອດຍົກມາ P&L ຈາກ Cloud'))
    );

    return () => {
      unsubLoans();
      unsubAudit();
      unsubCapital();
      unsubExpenses();
      unsubCarryForwards();
    };
  }, [
    authReady,
    cloudUser,
    activeWorkspaceId,
    isOfflineMode,
    cloudRetryTick,
    isSharedTeamWorkspace,
    isPersonalWorkspace,
    isSuperAdmin,
    myMembershipRoleResolved,
    hasWorkspaceAccess,
    workspaceMeta?.name,
    offlineQueue,
  ]);

  // Subscribe to full workspace members list only when current user is Admin / Manager and online
  useEffect(() => {
    if (
      !authReady ||
      !cloudUser ||
      !activeWorkspaceId ||
      !isAdminManager ||
      !hasWorkspaceAccess ||
      (!isSharedTeamWorkspace && !isPersonalWorkspace && !isSuperAdmin && !myMembershipRoleResolved) ||
      isOfflineMode
    ) {
      setWorkspaceMembers([]);
      return;
    }

    const unsub = subscribeWorkspaceMembers(
      activeWorkspaceId,
      (list) => setWorkspaceMembers(list),
      (err) => setCloudError(formatCloudActionError(err, 'ໂຫຼດລາຍຊື່ສະມາຊິກ'))
    );
    return unsub;
  }, [
    authReady,
    cloudUser,
    activeWorkspaceId,
    isAdminManager,
    hasWorkspaceAccess,
    isSharedTeamWorkspace,
    isPersonalWorkspace,
    isSuperAdmin,
    myMembershipRoleResolved,
    isOfflineMode,
    cloudRetryTick,
  ]);

  // Backfill userInvites/userMemberships access index for pre-existing workspace members
  useEffect(() => {
    if (
      !authReady ||
      !cloudUser ||
      !activeWorkspaceId ||
      !isAdminManager ||
      isOfflineMode ||
      workspaceMembers.length === 0
    ) {
      return;
    }
    const wsName = workspaceMeta?.name || 'ຈຳປາ ລາຍວັນ';
    const sig = `${activeWorkspaceId}|${wsName}|${workspaceMembers
      .map((m) => `${m.id}:${m.role}:${m.email || ''}:${m.uid || ''}:${m.displayName}`)
      .join(',')}`;
    if (syncedMembersKeyRef.current.has(sig)) return;
    syncedMembersKeyRef.current.add(sig);

    syncExistingWorkspaceMembersAccess(activeWorkspaceId, wsName, workspaceMembers).catch(() => {
      // Allow retry if backfill failed due to transient network state
      syncedMembersKeyRef.current.delete(sig);
    });
  }, [
    authReady,
    cloudUser,
    activeWorkspaceId,
    isAdminManager,
    isOfflineMode,
    workspaceMeta?.name,
    workspaceMembers,
  ]);

  useEffect(() => {
    if (
      cloudUser &&
      !isOfflineMode &&
      cloudLoans !== null &&
      cloudLoans.length === 0 &&
      cloudAuditLogs &&
      cloudAuditLogs.length > 0
    ) {
      setLocalLoans([]);
      setPendingLocalMergeLoans([]);
      writeStoredLocalWorkspaceId(activeWorkspaceId);
    }
  }, [cloudUser, activeWorkspaceId, isOfflineMode, cloudLoans, cloudAuditLogs]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.loans, JSON.stringify(localLoans));
    } catch {
      // ignore
    }
  }, [localLoans]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.audit, JSON.stringify(localAuditLogs));
    } catch {
      // ignore
    }
  }, [localAuditLogs]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.queue, JSON.stringify(offlineQueue));
    } catch {
      // ignore
    }
  }, [offlineQueue]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.capital, JSON.stringify(localCapitalSettings));
    } catch {
      // ignore
    }
  }, [localCapitalSettings]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.operatingExpenses,
        JSON.stringify(localOperatingExpenses)
      );
    } catch {
      // ignore
    }
  }, [localOperatingExpenses]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.pnlCarryForwards,
        JSON.stringify(localPnLCarryForwards)
      );
    } catch {
      // ignore
    }
  }, [localPnLCarryForwards]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOfflineMode(false);
      setCloudRetryTick((t) => t + 1);
    };
    const handleOffline = () => setIsOfflineMode(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const showToast = (
    message: string,
    tone: 'success' | 'error' = 'success',
    action?: { label: string; onClick: () => void }
  ) => {
    setToastNotice({
      message,
      tone,
      actionLabel: action?.label,
      onAction: action?.onClick,
    });
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToastNotice(null);
      toastTimerRef.current = null;
    }, action ? 8500 : tone === 'error' ? 6500 : 4500);
  };

  const formatCloudActionError = (err: unknown, actionLabel = 'ດຳເນີນການ'): string => {
    const raw = err instanceof Error ? err.message : String(err);
    let detail = raw;
    let operationType = '';
    let path = '';
    let email = cloudUser?.email || '';
    try {
      const parsed = JSON.parse(raw) as {
        error?: string;
        operationType?: string;
        path?: string;
        authInfo?: { email?: string; userId?: string };
      };
      if (parsed && typeof parsed.error === 'string') {
        detail = parsed.error;
      }
      if (parsed?.operationType) operationType = parsed.operationType;
      if (parsed?.path) path = parsed.path;
      if (parsed?.authInfo?.email) email = parsed.authInfo.email;
    } catch {
      // plain text error
    }
    const lower = detail.toLowerCase();
    const contextParts = [operationType, path].filter(Boolean).join(' @ ');
    const detailSuffix = contextParts ? ` (${contextParts}: ${detail})` : ` (${detail})`;
    if (lower.includes('unauthenticated') || lower.includes('auth/')) {
      return `ບໍ່ສາມາດ${actionLabel}ໄດ້: ກະລຸນາອອກຈາກລະບົບແລ້ວເຂົ້າສູ່ລະບົບດ້ວຍ Google ໃໝ່ອີກຄັ້ງ${detailSuffix}`;
    }
    if (
      lower.includes('offline') ||
      lower.includes('unavailable') ||
      lower.includes('timeout') ||
      lower.includes('network') ||
      lower.includes('failed to fetch')
    ) {
      return `ບໍ່ສາມາດ${actionLabel}ໄດ້: ອິນເຕີເນັດຂັດຂ້ອງ ຫຼື ບໍ່ສາມາດເຊື່ອມຕໍ່ Cloud ໄດ້ໃນຂະນະນີ້ (ສາມາດສະຫຼັບເປັນໂໝດອອບລາຍກ່ອນໄດ້)${detailSuffix}`;
    }
    if (lower.includes('resource-exhausted') || lower.includes('quota')) {
      return `ບໍ່ສາມາດ${actionLabel}ໄດ້: Cloud ມີການໃຊ້ງານເກີນຂີດຈຳກັດຊົ່ວຄາວ — ກະລຸນາລໍຖ້າສັກຄູ່ແລ້ວລອງໃໝ່${detailSuffix}`;
    }
    if (lower.includes('not-found') || lower.includes('no document')) {
      return `ບໍ່ສາມາດ${actionLabel}ໄດ້: ບໍ່ພົບເອກະສານໃນ Cloud${detailSuffix}`;
    }
    if (lower.includes('invalid-argument') || lower.includes('failed-precondition')) {
      return `ບໍ່ສາມາດ${actionLabel}ໄດ້: ຮູບແບບຂໍ້ມູນບໍ່ຄົບຖ້ວນ${detailSuffix}`;
    }
    if (lower.includes('permission') || lower.includes('insufficient')) {
      const accountText = email ? `ບັນຊີ ${email}` : 'ບັນຊີນີ້';
      return `ບໍ່ສາມາດ${actionLabel}ໄດ້: ${accountText} ຕິດສິດການບັນທຶກ Cloud${detailSuffix}`;
    }
    return `ບໍ່ສາມາດ${actionLabel}ໄດ້: ${detail}${contextParts ? ` (${contextParts})` : ''}`;
  };

  const findRelatedAuditEntries = (
    loan: LoanContract,
    sourceLogs: AuditEntry[],
    sourceLoans: LoanContract[]
  ) => {
    const loanDocKey = getLoanDocKey(loan);
    const siblingLoans = sourceLoans.filter(
      (l) => l.id === loan.id && getLoanDocKey(l) !== loanDocKey
    );
    const hasDuplicateDisplayId = siblingLoans.length > 0;
    const loanCreatedMs = Date.parse(loan.createdAt);
    const newerSiblingTimes = siblingLoans
      .map((s) => Date.parse(s.createdAt))
      .filter((t) => Number.isFinite(t) && (!Number.isFinite(loanCreatedMs) || t > loanCreatedMs))
      .sort((a, b) => a - b);
    const upperBoundMs = newerSiblingTimes[0];

    const relatedEntries = sourceLogs.filter((entry) => {
      if (entry.loanId === loanDocKey) return true;
      if (entry.loanId !== loan.id) return false;
      if (!hasDuplicateDisplayId) return true;
      const entryMs = Date.parse(entry.timestamp);
      if (
        Number.isFinite(loanCreatedMs) &&
        Number.isFinite(entryMs) &&
        entryMs >= loanCreatedMs - 5000 &&
        (!upperBoundMs || entryMs < upperBoundMs)
      ) {
        return true;
      }
      return entry.customerName === loan.customerName && !Number.isFinite(entryMs);
    });

    return { hasDuplicateDisplayId, relatedEntries };
  };

  // Automatic local migration from legacy LN- prefix to CP- prefix (preserves all fields & links)
  useEffect(() => {
    if (!hasLegacyLoanPrefix(localLoans, localAuditLogs, offlineQueue)) return;
    const result = migrateLocalPortfolioIds({
      loans: localLoans,
      auditLogs: localAuditLogs,
      offlineQueue,
    });
    if (result.changed) {
      setLocalLoans(result.loans);
      setLocalAuditLogs(result.auditLogs);
      setOfflineQueue(result.offlineQueue);
      if (inspectedLoanId && result.idMap[inspectedLoanId]) {
        setInspectedLoanId(result.idMap[inspectedLoanId]);
      }
    }
  }, [localLoans, localAuditLogs, offlineQueue, inspectedLoanId]);

  // Automatic Cloud Firestore migration from LN- to CP- when Admin/Manager connects
  useEffect(() => {
    if (!cloudUser || !activeWorkspaceId || isOfflineMode || !isAdminManager) return;
    if (cloudLoans === null) return;
    if (migratedCloudWorkspacesRef.current.has(activeWorkspaceId)) return;

    const cloudHasLegacy = hasLegacyLoanPrefix(cloudLoans, cloudAuditLogs ?? [], []);
    if (!cloudHasLegacy) {
      migratedCloudWorkspacesRef.current.add(activeWorkspaceId);
      return;
    }

    migratedCloudWorkspacesRef.current.add(activeWorkspaceId);
    let cancelled = false;

    const runCloudMigration = async () => {
      try {
        setIsCloudBusy(true);
        const res = await migrateCloudLegacyLoanIds(activeWorkspaceId, cloudUser.uid);
        if (!cancelled && (res.migratedLoans > 0 || res.migratedAudits > 0)) {
          const nowIso = new Date().toISOString();
          const auditEntry: AuditEntry = {
            id: `AUD-${Date.now()}`,
            timestamp: nowIso,
            officerId: currentOfficer.id,
            officerName: auditOfficerName,
            officerRole: currentOfficer.role,
            actionType: 'MIGRATE_CONTRACT_IDS',
            loanId: 'SYSTEM-MIGRATE-CP',
            customerName: 'ລະບົບທັງໝົດ',
            summary: `ແປງລະຫັດສັນຍາເກົ່າ LN- ເປັນ CP- ອັດຕະໂນມັດ (${res.migratedLoans} ສັນຍາ, ${res.migratedAudits} ປະຫວັດ)`,
            verifiedMethod: 'SYSTEM',
          };
          await createCloudAuditEntry(activeWorkspaceId, cloudUser.uid, auditEntry);
          showToast(`ແປງລະຫັດສັນຍາ LN- ເປັນ CP- ໃນ Cloud ສຳເລັດ (${res.migratedLoans} ສັນຍາ)`);
        }
      } catch (err) {
        if (!cancelled) {
          setCloudError(err instanceof Error ? err.message : String(err));
        }
      } finally {
        if (!cancelled) setIsCloudBusy(false);
      }
    };

    runCloudMigration();
    return () => {
      cancelled = true;
    };
  }, [
    cloudUser,
    activeWorkspaceId,
    isOfflineMode,
    isAdminManager,
    cloudLoans,
    cloudAuditLogs,
    currentOfficer.id,
    currentOfficer.name,
    currentOfficer.role,
  ]);

  // Automatic 30-day Trash expiration & purge (Local + Cloud + Audit Trail)
  useEffect(() => {
    const expiredLoans = trashedLoans.filter(
      (loan) => isTrashItemExpired(loan) && !purgedTrashIdsRef.current.has(getLoanDocKey(loan))
    );
    if (expiredLoans.length === 0) return;

    const expiredDocKeys = new Set(expiredLoans.map((l) => getLoanDocKey(l)));
    expiredLoans.forEach((l) => purgedTrashIdsRef.current.add(getLoanDocKey(l)));

    const nowIso = new Date().toISOString();
    const purgeAudits: AuditEntry[] = expiredLoans.map((loan, idx) => ({
      id: `AUD-${Date.now()}-PURGE-${idx}`,
      timestamp: nowIso,
      officerId: currentOfficer.id,
      officerName: auditOfficerName,
      officerRole: currentOfficer.role,
      actionType: 'AUTO_PURGE_LOAN',
      loanId: loan.id,
      customerName: loan.customerName,
      summary: `ລຶບສັນຍາ ${loan.id} ຖາວອນອັດຕະໂນມັດຍ້ອນຄົບກຳນົດ 30 ມື້ໃນຖັງຂີ້ເຫຍື້ອ`,
      amount: loan.principalAmount,
      currency: resolveCurrency(loan.currency),
      verifiedMethod: 'SYSTEM',
    }));

    setLocalLoans((prev) => prev.filter((l) => !expiredDocKeys.has(getLoanDocKey(l))));

    if (isOfflineMode) {
      setOfflineQueue((prev) => [
        ...expiredLoans.map((loan, idx) => ({
          id: `OFF-${Date.now()}-PURGE-${idx}`,
          queuedAt: nowIso,
          type: 'PERMANENT_DELETE_LOAN' as const,
          loanId: getLoanDocKey(loan),
          customerName: loan.customerName,
          amount: loan.principalAmount,
          currency: resolveCurrency(loan.currency),
          description: `ລຶບຖາວອນອັດຕະໂນມັດຄົບ 30 ມື້ (${loan.id})`,
          payload: { verifiedMethod: 'PIN' as const },
        })),
        ...prev.filter((q) => !expiredDocKeys.has(q.loanId)),
      ]);
      setLocalAuditLogs((prev) => [...purgeAudits, ...prev]);
    } else {
      setLocalAuditLogs((prev) => [...purgeAudits, ...prev]);
      if (cloudUser && activeWorkspaceId && isAdminManager) {
        (async () => {
          try {
            for (const loan of expiredLoans) {
              await deleteCloudLoanWithRelatedData(activeWorkspaceId, loan);
            }
            for (const audit of purgeAudits) {
              await createCloudAuditEntry(activeWorkspaceId, cloudUser.uid, audit);
            }
          } catch (err) {
            setCloudError(err instanceof Error ? err.message : String(err));
          }
        })();
      }
    }

    showToast(`ລຶບສັນຍາໝົດອາຍຸ 30 ມື້ໃນຖັງຂີ້ເຫຍື້ອຖາວອນ ${expiredLoans.length} ລາຍການແລ້ວ`);
  }, [
    trashedLoans,
    isOfflineMode,
    cloudUser,
    activeWorkspaceId,
    isAdminManager,
    currentOfficer.id,
    currentOfficer.name,
    currentOfficer.role,
  ]);

  const handleSignInGoogle = async () => {
    try {
      setCloudError(null);
      await signInWithPopup(auth, googleProvider);
      showToast('ເຊື່ອມຕໍ່ບັນຊີ Google Cloud ສຳເລັດ — ຂໍ້ມູນພ້ອມຊິ້ງຫຼາຍເຄື່ອງແລ້ວ');
    } catch (err) {
      const msg = formatCloudActionError(err, 'ເຂົ້າສູ່ລະບົບ Google');
      setCloudError(msg);
      showToast(msg, 'error');
    }
  };

  const handleSignOutGoogle = async () => {
    await signOut(auth);
    showToast('ອອກຈາກການເຊື່ອມຕໍ່ Cloud ແລ້ວ');
  };

  const realLocalLoans = useMemo(() => {
    if (isUnmodifiedSeedPortfolio(localLoans)) return [];
    return localLoans.filter(
      (l) =>
        !SEED_LOAN_ID_SET.has(l.id) ||
        l.totalPrincipalPaid > 0 ||
        l.totalInterestPaid > 0 ||
        (l.totalLateFeePaid ?? 0) > 0 ||
        Boolean(l.isDeleted) ||
        Boolean(l.isArchived)
    );
  }, [localLoans]);

  const handleUploadLocalToCloud = async () => {
    if (!cloudUser || !activeWorkspaceId) return;
    if (!canCollectPayments) {
      showToast('ກະລຸນາເຂົ້າສູ່ລະບົບດ້ວຍ Google ກ່ອນອັບໂຫຼດຂໍ້ມູນຂຶ້ນ Cloud', 'error');
      return;
    }
    const sourceLoans = pendingLocalMergeLoans.length > 0 ? pendingLocalMergeLoans : realLocalLoans;
    if (sourceLoans.length === 0) {
      showToast(
        'ບໍ່ພົບຂໍ້ມູນສັນຍາຈິງໃນເຄື່ອງທີ່ຕ້ອງອັບໂຫຼດ (ຂ້າມຂໍ້ມູນຕົວຢ່າງ ແລະ ຂໍ້ມູນວ່າງເພື່ອຄວາມປອດໄພ)',
        'error'
      );
      return;
    }
    const seedAuditSet = new Set(SEED_AUDIT_IDS);
    const realLocalAudits = localAuditLogs.filter((entry) => !seedAuditSet.has(entry.id));

    setIsCloudBusy(true);
    try {
      setCloudError(null);
      const res = await uploadLocalPortfolioToCloud(
        activeWorkspaceId,
        cloudUser.uid,
        sourceLoans,
        realLocalAudits,
        'merge_missing'
      );
      setPendingLocalMergeLoans([]);
      writeStoredLocalWorkspaceId(activeWorkspaceId);
      const summaryParts = [`ອັບໂຫຼດ ${res.uploadedLoans} ສັນຍາໃໝ່ຂຶ້ນ Cloud ສຳເລັດ`];
      if (res.skippedExistingLoans > 0) {
        summaryParts.push(`ຂ້າມ ${res.skippedExistingLoans} ສັນຍາທີ່ມີໃນ Cloud ແລ້ວ (ບໍ່ທັບຂໍ້ມູນເດີມ)`);
      }
      showToast(summaryParts.join(' · '));
    } catch (err) {
      const msg = formatCloudActionError(err, 'ອັບໂຫຼດຂໍ້ມູນຂຶ້ນ Cloud');
      setCloudError(msg);
      showToast(msg, 'error');
    } finally {
      setIsCloudBusy(false);
    }
  };

  const handleUseCloudDataOnly = () => {
    if (!cloudUser || !activeWorkspaceId) return;
    setPendingLocalMergeLoans([]);
    setLocalLoans(cloudLoans ?? []);
    if (cloudAuditLogs) {
      setLocalAuditLogs(cloudAuditLogs);
    }
    writeStoredLocalWorkspaceId(activeWorkspaceId);
    showToast('ໃຊ້ຂໍ້ມູນຫຼ້າສຸດຈາກ Cloud ຢ່າງດຽວແລ້ວ');
  };

  const handleJoinWorkspace = async (targetWorkspaceId: string) => {
    let resolvedId: string;
    let normalizedFromRawUid = false;

    if (cloudUser && !isOfflineMode) {
      const resolved = await resolveWorkspaceJoinTarget(targetWorkspaceId, {
        uid: cloudUser.uid,
        email: cloudUser.email,
      });
      resolvedId = resolved.workspaceId;
      normalizedFromRawUid = resolved.normalizedFromRawUid;
    } else {
      const cleanId = extractWorkspaceIdFromInput(targetWorkspaceId);
      if (!cleanId) {
        const msg = 'Workspace ID ຫຼື ລິ້ງເຊີນບໍ່ຖືກຕ້ອງ';
        showToast(msg, 'error');
        throw new Error(msg);
      }
      resolvedId = cleanId;
    }

    const nextOverride = resolvedId === SHARED_TEAM_WORKSPACE_ID ? null : resolvedId;
    if (cloudUser) {
      writeManualWorkspaceChoice(cloudUser.uid, nextOverride);
    }
    setCustomWorkspaceId(nextOverride);
    try {
      localStorage.removeItem(STORAGE_KEYS.workspaceId);
    } catch {
      // ignore
    }
    showToast(
      resolvedId === SHARED_TEAM_WORKSPACE_ID
        ? 'ເຊື່ອມຕໍ່ Shared Team Pool ກາງສຳເລັດແລ້ວ'
        : normalizedFromRawUid
          ? `ເຊື່ອມຕໍ່ Workspace ${resolvedId} ສຳເລັດແລ້ວ`
          : `ປ່ຽນໄປໃຊ້ Workspace ${resolvedId} ແລ້ວ`
    );
  };

  const handleAddMember = async (params: {
    displayName: string;
    identifier: string;
    role: 'manager' | 'reviewer' | 'officer';
  }) => {
    if (!activeWorkspaceId || !isAdminManager) {
      throw new Error('ສະເພາະ Admin ຜູ້ຈັດການເທົ່ານັ້ນທີ່ສາມາດເພີ່ມຜູ້ໃຊ້ງານໄດ້');
    }
    try {
      await addWorkspaceMember(activeWorkspaceId, {
        ...params,
        workspaceName: workspaceMeta?.name,
      });
      showToast(`ເພີ່ມຜູ້ໃຊ້ "${params.displayName}" ແລະ ຊິ້ງສິດທັນທີແລ້ວ`);
    } catch (err) {
      const msg = formatCloudActionError(err, 'ເພີ່ມຜູ້ໃຊ້ງານ');
      setCloudError(msg);
      showToast(msg, 'error');
      throw err instanceof Error ? err : new Error(msg);
    }
  };

  const handleUpdateMemberRole = async (
    member: WorkspaceMember,
    nextRole: 'manager' | 'reviewer' | 'officer'
  ) => {
    if (!activeWorkspaceId || !isAdminManager) return;
    setUpdatingMemberId(member.id);
    try {
      await updateWorkspaceMemberRole(activeWorkspaceId, member, nextRole, workspaceMeta?.name);
      const roleLabel =
        nextRole === 'manager'
          ? 'Admin ຜູ້ຈັດການ'
          : nextRole === 'reviewer'
            ? 'ຜູ້ກວດກາ ແລະ ການເງິນ'
            : 'ພະນັກງານພາກສະໜາມ';
      showToast(`ອັບເດດສິດຂອງ ${member.displayName} ເປັນ "${roleLabel}" ແລ້ວ — ມີຜົນທັນທີ`);
    } catch (err) {
      const msg = formatCloudActionError(err, 'ອັບເດດສິດຜູ້ໃຊ້');
      setCloudError(msg);
      showToast(msg, 'error');
    } finally {
      setUpdatingMemberId(null);
    }
  };

  const handleDeleteMember = (member: WorkspaceMember) => {
    if (!activeWorkspaceId || !isAdminManager || member.role === 'owner') return;
    setDeleteTarget({
      title: 'ຢືນຢັນການລຶບບັນຊີຜູ້ໃຊ້',
      itemCode: member.email || member.uid || member.id,
      itemName: member.displayName,
      description: `ທ່ານຕ້ອງການລຶບບັນຊີຜູ້ໃຊ້ "${member.displayName}" ອອກຈາກ Workspace ນີ້ແທ້ບໍ່?`,
      warningText: 'ການລຶບນີ້ບໍ່ສາມາດກູ້ຄືນໄດ້',
      confirmButtonLabel: 'ຢືນຢັນການລຶບ',
      isSoftDelete: false,
      onConfirm: async (verifiedMethod) => {
        setDeleteTarget(null);
        const nowIso = new Date().toISOString();
        try {
          await removeWorkspaceMember(activeWorkspaceId, member);
          const auditEntry: AuditEntry = {
            id: makeUniqueAuditId(),
            timestamp: nowIso,
            officerId: currentOfficer.id,
            officerName: auditOfficerName,
            officerRole: currentOfficer.role,
            actionType: 'DELETE_MEMBER',
            loanId: member.id,
            customerName: member.displayName,
            summary: `ລຶບບັນຊີຜູ້ໃຊ້ "${member.displayName}" (${member.email || member.uid || member.id}) ອອກຈາກລະບົບ`,
            verifiedMethod,
          };
          setLocalAuditLogs((prev) => [auditEntry, ...prev]);
          if (cloudUser && activeWorkspaceId) {
            await createCloudAuditEntry(activeWorkspaceId, cloudUser.uid, auditEntry);
          }
          showToast(`ລຶບຜູ້ໃຊ້ "${member.displayName}" ແລ້ວ`);
        } catch (err) {
          const msg = formatCloudActionError(err, 'ລຶບບັນຊີຜູ້ໃຊ້');
          setCloudError(msg);
          showToast(msg, 'error');
        }
      },
    });
  };

  const handleMigrateLegacyIds = async () => {
    if (!isAdminManager) return;
    const localRes = migrateLocalPortfolioIds({
      loans: localLoans,
      auditLogs: localAuditLogs,
      offlineQueue,
    });
    if (localRes.changed) {
      setLocalLoans(localRes.loans);
      setLocalAuditLogs(localRes.auditLogs);
      setOfflineQueue(localRes.offlineQueue);
    }

    if (cloudUser && activeWorkspaceId && !isOfflineMode) {
      setIsCloudBusy(true);
      try {
        const cloudRes = await migrateCloudLegacyLoanIds(activeWorkspaceId, cloudUser.uid);
        const nowIso = new Date().toISOString();
        const auditEntry: AuditEntry = {
          id: makeUniqueAuditId(),
          timestamp: nowIso,
          officerId: currentOfficer.id,
          officerName: auditOfficerName,
          officerRole: currentOfficer.role,
          actionType: 'MIGRATE_CONTRACT_IDS',
          loanId: 'SYSTEM-MIGRATE-CP',
          customerName: 'ລະບົບທັງໝົດ',
          summary: `ແປງລະຫັດສັນຍາເກົ່າ LN- ເປັນ CP- (${cloudRes.migratedLoans} ສັນຍາ, ${cloudRes.migratedAudits} ປະຫວັດ)`,
          verifiedMethod: 'SYSTEM',
        };
        setLocalAuditLogs((prev) => [auditEntry, ...prev]);
        await createCloudAuditEntry(activeWorkspaceId, cloudUser.uid, auditEntry);
        showToast(`ແປງລະຫັດ LN- ເປັນ CP- ສຳເລັດແລ້ວ (${cloudRes.migratedLoans} ສັນຍາ)`);
      } catch (err) {
        const msg = formatCloudActionError(err, 'ແປງລະຫັດສັນຍາ');
        setCloudError(msg);
        showToast(msg, 'error');
      } finally {
        setIsCloudBusy(false);
      }
    } else {
      showToast('ແປງລະຫັດສັນຍາ LN- ເປັນ CP- ໃນເຄື່ອງສຳເລັດແລ້ວ');
    }
  };

  const inspectedLoan = useMemo(
    () => loans.find((l) => getLoanDocKey(l) === inspectedLoanId) ?? null,
    [loans, inspectedLoanId]
  );

  const dueNotificationCount = useMemo(() => {
    const todayIso = getTodayIso();
    return loans
      .filter((l) => l.status === 'due_soon' || l.status === 'overdue' || l.status === 'npl')
      .filter((l) => {
        const next = getNextUnpaidInstallment(l);
        if (!next) return false;
        return next.dueDate <= todayIso || l.status === 'due_soon';
      }).length;
  }, [loans]);

  const handleUpdateCapitalSettings = async (params: {
    currency: CurrencyCode;
    newCapital: number;
    note?: string;
  }) => {
    const nowIso = new Date().toISOString();
    const { currency, newCapital, note } = params;
    const oldCapital = capitalSettings.capitalByCurrency[currency] ?? 0;

    const nextSettings: CapitalSettings = {
      id: 'capital',
      capitalByCurrency: {
        ...capitalSettings.capitalByCurrency,
        [currency]: newCapital,
      },
      actualBalanceByCurrency: capitalSettings.actualBalanceByCurrency ?? {},
      updatedAt: nowIso,
      updatedBy: currentOfficer.name,
    };

    const noteSuffix = note ? ` · ໝາຍເຫດ: ${note}` : '';
    const auditEntry: AuditEntry = {
      id: `AUD-${Date.now()}`,
      timestamp: nowIso,
      officerId: currentOfficer.id,
      officerName: auditOfficerName,
      officerRole: currentOfficer.role,
      actionType: 'UPDATE_CAPITAL',
      loanId: 'CAPITAL-BALANCE',
      customerName: `ເງິນທຶນຕັ້ງຕົ້ນ (${CURRENCY_CONFIG[currency].label})`,
      summary: `ແກ້ໄຂເງິນທຶນຕັ້ງຕົ້ນ ${currency}: ${formatCurrency(oldCapital, currency)} → ${formatCurrency(newCapital, currency)}${noteSuffix}`,
      amount: newCapital,
      currency,
      verifiedMethod: 'SYSTEM',
    };

    setLocalCapitalSettings(nextSettings);

    if (isOfflineMode) {
      if (!cloudUser) writeStoredLocalWorkspaceId('guest');
      setOfflineQueue((prev) => [
        {
          id: `OFF-${Date.now()}`,
          ...(activeWorkspaceId ? { workspaceId: activeWorkspaceId } : {}),
          queuedAt: nowIso,
          type: 'UPDATE_CAPITAL',
          loanId: 'CAPITAL-BALANCE',
          customerName: `ເງິນທຶນຕັ້ງຕົ້ນ (${currency})`,
          amount: newCapital,
          currency,
          description: `ແກ້ໄຂເງິນທຶນ ${formatCurrency(oldCapital, currency)} → ${formatCurrency(newCapital, currency)}`,
          payload: { capitalSettings: nextSettings, verifiedMethod: 'PIN' },
        },
        ...prev,
      ]);
      setLocalAuditLogs((prev) => [auditEntry, ...prev]);
      showToast(`ບັນທຶກຍອດເງິນທຶນຕັ້ງຕົ້ນ (${currency}) ໄວ້ໃນຄິວອອບລາຍແລ້ວ`);
      return;
    }

    setLocalAuditLogs((prev) => [auditEntry, ...prev]);
    if (cloudUser && activeWorkspaceId && isAdminManager) {
      try {
        await saveWorkspaceCapitalSettings(
          activeWorkspaceId,
          cloudUser.uid,
          nextSettings,
          currentOfficer.name
        );
        await createCloudAuditEntry(activeWorkspaceId, cloudUser.uid, auditEntry);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        setCloudError(message);
        throw new Error(message);
      }
    }

    showToast(
      `ອັບເດດເງິນທຶນຕັ້ງຕົ້ນ ${currency}: ${formatCurrency(newCapital, currency)} ແລ້ວ`
    );
  };

  const handleUpdateActualBalance = async (
    currency: CurrencyCode,
    actualAmount: number | null
  ) => {
    const nowIso = new Date().toISOString();
    const nextActualMap = { ...(capitalSettings.actualBalanceByCurrency ?? {}) };
    if (actualAmount === null) {
      delete nextActualMap[currency];
    } else {
      nextActualMap[currency] = actualAmount;
    }

    const nextSettings: CapitalSettings = {
      id: 'capital',
      capitalByCurrency: { ...capitalSettings.capitalByCurrency },
      actualBalanceByCurrency: nextActualMap,
      updatedAt: nowIso,
      updatedBy: currentOfficer.name,
    };

    setLocalCapitalSettings(nextSettings);

    if (isOfflineMode) {
      setOfflineQueue((prev) => [
        {
          id: `OFF-${Date.now()}`,
          ...(activeWorkspaceId ? { workspaceId: activeWorkspaceId } : {}),
          queuedAt: nowIso,
          type: 'UPDATE_CAPITAL',
          loanId: 'CAPITAL-CHECK',
          customerName: `ກວດທຽບຍອດບັນຊີ (${currency})`,
          amount: actualAmount ?? 0,
          currency,
          description:
            actualAmount === null
              ? `ລ້າງຍອດກວດທຽບ (${currency})`
              : `ບັນທຶກຍອດຕົວຈິງ ${formatCurrency(actualAmount, currency)}`,
          payload: { capitalSettings: nextSettings, verifiedMethod: 'PIN' },
        },
        ...prev,
      ]);
      showToast('ບັນທຶກຍອດກວດທຽບໄວ້ໃນຄິວອອບລາຍແລ້ວ');
      return;
    }

    if (cloudUser && activeWorkspaceId && isAdminManager) {
      try {
        await saveWorkspaceCapitalSettings(
          activeWorkspaceId,
          cloudUser.uid,
          nextSettings,
          currentOfficer.name
        );
      } catch (err) {
        const msg = formatCloudActionError(err, 'ບັນທຶກຍອດກວດທຽບ');
        setCloudError(msg);
        showToast(msg, 'error');
        return;
      }
    }

    showToast(
      actualAmount === null
        ? `ລ້າງຍອດກວດທຽບ (${currency}) ແລ້ວ`
        : `ບັນທຶກຍອດຕົວຈິງ ${formatCurrency(actualAmount, currency)} ເພື່ອກວດທຽບແລ້ວ`
    );
  };

  const handleSaveOperatingExpense = async (params: {
    periodKey: string;
    currency: CurrencyCode;
    amount: number;
    note?: string;
  }) => {
    const nowIso = new Date().toISOString();
    const { periodKey, currency, amount, note } = params;
    const prevRecord = operatingExpenses[periodKey];
    const cleanAmount = Math.max(0, Math.round(amount));
    const nextRecord: OperatingExpenseRecord = {
      id: periodKey,
      periodKey,
      amountsByCurrency: {
        ...(prevRecord?.amountsByCurrency ?? {}),
        [currency]: cleanAmount,
      },
      note: note ?? prevRecord?.note ?? '',
      updatedAt: nowIso,
      updatedBy: currentOfficer.name,
    };

    const noteSuffix = note ? ` · ໝາຍເຫດ: ${note}` : '';
    const auditEntry: AuditEntry = {
      id: makeUniqueAuditId(),
      timestamp: nowIso,
      officerId: currentOfficer.id,
      officerName: auditOfficerName,
      officerRole: currentOfficer.role,
      actionType: 'UPDATE_OPERATING_EXPENSE',
      loanId: `OPEX-${periodKey}`,
      customerName: `ຄ່າໃຊ້ຈ່າຍດຳເນີນງານ (${periodKey})`,
      summary: `ບັນທຶກຄ່າໃຊ້ຈ່າຍ ${periodKey} (${currency}): ${formatCurrency(cleanAmount, currency)}${noteSuffix}`,
      amount: cleanAmount,
      currency,
      verifiedMethod: 'SYSTEM',
    };

    setLocalOperatingExpenses((prev) => ({
      ...prev,
      [periodKey]: nextRecord,
    }));

    if (isOfflineMode) {
      setOfflineQueue((prev) => [
        {
          id: `OFF-${Date.now()}`,
          ...(activeWorkspaceId ? { workspaceId: activeWorkspaceId } : {}),
          queuedAt: nowIso,
          type: 'UPDATE_OPERATING_EXPENSE',
          loanId: periodKey,
          customerName: `ຄ່າໃຊ້ຈ່າຍ (${periodKey})`,
          amount: cleanAmount,
          currency,
          description: `ຄ່າໃຊ້ຈ່າຍ ${periodKey}: ${formatCurrency(cleanAmount, currency)}`,
          payload: { operatingExpense: nextRecord, verifiedMethod: 'PIN' },
        },
        ...prev,
      ]);
      setLocalAuditLogs((prev) => [auditEntry, ...prev]);
      showToast(`ບັນທຶກຄ່າໃຊ້ຈ່າຍ ${periodKey} ໄວ້ໃນຄິວອອບລາຍແລ້ວ`);
      return;
    }

    setLocalAuditLogs((prev) => [auditEntry, ...prev]);
    if (cloudUser && activeWorkspaceId && isAdminManager) {
      try {
        await saveWorkspaceOperatingExpense(
          activeWorkspaceId,
          cloudUser.uid,
          nextRecord,
          currentOfficer.name
        );
        await createCloudAuditEntry(activeWorkspaceId, cloudUser.uid, auditEntry);
      } catch (err) {
        const msg = formatCloudActionError(err, 'ບັນທຶກຄ່າໃຊ້ຈ່າຍດຳເນີນງານ');
        setCloudError(msg);
        showToast(msg, 'error');
        return;
      }
    }

    showToast(
      `ບັນທຶກຄ່າໃຊ້ຈ່າຍດຳເນີນງານ ${periodKey}: ${formatCurrency(cleanAmount, currency)} ແລ້ວ`
    );
  };

  const handleSaveCarryForward = async (params: {
    year: number;
    currency: CurrencyCode;
    openingBalance: number;
    note?: string;
  }) => {
    const nowIso = new Date().toISOString();
    const { year, currency, openingBalance, note } = params;
    const safeYear = Math.floor(year);
    const carryKey = formatCarryForwardKey(safeYear, currency);
    const cleanBalance = Math.round(openingBalance);
    const nextRecord: PnLCarryForwardRecord = {
      id: carryKey,
      year: safeYear,
      currency,
      openingBalance: cleanBalance,
      note: note?.trim() ?? '',
      updatedAt: nowIso,
      updatedBy: currentOfficer.name,
    };

    const signedLabel =
      cleanBalance > 0
        ? `+${formatCurrency(cleanBalance, currency)}`
        : cleanBalance < 0
          ? `−${formatCurrency(Math.abs(cleanBalance), currency)}`
          : formatCurrency(0, currency);
    const noteSuffix = nextRecord.note ? ` · ໝາຍເຫດ: ${nextRecord.note}` : '';
    const auditEntry: AuditEntry = {
      id: makeUniqueAuditId(),
      timestamp: nowIso,
      officerId: currentOfficer.id,
      officerName: auditOfficerName,
      officerRole: currentOfficer.role,
      actionType: 'UPDATE_PNL_CARRY_FORWARD',
      loanId: `CF-${carryKey}`,
      customerName: `ຍອດຍົກມາຕົ້ນປີ ${safeYear} (${currency})`,
      summary: `ຕັ້ງຄ່າຍອດຍົກມາປີ ${safeYear} (${currency}): ${signedLabel}${noteSuffix}`,
      amount: Math.abs(cleanBalance),
      currency,
      verifiedMethod: 'SYSTEM',
    };

    setLocalPnLCarryForwards((prev) => ({
      ...prev,
      [carryKey]: nextRecord,
    }));
    setCloudPnLCarryForwards((prev) =>
      prev ? { ...prev, [carryKey]: nextRecord } : prev
    );

    if (isOfflineMode) {
      setOfflineQueue((prev) => [
        {
          id: `OFF-${Date.now()}`,
          ...(activeWorkspaceId ? { workspaceId: activeWorkspaceId } : {}),
          queuedAt: nowIso,
          type: 'UPDATE_PNL_CARRY_FORWARD',
          loanId: carryKey,
          customerName: `ຍອດຍົກມາຕົ້ນປີ ${safeYear}`,
          amount: Math.abs(cleanBalance),
          currency,
          description: `ຍອດຍົກມາ ${carryKey}: ${signedLabel}`,
          payload: { pnlCarryForward: nextRecord, verifiedMethod: 'SYSTEM' },
        },
        ...prev,
      ]);
      setLocalAuditLogs((prev) => [auditEntry, ...prev]);
      showToast(`ບັນທຶກຍອດຍົກມາປີ ${safeYear} (${currency}) ໄວ້ໃນຄິວອອບລາຍແລ້ວ`);
      return;
    }

    setLocalAuditLogs((prev) => [auditEntry, ...prev]);
    if (cloudUser && activeWorkspaceId && isAdminManager) {
      try {
        await saveWorkspacePnLCarryForward(
          activeWorkspaceId,
          cloudUser.uid,
          nextRecord,
          currentOfficer.name
        );
        await createCloudAuditEntry(activeWorkspaceId, cloudUser.uid, auditEntry);
      } catch (err) {
        const msg = formatCloudActionError(err, 'ບັນທຶກຍອດຍົກມາຕົ້ນປີ');
        setCloudError(msg);
        showToast(msg, 'error');
        return;
      }
    }

    showToast(`ບັນທຶກຍອດຍົກມາຕົ້ນປີ ${safeYear} (${currency}): ${signedLabel} ແລ້ວ`);
  };

  const handleDeleteCarryForward = async (params: {
    year: number;
    currency: CurrencyCode;
  }) => {
    const nowIso = new Date().toISOString();
    const safeYear = Math.floor(params.year);
    const { currency } = params;
    const carryKey = formatCarryForwardKey(safeYear, currency);

    const auditEntry: AuditEntry = {
      id: makeUniqueAuditId(),
      timestamp: nowIso,
      officerId: currentOfficer.id,
      officerName: auditOfficerName,
      officerRole: currentOfficer.role,
      actionType: 'UPDATE_PNL_CARRY_FORWARD',
      loanId: `CF-${carryKey}`,
      customerName: `ຍອດຍົກມາຕົ້ນປີ ${safeYear} (${currency})`,
      summary: `ກັບໄປໃຊ້ການຄຳນວນຍອດຍົກມາອັດຕະໂນມັດຈາກປີ ${safeYear - 1} (${currency})`,
      currency,
      verifiedMethod: 'SYSTEM',
    };

    setLocalPnLCarryForwards((prev) => {
      const next = { ...prev };
      delete next[carryKey];
      return next;
    });
    setCloudPnLCarryForwards((prev) => {
      if (!prev) return prev;
      const next = { ...prev };
      delete next[carryKey];
      return next;
    });

    if (isOfflineMode) {
      setOfflineQueue((prev) => [
        {
          id: `OFF-${Date.now()}`,
          ...(activeWorkspaceId ? { workspaceId: activeWorkspaceId } : {}),
          queuedAt: nowIso,
          type: 'UPDATE_PNL_CARRY_FORWARD',
          loanId: carryKey,
          customerName: `ຍອດຍົກມາຕົ້ນປີ ${safeYear}`,
          amount: 0,
          currency,
          description: `ລຶບຄ່າປ້ອນເອງຍອດຍົກມາ ${carryKey}`,
          payload: { deleteCarryForwardKey: carryKey, verifiedMethod: 'SYSTEM' },
        },
        ...prev,
      ]);
      setLocalAuditLogs((prev) => [auditEntry, ...prev]);
      showToast(`ກັບໄປໃຊ້ຍອດຍົກມາອັດຕະໂນມັດ (${carryKey}) ໄວ້ໃນຄິວອອບລາຍແລ້ວ`);
      return;
    }

    setLocalAuditLogs((prev) => [auditEntry, ...prev]);
    if (cloudUser && activeWorkspaceId && isAdminManager) {
      try {
        await deleteWorkspacePnLCarryForward(activeWorkspaceId, carryKey);
        await createCloudAuditEntry(activeWorkspaceId, cloudUser.uid, auditEntry);
      } catch (err) {
        const msg = formatCloudActionError(err, 'ລຶບຄ່າຍອດຍົກມາທີ່ປ້ອນເອງ');
        setCloudError(msg);
        showToast(msg, 'error');
        return;
      }
    }

    showToast(`ກັບໄປໃຊ້ຄ່າຍອດຍົກມາອັດຕະໂນມັດຈາກປີ ${safeYear - 1} (${currency}) ແລ້ວ`);
  };

  const handleConfirmRollover = async (payload: RolloverSubmitPayload) => {
    if (!canCollectPayments) {
      const msg = `ບັນຊີ "${currentOfficer.role}" ບໍ່ມີສິດອ່ວຍບັນຊີ / ຕໍ່ສັນຍາໃໝ່`;
      showToast(msg, 'error');
      throw new Error(msg);
    }

    const nowIso = new Date().toISOString();
    const { closedOldLoan, newLoan, summaryText } = buildRolloverContracts({
      oldLoan: payload.oldLoan,
      allLoans,
      mode: payload.mode,
      newContractId: payload.newContractId,
      newPrincipalAmount: payload.newPrincipalAmount,
      topUpAmount: payload.topUpAmount,
      collectedOldInterest: payload.collectedOldInterest,
      collectedOldLateFee: payload.collectedOldLateFee,
      monthlyInterestRate: payload.monthlyInterestRate,
      interestRateBasis: payload.interestRateBasis,
      interestMethod: payload.interestMethod,
      frequency: payload.frequency,
      customIntervalDays: payload.customIntervalDays,
      termCount: payload.termCount,
      startDate: payload.startDate,
      keepCustomerPhoto: payload.keepCustomerPhoto,
      keepCollateral: payload.keepCollateral,
      purpose: payload.purpose,
      note: payload.note,
      channel: payload.channel,
      createdBy: cloudUser?.uid || currentOfficer.id,
      officerName: auditOfficerName,
      nowIso,
    });

    const cur = resolveCurrency(newLoan.currency);
    const oldDocKey = getLoanDocKey(closedOldLoan);
    const auditEntry: AuditEntry = {
      id: makeUniqueAuditId(),
      timestamp: nowIso,
      officerId: currentOfficer.id,
      officerName: auditOfficerName,
      officerRole: currentOfficer.role,
      actionType: 'ROLLOVER_LOAN',
      loanId: newLoan.id,
      customerName: newLoan.customerName,
      summary: summaryText,
      amount: newLoan.principalAmount,
      currency: cur,
      verifiedMethod: 'SYSTEM',
    };

    const applyLocalRollover = (prev: LoanContract[]): LoanContract[] => {
      const replaced = prev.map((l) => (getLoanDocKey(l) === oldDocKey ? closedOldLoan : l));
      return [newLoan, ...replaced];
    };

    if (isOfflineMode) {
      setLocalLoans(applyLocalRollover);
      setOfflineQueue((prev) => [
        {
          id: `OFF-${Date.now()}`,
          ...(activeWorkspaceId ? { workspaceId: activeWorkspaceId } : {}),
          queuedAt: nowIso,
          type: 'ROLLOVER_LOAN',
          loanId: newLoan.id,
          customerName: newLoan.customerName,
          amount: newLoan.principalAmount,
          currency: cur,
          description: summaryText,
          payload: {
            closedOldLoan,
            newLoan,
            verifiedMethod: 'SYSTEM',
          },
        },
        ...prev,
      ]);
      setInspectedLoanId(getLoanDocKey(newLoan));
      showToast(`ອ່ວຍບັນຊີ ${payload.oldLoan.id} → ${newLoan.id} ໄວ້ໃນຄິວອອບລາຍແລ້ວ`);
      return;
    }

    let postWarning: string | null = null;
    if (cloudUser) {
      const targetWorkspaceId = activeWorkspaceId || SHARED_TEAM_WORKSPACE_ID;
      try {
        await rolloverCloudLoan(targetWorkspaceId, cloudUser.uid, closedOldLoan, newLoan);
      } catch (err) {
        const message = formatCloudActionError(err, 'ອ່ວຍບັນຊີ / ຕໍ່ສັນຍາໃໝ່');
        setCloudError(message);
        showToast(message, 'error');
        throw new Error(message);
      }
      try {
        await createCloudAuditEntry(targetWorkspaceId, cloudUser.uid, auditEntry);
      } catch (auditErr) {
        postWarning = formatCloudActionError(auditErr, 'ບັນທຶກປະຫວັດອ່ວຍບັນຊີ');
        setCloudError(postWarning);
      }
    } else {
      writeStoredLocalWorkspaceId('guest');
    }

    setLocalLoans(applyLocalRollover);
    setLocalAuditLogs((prev) => [auditEntry, ...prev]);
    setInspectedLoanId(getLoanDocKey(newLoan));
    if (postWarning) {
      showToast(`ອ່ວຍບັນຊີ ${newLoan.id} ສຳເລັດ (ແຈ້ງເຕືອນ: ${postWarning})`, 'error');
    } else {
      showToast(`ອ່ວຍບັນຊີ ${payload.oldLoan.id} → ${newLoan.id} ສຳເລັດແລ້ວ`);
    }
  };

  const handleCreateLoan = async (newLoan: LoanContract, recycledFromLoan?: LoanContract) => {
    if (!canCollectPayments) {
      const msg = `ບັນຊີ "${currentOfficer.role}" ບໍ່ມີສິດສ້າງສັນຍາໃໝ່ — ກະລຸນາສະຫຼັບເຂົ້າ Shared Team Pool ຫຼື ແຈ້ງ Admin ປັບສິດ`;
      showToast(msg, 'error');
      throw new Error(msg);
    }
    const nowIso = new Date().toISOString();
    const loanCurrency = resolveCurrency(newLoan.currency);
    const archivedDocKey = recycledFromLoan ? getLoanDocKey(recycledFromLoan) : null;
    const recycledNote = recycledFromLoan
      ? ` · ນຳໃຊ້ລະຫັດປິດສັນຍາ ${recycledFromLoan.id} (${recycledFromLoan.customerName}) ຄືນ`
      : '';

    const loanToSave: LoanContract = {
      ...newLoan,
      officerName: auditOfficerName,
    };

    const auditEntry: AuditEntry = {
      id: makeUniqueAuditId(),
      timestamp: nowIso,
      officerId: currentOfficer.id,
      officerName: auditOfficerName,
      officerRole: currentOfficer.role,
      actionType: 'CREATE_LOAN',
      loanId: loanToSave.id,
      customerName: loanToSave.customerName,
      summary: `ສ້າງສັນຍາໃໝ່ (${loanToSave.interestMethod === 'flat' ? 'ຄົງທີ່' : 'ຫຼຸດຕົ້ນຫຼຸດດອກ'} ${loanToSave.termCount} ງວດ, ${getRateBasisDisplayText(loanToSave.monthlyInterestRate, loanToSave.interestRateBasis ?? 'total_contract')})${recycledNote}`,
      amount: loanToSave.principalAmount,
      currency: loanCurrency,
      verifiedMethod: 'SYSTEM',
    };

    const storedLoan: LoanContract = {
      ...loanToSave,
      firestoreDocId: getLoanDocKey(loanToSave),
    };

    const applyNewAndArchive = (prev: LoanContract[]): LoanContract[] => {
      const updatedPrev = archivedDocKey
        ? prev.map((l) =>
            getLoanDocKey(l) === archivedDocKey
              ? {
                  ...l,
                  isArchived: true,
                  archivedAt: nowIso,
                  recycledToInternalId: storedLoan.internalId,
                }
              : l
          )
        : prev;
      return [storedLoan, ...updatedPrev];
    };

    if (isOfflineMode) {
      setLocalLoans(applyNewAndArchive);
      setOfflineQueue((prev) => [
        {
          id: `OFF-${Date.now()}`,
          ...(activeWorkspaceId ? { workspaceId: activeWorkspaceId } : {}),
          queuedAt: nowIso,
          type: 'NEW_LOAN',
          loanId: loanToSave.id,
          customerName: loanToSave.customerName,
          amount: loanToSave.principalAmount,
          currency: loanCurrency,
          description: `ສ້າງສັນຍາສິນເຊື່ອໃໝ່ ${loanToSave.termCount} ງວດ${recycledNote}`,
          payload: { newLoan: loanToSave, verifiedMethod: 'PIN' },
        },
        ...prev,
      ]);
      showToast(`ບັນທຶກສັນຍາ ${loanToSave.id} ໄວ້ໃນຄິວອອບລາຍແລ້ວ`);
      return;
    }

    let postCreateWarning: string | null = null;
    if (cloudUser) {
      const targetWorkspaceId = activeWorkspaceId || SHARED_TEAM_WORKSPACE_ID;
      try {
        await createCloudLoan(targetWorkspaceId, cloudUser.uid, loanToSave);
      } catch (err) {
        const message = formatCloudActionError(err, 'ສ້າງສັນຍາສິນເຊື່ອ');
        setCloudError(message);
        showToast(message, 'error');
        throw new Error(message);
      }
      if (archivedDocKey) {
        try {
          await archiveCloudLoan(targetWorkspaceId, archivedDocKey, {
            archivedAt: nowIso,
            recycledToInternalId: loanToSave.internalId,
          });
        } catch (archErr) {
          postCreateWarning = formatCloudActionError(archErr, 'ຈັດເກັບສັນຍາເກົ່າ');
        }
      }
      try {
        await createCloudAuditEntry(targetWorkspaceId, cloudUser.uid, auditEntry);
      } catch (auditErr) {
        postCreateWarning = formatCloudActionError(auditErr, 'ບັນທຶກປະຫວັດສ້າງສັນຍາ');
        setCloudError(postCreateWarning);
      }
    } else {
      writeStoredLocalWorkspaceId('guest');
    }

    setLocalLoans(applyNewAndArchive);
    setCloudLoans((prev) => (prev ? applyNewAndArchive(prev) : prev));
    setLocalAuditLogs((prev) => [auditEntry, ...prev]);
    setCloudAuditLogs((prev) => (prev ? [auditEntry, ...prev] : prev));
    if (postCreateWarning) {
      showToast(
        `ສ້າງສັນຍາ ${loanToSave.id} ສຳເລັດ ແຕ່${postCreateWarning}`,
        'error'
      );
    } else {
      showToast(`ບັນທຶກ ແລະ ເປີດໃຊ້ງານສັນຍາ ${loanToSave.id} ສຳເລັດແລ້ວ`);
    }
  };

  const handleConfigureDevicePin = (newPin: string) => {
    if (!/^\d{4}$/.test(newPin)) return;
    setDevicePin(newPin);
    try {
      localStorage.setItem(`${STORAGE_KEYS.devicePinPrefix}${cloudUser?.uid || 'local'}`, newPin);
    } catch {
      // ignore
    }
    showToast('ຕັ້ງລະຫັດ PIN ສ່ວນຕົວ 4 ຫຼັກໃນອຸປະກອນນີ້ສຳເລັດແລ້ວ');
  };

  const getPaymentBlockedReason = (loan: LoanContract): string | null => {
    if (loan.isDeleted) {
      return `ບໍ່ສາມາດຮັບຊຳລະໄດ້: ສັນຍາ ${loan.id} ຢູ່ໃນຖັງຂີ້ເຫຍື້ອ — ກະລຸນາກູ້ຄືນສັນຍາກ່ອນ`;
    }
    if (loan.status === 'closed') {
      return `ສັນຍາ ${loan.id} (${loan.customerName}) ປິດບັນຊີສຳເລັດແລ້ວ ບໍ່ມີງວດຄ້າງຊຳລະ`;
    }
    return null;
  };

  const runPaymentSubmission = async (params: {
    loan: LoanContract;
    installmentNo: number;
    channel: PaymentChannel;
    lateFee: number;
    amount: number;
    overpaymentRule: OverpaymentRule;
    interestDiscount: number;
    lateFeeDiscount: number;
    method: 'PIN' | 'BIOMETRIC' | 'SYSTEM';
    onError?: (msg: string) => void;
  }): Promise<boolean> => {
    const {
      loan,
      installmentNo,
      channel,
      lateFee,
      amount,
      overpaymentRule,
      interestDiscount,
      lateFeeDiscount,
      method,
      onError,
    } = params;

    const blockedReason = getPaymentBlockedReason(loan);
    if (blockedReason) {
      showToast(blockedReason, 'error');
      onError?.(blockedReason);
      return false;
    }

    const targetRow = loan.schedule.find((r) => r.installmentNo === installmentNo);
    if (!targetRow) {
      const msg = 'ບໍ່ພົບຂໍ້ມູນງວດທີ່ຕ້ອງການຊຳລະ ກະລຸນາລອງໃໝ່';
      showToast(msg, 'error');
      onError?.(msg);
      return false;
    }

    const nowIso = new Date().toISOString();
    const todayIso = getTodayIso();
    const receiptNo = `RCP-${new Date().getFullYear()}-${String(Math.floor(10000 + Math.random() * 90000))}`;
    const loanCurrency = resolveCurrency(loan.currency);

    const paymentResult = applyLoanPayment({
      loan,
      installmentNo,
      paymentAmount: amount,
      lateFee,
      interestDiscount,
      lateFeeDiscount,
      channel,
      overpaymentRule,
      receiptNo,
      nowIso,
      todayIso,
    });

    const {
      updatedLoan,
      principalPaid,
      interestPaid,
      originalInterestDueTarget,
      interestDiscountApplied,
      originalLateFeeTarget,
      lateFeeDiscountApplied,
      lateFeePaid,
      totalApplied,
      remainingInstallmentBalanceAfter,
      isPartialPayment,
      affectedInstallments,
      excessAppliedNote,
    } = paymentResult;

    const loanDocKey = getLoanDocKey(loan);
    const remainingTotalsAfter = getLoanRemainingTotals(updatedLoan);

    const installmentLabel = isPartialPayment
      ? `ຈ່າຍບາງສ່ວນ ງວດທີ ${installmentNo}/${loan.termCount}`
      : affectedInstallments.length > 1
        ? `ຊຳລະງວດທີ ${affectedInstallments.join(', ')}/${loan.termCount}`
        : `ຊຳລະຄ່າງວດທີ ${installmentNo}/${loan.termCount}`;

    const receipt: PaymentReceipt = {
      receiptNo,
      timestamp: nowIso,
      loanId: loan.id,
      customerName: loan.customerName,
      customerPhone: loan.customerPhone,
      currency: loanCurrency,
      installmentLabel,
      principalPaid,
      interestPaid,
      ...(interestDiscountApplied > 0
        ? {
            originalInterest: originalInterestDueTarget,
            interestDiscount: interestDiscountApplied,
          }
        : {}),
      ...(lateFeeDiscountApplied > 0
        ? {
            originalLateFee: originalLateFeeTarget,
            lateFeeDiscount: lateFeeDiscountApplied,
          }
        : {}),
      ...(lateFeePaid > 0 ? { lateFeePaid } : {}),
      totalPaid: totalApplied,
      remainingPrincipalAfter: remainingTotalsAfter.remainingPrincipal,
      remainingInterestAfter: remainingTotalsAfter.remainingInterest,
      remainingTotalAfter: remainingTotalsAfter.remainingTotal,
      ...(isPartialPayment ? { remainingInstallmentBalanceAfter, isPartialPayment: true } : {}),
      ...(excessAppliedNote ? { excessAppliedNote } : {}),
      channel,
      officerName: auditOfficerName,
      isEarlyPayoff: false,
      isOfflinePending: isOfflineMode,
    };

    const lateFeeNote =
      lateFeePaid > 0 ? ` (ລວມຄ່າປັບຊ້າ ${formatCurrency(lateFeePaid, loanCurrency)})` : '';
    const discountNote =
      interestDiscountApplied > 0
        ? ` · ຫຼຸດດອກເບ້ຍ ${formatCurrency(interestDiscountApplied, loanCurrency)}`
        : '';
    const lateFeeDiscountNote =
      lateFeeDiscountApplied > 0
        ? ` · ຫຼຸດຄ່າປັບໃໝ ${formatCurrency(lateFeeDiscountApplied, loanCurrency)}`
        : '';
    const partialNote = isPartialPayment
      ? ` · ຄ້າງງວດ ${formatCurrency(remainingInstallmentBalanceAfter, loanCurrency)}`
      : excessAppliedNote
        ? ` · ${excessAppliedNote}`
        : '';

    const auditEntry: AuditEntry = {
      id: makeUniqueAuditId(),
      timestamp: nowIso,
      officerId: currentOfficer.id,
      officerName: auditOfficerName,
      officerRole: currentOfficer.role,
      actionType: 'COLLECT_PAYMENT',
      loanId: loan.id,
      customerName: loan.customerName,
      summary: `${isPartialPayment ? 'ຮັບຊຳລະບາງສ່ວນ' : 'ຮັບຊຳລະ'}ງວດທີ ${installmentNo} ຜ່ານ${channel === 'cash' ? 'ເງິນສົດ' : 'ໂອນທະນາຄານ'}${lateFeeNote}${discountNote}${lateFeeDiscountNote}${partialNote}`,
      amount: totalApplied,
      currency: loanCurrency,
      receiptNo,
      verifiedMethod: method,
    };

    let auditWarning: string | null = null;
    if (isOfflineMode) {
      setLocalLoans((prev) =>
        prev.map((item) => (getLoanDocKey(item) === loanDocKey ? updatedLoan : item))
      );
      setOfflineQueue((prev) => [
        {
          id: `OFF-${Date.now()}`,
          ...(activeWorkspaceId ? { workspaceId: activeWorkspaceId } : {}),
          queuedAt: nowIso,
          type: 'PAYMENT',
          loanId: loanDocKey,
          customerName: loan.customerName,
          amount: totalApplied,
          currency: loanCurrency,
          description: `${isPartialPayment ? 'ຮັບຊຳລະບາງສ່ວນ' : 'ຮັບຊຳລະ'}ງວດທີ ${installmentNo} (${channel === 'cash' ? 'ເງິນສົດ' : 'ໂອນ'})${lateFeeNote}${discountNote}${lateFeeDiscountNote}${partialNote}`,
          payload: {
            installmentNo,
            channel,
            paymentAmount: totalApplied,
            ...(interestDiscountApplied > 0 ? { interestDiscount: interestDiscountApplied } : {}),
            ...(lateFeeDiscountApplied > 0 ? { lateFeeDiscount: lateFeeDiscountApplied } : {}),
            overpaymentRule,
            receipt,
            verifiedMethod: method,
          },
        },
        ...prev,
      ]);
      showToast(
        `ບັນທຶກການຮັບຊຳລະ ${loan.customerName} (${formatCurrency(totalApplied, loanCurrency)}) ໄວ້ໃນຄິວອອບລາຍແລ້ວ`
      );
    } else {
      if (cloudUser) {
        const targetWorkspaceId = activeWorkspaceId || SHARED_TEAM_WORKSPACE_ID;
        setIsCloudBusy(true);
        try {
          await updateCloudLoan(targetWorkspaceId, updatedLoan);
        } catch (err) {
          const msg = formatCloudActionError(err, 'ບັນທຶກການຮັບຊຳລະ');
          setCloudError(msg);
          showToast(msg, 'error');
          onError?.(msg);
          return false;
        } finally {
          setIsCloudBusy(false);
        }
        try {
          await createCloudAuditEntry(targetWorkspaceId, cloudUser.uid, auditEntry);
        } catch (auditErr) {
          auditWarning = formatCloudActionError(auditErr, 'ບັນທຶກປະຫວັດການຊຳລະ');
          setCloudError(auditWarning);
        }
      } else {
        writeStoredLocalWorkspaceId('guest');
      }

      setLocalLoans((prev) =>
        prev.map((item) => (getLoanDocKey(item) === loanDocKey ? updatedLoan : item))
      );
      setCloudLoans((prev) =>
        prev
          ? prev.map((item) => (getLoanDocKey(item) === loanDocKey ? updatedLoan : item))
          : prev
      );
      setLocalAuditLogs((prev) => [auditEntry, ...prev]);
      setCloudAuditLogs((prev) => (prev ? [auditEntry, ...prev] : prev));

      if (auditWarning) {
        showToast(
          `ຮັບຊຳລະ ${loan.customerName} (${formatCurrency(totalApplied, loanCurrency)}) ສຳເລັດ ແຕ່${auditWarning}`,
          'error'
        );
      } else {
        showToast(
          `ບັນທຶກການຮັບຊຳລະ ${loan.customerName} (${formatCurrency(totalApplied, loanCurrency)}) ສຳເລັດແລ້ວ`
        );
      }
    }

    setActiveReceipt({ ...receipt, loanDocKey });
    return true;
  };

  const runBulkPaymentSubmission = async (params: {
    loan: LoanContract;
    installmentNos: number[];
    paymentAmount: number;
    includeLateFees: boolean;
    channel: PaymentChannel;
    overpaymentMode: BulkOverpaymentMode;
    method: 'PIN' | 'BIOMETRIC' | 'SYSTEM';
    onError?: (msg: string) => void;
  }): Promise<boolean> => {
    const {
      loan,
      installmentNos,
      paymentAmount,
      includeLateFees,
      channel,
      overpaymentMode,
      method,
      onError,
    } = params;

    const loanDocKey = getLoanDocKey(loan);
    const liveLoan =
      allLoans.find((l) => getLoanDocKey(l) === loanDocKey || l.id === loan.id) ?? loan;

    const blockedReason = getPaymentBlockedReason(liveLoan);
    if (blockedReason) {
      showToast(blockedReason, 'error');
      onError?.(blockedReason);
      return false;
    }

    const nowIso = new Date().toISOString();
    const todayIso = getTodayIso();
    const receiptNo = `RCP-${new Date().getFullYear()}-${String(
      Math.floor(10000 + Math.random() * 90000)
    )}`;
    const loanCurrency = resolveCurrency(liveLoan.currency);

    const bulkRes = applyBulkLoanPayment({
      loan: liveLoan,
      installmentNos,
      paymentAmount,
      includeLateFees,
      channel,
      overpaymentMode,
      receiptNo,
      nowIso,
      todayIso,
    });

    if (bulkRes.affectedInstallments.length === 0 || bulkRes.totalApplied <= 0) {
      const msg =
        bulkRes.skippedAlreadyPaidInstallments.length > 0
          ? `ງວດທີ ${bulkRes.skippedAlreadyPaidInstallments.join(', ')} ຖືກຊຳລະໄປແລ້ວ — ບໍ່ສາມາດບັນທຶກຊ້ຳໄດ້`
          : 'ກະລຸນາເລືອກງວດທີ່ຍັງຄ້າງຊຳລະ ແລະ ປ້ອນຍອດເງິນໃຫ້ຖືກຕ້ອງ';
      showToast(msg, 'error');
      onError?.(msg);
      return false;
    }

    const {
      updatedLoan,
      principalPaid,
      interestPaid,
      lateFeePaid,
      totalApplied,
      affectedInstallments,
      fullyPaidInstallments,
      partialInstallments,
      installmentRangeLabel,
      isPartialSettlement,
      remainingPrincipalAfter,
      remainingInterestAfter,
      remainingTotalAfter,
      excessAppliedNote,
    } = bulkRes;

    const installmentLabel = `ຊຳລະຫຼາຍງວດ (${installmentRangeLabel} · ${affectedInstallments.length} ງວດ${
      isPartialSettlement ? ' · ບາງສ່ວນ' : ''
    })`;

    const receipt: PaymentReceipt = {
      receiptNo,
      timestamp: nowIso,
      loanId: liveLoan.id,
      loanDocKey,
      customerName: liveLoan.customerName,
      customerPhone: liveLoan.customerPhone,
      currency: loanCurrency,
      installmentLabel,
      principalPaid,
      interestPaid,
      lateFeePaid: lateFeePaid > 0 ? lateFeePaid : undefined,
      totalPaid: totalApplied,
      remainingPrincipalAfter,
      remainingInterestAfter,
      remainingTotalAfter,
      isPartialPayment: isPartialSettlement,
      isBulkPayment: true,
      bulkInstallments: affectedInstallments,
      excessAppliedNote,
      channel,
      officerName: auditOfficerName,
      isEarlyPayoff: false,
      isOfflinePending: isOfflineMode,
    };

    const lateFeeNote =
      lateFeePaid > 0 ? ` · ຄ່າປັບໃໝ ${formatCurrency(lateFeePaid, loanCurrency)}` : '';
    const statusNote =
      partialInstallments.length > 0
        ? ` · ປິດຄົບ ${fullyPaidInstallments.length} ງວດ, ບາງສ່ວນງວດ #${partialInstallments.join(', #')}`
        : ` · ປິດຄົບ ${fullyPaidInstallments.length} ງວດ`;

    const auditEntry: AuditEntry = {
      id: makeUniqueAuditId('BLK'),
      timestamp: nowIso,
      officerId: currentOfficer.id,
      officerName: auditOfficerName,
      officerRole: currentOfficer.role,
      actionType: 'COLLECT_PAYMENT',
      loanId: liveLoan.id,
      customerName: liveLoan.customerName,
      summary: `ຊຳລະຫຼາຍງວດ (${installmentRangeLabel}) ຜ່ານ${
        channel === 'cash' ? 'ເງິນສົດ' : 'ໂອນທະນາຄານ'
      }${statusNote}${lateFeeNote} · ໃບບິນ ${receiptNo}`,
      amount: totalApplied,
      currency: loanCurrency,
      receiptNo,
      verifiedMethod: method,
    };

    if (isOfflineMode) {
      setLocalLoans((prev) =>
        prev.map((item) => (getLoanDocKey(item) === loanDocKey ? updatedLoan : item))
      );
      setLocalAuditLogs((prev) => [auditEntry, ...prev]);
      setOfflineQueue((prev) => [
        {
          id: `OFF-${Date.now()}`,
          ...(activeWorkspaceId ? { workspaceId: activeWorkspaceId } : {}),
          queuedAt: nowIso,
          type: 'BULK_PAYMENT',
          loanId: loanDocKey,
          customerName: liveLoan.customerName,
          amount: totalApplied,
          currency: loanCurrency,
          description: `ຊຳລະຫຼາຍງວດ (${installmentRangeLabel}) · ${
            channel === 'cash' ? 'ເງິນສົດ' : 'ໂອນ'
          }`,
          payload: {
            installmentNos: affectedInstallments,
            receiptNo,
            channel,
            paymentAmount: totalApplied,
            receipt,
            newLoan: updatedLoan,
            auditEntry,
            verifiedMethod: method,
          },
        },
        ...prev,
      ]);
      showToast(
        `ບັນທຶກຊຳລະຫຼາຍງວດ ${liveLoan.customerName} (${installmentRangeLabel} · ${formatCurrency(
          totalApplied,
          loanCurrency
        )}) ໄວ້ໃນຄິວອອບລາຍແລ້ວ`,
        'success',
        {
          label: 'ຍົກເລີກ (Undo)',
          onClick: () =>
            handleRequestRevertPaymentBatch(
              updatedLoan,
              receiptNo,
              `ຊຳລະຫຼາຍງວດ (${installmentRangeLabel})`,
              totalApplied
            ),
        }
      );
    } else {
      if (cloudUser) {
        const targetWorkspaceId = activeWorkspaceId || SHARED_TEAM_WORKSPACE_ID;
        setIsCloudBusy(true);
        try {
          await commitCloudLoanPaymentAtomic({
            workspaceId: targetWorkspaceId,
            ownerId: cloudUser.uid,
            loan: updatedLoan,
            auditEntry,
            expectedUnpaidInstallments: affectedInstallments,
          });
        } catch (err) {
          const msg = formatCloudActionError(err, 'ບັນທຶກການຊຳລະຫຼາຍງວດ');
          setCloudError(msg);
          showToast(msg, 'error');
          onError?.(msg);
          return false;
        } finally {
          setIsCloudBusy(false);
        }
      } else {
        writeStoredLocalWorkspaceId('guest');
      }

      setLocalLoans((prev) =>
        prev.map((item) => (getLoanDocKey(item) === loanDocKey ? updatedLoan : item))
      );
      setCloudLoans((prev) =>
        prev
          ? prev.map((item) => (getLoanDocKey(item) === loanDocKey ? updatedLoan : item))
          : prev
      );
      setLocalAuditLogs((prev) => [auditEntry, ...prev]);
      setCloudAuditLogs((prev) => (prev ? [auditEntry, ...prev] : prev));

      showToast(
        `ບັນທຶກຊຳລະຫຼາຍງວດ ${liveLoan.customerName} (${installmentRangeLabel} · ${formatCurrency(
          totalApplied,
          loanCurrency
        )}) ສຳເລັດແລ້ວ`,
        'success',
        {
          label: 'ຍົກເລີກ (Undo)',
          onClick: () =>
            handleRequestRevertPaymentBatch(
              updatedLoan,
              receiptNo,
              `ຊຳລະຫຼາຍງວດ (${installmentRangeLabel})`,
              totalApplied
            ),
        }
      );
    }

    setActiveReceipt(receipt);
    return true;
  };

  const runRevertPaymentByReceipt = async (params: {
    loan: LoanContract;
    receiptNo: string;
    verifiedMethod?: 'PIN' | 'BIOMETRIC' | 'SYSTEM';
  }): Promise<boolean> => {
    const { loan, receiptNo, verifiedMethod = 'SYSTEM' } = params;
    const loanDocKey = getLoanDocKey(loan);
    const liveLoan =
      allLoans.find((l) => getLoanDocKey(l) === loanDocKey || l.id === loan.id) ?? loan;
    const todayIso = getTodayIso();
    const nowIso = new Date().toISOString();
    const loanCurrency = resolveCurrency(liveLoan.currency);

    const revertRes = revertPaymentByReceiptNo(liveLoan, receiptNo, todayIso);
    if (!revertRes.found) {
      showToast(`ລາຍການໃບຮັບເງິນ ${receiptNo} ຖືກຍົກເລີກໄປແລ້ວ`, 'error');
      return false;
    }

    const revertAuditEntry: AuditEntry = {
      id: makeUniqueAuditId('REV'),
      timestamp: nowIso,
      officerId: currentOfficer.id,
      officerName: auditOfficerName,
      officerRole: currentOfficer.role,
      actionType: 'REVERT_PAYMENT',
      loanId: liveLoan.id,
      customerName: liveLoan.customerName,
      summary: `ຍົກເລີກການລົງບັນທຶກຊຳລະ (${revertRes.installmentRangeLabel} · ໃບບິນ ${receiptNo}) · ຄືນສະຖານະ ${revertRes.revertedInstallments.length} ງວດ`,
      amount: revertRes.revertedAmount,
      currency: loanCurrency,
      receiptNo,
      verifiedMethod,
    };

    setIsRevertingPayment(true);
    try {
      if (isOfflineMode) {
        setLocalLoans((prev) =>
          prev.map((item) => (getLoanDocKey(item) === loanDocKey ? revertRes.updatedLoan : item))
        );
        setLocalAuditLogs((prev) => [revertAuditEntry, ...prev]);
        setOfflineQueue((prev) => [
          {
            id: `OFF-${Date.now()}`,
            ...(activeWorkspaceId ? { workspaceId: activeWorkspaceId } : {}),
            queuedAt: nowIso,
            type: 'REVERT_PAYMENT',
            loanId: loanDocKey,
            customerName: liveLoan.customerName,
            amount: revertRes.revertedAmount,
            currency: loanCurrency,
            description: `ຍົກເລີກລາຍການຊຳລະ ${revertRes.installmentRangeLabel} (${receiptNo})`,
            payload: {
              receiptNo,
              newLoan: revertRes.updatedLoan,
              auditEntry: revertAuditEntry,
              verifiedMethod,
            },
          },
          ...prev,
        ]);
      } else {
        if (cloudUser) {
          const targetWorkspaceId = activeWorkspaceId || SHARED_TEAM_WORKSPACE_ID;
          setIsCloudBusy(true);
          try {
            await revertCloudLoanPaymentAtomic({
              workspaceId: targetWorkspaceId,
              ownerId: cloudUser.uid,
              loan: revertRes.updatedLoan,
              receiptNo,
              revertAuditEntry,
            });
          } catch (err) {
            const msg = formatCloudActionError(err, 'ຍົກເລີກການລົງບັນທຶກຊຳລະ');
            setCloudError(msg);
            showToast(msg, 'error');
            return false;
          } finally {
            setIsCloudBusy(false);
          }
        }

        setLocalLoans((prev) =>
          prev.map((item) => (getLoanDocKey(item) === loanDocKey ? revertRes.updatedLoan : item))
        );
        setCloudLoans((prev) =>
          prev
            ? prev.map((item) =>
                getLoanDocKey(item) === loanDocKey ? revertRes.updatedLoan : item
              )
            : prev
        );
        setLocalAuditLogs((prev) => [revertAuditEntry, ...prev]);
        setCloudAuditLogs((prev) => (prev ? [revertAuditEntry, ...prev] : prev));
      }

      if (activeReceipt?.receiptNo === receiptNo) {
        setActiveReceipt(null);
      }

      showToast(
        `ຍົກເລີກລາຍການຊຳລະ ${revertRes.installmentRangeLabel} (${formatCurrency(
          revertRes.revertedAmount,
          loanCurrency
        )}) ແລະ ຄືນຍອດຄົງຄ້າງສຳເລັດແລ້ວ`
      );
      return true;
    } finally {
      setIsRevertingPayment(false);
    }
  };

  const handleRequestRevertPaymentBatch = (
    loan: LoanContract,
    receiptNo: string,
    label: string,
    amount: number
  ) => {
    const cur = resolveCurrency(loan.currency);
    const amountText = formatCurrency(amount, cur);
    setDeleteTarget({
      title: 'ຢືນຢັນຍົກເລີກການລົງບັນທຶກຊຳລະ',
      itemCode: `${loan.id} · ${receiptNo}`,
      itemName: loan.customerName,
      itemAmountText: amountText,
      description: `ຕ້ອງການຍົກເລີກລາຍການ "${label}" (${amountText}) ຂອງ ${loan.customerName} ບໍ່? ລະບົບຈະຄືນສະຖານະງວດ ແລະ ຍອດຄົງຄ້າງກັບໄປເປັນຄືເກົ່າ ແລະ ບັນທຶກລົງປະຫວັດກວດທານ.`,
      warningText: 'ທຸກງວດພາຍໃຕ້ໃບຮັບເງິນນີ້ຈະຖືກຍົກເລີກພ້ອມກັນແບບລົງເທື່ອດ່ຽວ',
      confirmButtonLabel: 'ຢືນຢັນຍົກເລີກການລົງບັນທຶກ',
      isSoftDelete: false,
      onConfirm: async (verifiedMethod) => {
        const ok = await runRevertPaymentByReceipt({
          loan,
          receiptNo,
          verifiedMethod: verifiedMethod ?? 'SYSTEM',
        });
        if (ok) {
          setDeleteTarget(null);
        }
      },
    });
  };

  const handleRevertFromReceiptModal = async (receipt: PaymentReceipt) => {
    const targetLoan = allLoans.find(
      (l) =>
        (receipt.loanDocKey && getLoanDocKey(l) === receipt.loanDocKey) ||
        l.id === receipt.loanId
    );
    if (!targetLoan) {
      showToast(`ບໍ່ພົບສັນຍາ ${receipt.loanId} ສຳລັບຍົກເລີກ`, 'error');
      return;
    }
    await runRevertPaymentByReceipt({
      loan: targetLoan,
      receiptNo: receipt.receiptNo,
      verifiedMethod: 'SYSTEM',
    });
  };

  const canRevertAuditEntry = (entry: AuditEntry): boolean => {
    if (entry.actionType !== 'COLLECT_PAYMENT' || !entry.receiptNo) return false;
    const cleanReceipt = entry.receiptNo.trim();
    const targetLoan = allLoans.find((l) => !l.isDeleted && l.id === entry.loanId);
    if (!targetLoan) return false;
    return targetLoan.schedule.some(
      (r) =>
        Array.isArray(r.partialPayments) &&
        r.partialPayments.some((p) => p.receiptNo?.trim() === cleanReceipt)
    );
  };

  const handleRevertAuditPayment = (entry: AuditEntry) => {
    if (!entry.receiptNo) return;
    const targetLoan = allLoans.find((l) => !l.isDeleted && l.id === entry.loanId);
    if (!targetLoan) {
      showToast(`ບໍ່ພົບສັນຍາ ${entry.loanId} ທີ່ກ່ຽວຂ້ອງ`, 'error');
      return;
    }
    handleRequestRevertPaymentBatch(
      targetLoan,
      entry.receiptNo,
      entry.summary,
      entry.amount ?? 0
    );
  };

  const runEarlyPayoffSubmission = async (params: {
    loan: LoanContract;
    channel: PaymentChannel;
    discountConfig?: EarlyPayoffDiscountConfig;
    method: 'PIN' | 'BIOMETRIC' | 'SYSTEM';
    onError?: (msg: string) => void;
  }): Promise<boolean> => {
    const { loan, channel, discountConfig, method, onError } = params;

    const blockedReason = getPaymentBlockedReason(loan);
    if (blockedReason) {
      showToast(blockedReason, 'error');
      onError?.(blockedReason);
      return false;
    }

    const nowIso = new Date().toISOString();
    const todayIso = getTodayIso();
    const receiptNo = `RCP-${new Date().getFullYear()}-${String(Math.floor(10000 + Math.random() * 90000))}`;
    const calc = calculateEarlyPayoff(loan, todayIso, discountConfig);
    const loanCurrency = resolveCurrency(loan.currency);

    let remainingNetInterest = calc.currentPeriodInterest;
    const updatedSchedule = loan.schedule.map((row) => {
      if (row.status === 'paid') return row;
      const origRowInt = Math.max(0, Math.round(row.originalInterestDue ?? row.interestDue));
      const remRowPrincipal = getRowRemainingPrincipal(row);
      const remRowInterest = getRowRemainingInterest(row);
      const paidRowInterestBefore = getRowPaidInterest(row);
      const payIntHere = Math.min(remainingNetInterest, remRowInterest);
      remainingNetInterest = Math.max(0, remainingNetInterest - payIntHere);
      const nextInterestDue = paidRowInterestBefore + payIntHere;
      const totalRowDiscount = Math.max(0, origRowInt - nextInterestDue);
      const txDiscountHere = Math.max(0, Math.round(row.interestDue) - nextInterestDue);
      const rowPaidNow = remRowPrincipal + payIntHere;
      const existingRecords = row.partialPayments ? [...row.partialPayments] : [];
      if (rowPaidNow > 0 || txDiscountHere > 0) {
        existingRecords.push({
          id: `PMT-${Date.now()}-${row.installmentNo}-${Math.floor(Math.random() * 1000)}`,
          timestamp: nowIso,
          amount: rowPaidNow,
          principalPaid: remRowPrincipal,
          interestPaid: payIntHere,
          ...(txDiscountHere > 0
            ? {
                originalInterestDueBefore: row.interestDue,
                interestDiscountApplied: txDiscountHere,
              }
            : {}),
          channel,
          receiptNo,
          note: 'ປິດບັນຊີກ່ອນກຳນົດ',
        });
      }
      return {
        ...row,
        originalInterestDue: origRowInt,
        interestDue: nextInterestDue,
        interestDiscountAmount: totalRowDiscount,
        totalDue: Math.round(row.principalDue) + nextInterestDue,
        status: 'paid' as const,
        paidPrincipal: row.principalDue,
        paidInterest: nextInterestDue,
        paidAmount: (row.paidAmount ?? 0) + rowPaidNow,
        paidAt: nowIso,
        partialPayments: existingRecords,
      };
    });

    const nextTotalOriginalInterest = updatedSchedule.reduce(
      (s, r) => s + Math.max(0, Math.round(r.originalInterestDue ?? r.interestDue)),
      0
    );
    const nextTotalDiscountAmount = updatedSchedule.reduce(
      (s, r) => s + Math.max(0, Math.round(r.interestDiscountAmount ?? 0)),
      0
    );

    const updatedLoan: LoanContract = {
      ...loan,
      schedule: updatedSchedule,
      totalPrincipalPaid: getLoanTotalPaidPrincipal(updatedSchedule),
      totalInterestPaid: getLoanTotalPaidInterest(updatedSchedule),
      originalTotalInterest: nextTotalOriginalInterest,
      interestDiscountAmount: nextTotalDiscountAmount,
      ...(discountConfig?.enabled
        ? {
            interestDiscountEnabled: true,
            interestDiscountMode: discountConfig.mode,
            interestDiscountValue: discountConfig.value,
          }
        : {}),
      status: 'closed',
      earlyPayoffClosed: true,
      earlyPayoffRebate: calc.interestRebate,
    };

    const loanDocKey = getLoanDocKey(loan);

    const receipt: PaymentReceipt = {
      receiptNo,
      timestamp: nowIso,
      loanId: loan.id,
      customerName: loan.customerName,
      customerPhone: loan.customerPhone,
      currency: loanCurrency,
      installmentLabel: `ຊຳລະປິດບັນຊີກ່ອນກຳນົດ (${calc.remainingInstallmentsCount} ງວດທີ່ເຫຼືອ)`,
      principalPaid: calc.remainingPrincipal,
      interestPaid: calc.currentPeriodInterest,
      ...(calc.interestRebate > 0
        ? {
            originalInterest: calc.originalRemainingInterest,
            interestDiscount: calc.interestRebate,
            rebateGiven: calc.interestRebate,
          }
        : {}),
      totalPaid: calc.netPayoffAmount,
      remainingPrincipalAfter: 0,
      remainingInterestAfter: 0,
      remainingTotalAfter: 0,
      channel,
      officerName: auditOfficerName,
      isEarlyPayoff: true,
      isOfflinePending: isOfflineMode,
    };

    const auditEntry: AuditEntry = {
      id: makeUniqueAuditId(),
      timestamp: nowIso,
      officerId: currentOfficer.id,
      officerName: auditOfficerName,
      officerRole: currentOfficer.role,
      actionType: 'EARLY_PAYOFF',
      loanId: loan.id,
      customerName: loan.customerName,
      summary:
        calc.interestRebate > 0
          ? `ປິດບັນຊີກ່ອນກຳນົດ ສ່ວນຫຼຸດດອກເບ້ຍ ${formatCurrency(calc.interestRebate, loanCurrency)} ຜ່ານ${channel === 'cash' ? 'ເງິນສົດ' : 'ໂອນ'}`
          : `ປິດບັນຊີກ່ອນກຳນົດ (ບໍ່ຫຼຸດດອກເບ້ຍ) ຜ່ານ${channel === 'cash' ? 'ເງິນສົດ' : 'ໂອນ'}`,
      amount: calc.netPayoffAmount,
      currency: loanCurrency,
      verifiedMethod: method,
    };

    let auditWarning: string | null = null;
    if (isOfflineMode) {
      setLocalLoans((prev) =>
        prev.map((item) => (getLoanDocKey(item) === loanDocKey ? updatedLoan : item))
      );
      setOfflineQueue((prev) => [
        {
          id: `OFF-${Date.now()}`,
          ...(activeWorkspaceId ? { workspaceId: activeWorkspaceId } : {}),
          queuedAt: nowIso,
          type: 'EARLY_PAYOFF',
          loanId: loanDocKey,
          customerName: loan.customerName,
          amount: calc.netPayoffAmount,
          currency: loanCurrency,
          description:
            calc.interestRebate > 0
              ? `ປິດບັນຊີກ່ອນກຳນົດ (ຫຼຸດດອກເບ້ຍ ${formatCurrency(calc.interestRebate, loanCurrency)})`
              : 'ປິດບັນຊີກ່ອນກຳນົດ (ບໍ່ຫຼຸດດອກເບ້ຍ)',
          payload: {
            channel,
            receipt,
            verifiedMethod: method,
            ...(calc.interestRebate > 0
              ? {
                  interestDiscount: calc.interestRebate,
                  interestDiscountMode: discountConfig?.mode,
                  interestDiscountValue: discountConfig?.value,
                }
              : {}),
          },
        },
        ...prev,
      ]);
      showToast(`ປິດບັນຊີສັນຍາ ${loan.id} ໄວ້ໃນຄິວອອບລາຍແລ້ວ`);
    } else {
      if (cloudUser) {
        const targetWorkspaceId = activeWorkspaceId || SHARED_TEAM_WORKSPACE_ID;
        setIsCloudBusy(true);
        try {
          await updateCloudLoan(targetWorkspaceId, updatedLoan);
        } catch (err) {
          const msg = formatCloudActionError(err, 'ປິດບັນຊີກ່ອນກຳນົດ');
          setCloudError(msg);
          showToast(msg, 'error');
          onError?.(msg);
          return false;
        } finally {
          setIsCloudBusy(false);
        }
        try {
          await createCloudAuditEntry(targetWorkspaceId, cloudUser.uid, auditEntry);
        } catch (auditErr) {
          auditWarning = formatCloudActionError(auditErr, 'ບັນທຶກປະຫວັດປິດບັນຊີ');
          setCloudError(auditWarning);
        }
      } else {
        writeStoredLocalWorkspaceId('guest');
      }

      setLocalLoans((prev) =>
        prev.map((item) => (getLoanDocKey(item) === loanDocKey ? updatedLoan : item))
      );
      setCloudLoans((prev) =>
        prev
          ? prev.map((item) => (getLoanDocKey(item) === loanDocKey ? updatedLoan : item))
          : prev
      );
      setLocalAuditLogs((prev) => [auditEntry, ...prev]);
      setCloudAuditLogs((prev) => (prev ? [auditEntry, ...prev] : prev));

      if (auditWarning) {
        showToast(
          `ປິດບັນຊີສັນຍາ ${loan.id} (${loan.customerName}) ສຳເລັດ ແຕ່${auditWarning}`,
          'error'
        );
      } else {
        showToast(
          `ປິດບັນຊີສັນຍາ ${loan.id} (${loan.customerName}) · ${formatCurrency(calc.netPayoffAmount, loanCurrency)} ສຳເລັດແລ້ວ`
        );
      }
    }

    setActiveReceipt(receipt);
    return true;
  };

  const handleOpenCollectPayment = (loan: LoanContract) => {
    const blockedReason = getPaymentBlockedReason(loan);
    if (blockedReason) {
      showToast(blockedReason, 'error');
      return;
    }
    const next = getNextUnpaidInstallment(loan);
    if (!next) {
      showToast(`ສັນຍາ ${loan.id} ບໍ່ມີງວດຄ້າງຊຳລະແລ້ວ`, 'error');
      return;
    }
    setPaymentSubmitError(null);
    setCollectLoan(loan);
  };

  const handleOpenBulkPayment = (loan: LoanContract) => {
    const blockedReason = getPaymentBlockedReason(loan);
    if (blockedReason) {
      showToast(blockedReason, 'error');
      return;
    }
    const hasUnpaid = loan.schedule.some(
      (r) => r.status !== 'paid' && getRowRemainingDue(r) > 0
    );
    if (!hasUnpaid) {
      showToast(`ສັນຍາ ${loan.id} ບໍ່ມີງວດຄ້າງຊຳລະແລ້ວ`, 'error');
      return;
    }
    setPaymentSubmitError(null);
    setBulkPaymentLoan(loan);
  };

  const handleOpenEarlyPayoff = (loan: LoanContract) => {
    const blockedReason = getPaymentBlockedReason(loan);
    if (blockedReason) {
      showToast(blockedReason, 'error');
      return;
    }
    setPaymentSubmitError(null);
    setEarlyPayoffLoan(loan);
  };

  const handleProceedBulkPaymentPin = async (params: {
    loan: LoanContract;
    installmentNos: number[];
    paymentAmount: number;
    includeLateFees: boolean;
    channel: PaymentChannel;
    overpaymentMode: BulkOverpaymentMode;
  }) => {
    const {
      loan,
      installmentNos,
      paymentAmount,
      includeLateFees,
      channel,
      overpaymentMode,
    } = params;
    setPaymentSubmitError(null);
    const blockedReason = getPaymentBlockedReason(loan);
    if (blockedReason) {
      setBulkPaymentLoan(null);
      showToast(blockedReason, 'error');
      return;
    }

    const cleanAmount = Math.max(0, Math.round(paymentAmount));
    if (devicePin === null) {
      if (pinSubmitLockRef.current) return;
      pinSubmitLockRef.current = true;
      setIsPinSubmitting(true);
      try {
        const ok = await runBulkPaymentSubmission({
          loan,
          installmentNos,
          paymentAmount: cleanAmount,
          includeLateFees,
          channel,
          overpaymentMode,
          method: 'SYSTEM',
          onError: setPaymentSubmitError,
        });
        if (ok) {
          setBulkPaymentLoan(null);
          setPaymentSubmitError(null);
        }
      } catch (err) {
        const msg = formatCloudActionError(err, 'ບັນທຶກການຊຳລະຫຼາຍງວດ');
        setPaymentSubmitError(msg);
        showToast(msg, 'error');
      } finally {
        pinSubmitLockRef.current = false;
        setIsPinSubmitting(false);
      }
      return;
    }

    setBulkPaymentLoan(null);
    setPinSubmitError(null);
    setPendingPinAction({
      type: 'BULK_PAYMENT',
      loan,
      installmentNos,
      includeLateFees,
      bulkOverpaymentMode: overpaymentMode,
      channel,
      amount: cleanAmount,
      currency: resolveCurrency(loan.currency),
    });
  };

  const handleProceedPaymentPin = async (
    loan: LoanContract,
    installmentNo: number,
    channel: PaymentChannel,
    lateFee: number,
    paymentAmount: number,
    overpaymentRule: OverpaymentRule,
    interestDiscount: number = 0,
    lateFeeDiscount: number = 0
  ) => {
    setPaymentSubmitError(null);
    const blockedReason = getPaymentBlockedReason(loan);
    if (blockedReason) {
      setCollectLoan(null);
      showToast(blockedReason, 'error');
      return;
    }
    const row = loan.schedule.find((r) => r.installmentNo === installmentNo);
    if (!row) {
      const msg = 'ບໍ່ພົບຂໍ້ມູນງວດທີ່ຕ້ອງການຊຳລະ ກະລຸນາລອງໃໝ່';
      setPaymentSubmitError(msg);
      showToast(msg, 'error');
      return;
    }

    const cleanAmount = Math.max(0, Math.round(paymentAmount));
    const cleanInterestDiscount = Math.max(0, Math.round(interestDiscount));
    const cleanLateFeeDiscount = Math.max(0, Math.round(lateFeeDiscount));

    // When no device PIN is configured, save directly without blocking behind a PIN/Biometric prompt
    if (devicePin === null) {
      if (pinSubmitLockRef.current) return;
      pinSubmitLockRef.current = true;
      setIsPinSubmitting(true);
      try {
        const ok = await runPaymentSubmission({
          loan,
          installmentNo,
          channel,
          lateFee,
          amount: cleanAmount,
          overpaymentRule,
          interestDiscount: cleanInterestDiscount,
          lateFeeDiscount: cleanLateFeeDiscount,
          method: 'SYSTEM',
          onError: setPaymentSubmitError,
        });
        if (ok) {
          setCollectLoan(null);
          setPaymentSubmitError(null);
        }
      } catch (err) {
        const msg = formatCloudActionError(err, 'ບັນທຶກການຮັບຊຳລະ');
        setPaymentSubmitError(msg);
        showToast(msg, 'error');
      } finally {
        pinSubmitLockRef.current = false;
        setIsPinSubmitting(false);
      }
      return;
    }

    setCollectLoan(null);
    setPinSubmitError(null);
    setPendingPinAction({
      type: 'PAYMENT',
      loan,
      installmentNo,
      channel,
      amount: cleanAmount,
      lateFee,
      interestDiscount: cleanInterestDiscount,
      lateFeeDiscount: cleanLateFeeDiscount,
      overpaymentRule,
    });
  };

  const handleProceedEarlyPayoffPin = async (
    loan: LoanContract,
    channel: PaymentChannel,
    discountConfig?: EarlyPayoffDiscountConfig
  ) => {
    setPaymentSubmitError(null);
    const blockedReason = getPaymentBlockedReason(loan);
    if (blockedReason) {
      setEarlyPayoffLoan(null);
      showToast(blockedReason, 'error');
      return;
    }

    // When no device PIN is configured, close account directly without blocking behind a PIN/Biometric prompt
    if (devicePin === null) {
      if (pinSubmitLockRef.current) return;
      pinSubmitLockRef.current = true;
      setIsPinSubmitting(true);
      try {
        const ok = await runEarlyPayoffSubmission({
          loan,
          channel,
          discountConfig,
          method: 'SYSTEM',
          onError: setPaymentSubmitError,
        });
        if (ok) {
          setEarlyPayoffLoan(null);
          setPaymentSubmitError(null);
        }
      } catch (err) {
        const msg = formatCloudActionError(err, 'ປິດບັນຊີກ່ອນກຳນົດ');
        setPaymentSubmitError(msg);
        showToast(msg, 'error');
      } finally {
        pinSubmitLockRef.current = false;
        setIsPinSubmitting(false);
      }
      return;
    }

    const calc = calculateEarlyPayoff(loan, getTodayIso(), discountConfig);
    setEarlyPayoffLoan(null);
    setPinSubmitError(null);
    setPendingPinAction({
      type: 'EARLY_PAYOFF',
      loan,
      channel,
      amount: calc.netPayoffAmount,
      earlyPayoffDiscount: discountConfig,
    });
  };

  const executeResetData = async (scope: ResetDataScope) => {
    if (!canManagePortfolio) return;
    setIsResetModalOpen(false);
    const nowIso = new Date().toISOString();
    const seedLoanSet = new Set(SEED_LOAN_IDS);
    const seedAuditSet = new Set(SEED_AUDIT_IDS);

    const nextLocalLoans =
      scope === 'all' ? [] : localLoans.filter((l) => !seedLoanSet.has(l.id));

    const resetLabel =
      scope === 'all'
        ? 'ລ້າງຂໍ້ມູນສັນຍາ ແລະ ປະຫວັດການຊຳລະທັງໝົດ'
        : 'ລ້າງສະເພາະຂໍ້ມູນທົດລອງ/ຕົວຢ່າງ';

    const auditEntry: AuditEntry = {
      id: `AUD-${Date.now()}`,
      timestamp: nowIso,
      officerId: currentOfficer.id,
      officerName: auditOfficerName,
      officerRole: currentOfficer.role,
      actionType: 'RESET_DATA',
      loanId: scope === 'all' ? 'SYSTEM-RESET-ALL' : 'SYSTEM-RESET-SAMPLE',
      customerName: 'ລະບົບທັງໝົດ',
      summary: `${resetLabel} · ດຳເນີນການໂດຍ ${currentOfficer.name} (${formatDateTimeLao(nowIso)})`,
      verifiedMethod: 'SYSTEM',
    };

    const nextLocalAudits =
      scope === 'all'
        ? [auditEntry]
        : [auditEntry, ...localAuditLogs.filter((entry) => !seedAuditSet.has(entry.id))];

    setLocalLoans(nextLocalLoans);
    setLocalAuditLogs(nextLocalAudits);

    if (scope === 'all') {
      setInspectedLoanId(null);
      setCollectLoan(null);
      setEarlyPayoffLoan(null);
      setPrintContractLoan(null);
      setActiveReceipt(null);
    } else if (inspectedLoanId && seedLoanSet.has(inspectedLoanId)) {
      setInspectedLoanId(null);
    }

    if (isOfflineMode) {
      if (cloudUser && activeWorkspaceId) {
        setOfflineQueue([
          {
            id: `OFF-${Date.now()}`,
            workspaceId: activeWorkspaceId,
            queuedAt: nowIso,
            type: 'RESET_DATA',
            loanId: auditEntry.loanId,
            customerName: 'ລະບົບທັງໝົດ',
            amount: 0,
            description: resetLabel,
            payload: { resetScope: scope, verifiedMethod: 'PIN' },
          },
        ]);
      } else {
        setOfflineQueue((prev) =>
          scope === 'all' ? [] : prev.filter((item) => !seedLoanSet.has(item.loanId))
        );
      }
    } else {
      setOfflineQueue((prev) =>
        scope === 'all' ? [] : prev.filter((item) => !seedLoanSet.has(item.loanId))
      );
      if (cloudUser && activeWorkspaceId) {
        setIsCloudBusy(true);
        try {
          await resetCloudWorkspaceData(
            activeWorkspaceId,
            scope,
            SEED_LOAN_IDS,
            SEED_AUDIT_IDS
          );
          await createCloudAuditEntry(activeWorkspaceId, cloudUser.uid, auditEntry);
        } catch (err) {
          const msg = formatCloudActionError(err, 'ລ້າງຂໍ້ມູນລະບົບ');
          setCloudError(msg);
          showToast(msg, 'error');
          return;
        } finally {
          setIsCloudBusy(false);
        }
      }
    }

    showToast(`${resetLabel} ສຳເລັດແລ້ວ`);
  };

  const handleSaveEditedLoan = async (updatedLoan: LoanContract) => {
    if (!canManagePortfolio) return;
    setEditingLoan(null);
    const nowIso = new Date().toISOString();
    const loanCurrency = resolveCurrency(updatedLoan.currency);
    const loanDocKey = getLoanDocKey(updatedLoan);

    const auditEntry: AuditEntry = {
      id: `AUD-${Date.now()}`,
      timestamp: nowIso,
      officerId: currentOfficer.id,
      officerName: auditOfficerName,
      officerRole: currentOfficer.role,
      actionType: 'EDIT_LOAN',
      loanId: updatedLoan.id,
      customerName: updatedLoan.customerName,
      summary: `ແກ້ໄຂຂໍ້ມູນສັນຍາ/ລູກຄ້າ (${formatCurrency(updatedLoan.principalAmount, loanCurrency)}, ${updatedLoan.termCount} ງວດ)`,
      amount: updatedLoan.principalAmount,
      currency: loanCurrency,
      verifiedMethod: 'SYSTEM',
    };

    if (!isOfflineMode && cloudUser && activeWorkspaceId) {
      setIsCloudBusy(true);
      try {
        await updateCloudLoan(activeWorkspaceId, updatedLoan, true);
        await createCloudAuditEntry(activeWorkspaceId, cloudUser.uid, auditEntry);
      } catch (err) {
        const msg = formatCloudActionError(err, 'ບັນທຶກການແກ້ໄຂ');
        setCloudError(msg);
        showToast(msg, 'error');
        return;
      } finally {
        setIsCloudBusy(false);
      }
    }

    if (!cloudUser) writeStoredLocalWorkspaceId('guest');
    setLocalLoans((prev) =>
      prev.map((l) => (getLoanDocKey(l) === loanDocKey ? updatedLoan : l))
    );

    if (isOfflineMode) {
      setOfflineQueue((prev) => [
        {
          id: `OFF-${Date.now()}`,
          ...(activeWorkspaceId ? { workspaceId: activeWorkspaceId } : {}),
          queuedAt: nowIso,
          type: 'EDIT_LOAN',
          loanId: loanDocKey,
          customerName: updatedLoan.customerName,
          amount: updatedLoan.principalAmount,
          currency: loanCurrency,
          description: `ແກ້ໄຂຂໍ້ມູນສັນຍາ ${updatedLoan.id}`,
          payload: { newLoan: updatedLoan, verifiedMethod: 'PIN' },
        },
        ...prev,
      ]);
    } else {
      setLocalAuditLogs((prev) => [auditEntry, ...prev]);
    }

    showToast(`ບັນທຶກການແກ້ໄຂສັນຍາ ${updatedLoan.customerName} ແລ້ວ`);
  };

  const executePermanentLoanDelete = async (
    loan: LoanContract,
    verifiedMethod: 'PIN' | 'BIOMETRIC' | 'SYSTEM'
  ) => {
    const nowIso = new Date().toISOString();
    const loanDocKey = getLoanDocKey(loan);
    const { hasDuplicateDisplayId, relatedEntries } = findRelatedAuditEntries(
      loan,
      auditLogs,
      allLoans
    );
    const relatedAuditDocIds = relatedEntries.map((e) => e.firestoreDocId?.trim() || e.id);
    const relatedAuditIdSet = new Set(relatedEntries.map((e) => e.id));
    const relatedDocIdSet = new Set(relatedAuditDocIds);

    const removeAuditLocally = (e: AuditEntry) => {
      if (relatedAuditIdSet.has(e.id)) return true;
      if (e.firestoreDocId && relatedDocIdSet.has(e.firestoreDocId)) return true;
      return false;
    };

    if (!isOfflineMode && cloudUser && activeWorkspaceId) {
      setIsCloudBusy(true);
      try {
        await deleteCloudLoanWithRelatedData(
          activeWorkspaceId,
          loan,
          relatedAuditDocIds,
          hasDuplicateDisplayId
        );
      } catch (err) {
        const msg = formatCloudActionError(err, 'ລຶບສັນຍາ');
        setCloudError(msg);
        showToast(msg, 'error');
        throw new Error(msg);
      } finally {
        setIsCloudBusy(false);
      }
    }

    setLocalLoans((prev) => prev.filter((item) => getLoanDocKey(item) !== loanDocKey));
    setCloudLoans((prev) =>
      prev ? prev.filter((item) => getLoanDocKey(item) !== loanDocKey) : prev
    );
    setLocalAuditLogs((prev) => prev.filter((e) => !removeAuditLocally(e)));
    setCloudAuditLogs((prev) => (prev ? prev.filter((e) => !removeAuditLocally(e)) : prev));

    if (inspectedLoanId === loanDocKey) setInspectedLoanId(null);
    if (editingLoan && getLoanDocKey(editingLoan) === loanDocKey) setEditingLoan(null);
    if (collectLoan && getLoanDocKey(collectLoan) === loanDocKey) setCollectLoan(null);
    if (earlyPayoffLoan && getLoanDocKey(earlyPayoffLoan) === loanDocKey) setEarlyPayoffLoan(null);
    if (printContractLoan && getLoanDocKey(printContractLoan) === loanDocKey) {
      setPrintContractLoan(null);
    }
    if (editingInstallment && getLoanDocKey(editingInstallment.loan) === loanDocKey) {
      setEditingInstallment(null);
    }

    if (isOfflineMode && cloudUser && activeWorkspaceId) {
      const loanCurrency = resolveCurrency(loan.currency);
      setOfflineQueue((prev) => [
        {
          id: `OFF-${Date.now()}`,
          queuedAt: nowIso,
          type: 'PERMANENT_DELETE_LOAN',
          loanId: loanDocKey,
          customerName: loan.customerName,
          amount: loan.principalAmount,
          currency: loanCurrency,
          description: `ລຶບສັນຍາຖາວອນ ${loan.id}`,
          payload: { verifiedMethod: verifiedMethod === 'BIOMETRIC' ? 'BIOMETRIC' : 'PIN' },
        },
        ...prev.filter((q) => q.loanId !== loanDocKey && q.loanId !== loan.id),
      ]);
      setDeleteTarget(null);
      showToast(`ລຶບສັນຍາ ${loan.id} ໃນເຄື່ອງແລ້ວ (ລໍຖ້າຊິ້ງລຶບ Cloud ເມື່ອອອນລາຍ)`);
      return;
    }

    setOfflineQueue((prev) =>
      prev.filter((q) => q.loanId !== loanDocKey && q.loanId !== loan.id)
    );
    setDeleteTarget(null);
    showToast(`ລຶບສັນຍາ ${loan.id} (${loan.customerName}) ແລະ ປະຫວັດທີ່ກ່ຽວຂ້ອງອອກຈາກລະບົບແລ້ວ`);
  };

  const executeSoftDeleteLoan = async (
    loan: LoanContract,
    verifiedMethod: 'PIN' | 'BIOMETRIC' | 'SYSTEM'
  ) => {
    const nowIso = new Date().toISOString();
    const loanCurrency = resolveCurrency(loan.currency);
    const amountText = formatCurrency(loan.principalAmount, loanCurrency);
    const loanDocKey = getLoanDocKey(loan);
    const expiresAt = computeTrashExpiryIso(nowIso);
    const trashedLoan: LoanContract = {
      ...loan,
      isDeleted: true,
      deletedAt: nowIso,
      deletedBy: currentOfficer.name,
      expiresAt,
    };

    const auditEntry: AuditEntry = {
      id: `AUD-${Date.now()}`,
      timestamp: nowIso,
      officerId: currentOfficer.id,
      officerName: auditOfficerName,
      officerRole: currentOfficer.role,
      actionType: 'SOFT_DELETE_LOAN',
      loanId: loan.id,
      customerName: loan.customerName,
      summary: `ຍ້າຍສັນຍາ ${loan.id} ຂອງ ${loan.customerName} (${amountText}) ເຂົ້າຖັງຂີ້ເຫຍື້ອ 30 ມື້ ໂດຍ ${currentOfficer.name}`,
      amount: loan.principalAmount,
      currency: loanCurrency,
      verifiedMethod,
    };

    if (!isOfflineMode && cloudUser && activeWorkspaceId) {
      setIsCloudBusy(true);
      try {
        await softDeleteCloudLoan(
          activeWorkspaceId,
          loanDocKey,
          {
            deletedAt: nowIso,
            deletedBy: currentOfficer.name,
            expiresAt,
          },
          trashedLoan
        );
        await createCloudAuditEntry(activeWorkspaceId, cloudUser.uid, auditEntry);
      } catch (err) {
        const msg = formatCloudActionError(err, 'ຍ້າຍສັນຍາເຂົ້າຖັງຂີ້ເຫຍື້ອ');
        setCloudError(msg);
        showToast(msg, 'error');
        throw new Error(msg);
      } finally {
        setIsCloudBusy(false);
      }
    }

    setLocalLoans((prev) =>
      prev.map((item) => (getLoanDocKey(item) === loanDocKey ? trashedLoan : item))
    );
    setCloudLoans((prev) =>
      prev ? prev.map((item) => (getLoanDocKey(item) === loanDocKey ? trashedLoan : item)) : prev
    );
    if (inspectedLoanId === loanDocKey) setInspectedLoanId(null);

    if (isOfflineMode) {
      setOfflineQueue((prev) => [
        {
          id: `OFF-${Date.now()}`,
          ...(activeWorkspaceId ? { workspaceId: activeWorkspaceId } : {}),
          queuedAt: nowIso,
          type: 'SOFT_DELETE_LOAN',
          loanId: loanDocKey,
          customerName: loan.customerName,
          amount: loan.principalAmount,
          currency: loanCurrency,
          description: `ຍ້າຍສັນຍາ ${loan.id} ເຂົ້າຖັງຂີ້ເຫຍື້ອ`,
          payload: {
            newLoan: trashedLoan,
            verifiedMethod: verifiedMethod === 'BIOMETRIC' ? 'BIOMETRIC' : 'PIN',
          },
        },
        ...prev.filter((q) => q.loanId !== loanDocKey),
      ]);
    }
    setLocalAuditLogs((prev) => [auditEntry, ...prev]);
    setDeleteTarget(null);
    showToast(`ຍ້າຍສັນຍາ ${loan.id} ໄປຖັງຂີ້ເຫຍື້ອ (ເກັບໄວ້ 30 ມື້) ແລ້ວ`);
  };

  const handleRequestDeleteLoan = (loan: LoanContract) => {
    if (!canManagePortfolio) return;
    const loanCurrency = resolveCurrency(loan.currency);
    const amountText = formatCurrency(loan.principalAmount, loanCurrency);
    setDeleteTarget({
      title: 'ຢືນຢັນການລຶບສັນຍາສິນເຊື່ອ',
      itemCode: loan.id,
      itemName: loan.customerName,
      itemAmountText: amountText,
      description: `ທ່ານຕ້ອງການລຶບສັນຍາ ${loan.id} ຂອງ ${loan.customerName} (${amountText}) ອອກຈາກລະບົບ ແລະ Cloud Firestore ແທ້ບໍ່?`,
      warningText:
        'ການລຶບນີ້ຈະລຶບສັນຍາ ຕາຕະລາງຜ່ອນຊຳລະ ແລະ ປະຫວັດການຊຳລະທີ່ກ່ຽວຂ້ອງອອກທັນທີ ແລະ ຄຳນວນຍອດລວມໃໝ່ (ບໍ່ສາມາດກູ້ຄືນໄດ້).',
      confirmButtonLabel: 'ຢືນຢັນການລຶບຖາວອນ',
      isSoftDelete: false,
      onConfirm: async (verifiedMethod) => {
        await executePermanentLoanDelete(loan, verifiedMethod);
      },
      secondaryAction: {
        label: 'ຍ້າຍເຂົ້າຖັງຂີ້ເຫຍື້ອຊົ່ວຄາວ (30 ມື້)',
        onConfirm: async (verifiedMethod) => {
          await executeSoftDeleteLoan(loan, verifiedMethod);
        },
      },
    });
  };

  const handleRestoreLoan = async (loan: LoanContract) => {
    if (!canManagePortfolio) return;
    const nowIso = new Date().toISOString();
    const loanCurrency = resolveCurrency(loan.currency);
    const loanDocKey = getLoanDocKey(loan);
    const restoredLoan: LoanContract = {
      ...loan,
      isDeleted: false,
      deletedAt: undefined,
      deletedBy: undefined,
      expiresAt: undefined,
    };

    const auditEntry: AuditEntry = {
      id: `AUD-${Date.now()}`,
      timestamp: nowIso,
      officerId: currentOfficer.id,
      officerName: auditOfficerName,
      officerRole: currentOfficer.role,
      actionType: 'RESTORE_LOAN',
      loanId: loan.id,
      customerName: loan.customerName,
      summary: `ກູ້ຄືນສັນຍາ ${loan.id} ຂອງ ${loan.customerName} (${formatCurrency(loan.principalAmount, loanCurrency)}) ຈາກຖັງຂີ້ເຫຍື້ອ`,
      amount: loan.principalAmount,
      currency: loanCurrency,
      verifiedMethod: 'SYSTEM',
    };

    if (!isOfflineMode && cloudUser && activeWorkspaceId) {
      setIsCloudBusy(true);
      try {
        await restoreCloudLoan(activeWorkspaceId, loanDocKey, restoredLoan);
        await createCloudAuditEntry(activeWorkspaceId, cloudUser.uid, auditEntry);
      } catch (err) {
        const msg = formatCloudActionError(err, 'ກູ້ຄືນສັນຍາ');
        setCloudError(msg);
        showToast(msg, 'error');
        return;
      } finally {
        setIsCloudBusy(false);
      }
    }

    setLocalLoans((prev) =>
      prev.map((item) => (getLoanDocKey(item) === loanDocKey ? restoredLoan : item))
    );
    setCloudLoans((prev) =>
      prev ? prev.map((item) => (getLoanDocKey(item) === loanDocKey ? restoredLoan : item)) : prev
    );

    if (isOfflineMode) {
      setOfflineQueue((prev) => [
        {
          id: `OFF-${Date.now()}`,
          ...(activeWorkspaceId ? { workspaceId: activeWorkspaceId } : {}),
          queuedAt: nowIso,
          type: 'RESTORE_LOAN',
          loanId: loanDocKey,
          customerName: loan.customerName,
          amount: loan.principalAmount,
          currency: loanCurrency,
          description: `ກູ້ຄືນສັນຍາ ${loan.id}`,
          payload: { newLoan: restoredLoan, verifiedMethod: 'PIN' },
        },
        ...prev,
      ]);
    }
    setLocalAuditLogs((prev) => [auditEntry, ...prev]);

    showToast(`ກູ້ຄືນສັນຍາ ${loan.customerName} (${loan.id}) ແລ້ວ`);
  };

  const handleRequestPermanentDeleteLoan = (loan: LoanContract) => {
    if (!canManagePortfolio) return;
    const loanCurrency = resolveCurrency(loan.currency);
    const amountText = formatCurrency(loan.principalAmount, loanCurrency);
    setDeleteTarget({
      title: 'ຢືນຢັນການລຶບສັນຍາຖາວອນ',
      itemCode: loan.id,
      itemName: loan.customerName,
      itemAmountText: amountText,
      description: `ທ່ານຕ້ອງການລຶບສັນຍາ ${loan.id} ຂອງ ${loan.customerName} (${amountText}) ອອກຈາກຖານຂໍ້ມູນຢ່າງຖາວອນແທ້ບໍ່?`,
      warningText:
        'ການລຶບນີ້ຈະລຶບສັນຍາ ຕາຕະລາງຜ່ອນຊຳລະ ແລະ ປະຫວັດການຊຳລະທີ່ກ່ຽວຂ້ອງອອກຢ່າງຖາວອນ ບໍ່ສາມາດກູ້ຄືນໄດ້.',
      confirmButtonLabel: 'ຢືນຢັນການລຶບຖາວອນ',
      isSoftDelete: false,
      onConfirm: async (verifiedMethod) => {
        await executePermanentLoanDelete(loan, verifiedMethod);
      },
    });
  };

  const applyInstallmentChange = async (
    loan: LoanContract,
    updatedRow: InstallmentRow,
    actionLabel: string,
    verifiedMethod: 'PIN' | 'BIOMETRIC' | 'SYSTEM' = 'SYSTEM'
  ) => {
    const nowIso = new Date().toISOString();
    const todayIso = getTodayIso();
    const loanDocKey = getLoanDocKey(loan);

    const updatedSchedule = loan.schedule.map((r) =>
      r.installmentNo === updatedRow.installmentNo ? updatedRow : r
    );
    const totalPrincipalPaid = getLoanTotalPaidPrincipal(updatedSchedule);
    const totalInterestPaid = getLoanTotalPaidInterest(updatedSchedule);
    const totalLateFeePaid = getLoanTotalPaidLateFee(updatedSchedule);
    const originalTotalInterest = updatedSchedule.reduce(
      (s, r) => s + Math.max(0, Math.round(r.originalInterestDue ?? r.interestDue)),
      0
    );
    const interestDiscountAmount = updatedSchedule.reduce(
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
    );

    const updatedLoan: LoanContract = {
      ...loan,
      schedule: updatedSchedule,
      totalPrincipalPaid,
      totalInterestPaid,
      totalLateFeePaid,
      originalTotalInterest,
      interestDiscountAmount,
      earlyPayoffClosed: updatedSchedule.every((r) => r.status === 'paid')
        ? loan.earlyPayoffClosed
        : false,
      status: deriveLoanStatus(updatedSchedule, todayIso),
    };

    const loanCurrency = resolveCurrency(loan.currency);

    const auditEntry: AuditEntry = {
      id: `AUD-${Date.now()}`,
      timestamp: nowIso,
      officerId: currentOfficer.id,
      officerName: auditOfficerName,
      officerRole: currentOfficer.role,
      actionType: 'EDIT_LOAN',
      loanId: loan.id,
      customerName: loan.customerName,
      summary: `${actionLabel} ງວດທີ #${updatedRow.installmentNo} (${loan.id})`,
      amount: updatedRow.paidAmount ?? updatedRow.totalDue,
      currency: loanCurrency,
      verifiedMethod,
    };

    if (!isOfflineMode && cloudUser && activeWorkspaceId) {
      setIsCloudBusy(true);
      try {
        await updateCloudLoan(activeWorkspaceId, updatedLoan, true);
        await createCloudAuditEntry(activeWorkspaceId, cloudUser.uid, auditEntry);
      } catch (err) {
        const msg = formatCloudActionError(err, actionLabel);
        setCloudError(msg);
        showToast(msg, 'error');
        throw new Error(msg);
      } finally {
        setIsCloudBusy(false);
      }
    }

    setLocalLoans((prev) =>
      prev.map((l) => (getLoanDocKey(l) === loanDocKey ? updatedLoan : l))
    );
    setCloudLoans((prev) =>
      prev ? prev.map((l) => (getLoanDocKey(l) === loanDocKey ? updatedLoan : l)) : prev
    );

    if (isOfflineMode) {
      setOfflineQueue((prev) => [
        {
          id: `OFF-${Date.now()}`,
          ...(activeWorkspaceId ? { workspaceId: activeWorkspaceId } : {}),
          queuedAt: nowIso,
          type: 'EDIT_LOAN',
          loanId: loanDocKey,
          customerName: updatedLoan.customerName,
          amount: updatedRow.paidAmount ?? updatedRow.totalDue,
          currency: loanCurrency,
          description: `${actionLabel} ງວດ #${updatedRow.installmentNo}`,
          payload: {
            newLoan: updatedLoan,
            verifiedMethod: verifiedMethod === 'BIOMETRIC' ? 'BIOMETRIC' : 'PIN',
          },
        },
        ...prev,
      ]);
    }
    setLocalAuditLogs((prev) => [auditEntry, ...prev]);

    showToast(`${actionLabel} ງວດທີ #${updatedRow.installmentNo} ແລ້ວ`);
  };

  const handleSaveEditedInstallment = async (loan: LoanContract, updatedRow: InstallmentRow) => {
    if (!canManagePortfolio) return;
    setEditingInstallment(null);
    await applyInstallmentChange(loan, updatedRow, 'ແກ້ໄຂລາຍການຊຳລະ');
  };

  const handleRequestDeleteInstallmentPayment = (loan: LoanContract, row: InstallmentRow) => {
    if (!canManagePortfolio) return;
    const todayIso = getTodayIso();
    const loanCurrency = resolveCurrency(loan.currency);
    const paidText = formatCurrency(row.paidAmount ?? row.totalDue, loanCurrency);
    setDeleteTarget({
      title: 'ຢືນຢັນລຶບປະຫວັດການຊຳລະງວດ',
      itemCode: `${loan.id} · ງວດ #${row.installmentNo}`,
      itemName: loan.customerName,
      itemAmountText: paidText,
      description: `ຕ້ອງການລຶບປະຫວັດການຊຳລະງວດທີ #${row.installmentNo} (${paidText}) ຂອງ ${loan.customerName} ເພື່ອກັບເປັນສະຖານະລໍຖ້າຊຳລະບໍ່?`,
      warningText: 'ການລຶບນີ້ບໍ່ສາມາດກູ້ຄືນໄດ້',
      confirmButtonLabel: 'ຢືນຢັນການລຶບ',
      isSoftDelete: false,
      onConfirm: async (verifiedMethod) => {
        const revertedRow: InstallmentRow = {
          ...row,
          status: row.dueDate < todayIso ? 'overdue' : 'pending',
          paidAmount: undefined,
          paidPrincipal: undefined,
          paidInterest: undefined,
          lateFeePaid: undefined,
          lateFeeDiscountAmount: undefined,
          paidAt: undefined,
          partialPayments: undefined,
        };
        await applyInstallmentChange(loan, revertedRow, 'ລຶບປະຫວັດການຊຳລະ', verifiedMethod);
        setDeleteTarget(null);
      },
    });
  };

  const handleSaveEditedAudit = async (updatedEntry: AuditEntry) => {
    if (!canManagePortfolio) return;
    setEditingAuditEntry(null);
    const nowIso = new Date().toISOString();

    if (isOfflineMode) {
      setLocalAuditLogs((prev) => prev.map((e) => (e.id === updatedEntry.id ? updatedEntry : e)));
      if (cloudUser && activeWorkspaceId) {
        setOfflineQueue((prev) => [
          {
            id: `OFF-${Date.now()}`,
            queuedAt: nowIso,
            type: 'EDIT_AUDIT',
            loanId: updatedEntry.firestoreDocId?.trim() || updatedEntry.id,
            customerName: updatedEntry.customerName,
            amount: updatedEntry.amount ?? 0,
            currency: resolveCurrency(updatedEntry.currency),
            description: `ແກ້ໄຂປະຫວັດ ${updatedEntry.id}`,
            payload: { auditEntry: updatedEntry, verifiedMethod: 'PIN' },
          },
          ...prev,
        ]);
      }
    } else if (cloudUser && activeWorkspaceId) {
      try {
        await updateCloudAuditEntry(activeWorkspaceId, updatedEntry);
      } catch (err) {
        const msg = formatCloudActionError(err, 'ແກ້ໄຂປະຫວັດ');
        setCloudError(msg);
        showToast(msg, 'error');
        return;
      }
      setLocalAuditLogs((prev) => prev.map((e) => (e.id === updatedEntry.id ? updatedEntry : e)));
    } else {
      setLocalAuditLogs((prev) => prev.map((e) => (e.id === updatedEntry.id ? updatedEntry : e)));
    }

    showToast(`ແກ້ໄຂປະຫວັດລາຍການ ${updatedEntry.customerName} ແລ້ວ`);
  };

  const handleRequestDeleteAudit = (entry: AuditEntry) => {
    if (!canManagePortfolio) return;
    const entryCur = resolveCurrency(entry.currency);
    const amountText =
      typeof entry.amount === 'number' ? formatCurrency(entry.amount, entryCur) : undefined;
    const auditDocId = entry.firestoreDocId?.trim() || entry.id;
    setDeleteTarget({
      title: 'ຢືນຢັນການລຶບປະຫວັດກວດທານ',
      itemCode: `${entry.loanId} (${entry.id})`,
      itemName: entry.customerName,
      itemAmountText: amountText,
      description: `ທ່ານຕ້ອງການລຶບປະຫວັດ "${entry.summary}" ຂອງ ${entry.customerName} ແທ້ບໍ່?`,
      warningText: 'ການລຶບນີ້ບໍ່ສາມາດກູ້ຄືນໄດ້',
      confirmButtonLabel: 'ຢືນຢັນການລຶບ',
      isSoftDelete: false,
      onConfirm: async () => {
        const nowIso = new Date().toISOString();

        if (!isOfflineMode && cloudUser && activeWorkspaceId) {
          setIsCloudBusy(true);
          try {
            await deleteCloudAuditEntry(activeWorkspaceId, auditDocId);
          } catch (err) {
            const msg = formatCloudActionError(err, 'ລຶບປະຫວັດ');
            setCloudError(msg);
            showToast(msg, 'error');
            throw new Error(msg);
          } finally {
            setIsCloudBusy(false);
          }
        }

        const isSameEntry = (e: AuditEntry) =>
          e.id === entry.id || (Boolean(e.firestoreDocId) && e.firestoreDocId === auditDocId);

        setLocalAuditLogs((prev) => prev.filter((e) => !isSameEntry(e)));
        setCloudAuditLogs((prev) => (prev ? prev.filter((e) => !isSameEntry(e)) : prev));

        if (isOfflineMode && cloudUser && activeWorkspaceId) {
          setOfflineQueue((prev) => [
            {
              id: `OFF-${Date.now()}`,
              ...(activeWorkspaceId ? { workspaceId: activeWorkspaceId } : {}),
              queuedAt: nowIso,
              type: 'DELETE_AUDIT',
              loanId: auditDocId,
              customerName: entry.customerName,
              amount: entry.amount ?? 0,
              currency: entryCur,
              description: `ລຶບປະຫວັດ ${entry.id}`,
              payload: { verifiedMethod: 'PIN' },
            },
            ...prev,
          ]);
        }

        setDeleteTarget(null);
        showToast(`ລຶບປະຫວັດລາຍການ ${entry.customerName} ແລ້ວ`);
      },
    });
  };

  const handlePinVerified = async (method: 'PIN' | 'BIOMETRIC') => {
    if (!pendingPinAction || pinSubmitLockRef.current) return;
    pinSubmitLockRef.current = true;
    setIsPinSubmitting(true);
    setPinSubmitError(null);

    try {
      const { type, loan, installmentNo, channel } = pendingPinAction;
      const nowIso = new Date().toISOString();

      if (type === 'PAYMENT' && loan && typeof installmentNo === 'number' && channel) {
        const ok = await runPaymentSubmission({
          loan,
          installmentNo,
          channel,
          lateFee: pendingPinAction.lateFee ?? 0,
          amount: pendingPinAction.amount,
          overpaymentRule: pendingPinAction.overpaymentRule ?? 'next_installment',
          interestDiscount: pendingPinAction.interestDiscount ?? 0,
          lateFeeDiscount: pendingPinAction.lateFeeDiscount ?? 0,
          method,
          onError: setPinSubmitError,
        });
        if (ok) {
          setPendingPinAction(null);
          setPinSubmitError(null);
        }
      } else if (
        type === 'BULK_PAYMENT' &&
        loan &&
        Array.isArray(pendingPinAction.installmentNos) &&
        pendingPinAction.installmentNos.length > 0 &&
        channel
      ) {
        const ok = await runBulkPaymentSubmission({
          loan,
          installmentNos: pendingPinAction.installmentNos,
          paymentAmount: pendingPinAction.amount,
          includeLateFees: pendingPinAction.includeLateFees ?? true,
          channel,
          overpaymentMode: pendingPinAction.bulkOverpaymentMode ?? 'cascade_next',
          method,
          onError: setPinSubmitError,
        });
        if (ok) {
          setPendingPinAction(null);
          setPinSubmitError(null);
        }
      } else if (type === 'EARLY_PAYOFF' && loan && channel) {
        const ok = await runEarlyPayoffSubmission({
          loan,
          channel,
          discountConfig: pendingPinAction.earlyPayoffDiscount,
          method,
          onError: setPinSubmitError,
        });
        if (ok) {
          setPendingPinAction(null);
          setPinSubmitError(null);
        }
      } else if (type === 'RESET_DATA' && pendingPinAction.resetScope) {
        if (!canManagePortfolio) {
          setPendingPinAction(null);
          return;
        }
      const scope = pendingPinAction.resetScope;
      const seedLoanSet = new Set(SEED_LOAN_IDS);
      const seedAuditSet = new Set(SEED_AUDIT_IDS);

      const nextLocalLoans =
        scope === 'all' ? [] : localLoans.filter((l) => !seedLoanSet.has(l.id));

      const resetLabel =
        scope === 'all'
          ? 'ລ້າງຂໍ້ມູນສັນຍາ ແລະ ປະຫວັດການຊຳລະທັງໝົດ'
          : 'ລ້າງສະເພາະຂໍ້ມູນທົດລອງ/ຕົວຢ່າງ';

      const auditEntry: AuditEntry = {
        id: `AUD-${Date.now()}`,
        timestamp: nowIso,
        officerId: currentOfficer.id,
        officerName: auditOfficerName,
        officerRole: currentOfficer.role,
        actionType: 'RESET_DATA',
        loanId: scope === 'all' ? 'SYSTEM-RESET-ALL' : 'SYSTEM-RESET-SAMPLE',
        customerName: 'ລະບົບທັງໝົດ',
        summary: `${resetLabel} · ດຳເນີນການໂດຍ ${currentOfficer.name} (${formatDateTimeLao(nowIso)})`,
        verifiedMethod: method,
      };

      const nextLocalAudits =
        scope === 'all'
          ? [auditEntry]
          : [auditEntry, ...localAuditLogs.filter((entry) => !seedAuditSet.has(entry.id))];

      setLocalLoans(nextLocalLoans);
      setLocalAuditLogs(nextLocalAudits);

      if (scope === 'all') {
        setLocalOperatingExpenses({});
        setInspectedLoanId(null);
        setCollectLoan(null);
        setBulkPaymentLoan(null);
        setEarlyPayoffLoan(null);
        setPrintContractLoan(null);
        setActiveReceipt(null);
      } else if (inspectedLoanId && seedLoanSet.has(inspectedLoanId)) {
        setInspectedLoanId(null);
      }

      if (isOfflineMode) {
        if (cloudUser && activeWorkspaceId) {
          setOfflineQueue([
            {
              id: `OFF-${Date.now()}`,
              workspaceId: activeWorkspaceId,
              queuedAt: nowIso,
              type: 'RESET_DATA',
              loanId: auditEntry.loanId,
              customerName: 'ລະບົບທັງໝົດ',
              amount: 0,
              description: resetLabel,
              payload: { resetScope: scope, verifiedMethod: method },
            },
          ]);
        } else {
          setOfflineQueue((prev) =>
            scope === 'all' ? [] : prev.filter((item) => !seedLoanSet.has(item.loanId))
          );
        }
      } else {
        setOfflineQueue((prev) =>
          scope === 'all' ? [] : prev.filter((item) => !seedLoanSet.has(item.loanId))
        );
        if (cloudUser && activeWorkspaceId) {
          setIsCloudBusy(true);
          try {
            await resetCloudWorkspaceData(
              activeWorkspaceId,
              scope,
              SEED_LOAN_IDS,
              SEED_AUDIT_IDS
            );
            await createCloudAuditEntry(activeWorkspaceId, cloudUser.uid, auditEntry);
          } catch (err) {
            const msg = formatCloudActionError(err, 'ລ້າງຂໍ້ມູນລະບົບ');
            setCloudError(msg);
            showToast(msg, 'error');
            setPendingPinAction(null);
            return;
          } finally {
            setIsCloudBusy(false);
          }
        }
      }

      setPendingPinAction(null);
      showToast(`${resetLabel} ສຳເລັດແລ້ວ · ບັນທຶກປະຫວັດໂດຍ ${currentOfficer.name}`);
    } else if (type === 'DELETE_CONFIRM' && pendingPinAction.onVerifiedDelete) {
      const cb = pendingPinAction.onVerifiedDelete;
      setPendingPinAction(null);
      await cb(method);
    }
    } catch (err) {
      const msg = formatCloudActionError(err, 'ດຳເນີນການຢືນຢັນ');
      setCloudError(msg);
      setPinSubmitError(msg);
      showToast(msg, 'error');
    } finally {
      pinSubmitLockRef.current = false;
      setIsPinSubmitting(false);
    }
  };

  const handleSyncOfflineQueue = async () => {
    if (offlineQueue.length === 0 || isOfflineMode) return;
    if (cloudUser && !isWorkspaceAccessConfirmed) {
      showToast(
        isMembershipPending
          ? 'ກຳລັງກວດສອບສິດ Workspace ຈາກ Cloud — ກະລຸນາລໍຖ້າສັກຄູ່ແລ້ວລອງຊິ້ງໃໝ່'
          : `ບັນຊີນີ້ຍັງບໍ່ມີສິດຊິ້ງຂໍ້ມູນເຂົ້າ Workspace (${activeWorkspaceId})`,
        'error'
      );
      return;
    }
    const nowIso = new Date().toISOString();

    const matchesCurrentWorkspace = (ws?: string) => {
      if (!ws || !activeWorkspaceId) return true;
      if (ws === activeWorkspaceId) return true;
      return !ws.startsWith('ws_') && `ws_${ws}` === activeWorkspaceId;
    };

    const eligibleItems = offlineQueue.filter((item) => matchesCurrentWorkspace(item.workspaceId));
    const skippedOtherItems = offlineQueue.filter(
      (item) => !matchesCurrentWorkspace(item.workspaceId)
    );

    if (eligibleItems.length === 0 && skippedOtherItems.length > 0) {
      showToast(
        `ຄິວອອບລາຍ ${skippedOtherItems.length} ລາຍການເປັນຂອງ Workspace ອື່ນ (${skippedOtherItems[0].workspaceId}) — ກະລຸນາສະຫຼັບໄປ Workspace ນັ້ນກ່ອນຊິ້ງ`,
        'error'
      );
      return;
    }

    const syncedLogs: AuditEntry[] = eligibleItems.map((item, idx) => {
      const matched = localLoans.find(
        (l) => getLoanDocKey(l) === item.loanId || l.id === item.loanId
      );
      const displayLoanId =
        item.payload.newLoan?.id ?? matched?.id ?? item.loanId;
      return {
        id: makeUniqueAuditId(String(idx)),
        timestamp: nowIso,
        officerId: currentOfficer.id,
        officerName: auditOfficerName,
        officerRole: currentOfficer.role,
        actionType:
          item.type === 'RESET_DATA'
            ? 'RESET_DATA'
            : item.type === 'REVERT_PAYMENT'
              ? 'REVERT_PAYMENT'
              : item.type === 'BULK_PAYMENT'
                ? 'COLLECT_PAYMENT'
                : 'OFFLINE_SYNC',
        loanId: displayLoanId,
        customerName: item.customerName,
        summary:
          item.type === 'RESET_DATA'
            ? `${item.description} (ຊິ້ງຈາກໂໝດອອບລາຍ · ${formatDateTimeLao(nowIso)})`
            : `ຊິ້ງຂໍ້ມູນຈາກໂໝດອອບລາຍ: ${item.description}`,
        amount: item.amount,
        ...(item.type !== 'RESET_DATA'
          ? {
              currency: resolveCurrency(item.currency ?? matched?.currency),
            }
          : {}),
        ...(item.payload.receiptNo ? { receiptNo: item.payload.receiptNo } : {}),
        verifiedMethod: item.payload.verifiedMethod,
        syncedFromOffline: true,
      };
    });

    if (cloudUser && activeWorkspaceId) {
      setIsCloudBusy(true);
      try {
        const chronologicalQueue = [...eligibleItems].reverse();
        const syncedLoanDocKeys = new Set<string>();
        for (const item of chronologicalQueue) {
          const matchingLoan = localLoans.find(
            (l) => getLoanDocKey(l) === item.loanId || l.id === item.loanId
          );
          if (item.type === 'RESET_DATA' && item.payload.resetScope) {
            if (canManagePortfolio) {
              await resetCloudWorkspaceData(
                activeWorkspaceId,
                item.payload.resetScope,
                SEED_LOAN_IDS,
                SEED_AUDIT_IDS
              );
            }
          } else if (item.type === 'UPDATE_CAPITAL' && item.payload.capitalSettings) {
            if (isAdminManager) {
              await saveWorkspaceCapitalSettings(
                activeWorkspaceId,
                cloudUser.uid,
                item.payload.capitalSettings,
                currentOfficer.name
              );
            }
          } else if (item.type === 'UPDATE_OPERATING_EXPENSE' && item.payload.operatingExpense) {
            if (isAdminManager) {
              await saveWorkspaceOperatingExpense(
                activeWorkspaceId,
                cloudUser.uid,
                item.payload.operatingExpense,
                currentOfficer.name
              );
            }
          } else if (item.type === 'UPDATE_PNL_CARRY_FORWARD') {
            if (isAdminManager) {
              if (item.payload.deleteCarryForwardKey) {
                await deleteWorkspacePnLCarryForward(
                  activeWorkspaceId,
                  item.payload.deleteCarryForwardKey
                );
              } else if (item.payload.pnlCarryForward) {
                await saveWorkspacePnLCarryForward(
                  activeWorkspaceId,
                  cloudUser.uid,
                  item.payload.pnlCarryForward,
                  currentOfficer.name
                );
              }
            }
          } else if (item.type === 'EDIT_LOAN' && item.payload.newLoan) {
            if (canManagePortfolio) {
              const key = getLoanDocKey(item.payload.newLoan);
              syncedLoanDocKeys.add(key);
              await updateCloudLoan(activeWorkspaceId, item.payload.newLoan, true);
            }
          } else if (
            (item.type === 'SOFT_DELETE_LOAN' || item.type === 'RESTORE_LOAN') &&
            item.payload.newLoan
          ) {
            if (canManagePortfolio) {
              const key = getLoanDocKey(item.payload.newLoan);
              syncedLoanDocKeys.add(key);
              await updateCloudLoan(activeWorkspaceId, item.payload.newLoan, true);
            }
          } else if (item.type === 'DELETE_LOAN' || item.type === 'PERMANENT_DELETE_LOAN') {
            if (canManagePortfolio) {
              await deleteCloudLoanWithRelatedData(
                activeWorkspaceId,
                matchingLoan ?? { id: item.loanId }
              );
            }
          } else if (item.type === 'EDIT_AUDIT' && item.payload.auditEntry) {
            if (canManagePortfolio) {
              await updateCloudAuditEntry(activeWorkspaceId, item.payload.auditEntry);
            }
          } else if (item.type === 'DELETE_AUDIT') {
            if (canManagePortfolio) {
              await deleteCloudAuditEntry(activeWorkspaceId, item.loanId);
            }
          } else if (
            item.type === 'ROLLOVER_LOAN' &&
            item.payload.closedOldLoan &&
            item.payload.newLoan
          ) {
            syncedLoanDocKeys.add(getLoanDocKey(item.payload.closedOldLoan));
            syncedLoanDocKeys.add(getLoanDocKey(item.payload.newLoan));
            await rolloverCloudLoan(
              activeWorkspaceId,
              cloudUser.uid,
              item.payload.closedOldLoan,
              item.payload.newLoan
            );
          } else if (item.type === 'NEW_LOAN' && item.payload.newLoan) {
            const latestLoanState = matchingLoan ?? item.payload.newLoan;
            const newLoanKey = getLoanDocKey(latestLoanState);
            syncedLoanDocKeys.add(newLoanKey);
            await createCloudLoan(activeWorkspaceId, cloudUser.uid, latestLoanState);
            const linkedInternalId = latestLoanState.internalId;
            if (linkedInternalId) {
              const recycledSource = localLoans.find(
                (l) => l.recycledToInternalId === linkedInternalId
              );
              if (recycledSource) {
                await archiveCloudLoan(activeWorkspaceId, getLoanDocKey(recycledSource), {
                  archivedAt: recycledSource.archivedAt || nowIso,
                  recycledToInternalId: linkedInternalId,
                });
              }
            }
          } else if (matchingLoan) {
            const matchKey = getLoanDocKey(matchingLoan);
            if (!syncedLoanDocKeys.has(matchKey)) {
              syncedLoanDocKeys.add(matchKey);
              await updateCloudLoan(activeWorkspaceId, matchingLoan);
            }
          }
        }
        for (const log of syncedLogs) {
          await createCloudAuditEntry(activeWorkspaceId, cloudUser.uid, log);
        }
      } catch (err) {
        const msg = formatCloudActionError(err, 'ຊິ້ງຂໍ້ມູນອອບລາຍ');
        setCloudError(msg);
        showToast(msg, 'error');
        return;
      } finally {
        setIsCloudBusy(false);
      }
    }

    setLocalAuditLogs((prev) => [...syncedLogs, ...prev]);
    setCloudAuditLogs((prev) => (prev ? [...syncedLogs, ...prev] : prev));
    const count = eligibleItems.length;
    setOfflineQueue(skippedOtherItems);
    if (skippedOtherItems.length > 0) {
      showToast(`ຊິ້ງ ${count} ລາຍການສຳເລັດ (ຍັງເຫຼືອ ${skippedOtherItems.length} ລາຍການຂອງ Workspace ອື່ນ)`);
    } else {
      showToast(`ຊິ້ງຂໍ້ມູນອອບລາຍ ${count} ລາຍການເຂົ້າລະບົບຫຼັກສຳເລັດແລ້ວ`);
    }
  };

  const handleUnlockDigit = (d: string) => {
    if (unlockPin.length >= 4) return;
    const next = unlockPin + d;
    setUnlockPin(next);
    setUnlockError(null);
    if (next.length === 4) {
      if (next === currentOfficer.pin) {
        setIsScreenLocked(false);
        setUnlockPin('');
      } else {
        setUnlockError('ລະຫັດ PIN ບໍ່ຖືກຕ້ອງ');
        setTimeout(() => setUnlockPin(''), 350);
      }
    }
  };

  const handleOpenContractReceipt = (loan: LoanContract, targetRow?: InstallmentRow) => {
    const cur = resolveCurrency(loan.currency);
    const paidRows = loan.schedule.filter(
      (r) =>
        r.status === 'paid' ||
        r.status === 'partial' ||
        (r.paidAmount ?? 0) > 0 ||
        (r.partialPayments && r.partialPayments.length > 0)
    );
    const row = targetRow ?? paidRows[paidRows.length - 1];
    if (!row) {
      showToast('ສັນຍານີ້ຍັງບໍ່ທັນມີປະຫວັດການຊຳລະເງິນ');
      return;
    }

    const latestPartial =
      row.partialPayments && row.partialPayments.length > 0
        ? row.partialPayments[row.partialPayments.length - 1]
        : undefined;

    const remainingTotalsAfter = getLoanRemainingTotals(loan);
    const rowRemainingAfter = row.status === 'paid' ? 0 : getRowRemainingDue(row);
    const isPartialRow = row.status === 'partial' && rowRemainingAfter > 0;
    const paidBase = getRowPaidBaseTotal(row);

    const receiptNo =
      latestPartial?.receiptNo ||
      `RC-${loan.id.replace(/[^A-Z0-9]/gi, '').slice(-6)}-${String(row.installmentNo).padStart(2, '0')}`;
    const timestamp = latestPartial?.timestamp || row.paidAt || loan.createdAt;
    const principalPaid = latestPartial?.principalPaid ?? row.paidPrincipal ?? Math.min(row.principalDue, paidBase);
    const interestPaid = latestPartial?.interestPaid ?? row.paidInterest ?? Math.max(0, paidBase - principalPaid);
    const lateFeePaid = latestPartial?.lateFeePaid ?? row.lateFeePaid ?? 0;
    const totalPaid =
      latestPartial?.amount ??
      row.paidAmount ??
      principalPaid + interestPaid + lateFeePaid;

    const rowOrigInt =
      latestPartial?.originalInterestDueBefore ??
      (typeof row.originalInterestDue === 'number' && row.originalInterestDue > row.interestDue
        ? row.originalInterestDue
        : undefined);
    const rowDiscount =
      latestPartial?.interestDiscountApplied ??
      (typeof row.interestDiscountAmount === 'number' && row.interestDiscountAmount > 0
        ? row.interestDiscountAmount
        : undefined);
    const hasRowLevelDiscount = typeof rowDiscount === 'number' && rowDiscount > 0;
    const isLegacyEarlyPayoffSummary =
      Boolean(loan.earlyPayoffClosed) &&
      !targetRow &&
      !hasRowLevelDiscount &&
      (loan.earlyPayoffRebate ?? 0) > 0;
    const effectiveDiscount = hasRowLevelDiscount
      ? rowDiscount
      : isLegacyEarlyPayoffSummary
        ? loan.earlyPayoffRebate
        : undefined;
    const effectiveOriginalInterest = hasRowLevelDiscount
      ? rowOrigInt ?? interestPaid + rowDiscount!
      : isLegacyEarlyPayoffSummary && effectiveDiscount
        ? interestPaid + effectiveDiscount
        : undefined;

    const rowLateFeeDiscount =
      latestPartial?.lateFeeDiscountApplied ??
      (typeof row.lateFeeDiscountAmount === 'number' && row.lateFeeDiscountAmount > 0
        ? row.lateFeeDiscountAmount
        : undefined);
    const rowOrigLateFee =
      latestPartial?.originalLateFeeBefore ??
      (rowLateFeeDiscount && rowLateFeeDiscount > 0
        ? lateFeePaid + rowLateFeeDiscount
        : undefined);

    const latestBatchReceiptNo = latestPartial?.receiptNo?.trim();
    if (latestBatchReceiptNo) {
      const batches = extractLoanPaymentBatches(loan);
      const matchedBatch = batches.find((b) => b.receiptNo === latestBatchReceiptNo);
      if (matchedBatch && matchedBatch.isBulk) {
        handleOpenBatchReceipt(loan, latestBatchReceiptNo);
        return;
      }
    }

    setActiveReceipt({
      receiptNo,
      timestamp,
      loanId: loan.id,
      loanDocKey: getLoanDocKey(loan),
      customerName: loan.customerName,
      customerPhone: loan.customerPhone,
      currency: cur,
      installmentLabel:
        loan.earlyPayoffClosed && !targetRow
          ? 'ຊຳລະປິດບັນຊີກ່ອນກຳນົດ'
          : isPartialRow
            ? `ງວດທີ ${row.installmentNo} / ${loan.termCount} (ຈ່າຍບາງສ່ວນ)`
            : `ງວດທີ ${row.installmentNo} / ${loan.termCount}`,
      principalPaid,
      interestPaid,
      ...(effectiveOriginalInterest !== undefined ? { originalInterest: effectiveOriginalInterest } : {}),
      ...(effectiveDiscount && effectiveDiscount > 0 ? { interestDiscount: effectiveDiscount } : {}),
      ...(rowOrigLateFee !== undefined ? { originalLateFee: rowOrigLateFee } : {}),
      ...(rowLateFeeDiscount && rowLateFeeDiscount > 0
        ? { lateFeeDiscount: rowLateFeeDiscount }
        : {}),
      lateFeePaid: lateFeePaid > 0 ? lateFeePaid : undefined,
      rebateGiven:
        effectiveDiscount && effectiveDiscount > 0 && loan.earlyPayoffClosed
          ? effectiveDiscount
          : undefined,
      totalPaid,
      remainingPrincipalAfter: remainingTotalsAfter.remainingPrincipal,
      remainingInterestAfter: remainingTotalsAfter.remainingInterest,
      remainingTotalAfter: remainingTotalsAfter.remainingTotal,
      remainingInstallmentBalanceAfter: isPartialRow ? rowRemainingAfter : undefined,
      isPartialPayment: isPartialRow,
      channel: latestPartial?.channel ?? 'cash',
      officerName: '',
      isEarlyPayoff: Boolean(loan.earlyPayoffClosed),
      isOfflinePending: false,
    });
  };

  const handleOpenBatchReceipt = (loan: LoanContract, receiptNo: string) => {
    const cur = resolveCurrency(loan.currency);
    const batch = extractLoanPaymentBatches(loan).find((b) => b.receiptNo === receiptNo);
    if (!batch) {
      showToast(`ບໍ່ພົບຂໍ້ມູນໃບຮັບເງິນ ${receiptNo}`, 'error');
      return;
    }
    const remTotals = getLoanRemainingTotals(loan);
    const matchedAudit = auditLogs.find((a) => a.receiptNo === receiptNo);
    setActiveReceipt({
      receiptNo: batch.receiptNo,
      timestamp: batch.timestamp,
      loanId: loan.id,
      loanDocKey: getLoanDocKey(loan),
      customerName: loan.customerName,
      customerPhone: loan.customerPhone,
      currency: cur,
      installmentLabel: batch.isBulk
        ? `ຊຳລະຫຼາຍງວດ (${batch.installmentRangeLabel} · ${batch.installments.length} ງວດ)`
        : `${batch.installmentRangeLabel} / ${loan.termCount}`,
      principalPaid: batch.principalPaid,
      interestPaid: batch.interestPaid,
      lateFeePaid: batch.lateFeePaid > 0 ? batch.lateFeePaid : undefined,
      totalPaid: batch.totalAmount,
      remainingPrincipalAfter: remTotals.remainingPrincipal,
      remainingInterestAfter: remTotals.remainingInterest,
      remainingTotalAfter: remTotals.remainingTotal,
      isBulkPayment: batch.isBulk,
      bulkInstallments: batch.installments,
      channel: batch.channel,
      officerName: matchedAudit?.officerName || '',
      isEarlyPayoff: Boolean(loan.earlyPayoffClosed && batch.note?.includes('ປິດບັນຊີ')),
      isOfflinePending: false,
    });
  };

  const navItems: { key: ActiveTab; label: string; shortLabel: string; icon: typeof LayoutDashboard }[] = [
    { key: 'dashboard', label: 'ພາບລວມ', shortLabel: 'ພາບລວມ', icon: LayoutDashboard },
    { key: 'contracts', label: 'ສັນຍາສິນເຊື່ອ', shortLabel: 'ສັນຍາ', icon: FileText },
    { key: 'simulator', label: 'ສ້າງ ແລະ ຈຳລອງ', shortLabel: 'ຈຳລອງ', icon: Calculator },
    { key: 'reports', label: 'ລາຍງານ & ວິເຄາະ', shortLabel: 'ລາຍງານ', icon: BarChart3 },
    { key: 'notifications', label: 'ແຈ້ງເຕືອນ', shortLabel: 'ເຕືອນ', icon: Bell },
    { key: 'trash', label: 'ຖັງຂີ້ເຫຍື້ອ', shortLabel: 'ຖັງລຶບ', icon: Trash2 },
    { key: 'audit', label: 'Cloud & ກວດທານ', shortLabel: 'Cloud', icon: ShieldCheck },
  ];

  const activeTitle = navItems.find((n) => n.key === activeTab)?.label ?? 'ພາບລວມ';

  return (
    <div className="relative min-h-screen text-[#1F2937] flex overflow-x-clip max-w-full">
      {/* Subtle Animated Soft Pastel Ambient Blobs */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden print:hidden"
      >
        <div className="animate-ambient-slow absolute -top-28 -left-24 w-[460px] h-[460px] rounded-full bg-[#BAE6FD]/45 blur-3xl" />
        <div className="animate-ambient-reverse absolute -top-20 right-[-6%] w-[460px] h-[460px] rounded-full bg-[#FDE68A]/40 blur-3xl" />
        <div className="animate-ambient-slow absolute top-[45%] left-[12%] w-[380px] h-[380px] rounded-full bg-[#FED7AA]/35 blur-3xl" />
        <div className="animate-ambient-reverse absolute bottom-[-10%] right-[12%] w-[480px] h-[420px] rounded-full bg-[#FBCFE8]/35 blur-3xl" />
      </div>

      {/* Desktop Frosted Pastel Glass Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white/75 backdrop-blur-2xl border-r border-white/85 shadow-[6px_0_28px_-14px_rgba(24,24,27,0.08)] z-30">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-zinc-200/70">
          <ChampaLogo size={40} className="shrink-0" />
          <div className="min-w-0">
            <span className="block text-base font-bold tracking-tight text-[#18181B] whitespace-nowrap truncate">
              ຈຳປາ ລາຍວັນ
            </span>
            <span className="block text-[10px] font-semibold tracking-wider text-[#D97706] uppercase truncate">
              CHAMPA LAIYVAN
            </span>
          </div>
        </div>

        <nav className="flex-1 p-3.5 space-y-1.5" aria-label="ເມນູຫຼັກ">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`group btn-tactile w-full flex items-center justify-between gap-3 px-3.5 py-2.5 min-h-[44px] rounded-2xl text-sm font-medium cursor-pointer ${
                  isActive
                    ? 'bg-[#18181B] text-white shadow-[0_10px_22px_-8px_rgba(24,24,27,0.34)]'
                    : 'text-[#4B5563] hover:bg-white/75 hover:text-[#18181B] border border-transparent hover:border-white/90'
                }`}
              >
                <span className="flex items-center gap-3 whitespace-nowrap">
                  <Icon
                    strokeWidth={1.9}
                    className={`w-4.5 h-4.5 shrink-0 transition-transform duration-200 group-hover:scale-105 ${
                      isActive ? 'text-[#F59E0B]' : 'text-[#6B7280]'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </span>
                {item.key === 'notifications' && dueNotificationCount > 0 && (
                  <span
                    className={`font-num text-xs font-bold tabular-nums ${
                      isActive ? 'text-[#F59E0B]' : 'text-[#EA580C]'
                    }`}
                  >
                    {dueNotificationCount}
                  </span>
                )}
                {item.key === 'trash' && trashedLoans.length > 0 && (
                  <span
                    className={`font-num text-xs font-bold tabular-nums ${
                      isActive ? 'text-red-300' : 'text-[#DC2626]'
                    }`}
                  >
                    {trashedLoans.length}
                  </span>
                )}
                {item.key === 'audit' && offlineQueue.length > 0 && (
                  <span
                    className={`font-num text-xs font-bold tabular-nums ${
                      isActive ? 'text-[#F59E0B]' : 'text-[#D97706]'
                    }`}
                  >
                    {offlineQueue.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Cloud Auth Account + Role Badge + Screen Lock */}
        <div className="p-4 border-t border-zinc-200/70 space-y-3">
          {cloudUser ? (
            <div className="rounded-2xl bg-white/70 border border-white/90 p-3 space-y-2 shadow-2xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#1F2937] truncate">
                    {currentOfficer.name}
                  </div>
                  <div className="text-[11px] text-[#6B7280] truncate">
                    {cloudUser.email || cloudUser.uid}
                  </div>
                </div>
                <TactileIconBadge icon={Cloud} tone="amber" size="xs" rounded="lg" />
              </div>
              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-zinc-200/70">
                <span className="text-[11px] font-semibold text-[#D97706] truncate">
                  {currentOfficer.role}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('audit')}
                  className="text-[11px] font-semibold text-[#18181B] hover:underline shrink-0 cursor-pointer"
                >
                  ຈັດການ
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSignInGoogle}
              className="btn-tactile w-full flex items-center justify-center gap-2 px-3 py-2.5 min-h-[42px] text-xs font-medium text-white bg-[#18181B] hover:bg-[#27272A] rounded-full cursor-pointer shadow-xs"
            >
              <Cloud className="w-4 h-4 shrink-0 text-[#F59E0B]" aria-hidden="true" />
              <span>ເຂົ້າສູ່ລະບົບດ້ວຍ Google</span>
            </button>
          )}

          <PWAInstallButton />

          <button
            type="button"
            onClick={() => setIsScreenLocked(true)}
            className="btn-tactile w-full flex items-center justify-center gap-2 px-3 py-2 min-h-[40px] text-xs font-medium text-[#1F2937] bg-white/80 hover:bg-white border border-white/90 rounded-full cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5 text-[#D97706]" aria-hidden="true" />
            <span>ລັອກໜ້າຈໍຄວາມປອດໄພ</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="relative z-10 flex-1 lg:pl-64 flex flex-col min-w-0 max-w-full">
        {/* Top Frosted Glass Bar */}
        <header className="sticky top-0 z-20 min-h-[56px] lg:h-16 bg-white/75 backdrop-blur-2xl border-b border-white/85 shadow-[0_4px_18px_-10px_rgba(24,24,27,0.08)] px-4 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <ChampaLogo size={32} className="lg:hidden shrink-0" />
            <span className="lg:hidden font-bold text-sm text-[#18181B] whitespace-nowrap tracking-tight">
              ຈຳປາ ລາຍວັນ
            </span>
            <span className="hidden sm:inline lg:hidden text-zinc-300" aria-hidden="true">/</span>
            <span className="hidden sm:inline text-sm font-semibold text-[#1F2937] truncate">
              {activeTitle}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton compact />

            {/* Cloud Sync Status / Connect Button */}
            {cloudUser ? (
              <button
                type="button"
                onClick={() => setActiveTab('audit')}
                className="btn-tactile inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] text-xs font-semibold rounded-full bg-amber-50/90 hover:bg-amber-100/90 border border-amber-200/80 text-[#B45309] whitespace-nowrap cursor-pointer"
              >
                <Cloud className="w-4 h-4 text-[#D97706] shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Cloud Sync</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignInGoogle}
                className="btn-tactile inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] text-xs font-medium rounded-full bg-[#18181B] hover:bg-[#27272A] text-white whitespace-nowrap cursor-pointer shadow-xs"
              >
                <CloudOff className="w-4 h-4 shrink-0 text-[#F59E0B]" aria-hidden="true" />
                <span className="hidden sm:inline">ເຊື່ອມຕໍ່ Cloud</span>
                <span className="sm:hidden">Cloud</span>
              </button>
            )}

            {/* Connection / Offline Mode Toggle */}
            <button
              type="button"
              onClick={() => setIsOfflineMode((prev) => !prev)}
              title="ສະຫຼັບໂໝດອອນລາຍ / ອອບລາຍ"
              className={`btn-tactile inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] text-xs font-medium rounded-full border whitespace-nowrap cursor-pointer ${
                isOfflineMode
                  ? 'bg-amber-50/90 border-amber-200/80 text-[#B45309]'
                  : 'bg-white/80 border-white/90 text-[#1F2937] hover:bg-white'
              }`}
            >
              {isOfflineMode ? (
                <>
                  <WifiOff className="w-4 h-4 text-[#D97706] shrink-0" aria-hidden="true" />
                  <span className="hidden xs:inline sm:inline">ອອບລາຍ</span>
                </>
              ) : (
                <>
                  <Wifi className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">ອອນລາຍ</span>
                </>
              )}
              {offlineQueue.length > 0 && (
                <span className="font-num text-[#D97706] font-semibold">
                  ({offlineQueue.length})
                </span>
              )}
            </button>

            {offlineQueue.length > 0 && !isOfflineMode && (
              <button
                type="button"
                onClick={handleSyncOfflineQueue}
                className="btn-tactile inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] text-xs font-semibold bg-[#D97706] hover:bg-[#B45309] text-white rounded-full whitespace-nowrap cursor-pointer shadow-xs"
              >
                <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">ຊິ້ງຂໍ້ມູນ</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsScreenLocked(true)}
              aria-label="ລັອກໜ້າຈໍ"
              className="btn-tactile lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-white/80 border border-white/90 text-[#1F2937] hover:bg-white cursor-pointer"
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Floating Toast Notification (Success / Error) */}
        {toastNotice && (
          <div
            role="status"
            aria-live="polite"
            className={`fixed top-4 right-3 left-3 sm:left-auto sm:right-6 z-[60] max-w-md p-3.5 sm:p-4 rounded-2xl border shadow-xl backdrop-blur-xl flex items-start justify-between gap-3 text-xs sm:text-sm font-medium print:hidden ${
              toastNotice.tone === 'error'
                ? 'bg-red-50/95 border-red-300 text-[#B91C1C]'
                : 'bg-emerald-50/95 border-emerald-200 text-emerald-800'
            }`}
          >
            <span className="break-words min-w-0 leading-relaxed">{toastNotice.message}</span>
            <div className="flex items-center gap-2 shrink-0">
              {toastNotice.actionLabel && toastNotice.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    const fn = toastNotice.onAction;
                    setToastNotice(null);
                    fn?.();
                  }}
                  className="px-2.5 py-1 rounded-full bg-white/90 hover:bg-white border border-current/25 text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  {toastNotice.actionLabel}
                </button>
              )}
              <button
                type="button"
                onClick={() => setToastNotice(null)}
                className="text-xs font-semibold opacity-75 hover:opacity-100 shrink-0 cursor-pointer"
              >
                ປິດ
              </button>
            </div>
          </div>
        )}

        {cloudError && (
          <div className="mx-3.5 sm:mx-6 mt-4 p-4 rounded-2xl bg-red-50/85 border border-red-200/80 text-xs text-red-700 flex items-center justify-between gap-3 shadow-xs backdrop-blur-md">
            <span className="break-words min-w-0">{cloudError}</span>
            <button
              type="button"
              onClick={() => setCloudError(null)}
              className="btn-tactile min-h-[44px] px-2 text-xs font-semibold text-red-700 hover:underline shrink-0 cursor-pointer"
            >
              ປິດ
            </button>
          </div>
        )}

        {/* Prompt to Sign In with Google when not yet authenticated */}
        {authReady && !cloudUser && (
          <div className="mx-3.5 sm:mx-6 mt-4 p-4 rounded-2xl bg-white/78 backdrop-blur-xl border border-white/85 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs sm:text-sm text-[#4B5563]">
              <span className="font-semibold text-[#18181B]">ເຂົ້າສູ່ລະບົບດ້ວຍບັນຊີ Google:</span>{' '}
              ເພື່ອຊິ້ງຂໍ້ມູນຂຶ້ນ Cloud ອັດຕະໂນມັດ
            </div>
            <button
              type="button"
              onClick={handleSignInGoogle}
              className="btn-tactile min-h-[44px] px-4 py-2 bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-medium rounded-full whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              ເຂົ້າສູ່ລະບົບດ້ວຍ Google
            </button>
          </div>
        )}

        {/* Safe Local vs Cloud Conflict / Merge Prompt */}
        {cloudUser &&
          hasWorkspaceAccess &&
          cloudLoans !== null &&
          pendingLocalMergeLoans.length > 0 &&
          !isOfflineMode && (
          <div className="mx-3.5 sm:mx-6 mt-4 p-4 rounded-2xl bg-amber-50/90 backdrop-blur-xl border border-amber-200/90 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="text-xs sm:text-sm text-[#92400E]">
              <span className="font-semibold text-[#18181B]">
                ພົບສັນຍາໃນເຄື່ອງ ({pendingLocalMergeLoans.length} ສັນຍາ) ທີ່ຍັງບໍ່ມີໃນ Cloud:
              </span>{' '}
              ເລືອກວິທີຈັດການເພື່ອບໍ່ໃຫ້ທັບຂໍ້ມູນເດີມໃນ Cloud
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {canCollectPayments && (
                <button
                  type="button"
                  onClick={handleUploadLocalToCloud}
                  disabled={isCloudBusy}
                  className="btn-tactile min-h-[40px] px-4 py-1.5 bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-medium rounded-full whitespace-nowrap cursor-pointer shadow-xs disabled:opacity-50"
                >
                  {isCloudBusy
                    ? 'ກຳລັງອັບໂຫຼດ...'
                    : `ເພີ່ມສະເພາະສັນຍາໃໝ່ (${pendingLocalMergeLoans.length}) ຂຶ້ນ Cloud`}
                </button>
              )}
              <button
                type="button"
                onClick={handleUseCloudDataOnly}
                disabled={isCloudBusy}
                className="btn-tactile min-h-[40px] px-4 py-1.5 bg-white/90 hover:bg-white border border-amber-300/80 text-[#18181B] text-xs font-medium rounded-full whitespace-nowrap cursor-pointer"
              >
                ໃຊ້ຂໍ້ມູນຈາກ Cloud ຢ່າງດຽວ
              </button>
            </div>
          </div>
        )}

        {/* Prompt to upload real local data only if Cloud workspace is empty and local has real non-seed contracts */}
        {cloudUser &&
          canCollectPayments &&
          hasWorkspaceAccess &&
          cloudLoans !== null &&
          cloudLoans.length === 0 &&
          realLocalLoans.length > 0 &&
          pendingLocalMergeLoans.length === 0 &&
          !isOfflineMode && (
          <div className="mx-3.5 sm:mx-6 mt-4 p-4 rounded-2xl bg-white/78 backdrop-blur-xl border border-white/85 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs sm:text-sm text-[#4B5563]">
              <span className="font-semibold text-[#18181B]">ຖານຂໍ້ມູນ Cloud ຍັງວ່າງ:</span>{' '}
              ອັບໂຫຼດຂໍ້ມູນໃນເຄື່ອງ ({realLocalLoans.length} ສັນຍາ) ຂຶ້ນ Cloud ຫຼື ເລີ່ມໃຊ້ຂໍ້ມູນ Cloud
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleUploadLocalToCloud}
                disabled={isCloudBusy}
                className="btn-tactile min-h-[44px] px-4 py-2 bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-medium rounded-full whitespace-nowrap cursor-pointer shadow-xs"
              >
                {isCloudBusy ? 'ກຳລັງອັບໂຫຼດ...' : 'ອັບໂຫຼດຂຶ້ນ Cloud'}
              </button>
              <button
                type="button"
                onClick={handleUseCloudDataOnly}
                disabled={isCloudBusy}
                className="btn-tactile min-h-[44px] px-4 py-2 bg-white/85 hover:bg-white border border-zinc-200 text-[#18181B] text-xs font-medium rounded-full whitespace-nowrap cursor-pointer"
              >
                ໃຊ້ຂໍ້ມູນ Cloud (ວ່າງ)
              </button>
            </div>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 px-4 py-6 sm:px-7 sm:py-7 pb-[calc(6.75rem+env(safe-area-inset-bottom))] lg:pb-12 max-w-7xl w-full mx-auto overflow-x-hidden">
          {activeTab === 'dashboard' && (
            <DashboardView
              loans={loans}
              capitalSettings={capitalSettings}
              operatingExpenses={operatingExpenses}
              pnlCarryForwards={pnlCarryForwards}
              canEditCapital={canManagePortfolio}
              isAdminManager={canManagePortfolio}
              onUpdateCapitalSettings={handleUpdateCapitalSettings}
              onUpdateActualBalance={handleUpdateActualBalance}
              onCollectPayment={handleOpenCollectPayment}
              onEarlyPayoff={handleOpenEarlyPayoff}
              onRolloverLoan={(loan) => setRolloverLoan(loan)}
              onInspectLoan={(loan) => setInspectedLoanId(getLoanDocKey(loan))}
              onOpenReceipt={(loan) => handleOpenContractReceipt(loan)}
              onPrintContract={(loan) => setPrintContractLoan(loan)}
              onEditLoan={(loan) => setEditingLoan(loan)}
              onDeleteLoan={handleRequestDeleteLoan}
              onNavigateTab={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'contracts' && (
            <DashboardView
              loans={loans}
              capitalSettings={capitalSettings}
              operatingExpenses={operatingExpenses}
              pnlCarryForwards={pnlCarryForwards}
              canEditCapital={canManagePortfolio}
              isAdminManager={canManagePortfolio}
              onUpdateCapitalSettings={handleUpdateCapitalSettings}
              onUpdateActualBalance={handleUpdateActualBalance}
              onCollectPayment={handleOpenCollectPayment}
              onEarlyPayoff={handleOpenEarlyPayoff}
              onRolloverLoan={(loan) => setRolloverLoan(loan)}
              onInspectLoan={(loan) => setInspectedLoanId(getLoanDocKey(loan))}
              onOpenReceipt={(loan) => handleOpenContractReceipt(loan)}
              onPrintContract={(loan) => setPrintContractLoan(loan)}
              onEditLoan={(loan) => setEditingLoan(loan)}
              onDeleteLoan={handleRequestDeleteLoan}
              onNavigateTab={(tab) => setActiveTab(tab)}
              showPortfolioHeader
            />
          )}

          {activeTab === 'simulator' && (
            <LoanSimulatorView
              currentOfficer={currentOfficer}
              isOfflineMode={isOfflineMode}
              canCreateLoans={canCollectPayments}
              existingLoans={allLoans}
              onCreateLoan={handleCreateLoan}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsView
              loans={loans}
              capitalSettings={capitalSettings}
              operatingExpenses={operatingExpenses}
              pnlCarryForwards={pnlCarryForwards}
              canEditCapital={!cloudUser || isAdminManager}
              onUpdateCapitalSettings={handleUpdateCapitalSettings}
              onUpdateActualBalance={handleUpdateActualBalance}
              onSaveOperatingExpense={handleSaveOperatingExpense}
              onSaveCarryForward={handleSaveCarryForward}
              onDeleteCarryForward={handleDeleteCarryForward}
            />
          )}

          {activeTab === 'notifications' && (
            <NotificationsView
              loans={loans}
              onCollectPayment={handleOpenCollectPayment}
              onInspectLoan={(loan) => setInspectedLoanId(getLoanDocKey(loan))}
            />
          )}

          {activeTab === 'trash' && (
            <TrashView
              trashedLoans={trashedLoans}
              isAdminManager={canManagePortfolio}
              onRestoreLoan={handleRestoreLoan}
              onPermanentDeleteLoan={handleRequestPermanentDeleteLoan}
            />
          )}

          {activeTab === 'audit' && (
            <AuditAndSyncView
              auditLogs={auditLogs}
              offlineQueue={offlineQueue}
              isOfflineMode={isOfflineMode}
              onToggleOfflineMode={() => setIsOfflineMode((prev) => !prev)}
              onSyncNow={handleSyncOfflineQueue}
              cloudUser={
                cloudUser
                  ? {
                      uid: cloudUser.uid,
                      email: cloudUser.email,
                      displayName: cloudUser.displayName,
                    }
                  : null
              }
              workspaceId={activeWorkspaceId}
              sharedTeamWorkspaceId={SHARED_TEAM_WORKSPACE_ID}
              isSharedTeamWorkspace={isSharedTeamWorkspace}
              workspaceOwnerId={workspaceMeta?.ownerId || ''}
              assignedWorkspaces={assignedWorkspaces}
              hasWorkspaceAccess={hasWorkspaceAccess}
              isCheckingWorkspaceAccess={isMembershipPending}
              members={workspaceMembers}
              updatingMemberId={updatingMemberId}
              onSignInGoogle={handleSignInGoogle}
              onSignOutGoogle={handleSignOutGoogle}
              onUploadLocalToCloud={handleUploadLocalToCloud}
              onJoinWorkspace={handleJoinWorkspace}
              onAddMember={handleAddMember}
              onUpdateMemberRole={handleUpdateMemberRole}
              onDeleteMember={handleDeleteMember}
              cloudLoansCount={cloudLoans?.length ?? 0}
              localLoansCount={realLocalLoans.length}
              isCloudBusy={isCloudBusy}
              currentOfficer={currentOfficer}
              canManage={canManagePortfolio}
              canUploadBackup={canCollectPayments}
              onOpenResetModal={() => {
                if (canManagePortfolio) {
                  setIsResetModalOpen(true);
                }
              }}
              onEditAuditEntry={(entry) => setEditingAuditEntry(entry)}
              onDeleteAuditEntry={handleRequestDeleteAudit}
              onRevertAuditPayment={handleRevertAuditPayment}
              canRevertAuditEntry={canRevertAuditEntry}
              hasLegacyContractIds={hasLegacyIds}
              onMigrateLegacyContractIds={handleMigrateLegacyIds}
            />
          )}
        </main>
      </div>

      {/* Floating Mobile Dock */}
      <nav
        aria-label="ເມນູມືຖື"
        className="lg:hidden fixed inset-x-2.5 bottom-[max(0.7rem,env(safe-area-inset-bottom))] z-30 glass-dock rounded-full px-1.5 py-1.5 grid grid-cols-7 items-center print:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.key;
          const badgeCount =
            item.key === 'notifications'
              ? dueNotificationCount
              : item.key === 'trash'
                ? trashedLoans.length
                : item.key === 'audit'
                  ? offlineQueue.length
                  : 0;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setActiveTab(item.key)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-h-[48px] px-0.5 rounded-full flex flex-col items-center justify-center gap-0.5 text-[10px] sm:text-[11px] leading-tight font-medium relative active:scale-[0.97] transition-all duration-200 cursor-pointer ${
                isActive
                  ? 'bg-[#18181B] text-white font-semibold shadow-[0_8px_18px_-4px_rgba(24,24,27,0.34)]'
                  : 'text-[#4B5563] hover:text-[#18181B] hover:bg-white/75'
              }`}
            >
              <span className="relative inline-flex items-center justify-center">
                <Icon
                  className={`w-[17px] h-[17px] shrink-0 transition-transform duration-200 ${
                    isActive ? 'text-[#F59E0B] scale-105' : ''
                  }`}
                  aria-hidden="true"
                />
                {badgeCount > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[15px] h-[15px] px-0.5 rounded-full bg-[#EA580C] text-white font-num tabular-nums text-[9px] font-bold flex items-center justify-center shadow-xs">
                    {badgeCount > 99 ? '99+' : badgeCount}
                  </span>
                )}
              </span>
              <span className="whitespace-nowrap text-center leading-[1.15]">{item.shortLabel}</span>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="w-3.5 h-[2px] rounded-full bg-[#F59E0B]"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Loan Detail / Amortization Schedule Drawer */}
      <LoanDetailDrawer
        loan={inspectedLoan}
        currentOfficer={currentOfficer}
        canManage={canManagePortfolio}
        onClose={() => setInspectedLoanId(null)}
        onCollectPayment={handleOpenCollectPayment}
        onBulkPayment={handleOpenBulkPayment}
        onEarlyPayoff={handleOpenEarlyPayoff}
        onRolloverLoan={(loan) => setRolloverLoan(loan)}
        onInspectLoanByDocKey={(docKey) => setInspectedLoanId(docKey)}
        onPrintContract={(loan) => setPrintContractLoan(loan)}
        onOpenRowReceipt={(loan, row) => handleOpenContractReceipt(loan, row)}
        onOpenBatchReceipt={handleOpenBatchReceipt}
        onRevertPaymentBatch={handleRequestRevertPaymentBatch}
        onEditLoan={(loan) => setEditingLoan(loan)}
        onDeleteLoan={handleRequestDeleteLoan}
        onEditInstallment={(loan, row) => setEditingInstallment({ loan, row })}
        onDeleteInstallmentPayment={handleRequestDeleteInstallmentPayment}
      />

      {/* Rollover / Renew Contract Modal */}
      <RolloverLoanModal
        loan={rolloverLoan}
        allLoans={allLoans}
        onClose={() => setRolloverLoan(null)}
        onConfirm={handleConfirmRollover}
      />

      {/* Admin Edit Loan & Customer Modal */}
      <EditLoanModal
        loan={editingLoan}
        onClose={() => setEditingLoan(null)}
        onSave={handleSaveEditedLoan}
      />

      {/* Admin Edit Installment / Payment Row Modal */}
      <EditInstallmentModal
        loan={editingInstallment?.loan ?? null}
        row={editingInstallment?.row ?? null}
        onClose={() => setEditingInstallment(null)}
        onSave={handleSaveEditedInstallment}
      />

      {/* Admin Edit Audit / Payment History Modal */}
      <EditAuditModal
        entry={editingAuditEntry}
        onClose={() => setEditingAuditEntry(null)}
        onSave={handleSaveEditedAudit}
      />

      {/* Delete Confirmation Modal (Single-Click Confirm OR PIN) */}
      <DeleteConfirmationModal
        target={deleteTarget}
        isAdminManager={canManagePortfolio}
        onCancel={() => setDeleteTarget(null)}
        onRequestPinVerification={() => {
          if (!deleteTarget) return;
          const activeTarget = deleteTarget;
          setDeleteTarget(null);
          setPendingPinAction({
            type: 'DELETE_CONFIRM',
            amount: 0,
            deleteTitle: activeTarget.title,
            deleteSubtitle: activeTarget.itemCode
              ? `${activeTarget.itemName} · ${activeTarget.itemCode}`
              : activeTarget.itemName,
            deleteSummary: activeTarget.itemAmountText
              ? `${activeTarget.confirmButtonLabel ?? 'ຢືນຢັນການລຶບ'} (${activeTarget.itemAmountText})`
              : activeTarget.confirmButtonLabel ?? 'ຢືນຢັນການລຶບ',
            onVerifiedDelete: activeTarget.onConfirm,
          });
        }}
      />

      {/* Printable Official Loan Contract Modal */}
      <LoanContractPrintModal
        loan={printContractLoan}
        onClose={() => setPrintContractLoan(null)}
      />

      {/* Collect Payment Modal */}
      <CollectPaymentModal
        loan={collectLoan}
        isOfflineMode={isOfflineMode}
        isCloudSignedIn={Boolean(cloudUser)}
        hasConfiguredPin={devicePin !== null}
        isSubmitting={isPinSubmitting}
        submitError={paymentSubmitError}
        connectionWarning={
          !isOfflineMode && typeof navigator !== 'undefined' && !navigator.onLine
            ? 'ບໍ່ມີການເຊື່ອມຕໍ່ອິນເຕີເນັດ — ກະລຸນາກວດສອບອິນເຕີເນັດ ຫຼື ສະຫຼັບເປັນໂໝດອອບລາຍເພື່ອຮັບຊຳລະເງິນຕໍ່'
            : null
        }
        onEnableOfflineMode={() => {
          setIsOfflineMode(true);
          setPaymentSubmitError(null);
        }}
        onClose={() => {
          if (!isPinSubmitting) {
            setCollectLoan(null);
            setPaymentSubmitError(null);
          }
        }}
        onProceedToPin={handleProceedPaymentPin}
      />

      {/* Bulk / Multi-Installment Payment Modal */}
      <BulkPaymentModal
        loan={bulkPaymentLoan}
        isOfflineMode={isOfflineMode}
        isCloudSignedIn={Boolean(cloudUser)}
        hasConfiguredPin={devicePin !== null}
        isSubmitting={isPinSubmitting}
        submitError={paymentSubmitError}
        connectionWarning={
          !isOfflineMode && typeof navigator !== 'undefined' && !navigator.onLine
            ? 'ບໍ່ມີການເຊື່ອມຕໍ່ອິນເຕີເນັດ — ກະລຸນາກວດສອບອິນເຕີເນັດ ຫຼື ສະຫຼັບເປັນໂໝດອອບລາຍເພື່ອຊຳລະຫຼາຍງວດຕໍ່'
            : null
        }
        onEnableOfflineMode={() => {
          setIsOfflineMode(true);
          setPaymentSubmitError(null);
        }}
        onClose={() => {
          if (!isPinSubmitting) {
            setBulkPaymentLoan(null);
            setPaymentSubmitError(null);
          }
        }}
        onProceedToConfirm={handleProceedBulkPaymentPin}
      />

      {/* Early Payoff Modal */}
      <EarlyPayoffModal
        loan={earlyPayoffLoan}
        isOfflineMode={isOfflineMode}
        isCloudSignedIn={Boolean(cloudUser)}
        hasConfiguredPin={devicePin !== null}
        isSubmitting={isPinSubmitting}
        submitError={paymentSubmitError}
        connectionWarning={
          !isOfflineMode && typeof navigator !== 'undefined' && !navigator.onLine
            ? 'ບໍ່ມີການເຊື່ອມຕໍ່ອິນເຕີເນັດ — ກະລຸນາກວດສອບອິນເຕີເນັດ ຫຼື ສະຫຼັບເປັນໂໝດອອບລາຍເພື່ອປິດບັນຊີຕໍ່'
            : null
        }
        onEnableOfflineMode={() => {
          setIsOfflineMode(true);
          setPaymentSubmitError(null);
        }}
        onClose={() => {
          if (!isPinSubmitting) {
            setEarlyPayoffLoan(null);
            setPaymentSubmitError(null);
          }
        }}
        onProceedToPin={handleProceedEarlyPayoffPin}
      />

      {/* Manager-Only System Data Reset Modal */}
      <ResetDataModal
        isOpen={isResetModalOpen}
        defaultScope="all"
        officer={currentOfficer}
        sampleLoansCount={allLoans.filter((l) => SEED_LOAN_IDS.includes(l.id)).length}
        totalLoansCount={allLoans.length}
        totalAuditCount={auditLogs.length}
        isCloudConnected={Boolean(cloudUser)}
        isOfflineMode={isOfflineMode}
        onClose={() => setIsResetModalOpen(false)}
        onConfirmReset={executeResetData}
        onRequestPinReset={(scope) => {
          setIsResetModalOpen(false);
          setPinSubmitError(null);
          setPendingPinAction({
            type: 'RESET_DATA',
            amount: 0,
            resetScope: scope,
          });
        }}
      />

      {/* PIN / Biometric Verification Modal */}
      <PinVerificationModal
        isOpen={pendingPinAction !== null}
        title={
          pendingPinAction?.type === 'DELETE_CONFIRM'
            ? pendingPinAction.deleteTitle || 'ຢືນຢັນການລຶບຂໍ້ມູນ'
            : pendingPinAction?.type === 'RESET_DATA'
              ? 'ຢືນຢັນການລ້າງຂໍ້ມູນລະບົບ'
              : pendingPinAction?.type === 'EARLY_PAYOFF'
                ? 'ຢືນຢັນປິດບັນຊີກ່ອນກຳນົດ'
                : pendingPinAction?.type === 'BULK_PAYMENT'
                  ? 'ຢືນຢັນຊຳລະຫຼາຍງວດ (ລົງເທື່ອດ່ຽວ)'
                  : 'ຢືນຢັນການຮັບຊຳລະເງິນ'
        }
        subtitle={
          pendingPinAction?.type === 'DELETE_CONFIRM'
            ? pendingPinAction.deleteSubtitle || 'ການດຳເນີນການສະເພາະຜູ້ຈັດການສາຂາ'
            : pendingPinAction?.type === 'RESET_DATA'
              ? 'ການດຳເນີນການສະເພາະຜູ້ຈັດການສາຂາ'
              : pendingPinAction?.loan
                ? `${pendingPinAction.loan.customerName} · ${pendingPinAction.loan.id}`
                : ''
        }
        amount={pendingPinAction?.amount ?? 0}
        currency={resolveCurrency(pendingPinAction?.currency ?? pendingPinAction?.loan?.currency)}
        actionSummary={
          pendingPinAction?.type === 'DELETE_CONFIRM'
            ? pendingPinAction.deleteSummary || 'ຢືນຢັນການລຶບຂໍ້ມູນ (Admin Only)'
            : pendingPinAction?.type === 'RESET_DATA'
              ? pendingPinAction.resetScope === 'all'
                ? 'ລ້າງສັນຍາ ແລະ ປະຫວັດທັງໝົດ (Local + Cloud)'
                : 'ລ້າງສະເພາະຂໍ້ມູນທົດລອງ/ຕົວຢ່າງ'
              : undefined
        }
        securityNote={
          pendingPinAction?.type === 'DELETE_CONFIRM' || pendingPinAction?.type === 'RESET_DATA'
            ? 'ຢືນຢັນສິດຜູ້ຈັດການສາຂາເພື່ອປ້ອງກັນການລຶບຂໍ້ມູນຜິດພາດ'
            : undefined
        }
        expectedPin={currentOfficer.pin}
        hasConfiguredPin={devicePin !== null}
        isOfflineMode={isOfflineMode}
        isSubmitting={isPinSubmitting}
        submitError={pinSubmitError}
        officerName={currentOfficer.name}
        onEnableOfflineMode={() => {
          setIsOfflineMode(true);
          setPinSubmitError(null);
        }}
        onConfigurePin={handleConfigureDevicePin}
        onCancel={() => {
          if (!isPinSubmitting) {
            setPendingPinAction(null);
            setPinSubmitError(null);
          }
        }}
        onVerified={handlePinVerified}
      />

      {/* Digital Receipt Modal */}
      <DigitalReceiptModal
        receipt={activeReceipt}
        onClose={() => setActiveReceipt(null)}
        onRevertPayment={
          activeReceipt && !activeReceipt.isEarlyPayoff
            ? handleRevertFromReceiptModal
            : undefined
        }
        isReverting={isRevertingPayment}
      />

      {/* Mobile / Field Officer Auto-Lock Screen Overlay */}
      {isScreenLocked && (
        <div
          className="fixed inset-0 z-50 bg-[#18181B] text-white flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="ໜ້າຈໍລັອກຄວາມປອດໄພ"
        >
          <div className="w-full max-w-xs space-y-6 text-center">
            <div className="space-y-2">
              <div className="flex justify-center">
                <ChampaLogo size={64} />
              </div>
              <div className="text-sm font-bold tracking-wide text-[#F59E0B]">
                ຈຳປາ ລາຍວັນ
              </div>
              <h2 className="text-lg font-bold">ລັອກໜ້າຈໍຄວາມປອດໄພ</h2>
              <p className="text-xs text-zinc-300">
                {currentOfficer.name} · ປ້ອນ PIN 4 ຫຼັກເພື່ອປົດລັອກ{devicePin ? '' : ' (1234)'}
              </p>
            </div>

            <div className="flex items-center justify-center gap-3.5">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className={`w-3.5 h-3.5 rounded-full border-2 transition-colors ${
                    unlockPin.length > idx
                      ? 'bg-[#F59E0B] border-[#D97706]'
                      : 'border-zinc-600'
                  }`}
                />
              ))}
            </div>

            {unlockError && <p className="text-xs text-red-300">{unlockError}</p>}

            <div className="grid grid-cols-3 gap-2.5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleUnlockDigit(d)}
                  className="btn-tactile min-h-[52px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-lg font-num font-semibold cursor-pointer"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setIsScreenLocked(false);
                  setUnlockPin('');
                  setUnlockError(null);
                }}
                className="btn-tactile min-h-[52px] rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-[#F59E0B] flex items-center justify-center cursor-pointer"
                aria-label="ປົດລັອກດ້ວຍລາຍນິ້ວມື"
              >
                <Fingerprint className="w-5 h-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => handleUnlockDigit('0')}
                className="btn-tactile min-h-[52px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-lg font-num font-semibold cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => setUnlockPin((prev) => prev.slice(0, -1))}
                className="btn-tactile min-h-[52px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-xs font-medium cursor-pointer"
              >
                ລຶບ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
