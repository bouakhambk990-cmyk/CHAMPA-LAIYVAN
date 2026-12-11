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
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AuditEntry,
  CapitalSettings,
  CurrencyCode,
  LoanContract,
  OperatingExpenseRecord,
  ResetDataScope,
  WorkspaceMember,
  WorkspaceMemberRole,
  WorkspaceMeta,
} from '../types/loan';
import {
  buildLegacyLoanIdMap,
  convertLegacyLoanId,
  getLoanDocKey,
  isLegacyLoanId,
  normalizeCustomIntervalDays,
  replaceLegacyLoanIdsInText,
  resolveCurrency,
} from '../utils/loanMath';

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

function serializeScheduleRow(r: LoanContract['schedule'][number]) {
  return {
    installmentNo: r.installmentNo,
    dueDate: r.dueDate,
    beginningBalance: Math.round(r.beginningBalance),
    principalDue: Math.round(r.principalDue),
    interestDue: Math.round(r.interestDue),
    ...(typeof r.originalInterestDue === 'number'
      ? { originalInterestDue: Math.round(r.originalInterestDue) }
      : {}),
    ...(typeof r.interestDiscountAmount === 'number' && r.interestDiscountAmount > 0
      ? { interestDiscountAmount: Math.round(r.interestDiscountAmount) }
      : {}),
    totalDue: Math.round(r.totalDue),
    endingBalance: Math.round(r.endingBalance),
    status: r.status,
    ...(typeof r.paidAmount === 'number' ? { paidAmount: Math.round(r.paidAmount) } : {}),
    ...(typeof r.paidPrincipal === 'number' ? { paidPrincipal: Math.round(r.paidPrincipal) } : {}),
    ...(typeof r.paidInterest === 'number' ? { paidInterest: Math.round(r.paidInterest) } : {}),
    ...(typeof r.lateFeePaid === 'number' ? { lateFeePaid: Math.round(r.lateFeePaid) } : {}),
    ...(r.paidAt ? { paidAt: clampString(r.paidAt, 64) } : {}),
    ...(Array.isArray(r.partialPayments) && r.partialPayments.length > 0
      ? {
          partialPayments: r.partialPayments.slice(-50).map((p) => ({
            id: clampString(p.id, 64),
            timestamp: clampString(p.timestamp, 64),
            amount: Math.round(p.amount),
            principalPaid: Math.round(p.principalPaid),
            interestPaid: Math.round(p.interestPaid),
            ...(typeof p.lateFeePaid === 'number' && p.lateFeePaid > 0
              ? { lateFeePaid: Math.round(p.lateFeePaid) }
              : {}),
            ...(typeof p.originalInterestDueBefore === 'number'
              ? { originalInterestDueBefore: Math.round(p.originalInterestDueBefore) }
              : {}),
            ...(typeof p.interestDiscountApplied === 'number' && p.interestDiscountApplied > 0
              ? { interestDiscountApplied: Math.round(p.interestDiscountApplied) }
              : {}),
            channel: p.channel,
            ...(p.receiptNo ? { receiptNo: clampString(p.receiptNo, 64) } : {}),
            ...(p.note ? { note: clampString(p.note, 200) } : {}),
          })),
        }
      : {}),
  };
}

function buildLoanUpdatePayload(loan: LoanContract, fullEdit: boolean) {
  const updatePayload: Record<string, unknown> = {
    schedule: loan.schedule.slice(0, 365).map(serializeScheduleRow),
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
  if (typeof loan.interestDiscountAmount === 'number') {
    updatePayload.interestDiscountAmount = Math.max(0, Number(loan.interestDiscountAmount));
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

  if (typeof loan.isArchived === 'boolean') {
    updatePayload.isArchived = loan.isArchived;
  }
  if (loan.archivedAt) {
    updatePayload.archivedAt = clampString(loan.archivedAt, 64);
  }
  if (loan.recycledToInternalId) {
    updatePayload.recycledToInternalId = clampString(loan.recycledToInternalId, 128);
  }

  if (fullEdit) {
    updatePayload.customerName = clampString(loan.customerName, 150);
    updatePayload.customerPhone = clampString(loan.customerPhone, 40);
    updatePayload.villageDistrict = clampString(loan.villageDistrict, 200);
    updatePayload.purpose = clampString(loan.purpose, 250);
    updatePayload.currency = resolveCurrency(loan.currency);
    updatePayload.principalAmount = Number(loan.principalAmount);
    updatePayload.monthlyInterestRate = Number(loan.monthlyInterestRate);
    updatePayload.termCount = Math.max(1, Math.min(365, Math.round(loan.termCount)));
    updatePayload.interestMethod = loan.interestMethod;
    updatePayload.frequency = loan.frequency;
    updatePayload.customIntervalDays =
      loan.frequency === 'custom'
        ? normalizeCustomIntervalDays(loan.customIntervalDays)
        : deleteField();
    updatePayload.startDate = clampString(loan.startDate, 20);
    updatePayload.dailyPenaltyRate = Number(loan.dailyPenaltyRate ?? 0);
    if (typeof loan.dailyPenaltyAmount === 'number') {
      updatePayload.dailyPenaltyAmount = Math.max(0, Number(loan.dailyPenaltyAmount));
    }
    updatePayload.interestDiscountEnabled = Boolean(loan.interestDiscountEnabled);
    if (loan.interestDiscountEnabled && loan.interestDiscountMode) {
      updatePayload.interestDiscountMode = loan.interestDiscountMode;
      updatePayload.interestDiscountValue = Math.max(0, Number(loan.interestDiscountValue ?? 0));
    } else {
      updatePayload.interestDiscountMode = deleteField();
      updatePayload.interestDiscountValue = deleteField();
    }
    if (typeof loan.originalTotalInterest === 'number') {
      updatePayload.originalTotalInterest = Math.max(0, Number(loan.originalTotalInterest));
    }
    updatePayload.interestDiscountAmount = Math.max(0, Number(loan.interestDiscountAmount ?? 0));
    updatePayload.creditAnalysis = loan.creditAnalysis ? loan.creditAnalysis : deleteField();
    updatePayload.collateral = loan.collateral ? loan.collateral : deleteField();
    if (loan.isDeleted) {
      updatePayload.isDeleted = true;
      if (loan.deletedAt) updatePayload.deletedAt = clampString(loan.deletedAt, 64);
      if (loan.deletedBy) updatePayload.deletedBy = clampString(loan.deletedBy, 120);
      if (loan.expiresAt) updatePayload.expiresAt = clampString(loan.expiresAt, 64);
    } else if (loan.isDeleted === false) {
      updatePayload.isDeleted = false;
      updatePayload.deletedAt = deleteField();
      updatePayload.deletedBy = deleteField();
      updatePayload.expiresAt = deleteField();
    }
  }
  return updatePayload;
}

function serializeLoanForCreate(loan: LoanContract, ownerId: string) {
  const payload: Record<string, unknown> = {
    id: clampString(loan.id, 64),
    ownerId,
    customerName: clampString(loan.customerName, 150),
    customerPhone: clampString(loan.customerPhone, 40),
    villageDistrict: clampString(loan.villageDistrict, 200),
    purpose: clampString(loan.purpose, 250),
    currency: resolveCurrency(loan.currency),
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
    dailyPenaltyRate: Number(loan.dailyPenaltyRate ?? 0),
    schedule: loan.schedule.slice(0, 365).map(serializeScheduleRow),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (loan.internalId && loan.internalId.trim()) {
    payload.internalId = clampString(loan.internalId, 128);
  }
  if (typeof loan.isArchived === 'boolean') {
    payload.isArchived = loan.isArchived;
  }
  if (loan.archivedAt) {
    payload.archivedAt = clampString(loan.archivedAt, 64);
  }
  if (loan.recycledToInternalId) {
    payload.recycledToInternalId = clampString(loan.recycledToInternalId, 128);
  }
  if (loan.frequency === 'custom') {
    payload.customIntervalDays = normalizeCustomIntervalDays(loan.customIntervalDays);
  }
  if (typeof loan.dailyPenaltyAmount === 'number') {
    payload.dailyPenaltyAmount = Math.max(0, Number(loan.dailyPenaltyAmount));
  }
  if (typeof loan.earlyPayoffClosed === 'boolean') {
    payload.earlyPayoffClosed = loan.earlyPayoffClosed;
  }
  if (typeof loan.earlyPayoffRebate === 'number') {
    payload.earlyPayoffRebate = loan.earlyPayoffRebate;
  }
  if (typeof loan.interestDiscountEnabled === 'boolean') {
    payload.interestDiscountEnabled = loan.interestDiscountEnabled;
  }
  if (loan.interestDiscountEnabled && loan.interestDiscountMode) {
    payload.interestDiscountMode = loan.interestDiscountMode;
  }
  if (loan.interestDiscountEnabled && typeof loan.interestDiscountValue === 'number') {
    payload.interestDiscountValue = Math.max(0, Number(loan.interestDiscountValue));
  }
  if (typeof loan.originalTotalInterest === 'number') {
    payload.originalTotalInterest = Math.max(0, Number(loan.originalTotalInterest));
  }
  if (typeof loan.interestDiscountAmount === 'number') {
    payload.interestDiscountAmount = Math.max(0, Number(loan.interestDiscountAmount));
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
  if (typeof loan.isDeleted === 'boolean') {
    payload.isDeleted = loan.isDeleted;
  }
  if (loan.isDeleted && loan.deletedAt) {
    payload.deletedAt = clampString(loan.deletedAt, 64);
  }
  if (loan.isDeleted && loan.deletedBy) {
    payload.deletedBy = clampString(loan.deletedBy, 120);
  }
  if (loan.isDeleted && loan.expiresAt) {
    payload.expiresAt = clampString(loan.expiresAt, 64);
  }
  return payload;
}

export async function createCloudLoan(
  workspaceId: string,
  ownerId: string,
  loan: LoanContract
): Promise<void> {
  const docKey = getLoanDocKey(loan);
  const path = `workspaces/${workspaceId}/loans/${docKey}`;
  try {
    await setDoc(
      doc(db, 'workspaces', workspaceId, 'loans', docKey),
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
  const docKey = getLoanDocKey(loan);
  const path = `workspaces/${workspaceId}/loans/${docKey}`;
  try {
    await updateDoc(
      doc(db, 'workspaces', workspaceId, 'loans', docKey),
      buildLoanUpdatePayload(loan, fullEdit)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function archiveCloudLoan(
  workspaceId: string,
  loanDocKey: string,
  params: { archivedAt: string; recycledToInternalId?: string }
): Promise<void> {
  const path = `workspaces/${workspaceId}/loans/${loanDocKey}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'loans', loanDocKey), {
      isArchived: true,
      archivedAt: clampString(params.archivedAt, 64),
      ...(params.recycledToInternalId
        ? { recycledToInternalId: clampString(params.recycledToInternalId, 128) }
        : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudLoan(workspaceId: string, loanDocKey: string): Promise<void> {
  const path = `workspaces/${workspaceId}/loans/${loanDocKey}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'loans', loanDocKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteCloudLoanWithRelatedData(
  workspaceId: string,
  loan: Pick<LoanContract, 'id' | 'internalId' | 'firestoreDocId'>,
  relatedAuditDocIds: string[] = [],
  hasDuplicateDisplayIdLoans = false
): Promise<{ deletedLoanDocId: string; deletedAuditCount: number }> {
  const docKey = getLoanDocKey(loan);
  const path = `workspaces/${workspaceId}/loans/${docKey}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'loans', docKey));

    const auditRefMap = new Map<string, DocumentReference>();
    for (const rawAuditId of relatedAuditDocIds) {
      const cleanId = rawAuditId?.trim();
      if (cleanId) {
        auditRefMap.set(cleanId, doc(db, 'workspaces', workspaceId, 'auditLogs', cleanId));
      }
    }

    const auditQueries = [
      getDocs(
        query(
          collection(db, 'workspaces', workspaceId, 'auditLogs'),
          where('loanId', '==', docKey)
        )
      ),
    ];
    if (!hasDuplicateDisplayIdLoans && loan.id && loan.id !== docKey) {
      auditQueries.push(
        getDocs(
          query(
            collection(db, 'workspaces', workspaceId, 'auditLogs'),
            where('loanId', '==', loan.id)
          )
        )
      );
    }

    const snapshots = await Promise.all(auditQueries);
    for (const snap of snapshots) {
      snap.forEach((d) => {
        auditRefMap.set(d.id, d.ref);
      });
    }

    const auditRefs = Array.from(auditRefMap.values());
    const CHUNK_SIZE = 400;
    for (let i = 0; i < auditRefs.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const ref of auditRefs.slice(i, i + CHUNK_SIZE)) {
        batch.delete(ref);
      }
      await batch.commit();
    }

    return {
      deletedLoanDocId: docKey,
      deletedAuditCount: auditRefs.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function softDeleteCloudLoan(
  workspaceId: string,
  loanDocKey: string,
  params: { deletedAt: string; deletedBy: string; expiresAt: string }
): Promise<void> {
  const path = `workspaces/${workspaceId}/loans/${loanDocKey}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'loans', loanDocKey), {
      isDeleted: true,
      deletedAt: clampString(params.deletedAt, 64),
      deletedBy: clampString(params.deletedBy, 120) || 'Admin',
      expiresAt: clampString(params.expiresAt, 64),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function restoreCloudLoan(workspaceId: string, loanDocKey: string): Promise<void> {
  const path = `workspaces/${workspaceId}/loans/${loanDocKey}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'loans', loanDocKey), {
      isDeleted: false,
      deletedAt: deleteField(),
      deletedBy: deleteField(),
      expiresAt: deleteField(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudAuditEntry(workspaceId: string, entry: AuditEntry): Promise<void> {
  const auditDocId = entry.firestoreDocId?.trim() || entry.id;
  const path = `workspaces/${workspaceId}/auditLogs/${auditDocId}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'auditLogs', auditDocId), {
      customerName: clampString(entry.customerName, 150),
      summary: clampString(entry.summary, 300),
      officerName: clampString(entry.officerName, 120),
      officerRole: clampString(entry.officerRole, 120),
      currency: resolveCurrency(entry.currency),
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
    currency: resolveCurrency(entry.currency),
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
      const docKey = getLoanDocKey(loan);
      const ref = doc(db, 'workspaces', workspaceId, 'loans', docKey);
      if (existingLoanIds.has(docKey)) {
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
    const [loansSnap, auditsSnap, expensesSnap] = await Promise.all([
      getDocs(collection(db, 'workspaces', workspaceId, 'loans')),
      getDocs(collection(db, 'workspaces', workspaceId, 'auditLogs')),
      scope === 'all'
        ? getDocs(collection(db, 'workspaces', workspaceId, 'operatingExpenses'))
        : Promise.resolve(null),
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

    const expenseRefsToDelete: DocumentReference[] = [];
    if (expensesSnap) {
      expensesSnap.forEach((docSnap) => {
        expenseRefsToDelete.push(docSnap.ref);
      });
    }

    const allRefs = [...loanRefsToDelete, ...auditRefsToDelete, ...expenseRefsToDelete];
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

function mapRawLoanDoc(docId: string, raw: Record<string, unknown>): LoanContract {
  const rawId = (raw.id as string) ?? docId;
  const resolvedInternalId =
    typeof raw.internalId === 'string' && raw.internalId
      ? raw.internalId
      : rawId !== docId
        ? docId
        : undefined;
  return {
    id: rawId,
    firestoreDocId: docId,
    ...(resolvedInternalId ? { internalId: resolvedInternalId } : {}),
    isArchived: raw.isArchived === true,
    archivedAt: typeof raw.archivedAt === 'string' ? raw.archivedAt : undefined,
    recycledToInternalId:
      typeof raw.recycledToInternalId === 'string' ? raw.recycledToInternalId : undefined,
    customerName: raw.customerName as string,
    customerPhone: (raw.customerPhone as string) ?? '',
    villageDistrict: (raw.villageDistrict as string) ?? '',
    purpose: (raw.purpose as string) ?? '',
    currency: resolveCurrency(raw.currency as CurrencyCode | undefined),
    principalAmount: raw.principalAmount as number,
    monthlyInterestRate: raw.monthlyInterestRate as number,
    termCount: raw.termCount as number,
    interestMethod: raw.interestMethod as LoanContract['interestMethod'],
    frequency: raw.frequency as LoanContract['frequency'],
    customIntervalDays:
      typeof raw.customIntervalDays === 'number'
        ? normalizeCustomIntervalDays(raw.customIntervalDays)
        : undefined,
    startDate: raw.startDate as string,
    createdAt: toIsoString(raw.createdAt),
    createdBy: raw.createdBy as string,
    officerName: raw.officerName as string,
    schedule: (raw.schedule as LoanContract['schedule']) ?? [],
    status: raw.status as LoanContract['status'],
    totalInterestPaid: (raw.totalInterestPaid as number) ?? 0,
    totalPrincipalPaid: (raw.totalPrincipalPaid as number) ?? 0,
    totalLateFeePaid: (raw.totalLateFeePaid as number) ?? 0,
    dailyPenaltyRate: (raw.dailyPenaltyRate as number) ?? 0.15,
    dailyPenaltyAmount:
      typeof raw.dailyPenaltyAmount === 'number' ? raw.dailyPenaltyAmount : undefined,
    earlyPayoffClosed: raw.earlyPayoffClosed as boolean | undefined,
    earlyPayoffRebate: raw.earlyPayoffRebate as number | undefined,
    interestDiscountEnabled:
      typeof raw.interestDiscountEnabled === 'boolean' ? raw.interestDiscountEnabled : undefined,
    interestDiscountMode:
      raw.interestDiscountMode === 'amount' || raw.interestDiscountMode === 'percent'
        ? raw.interestDiscountMode
        : undefined,
    interestDiscountValue:
      typeof raw.interestDiscountValue === 'number' ? raw.interestDiscountValue : undefined,
    originalTotalInterest:
      typeof raw.originalTotalInterest === 'number' ? raw.originalTotalInterest : undefined,
    interestDiscountAmount:
      typeof raw.interestDiscountAmount === 'number' ? raw.interestDiscountAmount : undefined,
    creditAnalysis: raw.creditAnalysis as LoanContract['creditAnalysis'],
    collateral: raw.collateral as LoanContract['collateral'],
    approvalStatus: raw.approvalStatus as LoanContract['approvalStatus'],
    reviewedBy: raw.reviewedBy as string | undefined,
    approvedBy: raw.approvedBy as string | undefined,
    approvedAt: raw.approvedAt as string | undefined,
    isDeleted: raw.isDeleted === true,
    deletedAt: typeof raw.deletedAt === 'string' ? raw.deletedAt : undefined,
    deletedBy: typeof raw.deletedBy === 'string' ? raw.deletedBy : undefined,
    expiresAt: typeof raw.expiresAt === 'string' ? raw.expiresAt : undefined,
  };
}

export async function migrateCloudLegacyLoanIds(
  workspaceId: string,
  ownerId: string
): Promise<{ migratedLoans: number; migratedAudits: number }> {
  const path = `workspaces/${workspaceId}`;
  try {
    const [loansSnap, auditsSnap] = await Promise.all([
      getDocs(collection(db, 'workspaces', workspaceId, 'loans')),
      getDocs(collection(db, 'workspaces', workspaceId, 'auditLogs')),
    ]);

    const allLoans = loansSnap.docs.map((d) => mapRawLoanDoc(d.id, d.data()));
    const idMap = buildLegacyLoanIdMap(allLoans);
    const legacyLoanDocs = loansSnap.docs.filter((d) => isLegacyLoanId(d.id));

    const writeOps: Array<(b: ReturnType<typeof writeBatch>) => void> = [];
    const oldLoanRefs: DocumentReference[] = [];

    for (const oldDoc of legacyLoanDocs) {
      const loanObj = mapRawLoanDoc(oldDoc.id, oldDoc.data());
      const nextId = idMap[loanObj.id] ?? convertLegacyLoanId(loanObj.id);
      const migratedLoan: LoanContract = { ...loanObj, id: nextId };
      const newRef = doc(db, 'workspaces', workspaceId, 'loans', nextId);
      const originalOwnerId =
        typeof oldDoc.data()?.ownerId === 'string' && oldDoc.data().ownerId
          ? String(oldDoc.data().ownerId)
          : ownerId;
      writeOps.push((b) => b.set(newRef, serializeLoanForCreate(migratedLoan, originalOwnerId)));
      oldLoanRefs.push(oldDoc.ref);
    }

    let migratedAudits = 0;
    for (const auditDoc of auditsSnap.docs) {
      const raw = auditDoc.data();
      const rawLoanId = String(raw.loanId ?? '');
      const rawSummary = String(raw.summary ?? '');
      const nextLoanId =
        idMap[rawLoanId] ?? (isLegacyLoanId(rawLoanId) ? convertLegacyLoanId(rawLoanId) : rawLoanId);
      const nextSummary = replaceLegacyLoanIdsInText(rawSummary);
      if (nextLoanId !== rawLoanId || nextSummary !== rawSummary) {
        migratedAudits += 1;
        writeOps.push((b) =>
          b.update(auditDoc.ref, {
            loanId: clampString(nextLoanId, 64),
            summary: clampString(nextSummary, 300),
          })
        );
      }
    }

    const CHUNK = 400;
    for (let i = 0; i < writeOps.length; i += CHUNK) {
      const batch = writeBatch(db);
      for (const op of writeOps.slice(i, i + CHUNK)) {
        op(batch);
      }
      await batch.commit();
    }

    // Delete old LN- loan documents only AFTER new CP- documents & audit references are safely committed
    for (let i = 0; i < oldLoanRefs.length; i += CHUNK) {
      const batch = writeBatch(db);
      for (const ref of oldLoanRefs.slice(i, i + CHUNK)) {
        batch.delete(ref);
      }
      await batch.commit();
    }

    return {
      migratedLoans: legacyLoanDocs.length,
      migratedAudits,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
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
    limit(250)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: LoanContract[] = snapshot.docs.map((d) => mapRawLoanDoc(d.id, d.data()));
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
    limit(200)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: AuditEntry[] = snapshot.docs.map((d) => {
        const raw = d.data();
        return {
          id: raw.id ?? d.id,
          firestoreDocId: d.id,
          timestamp: toIsoString(raw.createdAt),
          officerId: raw.officerId,
          officerName: raw.officerName,
          officerRole: raw.officerRole,
          actionType: raw.actionType,
          loanId: raw.loanId,
          customerName: raw.customerName,
          summary: raw.summary,
          amount: raw.amount,
          currency: resolveCurrency(raw.currency as CurrencyCode | undefined),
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

function sanitizeCurrencyMap(raw: unknown): Record<CurrencyCode, number> {
  const obj = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    LAK: typeof obj.LAK === 'number' && Number.isFinite(obj.LAK) && obj.LAK >= 0 ? obj.LAK : 0,
    THB: typeof obj.THB === 'number' && Number.isFinite(obj.THB) && obj.THB >= 0 ? obj.THB : 0,
    USD: typeof obj.USD === 'number' && Number.isFinite(obj.USD) && obj.USD >= 0 ? obj.USD : 0,
  };
}

function sanitizeOptionalCurrencyMap(raw: unknown): Partial<Record<CurrencyCode, number>> {
  const obj = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const result: Partial<Record<CurrencyCode, number>> = {};
  for (const code of ['LAK', 'THB', 'USD'] as const) {
    const v = obj[code];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
      result[code] = v;
    }
  }
  return result;
}

export function subscribeWorkspaceCapitalSettings(
  workspaceId: string,
  onData: (settings: CapitalSettings | null) => void,
  onError: (err: Error) => void
): () => void {
  const path = `workspaces/${workspaceId}/settings/capital`;
  return onSnapshot(
    doc(db, 'workspaces', workspaceId, 'settings', 'capital'),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const raw = snap.data();
      onData({
        id: 'capital',
        capitalByCurrency: sanitizeCurrencyMap(raw.capitalByCurrency),
        actualBalanceByCurrency: sanitizeOptionalCurrencyMap(raw.actualBalanceByCurrency),
        updatedAt: raw.updatedAt ? toIsoString(raw.updatedAt) : undefined,
        updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined,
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

export async function saveWorkspaceCapitalSettings(
  workspaceId: string,
  ownerId: string,
  settings: CapitalSettings,
  updatedBy: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/settings/capital`;
  const ref = doc(db, 'workspaces', workspaceId, 'settings', 'capital');
  const cleanCapital = sanitizeCurrencyMap(settings.capitalByCurrency);
  const cleanActual = sanitizeOptionalCurrencyMap(settings.actualBalanceByCurrency);
  const cleanUpdatedBy = clampString(updatedBy, 120) || 'Admin';

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id: 'capital',
        ownerId,
        capitalByCurrency: cleanCapital,
        ...(Object.keys(cleanActual).length > 0 ? { actualBalanceByCurrency: cleanActual } : {}),
        updatedBy: cleanUpdatedBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        capitalByCurrency: cleanCapital,
        actualBalanceByCurrency: cleanActual,
        updatedBy: cleanUpdatedBy,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeWorkspaceOperatingExpenses(
  workspaceId: string,
  onData: (expenses: Record<string, OperatingExpenseRecord>) => void,
  onError: (err: Error) => void
): () => void {
  const path = `workspaces/${workspaceId}/operatingExpenses`;
  const q = query(collection(db, 'workspaces', workspaceId, 'operatingExpenses'), limit(240));
  return onSnapshot(
    q,
    (snapshot) => {
      const map: Record<string, OperatingExpenseRecord> = {};
      snapshot.forEach((docSnap) => {
        const raw = docSnap.data();
        const periodKey = typeof raw.periodKey === 'string' ? raw.periodKey : docSnap.id;
        map[periodKey] = {
          id: docSnap.id,
          periodKey,
          amountsByCurrency: sanitizeOptionalCurrencyMap(raw.amountsByCurrency),
          note: typeof raw.note === 'string' ? raw.note : undefined,
          updatedAt: raw.updatedAt ? toIsoString(raw.updatedAt) : undefined,
          updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined,
        };
      });
      onData(map);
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

export async function saveWorkspaceOperatingExpense(
  workspaceId: string,
  ownerId: string,
  record: OperatingExpenseRecord,
  updatedBy: string
): Promise<void> {
  const periodKey = clampString(record.periodKey, 7);
  const path = `workspaces/${workspaceId}/operatingExpenses/${periodKey}`;
  const ref = doc(db, 'workspaces', workspaceId, 'operatingExpenses', periodKey);
  const cleanAmounts = sanitizeOptionalCurrencyMap(record.amountsByCurrency);
  const cleanNote = clampString(record.note ?? '', 200);
  const cleanUpdatedBy = clampString(updatedBy, 120) || 'Admin';

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id: periodKey,
        ownerId,
        periodKey,
        amountsByCurrency: cleanAmounts,
        ...(cleanNote ? { note: cleanNote } : {}),
        updatedBy: cleanUpdatedBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        amountsByCurrency: cleanAmounts,
        note: cleanNote,
        updatedBy: cleanUpdatedBy,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
