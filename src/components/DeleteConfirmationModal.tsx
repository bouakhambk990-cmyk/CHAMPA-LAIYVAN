import { AlertCircle, AlertTriangle, Archive, Loader2, Lock, ShieldAlert, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';

export interface DeleteConfirmationTarget {
  title: string;
  itemCode?: string;
  itemName: string;
  itemAmountText?: string;
  description: string;
  warningText?: string;
  confirmButtonLabel?: string;
  isSoftDelete?: boolean;
  onConfirm: (verifiedMethod: 'PIN' | 'BIOMETRIC' | 'SYSTEM') => void | Promise<void>;
  secondaryAction?: {
    label: string;
    onConfirm: (verifiedMethod: 'PIN' | 'BIOMETRIC' | 'SYSTEM') => void | Promise<void>;
  };
}

interface DeleteConfirmationModalProps {
  target: DeleteConfirmationTarget | null;
  isAdminManager: boolean;
  onCancel: () => void;
  onRequestPinVerification: () => void;
}

export function DeleteConfirmationModal({
  target,
  isAdminManager,
  onCancel,
  onRequestPinVerification,
}: DeleteConfirmationModalProps) {
  const [busyMode, setBusyMode] = useState<'primary' | 'secondary' | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (target) {
      setBusyMode(null);
      setErrorMessage(null);
    }
  }, [target]);

  if (!target || !isAdminManager) return null;

  const busy = busyMode !== null;
  const warningMessage =
    target.warningText ??
    (target.isSoftDelete
      ? 'ສັນຍານີ້ຈະຖືກຍ້າຍໄປເກັບໄວ້ໃນຖັງຂີ້ເຫຍື້ອເປັນເວລາ 30 ມື້ (ຫຼັງຄົບ 30 ມື້ຈະຖືກລຶບຖາວອນ ແລະ ການລຶບຖາວອນນີ້ບໍ່ສາມາດກູ້ຄືນໄດ້).'
      : 'ການລຶບນີ້ຈະລຶບຂໍ້ມູນສັນຍາ ລວມທັງປະຫວັດການຊຳລະ ແລະ ຕາຕະລາງຜ່ອນຊຳລະທີ່ກ່ຽວຂ້ອງອອກຢ່າງຖາວອນ ບໍ່ສາມາດກູ້ຄືນໄດ້.');

  const handleConfirmClick = async () => {
    if (busy) return;
    setErrorMessage(null);
    setBusyMode('primary');
    try {
      await target.onConfirm('SYSTEM');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyMode(null);
    }
  };

  const handleSecondaryClick = async () => {
    if (busy || !target.secondaryAction) return;
    setErrorMessage(null);
    setBusyMode('secondary');
    try {
      await target.secondaryAction.onConfirm('SYSTEM');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyMode(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/40 backdrop-blur-sm p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-confirm-title"
    >
      <div className="w-[95vw] sm:w-full sm:max-w-md bg-white/90 backdrop-blur-2xl rounded-3xl border border-white/95 shadow-2xl max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-4 border-b border-zinc-200/70 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-red-50/90 text-[#DC2626] border border-red-200/80 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="delete-confirm-title" className="text-base font-bold text-[#18181B]">
                {target.title}
              </h2>
              <p className="text-xs text-[#4B5563] mt-1 leading-relaxed break-words">
                {target.description}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="ປິດໜ້າຕ່າງຢືນຢັນ"
            className="btn-tactile min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-white/80 border border-white/90 text-[#4B5563] hover:text-[#18181B] hover:bg-white disabled:opacity-50 cursor-pointer shrink-0 shadow-xs"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Details & Warnings */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
          {/* Target Item Details */}
          <div className="rounded-2xl bg-white/65 border border-white/90 p-3.5 space-y-1.5 text-xs shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#4B5563]">ລາຍການທີ່ຈະລຶບ</span>
              {target.itemCode && (
                <span className="font-num font-semibold text-[#B45309]">{target.itemCode}</span>
              )}
            </div>
            <div className="text-sm font-bold text-[#18181B]">{target.itemName}</div>
            {target.itemAmountText && (
              <div className="font-num font-semibold text-[#18181B] tabular-nums">
                ຈຳນວນເງິນ: {target.itemAmountText}
              </div>
            )}
          </div>

          {/* Warning Notice */}
          <div className="rounded-2xl bg-red-50/90 border border-red-200/80 p-3.5 flex items-start gap-2.5 text-xs text-[#DC2626]">
            <ShieldAlert className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="leading-relaxed font-semibold">{warningMessage}</div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-2xl bg-red-100/90 border border-red-300 p-3.5 flex items-start gap-2.5 text-xs text-[#B91C1C]"
            >
              <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="leading-relaxed font-semibold break-words min-w-0">
                {errorMessage}
              </div>
            </div>
          )}

          {/* Secondary / Optional PIN verification */}
          <div className="space-y-2.5">
            {target.secondaryAction && (
              <button
                type="button"
                onClick={handleSecondaryClick}
                disabled={busy}
                className="btn-tactile w-full min-h-[44px] px-4 py-2 text-xs sm:text-sm font-medium text-[#4B5563] bg-white/80 hover:bg-white border border-zinc-200/80 rounded-full inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {busyMode === 'secondary' ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                ) : (
                  <Archive className="w-4 h-4 text-[#6B7280] shrink-0" aria-hidden="true" />
                )}
                <span>
                  {busyMode === 'secondary' ? 'ກຳລັງຍ້າຍ...' : target.secondaryAction.label}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onRequestPinVerification}
              disabled={busy}
              className="btn-tactile w-full min-h-[44px] px-4 py-2 text-xs sm:text-sm font-medium text-[#B45309] bg-amber-50/90 hover:bg-amber-100/90 border border-amber-200/80 rounded-full inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Lock className="w-4 h-4 text-[#B45309] shrink-0" aria-hidden="true" />
              <span>ຢືນຢັນດ້ວຍລະຫັດ PIN / ລາຍນິ້ວມື</span>
            </button>
          </div>
        </div>

        {/* Sticky Footer Actions */}
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-t border-zinc-200/70 bg-white/75 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="btn-tactile min-h-[44px] px-5 py-2 text-sm font-medium text-[#18181B] bg-white/85 border border-zinc-200/90 hover:bg-white rounded-full cursor-pointer disabled:opacity-50"
          >
            ຍົກເລີກ
          </button>
          <button
            type="button"
            onClick={handleConfirmClick}
            disabled={busy}
            className="btn-tactile min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:bg-red-400 rounded-full inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-wait shadow-sm"
          >
            {busyMode === 'primary' ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                <span>ກຳລັງລຶບຂໍ້ມູນ...</span>
              </>
            ) : (
              <>
                <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{target.confirmButtonLabel ?? 'ຢືນຢັນການລຶບ'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
