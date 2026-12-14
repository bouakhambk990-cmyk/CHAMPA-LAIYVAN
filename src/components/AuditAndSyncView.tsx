import {
  AlertCircle,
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
  AssignedWorkspaceSummary,
  AuditActionType,
  AuditEntry,
  OfflineQueueItem,
  StaffOfficer,
  WorkspaceMember,
} from '../types/loan';
import { formatCurrency, formatDateTimeLao, resolveCurrency } from '../utils/loanMath';
import { ScrollReveal } from './ScrollReveal';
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
  assignedWorkspaces?: AssignedWorkspaceSummary[];
  hasWorkspaceAccess?: boolean;
  members: WorkspaceMember[];
  updatingMemberId?: string | null;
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
  canManage?: boolean;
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
  assignedWorkspaces = [],
  hasWorkspaceAccess = true,
  members,
  updatingMemberId = null,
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
  canManage,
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

  const isAdminManager = canManage ?? currentOfficer.roleCode === 'manager';
  const inviteLink =
    typeof window !== 'undefined' && workspaceId
      ? `${window.location.origin}${window.location.pathname}?ws=${encodeURIComponent(workspaceId)}`
      : '';

  return (
    <div className="space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="editorial-kicker text-[#B45309]">ລະບົບ ແລະ ຄວາມປອດໄພ</p>
          <h1 className="text-xl sm:text-2xl font-bold text-[#18181B] tracking-tight mt-0.5">
            Cloud, ຜູ້ໃຊ້ & ປະຫວັດ
          </h1>
        </div>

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
      <ScrollReveal as="section" className="glass-surface rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <TactileIconBadge
              icon={Cloud}
              tone={cloudUser ? 'amber' : 'zinc'}
              size="md"
              rounded="2xl"
            />
            <div>
              <h2 className="text-base font-semibold text-[#18181B]">
                ບັນຊີ Google & ຖານຂໍ້ມູນ Cloud
              </h2>
              <p className="text-xs text-[#4B5563] mt-0.5">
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
                  className="btn-tactile min-h-[44px] px-4 py-2 text-xs font-semibold rounded-full bg-[#18181B] hover:bg-[#27272A] disabled:opacity-50 text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-sm"
                >
                  <UploadCloud className="w-4 h-4 shrink-0 text-[#F59E0B]" aria-hidden="true" />
                  <span>ສຳຮອງຂໍ້ມູນຂຶ້ນ Cloud</span>
                </button>
                <button
                  type="button"
                  onClick={onSignOutGoogle}
                  className="btn-tactile min-h-[44px] px-4 py-2 text-xs font-medium rounded-full bg-white/80 border border-white/90 hover:bg-white text-[#18181B] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <LogOut className="w-4 h-4 shrink-0 text-[#4B5563]" aria-hidden="true" />
                  <span>ອອກຈາກລະບົບ</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onSignInGoogle}
                className="btn-tactile min-h-[44px] px-5 py-2 text-xs sm:text-sm font-medium rounded-full bg-[#18181B] hover:bg-[#27272A] text-white inline-flex items-center gap-2 whitespace-nowrap cursor-pointer shadow-sm"
              >
                <LogIn className="w-4 h-4 shrink-0 text-[#F59E0B]" aria-hidden="true" />
                <span>ເຂົ້າສູ່ລະບົບດ້ວຍ Google</span>
              </button>
            )}
          </div>
        </div>

        {cloudUser && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-3 border-t border-zinc-200/70">
            {/* Workspace & Device Info */}
            <div className="bg-white/55 border border-white/85 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#18181B]">
                  Workspace ID
                </span>
                <span className="text-xs font-num text-[#B45309] font-semibold tabular-nums">
                  {cloudLoansCount} ສັນຍາໃນ Cloud
                </span>
              </div>

              <div className="flex items-center gap-2">
                <code className="flex-1 px-3 py-2 bg-white/85 border border-white/90 rounded-xl text-xs font-num text-[#18181B] truncate">
                  {workspaceId}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopy(workspaceId, 'ws')}
                  className="btn-tactile min-h-[44px] px-3.5 py-1.5 bg-white/80 border border-white/90 hover:bg-white rounded-full text-xs font-medium text-[#18181B] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {copiedId === 'ws' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#059669]" aria-hidden="true" />
                      <span>ສຳເນົາແລ້ວ</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#4B5563]" aria-hidden="true" />
                      <span>ສຳເນົາ</span>
                    </>
                  )}
                </button>
                {inviteLink && (
                  <button
                    type="button"
                    onClick={() => handleCopy(inviteLink, 'link')}
                    title="ສຳເນົາລິ້ງເຊີນເຂົ້າ Workspace"
                    className="btn-tactile min-h-[44px] px-3.5 py-1.5 bg-amber-50/90 border border-amber-200/80 hover:bg-amber-100/90 rounded-full text-xs font-medium text-[#B45309] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    {copiedId === 'link' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#059669]" aria-hidden="true" />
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

              <div className="flex items-center justify-between gap-2 text-[11px] text-[#4B5563]">
                <span className="truncate">
                  Google UID: <span className="font-num text-[#18181B]">{cloudUser.uid}</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(cloudUser.uid, 'uid')}
                  className="text-[#B45309] font-medium hover:underline shrink-0 cursor-pointer"
                >
                  {copiedId === 'uid' ? 'ສຳເນົາ UID ແລ້ວ' : 'ສຳເນົາ UID'}
                </button>
              </div>
            </div>

            {/* Join Another Workspace */}
            <div className="bg-white/55 border border-white/85 rounded-2xl p-4 space-y-2.5 flex flex-col justify-between">
              <div>
                <div className="text-xs font-semibold text-[#18181B]">
                  ເຂົ້າຮ່ວມ Workspace ອື່ນ
                </div>
                <p className="text-[11px] text-[#4B5563] mt-0.5">
                  ວາງ Workspace ID ຈາກ Admin ເພື່ອຊິ້ງຂໍ້ມູນຮ່ວມກັນ
                </p>
              </div>

              <form onSubmit={handleJoinSubmit} className="flex gap-2">
                <input
                  type="text"
                  value={joinWorkspaceInput}
                  onChange={(e) => setJoinWorkspaceInput(e.target.value)}
                  placeholder="Workspace ID..."
                  className="flex-1 min-w-0 px-3.5 py-2 min-h-[44px] text-xs font-num bg-white/85 border border-white/90 text-[#18181B] rounded-full placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
                />
                <button
                  type="submit"
                  className="btn-tactile min-h-[44px] px-4 py-1.5 bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-medium rounded-full inline-flex items-center gap-1 shrink-0 cursor-pointer shadow-sm"
                >
                  <Link2 className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
                  <span>ເຊື່ອມຕໍ່</span>
                </button>
              </form>
            </div>
          </div>
        )}

        {cloudUser && !hasWorkspaceAccess && (
          <div className="rounded-2xl bg-red-50/90 border border-red-200/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#B91C1C]">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-0.5">
                <div className="font-semibold">
                  ບັນຊີຂອງທ່ານຍັງບໍ່ມີສິດເຂົ້າເຖິງ Workspace ({workspaceId})
                </div>
                <p>
                  ກະລຸນາແຈ້ງ Admin ສູງສຸດເພີ່ມອີເມວ {cloudUser.email || cloudUser.uid} ຫຼື ເລືອກ Workspace ທີ່ໄດ້ຮັບສິດດ້ານລຸ່ມ.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onJoinWorkspace(`ws_${cloudUser.uid}`)}
              className="btn-tactile min-h-[40px] px-3.5 py-1.5 rounded-full bg-[#18181B] text-white text-xs font-medium shrink-0 cursor-pointer"
            >
              ກັບຄືນ Workspace ສ່ວນຕົວ
            </button>
          </div>
        )}

        {cloudUser && assignedWorkspaces.length > 0 && (
          <div className="bg-white/55 border border-white/85 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-[#18181B]">
                  Workspace ທີ່ໄດ້ຮັບສິດອັດຕະໂນມັດ
                </div>
                <p className="text-[11px] text-[#4B5563]">
                  ສິດທີ່ Admin ສູງສຸດກຳນົດໃຫ້ບັນຊີນີ້ຈະຊິ້ງທັນທີໂດຍບໍ່ຕ້ອງໃສ່ລະຫັດຊ້ຳ
                </p>
              </div>
              {workspaceId !== `ws_${cloudUser.uid}` && (
                <button
                  type="button"
                  onClick={() => onJoinWorkspace(`ws_${cloudUser.uid}`)}
                  className="text-xs font-medium text-[#4B5563] hover:text-[#18181B] hover:underline cursor-pointer"
                >
                  ສະຫຼັບໄປ Workspace ສ່ວນຕົວ
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {assignedWorkspaces.map((ws) => {
                const isCurrent = ws.workspaceId === workspaceId;
                return (
                  <div
                    key={ws.workspaceId}
                    className={`rounded-2xl border p-3 flex items-center justify-between gap-3 ${
                      isCurrent
                        ? 'bg-emerald-50/85 border-emerald-200/80'
                        : 'bg-white/80 border-white/90'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-xs font-bold text-[#18181B] truncate">
                        {ws.workspaceName}
                      </div>
                      <div className="text-[11px] font-medium text-[#B45309] truncate">
                        ສິດ: {ROLE_LABELS[ws.role]}
                      </div>
                      <div className="text-[10px] font-num text-[#6B7280] truncate">
                        {ws.workspaceId}
                      </div>
                    </div>
                    {isCurrent ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#047857] shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>ກຳລັງໃຊ້</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onJoinWorkspace(ws.workspaceId)}
                        className="btn-tactile min-h-[40px] px-3.5 py-1.5 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-medium shrink-0 cursor-pointer"
                      >
                        ເຂົ້າໃຊ້ງານ
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </ScrollReveal>

      {/* User & Role Management Panel (Admin / Manager Only) */}
      {cloudUser && isAdminManager && (
        <ScrollReveal as="section" delayMs={60} className="glass-surface rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <TactileIconBadge icon={Users} tone="amber" size="md" rounded="2xl" />
              <div>
                <h2 className="text-base font-semibold text-[#18181B]">
                  ຈັດການຜູ້ໃຊ້ & ສິດການເຂົ້າເຖິງ
                </h2>
                <p className="text-xs text-[#4B5563] mt-0.5">
                  ເພີ່ມຜູ້ໃຊ້ໃໝ່ດ້ວຍອີເມວ Google ຫຼື Google UID
                </p>
              </div>
            </div>

            <div className="text-xs font-semibold text-[#B45309] whitespace-nowrap self-start sm:self-center">
              ທັງໝົດ <span className="font-num tabular-nums">{members.length}</span> ບັນຊີ
            </div>
          </div>

          {/* Add New User Form */}
          <form
            onSubmit={handleAddMemberSubmit}
            className="bg-white/55 border border-white/85 rounded-2xl p-4 space-y-3"
          >
            <div className="text-xs font-semibold text-[#18181B]">ເພີ່ມຜູ້ໃຊ້ງານໃໝ່</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <input
                type="text"
                required
                value={memberNameInput}
                onChange={(e) => setMemberNameInput(e.target.value)}
                placeholder="ຊື່ ແລະ ນາມສະກຸນ..."
                className="px-3.5 py-2 min-h-[44px] text-xs bg-white/85 border border-white/90 text-[#18181B] rounded-xl placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
              />
              <input
                type="text"
                required
                value={memberIdentifierInput}
                onChange={(e) => setMemberIdentifierInput(e.target.value)}
                placeholder="ອີເມວ Google ຫຼື UID..."
                className="px-3.5 py-2 min-h-[44px] text-xs font-num bg-white/85 border border-white/90 text-[#18181B] rounded-xl placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
              />
              <select
                value={memberRoleInput}
                onChange={(e) =>
                  setMemberRoleInput(e.target.value as 'manager' | 'reviewer' | 'officer')
                }
                aria-label="ເລືອກບົດບາດຜູ້ໃຊ້ໃໝ່"
                className="px-3 py-2 min-h-[44px] text-xs font-medium bg-white/85 border border-white/90 rounded-xl text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
              >
                <option value="officer">ພະນັກງານພາກສະໜາມ</option>
                <option value="reviewer">ຜູ້ກວດກາ ແລະ ການເງິນ</option>
                <option value="manager">Admin ຜູ້ຈັດການ</option>
              </select>
              <button
                type="submit"
                disabled={memberBusy}
                className="btn-tactile min-h-[44px] px-4 py-2 bg-[#18181B] hover:bg-[#27272A] disabled:opacity-50 text-white text-xs font-semibold rounded-full inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
              >
                <UserPlus className="w-4 h-4 text-[#F59E0B] shrink-0" aria-hidden="true" />
                <span>{memberBusy ? 'ກຳລັງເພີ່ມ...' : 'ເພີ່ມຜູ້ໃຊ້'}</span>
              </button>
            </div>
            {memberStatusMsg && (
              <p className="text-xs text-[#047857] font-medium">{memberStatusMsg}</p>
            )}
            {memberErrorMsg && (
              <p className="text-xs text-[#DC2626] font-medium">{memberErrorMsg}</p>
            )}
          </form>

          {/* Members List */}
          <div className="divide-y divide-zinc-200/70 border border-white/90 rounded-2xl overflow-hidden bg-white/65">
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
                  className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/75 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#18181B] truncate">
                        {member.displayName}
                      </span>
                      {isOwner && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B45309]">
                          <Crown className="w-3 h-3" aria-hidden="true" />
                          <span>Admin ສູງສຸດ</span>
                        </span>
                      )}
                      {isMe && (
                        <span className="text-[11px] font-medium text-[#047857]">
                          · ບັນຊີຂອງທ່ານ
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#4B5563]">
                      {member.email && (
                        <span className="inline-flex items-center gap-1 font-num">
                          <Mail className="w-3.5 h-3.5 text-[#6B7280]" aria-hidden="true" />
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
                      <span className="text-xs font-semibold text-[#B45309]">
                        {ROLE_LABELS.owner}
                      </span>
                    ) : (
                      <>
                        <select
                          value={member.role}
                          disabled={updatingMemberId === member.id}
                          onChange={(e) =>
                            onUpdateMemberRole(
                              member,
                              e.target.value as 'manager' | 'reviewer' | 'officer'
                            )
                          }
                          aria-label={`ປ່ຽນບົດບາດຂອງ ${member.displayName}`}
                          className="px-3 py-1.5 min-h-[44px] text-xs font-medium bg-white/85 border border-white/90 rounded-full text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#D97706] disabled:opacity-55"
                        >
                          <option value="officer">ພະນັກງານພາກສະໜາມ</option>
                          <option value="reviewer">ຜູ້ກວດກາ ແລະ ການເງິນ</option>
                          <option value="manager">Admin ຜູ້ຈັດການ</option>
                        </select>
                        <button
                          type="button"
                          disabled={updatingMemberId === member.id}
                          onClick={() => onDeleteMember(member)}
                          className="btn-tactile px-3 py-1.5 min-h-[44px] text-xs font-medium text-[#DC2626] bg-red-50/90 hover:bg-red-100/90 border border-red-200/80 rounded-full inline-flex items-center gap-1 cursor-pointer disabled:opacity-55"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{updatingMemberId === member.id ? 'ກຳລັງບັນທຶກ...' : 'ລຶບ'}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}

            {members.length === 0 && (
              <div className="p-6 text-center text-xs text-[#4B5563]">
                ຍັງບໍ່ມີລາຍຊື່ຜູ້ໃຊ້ງານໃນ Workspace ນີ້
              </div>
            )}
          </div>
        </ScrollReveal>
      )}

      {/* Offline Mode & Sync Queue Panel */}
      <ScrollReveal as="section" delayMs={100} className="glass-surface rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <TactileIconBadge
              icon={isOfflineMode ? WifiOff : Wifi}
              tone={isOfflineMode ? 'amber' : 'emerald'}
              size="md"
              rounded="2xl"
            />
            <div>
              <h2 className="text-base font-semibold text-[#18181B]">
                ສະຖານະການເຊື່ອມຕໍ່ & ຄິວອອບລາຍ
              </h2>
              <p className="text-xs text-[#4B5563] mt-0.5">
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
                  ? 'bg-amber-50/90 border-amber-200/80 text-[#B45309] hover:bg-amber-100/90'
                  : 'bg-white/80 border-white/90 text-[#18181B] hover:bg-white'
              }`}
            >
              {isOfflineMode ? 'ສະຫຼັບກັບມາອອນລາຍ' : 'ທົດສອບໂໝດອອບລາຍ'}
            </button>

            <button
              type="button"
              onClick={onSyncNow}
              disabled={offlineQueue.length === 0 || isOfflineMode}
              className="btn-tactile min-h-[44px] px-4 py-2 text-xs font-medium rounded-full bg-[#18181B] hover:bg-[#27272A] disabled:bg-zinc-200/80 disabled:text-[#6B7280] text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed shadow-sm"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
              <span>ຊິ້ງຂໍ້ມູນ ({offlineQueue.length})</span>
            </button>
          </div>
        </div>

        {offlineQueue.length === 0 ? (
          <div className="p-4 rounded-xl bg-white/55 border border-white/85 flex items-center gap-2.5 text-xs text-[#4B5563]">
            <TactileIconBadge icon={CheckCircle2} tone="emerald" size="xs" rounded="lg" />
            <span>ບໍ່ມີຂໍ້ມູນຄ້າງຊິ້ງ — ທຸກລາຍການຖືກບັນທຶກຄົບຖ້ວນແລ້ວ</span>
          </div>
        ) : (
          <div className="divide-y divide-amber-200/80 border border-amber-200/80 rounded-xl overflow-hidden bg-white/70">
            {offlineQueue.map((item) => (
              <div
                key={item.id}
                className="p-3.5 bg-amber-50/85 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-semibold text-[#18181B]">
                    {item.customerName} · <span className="font-num">{item.loanId}</span>
                  </div>
                  <div className="text-[#4B5563] mt-0.5">{item.description}</div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-num font-semibold text-[#18181B] tabular-nums">
                    {formatCurrency(item.amount, resolveCurrency(item.currency))}
                  </span>
                  <span className="text-[#B45309] font-medium">ລໍຖ້າຊິ້ງ</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </ScrollReveal>

      {/* Audit Log Table */}
      <ScrollReveal as="section" delayMs={140} className="glass-surface rounded-3xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-zinc-200/70 bg-white/45 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ຄົ້ນຫາຊື່ພະນັກງານ, ລູກຄ້າ, ລະຫັດ CP-..."
              className="w-full pl-10 pr-4 py-2 min-h-[44px] text-sm bg-white/85 border border-white/90 text-[#18181B] rounded-full placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-white/75 border border-white/90 rounded-full overflow-x-auto">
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
                    ? 'bg-[#18181B] text-white shadow-sm'
                    : 'text-[#4B5563] hover:text-[#18181B] hover:bg-white/85'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-zinc-200/70">
          {filteredLogs.map((entry) => (
            <div
              key={entry.id}
              className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/60 transition-colors"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-[#18181B]">
                    {ACTION_LABELS[entry.actionType]}
                  </span>
                  <span className="text-zinc-300" aria-hidden="true">·</span>
                  <span className="font-num text-[#B45309] font-semibold">{entry.loanId}</span>
                  <span className="text-zinc-300" aria-hidden="true">·</span>
                  <span className="text-[#4B5563]">{entry.customerName}</span>
                  {entry.syncedFromOffline && (
                    <>
                      <span className="text-zinc-300" aria-hidden="true">·</span>
                      <span className="text-[#B45309] font-medium">ຊິ້ງຈາກອອບລາຍ</span>
                    </>
                  )}
                </div>

                <p className="text-sm text-[#18181B]">{entry.summary}</p>

                <div className="flex flex-wrap items-center gap-2 text-xs text-[#4B5563]">
                  <span className="inline-flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5 text-[#6B7280]" aria-hidden="true" />
                    <span>
                      {entry.officerName} ({entry.officerRole})
                    </span>
                  </span>
                  {entry.verifiedMethod && entry.verifiedMethod !== 'SYSTEM' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-[#047857] font-medium">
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
                    <div className="font-num font-semibold text-sm text-[#047857] tabular-nums">
                      {formatCurrency(entry.amount, resolveCurrency(entry.currency))}
                    </div>
                  )}
                  <div className="font-num text-xs text-[#6B7280] mt-0.5">
                    {formatDateTimeLao(entry.timestamp)}
                  </div>
                </div>
                {isAdminManager && (
                  <div className="flex items-center gap-2">
                    {onEditAuditEntry && (
                      <button
                        type="button"
                        onClick={() => onEditAuditEntry(entry)}
                        className="btn-tactile min-h-[44px] px-3.5 py-2 text-xs font-medium text-[#0369A1] bg-sky-50/90 hover:bg-sky-100/90 border border-sky-200/80 rounded-full inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5 text-[#0284C7]" aria-hidden="true" />
                        <span>ແກ້ໄຂ</span>
                      </button>
                    )}
                    {onDeleteAuditEntry && (
                      <button
                        type="button"
                        onClick={() => onDeleteAuditEntry(entry)}
                        className="btn-tactile min-h-[44px] px-3.5 py-2 text-xs font-medium text-[#DC2626] bg-red-50/90 hover:bg-red-100/90 border border-red-200/80 rounded-full inline-flex items-center gap-1.5 cursor-pointer"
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
            <div className="p-8 text-center text-xs text-[#4B5563]">
              ບໍ່ມີປະຫວັດລາຍການໃນລະບົບ
            </div>
          )}
        </div>
      </ScrollReveal>
    </div>
  );
}
