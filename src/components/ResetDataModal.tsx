import { AlertTriangle, Database, Lock, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ResetDataScope, StaffOfficer } from '../types/loan';

interface ResetDataModalProps {
  isOpen: boolean;
  defaultScope?: ResetDataScope;
  officer: StaffOfficer;
  sampleLoansCount: number;
  totalLoansCount: number;
  totalAuditCount: number;
  isCloudConnected: boolean;
  isOfflineMode: boolean;
  onClose: () => void;
  onConfirmReset: (scope: ResetDataScope) => void;
  onRequestPinReset?: (scope: ResetDataScope) => void;
}

const CONFIRM_KEYWORD = 'ຢືນຢັນ';

export function ResetDataModal({
  isOpen,
  defaultScope = 'all',
  officer,
  sampleLoansCount,
  totalLoansCount,
  totalAuditCount,
  isCloudConnected,
  isOfflineMode,
  onClose,
  onConfirmReset,
  onRequestPinReset,
}: ResetDataModalProps) {
  const [scope, setScope] = useState<ResetDataScope>(defaultScope);
  const [confirmInput, setConfirmInput] = useState('');

  useEffect(() => {
    if (isOpen) {
      setScope(defaultScope);
      setConfirmInput('');
    }
  }, [isOpen, defaultScope]);

  if (!isOpen || officer.roleCode !== 'manager') return null;

  const isKeywordMatched = confirmInput.trim() === CONFIRM_KEYWORD;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/40 backdrop-blur-sm p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-modal-title"
    >
      <div className="w-[95vw] sm:w-full sm:max-w-lg bg-white/88 backdrop-blur-2xl rounded-3xl border border-white/90 p-4 sm:p-6 space-y-5 max-h-[88vh] overflow-y-auto overscroll-contain shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-red-50/90 text-[#DC2626] border border-red-200/80 flex items-center justify-center shrink-0">
              <Trash2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="reset-modal-title" className="text-base sm:text-lg font-bold text-[#18181B]">
                ຢືນຢັນການລ້າງຂໍ້ມູນລະບົບ
              </h2>
              <p className="text-xs text-[#4B5563] mt-0.5 break-words">
                ຜູ້ດຳເນີນການ: {officer.name} ({officer.role})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ປິດ"
            className="btn-tactile min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-white/80 border border-white/90 text-[#4B5563] hover:text-[#18181B] hover:bg-white cursor-pointer shrink-0 shadow-xs"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scope Options */}
        <div className="space-y-2.5">
          <div className="text-xs font-semibold text-[#18181B]">ເລືອກຮູບແບບການລ້າງຂໍ້ມູນ:</div>

          <label
            className={`block p-3.5 rounded-2xl border cursor-pointer transition-colors ${
              scope === 'all'
                ? 'bg-red-50/90 border-red-400 ring-1 ring-red-400/30'
                : 'bg-white/55 border-white/85 hover:bg-white/80'
            }`}
          >
            <div className="flex items-start gap-3">
              <input
                type="radio"
                name="reset-scope"
                value="all"
                checked={scope === 'all'}
                onChange={() => setScope('all')}
                className="mt-1 accent-red-600"
              />
              <div className="space-y-1">
                <div className="text-sm font-semibold text-[#DC2626]">
                  ລ້າງຂໍ້ມູນທັງໝົດ ແລະ ເລີ່ມຕົ້ນໃໝ່
                </div>
                <p className="text-xs text-[#DC2626]/85 leading-relaxed">
                  ລຶບສັນຍາທັງໝົດ (<span className="font-num font-semibold">{totalLoansCount}</span> ສັນຍາ),
                  ຕາຕະລາງ ແລະ ປະຫວັດ (<span className="font-num font-semibold">{totalAuditCount}</span> ລາຍການ)
                </p>
              </div>
            </div>
          </label>

          <label
            className={`block p-3.5 rounded-2xl border cursor-pointer transition-colors ${
              scope === 'sample'
                ? 'bg-amber-50/90 border-amber-400 ring-1 ring-amber-400/30'
                : 'bg-white/55 border-white/85 hover:bg-white/80'
            }`}
          >
            <div className="flex items-start gap-3">
              <input
                type="radio"
                name="reset-scope"
                value="sample"
                checked={scope === 'sample'}
                onChange={() => setScope('sample')}
                className="mt-1 accent-[#D97706]"
              />
              <div className="space-y-1">
                <div className="text-sm font-semibold text-[#18181B]">
                  ລ້າງສະເພາະຂໍ້ມູນທົດລອງ/ຕົວຢ່າງ
                </div>
                <p className="text-xs text-[#4B5563] leading-relaxed">
                  ລຶບສະເພາະສັນຍາຕົວຢ່າງ (<span className="font-num font-semibold">{sampleLoansCount}</span> ສັນຍາ) — ຮັກສາສັນຍາລູກຄ້າຈິງໄວ້
                </p>
              </div>
            </div>
          </label>
        </div>

        {/* Warning + Sync Info */}
        <div className="rounded-2xl bg-red-50/90 border border-red-200/80 p-3 flex items-start gap-2 text-xs text-[#DC2626] font-semibold">
          <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" aria-hidden="true" />
          <span>ການລຶບນີ້ບໍ່ສາມາດກູ້ຄືນໄດ້</span>
        </div>

        <div className="rounded-2xl bg-white/55 border border-white/85 p-3 flex items-center gap-2 text-xs text-[#4B5563]">
          <Database className="w-4 h-4 text-[#B45309] shrink-0" aria-hidden="true" />
          <span>
            ອັບເດດທັນທີ:{' '}
            {isCloudConnected
              ? isOfflineMode
                ? 'ໃນເຄື່ອງທັນທີ + ຊິ້ງຂຶ້ນ Cloud ເມື່ອອອນລາຍ'
                : 'ທັງໃນເຄື່ອງ ແລະ Cloud Firestore ພ້ອມກັນ'
              : 'ຖານຂໍ້ມູນໃນເຄື່ອງ'}
          </span>
        </div>

        {/* Keyword or PIN verification */}
        <div className="space-y-2.5">
          <label htmlFor="reset-confirm-input" className="block text-xs font-semibold text-[#18181B]">
            ພິມຄຳວ່າ <span className="text-[#DC2626] font-bold">"{CONFIRM_KEYWORD}"</span> ເພື່ອຢືນຢັນ:
          </label>
          <input
            id="reset-confirm-input"
            type="text"
            value={confirmInput}
            onChange={(e) => setConfirmInput(e.target.value)}
            placeholder={`ພິມຄຳວ່າ ${CONFIRM_KEYWORD} ທີ່ນີ້...`}
            autoComplete="off"
            className="w-full px-3.5 py-2.5 min-h-[44px] text-sm text-[#18181B] bg-white/85 border border-white/90 rounded-2xl placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-red-600 shadow-2xs"
          />
          {onRequestPinReset && (
            <button
              type="button"
              onClick={() => onRequestPinReset(scope)}
              className="btn-tactile w-full min-h-[44px] px-4 py-2 text-xs font-medium text-[#B45309] bg-amber-50/90 hover:bg-amber-100/90 border border-amber-200/80 rounded-full inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 text-[#B45309] shrink-0" aria-hidden="true" />
              <span>ຫຼື ຢືນຢັນດ້ວຍລະຫັດ PIN / ລາຍນິ້ວມື</span>
            </button>
          )}
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile min-h-[44px] px-5 py-2 text-sm font-medium text-[#18181B] bg-white/80 border border-white/90 hover:bg-white rounded-full cursor-pointer"
          >
            ຍົກເລີກ
          </button>
          <button
            type="button"
            onClick={() => onConfirmReset(scope)}
            disabled={!isKeywordMatched}
            className="btn-tactile min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:bg-zinc-200/80 disabled:text-[#6B7280] rounded-full inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed shadow-sm"
          >
            <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>ຢືນຢັນການລຶບ</span>
          </button>
        </div>
      </div>
    </div>
  );
}
