import { AlertTriangle, ArrowRight, Landmark, ShieldCheck, X } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { CurrencyCode } from '../types/loan';
import {
  CURRENCY_CONFIG,
  formatCurrency,
  formatMoneyInputText,
  parseMoneyInputText,
} from '../utils/loanMath';
import { TactileIconBadge } from './TactileIconBadge';

interface CapitalEditModalProps {
  isOpen: boolean;
  currency: CurrencyCode;
  currentCapital: number;
  onClose: () => void;
  onConfirmSave: (params: {
    currency: CurrencyCode;
    newCapital: number;
    note?: string;
  }) => Promise<void> | void;
}

export function CapitalEditModal({
  isOpen,
  currency,
  currentCapital,
  onClose,
  onConfirmSave,
}: CapitalEditModalProps) {
  const [amountInput, setAmountInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [step, setStep] = useState<'edit' | 'confirm'>('edit');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const currencyMeta = CURRENCY_CONFIG[currency];

  useEffect(() => {
    if (!isOpen) return;
    setAmountInput(
      currentCapital > 0 ? formatMoneyInputText(String(currentCapital), false) : ''
    );
    setNoteInput('');
    setStep('edit');
    setFormError(null);
    setIsSaving(false);
  }, [isOpen, currentCapital, currency]);

  if (!isOpen) return null;

  const parsedNewAmount = parseMoneyInputText(amountInput, false);
  const diff = parsedNewAmount - currentCapital;

  const handleProceedConfirm = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (amountInput.trim() === '') {
      setFormError('ກະລຸນາປ້ອນຍອດເງິນທຶນຕັ້ງຕົ້ນ');
      return;
    }
    if (parsedNewAmount < 0) {
      setFormError('ຍອດເງິນທຶນຕ້ອງບໍ່ຕິດລົບ');
      return;
    }
    setStep('confirm');
  };

  const handleFinalConfirm = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      await onConfirmSave({
        currency,
        newCapital: parsedNewAmount,
        note: noteInput.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
      setStep('edit');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/55 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="capital-modal-title"
    >
      <div className="glass-surface w-full max-w-md rounded-3xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-900/8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <TactileIconBadge
              icon={step === 'confirm' ? AlertTriangle : Landmark}
              tone={step === 'confirm' ? 'amber' : 'blue'}
              size="sm"
            />
            <div className="min-w-0">
              <h2 id="capital-modal-title" className="text-base font-bold text-zinc-900 truncate">
                {step === 'edit'
                  ? 'ແກ້ໄຂຍອດເງິນທຶນຕັ້ງຕົ້ນ'
                  : 'ຢືນຢັນການປ່ຽນແປງເງິນທຶນ'}
              </h2>
              <p className="text-[11px] text-zinc-500">
                ສະກຸນເງິນ: {currencyMeta.label} ({currency})
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="ປິດ"
            className="btn-tactile min-w-[40px] min-h-[40px] rounded-full bg-white/75 hover:bg-white border border-white/90 flex items-center justify-center text-zinc-600 cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {step === 'edit' ? (
          <form onSubmit={handleProceedConfirm} className="p-5 space-y-4">
            <div className="p-3.5 rounded-2xl bg-white/60 border border-white/85 flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-zinc-600">ເງິນທຶນຕັ້ງຕົ້ນປັດຈຸບັນ</span>
              <span className="text-sm font-bold font-num tabular-nums text-zinc-900">
                {formatCurrency(currentCapital, currency)}
              </span>
            </div>

            <div>
              <label
                htmlFor="initial-capital-input"
                className="block text-xs font-semibold text-zinc-800 mb-1.5"
              >
                ຍອດເງິນທຶນຕັ້ງຕົ້ນໃໝ່ ({currencyMeta.unitName})
              </label>
              <input
                id="initial-capital-input"
                type="text"
                inputMode="numeric"
                autoFocus
                value={amountInput}
                onChange={(e) => {
                  setFormError(null);
                  setAmountInput(formatMoneyInputText(e.target.value, false));
                }}
                placeholder={`ປ້ອນຍອດເງິນ (${currencyMeta.unitName})`}
                className="w-full px-4 py-2.5 min-h-[46px] text-base font-num font-bold tabular-nums bg-white/80 border border-white/95 rounded-2xl placeholder:text-zinc-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white shadow-2xs"
              />
            </div>

            <div>
              <label
                htmlFor="capital-note-input"
                className="block text-xs font-medium text-zinc-700 mb-1.5"
              >
                ໝາຍເຫດການປັບປຸງ (ຖ້າມີ)
              </label>
              <input
                id="capital-note-input"
                type="text"
                maxLength={120}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="ເຊັ່ນ: ເພີ່ມທຶນໝູນວຽນປະຈຳເດືອນ"
                className="w-full px-3.5 py-2 min-h-[44px] text-sm bg-white/75 border border-white/90 rounded-2xl placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white shadow-2xs"
              />
            </div>

            {formError && (
              <p className="text-xs font-medium text-red-700 bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2">
                {formError}
              </p>
            )}

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="btn-tactile flex-1 min-h-[44px] px-4 py-2 text-xs font-semibold text-zinc-700 bg-white/75 hover:bg-white border border-white/90 rounded-full cursor-pointer"
              >
                ຍົກເລີກ
              </button>
              <button
                type="submit"
                className="btn-tactile flex-1 min-h-[44px] px-4 py-2 text-xs font-semibold text-amber-50 bg-zinc-900 hover:bg-zinc-800 rounded-full inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
              >
                <span>ບັນທຶກການປ່ຽນແປງ</span>
                <ArrowRight className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
              </button>
            </div>
          </form>
        ) : (
          <div className="p-5 space-y-4">
            {/* Old vs New Comparison Box */}
            <div className="rounded-2xl bg-white/65 border border-white/90 p-4 space-y-3 shadow-inner">
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="text-zinc-500">ຍອດເງິນທຶນເກົ່າ</span>
                <span className="font-num tabular-nums font-semibold text-zinc-700">
                  {formatCurrency(currentCapital, currency)}
                </span>
              </div>

              <div className="border-t border-dashed border-zinc-300/70" />

              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="font-semibold text-zinc-900">ຍອດເງິນທຶນໃໝ່</span>
                <span className="font-num tabular-nums font-bold text-blue-900 text-base">
                  {formatCurrency(parsedNewAmount, currency)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 text-xs pt-1 border-t border-zinc-200/70">
                <span className="text-zinc-500">ສ່ວນຕ່າງ</span>
                <span
                  className={`font-num tabular-nums font-bold ${
                    diff > 0
                      ? 'text-emerald-700'
                      : diff < 0
                        ? 'text-red-700'
                        : 'text-zinc-600'
                  }`}
                >
                  {diff > 0
                    ? `+${formatCurrency(diff, currency)}`
                    : diff < 0
                      ? `-${formatCurrency(Math.abs(diff), currency)}`
                      : formatCurrency(0, currency)}
                </span>
              </div>

              {noteInput.trim() && (
                <div className="text-[11px] text-zinc-600 pt-1 border-t border-zinc-200/60">
                  ໝາຍເຫດ: <span className="font-medium text-zinc-800">{noteInput.trim()}</span>
                </div>
              )}
            </div>

            <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-amber-500/12 border border-amber-500/25 text-xs text-amber-950">
              <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="leading-relaxed">
                ການແກ້ໄຂຍອດເງິນທຶນຕັ້ງຕົ້ນຈະມີຜົນຕໍ່ການກວດທຽບຍອດບັນຊີ ແລະ ຈະຖືກບັນທຶກໄວ້ໃນປະຫວັດກວດທານ (Audit Log) ທຸກຄັ້ງ.
              </p>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setStep('edit')}
                disabled={isSaving}
                className="btn-tactile flex-1 min-h-[44px] px-4 py-2 text-xs font-semibold text-zinc-700 bg-white/75 hover:bg-white border border-white/90 rounded-full cursor-pointer disabled:opacity-50"
              >
                ກັບຄືນແກ້ໄຂ
              </button>
              <button
                type="button"
                onClick={handleFinalConfirm}
                disabled={isSaving}
                className="btn-tactile flex-1 min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-full cursor-pointer disabled:opacity-60 shadow-sm"
              >
                {isSaving ? 'ກຳລັງບັນທຶກ...' : 'ຢືນຢັນການແກ້ໄຂ'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
