import {
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Crown,
  Link2,
  LogIn,
  LogOut,
  Mail,
  Pencil,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Trash2,
  UploadCloud,
  UserCheck,
  UserPlus,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import {
  AuditActionType,
  AuditEntry,
  OfflineQueueItem,
  StaffOfficer,
  WorkspaceMember,
} from '../types/loan';
import { formatCurrency, formatDateTimeLao, resolveCurrency } from '../utils/loanMath';

interface AuditAndSyncViewProps {
  auditLogs: AuditEntry[];
  offlineQueue: OfflineQueueItem[];
  isOfflineMode: boolean;
  onToggleOfflineMode: () => void;
  onSyncNow: () => void;
  cloudUser: {
    uid: string;
    email: string | null;
    displayName: string | null;
  } | null;
  workspaceId: string;
  workspaceOwnerId: string;
  members: WorkspaceMember[];
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onUploadLocalToCloud: () => Promise<void>;
  onJoinWorkspace: (targetWorkspaceId: string) => void;
  onAddMember: (params: {
    displayName: string;
    identifier: string;
    role: 'manager' | 'reviewer' | 'officer';
  }) => Promise<void>;
  onUpdateMemberRole: (
    member: WorkspaceMember,
    nextRole: 'manager' | 'reviewer' | 'officer'
  ) => Promise<void>;
  onDeleteMember: (member: WorkspaceMember) => void;
  cloudLoansCount: number;
  isCloudBusy: boolean;
  currentOfficer: StaffOfficer;
  onOpenResetModal: () => void;
  onEditAuditEntry?: (entry: AuditEntry) => void;
  onDeleteAuditEntry?: (entry: AuditEntry) => void;
  hasLegacyContractIds?: boolean;
  onMigrateLegacyContractIds?: () => void;
}

const ACTION_LABELS: Record<AuditActionType, string> = {
  CREATE_LOAN: 'ສ້າງສັນຍາໃໝ່',
  REVIEW_LOAN: 'ກວດກາສັນຍາ',
  APPROVE_LOAN: 'ອະນຸມັດສັນຍາ',
  REJECT_LOAN: 'ປະຕິເສດສັນຍາ',
  COLLECT_PAYMENT: 'ຮັບຊຳລະງວດ',
  EARLY_PAYOFF: 'ປິດບັນຊີກ່ອນກຳນົດ',
  EDIT_LOAN: 'ແກ້ໄຂຂໍ້ມູນສັນຍາ',
  SOFT_DELETE_LOAN: 'ຍ້າຍເຂົ້າຖັງຂີ້ເຫຍື້ອ',
  RESTORE_LOAN: 'ກູ້ຄືນສັນຍາ',
  PERMANENT_DELETE_LOAN: 'ລຶບສັນຍາຖາວອນ',
  AUTO_PURGE_LOAN: 'ລຶບຖາວອນ (ຄົບ 30 ມື້)',
  DELETE_AUDIT: 'ລຶບປະຫວັດກວດທານ',
  DELETE_MEMBER: 'ລຶບບັນຊີຜູ້ໃຊ້',
  MIGRATE_CONTRACT_IDS: 'ແປງລະຫັດ CP-',
  OFFLINE_SYNC: 'ຊິ້ງຂໍ້ມູນອອບລາຍ',
  RESET_DATA: 'ລ້າງຂໍ້ມູນລະບົບ',
};

const ROLE_LABELS: Record<'owner' | 'manager' | 'reviewer' | 'officer', string> = {
  owner: 'ເຈົ້າຂອງລະບົບ (Admin ສູງສຸດ)',
  manager: 'Admin ຜູ້ຈັດການ',
  reviewer: 'ຜູ້ກວດກາ ແລະ ການເງິນ',
  officer: 'ພະນັກງານພາກສະໜາມ',
};

export function AuditAndSyncView({
  auditLogs,
  offlineQueue,
  isOfflineMode,
  onToggleOfflineMode,
  onSyncNow,
  cloudUser,
  workspaceId,
  workspaceOwnerId,
  members,
  onSignInGoogle,
  onSignOutGoogle,
  onUploadLocalToCloud,
  onJoinWorkspace,
  onAddMember,
  onUpdateMemberRole,
  onDeleteMember,
  cloudLoansCount,
  isCloudBusy,
  currentOfficer,
  onOpenResetModal,
  onEditAuditEntry,
  onDeleteAuditEntry,
  hasLegacyContractIds = false,
  onMigrateLegacyContractIds,
}: AuditAndSyncViewProps) {
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState<'ALL' | AuditActionType>('ALL');
  const [copiedId, setCopiedId] = useState<'ws' | 'uid' | 'link' | null>(null);

  const [joinWorkspaceInput, setJoinWorkspaceInput] = useState('');
  const [memberIdentifierInput, setMemberIdentifierInput] = useState('');
  const [memberNameInput, setMemberNameInput] = useState('');
  const [memberRoleInput, setMemberRoleInput] = useState<'manager' | 'reviewer' | 'officer'>('officer');
  const [memberBusy, setMemberBusy] = useState(false);
  const [memberStatusMsg, setMemberStatusMsg] = useState<string | null>(null);
  const [memberErrorMsg, setMemberErrorMsg] = useState<string | null>(null);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs.filter((entry) => {
      if (actionFilter !== 'ALL' && entry.actionType !== actionFilter) return false;
      if (!q) return true;
      return (
        entry.officerName.toLowerCase().includes(q) ||
        entry.customerName.toLowerCase().includes(q) ||
        entry.loanId.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, search, actionFilter]);

  const handleCopy = (val: string, kind: 'ws' | 'uid' | 'link') => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(val).then(() => {
        setCopiedId(kind);
        setTimeout(() => setCopiedId(null), 1800);
      });
    }
  };

  const handleJoinSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = joinWorkspaceInput.trim();
    if (!trimmed) return;
    onJoinWorkspace(trimmed);
    setJoinWorkspaceInput('');
  };

  const handleAddMemberSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setMemberErrorMsg(null);
    setMemberStatusMsg(null);
    if (!memberNameInput.trim() || !memberIdentifierInput.trim()) {
      setMemberErrorMsg('ກະລຸນາປ້ອນຊື່ ແລະ ອີເມວ Google ຫຼື Google UID');
      return;
    }
    setMemberBusy(true);
    try {
      await onAddMember({
        displayName: memberNameInput.trim(),
        identifier: memberIdentifierInput.trim(),
        role: memberRoleInput,
      });
      setMemberStatusMsg(`ເພີ່ມຜູ້ໃຊ້ "${memberNameInput.trim()}" ສຳເລັດແລ້ວ`);
      setMemberIdentifierInput('');
      setMemberNameInput('');
      setTimeout(() => setMemberStatusMsg(null), 3500);
    } catch (err) {
      setMemberErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setMemberBusy(false);
    }
  };

  const isAdminManager = currentOfficer.roleCode === 'manager';
  const inviteLink =
    typeof window !== 'undefined' && workspaceId
      ? `${window.location.origin}${window.location.pathname}?ws=${encodeURIComponent(workspaceId)}`
      : '';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 tracking-tight">
            ຖານຂໍ້ມູນ Cloud, ຜູ້ໃຊ້ງານ & ປະຫວັດກວດທານ
          </h1>
          <p className="text-sm text-zinc-600 mt-1">
            ຜູກສິດການເຂົ້າເຖິງກັບບັນຊີ Google ຈິງ ແລະ ຊິ້ງຂໍ້ມູນໄດ້ຫຼາຍເຄື່ອງແບບທັນທີ
          </p>
        </div>

        {isAdminManager && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {hasLegacyContractIds && onMigrateLegacyContractIds && (
              <button
                type="button"
                onClick={onMigrateLegacyContractIds}
                disabled={isCloudBusy}
                className="btn-tactile min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
              >
                <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>ແປງລະຫັດ LN- ເປັນ CP-</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenResetModal}
              disabled={isCloudBusy}
              className="btn-tactile min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>ລ້າງຂໍ້ມູນທັງໝົດ</span>
            </button>
          </div>
        )}
      </div>

      {/* Cloud Multi-Device Database Panel */}
      <section className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                cloudUser ? 'bg-amber-50 text-amber-700 border border-amber-200/70' : 'bg-zinc-100 text-zinc-600'
              }`}
            >
              <Cloud className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-zinc-900">
                ບັນຊີ Google & ຖານຂໍ້ມູນ Cloud ຫຼາຍເຄື່ອງ
              </h2>
              <p className="text-xs text-zinc-600 mt-0.5">
                {cloudUser
                  ? `ເຂົ້າສູ່ລະບົບແລ້ວ: ${cloudUser.displayName || cloudUser.email} (${cloudUser.email || cloudUser.uid}) · ສິດ: ${currentOfficer.role}`
                  : 'ບັນຊີ Google ທຳອິດທີ່ເຂົ້າສູ່ລະບົບ ແລະ ສ້າງ Workspace ຈະເປັນ Admin ສູງສຸດອັດຕະໂນມັດ'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {cloudUser ? (
              <>
                <button
                  type="button"
                  onClick={onUploadLocalToCloud}
                  disabled={isCloudBusy}
                  className="btn-tactile min-h-[44px] px-3.5 py-2 text-xs font-medium rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <UploadCloud className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>ສຳຮອງຂໍ້ມູນຂຶ້ນ Cloud</span>
                </button>
                <button
                  type="button"
                  onClick={onSignOutGoogle}
                  className="btn-tactile min-h-[44px] px-3.5 py-2 text-xs font-medium rounded-xl bg-white border border-zinc-200 hover:bg-zinc-50 text-zinc-700 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>ອອກຈາກລະບົບ</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onSignInGoogle}
                className="btn-tactile min-h-[44px] px-4 py-2 text-xs sm:text-sm font-medium rounded-xl bg-zinc-900 hover:bg-zinc-800 text-amber-50 inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <LogIn className="w-4 h-4 shrink-0 text-amber-300" aria-hidden="true" />
                <span>ເຂົ້າສູ່ລະບົບດ້ວຍ Google</span>
              </button>
            )}
          </div>
        </div>

        {cloudUser && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-zinc-100">
            {/* Workspace & Device Info */}
            <div className="bg-zinc-50 border border-zinc-200/80 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-800">
                  ລະຫັດຫ້ອງເຮັດວຽກ (Workspace ID)
                </span>
                <span className="text-xs font-num text-amber-800 font-medium">
                  {cloudLoansCount} ສັນຍາໃນ Cloud
                </span>
              </div>

              <div className="flex items-center gap-2">
                <code className="flex-1 px-2.5 py-2 bg-white border border-zinc-200 rounded-lg text-xs font-num text-zinc-800 truncate">
                  {workspaceId}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopy(workspaceId, 'ws')}
                  className="btn-tactile min-h-[44px] px-3 py-1.5 bg-white border border-zinc-200 hover:bg-zinc-100 rounded-lg text-xs font-medium text-zinc-700 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {copiedId === 'ws' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                      <span>ສຳເນົາແລ້ວ</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>ສຳເນົາ</span>
                    </>
                  )}
                </button>
                {inviteLink && (
                  <button
                    type="button"
                    onClick={() => handleCopy(inviteLink, 'link')}
                    title="ສຳເນົາລິ້ງເຊີນເຂົ້າ Workspace"
                    className="btn-tactile min-h-[44px] px-3 py-1.5 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg text-xs font-medium text-amber-900 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    {copiedId === 'link' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                        <span>ສຳເນົາລິ້ງແລ້ວ</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>ລິ້ງເຊີນ</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                <span className="truncate">
                  Google UID: <span className="font-num text-zinc-700">{cloudUser.uid}</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(cloudUser.uid, 'uid')}
                  className="text-amber-800 hover:underline shrink-0 cursor-pointer"
                >
                  {copiedId === 'uid' ? 'ສຳເນົາ UID ແລ້ວ' : 'ສຳເນົາ UID'}
                </button>
              </div>
            </div>

            {/* Join Another Workspace */}
            <div className="bg-zinc-50 border border-zinc-200/80 rounded-xl p-4 space-y-2.5 flex flex-col justify-between">
              <div>
                <div className="text-xs font-semibold text-zinc-800">
                  ເຂົ້າຮ່ວມຫ້ອງເຮັດວຽກຂອງສາຂາ / ທີມງານ (Multi-Device)
                </div>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  ສຳລັບພະນັກງານທີ່ໄດ້ຮັບສິດແລ້ວ ໃຫ້ນຳ Workspace ID ຈາກ Admin ມາວາງໃສ່ດ້ານລຸ່ມນີ້
                </p>
              </div>

              <form onSubmit={handleJoinSubmit} className="flex gap-2">
                <input
                  type="text"
                  value={joinWorkspaceInput}
                  onChange={(e) => setJoinWorkspaceInput(e.target.value)}
                  placeholder="ໃສ່ Workspace ID ເພື່ອລີ້ງກັບເຄື່ອງຫຼັກ..."
                  className="flex-1 min-w-0 px-3 py-2 min-h-[44px] text-xs font-num bg-white border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
                <button
                  type="submit"
                  className="btn-tactile min-h-[44px] px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-xs font-medium rounded-lg inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                  <span>ເຊື່ອມຕໍ່</span>
                </button>
              </form>
            </div>
          </div>
        )}
      </section>

      {/* User & Role Management Panel (Admin / Manager Only) */}
      {cloudUser && isAdminManager && (
        <section className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200/70 text-amber-700 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-zinc-900">
                  ລາຍຊື່ຜູ້ໃຊ້ງານທັງໝົດ ແລະ ການກຳນົດສິດ (User & Role Management)
                </h2>
                <p className="text-xs text-zinc-600 mt-0.5">
                  ເພີ່ມຜູ້ໃຊ້ໃໝ່ດ້ວຍອີເມວ Google ຫຼື Google UID, ປ່ຽນບົດບາດ ຫຼື ລຶບຜູ້ໃຊ້ອອກໄດ້ທັນທີ
                </p>
              </div>
            </div>

            <div className="text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5 whitespace-nowrap self-start sm:self-center">
              ທັງໝົດ <span className="font-num">{members.length}</span> ບັນຊີ
            </div>
          </div>

          {/* Add New User Form */}
          <form
            onSubmit={handleAddMemberSubmit}
            className="bg-zinc-50 border border-zinc-200/90 rounded-xl p-4 space-y-3"
          >
            <div className="text-xs font-semibold text-zinc-800">ເພີ່ມຜູ້ໃຊ້ງານໃໝ່</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <input
                type="text"
                required
                value={memberNameInput}
                onChange={(e) => setMemberNameInput(e.target.value)}
                placeholder="ຊື່ ແລະ ນາມສະກຸນ..."
                className="px-3 py-2 min-h-[44px] text-xs bg-white border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
              <input
                type="text"
                required
                value={memberIdentifierInput}
                onChange={(e) => setMemberIdentifierInput(e.target.value)}
                placeholder="ອີເມວ Google ຫຼື Google UID..."
                className="px-3 py-2 min-h-[44px] text-xs font-num bg-white border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
              <select
                value={memberRoleInput}
                onChange={(e) =>
                  setMemberRoleInput(e.target.value as 'manager' | 'reviewer' | 'officer')
                }
                aria-label="ເລືອກບົດບາດຜູ້ໃຊ້ໃໝ່"
                className="px-3 py-2 min-h-[44px] text-xs font-medium bg-white border border-zinc-200 rounded-xl text-zinc-800 focus:outline-none focus:ring-2 focus:ring-amber-600"
              >
                <option value="officer">ພະນັກງານພາກສະໜາມ</option>
                <option value="reviewer">ຜູ້ກວດກາ ແລະ ການເງິນ</option>
                <option value="manager">Admin ຜູ້ຈັດການ</option>
              </select>
              <button
                type="submit"
                disabled={memberBusy}
                className="btn-tactile min-h-[44px] px-4 py-2 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 text-amber-50 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                <span>{memberBusy ? 'ກຳລັງເພີ່ມ...' : 'ເພີ່ມຜູ້ໃຊ້'}</span>
              </button>
            </div>
            {memberStatusMsg && (
              <p className="text-xs text-emerald-700 font-medium">{memberStatusMsg}</p>
            )}
            {memberErrorMsg && (
              <p className="text-xs text-red-700 font-medium">{memberErrorMsg}</p>
            )}
          </form>

          {/* Members List */}
          <div className="divide-y divide-zinc-200 border border-zinc-200 rounded-xl overflow-hidden">
            {members.map((member) => {
              const isOwner =
                member.role === 'owner' ||
                (workspaceOwnerId !== '' && member.uid === workspaceOwnerId);
              const isMe =
                member.uid === cloudUser.uid ||
                (Boolean(member.email) &&
                  Boolean(cloudUser.email) &&
                  member.email?.toLowerCase() === cloudUser.email?.toLowerCase());

              return (
                <div
                  key={member.id}
                  className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white hover:bg-zinc-50/70"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-zinc-900 truncate">
                        {member.displayName}
                      </span>
                      {isOwner && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-100 text-amber-900">
                          <Crown className="w-3 h-3" aria-hidden="true" />
                          <span>Admin ສູງສຸດ</span>
                        </span>
                      )}
                      {isMe && (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
                          ບັນຊີຂອງທ່ານ
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
                      {member.email && (
                        <span className="inline-flex items-center gap-1 font-num">
                          <Mail className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                          <span>{member.email}</span>
                        </span>
                      )}
                      {member.uid && (
                        <span className="font-num truncate max-w-[260px]">
                          UID: {member.uid}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isOwner ? (
                      <span className="px-3 py-1.5 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg">
                        {ROLE_LABELS.owner}
                      </span>
                    ) : (
                      <>
                        <select
                          value={member.role}
                          onChange={(e) =>
                            onUpdateMemberRole(
                              member,
                              e.target.value as 'manager' | 'reviewer' | 'officer'
                            )
                          }
                          aria-label={`ປ່ຽນບົດບາດຂອງ ${member.displayName}`}
                          className="px-3 py-1.5 min-h-[44px] text-xs font-medium bg-zinc-50 border border-zinc-200 rounded-lg text-zinc-800 focus:outline-none focus:ring-2 focus:ring-amber-600"
                        >
                          <option value="officer">ພະນັກງານພາກສະໜາມ</option>
                          <option value="reviewer">ຜູ້ກວດກາ ແລະ ການເງິນ</option>
                          <option value="manager">Admin ຜູ້ຈັດການ</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => onDeleteMember(member)}
                          className="btn-tactile px-2.5 py-1.5 min-h-[44px] text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>ລຶບ</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}

            {members.length === 0 && (
              <div className="p-6 text-center text-xs text-zinc-500">
                ຍັງບໍ່ມີລາຍຊື່ຜູ້ໃຊ້ງານໃນ Workspace ນີ້
              </div>
            )}
          </div>
        </section>
      )}

      {/* Offline Mode & Sync Queue Panel */}
      <section className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isOfflineMode ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {isOfflineMode ? (
                <WifiOff className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Wifi className="w-5 h-5" aria-hidden="true" />
              )}
            </div>
            <div>
              <h2 className="text-base font-semibold text-zinc-900">
                ສະຖານະການເຊື່ອມຕໍ່ ແລະ ຄິວຂໍ້ມູນອອບລາຍ (Offline Sync Queue)
              </h2>
              <p className="text-xs text-zinc-600 mt-0.5">
                {isOfflineMode
                  ? 'ກຳລັງເຮັດວຽກໃນໂໝດອອບລາຍ: ລາຍການຮັບຊຳລະ ແລະ ສັນຍາໃໝ່ຈະເກັບໄວ້ໃນເຄື່ອງຊົ່ວຄາວ'
                  : 'ເຊື່ອມຕໍ່ອິນເຕີເນັດປົກກະຕິ: ຂໍ້ມູນພ້ອມຊິ້ງກັບລະບົບຫຼັກ'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleOfflineMode}
              className={`btn-tactile min-h-[44px] px-3.5 py-2 text-xs font-medium rounded-xl border whitespace-nowrap cursor-pointer ${
                isOfflineMode
                  ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                  : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
              }`}
            >
              {isOfflineMode ? 'ສະຫຼັບກັບມາອອນລາຍ' : 'ທົດສອບໂໝດອອບລາຍ'}
            </button>

            <button
              type="button"
              onClick={onSyncNow}
              disabled={offlineQueue.length === 0 || isOfflineMode}
              className="btn-tactile min-h-[44px] px-4 py-2 text-xs font-medium rounded-xl bg-zinc-900 hover:bg-zinc-800 disabled:bg-zinc-200 disabled:text-zinc-500 text-amber-50 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>ຊິ້ງຂໍ້ມູນດຽວນີ້ ({offlineQueue.length})</span>
            </button>
          </div>
        </div>

        {offlineQueue.length === 0 ? (
          <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200/80 flex items-center gap-2 text-xs text-zinc-600">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
            <span>ບໍ່ມີຂໍ້ມູນຄ້າງຊິ້ງ — ທຸກລາຍການຖືກບັນທຶກເຂົ້າລະບົບຫຼັກຄົບຖ້ວນແລ້ວ</span>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 border border-zinc-200 rounded-xl overflow-hidden">
            {offlineQueue.map((item) => (
              <div
                key={item.id}
                className="p-3.5 bg-amber-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-semibold text-zinc-900">
                    {item.customerName} · <span className="font-num">{item.loanId}</span>
                  </div>
                  <div className="text-zinc-600 mt-0.5">{item.description}</div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-num font-semibold text-zinc-900">
                    {formatCurrency(item.amount, resolveCurrency(item.currency))}
                  </span>
                  <span className="text-amber-700 font-medium">ລໍຖ້າຊິ້ງ</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Audit Log Table */}
      <section className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-zinc-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ຄົ້ນຫາຊື່ພະນັກງານ, ລູກຄ້າ, ລະຫັດ CP-..."
              className="w-full pl-9 pr-3 py-2 min-h-[44px] text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-xl overflow-x-auto">
            {(
              [
                ['ALL', 'ທັງໝົດ'],
                ['COLLECT_PAYMENT', 'ຮັບຊຳລະ'],
                ['EARLY_PAYOFF', 'ປິດບັນຊີ'],
                ['CREATE_LOAN', 'ສ້າງສັນຍາ'],
                ['EDIT_LOAN', 'ແກ້ໄຂ'],
                ['SOFT_DELETE_LOAN', 'ຖັງຂີ້ເຫຍື້ອ'],
                ['RESTORE_LOAN', 'ກູ້ຄືນ'],
                ['PERMANENT_DELETE_LOAN', 'ລຶບຖາວອນ'],
                ['OFFLINE_SYNC', 'ຊິ້ງອອບລາຍ'],
                ['RESET_DATA', 'ລ້າງຂໍ້ມູນ'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActionFilter(key)}
                className={`px-3 py-1.5 min-h-[44px] text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  actionFilter === key
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-zinc-100">
          {filteredLogs.map((entry) => (
            <div
              key={entry.id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-zinc-50/70"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-zinc-900">
                    {ACTION_LABELS[entry.actionType]}
                  </span>
                  <span className="text-zinc-300" aria-hidden="true">·</span>
                  <span className="font-num text-amber-800 font-medium">{entry.loanId}</span>
                  <span className="text-zinc-300" aria-hidden="true">·</span>
                  <span className="text-zinc-700">{entry.customerName}</span>
                  {entry.syncedFromOffline && (
                    <>
                      <span className="text-zinc-300" aria-hidden="true">·</span>
                      <span className="text-amber-700 font-medium">ຊິ້ງຈາກໂໝດອອບລາຍ</span>
                    </>
                  )}
                </div>

                <p className="text-sm text-zinc-800">{entry.summary}</p>

                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                  <span className="inline-flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                    <span>
                      {entry.officerName} ({entry.officerRole})
                    </span>
                  </span>
                  {entry.verifiedMethod && entry.verifiedMethod !== 'SYSTEM' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>ຢືນຢັນດ້ວຍ {entry.verifiedMethod}</span>
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:items-end gap-2 shrink-0">
                <div className="sm:text-right">
                  {typeof entry.amount === 'number' && (
                    <div className="font-num font-semibold text-sm text-zinc-900">
                      {formatCurrency(entry.amount, resolveCurrency(entry.currency))}
                    </div>
                  )}
                  <div className="font-num text-xs text-zinc-500 mt-0.5">
                    {formatDateTimeLao(entry.timestamp)}
                  </div>
                </div>
                {isAdminManager && (
                  <div className="flex items-center gap-2">
                    {onEditAuditEntry && (
                      <button
                        type="button"
                        onClick={() => onEditAuditEntry(entry)}
                        className="btn-tactile min-h-[44px] px-3.5 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>ແກ້ໄຂ</span>
                      </button>
                    )}
                    {onDeleteAuditEntry && (
                      <button
                        type="button"
                        onClick={() => onDeleteAuditEntry(entry)}
                        className="btn-tactile min-h-[44px] px-3.5 py-2 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>ລຶບ</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
          {filteredLogs.length === 0 && (
            <div className="p-8 text-center text-xs text-zinc-500">
              ບໍ່ມີປະຫວັດລາຍການໃນລະບົບ
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
