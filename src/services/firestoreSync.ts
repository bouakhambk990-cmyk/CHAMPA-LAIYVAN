import {
  collection,
  doc,
  DocumentReference,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { AuditEntry, LoanContract, ResetDataScope } from '../types/loan';

function clampString(val: string, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function toIsoString(ts: unknown): string {
  if (ts instanceof Timestamp) {
    return ts.toDate().toISOString();
  }
  if (typeof ts === 'string') return ts;
  return new Date().toISOString();
}

export async function ensureWorkspace(
  workspaceId: string,
  ownerId: string,
  name: string
): Promise<void> {
  const path = `workspaces/${workspaceId}`;
  try {
    const ref = doc(db, 'workspaces', workspaceId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        name: clampString(name, 100) || 'ຈຳປາ ລາຍວັນ',
        ownerId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function addWorkspaceMember(
  workspaceId: string,
  memberUid: string,
  displayName: string,
  role: 'officer' | 'manager'
): Promise<void> {
  const cleanUid = clampString(memberUid, 128);
  const path = `workspaces/${workspaceId}/members/${cleanUid}`;
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'members', cleanUid), {
      uid: cleanUid,
      role,
      displayName: clampString(displayName, 120) || 'Staff Officer',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function serializeLoanForCreate(loan: LoanContract, ownerId: string) {
  const payload: Record<string, unknown> = {
    id: clampString(loan.id, 64),
    ownerId,
    customerName: clampString(loan.customerName, 150),
    customerPhone: clampString(loan.customerPhone, 40) || '020 0000 0000',
    villageDistrict: clampString(loan.villageDistrict, 200) || 'ນະຄອນຫຼວງວຽງຈັນ',
    purpose: clampString(loan.purpose, 250) || 'ທຶນໝູນວຽນ',
    principalAmount: Number(loan.principalAmount),
    monthlyInterestRate: Number(loan.monthlyInterestRate),
    termCount: Math.max(1, Math.min(365, Math.round(loan.termCount))),
    interestMethod: loan.interestMethod,
    frequency: loan.frequency,
    startDate: clampString(loan.startDate, 20),
    createdBy: clampString(loan.createdBy, 128),
    officerName: clampString(loan.officerName, 120),
    status: loan.status,
    totalInterestPaid: Number(loan.totalInterestPaid ?? 0),
    totalPrincipalPaid: Number(loan.totalPrincipalPaid ?? 0),
    totalLateFeePaid: Number(loan.totalLateFeePaid ?? 0),
    dailyPenaltyRate: Number(loan.dailyPenaltyRate ?? 0.15),
    schedule: loan.schedule.slice(0, 365).map((r) => ({
      installmentNo: r.installmentNo,
      dueDate: r.dueDate,
      beginningBalance: r.beginningBalance,
      principalDue: r.principalDue,
      interestDue: r.interestDue,
      totalDue: r.totalDue,
      endingBalance: r.endingBalance,
      status: r.status,
      ...(typeof r.paidAmount === 'number' ? { paidAmount: r.paidAmount } : {}),
      ...(typeof r.lateFeePaid === 'number' ? { lateFeePaid: r.lateFeePaid } : {}),
      ...(r.paidAt ? { paidAt: r.paidAt } : {}),
    })),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (typeof loan.earlyPayoffClosed === 'boolean') {
    payload.earlyPayoffClosed = loan.earlyPayoffClosed;
  }
  if (typeof loan.earlyPayoffRebate === 'number') {
    payload.earlyPayoffRebate = loan.earlyPayoffRebate;
  }
  if (loan.creditAnalysis) {
    payload.creditAnalysis = loan.creditAnalysis;
  }
  if (loan.collateral) {
    payload.collateral = loan.collateral;
  }
  if (loan.approvalStatus) {
    payload.approvalStatus = loan.approvalStatus;
  }
  if (loan.reviewedBy) {
    payload.reviewedBy = clampString(loan.reviewedBy, 120);
  }
  if (loan.approvedBy) {
    payload.approvedBy = clampString(loan.approvedBy, 120);
  }
  if (loan.approvedAt) {
    payload.approvedAt = clampString(loan.approvedAt, 64);
  }
  return payload;
}

export async function createCloudLoan(
  workspaceId: string,
  ownerId: string,
  loan: LoanContract
): Promise<void> {
  const path = `workspaces/${workspaceId}/loans/${loan.id}`;
  try {
    await setDoc(
      doc(db, 'workspaces', workspaceId, 'loans', loan.id),
      serializeLoanForCreate(loan, ownerId)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudLoan(workspaceId: string, loan: LoanContract): Promise<void> {
  const path = `workspaces/${workspaceId}/loans/${loan.id}`;
  try {
    const updatePayload: Record<string, unknown> = {
      schedule: loan.schedule.slice(0, 365).map((r) => ({
        installmentNo: r.installmentNo,
        dueDate: r.dueDate,
        beginningBalance: r.beginningBalance,
        principalDue: r.principalDue,
        interestDue: r.interestDue,
        totalDue: r.totalDue,
        endingBalance: r.endingBalance,
        status: r.status,
        ...(typeof r.paidAmount === 'number' ? { paidAmount: r.paidAmount } : {}),
        ...(typeof r.lateFeePaid === 'number' ? { lateFeePaid: r.lateFeePaid } : {}),
        ...(r.paidAt ? { paidAt: r.paidAt } : {}),
      })),
      status: loan.status,
      totalInterestPaid: Number(loan.totalInterestPaid),
      totalPrincipalPaid: Number(loan.totalPrincipalPaid),
      totalLateFeePaid: Number(loan.totalLateFeePaid ?? 0),
      updatedAt: serverTimestamp(),
    };
    if (typeof loan.earlyPayoffClosed === 'boolean') {
      updatePayload.earlyPayoffClosed = loan.earlyPayoffClosed;
    }
    if (typeof loan.earlyPayoffRebate === 'number') {
      updatePayload.earlyPayoffRebate = loan.earlyPayoffRebate;
    }
    if (loan.approvalStatus) {
      updatePayload.approvalStatus = loan.approvalStatus;
    }
    if (loan.reviewedBy) {
      updatePayload.reviewedBy = clampString(loan.reviewedBy, 120);
    }
    if (loan.approvedBy) {
      updatePayload.approvedBy = clampString(loan.approvedBy, 120);
    }
    if (loan.approvedAt) {
      updatePayload.approvedAt = clampString(loan.approvedAt, 64);
    }

    await updateDoc(doc(db, 'workspaces', workspaceId, 'loans', loan.id), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function serializeAuditForCreate(entry: AuditEntry, ownerId: string) {
  const payload: Record<string, unknown> = {
    id: clampString(entry.id, 64),
    ownerId,
    officerId: clampString(entry.officerId, 64),
    officerName: clampString(entry.officerName, 120),
    officerRole: clampString(entry.officerRole, 120),
    actionType: entry.actionType,
    loanId: clampString(entry.loanId, 64),
    customerName: clampString(entry.customerName, 150),
    summary: clampString(entry.summary, 300),
    createdAt: serverTimestamp(),
  };
  if (typeof entry.amount === 'number') {
    payload.amount = entry.amount;
  }
  if (entry.verifiedMethod) {
    payload.verifiedMethod = entry.verifiedMethod;
  }
  if (typeof entry.syncedFromOffline === 'boolean') {
    payload.syncedFromOffline = entry.syncedFromOffline;
  }
  return payload;
}

export async function createCloudAuditEntry(
  workspaceId: string,
  ownerId: string,
  entry: AuditEntry
): Promise<void> {
  const path = `workspaces/${workspaceId}/auditLogs/${entry.id}`;
  try {
    await setDoc(
      doc(db, 'workspaces', workspaceId, 'auditLogs', entry.id),
      serializeAuditForCreate(entry, ownerId)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function uploadLocalPortfolioToCloud(
  workspaceId: string,
  ownerId: string,
  loans: LoanContract[],
  auditLogs: AuditEntry[]
): Promise<void> {
  const path = `workspaces/${workspaceId}`;
  try {
    const batch = writeBatch(db);
    for (const loan of loans.slice(0, 20)) {
      const ref = doc(db, 'workspaces', workspaceId, 'loans', loan.id);
      batch.set(ref, serializeLoanForCreate(loan, ownerId));
    }
    for (const entry of auditLogs.slice(0, 20)) {
      const ref = doc(db, 'workspaces', workspaceId, 'auditLogs', entry.id);
      batch.set(ref, serializeAuditForCreate(entry, ownerId));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function resetCloudWorkspaceData(
  workspaceId: string,
  scope: ResetDataScope,
  seedLoanIds: readonly string[],
  seedAuditIds: readonly string[]
): Promise<{ deletedLoans: number; deletedAudits: number }> {
  const path = `workspaces/${workspaceId}`;
  try {
    const [loansSnap, auditsSnap] = await Promise.all([
      getDocs(collection(db, 'workspaces', workspaceId, 'loans')),
      getDocs(collection(db, 'workspaces', workspaceId, 'auditLogs')),
    ]);

    const seedLoanSet = new Set(seedLoanIds);
    const seedAuditSet = new Set(seedAuditIds);

    const loanRefsToDelete: DocumentReference[] = [];
    loansSnap.forEach((docSnap) => {
      if (scope === 'all' || seedLoanSet.has(docSnap.id)) {
        loanRefsToDelete.push(docSnap.ref);
      }
    });

    const auditRefsToDelete: DocumentReference[] = [];
    auditsSnap.forEach((docSnap) => {
      if (scope === 'all' || seedAuditSet.has(docSnap.id)) {
        auditRefsToDelete.push(docSnap.ref);
      }
    });

    const allRefs = [...loanRefsToDelete, ...auditRefsToDelete];
    const CHUNK_SIZE = 400;
    for (let i = 0; i < allRefs.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const ref of allRefs.slice(i, i + CHUNK_SIZE)) {
        batch.delete(ref);
      }
      await batch.commit();
    }

    return {
      deletedLoans: loanRefsToDelete.length,
      deletedAudits: auditRefsToDelete.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeWorkspaceLoans(
  workspaceId: string,
  onData: (loans: LoanContract[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `workspaces/${workspaceId}/loans`;
  const q = query(collection(db, 'workspaces', workspaceId, 'loans'), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: LoanContract[] = snapshot.docs.map((d) => {
        const raw = d.data();
        return {
          id: raw.id ?? d.id,
          customerName: raw.customerName,
          customerPhone: raw.customerPhone,
          villageDistrict: raw.villageDistrict,
          purpose: raw.purpose,
          principalAmount: raw.principalAmount,
          monthlyInterestRate: raw.monthlyInterestRate,
          termCount: raw.termCount,
          interestMethod: raw.interestMethod,
          frequency: raw.frequency,
          startDate: raw.startDate,
          createdAt: toIsoString(raw.createdAt),
          createdBy: raw.createdBy,
          officerName: raw.officerName,
          schedule: raw.schedule ?? [],
          status: raw.status,
          totalInterestPaid: raw.totalInterestPaid ?? 0,
          totalPrincipalPaid: raw.totalPrincipalPaid ?? 0,
          totalLateFeePaid: raw.totalLateFeePaid ?? 0,
          dailyPenaltyRate: raw.dailyPenaltyRate ?? 0.15,
          earlyPayoffClosed: raw.earlyPayoffClosed,
          earlyPayoffRebate: raw.earlyPayoffRebate,
          creditAnalysis: raw.creditAnalysis,
          collateral: raw.collateral,
          approvalStatus: raw.approvalStatus,
          reviewedBy: raw.reviewedBy,
          approvedBy: raw.approvedBy,
          approvedAt: raw.approvedAt,
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeWorkspaceAuditLogs(
  workspaceId: string,
  onData: (entries: AuditEntry[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `workspaces/${workspaceId}/auditLogs`;
  const q = query(
    collection(db, 'workspaces', workspaceId, 'auditLogs'),
    orderBy('createdAt', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: AuditEntry[] = snapshot.docs.map((d) => {
        const raw = d.data();
        return {
          id: raw.id ?? d.id,
          timestamp: toIsoString(raw.createdAt),
          officerId: raw.officerId,
          officerName: raw.officerName,
          officerRole: raw.officerRole,
          actionType: raw.actionType,
          loanId: raw.loanId,
          customerName: raw.customerName,
          summary: raw.summary,
          amount: raw.amount,
          verifiedMethod: raw.verifiedMethod,
          syncedFromOffline: raw.syncedFromOffline,
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}
