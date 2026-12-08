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
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AuditAndSyncView } from './components/AuditAndSyncView';
import { ChampaLogo } from './components/ChampaLogo';
import { CollectPaymentModal } from './components/CollectPaymentModal';
import { DashboardView } from './components/DashboardView';
import { DigitalReceiptModal } from './components/DigitalReceiptModal';
import { EarlyPayoffModal } from './components/EarlyPayoffModal';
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
import { SimpleConfirmModal } from './components/SimpleConfirmModal';
import {
  createInitialAuditLog,
  createInitialLoans,
  SEED_AUDIT_IDS,
  SEED_LOAN_IDS,
} from './data/seedData';
import { auth, googleProvider } from './firebase';
import {
  addWorkspaceMember,
  createCloudAuditEntry,
  createCloudLoan,
  deleteCloudAuditEntry,
  deleteCloudLoan,
  ensureWorkspace,
  removeWorkspaceMember,
  resetCloudWorkspaceData,
  subscribeMyMembershipRole,
  subscribeWorkspaceAuditLogs,
  subscribeWorkspaceLoans,
  subscribeWorkspaceMembers,
  subscribeWorkspaceMeta,
  updateCloudAuditEntry,
  updateCloudLoan,
  updateWorkspaceMemberRole,
  uploadLocalPortfolioToCloud,
} from './services/firestoreSync';
import {
  ApprovalStatus,
  AuditEntry,
  InstallmentRow,
  LoanContract,
  OfflineQueueItem,
  PaymentChannel,
  PaymentReceipt,
  ResetDataScope,
  StaffOfficer,
  WorkspaceMember,
  WorkspaceMemberRole,
  WorkspaceMeta,
} from './types/loan';
import {
  calculateEarlyPayoff,
  deriveLoanStatus,
  formatDateTimeLao,
  formatLAK,
  getNextUnpaidInstallment,
  getRemainingPrincipal,
  getTodayIso,
} from './utils/loanMath';

type ActiveTab = 'dashboard' | 'contracts' | 'simulator' | 'reports' | 'notifications' | 'audit';

interface PendingPinAction {
  type: 'PAYMENT' | 'EARLY_PAYOFF' | 'RESET_DATA';
  loan?: LoanContract;
  installmentNo?: number;
  channel?: PaymentChannel;
  amount: number;
  lateFee?: number;
  resetScope?: ResetDataScope;
}

const STORAGE_KEYS = {
  loans: 'champa_laiyvan_loans_v1',
  audit: 'champa_laiyvan_audit_v1',
  queue: 'champa_laiyvan_offline_queue_v1',
  workspaceId: 'champa_laiyvan_workspace_v1',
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
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);
  const [isResetModalOpen, setIsResetModalOpen] = useState<boolean>(false);
  const [pendingPinAction, setPendingPinAction] = useState<PendingPinAction | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<PaymentReceipt | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const isAdminManager = currentOfficer.roleCode === 'manager';

  // Effective displayed data: use live Cloud snapshot when authenticated & synced (and non-empty or loaded), falling back seamlessly to local cache when offline/unauthenticated
  const loans = useMemo(() => {
    if (cloudUser && cloudLoans !== null && !isOfflineMode) {
      return cloudLoans;
    }
    return localLoans;
  }, [cloudUser, cloudLoans, isOfflineMode, localLoans]);

  const auditLogs = useMemo(() => {
    if (cloudUser && cloudAuditLogs !== null && !isOfflineMode) {
      return cloudAuditLogs;
    }
    return localAuditLogs;
  }, [cloudUser, cloudAuditLogs, isOfflineMode, localAuditLogs]);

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
    setConfirmAction({
      title: 'ຢືນຢັນການລຶບຜູ້ໃຊ້ງານ',
      message: `ທ່ານຕ້ອງການລຶບ "${member.displayName}" (${member.email || member.uid || member.id}) ອອກຈາກ Workspace ແທ້ບໍ່?`,
      onConfirm: async () => {
        setConfirmAction(null);
        try {
          await removeWorkspaceMember(activeWorkspaceId, member);
          showToast(`ລຶບຜູ້ໃຊ້ "${member.displayName}" ແລ້ວ`);
        } catch (err) {
          setCloudError(err instanceof Error ? err.message : String(err));
        }
      },
    });
  };

  const inspectedLoan = useMemo(
    () => loans.find((l) => l.id === inspectedLoanId) ?? null,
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

  const handleCreateLoan = async (newLoan: LoanContract) => {
    const nowIso = new Date().toISOString();
    setLocalLoans((prev) => [newLoan, ...prev]);

    const auditEntry: AuditEntry = {
      id: `AUD-${Date.now()}`,
      timestamp: nowIso,
      officerId: currentOfficer.id,
      officerName: currentOfficer.name,
      officerRole: currentOfficer.role,
      actionType: 'CREATE_LOAN',
      loanId: newLoan.id,
      customerName: newLoan.customerName,
      summary: `ສ້າງສັນຍາໃໝ່ (${newLoan.interestMethod === 'flat' ? 'ຄົງທີ່' : 'ຫຼຸດຕົ້ນຫຼຸດດອກ'} ${newLoan.termCount} ງວດ, ${newLoan.monthlyInterestRate}%/ເດືອນ)`,
      amount: newLoan.principalAmount,
      verifiedMethod: 'SYSTEM',
    };

    if (isOfflineMode) {
      setOfflineQueue((prev) => [
        {
          id: `OFF-${Date.now()}`,
          queuedAt: nowIso,
          type: 'NEW_LOAN',
          loanId: newLoan.id,
          customerName: newLoan.customerName,
          amount: newLoan.principalAmount,
          description: `ສ້າງສັນຍາສິນເຊື່ອໃໝ່ ${newLoan.termCount} ງວດ`,
          payload: { newLoan, verifiedMethod: 'PIN' },
        },
        ...prev,
      ]);
    } else {
      setLocalAuditLogs((prev) => [auditEntry, ...prev]);
      if (cloudUser && activeWorkspaceId) {
        try {
          await createCloudLoan(activeWorkspaceId, cloudUser.uid, newLoan);
          await createCloudAuditEntry(activeWorkspaceId, cloudUser.uid, auditEntry);
        } catch (err) {
          setCloudError(err instanceof Error ? err.message : String(err));
        }
      }
    }
  };

  const handleUpdateApproval = async (loan: LoanContract, nextStatus: ApprovalStatus) => {
    const nowIso = new Date().toISOString();
    const updatedLoan: LoanContract = {
      ...loan,
      approvalStatus: nextStatus,
      reviewedBy:
        nextStatus === 'reviewed' || (!loan.reviewedBy && nextStatus === 'approved')
          ? currentOfficer.name
          : loan.reviewedBy,
      approvedBy: nextStatus === 'approved' ? currentOfficer.name : loan.approvedBy,
      approvedAt: nextStatus === 'approved' ? nowIso : loan.approvedAt,
    };

    setLocalLoans((prev) => prev.map((item) => (item.id === loan.id ? updatedLoan : item)));

    const actionType =
      nextStatus === 'reviewed'
        ? 'REVIEW_LOAN'
        : nextStatus === 'approved'
        ? 'APPROVE_LOAN'
        : 'REJECT_LOAN';

    const statusLabel =
      nextStatus === 'reviewed'
        ? 'ກວດກາເອກະສານ ແລະ ຫຼັກຊັບຜ່ານ'
        : nextStatus === 'approved'
        ? 'ອະນຸມັດປ່ອຍສິນເຊື່ອແລ້ວ'
        : 'ປະຕິເສດຄຳຮ້ອງຂໍກູ້';

    const auditEntry: AuditEntry = {
      id: `AUD-${Date.now()}`,
      timestamp: nowIso,
      officerId: currentOfficer.id,
      officerName: currentOfficer.name,
      officerRole: currentOfficer.role,
      actionType,
      loanId: loan.id,
      customerName: loan.customerName,
      summary: `${statusLabel} (${currentOfficer.name})`,
      amount: loan.principalAmount,
      verifiedMethod: 'SYSTEM',
    };

    if (isOfflineMode) {
      setOfflineQueue((prev) => [
        {
          id: `OFF-${Date.now()}`,
          queuedAt: nowIso,
          type: 'PAYMENT',
          loanId: loan.id,
          customerName: loan.customerName,
          amount: loan.principalAmount,
          description: statusLabel,
          payload: { verifiedMethod: 'PIN' },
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

    showToast(`${statusLabel}: ${loan.customerName} (${loan.id})`);
  };

  const handleProceedPaymentPin = (
    loan: LoanContract,
    installmentNo: number,
    channel: PaymentChannel,
    lateFee: number
  ) => {
    const row = loan.schedule.find((r) => r.installmentNo === installmentNo);
    if (!row) return;
    setCollectLoan(null);
    setPendingPinAction({
      type: 'PAYMENT',
      loan,
      installmentNo,
      channel,
      amount: row.totalDue + lateFee,
      lateFee,
    });
  };

  const handleProceedEarlyPayoffPin = (loan: LoanContract, channel: PaymentChannel) => {
    const calc = calculateEarlyPayoff(loan, getTodayIso());
    setEarlyPayoffLoan(null);
    setPendingPinAction({
      type: 'EARLY_PAYOFF',
      loan,
      channel,
      amount: calc.netPayoffAmount,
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
    setLocalLoans((prev) => prev.map((l) => (l.id === updatedLoan.id ? updatedLoan : l)));

    const auditEntry: AuditEntry = {
      id: `AUD-${Date.now()}`,
      timestamp: nowIso,
      officerId: currentOfficer.id,
      officerName: currentOfficer.name,
      officerRole: currentOfficer.role,
      actionType: 'EDIT_LOAN',
      loanId: updatedLoan.id,
      customerName: updatedLoan.customerName,
      summary: `ແກ້ໄຂຂໍ້ມູນສັນຍາ/ລູກຄ້າ (${formatLAK(updatedLoan.principalAmount)}, ${updatedLoan.termCount} ງວດ)`,
      amount: updatedLoan.principalAmount,
      verifiedMethod: 'SYSTEM',
    };

    if (isOfflineMode) {
      setOfflineQueue((prev) => [
        {
          id: `OFF-${Date.now()}`,
          queuedAt: nowIso,
          type: 'EDIT_LOAN',
          loanId: updatedLoan.id,
          customerName: updatedLoan.customerName,
          amount: updatedLoan.principalAmount,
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
    setConfirmAction({
      title: 'ຢືນຢັນການລຶບສັນຍາສິນເຊື່ອ',
      message: `ທ່ານຕ້ອງການລຶບສັນຍາ ${loan.id} ຂອງ ${loan.customerName} (${formatLAK(loan.principalAmount)}) ອອກຈາກລະບົບແທ້ບໍ່?`,
      onConfirm: async () => {
        setConfirmAction(null);
        const nowIso = new Date().toISOString();
        setLocalLoans((prev) => prev.filter((item) => item.id !== loan.id));
        if (inspectedLoanId === loan.id) setInspectedLoanId(null);

        const auditEntry: AuditEntry = {
          id: `AUD-${Date.now()}`,
          timestamp: nowIso,
          officerId: currentOfficer.id,
          officerName: currentOfficer.name,
          officerRole: currentOfficer.role,
          actionType: 'EDIT_LOAN',
          loanId: loan.id,
          customerName: loan.customerName,
          summary: `ລຶບສັນຍາສິນເຊື່ອ ${loan.id} ອອກຈາກລະບົບໂດຍ ${currentOfficer.name}`,
          amount: loan.principalAmount,
          verifiedMethod: 'SYSTEM',
        };

        if (isOfflineMode) {
          setOfflineQueue((prev) => [
            {
              id: `OFF-${Date.now()}`,
              queuedAt: nowIso,
              type: 'DELETE_LOAN',
              loanId: loan.id,
              customerName: loan.customerName,
              amount: loan.principalAmount,
              description: `ລຶບສັນຍາ ${loan.id}`,
              payload: { verifiedMethod: 'PIN' },
            },
            ...prev.filter((q) => q.loanId !== loan.id),
          ]);
        } else {
          setLocalAuditLogs((prev) => [auditEntry, ...prev]);
          if (cloudUser && activeWorkspaceId) {
            try {
              await deleteCloudLoan(activeWorkspaceId, loan.id);
              await createCloudAuditEntry(activeWorkspaceId, cloudUser.uid, auditEntry);
            } catch (err) {
              setCloudError(err instanceof Error ? err.message : String(err));
            }
          }
        }

        showToast(`ລຶບສັນຍາ ${loan.customerName} (${loan.id}) ແລ້ວ`);
      },
    });
  };

  const applyInstallmentChange = async (
    loan: LoanContract,
    updatedRow: InstallmentRow,
    actionLabel: string
  ) => {
    const nowIso = new Date().toISOString();
    const todayIso = getTodayIso();

    const updatedSchedule = loan.schedule.map((r) =>
      r.installmentNo === updatedRow.installmentNo ? updatedRow : r
    );
    const totalPrincipalPaid = updatedSchedule.reduce(
      (s, r) => s + (r.status === 'paid' ? r.principalDue : 0),
      0
    );
    const totalInterestPaid = updatedSchedule.reduce(
      (s, r) => s + (r.status === 'paid' ? r.interestDue : 0),
      0
    );
    const totalLateFeePaid = updatedSchedule.reduce(
      (s, r) => s + (r.status === 'paid' ? r.lateFeePaid ?? 0 : 0),
      0
    );

    const updatedLoan: LoanContract = {
      ...loan,
      schedule: updatedSchedule,
      totalPrincipalPaid,
      totalInterestPaid,
      totalLateFeePaid,
      earlyPayoffClosed: updatedSchedule.every((r) => r.status === 'paid')
        ? loan.earlyPayoffClosed
        : false,
      status: deriveLoanStatus(updatedSchedule, todayIso),
    };

    setLocalLoans((prev) => prev.map((l) => (l.id === loan.id ? updatedLoan : l)));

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
      verifiedMethod: 'SYSTEM',
    };

    if (isOfflineMode) {
      setOfflineQueue((prev) => [
        {
          id: `OFF-${Date.now()}`,
          queuedAt: nowIso,
          type: 'EDIT_LOAN',
          loanId: updatedLoan.id,
          customerName: updatedLoan.customerName,
          amount: updatedRow.paidAmount ?? updatedRow.totalDue,
          description: `${actionLabel} ງວດ #${updatedRow.installmentNo}`,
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
    setConfirmAction({
      title: 'ຢືນຢັນລຶບປະຫວັດການຊຳລະງວດ',
      message: `ຕ້ອງການລຶບປະຫວັດການຊຳລະງວດທີ #${row.installmentNo} (${formatLAK(row.paidAmount ?? row.totalDue)}) ຂອງ ${loan.customerName} ເພື່ອກັບເປັນສະຖານະລໍຖ້າຊຳລະບໍ່?`,
      onConfirm: async () => {
        setConfirmAction(null);
        const revertedRow: InstallmentRow = {
          ...row,
          status: row.dueDate < todayIso ? 'overdue' : 'pending',
          paidAmount: undefined,
          lateFeePaid: undefined,
          paidAt: undefined,
        };
        await applyInstallmentChange(loan, revertedRow, 'ລຶບປະຫວັດການຊຳລະ');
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
    setConfirmAction({
      title: 'ຢືນຢັນການລຶບປະຫວັດລາຍການ',
      message: `ທ່ານຕ້ອງການລຶບປະຫວັດ "${entry.summary}" ຂອງ ${entry.customerName} ແທ້ບໍ່?`,
      onConfirm: async () => {
        setConfirmAction(null);
        const nowIso = new Date().toISOString();
        setLocalAuditLogs((prev) => prev.filter((e) => e.id !== entry.id));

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
                description: `ລຶບປະຫວັດ ${entry.id}`,
                payload: { verifiedMethod: 'PIN' },
              },
              ...prev,
            ]);
          }
        } else if (cloudUser && activeWorkspaceId) {
          try {
            await deleteCloudAuditEntry(activeWorkspaceId, entry.id);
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
      const totalCollected = targetRow.totalDue + lateFee;

      const updatedSchedule = loan.schedule.map((row) =>
        row.installmentNo === installmentNo
          ? {
              ...row,
              status: 'paid' as const,
              paidAmount: totalCollected,
              ...(lateFee > 0 ? { lateFeePaid: lateFee } : {}),
              paidAt: nowIso,
            }
          : row
      );
      const updatedLoan: LoanContract = {
        ...loan,
        schedule: updatedSchedule,
        totalPrincipalPaid: loan.totalPrincipalPaid + targetRow.principalDue,
        totalInterestPaid: loan.totalInterestPaid + targetRow.interestDue,
        totalLateFeePaid: (loan.totalLateFeePaid ?? 0) + lateFee,
        status: deriveLoanStatus(updatedSchedule, todayIso),
      };
      const remainingPrincipalAfter = getRemainingPrincipal(updatedLoan);

      setLocalLoans((prev) =>
        prev.map((item) => (item.id === loan.id ? updatedLoan : item))
      );

      const receipt: PaymentReceipt = {
        receiptNo,
        timestamp: nowIso,
        loanId: loan.id,
        customerName: loan.customerName,
        customerPhone: loan.customerPhone,
        installmentLabel: `ຊຳລະຄ່າງວດທີ ${installmentNo}/${loan.termCount}`,
        principalPaid: targetRow.principalDue,
        interestPaid: targetRow.interestDue,
        ...(lateFee > 0 ? { lateFeePaid: lateFee } : {}),
        totalPaid: totalCollected,
        remainingPrincipalAfter,
        channel,
        officerName: currentOfficer.name,
        isEarlyPayoff: false,
        isOfflinePending: isOfflineMode,
      };

      const lateFeeNote = lateFee > 0 ? ` (ລວມຄ່າປັບຊ້າ ${formatLAK(lateFee)})` : '';

      const auditEntry: AuditEntry = {
        id: `AUD-${Date.now()}`,
        timestamp: nowIso,
        officerId: currentOfficer.id,
        officerName: currentOfficer.name,
        officerRole: currentOfficer.role,
        actionType: 'COLLECT_PAYMENT',
        loanId: loan.id,
        customerName: loan.customerName,
        summary: `ຮັບຊຳລະງວດທີ ${installmentNo} ຜ່ານ${channel === 'cash' ? 'ເງິນສົດ' : 'ໂອນທະນາຄານ'}${lateFeeNote}`,
        amount: totalCollected,
        verifiedMethod: method,
      };

      if (isOfflineMode) {
        setOfflineQueue((prev) => [
          {
            id: `OFF-${Date.now()}`,
            queuedAt: nowIso,
            type: 'PAYMENT',
            loanId: loan.id,
            customerName: loan.customerName,
            amount: totalCollected,
            description: `ຮັບຊຳລະງວດທີ ${installmentNo} (${channel === 'cash' ? 'ເງິນສົດ' : 'ໂອນ'})${lateFeeNote}`,
            payload: { installmentNo, channel, receipt, verifiedMethod: method },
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
      const calc = calculateEarlyPayoff(loan, todayIso);
      const updatedSchedule = loan.schedule.map((row) =>
        row.status === 'paid'
          ? row
          : {
              ...row,
              status: 'paid' as const,
              paidAmount: row.principalDue,
              paidAt: nowIso,
            }
      );
      const updatedLoan: LoanContract = {
        ...loan,
        schedule: updatedSchedule,
        totalPrincipalPaid: loan.totalPrincipalPaid + calc.remainingPrincipal,
        totalInterestPaid: loan.totalInterestPaid + calc.currentPeriodInterest,
        status: 'closed',
        earlyPayoffClosed: true,
        earlyPayoffRebate: calc.interestRebate,
      };

      setLocalLoans((prev) =>
        prev.map((item) => (item.id === loan.id ? updatedLoan : item))
      );

      const receipt: PaymentReceipt = {
        receiptNo,
        timestamp: nowIso,
        loanId: loan.id,
        customerName: loan.customerName,
        customerPhone: loan.customerPhone,
        installmentLabel: `ຊຳລະປິດບັນຊີກ່ອນກຳນົດ (${calc.remainingInstallmentsCount} ງວດທີ່ເຫຼືອ)`,
        principalPaid: calc.remainingPrincipal,
        interestPaid: calc.currentPeriodInterest,
        rebateGiven: calc.interestRebate,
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
        summary: `ປິດບັນຊີກ່ອນກຳນົດ ສ່ວນຫຼຸດດອກເບ້ຍ ${formatLAK(calc.interestRebate)} ຜ່ານ${channel === 'cash' ? 'ເງິນສົດ' : 'ໂອນ'}`,
        amount: calc.netPayoffAmount,
        verifiedMethod: method,
      };

      if (isOfflineMode) {
        setOfflineQueue((prev) => [
          {
            id: `OFF-${Date.now()}`,
            queuedAt: nowIso,
            type: 'EARLY_PAYOFF',
            loanId: loan.id,
            customerName: loan.customerName,
            amount: calc.netPayoffAmount,
            description: `ປິດບັນຊີກ່ອນກຳນົດ (ຫຼຸດດອກເບ້ຍ ${formatLAK(calc.interestRebate)})`,
            payload: { channel, receipt, verifiedMethod: method },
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
    }
  };

  const handleSyncOfflineQueue = async () => {
    if (offlineQueue.length === 0 || isOfflineMode) return;
    const nowIso = new Date().toISOString();

    const syncedLogs: AuditEntry[] = offlineQueue.map((item, idx) => ({
      id: `AUD-${Date.now()}-${idx}`,
      timestamp: nowIso,
      officerId: currentOfficer.id,
      officerName: currentOfficer.name,
      officerRole: currentOfficer.role,
      actionType: item.type === 'RESET_DATA' ? 'RESET_DATA' : 'OFFLINE_SYNC',
      loanId: item.loanId,
      customerName: item.customerName,
      summary:
        item.type === 'RESET_DATA'
          ? `${item.description} (ຊິ້ງຈາກໂໝດອອບລາຍ · ${formatDateTimeLao(nowIso)})`
          : `ຊິ້ງຂໍ້ມູນຈາກໂໝດອອບລາຍ: ${item.description}`,
      amount: item.amount,
      verifiedMethod: item.payload.verifiedMethod,
      syncedFromOffline: true,
    }));

    setLocalAuditLogs((prev) => [...syncedLogs, ...prev]);

    if (cloudUser && activeWorkspaceId) {
      setIsCloudBusy(true);
      try {
        for (const item of offlineQueue) {
          const matchingLoan = localLoans.find((l) => l.id === item.loanId);
          if (item.type === 'RESET_DATA' && item.payload.resetScope) {
            await resetCloudWorkspaceData(
              activeWorkspaceId,
              item.payload.resetScope,
              SEED_LOAN_IDS,
              SEED_AUDIT_IDS
            );
          } else if (item.type === 'EDIT_LOAN' && item.payload.newLoan) {
            await updateCloudLoan(activeWorkspaceId, item.payload.newLoan, true);
          } else if (item.type === 'DELETE_LOAN') {
            await deleteCloudLoan(activeWorkspaceId, item.loanId);
          } else if (item.type === 'EDIT_AUDIT' && item.payload.auditEntry) {
            await updateCloudAuditEntry(activeWorkspaceId, item.payload.auditEntry);
          } else if (item.type === 'DELETE_AUDIT') {
            await deleteCloudAuditEntry(activeWorkspaceId, item.loanId);
          } else if (item.type === 'NEW_LOAN' && item.payload.newLoan) {
            await createCloudLoan(activeWorkspaceId, cloudUser.uid, item.payload.newLoan);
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

  const navItems: { key: ActiveTab; label: string; shortLabel: string; icon: typeof LayoutDashboard }[] = [
    { key: 'dashboard', label: 'ພາບລວມ', shortLabel: 'ພາບລວມ', icon: LayoutDashboard },
    { key: 'contracts', label: 'ສັນຍາສິນເຊື່ອ', shortLabel: 'ສັນຍາ', icon: FileText },
    { key: 'simulator', label: 'ສ້າງ ແລະ ຈຳລອງ', shortLabel: 'ຈຳລອງ', icon: Calculator },
    { key: 'reports', label: 'ລາຍງານ & ວິເຄາະ', shortLabel: 'ລາຍງານ', icon: BarChart3 },
    { key: 'notifications', label: 'ແຈ້ງເຕືອນ', shortLabel: 'ເຕືອນ', icon: Bell },
    { key: 'audit', label: 'Cloud & ກວດທານ', shortLabel: 'Cloud', icon: ShieldCheck },
  ];

  const activeTitle = navItems.find((n) => n.key === activeTab)?.label ?? 'ພາບລວມ';

  return (
    <div className="min-h-screen bg-[#F7F6F2] text-zinc-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-zinc-200/90 z-30">
        <div className="h-16 px-4 flex items-center gap-3 border-b border-zinc-200/90">
          <ChampaLogo size={38} className="shrink-0" />
          <div className="min-w-0">
            <span className="block text-base font-bold tracking-tight text-zinc-900 whitespace-nowrap truncate">
              ຈຳປາ ລາຍວັນ
            </span>
            <span className="block text-[10px] font-medium tracking-wider text-amber-800 uppercase truncate">
              CHAMPA LAIYVAN
            </span>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="ເມນູຫຼັກ">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`group btn-tactile w-full flex items-center justify-between gap-3 px-3.5 py-2.5 min-h-[44px] rounded-xl text-sm font-medium cursor-pointer ${
                  isActive
                    ? 'bg-amber-50 text-zinc-900 border border-amber-200/70'
                    : 'text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900'
                }`}
              >
                <span className="flex items-center gap-3 whitespace-nowrap">
                  <Icon
                    className={`w-4.5 h-4.5 shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                      isActive ? 'text-amber-700' : ''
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
        <div className="p-4 border-t border-zinc-200/90 space-y-3">
          {cloudUser ? (
            <div className="rounded-xl bg-amber-50/80 border border-amber-200/80 p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-zinc-950 truncate">
                    {currentOfficer.name}
                  </div>
                  <div className="text-[11px] text-zinc-600 truncate">
                    {cloudUser.email || cloudUser.uid}
                  </div>
                </div>
                <Cloud className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-amber-200/60">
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
              className="btn-tactile w-full flex items-center justify-center gap-2 px-3 py-2.5 min-h-[42px] text-xs font-medium text-amber-50 bg-zinc-900 hover:bg-zinc-800 rounded-xl cursor-pointer"
            >
              <Cloud className="w-4 h-4 shrink-0 text-amber-300" aria-hidden="true" />
              <span>ເຂົ້າສູ່ລະບົບດ້ວຍ Google</span>
            </button>
          )}

          <PWAInstallButton />

          <button
            type="button"
            onClick={() => setIsScreenLocked(true)}
            className="btn-tactile w-full flex items-center justify-center gap-2 px-3 py-2 min-h-[40px] text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-xl cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>ລັອກໜ້າຈໍຄວາມປອດໄພ</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar (Compact 52px on Mobile, 64px on Desktop) */}
        <header className="sticky top-0 z-20 h-[52px] lg:h-16 bg-white/95 backdrop-blur-xs border-b border-zinc-200/90 px-4 sm:px-6 flex items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <ChampaLogo size={30} className="lg:hidden shrink-0" />
            <span className="lg:hidden font-bold text-sm text-zinc-900 whitespace-nowrap tracking-tight">
              ຈຳປາ ລາຍວັນ
            </span>
            <span className="lg:hidden text-zinc-300" aria-hidden="true">/</span>
            <span className="text-sm font-semibold text-zinc-800 truncate">{activeTitle}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />

            {/* Cloud Sync Status / Connect Button */}
            {cloudUser ? (
              <button
                type="button"
                onClick={() => setActiveTab('audit')}
                className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-xl bg-amber-50 border border-amber-200 text-zinc-900 whitespace-nowrap cursor-pointer"
              >
                <Cloud className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Cloud Sync</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignInGoogle}
                className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-xl bg-zinc-900 hover:bg-zinc-800 text-amber-50 whitespace-nowrap cursor-pointer"
              >
                <CloudOff className="w-3.5 h-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                <span className="hidden sm:inline">ເຊື່ອມຕໍ່ Cloud</span>
                <span className="sm:hidden">Cloud</span>
              </button>
            )}

            {/* Connection / Offline Mode Toggle */}
            <button
              type="button"
              onClick={() => setIsOfflineMode((prev) => !prev)}
              title="ສະຫຼັບໂໝດອອນລາຍ / ອອບລາຍ"
              className={`btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-xl border whitespace-nowrap cursor-pointer ${
                isOfflineMode
                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                  : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
              }`}
            >
              {isOfflineMode ? (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
                  <span>ອອບລາຍ</span>
                </>
              ) : (
                <>
                  <Wifi className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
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
                className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium bg-amber-600 hover:bg-amber-700 text-white rounded-xl whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">ຊິ້ງຂໍ້ມູນ</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsScreenLocked(true)}
              aria-label="ລັອກໜ້າຈໍ"
              className="btn-tactile lg:hidden w-9 h-9 flex items-center justify-center rounded-xl border border-zinc-200 text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Sync / Cloud Notices */}
        {syncNotice && (
          <div className="mx-4 sm:mx-6 mt-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-900 font-medium">
            {syncNotice}
          </div>
        )}

        {cloudError && (
          <div className="mx-4 sm:mx-6 mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-center justify-between gap-3">
            <span className="break-words">{cloudError}</span>
            <button
              type="button"
              onClick={() => setCloudError(null)}
              className="text-xs font-semibold text-red-700 hover:underline shrink-0 cursor-pointer"
            >
              ປິດ
            </button>
          </div>
        )}

        {/* Prompt to Sign In with Google when not yet authenticated */}
        {authReady && !cloudUser && (
          <div className="mx-4 sm:mx-6 mt-4 p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs sm:text-sm text-zinc-950">
              <span className="font-semibold">ເຂົ້າສູ່ລະບົບດ້ວຍບັນຊີ Google:</span>{' '}
              ເພື່ອຢືນຢັນສິດ Admin ສູງສຸດ, ຈັດການລາຍຊື່ຜູ້ໃຊ້ງານ ແລະ ຊິ້ງຂໍ້ມູນຂຶ້ນ Cloud ອັດຕະໂນມັດ.
            </div>
            <button
              type="button"
              onClick={handleSignInGoogle}
              className="btn-tactile min-h-[40px] px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-xs font-medium rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              ເຂົ້າສູ່ລະບົບດ້ວຍ Google
            </button>
          </div>
        )}

        {/* Prompt to upload local data if Cloud workspace is signed in & empty */}
        {cloudUser && cloudLoans !== null && cloudLoans.length === 0 && localLoans.length > 0 && !isOfflineMode && (
          <div className="mx-4 sm:mx-6 mt-4 p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs sm:text-sm text-zinc-950">
              <span className="font-semibold">ຖານຂໍ້ມູນ Cloud ຂອງທ່ານຍັງວ່າງຢູ່:</span>{' '}
              ທ່ານສາມາດອັບໂຫຼດຂໍ້ມູນໃນເຄື່ອງ ({localLoans.length} ສັນຍາ) ຂຶ້ນ Cloud ເພື່ອເລີ່ມຊິ້ງຫຼາຍເຄື່ອງໄດ້ທັນທີ.
            </div>
            <button
              type="button"
              onClick={handleUploadLocalToCloud}
              disabled={isCloudBusy}
              className="btn-tactile min-h-[40px] px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-xs font-medium rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isCloudBusy ? 'ກຳລັງອັບໂຫຼດ...' : 'ອັບໂຫຼດຂໍ້ມູນຂຶ້ນ Cloud'}
            </button>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView
              loans={loans}
              isAdminManager={isAdminManager}
              onCollectPayment={(loan) => setCollectLoan(loan)}
              onEarlyPayoff={(loan) => setEarlyPayoffLoan(loan)}
              onInspectLoan={(loan) => setInspectedLoanId(loan.id)}
              onEditLoan={(loan) => setEditingLoan(loan)}
              onDeleteLoan={handleRequestDeleteLoan}
              onNavigateTab={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'contracts' && (
            <DashboardView
              loans={loans}
              isAdminManager={isAdminManager}
              onCollectPayment={(loan) => setCollectLoan(loan)}
              onEarlyPayoff={(loan) => setEarlyPayoffLoan(loan)}
              onInspectLoan={(loan) => setInspectedLoanId(loan.id)}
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
              onCreateLoan={handleCreateLoan}
            />
          )}

          {activeTab === 'reports' && <ReportsView loans={loans} />}

          {activeTab === 'notifications' && (
            <NotificationsView
              loans={loans}
              onCollectPayment={(loan) => setCollectLoan(loan)}
              onInspectLoan={(loan) => setInspectedLoanId(loan.id)}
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
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Thumb Tab Bar (58px height; combined mobile sticky = 110px <= 15% cap) */}
      <nav
        aria-label="ເມນູມືຖື"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-[58px] bg-white/95 backdrop-blur-md border-t border-zinc-200 grid grid-cols-6 items-center print:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setActiveTab(item.key)}
              className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium relative active:scale-95 transition-all cursor-pointer ${
                isActive ? 'text-amber-700 font-semibold' : 'text-zinc-500'
              }`}
            >
              <Icon className="w-4.5 h-4.5" aria-hidden="true" />
              <span className="truncate max-w-full px-0.5">{item.shortLabel}</span>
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
        onUpdateApproval={handleUpdateApproval}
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

      {/* Simple OK / Cancel Confirmation Modal */}
      <SimpleConfirmModal
        isOpen={confirmAction !== null}
        title={confirmAction?.title ?? ''}
        message={confirmAction?.message ?? ''}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => confirmAction?.onConfirm()}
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

      {/* Manager-Only System Data Reset Modal (Simple OK / Cancel) */}
      <ResetDataModal
        isOpen={isResetModalOpen}
        defaultScope="all"
        officer={currentOfficer}
        sampleLoansCount={loans.filter((l) => SEED_LOAN_IDS.includes(l.id)).length}
        totalLoansCount={loans.length}
        totalAuditCount={auditLogs.length}
        isCloudConnected={Boolean(cloudUser)}
        isOfflineMode={isOfflineMode}
        onClose={() => setIsResetModalOpen(false)}
        onConfirmReset={executeResetData}
      />

      {/* PIN / Biometric Verification Modal */}
      <PinVerificationModal
        isOpen={pendingPinAction !== null}
        title={
          pendingPinAction?.type === 'RESET_DATA'
            ? 'ຢືນຢັນການລ້າງຂໍ້ມູນລະບົບ'
            : pendingPinAction?.type === 'EARLY_PAYOFF'
              ? 'ຢືນຢັນປິດບັນຊີກ່ອນກຳນົດ'
              : 'ຢືນຢັນການຮັບຊຳລະເງິນ'
        }
        subtitle={
          pendingPinAction?.type === 'RESET_DATA'
            ? 'ການດຳເນີນການສະເພາະຜູ້ຈັດການສາຂາ'
            : pendingPinAction?.loan
              ? `${pendingPinAction.loan.customerName} · ${pendingPinAction.loan.id}`
              : ''
        }
        amount={pendingPinAction?.amount ?? 0}
        actionSummary={
          pendingPinAction?.type === 'RESET_DATA'
            ? pendingPinAction.resetScope === 'all'
              ? 'ລ້າງສັນຍາ ແລະ ປະຫວັດທັງໝົດ (Local + Cloud)'
              : 'ລ້າງສະເພາະຂໍ້ມູນທົດລອງ/ຕົວຢ່າງ'
            : undefined
        }
        securityNote={
          pendingPinAction?.type === 'RESET_DATA'
            ? 'ຢືນຢັນສິດຜູ້ຈັດການສາຂາເພື່ອປ້ອງກັນການລ້າງຂໍ້ມູນຜິດພາດ'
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
                <ChampaLogo size={60} />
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
