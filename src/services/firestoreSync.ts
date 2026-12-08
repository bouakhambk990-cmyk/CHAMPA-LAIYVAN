import {
  collection,
  deleteDoc,
  deleteField,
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
import {
  AuditEntry,
  LoanContract,
  ResetDataScope,
  WorkspaceMember,
  WorkspaceMemberRole,
  WorkspaceMeta,
} from '../types/loan';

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
  ownerUser: { uid: string; displayName: string | null; email: string | null },
  name: string
): Promise<void> {
  const path = `workspaces/${workspaceId}`;
  try {
    const ref = doc(db, 'workspaces', workspaceId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        name: clampString(name, 100) || 'ຈຳປາ ລາຍວັນ',
        ownerId: ownerUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const isOwner = !snap.exists() || snap.data()?.ownerId === ownerUser.uid;
    if (isOwner) {
      const memberRef = doc(db, 'workspaces', workspaceId, 'members', ownerUser.uid);
      const memberSnap = await getDoc(memberRef);
      if (!memberSnap.exists()) {
        const cleanEmail = ownerUser.email ? clampString(ownerUser.email.toLowerCase(), 150) : '';
        await setDoc(memberRef, {
          id: ownerUser.uid,
          uid: ownerUser.uid,
          ...(cleanEmail ? { email: cleanEmail } : {}),
          role: 'owner',
          displayName:
            clampString(ownerUser.displayName || ownerUser.email || 'ເຈົ້າຂອງລະບົບ', 120) ||
            'ເຈົ້າຂອງລະບົບ',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeWorkspaceMeta(
  workspaceId: string,
  onData: (meta: WorkspaceMeta | null) => void,
  onError: (err: Error) => void
): () => void {
  const path = `workspaces/${workspaceId}`;
  return onSnapshot(
    doc(db, 'workspaces', workspaceId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data();
      onData({
        id: snap.id,
        name: data.name ?? 'ຈຳປາ ລາຍວັນ',
        ownerId: data.ownerId ?? '',
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeWorkspaceMembers(
  workspaceId: string,
  onData: (members: WorkspaceMember[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `workspaces/${workspaceId}/members`;
  const q = query(
    collection(db, 'workspaces', workspaceId, 'members'),
    orderBy('createdAt', 'asc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: WorkspaceMember[] = snapshot.docs.map((d) => {
        const raw = d.data();
        return {
          id: raw.id ?? d.id,
          uid: raw.uid || undefined,
          email: raw.email || undefined,
          displayName: raw.displayName || 'ຜູ້ໃຊ້ງານ',
          role: (raw.role as WorkspaceMemberRole) ?? 'officer',
          createdAt: toIsoString(raw.createdAt),
          updatedAt: raw.updatedAt ? toIsoString(raw.updatedAt) : undefined,
        };
      });
      onData(list);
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

export function subscribeMyMembershipRole(
  workspaceId: string,
  uid: string,
  email: string | null,
  onRole: (role: WorkspaceMemberRole | null) => void
): () => void {
  let uidRole: WorkspaceMemberRole | null = null;
  let emailRole: WorkspaceMemberRole | null = null;

  const emit = () => {
    onRole(uidRole ?? emailRole ?? null);
  };

  const unsubUid = onSnapshot(
    doc(db, 'workspaces', workspaceId, 'members', uid),
    (snap) => {
      uidRole = snap.exists() ? ((snap.data()?.role as WorkspaceMemberRole) ?? null) : null;
      emit();
    },
    () => {
      uidRole = null;
      emit();
    }
  );

  let unsubEmail: (() => void) | undefined;
  const cleanEmail = email?.trim().toLowerCase();
  if (cleanEmail) {
    unsubEmail = onSnapshot(
      doc(db, 'workspaces', workspaceId, 'emailInvites', cleanEmail),
      (snap) => {
        emailRole = snap.exists() ? ((snap.data()?.role as WorkspaceMemberRole) ?? null) : null;
        emit();
      },
      () => {
        emailRole = null;
        emit();
      }
    );
  }

  return () => {
    unsubUid();
    if (unsubEmail) unsubEmail();
  };
}

export async function addWorkspaceMember(
  workspaceId: string,
  params: {
    displayName: string;
    identifier: string;
    role: 'manager' | 'reviewer' | 'officer';
  }
): Promise<void> {
  const rawIdentifier = params.identifier.trim();
  const cleanName = clampString(params.displayName, 120);
  if (!cleanName) {
    throw new Error('ກະລຸນາປ້ອນຊື່ຜູ້ໃຊ້ງານ');
  }

  const isEmail = rawIdentifier.includes('@');
  const batch = writeBatch(db);

  if (isEmail) {
    const cleanEmail = rawIdentifier.toLowerCase();
    const emailValid =
      cleanEmail.length >= 3 &&
      cleanEmail.length <= 128 &&
      /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(cleanEmail) &&
      !cleanEmail.includes('..');
    if (!emailValid) {
      throw new Error('ຮູບແບບອີເມວບໍ່ຖືກຕ້ອງ');
    }

    const memberId = `MBR-${Date.now()}`;
    const path = `workspaces/${workspaceId}/members/${memberId}`;
    try {
      batch.set(doc(db, 'workspaces', workspaceId, 'members', memberId), {
        id: memberId,
        email: cleanEmail,
        role: params.role,
        displayName: cleanName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'workspaces', workspaceId, 'emailInvites', cleanEmail), {
        email: cleanEmail,
        memberId,
        role: params.role,
        displayName: cleanName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  } else {
    const cleanUid = clampString(rawIdentifier, 128);
    if (!cleanUid || !/^[a-zA-Z0-9_-]+$/.test(cleanUid)) {
      throw new Error('ກະລຸນາປ້ອນອີເມວ Google ຫຼື Google UID ທີ່ຖືກຕ້ອງ');
    }

    const path = `workspaces/${workspaceId}/members/${cleanUid}`;
    try {
      batch.set(doc(db, 'workspaces', workspaceId, 'members', cleanUid), {
        id: cleanUid,
        uid: cleanUid,
        role: params.role,
        displayName: cleanName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
}

export async function updateWorkspaceMemberRole(
  workspaceId: string,
  member: WorkspaceMember,
  nextRole: 'manager' | 'reviewer' | 'officer'
): Promise<void> {
  if (member.role === 'owner') return;
  const path = `workspaces/${workspaceId}/members/${member.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', workspaceId, 'members', member.id), {
      role: nextRole,
      updatedAt: serverTimestamp(),
    });
    if (member.email) {
      const cleanEmail = member.email.toLowerCase();
      batch.update(doc(db, 'workspaces', workspaceId, 'emailInvites', cleanEmail), {
        role: nextRole,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeWorkspaceMember(
  workspaceId: string,
  member: WorkspaceMember
): Promise<void> {
  if (member.role === 'owner') return;
  const path = `workspaces/${workspaceId}/members/${member.id}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'workspaces', workspaceId, 'members', member.id));
    if (member.email) {
      batch.delete(doc(db, 'workspaces', workspaceId, 'emailInvites', member.email.toLowerCase()));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function buildLoanUpdatePayload(loan: LoanContract, fullEdit: boolean) {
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

  if (fullEdit) {
    updatePayload.customerName = clampString(loan.customerName, 150);
    updatePayload.customerPhone = clampString(loan.customerPhone, 40) || '020 0000 0000';
    updatePayload.villageDistrict = clampString(loan.villageDistrict, 200) || 'ນະຄອນຫຼວງວຽງຈັນ';
    updatePayload.purpose = clampString(loan.purpose, 250) || 'ທຶນໝູນວຽນ';
    updatePayload.principalAmount = Number(loan.principalAmount);
    updatePayload.monthlyInterestRate = Number(loan.monthlyInterestRate);
    updatePayload.termCount = Math.max(1, Math.min(365, Math.round(loan.termCount)));
    updatePayload.interestMethod = loan.interestMethod;
    updatePayload.frequency = loan.frequency;
    updatePayload.startDate = clampString(loan.startDate, 20);
    updatePayload.dailyPenaltyRate = Number(loan.dailyPenaltyRate ?? 0.15);
    if (loan.creditAnalysis) {
      updatePayload.creditAnalysis = loan.creditAnalysis;
    }
    if (loan.collateral) {
      updatePayload.collateral = loan.collateral;
    }
  }
  return updatePayload;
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
    createdBy: clampString(loan.createdBy, 128) || ownerId,
    officerName: clampString(loan.officerName, 120) || 'ຜູ້ດູແລລະບົບ',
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

export async function updateCloudLoan(
  workspaceId: string,
  loan: LoanContract,
  fullEdit = false
): Promise<void> {
  const path = `workspaces/${workspaceId}/loans/${loan.id}`;
  try {
    await updateDoc(
      doc(db, 'workspaces', workspaceId, 'loans', loan.id),
      buildLoanUpdatePayload(loan, fullEdit)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudLoan(workspaceId: string, loanId: string): Promise<void> {
  const path = `workspaces/${workspaceId}/loans/${loanId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'loans', loanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateCloudAuditEntry(workspaceId: string, entry: AuditEntry): Promise<void> {
  const path = `workspaces/${workspaceId}/auditLogs/${entry.id}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'auditLogs', entry.id), {
      customerName: clampString(entry.customerName, 150),
      summary: clampString(entry.summary, 300),
      officerName: clampString(entry.officerName, 120),
      officerRole: clampString(entry.officerRole, 120),
      amount: typeof entry.amount === 'number' ? entry.amount : deleteField(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudAuditEntry(workspaceId: string, auditId: string): Promise<void> {
  const path = `workspaces/${workspaceId}/auditLogs/${auditId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'auditLogs', auditId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function serializeAuditForCreate(entry: AuditEntry, ownerId: string) {
  const payload: Record<string, unknown> = {
    id: clampString(entry.id, 64),
    ownerId,
    officerId: clampString(entry.officerId, 128) || ownerId,
    officerName: clampString(entry.officerName, 120) || 'ຜູ້ດູແລລະບົບ',
    officerRole: clampString(entry.officerRole, 120) || 'ຜູ້ຈັດການສາຂາ',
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
    const [existingLoansSnap, existingAuditsSnap] = await Promise.all([
      getDocs(collection(db, 'workspaces', workspaceId, 'loans')),
      getDocs(collection(db, 'workspaces', workspaceId, 'auditLogs')),
    ]);
    const existingLoanIds = new Set(existingLoansSnap.docs.map((d) => d.id));
    const existingAuditIds = new Set(existingAuditsSnap.docs.map((d) => d.id));

    const ops: Array<(b: ReturnType<typeof writeBatch>) => void> = [];
    for (const loan of loans) {
      const ref = doc(db, 'workspaces', workspaceId, 'loans', loan.id);
      if (existingLoanIds.has(loan.id)) {
        ops.push((b) => b.update(ref, buildLoanUpdatePayload(loan, true)));
      } else {
        ops.push((b) => b.set(ref, serializeLoanForCreate(loan, ownerId)));
      }
    }
    for (const entry of auditLogs) {
      const ref = doc(db, 'workspaces', workspaceId, 'auditLogs', entry.id);
      if (!existingAuditIds.has(entry.id)) {
        ops.push((b) => b.set(ref, serializeAuditForCreate(entry, ownerId)));
      }
    }

    const CHUNK = 400;
    for (let i = 0; i < ops.length; i += CHUNK) {
      const batch = writeBatch(db);
      for (const op of ops.slice(i, i + CHUNK)) {
        op(batch);
      }
      await batch.commit();
    }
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
  const q = query(
    collection(db, 'workspaces', workspaceId, 'loans'),
    orderBy('createdAt', 'desc'),
    limit(100)
  );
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
