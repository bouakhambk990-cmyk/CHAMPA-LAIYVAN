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
import { TactileIconBadge } from './TactileIconBadge';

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
  UPDATE_CAPITAL: 'ແກ້ໄຂເງິນທຶນຕັ້ງຕົ້ນ',
  UPDATE_OPERATING_EXPENSE: 'ບັນທຶກຄ່າໃຊ້ຈ່າຍດຳເນີນງານ',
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
        <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 tracking-tight">
          Cloud, ຜູ້ໃຊ້ & ປະຫວັດ
        </h1>

        {isAdminManager && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {hasLegacyContractIds && onMigrateLegacyContractIds && (
              <button
                type="button"
                onClick={onMigrateLegacyContractIds}
                disabled={isCloudBusy}
                className="btn-tactile min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-full bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
              >
                <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>ແປງລະຫັດ LN- ເປັນ CP-</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenResetModal}
              disabled={isCloudBusy}
              className="btn-tactile min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-full bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>ລ້າງຂໍ້ມູນທັງໝົດ</span>
            </button>
          </div>
        )}
      </div>

      {/* Cloud Multi-Device Database Panel */}
      <section className="glass-surface rounded-3xl p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <TactileIconBadge
              icon={Cloud}
              tone={cloudUser ? 'amber' : 'zinc'}
              size="md"
              rounded="2xl"
            />
            <div>
              <h2 className="text-base font-semibold text-zinc-900">
                ບັນຊີ Google & ຖານຂໍ້ມູນ Cloud
              </h2>
              <p className="text-xs text-zinc-600 mt-0.5">
                {cloudUser
                  ? `${cloudUser.displayName || cloudUser.email} (${cloudUser.email || cloudUser.uid}) · ${currentOfficer.role}`
                  : 'ບັນຊີ Google ທຳອິດທີ່ສ້າງ Workspace ຈະເປັນ Admin ສູງສຸດ'}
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
                  className="btn-tactile min-h-[44px] px-4 py-2 text-xs font-medium rounded-full bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-sm"
                >
                  <UploadCloud className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>ສຳຮອງຂໍ້ມູນຂຶ້ນ Cloud</span>
                </button>
                <button
                  type="button"
                  onClick={onSignOutGoogle}
                  className="btn-tactile min-h-[44px] px-4 py-2 text-xs font-medium rounded-full bg-white/75 border border-zinc-200/80 hover:bg-white text-zinc-700 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>ອອກຈາກລະບົບ</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onSignInGoogle}
                className="btn-tactile min-h-[44px] px-5 py-2 text-xs sm:text-sm font-medium rounded-full bg-zinc-900 hover:bg-zinc-800 text-amber-50 inline-flex items-center gap-2 whitespace-nowrap cursor-pointer shadow-sm"
              >
                <LogIn className="w-4 h-4 shrink-0 text-amber-300" aria-hidden="true" />
                <span>ເຂົ້າສູ່ລະບົບດ້ວຍ Google</span>
              </button>
            )}
          </div>
        </div>

        {cloudUser && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-3 border-t border-zinc-200/50">
            {/* Workspace & Device Info */}
            <div className="bg-white/55 border border-white/80 rounded-2xl p-4 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-800">
                  Workspace ID
                </span>
                <span className="text-xs font-num text-amber-800 font-medium tabular-nums">
                  {cloudLoansCount} ສັນຍາໃນ Cloud
                </span>
              </div>

              <div className="flex items-center gap-2">
                <code className="flex-1 px-3 py-2 bg-white/80 border border-white/90 rounded-xl text-xs font-num text-zinc-800 truncate">
                  {workspaceId}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopy(workspaceId, 'ws')}
                  className="btn-tactile min-h-[44px] px-3.5 py-1.5 bg-white/80 border border-zinc-200/80 hover:bg-white rounded-full text-xs font-medium text-zinc-700 inline-flex items-center gap-1 shrink-0 cursor-pointer"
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
                    className="btn-tactile min-h-[44px] px-3.5 py-1.5 bg-amber-500/12 border border-amber-500/25 hover:bg-amber-500/22 rounded-full text-xs font-medium text-amber-900 inline-flex items-center gap-1 shrink-0 cursor-pointer"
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
            <div className="bg-white/55 border border-white/80 rounded-2xl p-4 space-y-2.5 flex flex-col justify-between shadow-2xs">
              <div>
                <div className="text-xs font-semibold text-zinc-800">
                  ເຂົ້າຮ່ວມ Workspace ອື່ນ
                </div>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  ວາງ Workspace ID ຈາກ Admin ເພື່ອຊິ້ງຂໍ້ມູນຮ່ວມກັນ
                </p>
              </div>

              <form onSubmit={handleJoinSubmit} className="flex gap-2">
                <input
                  type="text"
                  value={joinWorkspaceInput}
                  onChange={(e) => setJoinWorkspaceInput(e.target.value)}
                  placeholder="Workspace ID..."
                  className="flex-1 min-w-0 px-3.5 py-2 min-h-[44px] text-xs font-num bg-white/80 border border-white/90 rounded-full focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
                />
                <button
                  type="submit"
                  className="btn-tactile min-h-[44px] px-4 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-xs font-medium rounded-full inline-flex items-center gap-1 shrink-0 cursor-pointer shadow-sm"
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
        <section className="glass-surface rounded-3xl p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <TactileIconBadge icon={Users} tone="amber" size="md" rounded="2xl" />
              <div>
                <h2 className="text-base font-semibold text-zinc-900">
                  ຈັດການຜູ້ໃຊ້ & ສິດການເຂົ້າເຖິງ
                </h2>
                <p className="text-xs text-zinc-600 mt-0.5">
                  ເພີ່ມຜູ້ໃຊ້ໃໝ່ດ້ວຍອີເມວ Google ຫຼື Google UID
                </p>
              </div>
            </div>

            <div className="text-xs font-semibold text-amber-900 bg-amber-500/12 border border-amber-500/25 rounded-full px-3.5 py-1.5 whitespace-nowrap self-start sm:self-center">
              ທັງໝົດ <span className="font-num">{members.length}</span> ບັນຊີ
            </div>
          </div>

          {/* Add New User Form */}
          <form
            onSubmit={handleAddMemberSubmit}
            className="bg-white/55 border border-white/80 rounded-2xl p-4 space-y-3"
          >
            <div className="text-xs font-semibold text-zinc-800">ເພີ່ມຜູ້ໃຊ້ງານໃໝ່</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <input
                type="text"
                required
                value={memberNameInput}
                onChange={(e) => setMemberNameInput(e.target.value)}
                placeholder="ຊື່ ແລະ ນາມສະກຸນ..."
                className="px-3.5 py-2 min-h-[44px] text-xs bg-white/80 border border-white/90 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              />
              <input
                type="text"
                required
                value={memberIdentifierInput}
                onChange={(e) => setMemberIdentifierInput(e.target.value)}
                placeholder="ອີເມວ Google ຫຼື UID..."
                className="px-3.5 py-2 min-h-[44px] text-xs font-num bg-white/80 border border-white/90 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              />
              <select
                value={memberRoleInput}
                onChange={(e) =>
                  setMemberRoleInput(e.target.value as 'manager' | 'reviewer' | 'officer')
                }
                aria-label="ເລືອກບົດບາດຜູ້ໃຊ້ໃໝ່"
                className="px-3 py-2 min-h-[44px] text-xs font-medium bg-white/80 border border-white/90 rounded-xl text-zinc-800 focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              >
                <option value="officer">ພະນັກງານພາກສະໜາມ</option>
                <option value="reviewer">ຜູ້ກວດກາ ແລະ ການເງິນ</option>
                <option value="manager">Admin ຜູ້ຈັດການ</option>
              </select>
              <button
                type="submit"
                disabled={memberBusy}
                className="btn-tactile min-h-[44px] px-4 py-2 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 text-amber-50 text-xs font-semibold rounded-full inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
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
          <div className="divide-y divide-zinc-200/50 border border-white/80 rounded-2xl overflow-hidden bg-white/50">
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
                  className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/70 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-zinc-900 truncate">
                        {member.displayName}
                      </span>
                      {isOwner && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-900 border border-amber-500/25">
                          <Crown className="w-3 h-3" aria-hidden="true" />
                          <span>Admin ສູງສຸດ</span>
                        </span>
                      )}
                      {isMe && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/12 text-emerald-800 border border-emerald-500/25">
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
                      <span className="px-3.5 py-1.5 text-xs font-semibold text-amber-900 bg-amber-500/12 border border-amber-500/25 rounded-full">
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
                          className="px-3 py-1.5 min-h-[44px] text-xs font-medium bg-white/80 border border-zinc-200/80 rounded-full text-zinc-800 focus:outline-none focus:ring-2 focus:ring-amber-600"
                        >
                          <option value="officer">ພະນັກງານພາກສະໜາມ</option>
                          <option value="reviewer">ຜູ້ກວດກາ ແລະ ການເງິນ</option>
                          <option value="manager">Admin ຜູ້ຈັດການ</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => onDeleteMember(member)}
                          className="btn-tactile px-3 py-1.5 min-h-[44px] text-xs font-medium text-red-700 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 rounded-full inline-flex items-center gap-1 cursor-pointer"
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
      <section className="glass-surface rounded-3xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <TactileIconBadge
              icon={isOfflineMode ? WifiOff : Wifi}
              tone={isOfflineMode ? 'amber' : 'emerald'}
              size="md"
              rounded="2xl"
            />
            <div>
              <h2 className="text-base font-semibold text-zinc-900">
                ສະຖານະການເຊື່ອມຕໍ່ & ຄິວອອບລາຍ
              </h2>
              <p className="text-xs text-zinc-600 mt-0.5">
                {isOfflineMode
                  ? 'ໂໝດອອບລາຍ: ຂໍ້ມູນໃໝ່ຈະເກັບໄວ້ໃນເຄື່ອງຊົ່ວຄາວ'
                  : 'ອອນລາຍປົກກະຕິ: ພ້ອມຊິ້ງກັບລະບົບຫຼັກ'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleOfflineMode}
              className={`btn-tactile min-h-[44px] px-4 py-2 text-xs font-medium rounded-full border whitespace-nowrap cursor-pointer ${
                isOfflineMode
                  ? 'bg-amber-500/12 border-amber-500/30 text-amber-900 hover:bg-amber-500/20'
                  : 'bg-white/75 border-zinc-200/80 text-zinc-700 hover:bg-white'
              }`}
            >
              {isOfflineMode ? 'ສະຫຼັບກັບມາອອນລາຍ' : 'ທົດສອບໂໝດອອບລາຍ'}
            </button>

            <button
              type="button"
              onClick={onSyncNow}
              disabled={offlineQueue.length === 0 || isOfflineMode}
              className="btn-tactile min-h-[44px] px-4 py-2 text-xs font-medium rounded-full bg-zinc-900 hover:bg-zinc-800 disabled:bg-zinc-200/80 disabled:text-zinc-500 text-amber-50 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed shadow-sm"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>ຊິ້ງຂໍ້ມູນ ({offlineQueue.length})</span>
            </button>
          </div>
        </div>

        {offlineQueue.length === 0 ? (
          <div className="p-4 rounded-xl bg-white/55 border border-white/80 flex items-center gap-2.5 text-xs text-zinc-600">
            <TactileIconBadge icon={CheckCircle2} tone="emerald" size="xs" rounded="lg" />
            <span>ບໍ່ມີຂໍ້ມູນຄ້າງຊິ້ງ — ທຸກລາຍການຖືກບັນທຶກຄົບຖ້ວນແລ້ວ</span>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200/50 border border-white/80 rounded-xl overflow-hidden bg-white/50">
            {offlineQueue.map((item) => (
              <div
                key={item.id}
                className="p-3.5 bg-amber-500/8 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-semibold text-zinc-900">
                    {item.customerName} · <span className="font-num">{item.loanId}</span>
                  </div>
                  <div className="text-zinc-600 mt-0.5">{item.description}</div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-num font-semibold text-zinc-900 tabular-nums">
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
      <section className="glass-surface rounded-3xl overflow-hidden">
        <div className="p-4 border-b border-zinc-200/60 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ຄົ້ນຫາຊື່ພະນັກງານ, ລູກຄ້າ, ລະຫັດ CP-..."
              className="w-full pl-10 pr-4 py-2 min-h-[44px] text-sm bg-white/65 border border-white/80 rounded-full focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white shadow-2xs"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-white/60 border border-white/80 rounded-full overflow-x-auto">
            {(
              [
                ['ALL', 'ທັງໝົດ'],
                ['COLLECT_PAYMENT', 'ຮັບຊຳລະ'],
                ['EARLY_PAYOFF', 'ປິດບັນຊີ'],
                ['CREATE_LOAN', 'ສ້າງສັນຍາ'],
                ['EDIT_LOAN', 'ແກ້ໄຂ'],
                ['UPDATE_CAPITAL', 'ເງິນທຶນ'],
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
                className={`px-3.5 py-1.5 min-h-[44px] text-xs font-medium rounded-full transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  actionFilter === key
                    ? 'bg-zinc-900 text-amber-50 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900 hover:bg-white/70'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-zinc-200/50">
          {filteredLogs.map((entry) => (
            <div
              key={entry.id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/60 transition-colors"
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
                      <span className="text-amber-700 font-medium">ຊິ້ງຈາກອອບລາຍ</span>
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
                    <div className="font-num font-semibold text-sm text-zinc-900 tabular-nums">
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
                        className="btn-tactile min-h-[44px] px-3.5 py-2 text-xs font-medium text-blue-700 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 rounded-full inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>ແກ້ໄຂ</span>
                      </button>
                    )}
                    {onDeleteAuditEntry && (
                      <button
                        type="button"
                        onClick={() => onDeleteAuditEntry(entry)}
                        className="btn-tactile min-h-[44px] px-3.5 py-2 text-xs font-medium text-red-700 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 rounded-full inline-flex items-center gap-1.5 cursor-pointer"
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
