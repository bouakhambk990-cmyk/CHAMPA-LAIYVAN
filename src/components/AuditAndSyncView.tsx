import {
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Link2,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UploadCloud,
  UserCheck,
  UserPlus,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { AuditActionType, AuditEntry, OfflineQueueItem, StaffOfficer } from '../types/loan';
import { formatDateTimeLao, formatLAK } from '../utils/loanMath';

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
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onUploadLocalToCloud: () => Promise<void>;
  onJoinWorkspace: (targetWorkspaceId: string) => void;
  onAddMember: (memberUid: string, displayName: string, role: 'officer' | 'manager') => Promise<void>;
  cloudLoansCount: number;
  isCloudBusy: boolean;
  currentOfficer: StaffOfficer;
  onOpenResetModal: () => void;
}

const ACTION_LABELS: Record<AuditActionType, string> = {
  CREATE_LOAN: 'ສ້າງສັນຍາໃໝ່',
  REVIEW_LOAN: 'ກວດກາສັນຍາ',
  APPROVE_LOAN: 'ອະນຸມັດສັນຍາ',
  REJECT_LOAN: 'ປະຕິເສດສັນຍາ',
  COLLECT_PAYMENT: 'ຮັບຊຳລະງວດ',
  EARLY_PAYOFF: 'ປິດບັນຊີກ່ອນກຳນົດ',
  EDIT_LOAN: 'ແກ້ໄຂຂໍ້ມູນສັນຍາ',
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
  onSignInGoogle,
  onSignOutGoogle,
  onUploadLocalToCloud,
  onJoinWorkspace,
  onAddMember,
  cloudLoansCount,
  isCloudBusy,
  currentOfficer,
  onOpenResetModal,
}: AuditAndSyncViewProps) {
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState<'ALL' | AuditActionType>('ALL');
  const [copiedId, setCopiedId] = useState<'ws' | 'uid' | null>(null);

  const [joinWorkspaceInput, setJoinWorkspaceInput] = useState('');
  const [memberUidInput, setMemberUidInput] = useState('');
  const [memberNameInput, setMemberNameInput] = useState('');
  const [memberRoleInput, setMemberRoleInput] = useState<'officer' | 'manager'>('officer');
  const [memberStatusMsg, setMemberStatusMsg] = useState<string | null>(null);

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

  const handleCopy = (val: string, kind: 'ws' | 'uid') => {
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
    if (!memberUidInput.trim()) return;
    await onAddMember(memberUidInput.trim(), memberNameInput.trim() || 'ພະນັກງານສາຂາ', memberRoleInput);
    setMemberStatusMsg(`ເພີ່ມສິດການເຂົ້າເຖິງສຳລັບ UID ${memberUidInput.trim()} ແລ້ວ`);
    setMemberUidInput('');
    setMemberNameInput('');
    setTimeout(() => setMemberStatusMsg(null), 3500);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 tracking-tight">
          ຖານຂໍ້ມູນ Cloud, ຊິ້ງຫຼາຍເຄື່ອງ ແລະ ປະຫວັດກວດທານ
        </h1>
        <p className="text-sm text-zinc-600 mt-1">
          ປ້ອງກັນຂໍ້ມູນເສຍຫາຍດ້ວຍຖານຂໍ້ມູນ Firebase Firestore ທີ່ຊິ້ງຂໍ້ມູນໄດ້ທຸກເຄື່ອງແບບທັນທີ
        </p>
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
                ຖານຂໍ້ມູນ Cloud ຫຼາຍເຄື່ອງ (Multi-Device Sync)
              </h2>
              <p className="text-xs text-zinc-600 mt-0.5">
                {cloudUser
                  ? `ເຊື່ອມຕໍ່ແລ້ວ: ${cloudUser.email || cloudUser.displayName} · ຂໍ້ມູນອັບເດດທຸກເຄື່ອງອັດຕະໂນມັດ`
                  : 'ເຂົ້າສູ່ລະບົບດ້ວຍ Google ເພື່ອບັນທຶກຂໍ້ມູນຂຶ້ນ Cloud ແລະ ລີ້ງໃຊ້ງານໄດ້ຫຼາຍເຄື່ອງ'}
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
                  className="btn-tactile min-h-[42px] px-3.5 py-2 text-xs font-medium rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <UploadCloud className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>ສຳຮອງຂໍ້ມູນທ້ອງຖິ່ນຂຶ້ນ Cloud</span>
                </button>
                <button
                  type="button"
                  onClick={onSignOutGoogle}
                  className="btn-tactile min-h-[42px] px-3.5 py-2 text-xs font-medium rounded-xl bg-white border border-zinc-200 hover:bg-zinc-50 text-zinc-700 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>ອອກຈາກ Cloud</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onSignInGoogle}
                className="btn-tactile min-h-[44px] px-4 py-2 text-xs sm:text-sm font-medium rounded-xl bg-zinc-900 hover:bg-zinc-800 text-amber-50 inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <LogIn className="w-4 h-4 shrink-0 text-amber-300" aria-hidden="true" />
                <span>ເຊື່ອມຕໍ່ບັນຊີ Google Cloud</span>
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
                  className="btn-tactile min-h-[38px] px-3 py-1.5 bg-white border border-zinc-200 hover:bg-zinc-100 rounded-lg text-xs font-medium text-zinc-700 inline-flex items-center gap-1 shrink-0 cursor-pointer"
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
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                <span className="truncate">
                  UID ຂອງທ່ານ: <span className="font-num text-zinc-700">{cloudUser.uid}</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(cloudUser.uid, 'uid')}
                  className="text-amber-800 hover:underline shrink-0 cursor-pointer"
                >
                  {copiedId === 'uid' ? 'ສຳເນົາ UID ແລ້ວ' : 'ສຳເນົາ UID'}
                </button>
              </div>

              {/* Switch Workspace Form */}
              <form onSubmit={handleJoinSubmit} className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={joinWorkspaceInput}
                  onChange={(e) => setJoinWorkspaceInput(e.target.value)}
                  placeholder="ໃສ່ Workspace ID ເພື່ອລີ້ງກັບເຄື່ອງຫຼັກ..."
                  className="flex-1 min-w-0 px-3 py-2 min-h-[38px] text-xs font-num bg-white border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
                <button
                  type="submit"
                  className="btn-tactile min-h-[38px] px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-xs font-medium rounded-lg inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                  <span>ເຊື່ອມຕໍ່</span>
                </button>
              </form>
            </div>

            {/* Grant Staff Device Access */}
            <form
              onSubmit={handleAddMemberSubmit}
              className="bg-zinc-50 border border-zinc-200/80 rounded-xl p-4 space-y-3"
            >
              <div className="text-xs font-semibold text-zinc-800">
                ເພີ່ມສິດພະນັກງານຄົນອື່ນເຂົ້າຮ່ວມ Workspace (Multi-User)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={memberUidInput}
                  onChange={(e) => setMemberUidInput(e.target.value)}
                  placeholder="Google UID ຂອງພະນັກງານ..."
                  className="px-3 py-2 min-h-[38px] text-xs font-num bg-white border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
                <input
                  type="text"
                  value={memberNameInput}
                  onChange={(e) => setMemberNameInput(e.target.value)}
                  placeholder="ຊື່ພະນັກງານ..."
                  className="px-3 py-2 min-h-[38px] text-xs bg-white border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={memberRoleInput}
                  onChange={(e) => setMemberRoleInput(e.target.value as 'officer' | 'manager')}
                  className="px-3 py-2 min-h-[38px] text-xs bg-white border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-600"
                >
                  <option value="officer">ພະນັກງານພາກສະໜາມ</option>
                  <option value="manager">ຜູ້ຈັດການສາຂາ</option>
                </select>
                <button
                  type="submit"
                  className="btn-tactile flex-1 min-h-[38px] px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                  <span>ເພີ່ມສິດເຂົ້າເຖິງ</span>
                </button>
              </div>
              {memberStatusMsg && (
                <p className="text-xs text-emerald-700 font-medium">{memberStatusMsg}</p>
              )}
            </form>
          </div>
        )}
      </section>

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
              className={`btn-tactile min-h-[42px] px-3.5 py-2 text-xs font-medium rounded-xl border whitespace-nowrap cursor-pointer ${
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
              className="btn-tactile min-h-[42px] px-4 py-2 text-xs font-medium rounded-xl bg-zinc-900 hover:bg-zinc-800 disabled:bg-zinc-200 disabled:text-zinc-500 text-amber-50 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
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
                    {formatLAK(item.amount)}
                  </span>
                  <span className="text-amber-700 font-medium">ລໍຖ້າຊິ້ງ</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Admin / Branch Manager Only: Clear / Reset System Data */}
      {currentOfficer.roleCode === 'manager' && (
        <section className="bg-white border border-red-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-50 text-red-700 border border-red-200/80 flex items-center justify-center shrink-0">
              <Trash2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-zinc-900">
                ການຈັດການ ແລະ ລ້າງຂໍ້ມູນລະບົບ (ຜູ້ຈັດການສາຂາ / Admin)
              </h2>
              <p className="text-xs text-zinc-600 mt-0.5">
                ລ້າງສະເພາະຂໍ້ມູນຕົວຢ່າງ ຫຼື ລ້າງສັນຍາ ແລະ ປະຫວັດທັງໝົດ ພ້ອມກັນທັງໃນເຄື່ອງ ແລະ ຖານຂໍ້ມູນ Cloud (ຕ້ອງຢືນຢັນຄຳ ແລະ PIN)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenResetModal}
            disabled={isCloudBusy}
            className="btn-tactile min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>ລ້າງຂໍ້ມູນ</span>
          </button>
        </section>
      )}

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
              placeholder="ຄົ້ນຫາຊື່ພະນັກງານ, ລູກຄ້າ, ລະຫັດສັນຍາ..."
              className="w-full pl-9 pr-3 py-2 min-h-[42px] text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-xl overflow-x-auto">
            {(
              [
                ['ALL', 'ທັງໝົດ'],
                ['COLLECT_PAYMENT', 'ຮັບຊຳລະ'],
                ['EARLY_PAYOFF', 'ປິດບັນຊີ'],
                ['CREATE_LOAN', 'ສ້າງສັນຍາ'],
                ['APPROVE_LOAN', 'ອະນຸມັດ'],
                ['OFFLINE_SYNC', 'ຊິ້ງອອບລາຍ'],
                ['RESET_DATA', 'ລ້າງຂໍ້ມູນ'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActionFilter(key)}
                className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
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

              <div className="sm:text-right shrink-0">
                {typeof entry.amount === 'number' && (
                  <div className="font-num font-semibold text-sm text-zinc-900">
                    {formatLAK(entry.amount)}
                  </div>
                )}
                <div className="font-num text-xs text-zinc-500 mt-0.5">
                  {formatDateTimeLao(entry.timestamp)}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
