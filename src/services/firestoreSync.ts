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
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  AssignedWorkspaceSummary,
  AuditEntry,
  CapitalSettings,
  CurrencyCode,
  LoanContract,
  OperatingExpenseRecord,
  PnLCarryForwardRecord,
  RenewHistoryEntry,
  ResetDataScope,
  WorkspaceMember,
  WorkspaceMemberRole,
  WorkspaceMeta,
} from '../types/loan';
import { isValidCustomerPhotoDataUrl } from '../utils/imageCompression';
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

function safeNonNeg(val: unknown, fallback = 0): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, num);
}

function safeIntRange(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function isFirestoreNotFoundError(error: unknown): boolean {
  if (typeof error === 'object' && error !== null) {
    const code = (error as { code?: unknown }).code;
    if (code === 'not-found') return true;
  }
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return msg.includes('not-found') || msg.includes('no document to update');
}

const CLOUD_WRITE_TIMEOUT_MS = 15000;
const CLOUD_PRECHECK_TIMEOUT_MS = 4500;

function withCloudTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number = CLOUD_WRITE_TIMEOUT_MS,
  actionLabel = 'ເຊື່ອມຕໍ່ Cloud Firestore'
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(
        new Error(
          `[code=unavailable] Cloud Firestore backend timeout (${actionLabel} ເກີນ ${Math.round(timeoutMs / 1000)} ວິນາທີ)`
        )
      );
    }, timeoutMs);

    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function getFallbackDateIso(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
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
    const snap = await withCloudTimeout(getDoc(ref), CLOUD_WRITE_TIMEOUT_MS, 'ກວດສອບ Workspace');
    if (!snap.exists()) {
      await withCloudTimeout(
        setDoc(ref, {
          name: clampString(name, 100) || 'ຈຳປາ ລາຍວັນ',
          ownerId: ownerUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
        CLOUD_WRITE_TIMEOUT_MS,
        'ສ້າງ Workspace'
      );
    }

    const isOwner = !snap.exists() || snap.data()?.ownerId === ownerUser.uid;
    if (isOwner) {
      const memberRef = doc(db, 'workspaces', workspaceId, 'members', ownerUser.uid);
      const memberSnap = await withCloudTimeout(
        getDoc(memberRef),
        CLOUD_WRITE_TIMEOUT_MS,
        'ກວດສອບສະມາຊິກ'
      );
      if (!memberSnap.exists()) {
        const cleanEmail = ownerUser.email ? clampString(ownerUser.email.toLowerCase(), 150) : '';
        await withCloudTimeout(
          setDoc(memberRef, {
            id: ownerUser.uid,
            uid: ownerUser.uid,
            ...(cleanEmail ? { email: cleanEmail } : {}),
            role: 'owner',
            displayName:
              clampString(ownerUser.displayName || ownerUser.email || 'ເຈົ້າຂອງລະບົບ', 120) ||
              'ເຈົ້າຂອງລະບົບ',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
          CLOUD_WRITE_TIMEOUT_MS,
          'ບັນທຶກສະມາຊິກ'
        );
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

function cleanWorkspaceLabel(name?: string): string {
  return clampString(name || 'ຈຳປາ ລາຍວັນ', 100) || 'ຈຳປາ ລາຍວັນ';
}

export function normalizeEmailInput(raw: string): string {
  return raw.trim().replace(/\s+/g, '').toLowerCase();
}

export function extractWorkspaceIdFromInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const wsMatch = trimmed.match(/[?&]ws=([a-zA-Z0-9_-]{1,128})/i);
  if (wsMatch?.[1]) {
    return wsMatch[1];
  }

  try {
    if (/^https?:\/\//i.test(trimmed)) {
      const parsed = new URL(trimmed);
      const fromQuery = parsed.searchParams.get('ws')?.trim();
      if (fromQuery && /^[a-zA-Z0-9_-]{1,128}$/.test(fromQuery)) {
        return fromQuery;
      }
      return null;
    }
  } catch {
    // ignore URL parse error
  }

  return /^[a-zA-Z0-9_-]{1,128}$/.test(trimmed) ? trimmed : null;
}

function isValidEmailAddress(email: string): boolean {
  return (
    email.length >= 3 &&
    email.length <= 128 &&
    /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email) &&
    !email.includes('..')
  );
}

const SUPER_ADMIN_EMAIL = 'bouakham.bk990@gmail.com';
export const SHARED_TEAM_WORKSPACE_ID = 'ws_NaRNQeURmCd7eR1nFw2In0UCRZB2';

export async function checkUserHasWorkspaceAccess(
  workspaceId: string,
  user: { uid: string; email: string | null }
): Promise<boolean> {
  if (!workspaceId || !/^[a-zA-Z0-9_-]{1,128}$/.test(workspaceId)) return false;
  if (!user.uid) return false;
  if (workspaceId === SHARED_TEAM_WORKSPACE_ID) return true;
  if (workspaceId === `ws_${user.uid}`) return true;

  const cleanEmail = user.email ? normalizeEmailInput(user.email) : '';
  if (cleanEmail === SUPER_ADMIN_EMAIL) return true;

  const checks: Array<Promise<boolean>> = [
    getDoc(doc(db, 'workspaces', workspaceId, 'members', user.uid))
      .then((s) => s.exists())
      .catch(() => false),
    getDoc(doc(db, 'userMemberships', user.uid, 'workspaces', workspaceId))
      .then((s) => s.exists())
      .catch(() => false),
    getDoc(doc(db, 'workspaces', workspaceId))
      .then((s) => s.exists() && s.data()?.ownerId === user.uid)
      .catch(() => false),
  ];

  if (cleanEmail && isValidEmailAddress(cleanEmail)) {
    checks.push(
      getDoc(doc(db, 'workspaces', workspaceId, 'emailInvites', cleanEmail))
        .then((s) => s.exists())
        .catch(() => false),
      getDoc(doc(db, 'userInvites', cleanEmail, 'workspaces', workspaceId))
        .then((s) => s.exists())
        .catch(() => false)
    );
  }

  const results = await Promise.all(checks);
  return results.some(Boolean);
}

export async function resolveWorkspaceJoinTarget(
  rawInput: string,
  user?: { uid: string; email: string | null } | null
): Promise<{ workspaceId: string; normalizedFromRawUid: boolean }> {
  const extracted = extractWorkspaceIdFromInput(rawInput);
  if (!extracted) {
    throw new Error(
      'Workspace ID ຫຼື ລິ້ງເຊີນບໍ່ຖືກຕ້ອງ — ກະລຸນາວາງ Workspace ID (ເຊັ່ນ ws_...) ຫຼື ລິ້ງ ?ws=... ຈາກ Admin'
    );
  }

  if (!user) {
    return { workspaceId: extracted, normalizedFromRawUid: false };
  }

  if (
    extracted === SHARED_TEAM_WORKSPACE_ID ||
    `ws_${extracted}` === SHARED_TEAM_WORKSPACE_ID
  ) {
    return {
      workspaceId: SHARED_TEAM_WORKSPACE_ID,
      normalizedFromRawUid: extracted !== SHARED_TEAM_WORKSPACE_ID,
    };
  }

  if (extracted === user.uid || extracted === `ws_${user.uid}`) {
    return {
      workspaceId: `ws_${user.uid}`,
      normalizedFromRawUid: extracted === user.uid,
    };
  }

  const candidates = extracted.startsWith('ws_')
    ? [extracted]
    : [`ws_${extracted}`, extracted];

  for (const candidate of candidates) {
    const hasAccess = await checkUserHasWorkspaceAccess(candidate, user);
    if (hasAccess) {
      return {
        workspaceId: candidate,
        normalizedFromRawUid: !extracted.startsWith('ws_') && candidate === `ws_${extracted}`,
      };
    }
  }

  throw new Error(
    extracted.startsWith('ws_')
      ? `ບັນຊີ ${user.email || user.uid} ຍັງບໍ່ມີສິດເຂົ້າເຖິງ Workspace (${extracted}) — ກະລຸນາແຈ້ງ Admin ເພີ່ມອີເມວຂອງທ່ານກ່ອນ`
      : `ບໍ່ພົບສິດເຂົ້າເຖິງສຳລັບ "${extracted}" (ຫຼື "ws_${extracted}") — ກະລຸນາໃຊ້ Workspace ID ທີ່ຂຶ້ນຕົ້ນດ້ວຍ ws_ ຫຼື ແຈ້ງ Admin ເພີ່ມສິດໃຫ້ກ່ອນ`
  );
}

export function subscribeMyMembershipRole(
  workspaceId: string,
  uid: string,
  email: string | null,
  onRole: (role: WorkspaceMemberRole | null, resolved: boolean) => void
): () => void {
  let uidRole: WorkspaceMemberRole | null = null;
  let emailRole: WorkspaceMemberRole | null = null;
  let uidDone = false;
  const cleanEmail = email ? normalizeEmailInput(email) : '';
  const hasValidEmail = Boolean(cleanEmail && isValidEmailAddress(cleanEmail));
  let emailDone = !hasValidEmail;

  const emit = () => {
    onRole(uidRole ?? emailRole ?? null, uidDone && emailDone);
  };

  const unsubUid = onSnapshot(
    doc(db, 'workspaces', workspaceId, 'members', uid),
    (snap) => {
      uidDone = true;
      uidRole = snap.exists() ? ((snap.data()?.role as WorkspaceMemberRole) ?? null) : null;
      emit();
    },
    () => {
      uidDone = true;
      uidRole = null;
      emit();
    }
  );

  let unsubEmail: (() => void) | undefined;
  if (hasValidEmail) {
    unsubEmail = onSnapshot(
      doc(db, 'workspaces', workspaceId, 'emailInvites', cleanEmail),
      (snap) => {
        emailDone = true;
        emailRole = snap.exists() ? ((snap.data()?.role as WorkspaceMemberRole) ?? null) : null;
        emit();
      },
      () => {
        emailDone = true;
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

export async function claimWorkspaceMembershipOnSignIn(
  workspaceId: string,
  user: { uid: string; email: string | null; displayName: string | null },
  workspaceName?: string
): Promise<void> {
  if (!workspaceId || !user.uid || !/^[a-zA-Z0-9_-]{1,128}$/.test(user.uid)) return;
  const wsName = cleanWorkspaceLabel(workspaceName);
  const cleanEmail = user.email ? normalizeEmailInput(user.email) : '';
  const hasValidEmail = Boolean(cleanEmail && isValidEmailAddress(cleanEmail));

  try {
    if (hasValidEmail) {
      const inviteSnap = await getDoc(
        doc(db, 'workspaces', workspaceId, 'emailInvites', cleanEmail)
      );
      if (inviteSnap.exists()) {
        const inviteData = inviteSnap.data();
        const memberId = typeof inviteData.memberId === 'string' ? inviteData.memberId : '';
        const role = (inviteData.role as WorkspaceMemberRole) ?? 'officer';
        const displayName =
          clampString(
            String(inviteData.displayName || user.displayName || cleanEmail || 'ຜູ້ໃຊ້ງານ'),
            120
          ) || 'ຜູ້ໃຊ້ງານ';

        if (memberId && /^[a-zA-Z0-9_-]+$/.test(memberId)) {
          const memberRef = doc(db, 'workspaces', workspaceId, 'members', memberId);
          try {
            const memberSnap = await getDoc(memberRef);
            if (memberSnap.exists() && memberSnap.data()?.uid !== user.uid) {
              await updateDoc(memberRef, {
                uid: user.uid,
                updatedAt: serverTimestamp(),
              });
            }
          } catch {
            // ignore non-critical self-link error
          }

          const userMembershipRef = doc(
            db,
            'userMemberships',
            user.uid,
            'workspaces',
            workspaceId
          );
          try {
            const umSnap = await getDoc(userMembershipRef);
            if (!umSnap.exists()) {
              await setDoc(userMembershipRef, {
                workspaceId,
                workspaceName: wsName,
                memberId,
                role,
                displayName,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          } catch {
            // ignore non-critical membership index backfill error
          }
        }
      }
    }

    const uidMemberRef = doc(db, 'workspaces', workspaceId, 'members', user.uid);
    const uidMemberSnap = await getDoc(uidMemberRef);
    if (uidMemberSnap.exists()) {
      const data = uidMemberSnap.data();
      if (hasValidEmail && !data.email) {
        try {
          await updateDoc(uidMemberRef, {
            email: cleanEmail,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // ignore if email already present
        }
      }

      const userMembershipRef = doc(db, 'userMemberships', user.uid, 'workspaces', workspaceId);
      try {
        const umSnap = await getDoc(userMembershipRef);
        if (!umSnap.exists()) {
          await setDoc(userMembershipRef, {
            workspaceId,
            workspaceName: wsName,
            memberId: user.uid,
            role: (data.role as WorkspaceMemberRole) ?? 'officer',
            displayName:
              clampString(String(data.displayName || user.displayName || cleanEmail || 'ຜູ້ໃຊ້ງານ'), 120) ||
              'ຜູ້ໃຊ້ງານ',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // ignore
      }
    }
  } catch {
    // non-fatal best-effort membership claim
  }
}

export function subscribeMyAssignedWorkspaces(
  uid: string,
  email: string | null,
  onData: (workspaces: AssignedWorkspaceSummary[]) => void,
  onError?: (err: Error) => void
): () => void {
  const byUidMap = new Map<string, AssignedWorkspaceSummary>();
  const byEmailMap = new Map<string, AssignedWorkspaceSummary>();

  const emit = () => {
    const merged = new Map<string, AssignedWorkspaceSummary>();
    for (const [wsId, item] of byEmailMap.entries()) {
      merged.set(wsId, item);
    }
    for (const [wsId, item] of byUidMap.entries()) {
      const existing = merged.get(wsId);
      if (!existing || (item.updatedAt ?? '') >= (existing.updatedAt ?? '')) {
        merged.set(wsId, item);
      }
    }
    const list = Array.from(merged.values()).sort((a, b) =>
      (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '')
    );
    onData(list);
  };

  const mapDoc = (d: { id: string; data: () => Record<string, unknown> }): AssignedWorkspaceSummary => {
    const raw = d.data();
    return {
      workspaceId: typeof raw.workspaceId === 'string' && raw.workspaceId ? raw.workspaceId : d.id,
      workspaceName:
        typeof raw.workspaceName === 'string' && raw.workspaceName
          ? raw.workspaceName
          : 'ຈຳປາ ລາຍວັນ',
      memberId: typeof raw.memberId === 'string' ? raw.memberId : '',
      role: (raw.role as WorkspaceMemberRole) ?? 'officer',
      displayName: typeof raw.displayName === 'string' ? raw.displayName : 'ຜູ້ໃຊ້ງານ',
      updatedAt: raw.updatedAt ? toIsoString(raw.updatedAt) : undefined,
    };
  };

  const unsubUid = onSnapshot(
    query(collection(db, 'userMemberships', uid, 'workspaces'), limit(20)),
    (snap) => {
      byUidMap.clear();
      snap.docs.forEach((d) => {
        const item = mapDoc(d);
        byUidMap.set(item.workspaceId, item);
      });
      emit();
    },
    (err) => {
      if (onError) onError(err instanceof Error ? err : new Error(String(err)));
    }
  );

  let unsubEmail: (() => void) | undefined;
  const cleanEmail = email ? normalizeEmailInput(email) : '';
  if (cleanEmail && isValidEmailAddress(cleanEmail)) {
    unsubEmail = onSnapshot(
      query(collection(db, 'userInvites', cleanEmail, 'workspaces'), limit(20)),
      (snap) => {
        byEmailMap.clear();
        snap.docs.forEach((d) => {
          const item = mapDoc(d);
          byEmailMap.set(item.workspaceId, item);
        });
        emit();
      },
      (err) => {
        if (onError) onError(err instanceof Error ? err : new Error(String(err)));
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
    workspaceName?: string;
  }
): Promise<void> {
  const rawIdentifier = params.identifier.trim();
  const cleanName = clampString(params.displayName, 120);
  const wsName = cleanWorkspaceLabel(params.workspaceName);
  if (!cleanName) {
    throw new Error('ກະລຸນາປ້ອນຊື່ຜູ້ໃຊ້ງານ');
  }
  if (!rawIdentifier) {
    throw new Error('ກະລຸນາປ້ອນອີເມວ Google ຫຼື Google UID');
  }

  const isEmail = rawIdentifier.includes('@');
  const batch = writeBatch(db);

  if (isEmail) {
    const cleanEmail = normalizeEmailInput(rawIdentifier);
    if (!isValidEmailAddress(cleanEmail)) {
      throw new Error('ຮູບແບບອີເມວ Google ບໍ່ຖືກຕ້ອງ (ຕົວຢ່າງ: staff@gmail.com)');
    }

    const path = `workspaces/${workspaceId}/emailInvites/${cleanEmail}`;
    try {
      const membersSnap = await getDocs(
        query(collection(db, 'workspaces', workspaceId, 'members'), limit(100))
      );
      const existingDoc = membersSnap.docs.find((d) => {
        const rawEmail = d.data()?.email;
        return typeof rawEmail === 'string' && normalizeEmailInput(rawEmail) === cleanEmail;
      });
      if (existingDoc?.data()?.role === 'owner') {
        throw new Error('ບັນຊີນີ້ເປັນ Admin ສູງສຸດ (Owner) ຂອງ Workspace ນີ້ຢູ່ແລ້ວ');
      }

      const memberId = existingDoc ? existingDoc.id : `MBR-${Date.now()}`;
      const memberRef = doc(db, 'workspaces', workspaceId, 'members', memberId);

      if (existingDoc) {
        batch.update(memberRef, {
          role: params.role,
          displayName: cleanName,
          email: cleanEmail,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(memberRef, {
          id: memberId,
          email: cleanEmail,
          role: params.role,
          displayName: cleanName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const inviteRef = doc(db, 'workspaces', workspaceId, 'emailInvites', cleanEmail);
      const inviteSnap = await getDoc(inviteRef);
      if (inviteSnap.exists()) {
        batch.update(inviteRef, {
          role: params.role,
          displayName: cleanName,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(inviteRef, {
          email: cleanEmail,
          memberId,
          role: params.role,
          displayName: cleanName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const userInviteRef = doc(db, 'userInvites', cleanEmail, 'workspaces', workspaceId);
      const userInviteSnap = await getDoc(userInviteRef);
      if (userInviteSnap.exists()) {
        batch.update(userInviteRef, {
          role: params.role,
          displayName: cleanName,
          workspaceName: wsName,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(userInviteRef, {
          workspaceId,
          workspaceName: wsName,
          memberId,
          role: params.role,
          displayName: cleanName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const existingUid = existingDoc?.data()?.uid;
      if (typeof existingUid === 'string' && /^[a-zA-Z0-9_-]+$/.test(existingUid)) {
        const userMemberRef = doc(db, 'userMemberships', existingUid, 'workspaces', workspaceId);
        const userMemberSnap = await getDoc(userMemberRef);
        if (userMemberSnap.exists()) {
          batch.update(userMemberRef, {
            role: params.role,
            displayName: cleanName,
            workspaceName: wsName,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(userMemberRef, {
            workspaceId,
            workspaceName: wsName,
            memberId,
            role: params.role,
            displayName: cleanName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();
    } catch (error) {
      if (error instanceof Error && error.message.includes('Owner')) {
        throw error;
      }
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  } else {
    if (/\s/.test(rawIdentifier)) {
      throw new Error('Google UID ບໍ່ສາມາດມີຊ່ອງວ່າງໄດ້ — ກະລຸນາກວດສອບໃຫ້ຖືກຕ້ອງ');
    }
    const cleanUid = clampString(rawIdentifier, 128);
    if (!cleanUid || !/^[a-zA-Z0-9_-]{4,128}$/.test(cleanUid)) {
      throw new Error('ກະລຸນາປ້ອນອີເມວ Google ຫຼື Google UID ທີ່ຖືກຕ້ອງ');
    }

    const path = `workspaces/${workspaceId}/members/${cleanUid}`;
    try {
      const membersSnap = await getDocs(
        query(collection(db, 'workspaces', workspaceId, 'members'), limit(100))
      );
      const existingDoc = membersSnap.docs.find(
        (d) => d.id === cleanUid || d.data()?.uid === cleanUid
      );
      if (existingDoc?.data()?.role === 'owner') {
        throw new Error('ບັນຊີນີ້ເປັນ Admin ສູງສຸດ (Owner) ຂອງ Workspace ນີ້ຢູ່ແລ້ວ');
      }

      const targetMemberId = existingDoc ? existingDoc.id : cleanUid;
      const memberRef = doc(db, 'workspaces', workspaceId, 'members', targetMemberId);
      if (existingDoc) {
        batch.update(memberRef, {
          uid: cleanUid,
          role: params.role,
          displayName: cleanName,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(memberRef, {
          id: cleanUid,
          uid: cleanUid,
          role: params.role,
          displayName: cleanName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const existingEmailRaw = existingDoc?.data()?.email;
      if (typeof existingEmailRaw === 'string') {
        const cleanExistingEmail = normalizeEmailInput(existingEmailRaw);
        if (isValidEmailAddress(cleanExistingEmail)) {
          const inviteRef = doc(db, 'workspaces', workspaceId, 'emailInvites', cleanExistingEmail);
          const inviteSnap = await getDoc(inviteRef);
          if (inviteSnap.exists()) {
            batch.update(inviteRef, {
              role: params.role,
              displayName: cleanName,
              updatedAt: serverTimestamp(),
            });
          }
          const userInviteRef = doc(db, 'userInvites', cleanExistingEmail, 'workspaces', workspaceId);
          const userInviteSnap = await getDoc(userInviteRef);
          if (userInviteSnap.exists()) {
            batch.update(userInviteRef, {
              role: params.role,
              displayName: cleanName,
              workspaceName: wsName,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      const userMemberRef = doc(db, 'userMemberships', cleanUid, 'workspaces', workspaceId);
      const userMemberSnap = await getDoc(userMemberRef);
      if (userMemberSnap.exists()) {
        batch.update(userMemberRef, {
          role: params.role,
          displayName: cleanName,
          workspaceName: wsName,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(userMemberRef, {
          workspaceId,
          workspaceName: wsName,
          memberId: targetMemberId,
          role: params.role,
          displayName: cleanName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
    } catch (error) {
      if (error instanceof Error && error.message.includes('Owner')) {
        throw error;
      }
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
}

export async function updateWorkspaceMemberRole(
  workspaceId: string,
  member: WorkspaceMember,
  nextRole: 'manager' | 'reviewer' | 'officer',
  workspaceName?: string
): Promise<void> {
  if (member.role === 'owner') return;
  const path = `workspaces/${workspaceId}/members/${member.id}`;
  const cleanName = clampString(member.displayName, 120) || 'ຜູ້ໃຊ້ງານ';
  const wsName = cleanWorkspaceLabel(workspaceName);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', workspaceId, 'members', member.id), {
      role: nextRole,
      updatedAt: serverTimestamp(),
    });

    if (member.email) {
      const cleanEmail = normalizeEmailInput(member.email);
      if (isValidEmailAddress(cleanEmail)) {
        const inviteRef = doc(db, 'workspaces', workspaceId, 'emailInvites', cleanEmail);
        const inviteSnap = await getDoc(inviteRef);
        if (inviteSnap.exists()) {
          batch.update(inviteRef, {
            role: nextRole,
            displayName: cleanName,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(inviteRef, {
            email: cleanEmail,
            memberId: member.id,
            role: nextRole,
            displayName: cleanName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        const userInviteRef = doc(db, 'userInvites', cleanEmail, 'workspaces', workspaceId);
        const userInviteSnap = await getDoc(userInviteRef);
        if (userInviteSnap.exists()) {
          batch.update(userInviteRef, {
            role: nextRole,
            displayName: cleanName,
            workspaceName: wsName,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(userInviteRef, {
            workspaceId,
            workspaceName: wsName,
            memberId: member.id,
            role: nextRole,
            displayName: cleanName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    if (member.uid && /^[a-zA-Z0-9_-]+$/.test(member.uid)) {
      const userMemberRef = doc(db, 'userMemberships', member.uid, 'workspaces', workspaceId);
      const userMemberSnap = await getDoc(userMemberRef);
      if (userMemberSnap.exists()) {
        batch.update(userMemberRef, {
          role: nextRole,
          displayName: cleanName,
          workspaceName: wsName,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(userMemberRef, {
          workspaceId,
          workspaceName: wsName,
          memberId: member.id,
          role: nextRole,
          displayName: cleanName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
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
      const cleanEmail = normalizeEmailInput(member.email);
      if (isValidEmailAddress(cleanEmail)) {
        batch.delete(doc(db, 'workspaces', workspaceId, 'emailInvites', cleanEmail));
        batch.delete(doc(db, 'userInvites', cleanEmail, 'workspaces', workspaceId));
      }
    }
    if (member.uid && /^[a-zA-Z0-9_-]+$/.test(member.uid)) {
      batch.delete(doc(db, 'userMemberships', member.uid, 'workspaces', workspaceId));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncExistingWorkspaceMembersAccess(
  workspaceId: string,
  workspaceName: string,
  members: WorkspaceMember[]
): Promise<void> {
  const wsName = cleanWorkspaceLabel(workspaceName);
  const ops: Array<(b: ReturnType<typeof writeBatch>) => void> = [];

  for (const member of members) {
    if (member.role === 'owner') continue;
    const cleanName = clampString(member.displayName, 120) || 'ຜູ້ໃຊ້ງານ';

    if (member.email) {
      const cleanEmail = normalizeEmailInput(member.email);
      if (isValidEmailAddress(cleanEmail)) {
        const inviteRef = doc(db, 'workspaces', workspaceId, 'emailInvites', cleanEmail);
        const inviteSnap = await getDoc(inviteRef);
        if (!inviteSnap.exists()) {
          ops.push((b) =>
            b.set(inviteRef, {
              email: cleanEmail,
              memberId: member.id,
              role: member.role,
              displayName: cleanName,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        } else if (inviteSnap.data()?.role !== member.role) {
          ops.push((b) =>
            b.update(inviteRef, {
              role: member.role,
              displayName: cleanName,
              updatedAt: serverTimestamp(),
            })
          );
        }

        const userInviteRef = doc(db, 'userInvites', cleanEmail, 'workspaces', workspaceId);
        const userInviteSnap = await getDoc(userInviteRef);
        if (!userInviteSnap.exists()) {
          ops.push((b) =>
            b.set(userInviteRef, {
              workspaceId,
              workspaceName: wsName,
              memberId: member.id,
              role: member.role,
              displayName: cleanName,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        } else if (
          userInviteSnap.data()?.role !== member.role ||
          userInviteSnap.data()?.workspaceName !== wsName
        ) {
          ops.push((b) =>
            b.update(userInviteRef, {
              role: member.role,
              displayName: cleanName,
              workspaceName: wsName,
              updatedAt: serverTimestamp(),
            })
          );
        }
      }
    }

    if (member.uid && /^[a-zA-Z0-9_-]+$/.test(member.uid)) {
      const userMemberRef = doc(db, 'userMemberships', member.uid, 'workspaces', workspaceId);
      const userMemberSnap = await getDoc(userMemberRef);
      if (!userMemberSnap.exists()) {
        ops.push((b) =>
          b.set(userMemberRef, {
            workspaceId,
            workspaceName: wsName,
            memberId: member.id,
            role: member.role,
            displayName: cleanName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      } else if (
        userMemberSnap.data()?.role !== member.role ||
        userMemberSnap.data()?.workspaceName !== wsName
      ) {
        ops.push((b) =>
          b.update(userMemberRef, {
            role: member.role,
            displayName: cleanName,
            workspaceName: wsName,
            updatedAt: serverTimestamp(),
          })
        );
      }
    }
  }

  if (ops.length === 0) return;
  const CHUNK = 400;
  for (let i = 0; i < ops.length; i += CHUNK) {
    const batch = writeBatch(db);
    for (const op of ops.slice(i, i + CHUNK)) {
      op(batch);
    }
    await batch.commit();
  }
}

function serializeScheduleRow(r: LoanContract['schedule'][number]) {
  const paidAtClean = r.paidAt ? clampString(r.paidAt, 64) : '';
  return {
    installmentNo: safeIntRange(r.installmentNo, 1, 365, 1),
    dueDate: clampString(r.dueDate, 20) || getFallbackDateIso(),
    beginningBalance: Math.round(safeNonNeg(r.beginningBalance)),
    principalDue: Math.round(safeNonNeg(r.principalDue)),
    interestDue: Math.round(safeNonNeg(r.interestDue)),
    ...(typeof r.originalInterestDue === 'number' && Number.isFinite(r.originalInterestDue)
      ? { originalInterestDue: Math.round(Math.max(0, r.originalInterestDue)) }
      : {}),
    ...(typeof r.interestDiscountAmount === 'number' &&
    Number.isFinite(r.interestDiscountAmount) &&
    r.interestDiscountAmount > 0
      ? { interestDiscountAmount: Math.round(r.interestDiscountAmount) }
      : {}),
    totalDue: Math.round(safeNonNeg(r.totalDue)),
    endingBalance: Math.round(safeNonNeg(r.endingBalance)),
    status: r.status,
    ...(typeof r.paidAmount === 'number' && Number.isFinite(r.paidAmount)
      ? { paidAmount: Math.round(Math.max(0, r.paidAmount)) }
      : {}),
    ...(typeof r.paidPrincipal === 'number' && Number.isFinite(r.paidPrincipal)
      ? { paidPrincipal: Math.round(Math.max(0, r.paidPrincipal)) }
      : {}),
    ...(typeof r.paidInterest === 'number' && Number.isFinite(r.paidInterest)
      ? { paidInterest: Math.round(Math.max(0, r.paidInterest)) }
      : {}),
    ...(typeof r.lateFeePaid === 'number' && Number.isFinite(r.lateFeePaid)
      ? { lateFeePaid: Math.round(Math.max(0, r.lateFeePaid)) }
      : {}),
    ...(typeof r.lateFeeDiscountAmount === 'number' &&
    Number.isFinite(r.lateFeeDiscountAmount) &&
    r.lateFeeDiscountAmount > 0
      ? { lateFeeDiscountAmount: Math.round(r.lateFeeDiscountAmount) }
      : {}),
    ...(paidAtClean ? { paidAt: paidAtClean } : {}),
    ...(Array.isArray(r.partialPayments) && r.partialPayments.length > 0
      ? {
          partialPayments: r.partialPayments.slice(-50).map((p) => {
            const receiptClean = p.receiptNo ? clampString(p.receiptNo, 64) : '';
            const noteClean = p.note ? clampString(p.note, 200) : '';
            return {
              id: clampString(p.id, 64) || `PMT-${Date.now()}`,
              timestamp: clampString(p.timestamp, 64) || new Date().toISOString(),
              amount: Math.round(safeNonNeg(p.amount)),
              principalPaid: Math.round(safeNonNeg(p.principalPaid)),
              interestPaid: Math.round(safeNonNeg(p.interestPaid)),
              ...(typeof p.lateFeePaid === 'number' &&
              Number.isFinite(p.lateFeePaid) &&
              p.lateFeePaid > 0
                ? { lateFeePaid: Math.round(p.lateFeePaid) }
                : {}),
              ...(typeof p.originalLateFeeBefore === 'number' &&
              Number.isFinite(p.originalLateFeeBefore) &&
              p.originalLateFeeBefore > 0
                ? { originalLateFeeBefore: Math.round(p.originalLateFeeBefore) }
                : {}),
              ...(typeof p.lateFeeDiscountApplied === 'number' &&
              Number.isFinite(p.lateFeeDiscountApplied) &&
              p.lateFeeDiscountApplied > 0
                ? { lateFeeDiscountApplied: Math.round(p.lateFeeDiscountApplied) }
                : {}),
              ...(typeof p.originalInterestDueBefore === 'number' &&
              Number.isFinite(p.originalInterestDueBefore)
                ? { originalInterestDueBefore: Math.round(Math.max(0, p.originalInterestDueBefore)) }
                : {}),
              ...(typeof p.interestDiscountApplied === 'number' &&
              Number.isFinite(p.interestDiscountApplied) &&
              p.interestDiscountApplied > 0
                ? { interestDiscountApplied: Math.round(p.interestDiscountApplied) }
                : {}),
              channel: p.channel,
              ...(receiptClean ? { receiptNo: receiptClean } : {}),
              ...(noteClean ? { note: noteClean } : {}),
            };
          }),
        }
      : {}),
  };
}

function serializeRenewHistoryEntry(h: RenewHistoryEntry) {
  const prevId = clampString(h.previousContractId, 64) || 'CP';
  const prevInternal = h.previousInternalId ? clampString(h.previousInternalId, 128) : '';
  const noteClean = h.note ? clampString(h.note, 200) : '';
  return {
    roundNumber: safeIntRange(h.roundNumber, 1, 999, 1),
    previousContractId: prevId,
    ...(prevInternal ? { previousInternalId: prevInternal } : {}),
    renewedAt: clampString(h.renewedAt, 64) || new Date().toISOString(),
    mode: h.mode === 'carry_forward' ? 'carry_forward' : 'close_and_reopen',
    originalPrincipal: Math.round(safeNonNeg(h.originalPrincipal)),
    carriedPrincipal: Math.round(safeNonNeg(h.carriedPrincipal)),
    topUpAmount: Math.round(safeNonNeg(h.topUpAmount)),
    newPrincipalAmount: Math.round(safeNonNeg(h.newPrincipalAmount)),
    monthlyInterestRate: Math.min(100, safeNonNeg(h.monthlyInterestRate)),
    ...(h.interestRateBasis === 'total_contract' || h.interestRateBasis === 'monthly'
      ? { interestRateBasis: h.interestRateBasis }
      : {}),
    interestMethod: h.interestMethod === 'reducing' ? 'reducing' : 'flat',
    termCount: safeIntRange(h.termCount, 1, 365, 1),
    frequency: h.frequency,
    ...(typeof h.customIntervalDays === 'number' && Number.isFinite(h.customIntervalDays)
      ? { customIntervalDays: normalizeCustomIntervalDays(h.customIntervalDays) }
      : {}),
    startDate: clampString(h.startDate, 20) || getFallbackDateIso(),
    closedDate: clampString(h.closedDate, 20) || getFallbackDateIso(),
    totalPrincipalPaid: Math.round(safeNonNeg(h.totalPrincipalPaid)),
    totalInterestPaid: Math.round(safeNonNeg(h.totalInterestPaid)),
    totalLateFeePaid: Math.round(safeNonNeg(h.totalLateFeePaid)),
    ...(noteClean ? { note: noteClean } : {}),
    previousSchedule: Array.isArray(h.previousSchedule)
      ? h.previousSchedule.slice(0, 365).map(serializeScheduleRow)
      : [],
  };
}

function buildLoanUpdatePayload(loan: LoanContract, fullEdit: boolean) {
  const safeSchedule = loan.schedule.slice(0, 365).map(serializeScheduleRow);
  const updatePayload: Record<string, unknown> = {
    schedule: safeSchedule,
    status: loan.status,
    totalInterestPaid: safeNonNeg(loan.totalInterestPaid),
    totalPrincipalPaid: safeNonNeg(loan.totalPrincipalPaid),
    totalLateFeePaid: safeNonNeg(loan.totalLateFeePaid),
    updatedAt: serverTimestamp(),
  };
  if (typeof loan.earlyPayoffClosed === 'boolean') {
    updatePayload.earlyPayoffClosed = loan.earlyPayoffClosed;
  }
  if (typeof loan.earlyPayoffRebate === 'number' && Number.isFinite(loan.earlyPayoffRebate)) {
    updatePayload.earlyPayoffRebate = safeNonNeg(loan.earlyPayoffRebate);
  }
  if (typeof loan.interestDiscountEnabled === 'boolean') {
    updatePayload.interestDiscountEnabled = loan.interestDiscountEnabled;
    if (loan.interestDiscountEnabled && loan.interestDiscountMode) {
      updatePayload.interestDiscountMode = loan.interestDiscountMode;
      if (
        typeof loan.interestDiscountValue === 'number' &&
        Number.isFinite(loan.interestDiscountValue)
      ) {
        updatePayload.interestDiscountValue = safeNonNeg(loan.interestDiscountValue);
      }
    }
  }
  if (typeof loan.originalTotalInterest === 'number' && Number.isFinite(loan.originalTotalInterest)) {
    updatePayload.originalTotalInterest = safeNonNeg(loan.originalTotalInterest);
  }
  if (
    typeof loan.interestDiscountAmount === 'number' &&
    Number.isFinite(loan.interestDiscountAmount)
  ) {
    updatePayload.interestDiscountAmount = safeNonNeg(loan.interestDiscountAmount);
  }
  if (loan.approvalStatus) {
    updatePayload.approvalStatus = loan.approvalStatus;
  }
  const reviewedByClean = loan.reviewedBy ? clampString(loan.reviewedBy, 120) : '';
  if (reviewedByClean) {
    updatePayload.reviewedBy = reviewedByClean;
  }
  const approvedByClean = loan.approvedBy ? clampString(loan.approvedBy, 120) : '';
  if (approvedByClean) {
    updatePayload.approvedBy = approvedByClean;
  }
  const approvedAtClean = loan.approvedAt ? clampString(loan.approvedAt, 64) : '';
  if (approvedAtClean.length >= 8) {
    updatePayload.approvedAt = approvedAtClean;
  }
  if (loan.rolloverMode === 'close_and_reopen' || loan.rolloverMode === 'carry_forward') {
    updatePayload.rolloverMode = loan.rolloverMode;
  }
  if (typeof loan.rolloverRound === 'number' && Number.isFinite(loan.rolloverRound)) {
    updatePayload.rolloverRound = safeIntRange(loan.rolloverRound, 1, 999, 1);
  }
  const rootIdClean = loan.rootContractId ? clampString(loan.rootContractId, 64) : '';
  if (rootIdClean && /^[a-zA-Z0-9_-]+$/.test(rootIdClean)) {
    updatePayload.rootContractId = rootIdClean;
  }
  const renewedToInternalClean = loan.renewedToInternalId
    ? clampString(loan.renewedToInternalId, 128)
    : '';
  if (renewedToInternalClean && /^[a-zA-Z0-9_-]+$/.test(renewedToInternalClean)) {
    updatePayload.renewedToInternalId = renewedToInternalClean;
  }
  const renewedToIdClean = loan.renewedToContractId
    ? clampString(loan.renewedToContractId, 64)
    : '';
  if (renewedToIdClean && /^[a-zA-Z0-9_-]+$/.test(renewedToIdClean)) {
    updatePayload.renewedToContractId = renewedToIdClean;
  }
  if (typeof loan.isRolledOver === 'boolean') {
    updatePayload.isRolledOver = loan.isRolledOver;
  }
  const rolledOverAtClean = loan.rolledOverAt ? clampString(loan.rolledOverAt, 64) : '';
  if (rolledOverAtClean.length >= 8) {
    updatePayload.rolledOverAt = rolledOverAtClean;
  }

  if (fullEdit) {
    const startDateClean = clampString(loan.startDate, 20);
    updatePayload.customerName = clampString(loan.customerName, 150) || 'ລູກຄ້າ';
    updatePayload.customerPhone = clampString(loan.customerPhone, 40);
    updatePayload.customerPhoto = isValidCustomerPhotoDataUrl(loan.customerPhoto)
      ? loan.customerPhoto.trim()
      : deleteField();
    updatePayload.villageDistrict = clampString(loan.villageDistrict, 200);
    updatePayload.purpose = clampString(loan.purpose, 250);
    updatePayload.currency = resolveCurrency(loan.currency);
    updatePayload.principalAmount = Math.max(1, safeNonNeg(loan.principalAmount, 1));
    updatePayload.monthlyInterestRate = Math.min(100, safeNonNeg(loan.monthlyInterestRate));
    updatePayload.interestRateBasis =
      loan.interestRateBasis === 'total_contract' ? 'total_contract' : 'monthly';
    updatePayload.termCount = safeIntRange(loan.termCount, 1, 365, Math.max(1, safeSchedule.length));
    updatePayload.interestMethod = loan.interestMethod;
    updatePayload.frequency = loan.frequency;
    const isIntervalFreq = loan.frequency === 'custom' || loan.frequency === 'every_n_days';
    updatePayload.customIntervalDays = isIntervalFreq
      ? normalizeCustomIntervalDays(loan.customIntervalDays)
      : deleteField();
    updatePayload.firstInstallmentDays =
      isIntervalFreq && typeof loan.firstInstallmentDays === 'number' && loan.firstInstallmentDays >= 1
        ? normalizeCustomIntervalDays(loan.firstInstallmentDays)
        : deleteField();
    updatePayload.startDate = startDateClean.length >= 8 ? startDateClean : getFallbackDateIso();
    updatePayload.dailyPenaltyRate = Math.min(100, safeNonNeg(loan.dailyPenaltyRate));
    if (typeof loan.dailyPenaltyAmount === 'number' && Number.isFinite(loan.dailyPenaltyAmount)) {
      updatePayload.dailyPenaltyAmount = safeNonNeg(loan.dailyPenaltyAmount);
    }
    updatePayload.interestDiscountEnabled = Boolean(loan.interestDiscountEnabled);
    if (loan.interestDiscountEnabled && loan.interestDiscountMode) {
      updatePayload.interestDiscountMode = loan.interestDiscountMode;
      updatePayload.interestDiscountValue = safeNonNeg(loan.interestDiscountValue);
    } else {
      updatePayload.interestDiscountMode = deleteField();
      updatePayload.interestDiscountValue = deleteField();
    }
    if (
      typeof loan.originalTotalInterest === 'number' &&
      Number.isFinite(loan.originalTotalInterest)
    ) {
      updatePayload.originalTotalInterest = safeNonNeg(loan.originalTotalInterest);
    }
    updatePayload.interestDiscountAmount = safeNonNeg(loan.interestDiscountAmount);
    updatePayload.creditAnalysis = loan.creditAnalysis ? loan.creditAnalysis : deleteField();
    updatePayload.collateral = loan.collateral ? loan.collateral : deleteField();

    if (typeof loan.isArchived === 'boolean') {
      updatePayload.isArchived = loan.isArchived;
    }
    const archivedAtClean = loan.archivedAt ? clampString(loan.archivedAt, 64) : '';
    if (archivedAtClean.length >= 8) {
      updatePayload.archivedAt = archivedAtClean;
    }
    const recycledClean = loan.recycledToInternalId
      ? clampString(loan.recycledToInternalId, 128)
      : '';
    if (recycledClean && /^[a-zA-Z0-9_-]+$/.test(recycledClean)) {
      updatePayload.recycledToInternalId = recycledClean;
    }

    if (loan.isDeleted) {
      updatePayload.isDeleted = true;
      const deletedAtClean = loan.deletedAt ? clampString(loan.deletedAt, 64) : '';
      const deletedByClean = loan.deletedBy ? clampString(loan.deletedBy, 120) : '';
      const expiresAtClean = loan.expiresAt ? clampString(loan.expiresAt, 64) : '';
      if (deletedAtClean.length >= 8) updatePayload.deletedAt = deletedAtClean;
      if (deletedByClean) updatePayload.deletedBy = deletedByClean;
      if (expiresAtClean.length >= 8) updatePayload.expiresAt = expiresAtClean;
    } else if (loan.isDeleted === false) {
      updatePayload.isDeleted = false;
      updatePayload.deletedAt = deleteField();
      updatePayload.deletedBy = deleteField();
      updatePayload.expiresAt = deleteField();
    }
  }
  return updatePayload;
}

function serializeLoanForCreate(loan: LoanContract, ownerId: string, docKey?: string) {
  const safeSchedule = loan.schedule.slice(0, 365).map(serializeScheduleRow);
  const cleanId = clampString(loan.id, 64) || docKey || `CP-${Date.now()}`;
  const startDateClean = clampString(loan.startDate, 20);
  const payload: Record<string, unknown> = {
    id: cleanId,
    ownerId,
    customerName: clampString(loan.customerName, 150) || 'ລູກຄ້າ',
    customerPhone: clampString(loan.customerPhone, 40),
    ...(isValidCustomerPhotoDataUrl(loan.customerPhoto)
      ? { customerPhoto: loan.customerPhoto.trim() }
      : {}),
    villageDistrict: clampString(loan.villageDistrict, 200),
    purpose: clampString(loan.purpose, 250),
    currency: resolveCurrency(loan.currency),
    principalAmount: Math.max(1, safeNonNeg(loan.principalAmount, 1)),
    monthlyInterestRate: Math.min(100, safeNonNeg(loan.monthlyInterestRate)),
    ...(loan.interestRateBasis === 'total_contract' || loan.interestRateBasis === 'monthly'
      ? { interestRateBasis: loan.interestRateBasis }
      : {}),
    termCount: safeIntRange(loan.termCount, 1, 365, Math.max(1, safeSchedule.length)),
    interestMethod: loan.interestMethod,
    frequency: loan.frequency,
    startDate: startDateClean.length >= 8 ? startDateClean : getFallbackDateIso(),
    createdBy: clampString(loan.createdBy, 128) || ownerId,
    officerName: clampString(loan.officerName, 120) || 'ຜູ້ດູແລລະບົບ',
    status: loan.status,
    totalInterestPaid: safeNonNeg(loan.totalInterestPaid),
    totalPrincipalPaid: safeNonNeg(loan.totalPrincipalPaid),
    totalLateFeePaid: safeNonNeg(loan.totalLateFeePaid),
    dailyPenaltyRate: Math.min(100, safeNonNeg(loan.dailyPenaltyRate)),
    schedule: safeSchedule,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const internalClean = loan.internalId?.trim()
    ? clampString(loan.internalId, 128)
    : docKey && docKey !== cleanId
      ? clampString(docKey, 128)
      : '';
  if (internalClean && /^[a-zA-Z0-9_-]+$/.test(internalClean)) {
    payload.internalId = internalClean;
  }
  if (typeof loan.isArchived === 'boolean') {
    payload.isArchived = loan.isArchived;
  }
  const archivedAtClean = loan.archivedAt ? clampString(loan.archivedAt, 64) : '';
  if (archivedAtClean.length >= 8) {
    payload.archivedAt = archivedAtClean;
  }
  const recycledClean = loan.recycledToInternalId
    ? clampString(loan.recycledToInternalId, 128)
    : '';
  if (recycledClean && /^[a-zA-Z0-9_-]+$/.test(recycledClean)) {
    payload.recycledToInternalId = recycledClean;
  }
  if (loan.frequency === 'custom' || loan.frequency === 'every_n_days') {
    payload.customIntervalDays = normalizeCustomIntervalDays(loan.customIntervalDays);
    if (typeof loan.firstInstallmentDays === 'number' && loan.firstInstallmentDays >= 1) {
      payload.firstInstallmentDays = normalizeCustomIntervalDays(loan.firstInstallmentDays);
    }
  }
  if (typeof loan.dailyPenaltyAmount === 'number' && Number.isFinite(loan.dailyPenaltyAmount)) {
    payload.dailyPenaltyAmount = safeNonNeg(loan.dailyPenaltyAmount);
  }
  if (typeof loan.earlyPayoffClosed === 'boolean') {
    payload.earlyPayoffClosed = loan.earlyPayoffClosed;
  }
  if (typeof loan.earlyPayoffRebate === 'number' && Number.isFinite(loan.earlyPayoffRebate)) {
    payload.earlyPayoffRebate = safeNonNeg(loan.earlyPayoffRebate);
  }
  if (typeof loan.interestDiscountEnabled === 'boolean') {
    payload.interestDiscountEnabled = loan.interestDiscountEnabled;
  }
  if (loan.interestDiscountEnabled && loan.interestDiscountMode) {
    payload.interestDiscountMode = loan.interestDiscountMode;
  }
  if (
    loan.interestDiscountEnabled &&
    typeof loan.interestDiscountValue === 'number' &&
    Number.isFinite(loan.interestDiscountValue)
  ) {
    payload.interestDiscountValue = safeNonNeg(loan.interestDiscountValue);
  }
  if (
    typeof loan.originalTotalInterest === 'number' &&
    Number.isFinite(loan.originalTotalInterest)
  ) {
    payload.originalTotalInterest = safeNonNeg(loan.originalTotalInterest);
  }
  if (
    typeof loan.interestDiscountAmount === 'number' &&
    Number.isFinite(loan.interestDiscountAmount)
  ) {
    payload.interestDiscountAmount = safeNonNeg(loan.interestDiscountAmount);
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
  const reviewedByClean = loan.reviewedBy ? clampString(loan.reviewedBy, 120) : '';
  if (reviewedByClean) {
    payload.reviewedBy = reviewedByClean;
  }
  const approvedByClean = loan.approvedBy ? clampString(loan.approvedBy, 120) : '';
  if (approvedByClean) {
    payload.approvedBy = approvedByClean;
  }
  const approvedAtClean = loan.approvedAt ? clampString(loan.approvedAt, 64) : '';
  if (approvedAtClean.length >= 8) {
    payload.approvedAt = approvedAtClean;
  }
  if (typeof loan.isDeleted === 'boolean') {
    payload.isDeleted = loan.isDeleted;
  }
  if (loan.isDeleted) {
    const deletedAtClean = loan.deletedAt ? clampString(loan.deletedAt, 64) : '';
    const deletedByClean = loan.deletedBy ? clampString(loan.deletedBy, 120) : '';
    const expiresAtClean = loan.expiresAt ? clampString(loan.expiresAt, 64) : '';
    if (deletedAtClean.length >= 8) payload.deletedAt = deletedAtClean;
    if (deletedByClean) payload.deletedBy = deletedByClean;
    if (expiresAtClean.length >= 8) payload.expiresAt = expiresAtClean;
  }
  if (loan.rolloverMode === 'close_and_reopen' || loan.rolloverMode === 'carry_forward') {
    payload.rolloverMode = loan.rolloverMode;
  }
  if (typeof loan.rolloverRound === 'number' && Number.isFinite(loan.rolloverRound)) {
    payload.rolloverRound = safeIntRange(loan.rolloverRound, 1, 999, 1);
  }
  const rootIdClean = loan.rootContractId ? clampString(loan.rootContractId, 64) : '';
  if (rootIdClean && /^[a-zA-Z0-9_-]+$/.test(rootIdClean)) {
    payload.rootContractId = rootIdClean;
  }
  const renewedFromInternalClean = loan.renewedFromInternalId
    ? clampString(loan.renewedFromInternalId, 128)
    : '';
  if (renewedFromInternalClean && /^[a-zA-Z0-9_-]+$/.test(renewedFromInternalClean)) {
    payload.renewedFromInternalId = renewedFromInternalClean;
  }
  const renewedFromIdClean = loan.renewedFromContractId
    ? clampString(loan.renewedFromContractId, 64)
    : '';
  if (renewedFromIdClean && /^[a-zA-Z0-9_-]+$/.test(renewedFromIdClean)) {
    payload.renewedFromContractId = renewedFromIdClean;
  }
  const renewedToInternalClean = loan.renewedToInternalId
    ? clampString(loan.renewedToInternalId, 128)
    : '';
  if (renewedToInternalClean && /^[a-zA-Z0-9_-]+$/.test(renewedToInternalClean)) {
    payload.renewedToInternalId = renewedToInternalClean;
  }
  const renewedToIdClean = loan.renewedToContractId
    ? clampString(loan.renewedToContractId, 64)
    : '';
  if (renewedToIdClean && /^[a-zA-Z0-9_-]+$/.test(renewedToIdClean)) {
    payload.renewedToContractId = renewedToIdClean;
  }
  if (typeof loan.isRolledOver === 'boolean') {
    payload.isRolledOver = loan.isRolledOver;
  }
  const rolledOverAtClean = loan.rolledOverAt ? clampString(loan.rolledOverAt, 64) : '';
  if (rolledOverAtClean.length >= 8) {
    payload.rolledOverAt = rolledOverAtClean;
  }
  if (
    typeof loan.carriedPrincipalFromPrevious === 'number' &&
    Number.isFinite(loan.carriedPrincipalFromPrevious)
  ) {
    payload.carriedPrincipalFromPrevious = safeNonNeg(loan.carriedPrincipalFromPrevious);
  }
  if (typeof loan.topUpAmount === 'number' && Number.isFinite(loan.topUpAmount)) {
    payload.topUpAmount = safeNonNeg(loan.topUpAmount);
  }
  if (Array.isArray(loan.renewHistory) && loan.renewHistory.length > 0) {
    payload.renewHistory = loan.renewHistory.slice(-20).map(serializeRenewHistoryEntry);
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
    await withCloudTimeout(
      setDoc(
        doc(db, 'workspaces', workspaceId, 'loans', docKey),
        serializeLoanForCreate(loan, ownerId, docKey)
      ),
      CLOUD_WRITE_TIMEOUT_MS,
      'ສ້າງສັນຍາສິນເຊື່ອ'
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function rolloverCloudLoan(
  workspaceId: string,
  ownerId: string,
  closedOldLoan: LoanContract,
  newLoan: LoanContract
): Promise<void> {
  const oldDocKey = getLoanDocKey(closedOldLoan);
  const newDocKey = getLoanDocKey(newLoan);
  const path = `workspaces/${workspaceId}/loans/${newDocKey}`;
  const oldRef = doc(db, 'workspaces', workspaceId, 'loans', oldDocKey);
  const newRef = doc(db, 'workspaces', workspaceId, 'loans', newDocKey);

  try {
    let oldExists = false;
    let oldWasClosed = false;
    try {
      const oldSnap = await withCloudTimeout(
        getDoc(oldRef),
        CLOUD_PRECHECK_TIMEOUT_MS,
        'ກວດສອບສັນຍາເກົ່າ'
      );
      oldExists = oldSnap.exists();
      oldWasClosed = oldExists && oldSnap.data()?.status === 'closed';
    } catch {
      oldExists = true;
    }

    const batch = writeBatch(db);
    if (oldExists) {
      if (oldWasClosed) {
        // Already closed loan: only update rollover link metadata so collector/Shared Team Pool rules pass
        const rootIdClean = closedOldLoan.rootContractId
          ? clampString(closedOldLoan.rootContractId, 64)
          : '';
        const rolledAtClean = closedOldLoan.rolledOverAt
          ? clampString(closedOldLoan.rolledOverAt, 64)
          : new Date().toISOString();
        batch.update(oldRef, {
          rolloverMode: closedOldLoan.rolloverMode ?? 'close_and_reopen',
          rolloverRound: safeIntRange(closedOldLoan.rolloverRound, 1, 999, 1),
          ...(rootIdClean && /^[a-zA-Z0-9_-]+$/.test(rootIdClean)
            ? { rootContractId: rootIdClean }
            : {}),
          renewedToInternalId: clampString(closedOldLoan.renewedToInternalId || newDocKey, 128),
          renewedToContractId: clampString(closedOldLoan.renewedToContractId || newLoan.id, 64),
          isRolledOver: true,
          rolledOverAt: rolledAtClean,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.update(oldRef, buildLoanUpdatePayload(closedOldLoan, false));
      }
    } else {
      batch.set(oldRef, serializeLoanForCreate(closedOldLoan, ownerId, oldDocKey));
    }

    batch.set(newRef, serializeLoanForCreate(newLoan, ownerId, newDocKey));

    await withCloudTimeout(
      batch.commit(),
      CLOUD_WRITE_TIMEOUT_MS,
      'ອ່ວຍບັນຊີ / ຕໍ່ສັນຍາໃໝ່'
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateCloudLoan(
  workspaceId: string,
  loan: LoanContract,
  fullEdit = false
): Promise<void> {
  if (!workspaceId || !/^[a-zA-Z0-9_-]{1,128}$/.test(workspaceId)) {
    throw new Error('Workspace ID ບໍ່ຖືກຕ້ອງ — ກະລຸນາເຊື່ອມຕໍ່ Workspace ໃໝ່ອີກຄັ້ງ');
  }
  const docKey = getLoanDocKey(loan);
  const path = `workspaces/${workspaceId}/loans/${docKey}`;
  const ref = doc(db, 'workspaces', workspaceId, 'loans', docKey);

  if (!fullEdit) {
    try {
      const snap = await withCloudTimeout(
        getDoc(ref),
        CLOUD_PRECHECK_TIMEOUT_MS,
        'ກວດສອບສະຖານະສັນຍາ'
      );
      if (!snap.exists()) {
        const uid = auth.currentUser?.uid;
        if (uid) {
          await withCloudTimeout(
            setDoc(ref, serializeLoanForCreate(loan, uid, docKey)),
            CLOUD_WRITE_TIMEOUT_MS,
            'ບັນທຶກສັນຍາລົງ Cloud'
          );
          return;
        }
      } else {
        const existingData = snap.data();
        if (existingData?.isDeleted === true) {
          throw new Error('ສັນຍານີ້ຖືກຍ້າຍເຂົ້າຖັງຂີ້ເຫຍື້ອໃນ Cloud ແລ້ວ — ກະລຸນາໂຫຼດຂໍ້ມູນໃໝ່');
        }
        if (existingData?.status === 'closed') {
          if (
            loan.status === 'closed' &&
            safeNonNeg(existingData.totalPrincipalPaid) >= safeNonNeg(loan.totalPrincipalPaid) &&
            safeNonNeg(existingData.totalInterestPaid) >= safeNonNeg(loan.totalInterestPaid)
          ) {
            return;
          }
          if (loan.status === 'closed' && existingData.earlyPayoffClosed === true) {
            return;
          }
          throw new Error(
            'ສັນຍານີ້ຖືກປິດບັນຊີໃນ Cloud ແລ້ວໂດຍອຸປະກອນອື່ນ — ກະລຸນາກວດສອບຕາຕະລາງລ່າສຸດ'
          );
        }
      }
    } catch (precheckError) {
      if (
        precheckError instanceof Error &&
        (precheckError.message.includes('ຖັງຂີ້ເຫຍື້ອ') ||
          precheckError.message.includes('ປິດບັນຊີໃນ Cloud'))
      ) {
        throw precheckError;
      }
      // Fall through to updateDoc / handleFirestoreError if precheck read failed due to permissions/network/timeout
    }
  }

  try {
    await withCloudTimeout(
      updateDoc(ref, buildLoanUpdatePayload(loan, fullEdit)),
      CLOUD_WRITE_TIMEOUT_MS,
      'ອັບເດດການຊຳລະສັນຍາ'
    );
  } catch (error) {
    if (isFirestoreNotFoundError(error)) {
      const uid = auth.currentUser?.uid;
      if (uid) {
        try {
          await withCloudTimeout(
            setDoc(ref, serializeLoanForCreate(loan, uid, docKey)),
            CLOUD_WRITE_TIMEOUT_MS,
            'ບັນທຶກສັນຍາລົງ Cloud'
          );
          return;
        } catch (createError) {
          handleFirestoreError(createError, OperationType.CREATE, path);
        }
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function archiveCloudLoan(
  workspaceId: string,
  loanDocKey: string,
  params: { archivedAt: string; recycledToInternalId?: string }
): Promise<void> {
  const path = `workspaces/${workspaceId}/loans/${loanDocKey}`;
  const ref = doc(db, 'workspaces', workspaceId, 'loans', loanDocKey);
  try {
    const snap = await withCloudTimeout(getDoc(ref), CLOUD_PRECHECK_TIMEOUT_MS, 'ກວດສອບສັນຍາປິດ');
    if (!snap.exists()) {
      return;
    }
    const existingData = snap.data();
    if (
      existingData?.isArchived === true ||
      existingData?.isDeleted === true ||
      existingData?.status !== 'closed'
    ) {
      return;
    }
    const archivedAtClean = clampString(params.archivedAt, 64);
    const recycledClean = params.recycledToInternalId
      ? clampString(params.recycledToInternalId, 128)
      : '';
    await withCloudTimeout(
      updateDoc(ref, {
        isArchived: true,
        archivedAt: archivedAtClean.length >= 8 ? archivedAtClean : new Date().toISOString(),
        ...(recycledClean && /^[a-zA-Z0-9_-]+$/.test(recycledClean)
          ? { recycledToInternalId: recycledClean }
          : {}),
        updatedAt: serverTimestamp(),
      }),
      CLOUD_WRITE_TIMEOUT_MS,
      'ຈັດເກັບສັນຍາປິດ'
    );
  } catch (error) {
    if (isFirestoreNotFoundError(error)) {
      return;
    }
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
  params: { deletedAt: string; deletedBy: string; expiresAt: string },
  loanFallback?: LoanContract
): Promise<void> {
  const path = `workspaces/${workspaceId}/loans/${loanDocKey}`;
  const ref = doc(db, 'workspaces', workspaceId, 'loans', loanDocKey);
  const deletedAtClean = clampString(params.deletedAt, 64);
  const deletedByClean = clampString(params.deletedBy, 120) || 'Admin';
  const expiresAtClean = clampString(params.expiresAt, 64);
  const resolvedDeletedAt = deletedAtClean.length >= 8 ? deletedAtClean : new Date().toISOString();
  const resolvedExpiresAt = expiresAtClean.length >= 8 ? expiresAtClean : new Date().toISOString();
  try {
    await withCloudTimeout(
      updateDoc(ref, {
        isDeleted: true,
        deletedAt: resolvedDeletedAt,
        deletedBy: deletedByClean,
        expiresAt: resolvedExpiresAt,
        updatedAt: serverTimestamp(),
      }),
      CLOUD_WRITE_TIMEOUT_MS,
      'ຍ້າຍສັນຍາເຂົ້າຖັງຂີ້ເຫຍື້ອ'
    );
  } catch (error) {
    if (isFirestoreNotFoundError(error)) {
      const uid = auth.currentUser?.uid;
      if (loanFallback && uid) {
        try {
          await withCloudTimeout(
            setDoc(
              ref,
              serializeLoanForCreate(
                {
                  ...loanFallback,
                  isDeleted: true,
                  deletedAt: resolvedDeletedAt,
                  deletedBy: deletedByClean,
                  expiresAt: resolvedExpiresAt,
                },
                uid,
                loanDocKey
              )
            ),
            CLOUD_WRITE_TIMEOUT_MS,
            'ບັນທຶກສັນຍາເຂົ້າຖັງຂີ້ເຫຍື້ອ'
          );
        } catch (createError) {
          handleFirestoreError(createError, OperationType.CREATE, path);
        }
      }
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function restoreCloudLoan(
  workspaceId: string,
  loanDocKey: string,
  loanFallback?: LoanContract
): Promise<void> {
  const path = `workspaces/${workspaceId}/loans/${loanDocKey}`;
  const ref = doc(db, 'workspaces', workspaceId, 'loans', loanDocKey);
  try {
    await withCloudTimeout(
      updateDoc(ref, {
        isDeleted: false,
        deletedAt: deleteField(),
        deletedBy: deleteField(),
        expiresAt: deleteField(),
        updatedAt: serverTimestamp(),
      }),
      CLOUD_WRITE_TIMEOUT_MS,
      'ກູ້ຄືນສັນຍາ'
    );
  } catch (error) {
    if (isFirestoreNotFoundError(error)) {
      const uid = auth.currentUser?.uid;
      if (loanFallback && uid) {
        try {
          await withCloudTimeout(
            setDoc(
              ref,
              serializeLoanForCreate(
                {
                  ...loanFallback,
                  isDeleted: false,
                  deletedAt: undefined,
                  deletedBy: undefined,
                  expiresAt: undefined,
                },
                uid,
                loanDocKey
              )
            ),
            CLOUD_WRITE_TIMEOUT_MS,
            'ກູ້ຄືນສັນຍາ'
          );
        } catch (createError) {
          handleFirestoreError(createError, OperationType.CREATE, path);
        }
      }
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudAuditEntry(workspaceId: string, entry: AuditEntry): Promise<void> {
  const auditDocId = entry.firestoreDocId?.trim() || entry.id;
  const path = `workspaces/${workspaceId}/auditLogs/${auditDocId}`;
  const hasValidAmount =
    typeof entry.amount === 'number' && Number.isFinite(entry.amount) && entry.amount >= 0;
  try {
    await withCloudTimeout(
      updateDoc(doc(db, 'workspaces', workspaceId, 'auditLogs', auditDocId), {
        customerName: clampString(entry.customerName, 150),
        summary: clampString(entry.summary, 300),
        officerName: clampString(entry.officerName, 120),
        officerRole: clampString(entry.officerRole, 120),
        currency: resolveCurrency(entry.currency),
        amount: hasValidAmount ? entry.amount : deleteField(),
      }),
      CLOUD_WRITE_TIMEOUT_MS,
      'ອັບເດດປະຫວັດ'
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudAuditEntry(workspaceId: string, auditId: string): Promise<void> {
  const path = `workspaces/${workspaceId}/auditLogs/${auditId}`;
  try {
    await withCloudTimeout(
      deleteDoc(doc(db, 'workspaces', workspaceId, 'auditLogs', auditId)),
      CLOUD_WRITE_TIMEOUT_MS,
      'ລຶບປະຫວັດ'
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function serializeAuditForCreate(entry: AuditEntry, ownerId: string) {
  const payload: Record<string, unknown> = {
    id: clampString(entry.id, 64) || `AUD-${Date.now()}`,
    ownerId,
    officerId: clampString(entry.officerId, 128) || ownerId,
    officerName: clampString(entry.officerName, 120) || 'ຜູ້ດູແລລະບົບ',
    officerRole: clampString(entry.officerRole, 120) || 'ຜູ້ຈັດການສາຂາ',
    actionType: entry.actionType,
    loanId: clampString(entry.loanId, 64) || 'SYSTEM',
    customerName: clampString(entry.customerName, 150) || 'ລູກຄ້າ',
    summary: clampString(entry.summary, 300) || 'ບັນທຶກລາຍການ',
    currency: resolveCurrency(entry.currency),
    createdAt: serverTimestamp(),
  };
  if (typeof entry.amount === 'number' && Number.isFinite(entry.amount) && entry.amount >= 0) {
    payload.amount = entry.amount;
  }
  const receiptClean = entry.receiptNo ? clampString(entry.receiptNo, 64) : '';
  if (receiptClean) {
    payload.receiptNo = receiptClean;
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
    await withCloudTimeout(
      setDoc(
        doc(db, 'workspaces', workspaceId, 'auditLogs', entry.id),
        serializeAuditForCreate(entry, ownerId)
      ),
      12000,
      'ບັນທຶກປະຫວັດ'
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function commitCloudLoanPaymentAtomic(params: {
  workspaceId: string;
  ownerId: string;
  loan: LoanContract;
  auditEntry: AuditEntry;
  expectedUnpaidInstallments: number[];
}): Promise<void> {
  const { workspaceId, ownerId, loan, auditEntry, expectedUnpaidInstallments } = params;
  const docKey = getLoanDocKey(loan);
  const path = `workspaces/${workspaceId}/loans/${docKey}`;
  const loanRef = doc(db, 'workspaces', workspaceId, 'loans', docKey);
  const auditRef = doc(db, 'workspaces', workspaceId, 'auditLogs', auditEntry.id);

  try {
    await withCloudTimeout(
      runTransaction(db, async (tx) => {
        const snap = await tx.get(loanRef);
        if (snap.exists()) {
          const remoteSchedule = Array.isArray(snap.data()?.schedule)
            ? (snap.data()?.schedule as Array<{ installmentNo?: number; status?: string }>)
            : [];
          const alreadyPaidConflicts = expectedUnpaidInstallments.filter((no) => {
            const remoteRow = remoteSchedule.find((r) => r.installmentNo === no);
            return remoteRow?.status === 'paid';
          });
          if (alreadyPaidConflicts.length > 0) {
            throw new Error(
              `DUPLICATE_PAID:ງວດທີ ${alreadyPaidConflicts.join(', ')} ຖືກຊຳລະໄປແລ້ວໃນລະບົບ Cloud — ກະລຸນາກວດສອບຕາຕະລາງໃໝ່`
            );
          }
          tx.update(loanRef, buildLoanUpdatePayload(loan, false));
        } else {
          tx.set(loanRef, serializeLoanForCreate(loan, ownerId, docKey));
        }
        tx.set(auditRef, serializeAuditForCreate(auditEntry, ownerId));
      }),
      CLOUD_WRITE_TIMEOUT_MS,
      'ບັນທຶກການຊຳລະແບບລົງເທື່ອດ່ຽວ'
    );
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('DUPLICATE_PAID:')) {
      throw new Error(error.message.replace(/^DUPLICATE_PAID:/, ''));
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function revertCloudLoanPaymentAtomic(params: {
  workspaceId: string;
  ownerId: string;
  loan: LoanContract;
  receiptNo: string;
  revertAuditEntry: AuditEntry;
}): Promise<void> {
  const { workspaceId, ownerId, loan, receiptNo, revertAuditEntry } = params;
  const docKey = getLoanDocKey(loan);
  const path = `workspaces/${workspaceId}/loans/${docKey}`;
  const loanRef = doc(db, 'workspaces', workspaceId, 'loans', docKey);
  const auditRef = doc(db, 'workspaces', workspaceId, 'auditLogs', revertAuditEntry.id);
  const cleanReceipt = receiptNo.trim();

  try {
    await withCloudTimeout(
      runTransaction(db, async (tx) => {
        const snap = await tx.get(loanRef);
        if (snap.exists()) {
          const remoteSchedule = Array.isArray(snap.data()?.schedule)
            ? (snap.data()?.schedule as Array<{
                partialPayments?: Array<{ receiptNo?: string }>;
              }>)
            : [];
          const hasReceiptOnServer = remoteSchedule.some(
            (r) =>
              Array.isArray(r.partialPayments) &&
              r.partialPayments.some((p) => p.receiptNo?.trim() === cleanReceipt)
          );
          if (!hasReceiptOnServer) {
            throw new Error(
              `ALREADY_REVERTED:ລາຍການໃບຮັບເງິນ ${cleanReceipt} ຖືກຍົກເລີກໄປແລ້ວໃນລະບົບ`
            );
          }
          tx.update(loanRef, buildLoanUpdatePayload(loan, false));
        } else {
          tx.set(loanRef, serializeLoanForCreate(loan, ownerId, docKey));
        }
        tx.set(auditRef, serializeAuditForCreate(revertAuditEntry, ownerId));
      }),
      CLOUD_WRITE_TIMEOUT_MS,
      'ຍົກເລີກການລົງບັນທຶກຊຳລະ'
    );
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('ALREADY_REVERTED:')) {
      throw new Error(error.message.replace(/^ALREADY_REVERTED:/, ''));
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export type CloudUploadMode = 'merge_missing' | 'overwrite_all';

export interface CloudUploadResult {
  uploadedLoans: number;
  updatedLoans: number;
  skippedExistingLoans: number;
  uploadedAudits: number;
}

export async function uploadLocalPortfolioToCloud(
  workspaceId: string,
  ownerId: string,
  loans: LoanContract[],
  auditLogs: AuditEntry[],
  mode: CloudUploadMode = 'merge_missing'
): Promise<CloudUploadResult> {
  const cleanLoans = loans.filter((l) => Boolean(l && l.id && Array.isArray(l.schedule) && l.schedule.length > 0));
  const cleanAudits = cleanLoans.length > 0 ? auditLogs : [];

  if (cleanLoans.length === 0 && cleanAudits.length === 0) {
    return {
      uploadedLoans: 0,
      updatedLoans: 0,
      skippedExistingLoans: 0,
      uploadedAudits: 0,
    };
  }

  const path = `workspaces/${workspaceId}`;
  try {
    const [existingLoansSnap, existingAuditsSnap] = await Promise.all([
      getDocs(collection(db, 'workspaces', workspaceId, 'loans')),
      getDocs(collection(db, 'workspaces', workspaceId, 'auditLogs')),
    ]);
    const existingLoanIds = new Set(existingLoansSnap.docs.map((d) => d.id));
    const existingAuditIds = new Set(existingAuditsSnap.docs.map((d) => d.id));

    let uploadedLoans = 0;
    let updatedLoans = 0;
    let skippedExistingLoans = 0;
    let uploadedAudits = 0;

    const ops: Array<(b: ReturnType<typeof writeBatch>) => void> = [];
    for (const loan of cleanLoans) {
      const docKey = getLoanDocKey(loan);
      const ref = doc(db, 'workspaces', workspaceId, 'loans', docKey);
      if (existingLoanIds.has(docKey)) {
        if (mode === 'overwrite_all') {
          ops.push((b) => b.update(ref, buildLoanUpdatePayload(loan, true)));
          updatedLoans += 1;
        } else {
          skippedExistingLoans += 1;
        }
      } else {
        ops.push((b) => b.set(ref, serializeLoanForCreate(loan, ownerId, docKey)));
        uploadedLoans += 1;
      }
    }
    for (const entry of cleanAudits) {
      const ref = doc(db, 'workspaces', workspaceId, 'auditLogs', entry.id);
      if (!existingAuditIds.has(entry.id)) {
        ops.push((b) => b.set(ref, serializeAuditForCreate(entry, ownerId)));
        uploadedAudits += 1;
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

    return {
      uploadedLoans,
      updatedLoans,
      skippedExistingLoans,
      uploadedAudits,
    };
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
    ...(isValidCustomerPhotoDataUrl(raw.customerPhoto)
      ? { customerPhoto: raw.customerPhoto.trim() }
      : {}),
    villageDistrict: (raw.villageDistrict as string) ?? '',
    purpose: (raw.purpose as string) ?? '',
    currency: resolveCurrency(raw.currency as CurrencyCode | undefined),
    principalAmount: raw.principalAmount as number,
    monthlyInterestRate: raw.monthlyInterestRate as number,
    interestRateBasis:
      raw.interestRateBasis === 'total_contract' ? 'total_contract' : 'monthly',
    termCount: raw.termCount as number,
    interestMethod: raw.interestMethod as LoanContract['interestMethod'],
    frequency: raw.frequency as LoanContract['frequency'],
    customIntervalDays:
      typeof raw.customIntervalDays === 'number'
        ? normalizeCustomIntervalDays(raw.customIntervalDays)
        : undefined,
    firstInstallmentDays:
      typeof raw.firstInstallmentDays === 'number'
        ? normalizeCustomIntervalDays(raw.firstInstallmentDays)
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
    rolloverMode:
      raw.rolloverMode === 'carry_forward' || raw.rolloverMode === 'close_and_reopen'
        ? raw.rolloverMode
        : undefined,
    rolloverRound:
      typeof raw.rolloverRound === 'number' && Number.isFinite(raw.rolloverRound)
        ? Math.max(1, Math.round(raw.rolloverRound))
        : undefined,
    rootContractId:
      typeof raw.rootContractId === 'string' && raw.rootContractId
        ? raw.rootContractId
        : undefined,
    renewedFromInternalId:
      typeof raw.renewedFromInternalId === 'string' && raw.renewedFromInternalId
        ? raw.renewedFromInternalId
        : undefined,
    renewedFromContractId:
      typeof raw.renewedFromContractId === 'string' && raw.renewedFromContractId
        ? raw.renewedFromContractId
        : undefined,
    renewedToInternalId:
      typeof raw.renewedToInternalId === 'string' && raw.renewedToInternalId
        ? raw.renewedToInternalId
        : undefined,
    renewedToContractId:
      typeof raw.renewedToContractId === 'string' && raw.renewedToContractId
        ? raw.renewedToContractId
        : undefined,
    isRolledOver: raw.isRolledOver === true,
    rolledOverAt: typeof raw.rolledOverAt === 'string' ? raw.rolledOverAt : undefined,
    carriedPrincipalFromPrevious:
      typeof raw.carriedPrincipalFromPrevious === 'number' &&
      Number.isFinite(raw.carriedPrincipalFromPrevious)
        ? raw.carriedPrincipalFromPrevious
        : undefined,
    topUpAmount:
      typeof raw.topUpAmount === 'number' && Number.isFinite(raw.topUpAmount)
        ? raw.topUpAmount
        : undefined,
    renewHistory: Array.isArray(raw.renewHistory)
      ? (raw.renewHistory as RenewHistoryEntry[])
      : undefined,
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
          ...(typeof raw.receiptNo === 'string' && raw.receiptNo
            ? { receiptNo: raw.receiptNo }
            : {}),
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
    await withCloudTimeout(
      updateDoc(ref, {
        capitalByCurrency: cleanCapital,
        actualBalanceByCurrency: cleanActual,
        updatedBy: cleanUpdatedBy,
        updatedAt: serverTimestamp(),
      }),
      CLOUD_WRITE_TIMEOUT_MS,
      'ບັນທຶກເງິນທຶນ'
    );
  } catch (error) {
    if (isFirestoreNotFoundError(error)) {
      try {
        await withCloudTimeout(
          setDoc(ref, {
            id: 'capital',
            ownerId,
            capitalByCurrency: cleanCapital,
            ...(Object.keys(cleanActual).length > 0 ? { actualBalanceByCurrency: cleanActual } : {}),
            updatedBy: cleanUpdatedBy,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
          CLOUD_WRITE_TIMEOUT_MS,
          'ບັນທຶກເງິນທຶນ'
        );
        return;
      } catch (createError) {
        handleFirestoreError(createError, OperationType.CREATE, path);
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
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
    await withCloudTimeout(
      updateDoc(ref, {
        amountsByCurrency: cleanAmounts,
        note: cleanNote,
        updatedBy: cleanUpdatedBy,
        updatedAt: serverTimestamp(),
      }),
      CLOUD_WRITE_TIMEOUT_MS,
      'ບັນທຶກຄ່າໃຊ້ຈ່າຍ'
    );
  } catch (error) {
    if (isFirestoreNotFoundError(error)) {
      try {
        await withCloudTimeout(
          setDoc(ref, {
            id: periodKey,
            ownerId,
            periodKey,
            amountsByCurrency: cleanAmounts,
            ...(cleanNote ? { note: cleanNote } : {}),
            updatedBy: cleanUpdatedBy,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
          CLOUD_WRITE_TIMEOUT_MS,
          'ບັນທຶກຄ່າໃຊ້ຈ່າຍ'
        );
        return;
      } catch (createError) {
        handleFirestoreError(createError, OperationType.CREATE, path);
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeWorkspacePnLCarryForwards(
  workspaceId: string,
  onData: (records: Record<string, PnLCarryForwardRecord>) => void,
  onError: (err: Error) => void
): () => void {
  const path = `workspaces/${workspaceId}/pnlCarryForwards`;
  const q = query(collection(db, 'workspaces', workspaceId, 'pnlCarryForwards'), limit(240));
  return onSnapshot(
    q,
    (snapshot) => {
      const map: Record<string, PnLCarryForwardRecord> = {};
      snapshot.forEach((docSnap) => {
        const raw = docSnap.data();
        const yearNum =
          typeof raw.year === 'number' && Number.isFinite(raw.year)
            ? Math.floor(raw.year)
            : Number(docSnap.id.slice(0, 4));
        const cur = resolveCurrency(
          typeof raw.currency === 'string'
            ? (raw.currency as CurrencyCode)
            : (docSnap.id.slice(5) as CurrencyCode)
        );
        const rawBal = typeof raw.openingBalance === 'number' ? raw.openingBalance : Number(raw.openingBalance);
        const safeBal = Number.isFinite(rawBal)
          ? Math.max(-1_000_000_000_000, Math.min(1_000_000_000_000, rawBal))
          : 0;
        const id = typeof raw.id === 'string' ? raw.id : docSnap.id;
        map[id] = {
          id,
          year: Number.isFinite(yearNum) ? yearNum : new Date().getFullYear(),
          currency: cur,
          openingBalance: safeBal,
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

export async function saveWorkspacePnLCarryForward(
  workspaceId: string,
  ownerId: string,
  record: PnLCarryForwardRecord,
  updatedBy: string
): Promise<void> {
  const year = safeIntRange(record.year, 2000, 2100, new Date().getFullYear());
  const currency = resolveCurrency(record.currency);
  const carryKey = `${year}_${currency}`;
  const path = `workspaces/${workspaceId}/pnlCarryForwards/${carryKey}`;
  const ref = doc(db, 'workspaces', workspaceId, 'pnlCarryForwards', carryKey);
  const rawBal = Number.isFinite(record.openingBalance) ? record.openingBalance : 0;
  const clampedBal = Math.max(-1_000_000_000_000, Math.min(1_000_000_000_000, rawBal));
  const cleanBalance = Math.round(clampedBal);
  const cleanNote = clampString(record.note ?? '', 200);
  const cleanUpdatedBy = clampString(updatedBy, 120) || 'Admin';

  try {
    await withCloudTimeout(
      updateDoc(ref, {
        openingBalance: cleanBalance,
        note: cleanNote,
        updatedBy: cleanUpdatedBy,
        updatedAt: serverTimestamp(),
      }),
      CLOUD_WRITE_TIMEOUT_MS,
      'ບັນທຶກຍອດຍົກມາ'
    );
  } catch (error) {
    if (isFirestoreNotFoundError(error)) {
      try {
        await withCloudTimeout(
          setDoc(ref, {
            id: carryKey,
            ownerId,
            year,
            currency,
            openingBalance: cleanBalance,
            ...(cleanNote ? { note: cleanNote } : {}),
            updatedBy: cleanUpdatedBy,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
          CLOUD_WRITE_TIMEOUT_MS,
          'ບັນທຶກຍອດຍົກມາ'
        );
        return;
      } catch (createError) {
        handleFirestoreError(createError, OperationType.CREATE, path);
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteWorkspacePnLCarryForward(
  workspaceId: string,
  carryKey: string
): Promise<void> {
  const cleanKey = clampString(carryKey, 8);
  const path = `workspaces/${workspaceId}/pnlCarryForwards/${cleanKey}`;
  const ref = doc(db, 'workspaces', workspaceId, 'pnlCarryForwards', cleanKey);
  try {
    await withCloudTimeout(deleteDoc(ref), CLOUD_WRITE_TIMEOUT_MS, 'ລຶບຄ່າຍອດຍົກມາທີ່ປ້ອນເອງ');
  } catch (error) {
    if (isFirestoreNotFoundError(error)) return;
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
