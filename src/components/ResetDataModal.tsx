import { Database, Trash2, X } from 'lucide-react';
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
}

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
}: ResetDataModalProps) {
  const [scope, setScope] = useState<ResetDataScope>(defaultScope);

  useEffect(() => {
    if (isOpen) {
      setScope(defaultScope);
    }
  }, [isOpen, defaultScope]);

  if (!isOpen || officer.roleCode !== 'manager') return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-modal-title"
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-zinc-200 p-5 sm:p-6 space-y-5 max-h-[92vh] overflow-y-auto shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-50 text-red-700 border border-red-200 flex items-center justify-center shrink-0">
              <Trash2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="reset-modal-title" className="text-base sm:text-lg font-bold text-zinc-900">
                ຢືນຢັນການລ້າງຂໍ້ມູນລະບົບ
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                ຜູ້ດຳເນີນການ: {officer.name} ({officer.role})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ປິດ"
            className="btn-tactile w-10 h-10 flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-800 hover:bg-zinc-100 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scope Options */}
        <div className="space-y-2.5">
          <div className="text-xs font-semibold text-zinc-800">ເລືອກຮູບແບບການລ້າງຂໍ້ມູນ:</div>

          <label
            className={`block p-3.5 rounded-xl border cursor-pointer transition-colors ${
              scope === 'all'
                ? 'bg-red-50/80 border-red-400 ring-1 ring-red-400'
                : 'bg-zinc-50 border-zinc-200 hover:bg-zinc-100/70'
            }`}
          >
            <div className="flex items-start gap-3">
              <input
                type="radio"
                name="reset-scope"
                value="all"
                checked={scope === 'all'}
                onChange={() => setScope('all')}
                className="mt-1 accent-red-700"
              />
              <div className="space-y-1">
                <div className="text-sm font-semibold text-red-900">
                  ລ້າງຂໍ້ມູນທັງໝົດ ແລະ ເລີ່ມຕົ້ນໃໝ່
                </div>
                <p className="text-xs text-red-700/90 leading-relaxed">
                  ລຶບສັນຍາສິນເຊື່ອທັງໝົດ (<span className="font-num font-semibold">{totalLoansCount}</span> ສັນຍາ),
                  ຕາຕະລາງຜ່ອນຊຳລະ ແລະ ປະຫວັດການຊຳລະ (<span className="font-num font-semibold">{totalAuditCount}</span> ລາຍການ)
                </p>
              </div>
            </div>
          </label>

          <label
            className={`block p-3.5 rounded-xl border cursor-pointer transition-colors ${
              scope === 'sample'
                ? 'bg-amber-50/70 border-amber-400 ring-1 ring-amber-400'
                : 'bg-zinc-50 border-zinc-200 hover:bg-zinc-100/70'
            }`}
          >
            <div className="flex items-start gap-3">
              <input
                type="radio"
                name="reset-scope"
                value="sample"
                checked={scope === 'sample'}
                onChange={() => setScope('sample')}
                className="mt-1 accent-amber-700"
              />
              <div className="space-y-1">
                <div className="text-sm font-semibold text-zinc-900">
                  ລ້າງສະເພາະຂໍ້ມູນທົດລອງ/ຕົວຢ່າງ
                </div>
                <p className="text-xs text-zinc-600 leading-relaxed">
                  ລຶບສະເພາະສັນຍາຕົວຢ່າງ (<span className="font-num font-semibold">{sampleLoansCount}</span> ສັນຍາ) — ຮັກສາສັນຍາລູກຄ້າຈິງໄວ້ຄືເກົ່າ
                </p>
              </div>
            </div>
          </label>
        </div>

        {/* Sync Info */}
        <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-3 flex items-center gap-2 text-xs text-zinc-700">
          <Database className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
          <span>
            ອັບເດດທັນທີ:{' '}
            {isCloudConnected
              ? isOfflineMode
                ? 'ໃນເຄື່ອງທັນທີ + ຊິ້ງຂຶ້ນ Cloud ເມື່ອອອນລາຍ'
                : 'ທັງໃນເຄື່ອງ (Local Storage) ແລະ Cloud Firestore ພ້ອມກັນ'
              : 'ຖານຂໍ້ມູນໃນເຄື່ອງ (Local Storage)'}
          </span>
        </div>

        {/* Simple OK / Cancel */}
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile min-h-[44px] px-4 py-2 text-sm font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-xl cursor-pointer"
          >
            ຍົກເລີກ
          </button>
          <button
            type="button"
            onClick={() => onConfirmReset(scope)}
            className="btn-tactile min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>ຕົກລົງລ້າງຂໍ້ມູນ</span>
          </button>
        </div>
      </div>
    </div>
  );
}
