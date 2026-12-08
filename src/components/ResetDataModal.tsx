import { AlertTriangle, Database, Lock, ShieldAlert, Trash2, X } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { ResetDataScope, StaffOfficer } from '../types/loan';

const CONFIRM_PHRASE = 'ຢືນຢັນລ້າງຂໍ້ມູນ';

interface ResetDataModalProps {
  isOpen: boolean;
  officer: StaffOfficer;
  sampleLoansCount: number;
  totalLoansCount: number;
  totalAuditCount: number;
  isCloudConnected: boolean;
  isOfflineMode: boolean;
  onClose: () => void;
  onProceedToPin: (scope: ResetDataScope) => void;
}

export function ResetDataModal({
  isOpen,
  officer,
  sampleLoansCount,
  totalLoansCount,
  totalAuditCount,
  isCloudConnected,
  isOfflineMode,
  onClose,
  onProceedToPin,
}: ResetDataModalProps) {
  const [scope, setScope] = useState<ResetDataScope>('sample');
  const [confirmText, setConfirmText] = useState('');

  useEffect(() => {
    if (isOpen) {
      setScope('sample');
      setConfirmText('');
    }
  }, [isOpen]);

  if (!isOpen || officer.roleCode !== 'manager') return null;

  const isPhraseMatched = confirmText.trim() === CONFIRM_PHRASE;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!isPhraseMatched) return;
    onProceedToPin(scope);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-zinc-200 p-5 sm:p-6 space-y-5 max-h-[92vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-50 text-red-700 border border-red-200 flex items-center justify-center shrink-0">
              <Trash2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="reset-modal-title" className="text-base sm:text-lg font-bold text-zinc-900">
                ລ້າງຂໍ້ມູນລະບົບ (Clear / Reset Data)
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                ສະເພາະຜູ້ຈັດການສາຂາ: {officer.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ປິດໜ້າຕ່າງລ້າງຂໍ້ມູນ"
            className="btn-tactile w-10 h-10 flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-800 hover:bg-zinc-100 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scope Options */}
        <div className="space-y-2.5">
          <div className="text-xs font-semibold text-zinc-800">
            1. ເລືອກຂອບເຂດການລ້າງຂໍ້ມູນ:
          </div>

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
                  ລຶບສະເພາະສັນຍາຕົວຢ່າງ (<span className="font-num font-semibold">{sampleLoansCount}</span> ສັນຍາ)
                  ແລະ ປະຫວັດທົດລອງເບື້ອງຕົ້ນອອກ — ຮັກສາສັນຍາລູກຄ້າຈິງທີ່ສ້າງເອງໄວ້ຄືເກົ່າ
                </p>
              </div>
            </div>
          </label>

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
                  ລ້າງຂໍ້ມູນສັນຍາ ແລະ ປະຫວັດການຊຳລະທັງໝົດ
                </div>
                <p className="text-xs text-red-700/90 leading-relaxed">
                  ລຶບສັນຍາສິນເຊື່ອທັງໝົດ (<span className="font-num font-semibold">{totalLoansCount}</span> ສັນຍາ),
                  ຕາຕະລາງຜ່ອນຊຳລະ, ຄິວອອບລາຍ ແລະ ປະຫວັດເກົ່າ (<span className="font-num font-semibold">{totalAuditCount}</span> ລາຍການ)
                  ເພື່ອເລີ່ມຕົ້ນລະບົບໃໝ່
                </p>
              </div>
            </div>
          </label>
        </div>

        {/* Sync & Audit Notice */}
        <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-3.5 space-y-2 text-xs text-zinc-700">
          <div className="flex items-center gap-2 font-semibold text-zinc-900">
            <Database className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
            <span>
              ຂອບເຂດການຊິ້ງ:{' '}
              {isCloudConnected
                ? isOfflineMode
                  ? 'Local Storage ທັນທີ + ຄິວລ້າງ Cloud Firestore ເມື່ອກັບມາອອນລາຍ'
                  : 'Local Storage ແລະ Cloud Firestore ພ້ອມກັນ'
                : 'ຖານຂໍ້ມູນໃນເຄື່ອງ (Local Storage)'}
            </span>
          </div>
          <div className="flex items-start gap-2 text-zinc-600">
            <ShieldAlert className="w-4 h-4 text-zinc-500 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              ການລ້າງຂໍ້ມູນບໍ່ສາມາດກູ້ຄືນໄດ້ ແລະ ຈະຖືກບັນທຶກວັນທີ, ເວລາ ແລະ ຊື່ຜູ້ດຳເນີນການລົງໃນ Audit Trail ທຸກຄັ້ງ
            </span>
          </div>
        </div>

        {/* Confirmation Phrase Input */}
        <div className="space-y-2">
          <label htmlFor="reset-confirm-phrase" className="block text-xs font-semibold text-zinc-800">
            2. ພິມຄຳວ່າ{' '}
            <span className="font-bold text-red-700 select-all">"{CONFIRM_PHRASE}"</span>{' '}
            ເພື່ອຢືນຢັນ:
          </label>
          <input
            id="reset-confirm-phrase"
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={CONFIRM_PHRASE}
            autoComplete="off"
            className="w-full px-3.5 py-2.5 min-h-[44px] text-sm bg-white border border-zinc-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-600"
          />
          {confirmText.length > 0 && !isPhraseMatched && (
            <p className="text-xs text-red-600 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>ກະລຸນາພິມໃຫ້ຖືກຕ້ອງຕາມຄຳຢືນຢັນ: {CONFIRM_PHRASE}</span>
            </p>
          )}
        </div>

        {/* Actions */}
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile min-h-[44px] px-4 py-2 text-sm font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-xl cursor-pointer"
          >
            ຍົກເລີກ
          </button>
          <button
            type="submit"
            disabled={!isPhraseMatched}
            className="btn-tactile min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:bg-zinc-200 disabled:text-zinc-500 rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
          >
            <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>ດຳເນີນການຕໍ່ (ຢືນຢັນ PIN ຜູ້ຈັດການ)</span>
          </button>
        </div>
      </form>
    </div>
  );
}
