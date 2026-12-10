import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Pencil,
  RotateCcw,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { CapitalSettings, CurrencyCode, LoanContract } from '../types/loan';
import {
  calculateCapitalReconciliation,
  CURRENCY_CODES,
  CURRENCY_CONFIG,
  formatCurrency,
  formatDateTimeLao,
  formatMoneyInputText,
  parseMoneyInputText,
} from '../utils/loanMath';
import { CapitalEditModal } from './CapitalEditModal';
import { TactileIconBadge } from './TactileIconBadge';

interface CapitalReconciliationPanelProps {
  loans: LoanContract[];
  capitalSettings: CapitalSettings;
  canEditCapital?: boolean;
  selectedCurrency?: CurrencyCode;
  onSelectCurrency?: (currency: CurrencyCode) => void;
  onUpdateCapitalSettings: (params: {
    currency: CurrencyCode;
    newCapital: number;
    note?: string;
  }) => Promise<void> | void;
  onUpdateActualBalance: (
    currency: CurrencyCode,
    actualAmount: number | null
  ) => Promise<void> | void;
  onCloseModal?: () => void;
  isModal?: boolean;
}

export function CapitalReconciliationPanel({
  loans,
  capitalSettings,
  canEditCapital = true,
  selectedCurrency: controlledCurrency,
  onSelectCurrency,
  onUpdateCapitalSettings,
  onUpdateActualBalance,
  onCloseModal,
  isModal = false,
}: CapitalReconciliationPanelProps) {
  const [internalCurrency, setInternalCurrency] = useState<CurrencyCode>(
    controlledCurrency ?? 'LAK'
  );
  const selectedCurrency = controlledCurrency ?? internalCurrency;
  const setSelectedCurrency = (code: CurrencyCode) => {
    setInternalCurrency(code);
    onSelectCurrency?.(code);
  };

  const [isCapitalModalOpen, setIsCapitalModalOpen] = useState(false);
  const [actualInput, setActualInput] = useState('');
  const [isSavingActual, setIsSavingActual] = useState(false);

  const savedActualBalance =
    capitalSettings.actualBalanceByCurrency?.[selectedCurrency];

  useEffect(() => {
    setActualInput(
      typeof savedActualBalance === 'number' && Number.isFinite(savedActualBalance)
        ? formatMoneyInputText(String(savedActualBalance), false)
        : ''
    );
  }, [savedActualBalance, selectedCurrency]);

  const capitalReconciliation = useMemo(
    () =>
      calculateCapitalReconciliation(
        loans,
        capitalSettings.capitalByCurrency,
        capitalSettings.actualBalanceByCurrency,
        selectedCurrency
      ),
    [loans, capitalSettings, selectedCurrency]
  );

  const handleSaveActualCheck = async () => {
    if (isSavingActual) return;
    setIsSavingActual(true);
    try {
      const parsed =
        actualInput.trim() === '' ? null : parseMoneyInputText(actualInput, false);
      await onUpdateActualBalance(selectedCurrency, parsed);
    } finally {
      setIsSavingActual(false);
    }
  };

  return (
    <>
      <section
        aria-label="ກວດສອບຍອດເງິນບັນຊີ (Capital Balance)"
        className={`glass-surface rounded-3xl p-4 sm:p-5 space-y-4 ${
          isModal ? 'shadow-2xl max-h-[90vh] overflow-y-auto' : ''
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <TactileIconBadge icon={Wallet} tone="blue" size="sm" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-zinc-900 truncate">
                ກວດສອບຍອດເງິນບັນຊີ (Capital Balance)
              </h2>
              {capitalSettings.updatedAt && (
                <p className="text-[11px] text-zinc-500 font-num truncate">
                  ອັບເດດທຶນລ່າສຸດ: {formatDateTimeLao(capitalSettings.updatedAt)}
                  {capitalSettings.updatedBy ? ` · ${capitalSettings.updatedBy}` : ''}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 p-1 bg-zinc-900/5 border border-white/80 rounded-full">
              {CURRENCY_CODES.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setSelectedCurrency(code)}
                  className={`px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-full transition-all cursor-pointer whitespace-nowrap ${
                    selectedCurrency === code
                      ? 'bg-zinc-900 text-amber-50 shadow-2xs'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>

            {canEditCapital && (
              <button
                type="button"
                onClick={() => setIsCapitalModalOpen(true)}
                className="btn-tactile min-h-[40px] px-3.5 py-2 text-xs font-semibold text-blue-950 bg-blue-500/12 hover:bg-blue-500/20 border border-blue-500/25 rounded-full inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5 text-blue-700 shrink-0" aria-hidden="true" />
                <span>ແກ້ໄຂທຶນຕັ້ງຕົ້ນ</span>
              </button>
            )}

            {onCloseModal && (
              <button
                type="button"
                onClick={onCloseModal}
                aria-label="ປິດ"
                className="btn-tactile min-w-[40px] min-h-[40px] rounded-full bg-white/75 hover:bg-white border border-white/90 flex items-center justify-center text-zinc-600 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* 4 Cash-Flow Equation Cells */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-2xl bg-white/55 border border-white/65 border-t-white/95 border-l-white/95 shadow-[inset_0_1px_1px_rgba(255,255,255,0.85)] space-y-1">
            <div className="text-[11px] font-medium text-zinc-500">ເງິນທຶນຕັ້ງຕົ້ນ</div>
            <div className="text-base sm:text-lg font-bold font-num tabular-nums text-blue-950 break-words">
              {formatCurrency(capitalReconciliation.initialCapital, selectedCurrency)}
            </div>
            <div className="text-[11px] text-zinc-500">
              {CURRENCY_CONFIG[selectedCurrency].label}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/55 border border-white/65 border-t-white/95 border-l-white/95 shadow-[inset_0_1px_1px_rgba(255,255,255,0.85)] space-y-1">
            <div className="text-[11px] font-medium text-zinc-500">ປ່ອຍກູ້ອອກທັງໝົດ</div>
            <div className="text-base sm:text-lg font-bold font-num tabular-nums text-amber-900 break-words">
              −{formatCurrency(capitalReconciliation.totalDisbursed, selectedCurrency)}
            </div>
            <div className="text-[11px] text-zinc-500 font-num tabular-nums">
              {capitalReconciliation.contractCount} ສັນຍາ (ລວມປິດແລ້ວ)
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/55 border border-white/65 border-t-white/95 border-l-white/95 shadow-[inset_0_1px_1px_rgba(255,255,255,0.85)] space-y-1">
            <div className="text-[11px] font-medium text-zinc-500">ເກັບກັບຄືນມາໄດ້</div>
            <div className="text-base sm:text-lg font-bold font-num tabular-nums text-emerald-800 break-words">
              +{formatCurrency(capitalReconciliation.totalCollected, selectedCurrency)}
            </div>
            <div className="text-[11px] text-zinc-600 font-num tabular-nums break-words">
              ຕົ້ນ {formatCurrency(capitalReconciliation.totalPrincipalCollected, selectedCurrency)} · ດອກ{' '}
              {formatCurrency(capitalReconciliation.totalInterestCollected, selectedCurrency)}
              {capitalReconciliation.totalLateFeeCollected > 0
                ? ` · ປັບ ${formatCurrency(capitalReconciliation.totalLateFeeCollected, selectedCurrency)}`
                : ''}
            </div>
          </div>

          <div
            className={`p-3.5 rounded-2xl border shadow-[inset_0_1px_1px_rgba(255,255,255,0.85)] space-y-1 ${
              capitalReconciliation.expectedBalance < 0
                ? 'bg-red-500/10 border-red-500/25'
                : 'bg-emerald-500/10 border-emerald-500/25'
            }`}
          >
            <div className="text-[11px] font-semibold text-zinc-700">
              ຍອດຄົງເຫຼືອທີ່ຄວນຈະມີ
            </div>
            <div
              className={`text-base sm:text-lg font-bold font-num tabular-nums break-words ${
                capitalReconciliation.expectedBalance < 0 ? 'text-red-800' : 'text-emerald-900'
              }`}
            >
              {capitalReconciliation.expectedBalance < 0 ? '−' : ''}
              {formatCurrency(
                Math.abs(capitalReconciliation.expectedBalance),
                selectedCurrency
              )}
            </div>
            <div className="text-[11px] text-zinc-600">ທຶນຕັ້ງຕົ້ນ − ປ່ອຍກູ້ + ເກັບຄືນ</div>
          </div>
        </div>

        {/* Dashed Reconciliation Check Bar */}
        <div className="pt-3 border-t border-dashed border-zinc-300/75 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {capitalReconciliation.discrepancy !== null ? (
              capitalReconciliation.discrepancy === 0 ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-500/14 text-emerald-900 border border-emerald-500/25">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                  <span>
                    ຍອດເງິນຕົງກັນ ({formatCurrency(capitalReconciliation.expectedBalance, selectedCurrency)})
                  </span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-red-500/14 text-red-900 border border-red-500/25 font-num tabular-nums">
                  <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" aria-hidden="true" />
                  <span>
                    ຜິດດ່ຽງ{' '}
                    {capitalReconciliation.discrepancy > 0 ? '+' : '−'}
                    {formatCurrency(
                      Math.abs(capitalReconciliation.discrepancy),
                      selectedCurrency
                    )}{' '}
                    ({capitalReconciliation.discrepancy > 0 ? 'ເກີນຍອດລະບົບ' : 'ຂາດຈາກຍອດລະບົບ'})
                  </span>
                </span>
              )
            ) : capitalReconciliation.expectedBalance < 0 ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-red-500/14 text-red-900 border border-red-500/25">
                <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" aria-hidden="true" />
                <span>
                  ຜິດດ່ຽງ / ປ່ອຍກູ້ເກີນທຶນຕັ້ງຕົ້ນ{' '}
                  {formatCurrency(
                    Math.abs(capitalReconciliation.expectedBalance),
                    selectedCurrency
                  )}
                </span>
              </span>
            ) : capitalReconciliation.initialCapital === 0 &&
              capitalReconciliation.totalDisbursed > 0 ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-amber-500/14 text-amber-900 border border-amber-500/25">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                <span>ກະລຸນາກຳນົດເງິນທຶນຕັ້ງຕົ້ນ ເພື່ອກວດທຽບຍອດບັນຊີ</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-500/14 text-emerald-900 border border-emerald-500/25">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                <span>ບັນຊີສົມດຸນ · ພ້ອມກວດທຽບຍອດຕົວຈິງ</span>
              </span>
            )}
          </div>

          {canEditCapital && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <label
                htmlFor={isModal ? 'actual-balance-input-modal' : 'actual-balance-input-reports'}
                className="text-xs font-medium text-zinc-600 whitespace-nowrap"
              >
                ຍອດຕົວຈິງ:
              </label>
              <input
                id={isModal ? 'actual-balance-input-modal' : 'actual-balance-input-reports'}
                type="text"
                inputMode="numeric"
                value={actualInput}
                onChange={(e) =>
                  setActualInput(formatMoneyInputText(e.target.value, false))
                }
                placeholder={`ກວດທຽບ (${CURRENCY_CONFIG[selectedCurrency].unitName})`}
                className="w-44 px-3.5 py-1.5 min-h-[40px] text-xs font-num font-semibold tabular-nums bg-white/75 border border-white/95 rounded-full placeholder:text-zinc-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white shadow-2xs"
              />
              <button
                type="button"
                onClick={handleSaveActualCheck}
                disabled={isSavingActual}
                className="btn-tactile min-h-[40px] px-3.5 py-1.5 text-xs font-semibold text-white bg-zinc-900 hover:bg-zinc-800 rounded-full inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Check className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                <span>ທຽບຍອດ</span>
              </button>
              {typeof savedActualBalance === 'number' && (
                <button
                  type="button"
                  onClick={() => onUpdateActualBalance(selectedCurrency, null)}
                  disabled={isSavingActual}
                  title="ລ້າງຍອດກວດທຽບ"
                  aria-label="ລ້າງຍອດກວດທຽບ"
                  className="btn-tactile min-w-[40px] min-h-[40px] flex items-center justify-center text-zinc-600 bg-white/75 hover:bg-white border border-white/90 rounded-full cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      <CapitalEditModal
        isOpen={isCapitalModalOpen}
        currency={selectedCurrency}
        currentCapital={capitalReconciliation.initialCapital}
        onClose={() => setIsCapitalModalOpen(false)}
        onConfirmSave={onUpdateCapitalSettings}
      />
    </>
  );
}

interface CapitalReconciliationModalProps extends Omit<CapitalReconciliationPanelProps, 'isModal' | 'onCloseModal'> {
  isOpen: boolean;
  onClose: () => void;
}

export function CapitalReconciliationModal({
  isOpen,
  onClose,
  ...panelProps
}: CapitalReconciliationModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-40 bg-zinc-950/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="ກວດສອບຍອດເງິນບັນຊີ (Capital Balance)"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl">
        <CapitalReconciliationPanel
          {...panelProps}
          isModal
          onCloseModal={onClose}
        />
      </div>
    </div>
  );
}
