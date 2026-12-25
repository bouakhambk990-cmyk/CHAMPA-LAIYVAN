import {
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Link2,
  LogOut,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  ShieldCheck,
  Trash2,
  UploadCloud,
  UserCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { extractWorkspaceIdFromInput } from '../services/firestoreSync';
import {
  AuditActionType,
  AuditEntry,
  OfflineQueueItem,
  StaffOfficer,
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
  };
  workspaceId: string;
  sharedTeamWorkspaceId?: string;
  onSignOutGoogle: () => void;
  onUploadLocalToCloud: () => Promise<void>;
  onJoinWorkspace: (targetWorkspaceId: string) => Promise<void> | void;
  cloudLoansCount: number;
  localLoansCount?: number;
  isCloudBusy: boolean;
  currentOfficer: StaffOfficer;
  onOpenResetModal: () => void;
  onEditAuditEntry?: (entry: AuditEntry) => void;
  onDeleteAuditEntry?: (entry: AuditEntry) => void;
  onRevertAuditPayment?: (entry: AuditEntry) => void;
  canRevertAuditEntry?: (entry: AuditEntry) => boolean;
  hasLegacyContractIds?: boolean;
  onMigrateLegacyContractIds?: () => void;
}

const ACTION_LABELS: Record<AuditActionType, string> = {
  CREATE_LOAN: 'ສ້າງສັນຍາໃໝ່',
  REVIEW_LOAN: 'ກວດກາສັນຍາ',
  APPROVE_LOAN: 'ອະນຸມັດສັນຍາ',
  REJECT_LOAN: 'ປະຕິເສດສັນຍາ',
  COLLECT_PAYMENT: 'ຮັບຊຳລະງວດ',
  REVERT_PAYMENT: 'ຍົກເລີກການລົງບັນທຶກຊຳລະ',
  EARLY_PAYOFF: 'ປິດບັນຊີກ່ອນກຳນົດ',
  ROLLOVER_LOAN: 'ອ່ວຍບັນຊີ / ຕໍ່ສັນຍາໃໝ່',
  EDIT_LOAN: 'ແກ້ໄຂຂໍ້ມູນສັນຍາ',
  UPDATE_CAPITAL: 'ແກ້ໄຂເງິນທຶນຕັ້ງຕົ້ນ',
  UPDATE_OPERATING_EXPENSE: 'ບັນທຶກຄ່າໃຊ້ຈ່າຍດຳເນີນງານ',
  UPDATE_PNL_CARRY_FORWARD: 'ຕັ້ງຄ່າຍອດຍົກມາ P&L',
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

export function AuditAndSyncView({
  auditLogs,
  offlineQueue,
  isOfflineMode,
  onToggleOfflineMode,
  onSyncNow,
  cloudUser,
  workspaceId,
  sharedTeamWorkspaceId = 'ws_NaRNQeURmCd7eR1nFw2In0UCRZB2',
  onSignOutGoogle,
  onUploadLocalToCloud,
  onJoinWorkspace,
  cloudLoansCount,
  localLoansCount = 0,
  isCloudBusy,
  onOpenResetModal,
  onEditAuditEntry,
  onDeleteAuditEntry,
  onRevertAuditPayment,
  canRevertAuditEntry,
  hasLegacyContractIds = false,
  onMigrateLegacyContractIds,
}: AuditAndSyncViewProps) {
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState<'ALL' | AuditActionType>('ALL');
  const [copiedId, setCopiedId] = useState<'ws' | 'uid' | 'link' | null>(null);

  const [joinWorkspaceInput, setJoinWorkspaceInput] = useState('');
  const [joinBusy, setJoinBusy] = useState(false);
  const [joinErrorMsg, setJoinErrorMsg] = useState<string | null>(null);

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

  const handleJoinSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setJoinErrorMsg(null);
    const extracted = extractWorkspaceIdFromInput(joinWorkspaceInput);
    if (!extracted) {
      setJoinErrorMsg('Workspace ID ຫຼື ລິ້ງເຊີນບໍ່ຖືກຕ້ອງ — ກະລຸນາວາງ Workspace ID (ເຊັ່ນ ws_...) ຫຼື ລິ້ງ ?ws=... ທີ່ໄດ້ຮັບຈາກ Admin');
      return;
    }
    setJoinBusy(true);
    try {
      await onJoinWorkspace(extracted);
      setJoinWorkspaceInput('');
    } catch (err) {
      setJoinErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setJoinBusy(false);
    }
  };

  const isDefaultWorkspace = workspaceId === sharedTeamWorkspaceId;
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
            Cloud Sync & ປະຫວັດ
          </h1>
        </div>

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
      </div>

      {/* Cloud Account & Workspace Panel */}
      <ScrollReveal as="section" className="glass-surface rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <TactileIconBadge icon={Cloud} tone="amber" size="md" rounded="2xl" />
            <div>
              <h2 className="text-base font-semibold text-[#18181B]">
                ບັນຊີ Google & ຖານຂໍ້ມູນ Cloud
              </h2>
              <p className="text-xs text-[#4B5563] mt-0.5">
                {cloudUser.displayName || cloudUser.email} ({cloudUser.email || cloudUser.uid})
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {localLoansCount > 0 && (
              <button
                type="button"
                onClick={onUploadLocalToCloud}
                disabled={isCloudBusy}
                title="ເພີ່ມສັນຍາໃນເຄື່ອງທີ່ຍັງບໍ່ມີຂຶ້ນ Cloud (ບໍ່ທັບຂໍ້ມູນທີ່ມີໃນ Cloud)"
                className="btn-tactile min-h-[44px] px-4 py-2 text-xs font-semibold rounded-full bg-[#18181B] hover:bg-[#27272A] disabled:opacity-50 text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed shadow-sm"
              >
                <UploadCloud className="w-4 h-4 shrink-0 text-[#F59E0B]" aria-hidden="true" />
                <span>ສຳຮອງສັນຍາໃໝ່ ({localLoansCount}) ຂຶ້ນ Cloud</span>
              </button>
            )}
            <button
              type="button"
              onClick={onSignOutGoogle}
              className="btn-tactile min-h-[44px] px-4 py-2 text-xs font-medium rounded-full bg-white/80 border border-white/90 hover:bg-white text-[#18181B] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0 text-[#4B5563]" aria-hidden="true" />
              <span>ອອກຈາກລະບົບ</span>
            </button>
          </div>
        </div>

        <div className="space-y-3 pt-3 border-t border-zinc-200/70">
          <div className="bg-white/60 border border-white/90 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2
                  className={`w-4 h-4 shrink-0 ${
                    isDefaultWorkspace ? 'text-[#059669]' : 'text-[#D97706]'
                  }`}
                  aria-hidden="true"
                />
                <span className="text-xs font-semibold text-[#18181B]">
                  {isDefaultWorkspace
                    ? 'ເຊື່ອມຕໍ່ຖານຂໍ້ມູນກາງສຳເລັດແລ້ວ'
                    : 'ກຳລັງເຊື່ອມຕໍ່ Workspace ທີ່ເລືອກ'}
                </span>
              </div>
              <span className="text-xs font-num text-[#B45309] font-semibold tabular-nums">
                {cloudLoansCount} ສັນຍາໃນ Cloud
              </span>
            </div>

            <p className="text-xs text-[#4B5563] leading-relaxed">
              ເຂົ້າສູ່ລະບົບດ້ວຍ Google ສຳເລັດແລ້ວ ສາມາດສ້າງສັນຍາ, ຮັບຊຳລະ, ແກ້ໄຂ ແລະ ປິດບັນຊີໄດ້ທັນທີ ໂດຍຂໍ້ມູນຊິ້ງກັນທຸກອຸປະກອນແບບ Real-time.
            </p>

              <div className="flex flex-wrap items-center gap-2">
                <code className="flex-1 min-w-[200px] px-3 py-2 bg-white/85 border border-white/90 rounded-xl text-xs font-num text-[#18181B] truncate">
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
                      <span>ສຳເນົາ Pool ID</span>
                    </>
                  )}
                </button>
                {inviteLink && (
                  <button
                    type="button"
                    onClick={() => handleCopy(inviteLink, 'link')}
                    title="ສຳເນົາລິ້ງແຊໃຫ້ທີມງານ"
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
                        <span>ສຳເນົາລິ້ງທີມ</span>
                      </>
                    )}
                  </button>
                )}
                {!isDefaultWorkspace && (
                  <button
                    type="button"
                    onClick={() => onJoinWorkspace(sharedTeamWorkspaceId)}
                    className="btn-tactile min-h-[44px] px-4 py-1.5 bg-[#18181B] hover:bg-[#27272A] text-white rounded-full text-xs font-semibold shrink-0 cursor-pointer shadow-sm"
                  >
                    ກັບຄືນຖານຂໍ້ມູນກາງ
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] text-[#4B5563]">
                <span className="truncate">
                  Google UID ຂອງທ່ານ: <span className="font-num text-[#18181B]">{cloudUser.uid}</span>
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

            {/* Collapsible Advanced Switcher */}
            <details className="bg-white/45 border border-white/80 rounded-2xl p-3.5 group">
              <summary className="text-xs font-semibold text-[#4B5563] hover:text-[#18181B] cursor-pointer select-none list-none flex items-center justify-between gap-2">
                <span>ຕັ້ງຄ່າຂັ້ນສູງ: ເຊື່ອມຕໍ່ Workspace ອື່ນ (ຖ້າມີ)</span>
                <span className="text-[11px] font-normal text-[#6B7280] group-open:hidden">
                  ກົດເພື່ອຂະຫຍາຍ
                </span>
              </summary>
              <div className="mt-3 pt-3 border-t border-zinc-200/60 space-y-3">
                <form onSubmit={handleJoinSubmit} className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={joinWorkspaceInput}
                    onChange={(e) => {
                      setJoinWorkspaceInput(e.target.value);
                      if (joinErrorMsg) setJoinErrorMsg(null);
                    }}
                    placeholder="ວາງ Workspace ID (ເຊັ່ນ ws_...) ຫຼື ລິ້ງ ?ws=..."
                    className="flex-1 min-w-0 px-3.5 py-2 min-h-[44px] text-xs font-num bg-white/85 border border-white/90 text-[#18181B] rounded-full placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
                  />
                  <button
                    type="submit"
                    disabled={joinBusy}
                    className="btn-tactile min-h-[44px] px-4 py-1.5 bg-[#18181B] hover:bg-[#27272A] disabled:opacity-50 text-white text-xs font-medium rounded-full inline-flex items-center justify-center gap-1 shrink-0 cursor-pointer shadow-sm"
                  >
                    <Link2 className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
                    <span>{joinBusy ? 'ກຳລັງກວດສອບ...' : 'ເຊື່ອມຕໍ່'}</span>
                  </button>
                </form>
              {joinErrorMsg && (
                <p className="text-[11px] text-[#DC2626] font-medium">{joinErrorMsg}</p>
              )}
            </div>
          </details>
        </div>
      </ScrollReveal>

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
                ['REVERT_PAYMENT', 'ຍົກເລີກຊຳລະ'],
                ['EARLY_PAYOFF', 'ປິດບັນຊີ'],
                ['ROLLOVER_LOAN', 'ອ່ວຍບັນຊີ'],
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
              key={entry.firestoreDocId || entry.id}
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
                <div className="flex flex-wrap items-center gap-2">
                  {onRevertAuditPayment &&
                    entry.actionType === 'COLLECT_PAYMENT' &&
                    entry.receiptNo &&
                    (!canRevertAuditEntry || canRevertAuditEntry(entry)) && (
                      <button
                        type="button"
                        onClick={() => onRevertAuditPayment(entry)}
                        className="btn-tactile min-h-[40px] px-3.5 py-1.5 text-xs font-semibold text-[#B45309] bg-amber-50/90 hover:bg-amber-100/90 border border-amber-200/90 rounded-full inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>ຍົກເລີກການລົງບັນທຶກນີ້</span>
                      </button>
                    )}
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
