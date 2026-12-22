import {
  AlertCircle,
  ArrowRight,
  Banknote,
  CalendarDays,
  CheckCircle2,
  Landmark,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  InterestMethod,
  LoanContract,
  PaymentChannel,
  PaymentFrequency,
  RolloverMode,
} from '../types/loan';
import {
  calculateEffectiveInterestRatePct,
  COLLATERAL_LABELS,
  CURRENCY_CONFIG,
  formatCurrency,
  formatDateLao,
  formatMoneyInputText,
  formatNumberToInputText,
  formatPaymentScheduleSummary,
  generateAmortizationSchedule,
  getContractAddressDisplay,
  getContractPhoneDisplay,
  getLoanRemainingTotals,
  getNextRolloverRound,
  getRemainingPrincipal,
  getRootContractId,
  getTodayIso,
  hasContractCollateral,
  parseMoneyInputText,
  resolveCurrency,
  suggestRolloverContractId,
  validateCustomScheduleTerms,
} from '../utils/loanMath';
import { CustomerAvatar } from './CustomerAvatar';
import { PhotoLightboxModal } from './PhotoLightboxModal';

export interface RolloverSubmitPayload {
  oldLoan: LoanContract;
  mode: RolloverMode;
  newContractId: string;
  newPrincipalAmount: number;
  topUpAmount: number;
  collectedOldInterest: number;
  collectedOldLateFee: number;
  monthlyInterestRate: number;
  interestRateBasis: 'total_contract' | 'monthly';
  interestMethod: InterestMethod;
  frequency: PaymentFrequency;
  customIntervalDays?: number;
  termCount: number;
  startDate: string;
  keepCustomerPhoto: boolean;
  keepCollateral: boolean;
  purpose: string;
  note: string;
  channel: PaymentChannel;
}

interface RolloverLoanModalProps {
  loan: LoanContract | null;
  allLoans: LoanContract[];
  onClose: () => void;
  onConfirm: (payload: RolloverSubmitPayload) => Promise<void>;
}

type RolloverScheduleType = 'daily' | 'monthly' | 'custom';

export function RolloverLoanModal({
  loan,
  allLoans,
  onClose,
  onConfirm,
}: RolloverLoanModalProps) {
  const [mode, setMode] = useState<RolloverMode>('close_and_reopen');
  const [keepExactOldId, setKeepExactOldId] = useState(false);
  const [customNewId, setCustomNewId] = useState('');

  const [newPrincipalText, setNewPrincipalText] = useState('');
  const [topUpText, setTopUpText] = useState('');
  const [collectedOldInterestText, setCollectedOldInterestText] = useState('');
  const [collectedOldLateFeeText, setCollectedOldLateFeeText] = useState('');
  const [channel, setChannel] = useState<PaymentChannel>('cash');

  const [rateText, setRateText] = useState('10');
  const [interestMethod, setInterestMethod] = useState<InterestMethod>('flat');
  const [scheduleType, setScheduleType] = useState<RolloverScheduleType>('custom');
  const [termCountText, setTermCountText] = useState('5');
  const [daysPerInstallmentText, setDaysPerInstallmentText] = useState('6');
  const [startDate, setStartDate] = useState(getTodayIso());

  const [keepCustomerPhoto, setKeepCustomerPhoto] = useState(true);
  const [keepCollateral, setKeepCollateral] = useState(true);
  const [purpose, setPurpose] = useState('');
  const [note, setNote] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    if (!loan) return;
    const cur = resolveCurrency(loan.currency);
    const remPrincipal = loan.status === 'closed' ? 0 : getRemainingPrincipal(loan);
    const canCarry = loan.status !== 'closed' && remPrincipal > 0;
    const defaultMode: RolloverMode = canCarry ? 'carry_forward' : 'close_and_reopen';

    setMode(defaultMode);
    setKeepExactOldId(false);
    setCustomNewId(suggestRolloverContractId(loan, allLoans, false));
    setNewPrincipalText(formatNumberToInputText(loan.principalAmount, cur));
    setTopUpText('');
    setCollectedOldInterestText('');
    setCollectedOldLateFeeText('');
    setChannel('cash');
    setRateText(String(loan.monthlyInterestRate ?? 10));
    setInterestMethod(loan.interestMethod ?? 'flat');

    if (loan.frequency === 'monthly') {
      setScheduleType('monthly');
      setTermCountText(String(Math.max(1, loan.termCount || 1)));
      setDaysPerInstallmentText('30');
    } else if (loan.frequency === 'daily') {
      setScheduleType('daily');
      setTermCountText(String(Math.max(1, Math.min(30, loan.termCount || 30))));
      setDaysPerInstallmentText('1');
    } else {
      setScheduleType('custom');
      const fallbackDays =
        loan.frequency === 'every_3_days'
          ? 3
          : loan.frequency === 'every_5_days'
            ? 5
            : loan.frequency === 'weekly'
              ? 7
              : loan.frequency === 'every_10_days'
                ? 10
                : loan.frequency === 'every_14_days'
                  ? 14
                  : loan.frequency === 'every_15_days'
                    ? 15
                    : loan.customIntervalDays ?? 5;
      const safeTerms = Math.max(1, Math.min(30, loan.termCount || 5));
      const safeDays =
        safeTerms * fallbackDays <= 30
          ? fallbackDays
          : Math.max(1, Math.floor(30 / safeTerms));
      setTermCountText(String(safeTerms));
      setDaysPerInstallmentText(String(safeDays));
    }

    setStartDate(getTodayIso());
    setKeepCustomerPhoto(Boolean(loan.customerPhoto));
    setKeepCollateral(hasContractCollateral(loan));
    setPurpose(loan.purpose || `ອ່ວຍບັນຊີຈາກ ${loan.id}`);
    setNote('');
    setErrorMsg(null);
    setIsSubmitting(false);
  }, [loan, allLoans]);

  useEffect(() => {
    if (!loan) return;
    setCustomNewId(suggestRolloverContractId(loan, allLoans, keepExactOldId));
  }, [keepExactOldId, loan, allLoans]);

  const cur = loan ? resolveCurrency(loan.currency) : 'LAK';
  const remTotals = useMemo(
    () =>
      loan
        ? loan.status === 'closed'
          ? { remainingPrincipal: 0, remainingInterest: 0, remainingTotal: 0 }
          : getLoanRemainingTotals(loan)
        : { remainingPrincipal: 0, remainingInterest: 0, remainingTotal: 0 },
    [loan]
  );

  const canCarryForward = Boolean(loan && loan.status !== 'closed' && remTotals.remainingPrincipal > 0);
  const nextRound = loan ? getNextRolloverRound(loan, allLoans) : 2;
  const rootContractId = loan ? getRootContractId(loan.rootContractId || loan.id) : '';
  const hasCollateral = loan ? hasContractCollateral(loan) : false;

  const newPrincipalInput = parseMoneyInputText(newPrincipalText);
  const topUpInput = parseMoneyInputText(topUpText);
  const collectedOldInterest = Math.min(
    remTotals.remainingInterest,
    parseMoneyInputText(collectedOldInterestText)
  );
  const collectedOldLateFee = parseMoneyInputText(collectedOldLateFeeText);

  const effectiveNewPrincipal =
    mode === 'carry_forward'
      ? Math.max(0, remTotals.remainingPrincipal + topUpInput)
      : Math.max(0, newPrincipalInput);
  const effectiveCashOutflow =
    mode === 'carry_forward' ? Math.max(0, topUpInput) : Math.max(0, newPrincipalInput);

  const parsedRate = Number.parseFloat(rateText);
  const safeRate = Number.isFinite(parsedRate) ? Math.max(0, Math.min(100, parsedRate)) : 0;

  const rawTermCount = Number.parseInt(termCountText, 10);
  const rawDaysPerInst = Number.parseInt(daysPerInstallmentText, 10);

  const customValidation = useMemo(() => {
    if (scheduleType !== 'custom') {
      const validTerms = Number.isFinite(rawTermCount) && rawTermCount >= 1 && rawTermCount <= 365;
      return {
        valid: validTerms,
        termCount: Number.isFinite(rawTermCount) ? rawTermCount : 0,
        daysPerInstallment: scheduleType === 'daily' ? 1 : 30,
        totalDays: Number.isFinite(rawTermCount)
          ? rawTermCount * (scheduleType === 'daily' ? 1 : 30)
          : 0,
        error: validTerms ? null : 'ກະລຸນາປ້ອນ "ຈຳນວນງວດ" ລະຫວ່າງ 1 ຫາ 365 ງວດ',
      };
    }
    return validateCustomScheduleTerms(rawTermCount, rawDaysPerInst, 30);
  }, [scheduleType, rawTermCount, rawDaysPerInst]);

  const resolvedFrequency: PaymentFrequency =
    scheduleType === 'daily'
      ? 'daily'
      : scheduleType === 'monthly'
        ? 'monthly'
        : 'every_n_days';

  const previewSchedule = useMemo(() => {
    if (!loan || effectiveNewPrincipal <= 0 || !customValidation.valid) return [];
    return generateAmortizationSchedule({
      principalAmount: effectiveNewPrincipal,
      monthlyInterestRate: safeRate,
      termCount: customValidation.termCount,
      interestMethod,
      frequency: resolvedFrequency,
      customIntervalDays:
        scheduleType === 'custom' ? customValidation.daysPerInstallment : undefined,
      startDate: startDate || getTodayIso(),
      currency: cur,
    });
  }, [
    loan,
    effectiveNewPrincipal,
    safeRate,
    customValidation,
    interestMethod,
    resolvedFrequency,
    scheduleType,
    startDate,
    cur,
  ]);

  const previewTotalInterest = previewSchedule.reduce((s, r) => s + r.interestDue, 0);
  const previewTotalPayable = previewSchedule.reduce((s, r) => s + r.totalDue, 0);
  const previewEffectivePct = calculateEffectiveInterestRatePct(
    effectiveNewPrincipal,
    previewTotalInterest
  );

  if (!loan) return null;

  const phoneDisplay = getContractPhoneDisplay(loan.customerPhone);
  const addressDisplay = getContractAddressDisplay(loan.villageDistrict);
  const cleanContractId = customNewId.trim();
  const idValid = /^[a-zA-Z0-9_-]{3,64}$/.test(cleanContractId);

  const handleSubmit = async () => {
    setErrorMsg(null);
    if (!idValid) {
      setErrorMsg('ລະຫັດສັນຍາໃໝ່ຕ້ອງມີ 3–64 ຕົວອັກສອນ (ໃຊ້ໄດ້ສະເພາະ A-Z, 0-9, _ ແລະ -)');
      return;
    }
    if (effectiveNewPrincipal <= 0) {
      setErrorMsg('ກະລຸນາປ້ອນວົງເງິນສັນຍາໃໝ່ໃຫ້ຫຼາຍກວ່າ 0');
      return;
    }
    if (!customValidation.valid) {
      setErrorMsg(customValidation.error || 'ກະລຸນາກວດສອບຈຳນວນງວດໃຫ້ຖືກຕ້ອງ');
      return;
    }
    if (!startDate || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      setErrorMsg('ກະລຸນາເລືອກວັນທີເລີ່ມສັນຍາໃໝ່');
      return;
    }

    setIsSubmitting(true);
    try {
      await onConfirm({
        oldLoan: loan,
        mode,
        newContractId: cleanContractId,
        newPrincipalAmount: newPrincipalInput,
        topUpAmount: topUpInput,
        collectedOldInterest,
        collectedOldLateFee,
        monthlyInterestRate: safeRate,
        interestRateBasis: 'total_contract',
        interestMethod,
        frequency: resolvedFrequency,
        customIntervalDays:
          scheduleType === 'custom' ? customValidation.daysPerInstallment : undefined,
        termCount: customValidation.termCount,
        startDate,
        keepCustomerPhoto,
        keepCollateral,
        purpose: purpose.trim() || `ອ່ວຍບັນຊີຈາກ ${loan.id}`,
        note: note.trim(),
        channel,
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ບໍ່ສາມາດອ່ວຍບັນຊີ / ຕໍ່ສັນຍາໄດ້ — ກະລຸນາລອງໃໝ່'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/45 backdrop-blur-sm p-2.5 sm:p-4 overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rollover-modal-title"
      >
        <div className="w-[96vw] sm:w-full max-w-2xl bg-white/95 backdrop-blur-2xl rounded-3xl border border-white/90 shadow-2xl my-auto max-h-[92vh] flex flex-col overflow-hidden">
          {/* Header */}
          <div className="px-4 py-3.5 sm:px-6 sm:py-4 bg-white/75 border-b border-zinc-200/70 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 text-[#B45309] border border-amber-200/80 flex items-center justify-center shrink-0">
                <RefreshCw className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2
                  id="rollover-modal-title"
                  className="text-base sm:text-lg font-bold text-[#18181B] truncate"
                >
                  ອ່ວຍບັນຊີ / ຕໍ່ສັນຍາໃໝ່
                </h2>
                <p className="text-xs text-[#4B5563] font-num tabular-nums truncate">
                  ອ້າງອີງສັນຍາເດີມ {loan.id} · ຮອບທີ {nextRound}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              aria-label="ປິດໜ້າຕ່າງ"
              className="btn-tactile min-w-[42px] min-h-[42px] rounded-full bg-white border border-zinc-200/80 text-[#4B5563] hover:text-[#18181B] flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5">
            {/* Auto-Pulled Old Contract Summary Card */}
            <div className="rounded-2xl bg-amber-50/70 border border-amber-200/80 p-4 space-y-3">
              <div className="flex items-start gap-3">
                <CustomerAvatar
                  src={loan.customerPhoto}
                  name={loan.customerName}
                  size="lg"
                  onClick={loan.customerPhoto ? () => setLightboxOpen(true) : undefined}
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold text-[#18181B] break-words">
                      {loan.customerName}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold font-num bg-white border border-amber-200 text-[#B45309]">
                      {loan.id}
                    </span>
                  </div>
                  <div className="text-xs text-[#4B5563] flex flex-wrap gap-x-2 gap-y-0.5">
                    {phoneDisplay && <span className="font-num">{phoneDisplay}</span>}
                    {phoneDisplay && addressDisplay && <span>·</span>}
                    {addressDisplay && <span>{addressDisplay}</span>}
                    <span>·</span>
                    <span>{CURRENCY_CONFIG[cur].label}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 text-xs font-num tabular-nums">
                    <div className="bg-white/80 rounded-xl px-2.5 py-1.5 border border-white">
                      <div className="text-[10px] text-[#6B7280]">ວົງເງິນເກົ່າ</div>
                      <div className="font-bold text-[#18181B]">
                        {formatCurrency(loan.principalAmount, cur)}
                      </div>
                    </div>
                    <div className="bg-white/80 rounded-xl px-2.5 py-1.5 border border-white">
                      <div className="text-[10px] text-[#6B7280]">ຕົ້ນທຶນຄົງຄ້າງ</div>
                      <div className="font-bold text-[#B45309]">
                        {formatCurrency(remTotals.remainingPrincipal, cur)}
                      </div>
                    </div>
                    <div className="bg-white/80 rounded-xl px-2.5 py-1.5 border border-white col-span-2 sm:col-span-1">
                      <div className="text-[10px] text-[#6B7280]">ດອກເບ້ຍຄ້າງເກົ່າ</div>
                      <div className="font-bold text-[#047857]">
                        {formatCurrency(remTotals.remainingInterest, cur)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {(loan.customerPhoto || hasCollateral) && (
                <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-amber-200/60 text-xs text-[#4B5563]">
                  {loan.customerPhoto && (
                    <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={keepCustomerPhoto}
                        onChange={(e) => setKeepCustomerPhoto(e.target.checked)}
                        className="w-4 h-4 accent-[#D97706] rounded cursor-pointer"
                      />
                      <span>ດຶງຮູບລູກຄ້າເກົ່າມານຳໃຊ້</span>
                    </label>
                  )}
                  {hasCollateral && loan.collateral && (
                    <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={keepCollateral}
                        onChange={(e) => setKeepCollateral(e.target.checked)}
                        className="w-4 h-4 accent-[#D97706] rounded cursor-pointer"
                      />
                      <span className="inline-flex items-center gap-1">
                        <Landmark className="w-3.5 h-3.5 text-[#047857]" aria-hidden="true" />
                        <span>
                          ດຶງຫຼັກຊັບເກົ່າ ({COLLATERAL_LABELS[loan.collateral.type]})
                        </span>
                      </span>
                    </label>
                  )}
                </div>
              )}
            </div>

            {/* Step 1: Rollover Mode */}
            <div className="space-y-2.5">
              <div className="text-xs font-bold text-[#18181B]">
                1. ເລືອກຮູບແບບການອ່ວຍບັນຊີ
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setMode('close_and_reopen')}
                  className={`text-left rounded-2xl p-3.5 border transition-all cursor-pointer space-y-1.5 ${
                    mode === 'close_and_reopen'
                      ? 'bg-[#18181B] text-white border-[#18181B] shadow-md'
                      : 'bg-white/80 text-[#18181B] border-zinc-200 hover:border-amber-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">
                      ຕົວເລືອກ A: ປິດບັນຊີເກົ່າ & ເປີດຮອບໃໝ່
                    </span>
                    {mode === 'close_and_reopen' && (
                      <CheckCircle2 className="w-4 h-4 text-[#F59E0B] shrink-0" aria-hidden="true" />
                    )}
                  </div>
                  <p
                    className={`text-[11px] leading-relaxed ${
                      mode === 'close_and_reopen' ? 'text-zinc-300' : 'text-[#4B5563]'
                    }`}
                  >
                    {loan.status === 'closed'
                      ? 'ຮັກສາປະຫວັດຮອບເກົ່າທີ່ປິດແລ້ວ ແລະ ເປີດສັນຍາຮອບໃໝ່ໃສ່ວົງເງິນເຕັມ.'
                      : 'ປິດຍອດຄົງຄ້າງຮອບເກົ່າໃຫ້ສຳເລັດ/ອ່ວຍບັນຊີ ແລະ ເປີດສັນຍາຮອບໃໝ່.'}
                  </p>
                </button>

                <button
                  type="button"
                  disabled={!canCarryForward}
                  onClick={() => canCarryForward && setMode('carry_forward')}
                  className={`text-left rounded-2xl p-3.5 border transition-all space-y-1.5 ${
                    !canCarryForward
                      ? 'bg-zinc-50 text-zinc-400 border-zinc-200 cursor-not-allowed'
                      : mode === 'carry_forward'
                        ? 'bg-[#059669] text-white border-[#059669] shadow-md cursor-pointer'
                        : 'bg-white/80 text-[#18181B] border-zinc-200 hover:border-emerald-300 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">
                      ຕົວເລືອກ B: ຮັບຍອດຕົ້ນທຶນຄົງຄ້າງມາຕໍ່
                    </span>
                    {mode === 'carry_forward' && canCarryForward && (
                      <CheckCircle2 className="w-4 h-4 text-white shrink-0" aria-hidden="true" />
                    )}
                  </div>
                  <p
                    className={`text-[11px] leading-relaxed ${
                      !canCarryForward
                        ? 'text-zinc-400'
                        : mode === 'carry_forward'
                          ? 'text-emerald-50'
                          : 'text-[#4B5563]'
                    }`}
                  >
                    {canCarryForward
                      ? `ຍົກຕົ້ນທຶນຄ້າງ ${formatCurrency(remTotals.remainingPrincipal, cur)} ໄປຮອບໃໝ່ + ເພີ່ມວົງເງິນ (Top-up) ໄດ້.`
                      : 'ສັນຍານີ້ບໍ່ມີຕົ້ນທຶນຄົງຄ້າງ (ປິດບັນຊີແລ້ວ) — ກະລຸນາໃຊ້ຕົວເລືອກ A.'}
                  </p>
                </button>
              </div>
            </div>

            {/* Step 2: Contract ID & Money Inputs */}
            <div className="rounded-2xl bg-zinc-50/80 border border-zinc-200/80 p-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label
                  htmlFor="rollover-contract-id"
                  className="text-xs font-bold text-[#18181B]"
                >
                  2. ລະຫັດສັນຍາຮອບໃໝ່ & ວົງເງິນ
                </label>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#4B5563] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={keepExactOldId}
                    onChange={(e) => setKeepExactOldId(e.target.checked)}
                    className="w-3.5 h-3.5 accent-[#D97706] rounded cursor-pointer"
                  />
                  <span>ໃຊ້ລະຫັດເດີມ ({rootContractId})</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <span className="block text-[11px] font-medium text-[#4B5563]">
                    ລະຫັດສັນຍາໃໝ່ (ແນະນຳ -R{nextRound})
                  </span>
                  <input
                    id="rollover-contract-id"
                    type="text"
                    value={customNewId}
                    onChange={(e) => setCustomNewId(e.target.value)}
                    className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-white border border-zinc-200 text-sm font-num font-semibold text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
                  />
                </div>

                {mode === 'close_and_reopen' ? (
                  <div className="space-y-1">
                    <span className="block text-[11px] font-medium text-[#4B5563]">
                      ວົງເງິນກູ້ໃໝ່ ({CURRENCY_CONFIG[cur].symbol})
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={newPrincipalText}
                      onChange={(e) =>
                        setNewPrincipalText(formatMoneyInputText(e.target.value, false))
                      }
                      placeholder="0"
                      className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-white border border-zinc-200 text-sm font-num font-bold text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
                    />
                  </div>
                ) : (
                  <div className="space-y-1">
                    <span className="block text-[11px] font-medium text-[#047857]">
                      ເພີ່ມວົງເງິນໃໝ່ Top-up ({CURRENCY_CONFIG[cur].symbol})
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={topUpText}
                      onChange={(e) => setTopUpText(formatMoneyInputText(e.target.value, false))}
                      placeholder="0 (ບໍ່ເພີ່ມກໍໄດ້)"
                      className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-white border border-emerald-200 text-sm font-num font-bold text-[#047857] focus:outline-none focus:ring-2 focus:ring-[#059669]"
                    />
                  </div>
                )}
              </div>

              {mode === 'carry_forward' && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50/90 border border-emerald-200/80 px-3.5 py-2.5 text-xs font-num tabular-nums">
                  <span className="text-[#047857] font-medium">
                    ຄົງຄ້າງເກົ່າ {formatCurrency(remTotals.remainingPrincipal, cur)} + ເພີ່ມ{' '}
                    {formatCurrency(topUpInput, cur)}
                  </span>
                  <span className="font-bold text-[#18181B] inline-flex items-center gap-1">
                    <ArrowRight className="w-3.5 h-3.5 text-[#059669]" aria-hidden="true" />
                    <span>ວົງເງິນຮອບໃໝ່ {formatCurrency(effectiveNewPrincipal, cur)}</span>
                  </span>
                </div>
              )}

              {loan.status !== 'closed' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-zinc-200/70">
                  <div className="space-y-1">
                    <span className="block text-[11px] font-medium text-[#4B5563]">
                      ເກັບດອກເບ້ຍຮອບເກົ່າ (ຖ້າມີ)
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={collectedOldInterestText}
                      onChange={(e) =>
                        setCollectedOldInterestText(formatMoneyInputText(e.target.value, false))
                      }
                      placeholder={`ສູງສຸດ ${formatCurrency(remTotals.remainingInterest, cur)}`}
                      className="w-full px-3 py-2 min-h-[40px] rounded-xl bg-white border border-zinc-200 text-xs font-num text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="block text-[11px] font-medium text-[#4B5563]">
                      ເກັບຄ່າປັບໃໝເກົ່າ (ຖ້າມີ)
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={collectedOldLateFeeText}
                      onChange={(e) =>
                        setCollectedOldLateFeeText(formatMoneyInputText(e.target.value, false))
                      }
                      placeholder="0"
                      className="w-full px-3 py-2 min-h-[40px] rounded-xl bg-white border border-zinc-200 text-xs font-num text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="block text-[11px] font-medium text-[#4B5563]">
                      ຊ່ອງທາງຮັບ-ຈ່າຍ
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setChannel('cash')}
                        className={`min-h-[40px] rounded-xl text-xs font-semibold border cursor-pointer ${
                          channel === 'cash'
                            ? 'bg-[#18181B] text-white border-[#18181B]'
                            : 'bg-white text-[#4B5563] border-zinc-200'
                        }`}
                      >
                        ເງິນສົດ
                      </button>
                      <button
                        type="button"
                        onClick={() => setChannel('transfer')}
                        className={`min-h-[40px] rounded-xl text-xs font-semibold border cursor-pointer ${
                          channel === 'transfer'
                            ? 'bg-[#18181B] text-white border-[#18181B]'
                            : 'bg-white text-[#4B5563] border-zinc-200'
                        }`}
                      >
                        ໂອນເງິນ
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Step 3: Terms, Interest & Schedule */}
            <div className="rounded-2xl bg-zinc-50/80 border border-zinc-200/80 p-4 space-y-4">
              <div className="text-xs font-bold text-[#18181B] flex items-center gap-1.5">
                <CalendarDays className="w-4 h-4 text-[#D97706]" aria-hidden="true" />
                <span>3. ເງື່ອນໄຂດອກເບ້ຍ & ຕາຕະລາງຜ່ອນຮອບໃໝ່</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <span className="block text-[11px] font-medium text-[#4B5563]">
                    ອັດຕາດອກເບ້ຍ (% ຕໍ່ສັນຍາ)
                  </span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={rateText}
                    onChange={(e) => setRateText(e.target.value)}
                    className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-white border border-zinc-200 text-sm font-num font-semibold text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
                  />
                </div>
                <div className="space-y-1">
                  <span className="block text-[11px] font-medium text-[#4B5563]">
                    ວິທີຄິດດອກເບ້ຍ
                  </span>
                  <select
                    value={interestMethod}
                    onChange={(e) => setInterestMethod(e.target.value as InterestMethod)}
                    className="w-full px-3 py-2.5 min-h-[44px] rounded-xl bg-white border border-zinc-200 text-sm font-medium text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
                  >
                    <option value="flat">ຄົງທີ່ (Flat Rate)</option>
                    <option value="reducing">ຫຼຸດຕົ້ນຫຼຸດດອກ</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <span className="block text-[11px] font-medium text-[#4B5563]">
                    ວັນທີເລີ່ມຮອບໃໝ່
                  </span>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2.5 min-h-[44px] rounded-xl bg-white border border-zinc-200 text-sm font-num text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['custom', 'ກຳນົດເອງ (ງວດ × ວັນ)'],
                      ['daily', 'ລາຍວັນ'],
                      ['monthly', 'ລາຍເດືອນ'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setScheduleType(key);
                        if (key === 'daily') {
                          setDaysPerInstallmentText('1');
                          if (!rawTermCount || rawTermCount > 30) setTermCountText('30');
                        } else if (key === 'monthly') {
                          setDaysPerInstallmentText('30');
                          if (!rawTermCount || rawTermCount > 24) setTermCountText('1');
                        } else {
                          const curT = Number.isFinite(rawTermCount) && rawTermCount > 0 ? Math.min(30, rawTermCount) : 5;
                          setTermCountText(String(curT));
                          const curD = Math.max(1, Math.min(30, Math.floor(30 / curT)));
                          setDaysPerInstallmentText(String(curD));
                        }
                      }}
                      className={`px-3 py-1.5 min-h-[38px] rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
                        scheduleType === key
                          ? 'bg-[#18181B] text-white border-[#18181B]'
                          : 'bg-white text-[#4B5563] border-zinc-200 hover:bg-zinc-100'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {scheduleType === 'custom' ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <span className="block text-[11px] font-medium text-[#4B5563]">
                          ຈຳນວນງວດ
                        </span>
                        <input
                          type="number"
                          min="1"
                          max="30"
                          value={termCountText}
                          onChange={(e) => setTermCountText(e.target.value)}
                          className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-white border border-zinc-200 text-sm font-num font-bold text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
                        />
                      </div>
                      <div className="space-y-1">
                        <span className="block text-[11px] font-medium text-[#4B5563]">
                          ຈຳນວນວັນຕໍ່ງວດ
                        </span>
                        <input
                          type="number"
                          min="1"
                          max="30"
                          value={daysPerInstallmentText}
                          onChange={(e) => setDaysPerInstallmentText(e.target.value)}
                          className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-white border border-zinc-200 text-sm font-num font-bold text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
                        />
                      </div>
                    </div>
                    {customValidation.valid ? (
                      <div className="text-xs font-medium text-[#047857]">
                        {formatPaymentScheduleSummary(
                          customValidation.termCount,
                          customValidation.daysPerInstallment
                        )}{' '}
                        ({customValidation.totalDays}/30 ວັນ)
                      </div>
                    ) : (
                      <div className="text-xs font-medium text-[#DC2626]">
                        {customValidation.error}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="max-w-xs space-y-1">
                    <span className="block text-[11px] font-medium text-[#4B5563]">
                      ຈຳນວນງວດ ({scheduleType === 'daily' ? 'ລາຍວັນ' : 'ລາຍເດືອນ'})
                    </span>
                    <input
                      type="number"
                      min="1"
                      max="365"
                      value={termCountText}
                      onChange={(e) => setTermCountText(e.target.value)}
                      className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-white border border-zinc-200 text-sm font-num font-bold text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1">
                  <span className="block text-[11px] font-medium text-[#4B5563]">ຈຸດປະສົງ</span>
                  <input
                    type="text"
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    maxLength={250}
                    className="w-full px-3 py-2 min-h-[40px] rounded-xl bg-white border border-zinc-200 text-xs text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
                  />
                </div>
                <div className="space-y-1">
                  <span className="block text-[11px] font-medium text-[#4B5563]">
                    ໝາຍເຫດການອ່ວຍບັນຊີ (ບໍ່ບັງຄັບ)
                  </span>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    maxLength={200}
                    placeholder="ເຊັ່ນ: ຕໍ່ສັນຍາເພີ່ມທຶນຄ້າຂາຍ"
                    className="w-full px-3 py-2 min-h-[40px] rounded-xl bg-white border border-zinc-200 text-xs text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
                  />
                </div>
              </div>
            </div>

            {/* Live Preview Summary */}
            {previewSchedule.length > 0 && (
              <div className="rounded-2xl bg-white border border-emerald-200/80 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#18181B]">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#059669]" aria-hidden="true" />
                    <span>ສະຫຼຸບສັນຍາຮອບໃໝ່ ({cleanContractId})</span>
                  </span>
                  <span className="font-num text-[#047857]">
                    {previewSchedule.length} ງວດ
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-num tabular-nums">
                  <div className="bg-zinc-50 rounded-xl p-2.5">
                    <div className="text-[10px] text-[#6B7280]">ຕົ້ນທຶນຮອບໃໝ່</div>
                    <div className="font-bold text-[#18181B]">
                      {formatCurrency(effectiveNewPrincipal, cur)}
                    </div>
                  </div>
                  <div className="bg-emerald-50/80 rounded-xl p-2.5">
                    <div className="text-[10px] text-[#047857]">
                      ດອກເບ້ຍລວມ ({previewEffectivePct}%)
                    </div>
                    <div className="font-bold text-[#047857]">
                      {formatCurrency(previewTotalInterest, cur)}
                    </div>
                  </div>
                  <div className="bg-amber-50/80 rounded-xl p-2.5">
                    <div className="text-[10px] text-[#B45309]">ລວມຕ້ອງຊຳລະ</div>
                    <div className="font-bold text-[#B45309]">
                      {formatCurrency(previewTotalPayable, cur)}
                    </div>
                  </div>
                  <div className="bg-sky-50/80 rounded-xl p-2.5">
                    <div className="text-[10px] text-[#0369A1]">ເງິນສົດຈ່າຍອອກຈິງ</div>
                    <div className="font-bold text-[#0369A1]">
                      {formatCurrency(effectiveCashOutflow, cur)}
                    </div>
                  </div>
                </div>
                <div className="text-[11px] text-[#4B5563] font-num tabular-nums">
                  ງວດທີ 1 ຄົບກຳນົດ: {formatDateLao(previewSchedule[0].dueDate)} (
                  {formatCurrency(previewSchedule[0].totalDue, cur)}) · ປະຫວັດການຊຳລະຂອງ{' '}
                  <strong>{loan.id}</strong> ຈະຖືກເກັບໄວ້ໃນແຖບ "ປະຫວັດຮອບກ່ອນໜ້າ (Renew History)"
                </div>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-2xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-[#DC2626]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-4 py-3.5 sm:px-6 bg-white/80 border-t border-zinc-200/70 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="btn-tactile min-h-[44px] px-5 py-2.5 rounded-full bg-white border border-zinc-200 text-xs sm:text-sm font-medium text-[#4B5563] hover:text-[#18181B] cursor-pointer"
            >
              ຍົກເລີກ
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting || effectiveNewPrincipal <= 0 || !customValidation.valid || !idValid}
              className="btn-tactile min-h-[44px] px-6 py-2.5 rounded-full bg-[#18181B] hover:bg-[#27272A] disabled:bg-zinc-300 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer shadow-md"
            >
              <Banknote className="w-4 h-4 text-[#F59E0B] shrink-0" aria-hidden="true" />
              <span>
                {isSubmitting ? 'ກຳລັງບັນທຶກ...' : 'ຢືນຢັນອ່ວຍບັນຊີ / ເປີດຮອບໃໝ່'}
              </span>
            </button>
          </div>
        </div>
      </div>

      <PhotoLightboxModal
        src={lightboxOpen && loan.customerPhoto ? loan.customerPhoto : null}
        customerName={loan.customerName}
        subtitle={`ສັນຍາ ${loan.id}`}
        onClose={() => setLightboxOpen(false)}
      />
    </>
  );
}
