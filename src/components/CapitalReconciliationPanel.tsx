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
import {
  CapitalSettings,
  CurrencyCode,
  LoanContract,
  OperatingExpenseRecord,
  PnLCarryForwardRecord,
} from '../types/loan';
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
import { ScrollReveal } from './ScrollReveal';
import { TactileIconBadge } from './TactileIconBadge';

interface CapitalReconciliationPanelProps {
  loans: LoanContract[];
  capitalSettings: CapitalSettings;
  operatingExpenses?: Record<string, OperatingExpenseRecord>;
  pnlCarryForwards?: Record<string, PnLCarryForwardRecord>;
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
  operatingExpenses,
  pnlCarryForwards,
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
        selectedCurrency,
        operatingExpenses,
        pnlCarryForwards
      ),
    [loans, capitalSettings, selectedCurrency, operatingExpenses, pnlCarryForwards]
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

  const panelSection = (
    <section
      aria-label="ກວດສອບຍອດເງິນບັນຊີ (Capital Balance)"
      className={`glass-surface rounded-3xl p-5 sm:p-6 space-y-5 ${
        isModal ? 'shadow-2xl max-h-[90vh] overflow-y-auto bg-white/88 backdrop-blur-2xl' : ''
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <TactileIconBadge icon={Wallet} tone="blue" size="sm" />
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-[#18181B] truncate">
              ກວດສອບຍອດເງິນບັນຊີ (Capital Balance)
            </h2>
            {capitalSettings.updatedAt && (
              <p className="text-[11px] text-[#6B7280] font-num truncate mt-0.5">
                ອັບເດດທຶນລ່າສຸດ: {formatDateTimeLao(capitalSettings.updatedAt)}
                {capitalSettings.updatedBy ? ` · ${capitalSettings.updatedBy}` : ''}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-white/65 border border-white/85 rounded-full">
            {CURRENCY_CODES.map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setSelectedCurrency(code)}
                className={`btn-tactile px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-full cursor-pointer whitespace-nowrap ${
                  selectedCurrency === code
                    ? 'bg-[#18181B] text-white shadow-2xs'
                    : 'text-[#4B5563] hover:text-[#18181B]'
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
              className="btn-tactile min-h-[40px] px-3.5 py-2 text-xs font-semibold text-[#0369A1] bg-sky-50/90 hover:bg-sky-100/90 border border-sky-200/80 rounded-full inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5 text-[#0284C7] shrink-0" aria-hidden="true" />
              <span>ແກ້ໄຂທຶນຕັ້ງຕົ້ນ</span>
            </button>
          )}

          {onCloseModal && (
            <button
              type="button"
              onClick={onCloseModal}
              aria-label="ປິດ"
              className="btn-tactile min-w-[40px] min-h-[40px] rounded-full bg-white/80 hover:bg-white border border-white/90 flex items-center justify-center text-[#4B5563] cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-white/60 border border-white/85 space-y-1">
          <div className="text-[11px] font-medium text-[#6B7280]">ເງິນທຶນຕັ້ງຕົ້ນ</div>
          <div className="text-base sm:text-lg font-bold font-num tabular-nums text-[#18181B] break-words">
            {formatCurrency(capitalReconciliation.initialCapital, selectedCurrency)}
          </div>
          <div className="text-[11px] text-[#6B7280]">
            {CURRENCY_CONFIG[selectedCurrency].label}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white/60 border border-white/85 space-y-1">
          <div className="text-[11px] font-medium text-[#6B7280]">ປ່ອຍກູ້ອອກທັງໝົດ</div>
          <div className="text-base sm:text-lg font-bold font-num tabular-nums text-[#D97706] break-words">
            −{formatCurrency(capitalReconciliation.totalDisbursed, selectedCurrency)}
          </div>
          <div className="text-[11px] text-[#6B7280] font-num tabular-nums">
            {capitalReconciliation.contractCount} ສັນຍາ (ລວມປິດແລ້ວ)
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white/60 border border-white/85 space-y-1">
          <div className="text-[11px] font-medium text-[#6B7280]">ເກັບກັບຄືນມາໄດ້</div>
          <div className="text-base sm:text-lg font-bold font-num tabular-nums text-[#047857] break-words">
            +{formatCurrency(capitalReconciliation.totalCollected, selectedCurrency)}
          </div>
          <div className="text-[11px] text-[#6B7280] font-num tabular-nums break-words">
            ຕົ້ນ {formatCurrency(capitalReconciliation.totalPrincipalCollected, selectedCurrency)} · ດອກ{' '}
            {formatCurrency(capitalReconciliation.totalInterestCollected, selectedCurrency)}
            {capitalReconciliation.totalLateFeeCollected > 0
              ? ` · ປັບ ${formatCurrency(capitalReconciliation.totalLateFeeCollected, selectedCurrency)}`
              : ''}
          </div>
        </div>

        <div
          className={`p-4 rounded-2xl border space-y-1 ${
            capitalReconciliation.expectedBalance < 0
              ? 'bg-red-50/85 border-red-200/80'
              : 'bg-emerald-50/85 border-emerald-200/80'
          }`}
        >
          <div className="text-[11px] font-semibold text-[#1F2937]">
            ຍອດຄົງເຫຼືອທີ່ຄວນຈະມີ
          </div>
          <div
            className={`text-base sm:text-lg font-bold font-num tabular-nums break-words ${
              capitalReconciliation.expectedBalance < 0 ? 'text-[#DC2626]' : 'text-[#047857]'
            }`}
          >
            {capitalReconciliation.expectedBalance < 0 ? '−' : ''}
            {formatCurrency(
              Math.abs(capitalReconciliation.expectedBalance),
              selectedCurrency
            )}
          </div>
          <div className="text-[11px] text-[#4B5563]">ທຶນຕັ້ງຕົ້ນ − ປ່ອຍກູ້ + ເກັບຄືນ</div>
        </div>
      </div>

      {/* Account / Cash Balance after Operating Expenses & optional Carry Forward */}
      <div
        className={`p-4 rounded-2xl border flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
          capitalReconciliation.accountCashBalance < 0
            ? 'bg-rose-50/75 border-rose-200/80'
            : 'bg-sky-50/65 border-sky-200/80'
        }`}
      >
        <div className="space-y-1.5 min-w-0">
          <div className="text-xs font-bold text-[#18181B]">
            ຍອດບັນຊີ / ຍອດເງິນສົດ (ຫຼັງຫັກຄ່າໃຊ້ຈ່າຍດຳເນີນງານ)
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] sm:text-xs font-num tabular-nums">
            <span className="text-[#4B5563] whitespace-nowrap">
              ຄວນຈະມີ:{' '}
              <strong className="text-[#1F2937]">
                {capitalReconciliation.expectedBalance < 0 ? '−' : ''}
                {formatCurrency(Math.abs(capitalReconciliation.expectedBalance), selectedCurrency)}
              </strong>
            </span>
            {capitalReconciliation.carryForwardYear !== null && (
              <span
                className={`whitespace-nowrap ${
                  capitalReconciliation.carryForwardAdjustment < 0
                    ? 'text-rose-700'
                    : 'text-emerald-700'
                }`}
              >
                ຍອດຍົກມາ ({capitalReconciliation.carryForwardYear}):{' '}
                <strong>
                  {capitalReconciliation.carryForwardAdjustment > 0
                    ? '+'
                    : capitalReconciliation.carryForwardAdjustment < 0
                      ? '−'
                      : ''}
                  {formatCurrency(
                    Math.abs(capitalReconciliation.carryForwardAdjustment),
                    selectedCurrency
                  )}
                </strong>
              </span>
            )}
            <span
              className={`whitespace-nowrap ${
                capitalReconciliation.totalOperatingExpenses > 0
                  ? 'text-rose-700 font-semibold'
                  : 'text-[#6B7280]'
              }`}
            >
              ຄ່າໃຊ້ຈ່າຍດຳເນີນງານ:{' '}
              <strong>
                {capitalReconciliation.totalOperatingExpenses > 0 ? '−' : ''}
                {formatCurrency(capitalReconciliation.totalOperatingExpenses, selectedCurrency)}
              </strong>
            </span>
          </div>
        </div>

        <div className="flex items-baseline gap-2 shrink-0">
          <span
            className={`text-lg sm:text-xl font-bold font-num tabular-nums whitespace-nowrap ${
              capitalReconciliation.accountCashBalance < 0 ? 'text-[#DC2626]' : 'text-[#0369A1]'
            }`}
          >
            {capitalReconciliation.accountCashBalance < 0 ? '−' : ''}
            {formatCurrency(
              Math.abs(capitalReconciliation.accountCashBalance),
              selectedCurrency
            )}
          </span>
        </div>
      </div>

      <div className="pt-3.5 border-t border-dashed border-zinc-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {capitalReconciliation.discrepancy !== null ? (
            capitalReconciliation.discrepancy === 0 ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-50/90 text-[#047857] border border-emerald-200/80">
                <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" aria-hidden="true" />
                <span>
                  ຍອດເງິນຕົງກັນ ({formatCurrency(capitalReconciliation.expectedBalance, selectedCurrency)})
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-red-50/90 text-[#B91C1C] border border-red-200/80 font-num tabular-nums">
                <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0" aria-hidden="true" />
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
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-red-50/90 text-[#B91C1C] border border-red-200/80">
              <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0" aria-hidden="true" />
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
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-amber-50/90 text-[#B45309] border border-amber-200/80">
              <AlertCircle className="w-4 h-4 text-[#D97706] shrink-0" aria-hidden="true" />
              <span>ກະລຸນາກຳນົດເງິນທຶນຕັ້ງຕົ້ນ ເພື່ອກວດທຽບຍອດບັນຊີ</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-50/90 text-[#047857] border border-emerald-200/80">
              <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" aria-hidden="true" />
              <span>ບັນຊີສົມດຸນ · ພ້ອມກວດທຽບຍອດຕົວຈິງ</span>
            </span>
          )}
        </div>

        {canEditCapital && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label
              htmlFor={isModal ? 'actual-balance-input-modal' : 'actual-balance-input-reports'}
              className="text-xs font-medium text-[#4B5563] whitespace-nowrap"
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
              className="w-44 px-3.5 py-1.5 min-h-[40px] text-xs font-num font-semibold tabular-nums bg-white/85 border border-white/95 text-[#1F2937] rounded-full placeholder:text-[#6B7280] placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-[#D97706] shadow-2xs"
            />
            <button
              type="button"
              onClick={handleSaveActualCheck}
              disabled={isSavingActual}
              className="btn-tactile min-h-[40px] px-4 py-1.5 text-xs font-semibold text-white bg-[#18181B] hover:bg-[#27272A] rounded-full inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Check className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
              <span>ທຽບຍອດ</span>
            </button>
            {typeof savedActualBalance === 'number' && (
              <button
                type="button"
                onClick={() => onUpdateActualBalance(selectedCurrency, null)}
                disabled={isSavingActual}
                title="ລ້າງຍອດກວດທຽບ"
                aria-label="ລ້າງຍອດກວດທຽບ"
                className="btn-tactile min-w-[40px] min-h-[40px] flex items-center justify-center text-[#4B5563] bg-white/80 hover:bg-white border border-white/90 rounded-full cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );

  return (
    <>
      {isModal ? panelSection : <ScrollReveal>{panelSection}</ScrollReveal>}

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
      className="fixed inset-0 z-40 bg-zinc-900/40 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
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
