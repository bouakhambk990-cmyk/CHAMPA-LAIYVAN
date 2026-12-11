import { AlertTriangle, X } from 'lucide-react';

interface SimpleConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning';
  onCancel: () => void;
  onConfirm: () => void;
}

export function SimpleConfirmModal({
  isOpen,
  title,
  message,
  confirmLabel = 'ຕົກລົງ',
  cancelLabel = 'ຍົກເລີກ',
  tone = 'danger',
  onCancel,
  onConfirm,
}: SimpleConfirmModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/40 backdrop-blur-sm p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="simple-confirm-title"
    >
      <div className="w-[95vw] sm:w-full sm:max-w-md bg-white/88 backdrop-blur-2xl rounded-3xl border border-white/90 p-4 sm:p-6 space-y-5 max-h-[88vh] overflow-y-auto overscroll-contain shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                tone === 'danger'
                  ? 'bg-red-50/90 text-[#DC2626] border border-red-200/80'
                  : 'bg-amber-50/90 text-[#B45309] border border-amber-200/80'
              }`}
            >
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="simple-confirm-title" className="text-base font-bold text-[#18181B]">
                {title}
              </h2>
              <p className="text-sm text-[#4B5563] mt-1 leading-relaxed break-words">{message}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="ປິດ"
            className="btn-tactile min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-white/80 border border-white/90 text-[#4B5563] hover:text-[#18181B] hover:bg-white cursor-pointer shrink-0 shadow-xs"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="btn-tactile min-h-[44px] px-5 py-2 text-sm font-medium text-[#18181B] bg-white/80 border border-white/90 hover:bg-white rounded-full cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`btn-tactile min-h-[44px] px-5 py-2 text-sm font-semibold rounded-full cursor-pointer shadow-sm ${
              tone === 'danger'
                ? 'bg-red-600 hover:bg-red-700 text-white'
                : 'bg-[#18181B] hover:bg-[#27272A] text-white'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
