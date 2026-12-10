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
  createCloudAuditEntry,
  createCloudLoan,
  deleteCloudAuditEntry,
  deleteCloudLoan,
  ensureWorkspace,
  migrateCloudLegacyLoanIds,
  removeWorkspaceMember,
  resetCloudWorkspaceData,
  restoreCloudLoan,
  saveWorkspaceCapitalSettings,
  saveWorkspaceOperatingExpense,
  softDeleteCloudLoan,
  subscribeMyMembershipRole,
  subscribeWorkspaceAuditLogs,
  subscribeWorkspaceCapitalSettings,
  subscribeWorkspaceLoans,
  subscribeWorkspaceMembers,
  subscribeWorkspaceMeta,
  subscribeWorkspaceOperatingExpenses,
  updateCloudAuditEntry,
  updateCloudLoan,
  updateWorkspaceMemberRole,
  uploadLocalPortfolioToCloud,
} from './services/firestoreSync';
import {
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
  ResetDataScope,
  StaffOfficer,
  WorkspaceMember,
  WorkspaceMemberRole,
  WorkspaceMeta,
} from './types/loan';
import {
  applyLoanPayment,
  calculateEarlyPayoff,
  computeTrashExpiryIso,
  CURRENCY_CONFIG,
  deriveLoanStatus,
  formatCurrency,
  formatDateTimeLao,
  getLoanDocKey,
  getLoanTotalPaidInterest,
  getLoanTotalPaidLateFee,
  getLoanTotalPaidPrincipal,
  getNextUnpaidInstallment,
  getRemainingPrincipal,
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
  type: 'PAYMENT' | 'EARLY_PAYOFF' | 'RESET_DATA' | 'DELETE_CONFIRM';
  loan?: LoanContract;
  installmentNo?: number;
  channel?: PaymentChannel;
  amount: number;
  currency?: CurrencyCode;
  lateFee?: number;
  interestDiscount?: number;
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
  capital: 'champa_laiyvan_capital_v1',
  operatingExpenses: 'champa_laiyvan_operating_expenses_v1',
};

const DEFAULT_CAPITAL_SETTINGS: CapitalSettings = {
  id: 'capital',
  capitalByCurrency: { LAK: 0, THB: 0, USD: 0 },
  actualBalanceByCurrency: {},
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');

  // Firebase Auth & Cloud Workspace state
  const [authReady, setAuthReady] = useState(false);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [customWorkspaceId, setCustomWorkspaceId] = useState<string | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const wsParam = params.get('ws')?.trim();
      if (wsParam && /^[a-zA-Z0-9_-]{1,128}$/.test(wsParam)) {
        localStorage.setItem(STORAGE_KEYS.workspaceId, wsParam);
        return wsParam;
      }
      return localStorage.getItem(STORAGE_KEYS.workspaceId);
    } catch {
      return null;
    }
  });
  const activeWorkspaceId = useMemo(() => {
    if (!cloudUser) return '';
    return customWorkspaceId || `ws_${cloudUser.uid}`;
  }, [cloudUser, customWorkspaceId]);

  const [workspaceMeta, setWorkspaceMeta] = useState<WorkspaceMeta | null>(null);
  const [workspaceMembers, setWorkspaceMembers] = useState<WorkspaceMember[]>([]);
  const [myMembershipRole, setMyMembershipRole] = useState<WorkspaceMemberRole | null>(null);
  const [cloudLoans, setCloudLoans] = useState<LoanContract[] | null>(null);
  const [cloudAuditLogs, setCloudAuditLogs] = useState<AuditEntry[] | null>(null);
  const [cloudCapitalSettings, setCloudCapitalSettings] = useState<CapitalSettings | null>(null);
  const [cloudOperatingExpenses, setCloudOperatingExpenses] = useState<Record<string, OperatingExpenseRecord> | null>(null);
  const [isCloudBusy, setIsCloudBusy] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);

  const currentOfficer: StaffOfficer = useMemo(() => {
    if (!cloudUser) {
      return {
        id: 'GUEST',
        name: 'ຜູ້ໃຊ້ທົ່ວໄປ (ຍັງບໍ່ໄດ້ລັອກອິນ)',
        roleCode: 'officer',
        role: 'ພະນັກງານສິນເຊື່ອພາກສະໜາມ',
        branch: 'ສາຂານະຄອນຫຼວງວຽງຈັນ',
        pin: '1234',
        isAuthenticated: false,
      };
    }

    const emailLower = cloudUser.email?.trim().toLowerCase() ?? '';
    const isPersonalWorkspace = activeWorkspaceId === `ws_${cloudUser.uid}`;
    const isOwner = workspaceMeta?.ownerId === cloudUser.uid || isPersonalWorkspace;
    const isSuperAdmin = emailLower === 'bouakham.bk990@gmail.com';
    const effectiveRole: WorkspaceMemberRole =
      isOwner || isSuperAdmin ? 'owner' : (myMembershipRole ?? 'officer');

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
      name: cloudUser.displayName || cloudUser.email || 'ເຈົ້າຂອງລະບົບ',
      email: cloudUser.email || undefined,
      roleCode,
      role: roleLabel,
      branch: workspaceMeta?.name || 'ສາຂານະຄອນຫຼວງວຽງຈັນ',
      pin: '1234',
      isAuthenticated: true,
    };
  }, [cloudUser, activeWorkspaceId, workspaceMeta, myMembershipRole]);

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

  const [isOfflineMode, setIsOfflineMode] = useState<boolean>(() => !navigator.onLine);
  const [isScreenLocked, setIsScreenLocked] = useState<boolean>(false);
  const [unlockPin, setUnlockPin] = useState<string>('');
  const [unlockError, setUnlockError] = useState<string | null>(null);

  const [inspectedLoanId, setInspectedLoanId] = useState<string | null>(null);
  const [printContractLoan, setPrintContractLoan] = useState<LoanContract | null>(null);
  const [collectLoan, setCollectLoan] = useState<LoanContract | null>(null);
  const [earlyPayoffLoan, setEarlyPayoffLoan] = useState<LoanContract | null>(null);
  const [editingLoan, setEditingLoan] = useState<LoanContract | null>(null);
  const [editingAuditEntry, setEditingAuditEntry] = useState<AuditEntry | null>(null);
  const [editingInstallment, setEditingInstallment] = useState<{
    loan: LoanContract;
    row: InstallmentRow;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteConfirmationTarget | null>(null);
  const [isResetModalOpen, setIsResetModalOpen] = useState<boolean>(false);
  const [pendingPinAction, setPendingPinAction] = useState<PendingPinAction | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<PaymentReceipt | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const migratedCloudWorkspacesRef = useRef<Set<string>>(new Set());
  const purgedTrashIdsRef = useRef<Set<string>>(new Set());

  const isAdminManager = currentOfficer.roleCode === 'manager';

  // Effective displayed data: use live Cloud snapshot when authenticated & synced
  const allLoans = useMemo(() => {
    if (cloudUser && cloudLoans !== null && !isOfflineMode) {
      return cloudLoans;
    }
    return localLoans;
  }, [cloudUser, cloudLoans, isOfflineMode, localLoans]);

  const loans = useMemo(() => allLoans.filter((l) => !l.isDeleted), [allLoans]);
  const trashedLoans = useMemo(() => allLoans.filter((l) => l.isDeleted === true), [allLoans]);

  const auditLogs = useMemo(() => {
    if (cloudUser && cloudAuditLogs !== null && !isOfflineMode) {
      return cloudAuditLogs;
    }
    return localAuditLogs;
  }, [cloudUser, cloudAuditLogs, isOfflineMode, localAuditLogs]);

  const capitalSettings = useMemo(() => {
    if (cloudUser && cloudCapitalSettings !== null && !isOfflineMode) {
      return cloudCapitalSettings;
    }
    return localCapitalSettings;
  }, [cloudUser, cloudCapitalSettings, isOfflineMode, localCapitalSettings]);

  const operatingExpenses = useMemo(() => {
    if (cloudUser && cloudOperatingExpenses !== null && !isOfflineMode) {
      return cloudOperatingExpenses;
    }
    return localOperatingExpenses;
  }, [cloudUser, cloudOperatingExpenses, isOfflineMode, localOperatingExpenses]);

  const hasLegacyIds = useMemo(
    () => hasLegacyLoanPrefix(allLoans, auditLogs, offlineQueue),
    [allLoans, auditLogs, offlineQueue]
  );

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCloudUser(user);
      setAuthReady(true);
      if (!user) {
        setWorkspaceMeta(null);
        setWorkspaceMembers([]);
        setMyMembershipRole(null);
        setCloudLoans(null);
        setCloudAuditLogs(null);
        setCloudCapitalSettings(null);
        setCloudOperatingExpenses(null);
      }
    });
    return unsub;
  }, []);

  // Ensure workspace and attach real-time onSnapshot listeners when signed in
  useEffect(() => {
    if (!authReady || !cloudUser || !activeWorkspaceId) return;

    let unsubMeta: (() => void) | undefined;
    let unsubMyRole: (() => void) | undefined;
    let unsubLoans: (() => void) | undefined;
    let unsubAudit: (() => void) | undefined;
    let unsubCapital: (() => void) | undefined;
    let unsubExpenses: (() => void) | undefined;
    let cancelled = false;

    const init = async () => {
      try {
        setCloudError(null);
        if (activeWorkspaceId === `ws_${cloudUser.uid}`) {
          await ensureWorkspace(
            activeWorkspaceId,
            {
              uid: cloudUser.uid,
              displayName: cloudUser.displayName,
              email: cloudUser.email,
            },
            `ຈຳປາ ລາຍວັນ (${cloudUser.displayName || 'ສາຂາຫຼັກ'})`
          );
        }
        if (cancelled) return;

        unsubMeta = subscribeWorkspaceMeta(
          activeWorkspaceId,
          (meta) => setWorkspaceMeta(meta),
          (err) => setCloudError(err.message)
        );

        unsubMyRole = subscribeMyMembershipRole(
          activeWorkspaceId,
          cloudUser.uid,
          cloudUser.email,
          (role) => setMyMembershipRole(role)
        );

        unsubLoans = subscribeWorkspaceLoans(
          activeWorkspaceId,
          (items) => {
            setCloudLoans(items);
            if (items.length > 0) {
              setLocalLoans(items);
            }
          },
          (err) => setCloudError(err.message)
        );

        unsubAudit = subscribeWorkspaceAuditLogs(
          activeWorkspaceId,
          (entries) => {
            setCloudAuditLogs(entries);
            if (entries.length > 0) {
              setLocalAuditLogs(entries);
            }
          },
          (err) => setCloudError(err.message)
        );

        unsubCapital = subscribeWorkspaceCapitalSettings(
          activeWorkspaceId,
          (settings) => {
            setCloudCapitalSettings(settings);
            if (settings) {
              setLocalCapitalSettings(settings);
            }
          },
          (err) => setCloudError(err.message)
        );

        unsubExpenses = subscribeWorkspaceOperatingExpenses(
          activeWorkspaceId,
          (map) => {
            setCloudOperatingExpenses(map);
            if (Object.keys(map).length > 0) {
              setLocalOperatingExpenses(map);
            }
          },
          (err) => setCloudError(err.message)
        );
      } catch (err) {
        if (!cancelled) {
          setCloudError(err instanceof Error ? err.message : String(err));
        }
      }
    };

    init();

    return () => {
      cancelled = true;
      if (unsubMeta) unsubMeta();
      if (unsubMyRole) unsubMyRole();
      if (unsubLoans) unsubLoans();
      if (unsubAudit) unsubAudit();
      if (unsubCapital) unsubCapital();
      if (unsubExpenses) unsubExpenses();
    };
  }, [authReady, cloudUser, activeWorkspaceId]);

  // Subscribe to full workspace members list only when current user is Admin / Manager
  useEffect(() => {
    if (!authReady || !cloudUser || !activeWorkspaceId || !isAdminManager) {
      setWorkspaceMembers([]);
      return;
    }

    const unsub = subscribeWorkspaceMembers(
      activeWorkspaceId,
      (list) => setWorkspaceMembers(list),
      (err) => setCloudError(err.message)
    );
    return unsub;
  }, [authReady, cloudUser, activeWorkspaceId, isAdminManager]);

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
    }
  }, [cloudUser, isOfflineMode, cloudLoans, cloudAuditLogs]);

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
    const handleOnline = () => setIsOfflineMode(false);
    const handleOffline = () => setIsOfflineMode(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const showToast = (msg: string) => {
    setSyncNotice(msg);
    setTimeout(() => setSyncNotice(null), 4500);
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
            officerName: currentOfficer.name,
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
      officerName: currentOfficer.name,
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
              await deleteCloudLoan(activeWorkspaceId, getLoanDocKey(loan));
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
      setCloudError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSignOutGoogle = async () => {
    await signOut(auth);
    showToast('ອອກຈາກການເຊື່ອມຕໍ່ Cloud ແລ້ວ');
  };

  const handleUploadLocalToCloud = async () => {
    if (!cloudUser || !activeWorkspaceId) return;
    setIsCloudBusy(true);
    try {
      setCloudError(null);
      await uploadLocalPortfolioToCloud(
        activeWorkspaceId,
        cloudUser.uid,
        localLoans,
        localAuditLogs
      );
      showToast(`ອັບໂຫຼດ ${localLoans.length} ສັນຍາຂຶ້ນຖານຂໍ້ມູນ Cloud ສຳເລັດແລ້ວ`);
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsCloudBusy(false);
    }
  };

  const handleJoinWorkspace = (targetWorkspaceId: string) => {
    setCustomWorkspaceId(targetWorkspaceId);
    try {
      localStorage.setItem(STORAGE_KEYS.workspaceId, targetWorkspaceId);
    } catch {
      // ignore
    }
    showToast(`ປ່ຽນໄປໃຊ້ Workspace ${targetWorkspaceId} ແລ້ວ`);
  };

  const handleAddMember = async (params: {
    displayName: string;
    identifier: string;
    role: 'manager' | 'reviewer' | 'officer';
  }) => {
    if (!activeWorkspaceId || !isAdminManager) return;
    await addWorkspaceMember(activeWorkspaceId, params);
    showToast(`ເພີ່ມຜູ້ໃຊ້ "${params.displayName}" ເຂົ້າ Workspace ແລ້ວ`);
  };

  const handleUpdateMemberRole = async (
    member: WorkspaceMember,
    nextRole: 'manager' | 'reviewer' | 'officer'
  ) => {
    if (!activeWorkspaceId || !isAdminManager) return;
    try {
      await updateWorkspaceMemberRole(activeWorkspaceId, member, nextRole);
      showToast(`ອັບເດດສິດຂອງ ${member.displayName} ແລ້ວ`);
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : String(err));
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
            id: `AUD-${Date.now()}`,
            timestamp: nowIso,
            officerId: currentOfficer.id,
            officerName: currentOfficer.name,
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
          setCloudError(err instanceof Error ? err.message : String(err));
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
          id: `AUD-${Date.now()}`,
          timestamp: nowIso,
          officerId: currentOfficer.id,
          officerName: currentOfficer.name,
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
        setCloudError(err instanceof Error ? err.message : String(err));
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
      officerName: currentOfficer.name,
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
      setOfflineQueue((prev) => [
        {
          id: `OFF-${Date.now()}`,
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
        setCloudError(err instanceof Error ? err.message : String(err));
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
      id: `AUD-${Date.now()}`,
      timestamp: nowIso,
      officerId: currentOfficer.id,
      officerName: currentOfficer.name,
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
        const message = err instanceof Error ? err.message : String(err);
        setCloudError(message);
      }
    }

    showToast(
      `ບັນທຶກຄ່າໃຊ້ຈ່າຍດຳເນີນງານ ${periodKey}: ${formatCurrency(cleanAmount, currency)} ແລ້ວ`
    );
  };

  const handleCreateLoan = async (newLoan: LoanContract, recycledFromLoan?: LoanContract) => {
    const nowIso = new Date().toISOString();
    const loanCurrency = resolveCurrency(newLoan.currency);
    const archivedDocKey = recycledFromLoan ? getLoanDocKey(recycledFromLoan) : null;
    const recycledNote = recycledFromLoan
      ? ` · ນຳໃຊ້ລະຫັດປິດສັນຍາ ${recycledFromLoan.id} (${recycledFromLoan.customerName}) ຄືນ`
      : '';

    const auditEntry: AuditEntry = {
      id: `AUD-${Date.now()}`,
      timestamp: nowIso,
      officerId: currentOfficer.id,
      officerName: currentOfficer.name,
      officerRole: currentOfficer.role,
      actionType: 'CREATE_LOAN',
      loanId: newLoan.id,
      customerName: newLoan.customerName,
      summary: `ສ້າງສັນຍາໃໝ່ (${newLoan.interestMethod === 'flat' ? 'ຄົງທີ່' : 'ຫຼຸດຕົ້ນຫຼຸດດອກ'} ${newLoan.termCount} ງວດ, ${newLoan.monthlyInterestRate}%/ເດືອນ)${recycledNote}`,
      amount: newLoan.principalAmount,
      currency: loanCurrency,
      verifiedMethod: 'SYSTEM',
    };

    const applyNewAndArchive = (prev: LoanContract[]): LoanContract[] => {
      const updatedPrev = archivedDocKey
        ? prev.map((l) =>
            getLoanDocKey(l) === archivedDocKey
              ? {
                  ...l,
                  isArchived: true,
                  archivedAt: nowIso,
                  recycledToInternalId: newLoan.internalId,
                }
              : l
          )
        : prev;
      return [newLoan, ...updatedPrev];
    };

    if (isOfflineMode) {
      setLocalLoans(applyNewAndArchive);
      setOfflineQueue((prev) => [
        {
          id: `OFF-${Date.now()}`,
          queuedAt: nowIso,
          type: 'NEW_LOAN',
          loanId: newLoan.id,
          customerName: newLoan.customerName,
          amount: newLoan.principalAmount,
          currency: loanCurrency,
          description: `ສ້າງສັນຍາສິນເຊື່ອໃໝ່ ${newLoan.termCount} ງວດ${recycledNote}`,
          payload: { newLoan, verifiedMethod: 'PIN' },
        },
        ...prev,
      ]);
      showToast(`ບັນທຶກສັນຍາ ${newLoan.id} ໄວ້ໃນຄິວອອບລາຍແລ້ວ`);
      return;
    }

    if (cloudUser && activeWorkspaceId) {
      try {
        await createCloudLoan(activeWorkspaceId, cloudUser.uid, newLoan);
        if (archivedDocKey) {
          await archiveCloudLoan(activeWorkspaceId, archivedDocKey, {
            archivedAt: nowIso,
            recycledToInternalId: newLoan.internalId,
          });
        }
        await createCloudAuditEntry(activeWorkspaceId, cloudUser.uid, auditEntry);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        setCloudError(message);
        throw new Error(message);
      }
    }

    setLocalLoans(applyNewAndArchive);
    setLocalAuditLogs((prev) => [auditEntry, ...prev]);
    showToast(`ບັນທຶກ ແລະ ເປີດໃຊ້ງານສັນຍາ ${newLoan.id} ສຳເລັດແລ້ວ`);
  };

  const handleProceedPaymentPin = (
    loan: LoanContract,
    installmentNo: number,
    channel: PaymentChannel,
    lateFee: number,
    paymentAmount: number,
    overpaymentRule: OverpaymentRule,
    interestDiscount: number = 0
  ) => {
    const row = loan.schedule.find((r) => r.installmentNo === installmentNo);
    if (!row) return;
    setCollectLoan(null);
    setPendingPinAction({
      type: 'PAYMENT',
      loan,
      installmentNo,
      channel,
      amount: Math.max(0, Math.round(paymentAmount)),
      lateFee,
      interestDiscount: Math.max(0, Math.round(interestDiscount)),
      overpaymentRule,
    });
  };

  const handleProceedEarlyPayoffPin = (
    loan: LoanContract,
    channel: PaymentChannel,
    discountConfig?: EarlyPayoffDiscountConfig
  ) => {
    const calc = calculateEarlyPayoff(loan, getTodayIso(), discountConfig);
    setEarlyPayoffLoan(null);
    setPendingPinAction({
      type: 'EARLY_PAYOFF',
      loan,
      channel,
      amount: calc.netPayoffAmount,
      earlyPayoffDiscount: discountConfig,
    });
  };

  const executeResetData = async (scope: ResetDataScope) => {
    if (!isAdminManager) return;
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
      officerName: currentOfficer.name,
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
          setCloudError(err instanceof Error ? err.message : String(err));
        } finally {
          setIsCloudBusy(false);
        }
      }
    }

    showToast(`${resetLabel} ສຳເລັດແລ້ວ`);
  };

  const handleSaveEditedLoan = async (updatedLoan: LoanContract) => {
    if (!isAdminManager) return;
    setEditingLoan(null);
    const nowIso = new Date().toISOString();
    const loanCurrency = resolveCurrency(updatedLoan.currency);
    const loanDocKey = getLoanDocKey(updatedLoan);
    setLocalLoans((prev) =>
      prev.map((l) => (getLoanDocKey(l) === loanDocKey ? updatedLoan : l))
    );

    const auditEntry: AuditEntry = {
      id: `AUD-${Date.now()}`,
      timestamp: nowIso,
      officerId: currentOfficer.id,
      officerName: currentOfficer.name,
      officerRole: currentOfficer.role,
      actionType: 'EDIT_LOAN',
      loanId: updatedLoan.id,
      customerName: updatedLoan.customerName,
      summary: `ແກ້ໄຂຂໍ້ມູນສັນຍາ/ລູກຄ້າ (${formatCurrency(updatedLoan.principalAmount, loanCurrency)}, ${updatedLoan.termCount} ງວດ)`,
      amount: updatedLoan.principalAmount,
      currency: loanCurrency,
      verifiedMethod: 'SYSTEM',
    };

    if (isOfflineMode) {
      setOfflineQueue((prev) => [
        {
          id: `OFF-${Date.now()}`,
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
      if (cloudUser && activeWorkspaceId) {
        try {
          await updateCloudLoan(activeWorkspaceId, updatedLoan, true);
          await createCloudAuditEntry(activeWorkspaceId, cloudUser.uid, auditEntry);
        } catch (err) {
          setCloudError(err instanceof Error ? err.message : String(err));
        }
      }
    }

    showToast(`ບັນທຶກການແກ້ໄຂສັນຍາ ${updatedLoan.customerName} ແລ້ວ`);
  };

  const handleRequestDeleteLoan = (loan: LoanContract) => {
    if (!isAdminManager) return;
    const loanCurrency = resolveCurrency(loan.currency);
    const amountText = formatCurrency(loan.principalAmount, loanCurrency);
    const loanDocKey = getLoanDocKey(loan);
    setDeleteTarget({
      title: 'ຢືນຢັນການລຶບສັນຍາສິນເຊື່ອ (ຍ້າຍເຂົ້າຖັງຂີ້ເຫຍື້ອ)',
      itemCode: loan.id,
      itemName: loan.customerName,
      itemAmountText: amountText,
      description: `ທ່ານຕ້ອງການຍ້າຍສັນຍາ ${loan.id} ຂອງ ${loan.customerName} (${amountText}) ໄປໄວ້ໃນຖັງຂີ້ເຫຍື້ອບໍ່?`,
      warningText:
        'ສັນຍານີ້ຈະຖືກຍ້າຍເຂົ້າຖັງຂີ້ເຫຍື້ອເປັນເວລາ 30 ມື້ (ຫຼັງຄົບ 30 ມື້ຈະຖືກລຶບຖາວອນ ແລະ ການລຶບຖາວອນນີ້ບໍ່ສາມາດກູ້ຄືນໄດ້)',
      confirmButtonLabel: 'ຢືນຢັນການລຶບ',
      isSoftDelete: true,
      onConfirm: async (verifiedMethod) => {
        setDeleteTarget(null);
        const nowIso = new Date().toISOString();
        const expiresAt = computeTrashExpiryIso(nowIso);
        const trashedLoan: LoanContract = {
          ...loan,
          isDeleted: true,
          deletedAt: nowIso,
          deletedBy: currentOfficer.name,
          expiresAt,
        };

        setLocalLoans((prev) =>
          prev.map((item) => (getLoanDocKey(item) === loanDocKey ? trashedLoan : item))
        );
        if (inspectedLoanId === loanDocKey) setInspectedLoanId(null);

        const auditEntry: AuditEntry = {
          id: `AUD-${Date.now()}`,
          timestamp: nowIso,
          officerId: currentOfficer.id,
          officerName: currentOfficer.name,
          officerRole: currentOfficer.role,
          actionType: 'SOFT_DELETE_LOAN',
          loanId: loan.id,
          customerName: loan.customerName,
          summary: `ຍ້າຍສັນຍາ ${loan.id} ຂອງ ${loan.customerName} (${amountText}) ເຂົ້າຖັງຂີ້ເຫຍື້ອ 30 ມື້ ໂດຍ ${currentOfficer.name}`,
          amount: loan.principalAmount,
          currency: loanCurrency,
          verifiedMethod,
        };

        if (isOfflineMode) {
          setOfflineQueue((prev) => [
            {
              id: `OFF-${Date.now()}`,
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
          setLocalAuditLogs((prev) => [auditEntry, ...prev]);
        } else {
          setLocalAuditLogs((prev) => [auditEntry, ...prev]);
          if (cloudUser && activeWorkspaceId) {
            try {
              await softDeleteCloudLoan(activeWorkspaceId, loanDocKey, {
                deletedAt: nowIso,
                deletedBy: currentOfficer.name,
                expiresAt,
              });
              await createCloudAuditEntry(activeWorkspaceId, cloudUser.uid, auditEntry);
            } catch (err) {
              setCloudError(err instanceof Error ? err.message : String(err));
            }
          }
        }

        showToast(`ຍ້າຍສັນຍາ ${loan.id} ໄປຖັງຂີ້ເຫຍື້ອ (ເກັບໄວ້ 30 ມື້) ແລ້ວ`);
      },
    });
  };

  const handleRestoreLoan = async (loan: LoanContract) => {
    if (!isAdminManager) return;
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

    setLocalLoans((prev) =>
      prev.map((item) => (getLoanDocKey(item) === loanDocKey ? restoredLoan : item))
    );

    const auditEntry: AuditEntry = {
      id: `AUD-${Date.now()}`,
      timestamp: nowIso,
      officerId: currentOfficer.id,
      officerName: currentOfficer.name,
      officerRole: currentOfficer.role,
      actionType: 'RESTORE_LOAN',
      loanId: loan.id,
      customerName: loan.customerName,
      summary: `ກູ້ຄືນສັນຍາ ${loan.id} ຂອງ ${loan.customerName} (${formatCurrency(loan.principalAmount, loanCurrency)}) ຈາກຖັງຂີ້ເຫຍື້ອ`,
      amount: loan.principalAmount,
      currency: loanCurrency,
      verifiedMethod: 'SYSTEM',
    };

    if (isOfflineMode) {
      setOfflineQueue((prev) => [
        {
          id: `OFF-${Date.now()}`,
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
      setLocalAuditLogs((prev) => [auditEntry, ...prev]);
    } else {
      setLocalAuditLogs((prev) => [auditEntry, ...prev]);
      if (cloudUser && activeWorkspaceId) {
        try {
          await restoreCloudLoan(activeWorkspaceId, loanDocKey);
          await createCloudAuditEntry(activeWorkspaceId, cloudUser.uid, auditEntry);
        } catch (err) {
          setCloudError(err instanceof Error ? err.message : String(err));
        }
      }
    }

    showToast(`ກູ້ຄືນສັນຍາ ${loan.customerName} (${loan.id}) ແລ້ວ`);
  };

  const handleRequestPermanentDeleteLoan = (loan: LoanContract) => {
    if (!isAdminManager) return;
    const loanCurrency = resolveCurrency(loan.currency);
    const amountText = formatCurrency(loan.principalAmount, loanCurrency);
    const loanDocKey = getLoanDocKey(loan);
    setDeleteTarget({
      title: 'ຢືນຢັນການລຶບສັນຍາຖາວອນ',
      itemCode: loan.id,
      itemName: loan.customerName,
      itemAmountText: amountText,
      description: `ທ່ານຕ້ອງການລຶບສັນຍາ ${loan.id} ຂອງ ${loan.customerName} (${amountText}) ອອກຈາກຖານຂໍ້ມູນຢ່າງຖາວອນແທ້ບໍ່?`,
      warningText: 'ການລຶບນີ້ບໍ່ສາມາດກູ້ຄືນໄດ້',
      confirmButtonLabel: 'ຢືນຢັນການລຶບຖາວອນ',
      isSoftDelete: false,
      onConfirm: async (verifiedMethod) => {
        setDeleteTarget(null);
        const nowIso = new Date().toISOString();
        setLocalLoans((prev) => prev.filter((item) => getLoanDocKey(item) !== loanDocKey));

        const auditEntry: AuditEntry = {
          id: `AUD-${Date.now()}`,
          timestamp: nowIso,
          officerId: currentOfficer.id,
          officerName: currentOfficer.name,
          officerRole: currentOfficer.role,
          actionType: 'PERMANENT_DELETE_LOAN',
          loanId: loan.id,
          customerName: loan.customerName,
          summary: `ລຶບສັນຍາ ${loan.id} ຂອງ ${loan.customerName} (${amountText}) ຖາວອນໂດຍ ${currentOfficer.name}`,
          amount: loan.principalAmount,
          currency: loanCurrency,
          verifiedMethod,
        };

        if (isOfflineMode) {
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
            ...prev.filter((q) => q.loanId !== loanDocKey),
          ]);
          setLocalAuditLogs((prev) => [auditEntry, ...prev]);
        } else {
          setLocalAuditLogs((prev) => [auditEntry, ...prev]);
          if (cloudUser && activeWorkspaceId) {
            try {
              await deleteCloudLoan(activeWorkspaceId, loanDocKey);
              await createCloudAuditEntry(activeWorkspaceId, cloudUser.uid, auditEntry);
            } catch (err) {
              setCloudError(err instanceof Error ? err.message : String(err));
            }
          }
        }

        showToast(`ລຶບສັນຍາ ${loan.id} ຖາວອນແລ້ວ`);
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

    setLocalLoans((prev) =>
      prev.map((l) => (getLoanDocKey(l) === loanDocKey ? updatedLoan : l))
    );
    const loanCurrency = resolveCurrency(loan.currency);

    const auditEntry: AuditEntry = {
      id: `AUD-${Date.now()}`,
      timestamp: nowIso,
      officerId: currentOfficer.id,
      officerName: currentOfficer.name,
      officerRole: currentOfficer.role,
      actionType: 'EDIT_LOAN',
      loanId: loan.id,
      customerName: loan.customerName,
      summary: `${actionLabel} ງວດທີ #${updatedRow.installmentNo} (${loan.id})`,
      amount: updatedRow.paidAmount ?? updatedRow.totalDue,
      currency: loanCurrency,
      verifiedMethod,
    };

    if (isOfflineMode) {
      setOfflineQueue((prev) => [
        {
          id: `OFF-${Date.now()}`,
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
      setLocalAuditLogs((prev) => [auditEntry, ...prev]);
    } else {
      setLocalAuditLogs((prev) => [auditEntry, ...prev]);
      if (cloudUser && activeWorkspaceId) {
        try {
          await updateCloudLoan(activeWorkspaceId, updatedLoan, true);
          await createCloudAuditEntry(activeWorkspaceId, cloudUser.uid, auditEntry);
        } catch (err) {
          setCloudError(err instanceof Error ? err.message : String(err));
        }
      }
    }

    showToast(`${actionLabel} ງວດທີ #${updatedRow.installmentNo} ແລ້ວ`);
  };

  const handleSaveEditedInstallment = async (loan: LoanContract, updatedRow: InstallmentRow) => {
    if (!isAdminManager) return;
    setEditingInstallment(null);
    await applyInstallmentChange(loan, updatedRow, 'ແກ້ໄຂລາຍການຊຳລະ');
  };

  const handleRequestDeleteInstallmentPayment = (loan: LoanContract, row: InstallmentRow) => {
    if (!isAdminManager) return;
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
        setDeleteTarget(null);
        const revertedRow: InstallmentRow = {
          ...row,
          status: row.dueDate < todayIso ? 'overdue' : 'pending',
          paidAmount: undefined,
          paidPrincipal: undefined,
          paidInterest: undefined,
          lateFeePaid: undefined,
          paidAt: undefined,
          partialPayments: undefined,
        };
        await applyInstallmentChange(loan, revertedRow, 'ລຶບປະຫວັດການຊຳລະ', verifiedMethod);
      },
    });
  };

  const handleSaveEditedAudit = async (updatedEntry: AuditEntry) => {
    if (!isAdminManager) return;
    setEditingAuditEntry(null);
    const nowIso = new Date().toISOString();
    setLocalAuditLogs((prev) => prev.map((e) => (e.id === updatedEntry.id ? updatedEntry : e)));

    if (isOfflineMode) {
      if (cloudUser && activeWorkspaceId) {
        setOfflineQueue((prev) => [
          {
            id: `OFF-${Date.now()}`,
            queuedAt: nowIso,
            type: 'EDIT_AUDIT',
            loanId: updatedEntry.id,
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
        setCloudError(err instanceof Error ? err.message : String(err));
      }
    }

    showToast(`ແກ້ໄຂປະຫວັດລາຍການ ${updatedEntry.customerName} ແລ້ວ`);
  };

  const handleRequestDeleteAudit = (entry: AuditEntry) => {
    if (!isAdminManager) return;
    const entryCur = resolveCurrency(entry.currency);
    const amountText =
      typeof entry.amount === 'number' ? formatCurrency(entry.amount, entryCur) : undefined;
    setDeleteTarget({
      title: 'ຢືນຢັນການລຶບປະຫວັດກວດທານ',
      itemCode: `${entry.loanId} (${entry.id})`,
      itemName: entry.customerName,
      itemAmountText: amountText,
      description: `ທ່ານຕ້ອງການລຶບປະຫວັດ "${entry.summary}" ຂອງ ${entry.customerName} ແທ້ບໍ່?`,
      warningText: 'ການລຶບນີ້ບໍ່ສາມາດກູ້ຄືນໄດ້',
      confirmButtonLabel: 'ຢືນຢັນການລຶບ',
      isSoftDelete: false,
      onConfirm: async (verifiedMethod) => {
        setDeleteTarget(null);
        const nowIso = new Date().toISOString();
        const deleteLog: AuditEntry = {
          id: `AUD-${Date.now()}`,
          timestamp: nowIso,
          officerId: currentOfficer.id,
          officerName: currentOfficer.name,
          officerRole: currentOfficer.role,
          actionType: 'DELETE_AUDIT',
          loanId: entry.loanId,
          customerName: entry.customerName,
          summary: `ລຶບປະຫວັດກວດທານ (${entry.id}): ${entry.summary}`,
          ...(typeof entry.amount === 'number' ? { amount: entry.amount, currency: entryCur } : {}),
          verifiedMethod,
        };

        setLocalAuditLogs((prev) => [deleteLog, ...prev.filter((e) => e.id !== entry.id)]);

        if (isOfflineMode) {
          if (cloudUser && activeWorkspaceId) {
            setOfflineQueue((prev) => [
              {
                id: `OFF-${Date.now()}`,
                queuedAt: nowIso,
                type: 'DELETE_AUDIT',
                loanId: entry.id,
                customerName: entry.customerName,
                amount: entry.amount ?? 0,
                currency: entryCur,
                description: `ລຶບປະຫວັດ ${entry.id}`,
                payload: {
                  verifiedMethod: verifiedMethod === 'BIOMETRIC' ? 'BIOMETRIC' : 'PIN',
                },
              },
              ...prev,
            ]);
          }
        } else if (cloudUser && activeWorkspaceId) {
          try {
            await deleteCloudAuditEntry(activeWorkspaceId, entry.id);
            await createCloudAuditEntry(activeWorkspaceId, cloudUser.uid, deleteLog);
          } catch (err) {
            setCloudError(err instanceof Error ? err.message : String(err));
          }
        }

        showToast(`ລຶບປະຫວັດລາຍການ ${entry.customerName} ແລ້ວ`);
      },
    });
  };

  const handlePinVerified = async (method: 'PIN' | 'BIOMETRIC') => {
    if (!pendingPinAction) return;
    const { type, loan, installmentNo, channel } = pendingPinAction;
    const nowIso = new Date().toISOString();
    const todayIso = getTodayIso();
    const receiptNo = `RCP-${new Date().getFullYear()}-${String(Math.floor(10000 + Math.random() * 90000))}`;

    if (type === 'PAYMENT' && loan && typeof installmentNo === 'number' && channel) {
      const targetRow = loan.schedule.find((r) => r.installmentNo === installmentNo);
      if (!targetRow) return;
      const lateFee = pendingPinAction.lateFee ?? 0;
      const interestDiscount = pendingPinAction.interestDiscount ?? 0;
      const paymentAmount = pendingPinAction.amount;
      const overpaymentRule = pendingPinAction.overpaymentRule ?? 'next_installment';
      const loanCurrency = resolveCurrency(loan.currency);

      const paymentResult = applyLoanPayment({
        loan,
        installmentNo,
        paymentAmount,
        lateFee,
        interestDiscount,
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
        lateFeePaid,
        totalApplied,
        remainingInstallmentBalanceAfter,
        isPartialPayment,
        affectedInstallments,
        excessAppliedNote,
      } = paymentResult;

      const loanDocKey = getLoanDocKey(loan);
      const remainingPrincipalAfter = getRemainingPrincipal(updatedLoan);

      setLocalLoans((prev) =>
        prev.map((item) => (getLoanDocKey(item) === loanDocKey ? updatedLoan : item))
      );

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
        ...(lateFeePaid > 0 ? { lateFeePaid } : {}),
        totalPaid: totalApplied,
        remainingPrincipalAfter,
        ...(isPartialPayment ? { remainingInstallmentBalanceAfter, isPartialPayment: true } : {}),
        ...(excessAppliedNote ? { excessAppliedNote } : {}),
        channel,
        officerName: currentOfficer.name,
        isEarlyPayoff: false,
        isOfflinePending: isOfflineMode,
      };

      const lateFeeNote =
        lateFeePaid > 0 ? ` (ລວມຄ່າປັບຊ້າ ${formatCurrency(lateFeePaid, loanCurrency)})` : '';
      const discountNote =
        interestDiscountApplied > 0
          ? ` · ຫຼຸດດອກເບ້ຍ ${formatCurrency(interestDiscountApplied, loanCurrency)}`
          : '';
      const partialNote = isPartialPayment
        ? ` · ຄ້າງງວດ ${formatCurrency(remainingInstallmentBalanceAfter, loanCurrency)}`
        : excessAppliedNote
          ? ` · ${excessAppliedNote}`
          : '';

      const auditEntry: AuditEntry = {
        id: `AUD-${Date.now()}`,
        timestamp: nowIso,
        officerId: currentOfficer.id,
        officerName: currentOfficer.name,
        officerRole: currentOfficer.role,
        actionType: 'COLLECT_PAYMENT',
        loanId: loan.id,
        customerName: loan.customerName,
        summary: `${isPartialPayment ? 'ຮັບຊຳລະບາງສ່ວນ' : 'ຮັບຊຳລະ'}ງວດທີ ${installmentNo} ຜ່ານ${channel === 'cash' ? 'ເງິນສົດ' : 'ໂອນທະນາຄານ'}${lateFeeNote}${discountNote}${partialNote}`,
        amount: totalApplied,
        currency: loanCurrency,
        verifiedMethod: method,
      };

      if (isOfflineMode) {
        setOfflineQueue((prev) => [
          {
            id: `OFF-${Date.now()}`,
            queuedAt: nowIso,
            type: 'PAYMENT',
            loanId: loanDocKey,
            customerName: loan.customerName,
            amount: totalApplied,
            currency: loanCurrency,
            description: `${isPartialPayment ? 'ຮັບຊຳລະບາງສ່ວນ' : 'ຮັບຊຳລະ'}ງວດທີ ${installmentNo} (${channel === 'cash' ? 'ເງິນສົດ' : 'ໂອນ'})${lateFeeNote}${discountNote}${partialNote}`,
            payload: {
              installmentNo,
              channel,
              paymentAmount: totalApplied,
              ...(interestDiscountApplied > 0 ? { interestDiscount: interestDiscountApplied } : {}),
              overpaymentRule,
              receipt,
              verifiedMethod: method,
            },
          },
          ...prev,
        ]);
      } else {
        setLocalAuditLogs((prev) => [auditEntry, ...prev]);
        if (cloudUser && activeWorkspaceId) {
          try {
            await updateCloudLoan(activeWorkspaceId, updatedLoan);
            await createCloudAuditEntry(activeWorkspaceId, cloudUser.uid, auditEntry);
          } catch (err) {
            setCloudError(err instanceof Error ? err.message : String(err));
          }
        }
      }

      setPendingPinAction(null);
      setActiveReceipt(receipt);
    } else if (type === 'EARLY_PAYOFF' && loan && channel) {
      const discountCfg = pendingPinAction.earlyPayoffDiscount;
      const calc = calculateEarlyPayoff(loan, todayIso, discountCfg);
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
        ...(discountCfg?.enabled
          ? {
              interestDiscountEnabled: true,
              interestDiscountMode: discountCfg.mode,
              interestDiscountValue: discountCfg.value,
            }
          : {}),
        status: 'closed',
        earlyPayoffClosed: true,
        earlyPayoffRebate: calc.interestRebate,
      };

      const loanDocKey = getLoanDocKey(loan);
      setLocalLoans((prev) =>
        prev.map((item) => (getLoanDocKey(item) === loanDocKey ? updatedLoan : item))
      );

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
        channel,
        officerName: currentOfficer.name,
        isEarlyPayoff: true,
        isOfflinePending: isOfflineMode,
      };

      const auditEntry: AuditEntry = {
        id: `AUD-${Date.now()}`,
        timestamp: nowIso,
        officerId: currentOfficer.id,
        officerName: currentOfficer.name,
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

      if (isOfflineMode) {
        setOfflineQueue((prev) => [
          {
            id: `OFF-${Date.now()}`,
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
                    interestDiscountMode: discountCfg?.mode,
                    interestDiscountValue: discountCfg?.value,
                  }
                : {}),
            },
          },
          ...prev,
        ]);
      } else {
        setLocalAuditLogs((prev) => [auditEntry, ...prev]);
        if (cloudUser && activeWorkspaceId) {
          try {
            await updateCloudLoan(activeWorkspaceId, updatedLoan);
            await createCloudAuditEntry(activeWorkspaceId, cloudUser.uid, auditEntry);
          } catch (err) {
            setCloudError(err instanceof Error ? err.message : String(err));
          }
        }
      }

      setPendingPinAction(null);
      setActiveReceipt(receipt);
    } else if (type === 'RESET_DATA' && pendingPinAction.resetScope) {
      if (currentOfficer.roleCode !== 'manager') {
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
        officerName: currentOfficer.name,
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
            setCloudError(err instanceof Error ? err.message : String(err));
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
  };

  const handleSyncOfflineQueue = async () => {
    if (offlineQueue.length === 0 || isOfflineMode) return;
    const nowIso = new Date().toISOString();

    const syncedLogs: AuditEntry[] = offlineQueue.map((item, idx) => {
      const matched = localLoans.find(
        (l) => getLoanDocKey(l) === item.loanId || l.id === item.loanId
      );
      const displayLoanId =
        item.payload.newLoan?.id ?? matched?.id ?? item.loanId;
      return {
        id: `AUD-${Date.now()}-${idx}`,
        timestamp: nowIso,
        officerId: currentOfficer.id,
        officerName: currentOfficer.name,
        officerRole: currentOfficer.role,
        actionType: item.type === 'RESET_DATA' ? 'RESET_DATA' : 'OFFLINE_SYNC',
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
        verifiedMethod: item.payload.verifiedMethod,
        syncedFromOffline: true,
      };
    });

    setLocalAuditLogs((prev) => [...syncedLogs, ...prev]);

    if (cloudUser && activeWorkspaceId) {
      setIsCloudBusy(true);
      try {
        for (const item of offlineQueue) {
          const matchingLoan = localLoans.find(
            (l) => getLoanDocKey(l) === item.loanId || l.id === item.loanId
          );
          if (item.type === 'RESET_DATA' && item.payload.resetScope) {
            await resetCloudWorkspaceData(
              activeWorkspaceId,
              item.payload.resetScope,
              SEED_LOAN_IDS,
              SEED_AUDIT_IDS
            );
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
          } else if (item.type === 'EDIT_LOAN' && item.payload.newLoan) {
            await updateCloudLoan(activeWorkspaceId, item.payload.newLoan, true);
          } else if (
            (item.type === 'SOFT_DELETE_LOAN' || item.type === 'RESTORE_LOAN') &&
            item.payload.newLoan
          ) {
            await updateCloudLoan(activeWorkspaceId, item.payload.newLoan, true);
          } else if (item.type === 'DELETE_LOAN' || item.type === 'PERMANENT_DELETE_LOAN') {
            await deleteCloudLoan(
              activeWorkspaceId,
              matchingLoan ? getLoanDocKey(matchingLoan) : item.loanId
            );
          } else if (item.type === 'EDIT_AUDIT' && item.payload.auditEntry) {
            await updateCloudAuditEntry(activeWorkspaceId, item.payload.auditEntry);
          } else if (item.type === 'DELETE_AUDIT') {
            await deleteCloudAuditEntry(activeWorkspaceId, item.loanId);
          } else if (item.type === 'NEW_LOAN' && item.payload.newLoan) {
            await createCloudLoan(activeWorkspaceId, cloudUser.uid, item.payload.newLoan);
            const linkedInternalId = item.payload.newLoan.internalId;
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
            await updateCloudLoan(activeWorkspaceId, matchingLoan);
          }
        }
        for (const log of syncedLogs) {
          await createCloudAuditEntry(activeWorkspaceId, cloudUser.uid, log);
        }
      } catch (err) {
        setCloudError(err instanceof Error ? err.message : String(err));
      } finally {
        setIsCloudBusy(false);
      }
    }

    const count = offlineQueue.length;
    setOfflineQueue([]);
    showToast(`ຊິ້ງຂໍ້ມູນອອບລາຍ ${count} ລາຍການເຂົ້າລະບົບຫຼັກສຳເລັດແລ້ວ`);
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

    const remPrincipalAfter = getRemainingPrincipal(loan);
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

    setActiveReceipt({
      receiptNo,
      timestamp,
      loanId: loan.id,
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
      lateFeePaid: lateFeePaid > 0 ? lateFeePaid : undefined,
      rebateGiven:
        effectiveDiscount && effectiveDiscount > 0 && loan.earlyPayoffClosed
          ? effectiveDiscount
          : undefined,
      totalPaid,
      remainingPrincipalAfter: remPrincipalAfter,
      remainingInstallmentBalanceAfter: isPartialRow ? rowRemainingAfter : undefined,
      isPartialPayment: isPartialRow,
      channel: latestPartial?.channel ?? 'cash',
      officerName: '',
      isEarlyPayoff: Boolean(loan.earlyPayoffClosed),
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
    <div className="relative min-h-screen bg-[#eef2f8] text-zinc-900 flex overflow-x-clip max-w-full">
      {/* Slowly Animated Soft Ambient Gradient Blobs */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden print:hidden"
      >
        <div className="animate-ambient-slow absolute -top-32 -left-24 w-[440px] h-[440px] rounded-full bg-sky-300/45 blur-3xl" />
        <div className="animate-ambient-reverse absolute -top-20 right-[-8%] w-[480px] h-[480px] rounded-full bg-amber-200/50 blur-3xl" />
        <div className="animate-ambient-slow absolute top-[42%] left-[12%] w-[380px] h-[380px] rounded-full bg-indigo-200/35 blur-3xl" />
        <div className="animate-ambient-reverse absolute bottom-[-10%] right-[14%] w-[520px] h-[440px] rounded-full bg-emerald-200/45 blur-3xl" />
      </div>

      {/* Desktop Thick-Glass Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white/60 backdrop-blur-2xl border-r border-white/85 shadow-[6px_0_32px_-14px_rgba(15,23,42,0.12),inset_-1px_0_0_rgba(255,255,255,0.6)] z-30">
        <div className="h-16 px-4 flex items-center gap-3 border-b border-zinc-900/6">
          <ChampaLogo size={40} className="shrink-0" />
          <div className="min-w-0">
            <span className="block text-base font-bold tracking-tight text-zinc-900 whitespace-nowrap truncate">
              ຈຳປາ ລາຍວັນ
            </span>
            <span className="block text-[10px] font-medium tracking-wider text-amber-800 uppercase truncate">
              CHAMPA LAIYVAN
            </span>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1.5" aria-label="ເມນູຫຼັກ">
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
                    ? 'bg-gradient-to-b from-zinc-800 to-zinc-950 text-amber-50 border border-zinc-700/60 shadow-[0_10px_20px_-8px_rgba(24,24,27,0.45),inset_0_1px_0_rgba(255,255,255,0.2)]'
                    : 'text-zinc-600 hover:bg-white/70 hover:text-zinc-900 border border-transparent hover:border-white/80'
                }`}
              >
                <span className="flex items-center gap-3 whitespace-nowrap">
                  <Icon
                    strokeWidth={1.9}
                    className={`w-4.5 h-4.5 shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                      isActive ? 'text-amber-300' : ''
                    }`}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </span>
                {item.key === 'notifications' && dueNotificationCount > 0 && (
                  <span className="font-num text-xs font-semibold text-amber-700">
                    {dueNotificationCount}
                  </span>
                )}
                {item.key === 'trash' && trashedLoans.length > 0 && (
                  <span className="font-num text-xs font-semibold text-red-700">
                    {trashedLoans.length}
                  </span>
                )}
                {item.key === 'audit' && offlineQueue.length > 0 && (
                  <span className="font-num text-xs font-semibold text-amber-800">
                    {offlineQueue.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Cloud Auth Account + Role Badge + Screen Lock */}
        <div className="p-4 border-t border-zinc-900/6 space-y-3">
          {cloudUser ? (
            <div className="rounded-2xl bg-amber-500/10 border border-amber-500/20 p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-zinc-950 truncate">
                    {currentOfficer.name}
                  </div>
                  <div className="text-[11px] text-zinc-600 truncate">
                    {cloudUser.email || cloudUser.uid}
                  </div>
                </div>
                <TactileIconBadge icon={Cloud} tone="amber" size="xs" rounded="lg" />
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-amber-500/15">
                <span className="text-[11px] font-semibold text-amber-900 truncate">
                  {currentOfficer.role}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('audit')}
                  className="text-[11px] font-medium text-amber-800 hover:underline shrink-0 cursor-pointer"
                >
                  ຈັດການ
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSignInGoogle}
              className="btn-tactile w-full flex items-center justify-center gap-2 px-3 py-2.5 min-h-[42px] text-xs font-medium text-amber-50 bg-zinc-900 hover:bg-zinc-800 rounded-full cursor-pointer"
            >
              <Cloud className="w-4 h-4 shrink-0 text-amber-300" aria-hidden="true" />
              <span>ເຂົ້າສູ່ລະບົບດ້ວຍ Google</span>
            </button>
          )}

          <PWAInstallButton />

          <button
            type="button"
            onClick={() => setIsScreenLocked(true)}
            className="btn-tactile w-full flex items-center justify-center gap-2 px-3 py-2 min-h-[40px] text-xs font-medium text-zinc-700 bg-white/75 hover:bg-white border border-white/90 rounded-full cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>ລັອກໜ້າຈໍຄວາມປອດໄພ</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="relative z-10 flex-1 lg:pl-64 flex flex-col min-w-0 max-w-full">
        {/* Top Glass Bar */}
        <header className="sticky top-0 z-20 min-h-[56px] lg:h-16 bg-white/60 backdrop-blur-2xl border-b border-white/85 shadow-[0_6px_24px_-10px_rgba(15,23,42,0.09),inset_0_1px_0_rgba(255,255,255,0.9)] px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <ChampaLogo size={32} className="lg:hidden shrink-0" />
            <span className="lg:hidden font-bold text-sm text-zinc-900 whitespace-nowrap tracking-tight">
              ຈຳປາ ລາຍວັນ
            </span>
            <span className="hidden sm:inline lg:hidden text-zinc-300" aria-hidden="true">/</span>
            <span className="hidden sm:inline text-sm font-semibold text-zinc-800 truncate">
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
                className="btn-tactile inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] text-xs font-medium rounded-full bg-amber-500/12 border border-amber-500/25 text-zinc-900 whitespace-nowrap cursor-pointer"
              >
                <Cloud className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Cloud Sync</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignInGoogle}
                className="btn-tactile inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] text-xs font-medium rounded-full bg-zinc-900 hover:bg-zinc-800 text-amber-50 whitespace-nowrap cursor-pointer"
              >
                <CloudOff className="w-4 h-4 shrink-0 text-amber-300" aria-hidden="true" />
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
                  ? 'bg-amber-500/15 border-amber-500/30 text-amber-900'
                  : 'bg-white/75 border-white/90 text-zinc-700 hover:bg-white'
              }`}
            >
              {isOfflineMode ? (
                <>
                  <WifiOff className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                  <span className="hidden xs:inline sm:inline">ອອບລາຍ</span>
                </>
              ) : (
                <>
                  <Wifi className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">ອອນລາຍ</span>
                </>
              )}
              {offlineQueue.length > 0 && (
                <span className="font-num text-amber-800 font-semibold">
                  ({offlineQueue.length})
                </span>
              )}
            </button>

            {offlineQueue.length > 0 && !isOfflineMode && (
              <button
                type="button"
                onClick={handleSyncOfflineQueue}
                className="btn-tactile inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] text-xs font-medium bg-amber-600 hover:bg-amber-700 text-white rounded-full whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">ຊິ້ງຂໍ້ມູນ</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsScreenLocked(true)}
              aria-label="ລັອກໜ້າຈໍ"
              className="btn-tactile lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-white/75 border border-white/90 text-zinc-700 hover:bg-white cursor-pointer"
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Sync / Cloud Notices */}
        {syncNotice && (
          <div className="mx-3 sm:mx-6 mt-4 p-3.5 rounded-2xl bg-emerald-500/12 backdrop-blur-md border border-emerald-500/25 text-xs sm:text-sm text-emerald-950 font-medium shadow-sm">
            {syncNotice}
          </div>
        )}

        {cloudError && (
          <div className="mx-3 sm:mx-6 mt-4 p-3.5 rounded-2xl bg-red-500/12 backdrop-blur-md border border-red-500/25 text-xs text-red-950 flex items-center justify-between gap-3 shadow-sm">
            <span className="break-words min-w-0">{cloudError}</span>
            <button
              type="button"
              onClick={() => setCloudError(null)}
              className="min-h-[44px] px-2 text-xs font-semibold text-red-800 hover:underline shrink-0 cursor-pointer"
            >
              ປິດ
            </button>
          </div>
        )}

        {/* Prompt to Sign In with Google when not yet authenticated */}
        {authReady && !cloudUser && (
          <div className="mx-3 sm:mx-6 mt-4 p-4 rounded-2xl bg-white/70 backdrop-blur-md border border-white/85 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs sm:text-sm text-zinc-900">
              <span className="font-semibold">ເຂົ້າສູ່ລະບົບດ້ວຍບັນຊີ Google:</span>{' '}
              ເພື່ອຊິ້ງຂໍ້ມູນຂຶ້ນ Cloud ອັດຕະໂນມັດ
            </div>
            <button
              type="button"
              onClick={handleSignInGoogle}
              className="btn-tactile min-h-[44px] px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-xs font-medium rounded-full whitespace-nowrap shrink-0 cursor-pointer"
            >
              ເຂົ້າສູ່ລະບົບດ້ວຍ Google
            </button>
          </div>
        )}

        {/* Prompt to upload local data if Cloud workspace is signed in & empty */}
        {cloudUser && cloudLoans !== null && cloudLoans.length === 0 && localLoans.length > 0 && !isOfflineMode && (
          <div className="mx-3 sm:mx-6 mt-4 p-4 rounded-2xl bg-white/70 backdrop-blur-md border border-white/85 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs sm:text-sm text-zinc-900">
              <span className="font-semibold">ຖານຂໍ້ມູນ Cloud ຍັງວ່າງ:</span>{' '}
              ອັບໂຫຼດຂໍ້ມູນໃນເຄື່ອງ ({localLoans.length} ສັນຍາ) ຂຶ້ນ Cloud
            </div>
            <button
              type="button"
              onClick={handleUploadLocalToCloud}
              disabled={isCloudBusy}
              className="btn-tactile min-h-[44px] px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-xs font-medium rounded-full whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isCloudBusy ? 'ກຳລັງອັບໂຫຼດ...' : 'ອັບໂຫຼດຂຶ້ນ Cloud'}
            </button>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 px-3.5 py-5 sm:p-6 pb-[calc(6.75rem+env(safe-area-inset-bottom))] lg:pb-10 max-w-7xl w-full mx-auto overflow-x-hidden">
          {activeTab === 'dashboard' && (
            <DashboardView
              loans={loans}
              capitalSettings={capitalSettings}
              canEditCapital={!cloudUser || isAdminManager}
              isAdminManager={isAdminManager}
              onUpdateCapitalSettings={handleUpdateCapitalSettings}
              onUpdateActualBalance={handleUpdateActualBalance}
              onCollectPayment={(loan) => setCollectLoan(loan)}
              onEarlyPayoff={(loan) => setEarlyPayoffLoan(loan)}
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
              canEditCapital={!cloudUser || isAdminManager}
              isAdminManager={isAdminManager}
              onUpdateCapitalSettings={handleUpdateCapitalSettings}
              onUpdateActualBalance={handleUpdateActualBalance}
              onCollectPayment={(loan) => setCollectLoan(loan)}
              onEarlyPayoff={(loan) => setEarlyPayoffLoan(loan)}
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
              existingLoans={allLoans}
              onCreateLoan={handleCreateLoan}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsView
              loans={loans}
              capitalSettings={capitalSettings}
              operatingExpenses={operatingExpenses}
              canEditCapital={!cloudUser || isAdminManager}
              onUpdateCapitalSettings={handleUpdateCapitalSettings}
              onUpdateActualBalance={handleUpdateActualBalance}
              onSaveOperatingExpense={handleSaveOperatingExpense}
            />
          )}

          {activeTab === 'notifications' && (
            <NotificationsView
              loans={loans}
              onCollectPayment={(loan) => setCollectLoan(loan)}
              onInspectLoan={(loan) => setInspectedLoanId(getLoanDocKey(loan))}
            />
          )}

          {activeTab === 'trash' && (
            <TrashView
              trashedLoans={trashedLoans}
              isAdminManager={isAdminManager}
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
              workspaceOwnerId={workspaceMeta?.ownerId || ''}
              members={workspaceMembers}
              onSignInGoogle={handleSignInGoogle}
              onSignOutGoogle={handleSignOutGoogle}
              onUploadLocalToCloud={handleUploadLocalToCloud}
              onJoinWorkspace={handleJoinWorkspace}
              onAddMember={handleAddMember}
              onUpdateMemberRole={handleUpdateMemberRole}
              onDeleteMember={handleDeleteMember}
              cloudLoansCount={cloudLoans?.length ?? 0}
              isCloudBusy={isCloudBusy}
              currentOfficer={currentOfficer}
              onOpenResetModal={() => {
                if (isAdminManager) {
                  setIsResetModalOpen(true);
                }
              }}
              onEditAuditEntry={(entry) => setEditingAuditEntry(entry)}
              onDeleteAuditEntry={handleRequestDeleteAudit}
              hasLegacyContractIds={hasLegacyIds}
              onMigrateLegacyContractIds={handleMigrateLegacyIds}
            />
          )}
        </main>
      </div>

      {/* Floating Glass Dock (Mobile) */}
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
              className={`min-h-[48px] px-0.5 rounded-full flex flex-col items-center justify-center gap-0.5 text-[10px] sm:text-[11px] leading-tight font-medium relative active:scale-[0.95] transition-all duration-200 cursor-pointer ${
                isActive
                  ? 'bg-gradient-to-b from-zinc-800 to-zinc-950 text-amber-50 font-semibold border border-white/15 shadow-[0_8px_18px_-4px_rgba(24,24,27,0.5),inset_0_1px_0_rgba(255,255,255,0.22)]'
                  : 'text-zinc-600 hover:text-zinc-900 hover:bg-white/65'
              }`}
            >
              <span className="relative inline-flex items-center justify-center">
                <Icon
                  className={`w-[17px] h-[17px] shrink-0 transition-transform duration-200 ${
                    isActive ? 'text-amber-300 scale-105' : ''
                  }`}
                  aria-hidden="true"
                />
                {badgeCount > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[15px] h-[15px] px-0.5 rounded-full bg-amber-600 text-white font-num tabular-nums text-[9px] font-bold flex items-center justify-center shadow-xs">
                    {badgeCount > 99 ? '99+' : badgeCount}
                  </span>
                )}
              </span>
              <span className="whitespace-nowrap text-center leading-[1.15]">{item.shortLabel}</span>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="w-3.5 h-[2.5px] rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]"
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
        onClose={() => setInspectedLoanId(null)}
        onCollectPayment={(loan) => setCollectLoan(loan)}
        onEarlyPayoff={(loan) => setEarlyPayoffLoan(loan)}
        onPrintContract={(loan) => setPrintContractLoan(loan)}
        onOpenRowReceipt={(loan, row) => handleOpenContractReceipt(loan, row)}
        onEditLoan={(loan) => setEditingLoan(loan)}
        onDeleteLoan={handleRequestDeleteLoan}
        onEditInstallment={(loan, row) => setEditingInstallment({ loan, row })}
        onDeleteInstallmentPayment={handleRequestDeleteInstallmentPayment}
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

      {/* Admin-Only Delete Confirmation Modal (Keyword "ຢືນຢັນ" OR PIN) */}
      <DeleteConfirmationModal
        target={deleteTarget}
        isAdminManager={isAdminManager}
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
        onClose={() => setCollectLoan(null)}
        onProceedToPin={handleProceedPaymentPin}
      />

      {/* Early Payoff Modal */}
      <EarlyPayoffModal
        loan={earlyPayoffLoan}
        isOfflineMode={isOfflineMode}
        onClose={() => setEarlyPayoffLoan(null)}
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
        officerName={currentOfficer.name}
        onCancel={() => setPendingPinAction(null)}
        onVerified={handlePinVerified}
      />

      {/* Digital Receipt Modal */}
      <DigitalReceiptModal receipt={activeReceipt} onClose={() => setActiveReceipt(null)} />

      {/* Mobile / Field Officer Auto-Lock Screen Overlay */}
      {isScreenLocked && (
        <div
          className="fixed inset-0 z-50 bg-zinc-950 text-white flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="ໜ້າຈໍລັອກຄວາມປອດໄພ"
        >
          <div className="w-full max-w-xs space-y-6 text-center">
            <div className="space-y-2">
              <div className="flex justify-center">
                <ChampaLogo size={64} />
              </div>
              <div className="text-sm font-bold tracking-wide text-amber-300">
                ຈຳປາ ລາຍວັນ
              </div>
              <h2 className="text-lg font-bold">ລັອກໜ້າຈໍຄວາມປອດໄພ</h2>
              <p className="text-xs text-zinc-400">
                {currentOfficer.name} · ປ້ອນ PIN 4 ຫຼັກເພື່ອປົດລັອກ (1234)
              </p>
            </div>

            <div className="flex items-center justify-center gap-3.5">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className={`w-3.5 h-3.5 rounded-full border-2 transition-colors ${
                    unlockPin.length > idx
                      ? 'bg-amber-500 border-amber-500'
                      : 'border-zinc-700'
                  }`}
                />
              ))}
            </div>

            {unlockError && <p className="text-xs text-red-400">{unlockError}</p>}

            <div className="grid grid-cols-3 gap-2.5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleUnlockDigit(d)}
                  className="btn-tactile min-h-[52px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-lg font-num font-semibold cursor-pointer"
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
                className="btn-tactile min-h-[52px] rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/30 text-amber-300 flex items-center justify-center cursor-pointer"
                aria-label="ປົດລັອກດ້ວຍລາຍນິ້ວມື"
              >
                <Fingerprint className="w-5 h-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => handleUnlockDigit('0')}
                className="btn-tactile min-h-[52px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-lg font-num font-semibold cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => setUnlockPin((prev) => prev.slice(0, -1))}
                className="btn-tactile min-h-[52px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium cursor-pointer"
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
