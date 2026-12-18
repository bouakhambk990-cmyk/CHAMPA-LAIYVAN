import { AlertCircle, CalendarRange, ChevronDown, ChevronUp, RotateCcw, Save, X } from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  CollateralType,
  CurrencyCode,
  InterestDiscountMode,
  InterestMethod,
  LoanContract,
} from '../types/loan';
import {
  addPeriodDate,
  applyScheduleInterestDiscount,
  calculateCreditAnalysis,
  calculateEffectiveInterestRatePct,
  calculatePenaltyPercent,
  COLLATERAL_LABELS,
  CURRENCY_CODES,
  CURRENCY_CONFIG,
  deriveLoanStatus,
  formatCurrency,
  formatDateLao,
  formatMoneyInputText,
  formatNumberToInputText,
  formatPaymentScheduleSummary,
  generateAmortizationSchedule,
  getContractAddressDisplay,
  getContractPhoneDisplay,
  getContractPurposeDisplay,
  getEffectivePeriodRatePct,
  getFrequencyIntervalDays,
  getLoanTotalPaidInterest,
  getLoanTotalPaidPrincipal,
  getMonthlyInstallmentEquivalent,
  getScheduleDateRuleSummary,
  getTodayIso,
  MAX_SCHEDULE_CYCLE_DAYS,
  parseMoneyInputText,
  resolveCurrency,
  roundForCurrency,
  validateCustomScheduleTerms,
} from '../utils/loanMath';
import { CustomerPhotoPicker } from './CustomerPhotoPicker';
import { InterestDiscountControl, parseInterestDiscountInput } from './InterestDiscountControl';

interface EditLoanModalProps {
  loan: LoanContract | null;
  onClose: () => void;
  onSave: (updatedLoan: LoanContract) => void;
}

function sanitizeDecimalText(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  if (!cleaned) return '';
  const firstDot = cleaned.indexOf('.');
  if (firstDot === -1) return cleaned;
  return (
    cleaned.slice(0, firstDot + 1) +
    cleaned.slice(firstDot + 1).replace(/\./g, '')
  );
}

function sanitizeScheduleIntText(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 3);
  if (!digits) return '';
  const num = parseInt(digits, 10);
  return num > 0 ? String(num) : '';
}

export function EditLoanModal({ loan, onClose, onSave }: EditLoanModalProps) {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerPhoto, setCustomerPhoto] = useState<string | undefined>(undefined);
  const [villageDistrict, setVillageDistrict] = useState('');
  const [purpose, setPurpose] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('LAK');
  const [principalInput, setPrincipalInput] = useState('');
  const [interestRateInput, setInterestRateInput] = useState('');
  const [penaltyAmountInput, setPenaltyAmountInput] = useState('');
  const [interestMethod, setInterestMethod] = useState<InterestMethod>('reducing');
  const [termCountInput, setTermCountInput] = useState('5');
  const [daysPerInstallmentInput, setDaysPerInstallmentInput] = useState('5');
  const [startDate, setStartDate] = useState('');
  const [customDueDates, setCustomDueDates] = useState<Record<number, string>>({});
  const [showDateEditor, setShowDateEditor] = useState(false);

  const [interestDiscountEnabled, setInterestDiscountEnabled] = useState(false);
  const [interestDiscountMode, setInterestDiscountMode] = useState<InterestDiscountMode>('amount');
  const [interestDiscountValueInput, setInterestDiscountValueInput] = useState('');

  const [collateralType, setCollateralType] = useState<CollateralType>('land_title');
  const [collateralDesc, setCollateralDesc] = useState('');
  const [collateralValueInput, setCollateralValueInput] = useState('');

  const [monthlyIncomeInput, setMonthlyIncomeInput] = useState('');
  const [monthlyExpensesInput, setMonthlyExpensesInput] = useState('');

  useEffect(() => {
    if (!loan) return;
    const cur = resolveCurrency(loan.currency);
    setCustomerName(loan.customerName);
    setCustomerPhone(getContractPhoneDisplay(loan.customerPhone));
    setCustomerPhoto(loan.customerPhoto);
    setVillageDistrict(getContractAddressDisplay(loan.villageDistrict));
    setPurpose(getContractPurposeDisplay(loan.purpose));
    setCurrency(cur);
    setPrincipalInput(formatNumberToInputText(loan.principalAmount, cur));
    setInterestRateInput(String(loan.monthlyInterestRate ?? 0));

    const firstDue = loan.schedule[0]?.totalDue || loan.principalAmount;
    const initialPenaltyAmt =
      typeof loan.dailyPenaltyAmount === 'number'
        ? loan.dailyPenaltyAmount
        : loan.dailyPenaltyRate && loan.dailyPenaltyRate > 0
          ? roundForCurrency(firstDue * (loan.dailyPenaltyRate / 100), cur)
          : 0;
    setPenaltyAmountInput(formatNumberToInputText(initialPenaltyAmt, cur));

    setInterestMethod(loan.interestMethod);
    const initialIntervalDays = getFrequencyIntervalDays(loan.frequency, loan.customIntervalDays);
    setTermCountInput(String(Math.max(1, loan.termCount || loan.schedule.length || 1)));
    setDaysPerInstallmentInput(String(initialIntervalDays));
    setStartDate(loan.startDate);

    const detectedOverrides: Record<number, string> = {};
    loan.schedule.forEach((row) => {
      const autoDate = addPeriodDate(
        loan.startDate,
        row.installmentNo,
        loan.frequency,
        loan.customIntervalDays
      );
      if (row.dueDate && row.dueDate !== autoDate) {
        detectedOverrides[row.installmentNo] = row.dueDate;
      }
    });
    setCustomDueDates(detectedOverrides);
    setShowDateEditor(false);

    const discEnabled = Boolean(loan.interestDiscountEnabled);
    const discMode: InterestDiscountMode =
      loan.interestDiscountMode === 'percent' ? 'percent' : 'amount';
    const discVal = loan.interestDiscountValue ?? 0;
    setInterestDiscountEnabled(discEnabled);
    setInterestDiscountMode(discMode);
    setInterestDiscountValueInput(
      discEnabled && discVal > 0
        ? discMode === 'percent'
          ? String(discVal)
          : formatNumberToInputText(discVal, cur)
        : ''
    );

    setCollateralType(loan.collateral?.type ?? 'none');
    setCollateralDesc(loan.collateral?.description ?? '');
    setCollateralValueInput(formatNumberToInputText(loan.collateral?.estimatedValue, cur));
    setMonthlyIncomeInput(formatNumberToInputText(loan.creditAnalysis?.monthlyIncome, cur));
    setMonthlyExpensesInput(formatNumberToInputText(loan.creditAnalysis?.monthlyExpenses, cur));
  }, [loan]);

  const allowDecimals = false;
  const unitName = CURRENCY_CONFIG[currency].unitName;
  const parsedPrincipal = parseMoneyInputText(principalInput, allowDecimals);
  const parsedRate =
    interestRateInput === '' ? 0 : Math.max(0, Math.min(100, Number(interestRateInput) || 0));
  const parsedPenaltyAmount = parseMoneyInputText(penaltyAmountInput, allowDecimals);
  const parsedCollateralVal = parseMoneyInputText(collateralValueInput, allowDecimals);
  const parsedIncome = parseMoneyInputText(monthlyIncomeInput, allowDecimals);
  const parsedExpenses = parseMoneyInputText(monthlyExpensesInput, allowDecimals);

  const originalTermCount = loan ? Math.max(1, loan.termCount || loan.schedule.length || 1) : 5;
  const originalIntervalDays = loan
    ? getFrequencyIntervalDays(loan.frequency, loan.customIntervalDays)
    : 5;

  const rawTermCount = termCountInput === '' ? 0 : parseInt(termCountInput, 10) || 0;
  const rawDaysPerInstallment =
    daysPerInstallmentInput === '' ? 0 : parseInt(daysPerInstallmentInput, 10) || 0;
  const scheduleTermsEdited =
    rawTermCount !== originalTermCount || rawDaysPerInstallment !== originalIntervalDays;
  const isUntouchedLegacyOverLimit =
    !scheduleTermsEdited && originalTermCount * originalIntervalDays > MAX_SCHEDULE_CYCLE_DAYS;

  const scheduleValidation = validateCustomScheduleTerms(rawTermCount, rawDaysPerInstallment);
  const isScheduleBlocked = !scheduleValidation.valid && !isUntouchedLegacyOverLimit;
  const activeTermCount = scheduleValidation.termCount;
  const activeDaysPerInstallment = scheduleValidation.daysPerInstallment;
  const totalCycleDays = scheduleValidation.totalDays;
  const scheduleSummaryText =
    activeTermCount >= 1 && activeDaysPerInstallment >= 1
      ? formatPaymentScheduleSummary(activeTermCount, activeDaysPerInstallment)
      : null;
  const dateRuleSummary =
    activeDaysPerInstallment >= 1
      ? getScheduleDateRuleSummary('custom', activeDaysPerInstallment)
      : `ຜົນລວມຈຳນວນວັນຕ້ອງບໍ່ເກີນ ${MAX_SCHEDULE_CYCLE_DAYS} ວັນຕໍ່ເດືອນ`;
  const customDateCount = Object.keys(customDueDates).length;

  const handleDueDateChange = (installmentNo: number, nextDate: string) => {
    setCustomDueDates((prev) => {
      if (!nextDate) {
        const copy = { ...prev };
        delete copy[installmentNo];
        return copy;
      }
      return { ...prev, [installmentNo]: nextDate };
    });
  };

  const parsedDiscountValue = parseInterestDiscountInput(
    interestDiscountMode,
    interestDiscountValueInput
  );

  const previewScheduleResult = useMemo(() => {
    if (
      parsedPrincipal <= 0 ||
      isScheduleBlocked ||
      activeTermCount < 1 ||
      activeDaysPerInstallment < 1
    ) {
      return {
        firstInstallment: 0,
        originalTotalInterest: 0,
        netTotalInterest: 0,
        effectiveInterestPct: 0,
        periodRatePct: 0,
        schedule: [],
      };
    }
    const rows = generateAmortizationSchedule({
      principalAmount: parsedPrincipal,
      monthlyInterestRate: parsedRate,
      termCount: activeTermCount,
      interestMethod,
      frequency: isUntouchedLegacyOverLimit && loan ? loan.frequency : 'custom',
      customIntervalDays:
        isUntouchedLegacyOverLimit && loan ? loan.customIntervalDays : activeDaysPerInstallment,
      startDate: startDate || getTodayIso(),
      currency,
      customDueDates,
    });
    const discounted = applyScheduleInterestDiscount({
      schedule: rows,
      enabled: interestDiscountEnabled,
      mode: interestDiscountMode,
      value: parsedDiscountValue,
      currency,
    });
    const netTotalInterest = discounted.schedule.reduce((s, r) => s + r.interestDue, 0);
    return {
      firstInstallment: discounted.schedule[0]?.totalDue ?? 0,
      originalTotalInterest: discounted.originalTotalInterest,
      netTotalInterest,
      effectiveInterestPct: calculateEffectiveInterestRatePct(parsedPrincipal, netTotalInterest),
      periodRatePct: getEffectivePeriodRatePct(parsedRate, activeTermCount, interestMethod),
      schedule: discounted.schedule,
    };
  }, [
    parsedPrincipal,
    parsedRate,
    isScheduleBlocked,
    activeTermCount,
    activeDaysPerInstallment,
    isUntouchedLegacyOverLimit,
    loan,
    interestMethod,
    startDate,
    currency,
    customDueDates,
    interestDiscountEnabled,
    interestDiscountMode,
    parsedDiscountValue,
  ]);

  if (!loan) return null;

  const penaltyReferenceAmount =
    previewScheduleResult.firstInstallment > 0
      ? previewScheduleResult.firstInstallment
      : parsedPrincipal || loan.principalAmount;
  const livePenaltyRatePct = calculatePenaltyPercent(parsedPenaltyAmount, penaltyReferenceAmount);

  const handleCurrencyChange = (nextCur: CurrencyCode) => {
    setCurrency(nextCur);
    setPrincipalInput((prev) => formatMoneyInputText(prev, false));
    setPenaltyAmountInput((prev) => formatMoneyInputText(prev, false));
    if (interestDiscountMode === 'amount') {
      setInterestDiscountValueInput((prev) => formatMoneyInputText(prev, false));
    }
    setCollateralValueInput((prev) => formatMoneyInputText(prev, false));
    setMonthlyIncomeInput((prev) => formatMoneyInputText(prev, false));
    setMonthlyExpensesInput((prev) => formatMoneyInputText(prev, false));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isScheduleBlocked) return;

    const cleanPrincipal = Math.max(1, parsedPrincipal || loan.principalAmount);
    const cleanRate = Math.max(0, Math.min(100, parsedRate));
    const nextFrequency = isUntouchedLegacyOverLimit ? loan.frequency : 'custom';
    const nextCustomDays = isUntouchedLegacyOverLimit
      ? loan.customIntervalDays
      : activeDaysPerInstallment;
    const cleanTerm = isUntouchedLegacyOverLimit ? originalTermCount : activeTermCount;
    const todayIso = getTodayIso();
    const termsChanged =
      cleanPrincipal !== loan.principalAmount ||
      cleanRate !== loan.monthlyInterestRate ||
      cleanTerm !== loan.termCount ||
      interestMethod !== loan.interestMethod ||
      nextFrequency !== loan.frequency ||
      nextCustomDays !== loan.customIntervalDays ||
      startDate !== loan.startDate ||
      currency !== resolveCurrency(loan.currency);

    const discountChanged =
      Boolean(interestDiscountEnabled) !== Boolean(loan.interestDiscountEnabled) ||
      (interestDiscountEnabled &&
        (interestDiscountMode !== (loan.interestDiscountMode ?? 'amount') ||
          parsedDiscountValue !== (loan.interestDiscountValue ?? 0)));

    let nextSchedule = loan.schedule;
    let totalPrincipalPaid = loan.totalPrincipalPaid;
    let totalInterestPaid = loan.totalInterestPaid;
    let nextOriginalTotalInterest = loan.originalTotalInterest;
    let nextInterestDiscountAmount = loan.interestDiscountAmount;

    if (termsChanged) {
      const previouslyPaidCount = loan.schedule.filter((r) => r.status === 'paid').length;
      const regenerated = generateAmortizationSchedule({
        principalAmount: cleanPrincipal,
        monthlyInterestRate: cleanRate,
        termCount: cleanTerm,
        interestMethod,
        frequency: nextFrequency,
        customIntervalDays: nextCustomDays,
        startDate: startDate || loan.startDate,
        currency,
        customDueDates,
      });

      const discounted = applyScheduleInterestDiscount({
        schedule: regenerated,
        enabled: interestDiscountEnabled,
        mode: interestDiscountMode,
        value: parsedDiscountValue,
        currency,
      });

      nextOriginalTotalInterest = discounted.originalTotalInterest;
      nextInterestDiscountAmount = discounted.discountAmount;

      nextSchedule = discounted.schedule.map((row, idx) => {
        const prevRow = loan.schedule[idx];
        if (idx < previouslyPaidCount && prevRow?.status === 'paid') {
          return {
            ...row,
            status: 'paid' as const,
            paidAmount: prevRow.paidAmount ?? row.totalDue,
            paidPrincipal: row.principalDue,
            paidInterest: row.interestDue,
            ...(typeof prevRow.lateFeePaid === 'number' ? { lateFeePaid: prevRow.lateFeePaid } : {}),
            paidAt: prevRow.paidAt ?? `${row.dueDate}T10:00:00`,
          };
        }
        if (row.dueDate < todayIso) {
          return { ...row, status: 'overdue' as const };
        }
        return row;
      });
      totalPrincipalPaid = getLoanTotalPaidPrincipal(nextSchedule);
      totalInterestPaid = getLoanTotalPaidInterest(nextSchedule);
    } else {
      const baseSchedule = discountChanged
        ? applyScheduleInterestDiscount({
            schedule: loan.schedule,
            enabled: interestDiscountEnabled,
            mode: interestDiscountMode,
            value: parsedDiscountValue,
            currency,
          })
        : null;

      if (baseSchedule) {
        nextOriginalTotalInterest = baseSchedule.originalTotalInterest;
        nextInterestDiscountAmount = baseSchedule.discountAmount;
      }

      const workingRows = baseSchedule ? baseSchedule.schedule : loan.schedule;
      const targetStart = startDate || loan.startDate;
      let anyDateUpdated = false;
      const dateUpdatedRows = workingRows.map((row) => {
        const targetDate =
          customDueDates[row.installmentNo] ||
          addPeriodDate(targetStart, row.installmentNo, nextFrequency, nextCustomDays);
        if (targetDate !== row.dueDate) {
          anyDateUpdated = true;
          const nextStatus =
            row.status === 'paid' || row.status === 'partial'
              ? row.status
              : targetDate < todayIso
                ? ('overdue' as const)
                : ('pending' as const);
          return { ...row, dueDate: targetDate, status: nextStatus };
        }
        return row;
      });

      if (anyDateUpdated || baseSchedule) {
        nextSchedule = dateUpdatedRows;
        totalPrincipalPaid = getLoanTotalPaidPrincipal(nextSchedule);
        totalInterestPaid = getLoanTotalPaidInterest(nextSchedule);
      }
    }

    const firstDue = nextSchedule[0]?.totalDue ?? cleanPrincipal;
    const monthlyEquivalent = getMonthlyInstallmentEquivalent(
      firstDue,
      nextFrequency,
      nextCustomDays,
      cleanTerm
    );
    const hasCreditInputs = parsedIncome > 0;
    const creditAnalysis = hasCreditInputs
      ? calculateCreditAnalysis({
          monthlyIncome: Math.max(0, parsedIncome),
          monthlyExpenses: Math.max(0, parsedExpenses),
          monthlyInstallmentEquivalent: monthlyEquivalent,
          principalAmount: cleanPrincipal,
          collateralValue: collateralType === 'none' ? 0 : Math.max(0, parsedCollateralVal),
          collateralType,
          currency,
        })
      : undefined;

    const cleanColVal = collateralType === 'none' ? 0 : Math.max(0, parsedCollateralVal);
    const hasCollateralInput =
      collateralType !== 'none' && (collateralDesc.trim() !== '' || cleanColVal > 0);
    const ltvRatio =
      cleanColVal > 0 ? Math.round((cleanPrincipal / cleanColVal) * 1000) / 10 : 100;

    const computedPenaltyPct = Math.min(
      100,
      calculatePenaltyPercent(parsedPenaltyAmount, firstDue)
    );

    const updatedLoan: LoanContract = {
      ...loan,
      customerName: customerName.trim() || loan.customerName,
      customerPhone: customerPhone.trim(),
      customerPhoto: customerPhoto || undefined,
      villageDistrict: villageDistrict.trim(),
      purpose: purpose.trim(),
      currency,
      principalAmount: cleanPrincipal,
      monthlyInterestRate: cleanRate,
      interestRateBasis: termsChanged ? 'total_contract' : (loan.interestRateBasis ?? 'total_contract'),
      termCount: cleanTerm,
      interestMethod,
      frequency: nextFrequency,
      customIntervalDays: nextCustomDays,
      startDate: startDate || loan.startDate,
      dailyPenaltyAmount: parsedPenaltyAmount,
      dailyPenaltyRate: computedPenaltyPct,
      interestDiscountEnabled,
      interestDiscountMode: interestDiscountEnabled ? interestDiscountMode : undefined,
      interestDiscountValue: interestDiscountEnabled ? parsedDiscountValue : undefined,
      ...(typeof nextOriginalTotalInterest === 'number'
        ? { originalTotalInterest: nextOriginalTotalInterest }
        : {}),
      ...(typeof nextInterestDiscountAmount === 'number'
        ? { interestDiscountAmount: nextInterestDiscountAmount }
        : {}),
      approvalStatus: 'approved',
      schedule: nextSchedule,
      totalPrincipalPaid,
      totalInterestPaid,
      status: loan.earlyPayoffClosed ? 'closed' : deriveLoanStatus(nextSchedule, todayIso),
      creditAnalysis,
      collateral: hasCollateralInput
        ? {
            type: collateralType,
            description: collateralDesc.trim() || COLLATERAL_LABELS[collateralType],
            estimatedValue: cleanColVal,
            ltvRatio,
            verified: true,
          }
        : undefined,
    };

    onSave(updatedLoan);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/40 backdrop-blur-sm p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-loan-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-[95vw] sm:w-full sm:max-w-2xl bg-white/88 backdrop-blur-2xl rounded-3xl border border-white/90 p-4 sm:p-6 space-y-5 max-h-[88vh] overflow-y-auto overscroll-contain shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="edit-loan-title" className="text-base sm:text-lg font-bold text-[#18181B]">
              ແກ້ໄຂຂໍ້ມູນສັນຍາ ແລະ ລູກຄ້າ
            </h2>
            <p className="text-xs text-[#B45309] mt-0.5 font-num tabular-nums font-semibold">{loan.id}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ປິດ"
            className="btn-tactile min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-white/80 border border-white/90 text-[#4B5563] hover:text-[#18181B] hover:bg-white cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Customer Info */}
        <div className="space-y-3">
          <h3 className="text-xs font-semibold text-[#18181B] uppercase tracking-wide">
            ຂໍ້ມູນລູກຄ້າ
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#4B5563] mb-1">ຊື່ ແລະ ນາມສະກຸນ</label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="ປ້ອນຊື່ ແລະ ນາມສະກຸນ"
                className="w-full px-3.5 py-2 min-h-[44px] text-sm text-[#18181B] bg-white/85 border border-white/90 rounded-xl shadow-xs placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706] transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4B5563] mb-1">ເບີໂທລະສັບ</label>
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="ເຊັ່ນ: 020 xxxx xxxx (ຖ້າມີ)"
                className="w-full px-3.5 py-2 min-h-[44px] text-sm font-num tabular-nums text-[#18181B] bg-white/85 border border-white/90 rounded-xl shadow-xs placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706] transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4B5563] mb-1">ບ້ານ / ເມືອງ</label>
              <input
                type="text"
                value={villageDistrict}
                onChange={(e) => setVillageDistrict(e.target.value)}
                placeholder="ປ້ອນບ້ານ, ເມືອງ (ຖ້າມີ)"
                className="w-full px-3.5 py-2 min-h-[44px] text-sm text-[#18181B] bg-white/85 border border-white/90 rounded-xl shadow-xs placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706] transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4B5563] mb-1">ເປົ້າໝາຍການກູ້</label>
              <input
                type="text"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="ປ້ອນຈຸດປະສົງການກູ້ (ຖ້າມີ)"
                className="w-full px-3.5 py-2 min-h-[44px] text-sm text-[#18181B] bg-white/85 border border-white/90 rounded-xl shadow-xs placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706] transition-colors"
              />
            </div>
          </div>
          <CustomerPhotoPicker
            value={customerPhoto}
            customerName={customerName}
            onChange={setCustomerPhoto}
            compact
          />
        </div>

        {/* Loan Terms */}
        <div className="space-y-3 pt-3 border-t border-zinc-200/70">
          <h3 className="text-xs font-semibold text-[#18181B] uppercase tracking-wide">
            ເງື່ອນໄຂສັນຍາສິນເຊື່ອ
          </h3>

          {/* Currency selector */}
          <div>
            <label className="block text-xs font-medium text-[#4B5563] mb-1.5">ສະກຸນເງິນ</label>
            <div className="grid grid-cols-3 gap-1 p-1 bg-white/55 border border-white/85 rounded-full shadow-xs">
              {CURRENCY_CODES.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => handleCurrencyChange(code)}
                  className={`py-2 px-2 min-h-[44px] text-xs font-semibold rounded-full transition-all whitespace-nowrap cursor-pointer ${
                    currency === code
                      ? 'bg-[#18181B] text-white shadow-sm'
                      : 'text-[#4B5563] hover:text-[#18181B] hover:bg-white/85'
                  }`}
                >
                  {CURRENCY_CONFIG[code].label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#4B5563] mb-1">
                ວົງເງິນກູ້ ({unitName})
              </label>
              <input
                type="text"
                inputMode={allowDecimals ? 'decimal' : 'numeric'}
                required
                value={principalInput}
                onChange={(e) => setPrincipalInput(formatMoneyInputText(e.target.value, allowDecimals))}
                placeholder={`ປ້ອນວົງເງິນກູ້ (${unitName})`}
                className="w-full px-3.5 py-2 min-h-[44px] text-sm font-num tabular-nums text-[#18181B] bg-white/85 border border-white/90 rounded-xl shadow-xs placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706] transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4B5563] mb-1">
                ດອກເບ້ຍ (% ຕໍ່ສັນຍາ)
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={interestRateInput}
                onChange={(e) => setInterestRateInput(sanitizeDecimalText(e.target.value))}
                placeholder="ເຊັ່ນ: 10 ຫຼື 20"
                className="w-full px-3.5 py-2 min-h-[44px] text-sm font-num tabular-nums text-[#18181B] bg-white/85 border border-white/90 rounded-xl shadow-xs placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706] transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4B5563] mb-1">ວິທີຄິດໄລ່ດອກເບ້ຍ</label>
              <select
                value={interestMethod}
                onChange={(e) => setInterestMethod(e.target.value as InterestMethod)}
                className="w-full px-3.5 py-2 min-h-[44px] text-sm text-[#18181B] bg-white/85 border border-white/90 rounded-xl shadow-xs focus:outline-none focus:ring-2 focus:ring-[#D97706] transition-colors"
              >
                <option value="reducing">ຫຼຸດຕົ້ນຫຼຸດດອກ (Reducing)</option>
                <option value="flat">ຄົງທີ່ (Flat Rate)</option>
              </select>
            </div>
            {previewScheduleResult.schedule.length > 0 && (
              <div className="sm:col-span-2 px-3 py-2 rounded-2xl bg-emerald-50/80 border border-emerald-200/80 text-xs text-[#047857] font-num tabular-nums flex flex-wrap items-center justify-between gap-2">
                <span>
                  ດອກເບ້ຍລວມ:{' '}
                  <strong>{formatCurrency(previewScheduleResult.netTotalInterest, currency)}</strong>{' '}
                  (ທຽບເທົ່າ <strong>{previewScheduleResult.effectiveInterestPct}%</strong>)
                </span>
                <span className="text-[11px] text-[#065F46]">
                  {interestMethod === 'flat'
                    ? `ສະເລ່ຍ ≈ ${previewScheduleResult.periodRatePct.toFixed(2)}%/ງວດ`
                    : `ຕົວຄູນຫຼຸດຕົ້ນ ≈ ${previewScheduleResult.periodRatePct.toFixed(3)}%/ງວດ`}
                </span>
              </div>
            )}
            <div className="sm:col-span-2 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="block text-xs font-medium text-[#4B5563]">
                  ຄວາມຖີ່ການຜ່ອນຊຳລະ
                </span>
                <span
                  className={`text-[11px] font-num tabular-nums font-semibold ${
                    isScheduleBlocked ? 'text-[#DC2626]' : 'text-[#B45309]'
                  }`}
                >
                  {totalCycleDays > 0
                    ? `ລວມ ${totalCycleDays}/${MAX_SCHEDULE_CYCLE_DAYS} ວັນ`
                    : `ສູງສຸດ ${MAX_SCHEDULE_CYCLE_DAYS} ວັນ/ເດືອນ`}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="edit-term-count-input"
                    className="block text-xs font-medium text-[#4B5563] mb-1"
                  >
                    ຈຳນວນງວດ
                  </label>
                  <div className="relative">
                    <input
                      id="edit-term-count-input"
                      type="text"
                      inputMode="numeric"
                      required
                      value={termCountInput}
                      onChange={(e) => {
                        setTermCountInput(sanitizeScheduleIntText(e.target.value));
                        setCustomDueDates({});
                      }}
                      placeholder="ເຊັ່ນ: 3, 5"
                      aria-invalid={isScheduleBlocked}
                      className={`w-full pl-3.5 pr-12 py-2 min-h-[44px] text-sm font-num tabular-nums font-semibold text-[#18181B] bg-white/85 rounded-xl shadow-xs placeholder:text-[#6B7280] placeholder:font-normal focus:outline-none focus:ring-2 transition-colors ${
                        isScheduleBlocked
                          ? 'border border-red-400 focus:ring-red-500'
                          : 'border border-white/90 focus:ring-[#D97706]'
                      }`}
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#6B7280]">
                      ງວດ
                    </span>
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="edit-days-per-installment-input"
                    className="block text-xs font-medium text-[#4B5563] mb-1"
                  >
                    ຈຳນວນວັນຕໍ່ງວດ
                  </label>
                  <div className="relative">
                    <input
                      id="edit-days-per-installment-input"
                      type="text"
                      inputMode="numeric"
                      required
                      value={daysPerInstallmentInput}
                      onChange={(e) => {
                        setDaysPerInstallmentInput(sanitizeScheduleIntText(e.target.value));
                        setCustomDueDates({});
                      }}
                      placeholder="ເຊັ່ນ: 3, 5"
                      aria-invalid={isScheduleBlocked}
                      className={`w-full pl-3.5 pr-11 py-2 min-h-[44px] text-sm font-num tabular-nums font-semibold text-[#18181B] bg-white/85 rounded-xl shadow-xs placeholder:text-[#6B7280] placeholder:font-normal focus:outline-none focus:ring-2 transition-colors ${
                        isScheduleBlocked
                          ? 'border border-red-400 focus:ring-red-500'
                          : 'border border-white/90 focus:ring-[#D97706]'
                      }`}
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#6B7280]">
                      ວັນ
                    </span>
                  </div>
                </div>
              </div>

              {isScheduleBlocked ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 p-2.5 rounded-2xl bg-red-50/95 border border-red-200/90 text-xs text-[#DC2626]"
                >
                  <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" aria-hidden="true" />
                  <span className="leading-relaxed font-medium">{scheduleValidation.error}</span>
                </div>
              ) : (
                <div className="p-2.5 rounded-2xl bg-amber-50/80 border border-amber-200/80 space-y-0.5">
                  <div className="text-xs font-semibold text-[#18181B] font-num tabular-nums">
                    {scheduleSummaryText}
                  </div>
                  <p className="text-[11px] text-[#B45309] font-num tabular-nums">
                    {dateRuleSummary}
                  </p>
                </div>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#4B5563] mb-1">ວັນທີເລີ່ມສັນຍາ</label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setCustomDueDates({});
                }}
                className="w-full px-3.5 py-2 min-h-[44px] text-sm font-num tabular-nums text-[#18181B] bg-white/85 border border-white/90 rounded-xl shadow-xs focus:outline-none focus:ring-2 focus:ring-[#D97706] transition-colors"
              />
            </div>

            {/* Collapsible Per-Installment Due Date Editor */}
            {previewScheduleResult.schedule.length > 0 && (
              <div className="sm:col-span-2 rounded-2xl bg-white/60 border border-white/85 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowDateEditor((prev) => !prev)}
                    className="inline-flex items-center gap-2 text-xs font-semibold text-[#18181B] hover:text-[#B45309] cursor-pointer"
                  >
                    <CalendarRange className="w-4 h-4 text-[#D97706] shrink-0" aria-hidden="true" />
                    <span>
                      ປັບແກ້ວັນທີຄົບກຳນົດແຕ່ລະງວດ ({previewScheduleResult.schedule.length} ງວດ)
                    </span>
                    {customDateCount > 0 && (
                      <span className="text-[11px] font-num tabular-nums text-[#B45309]">
                        · ປັບເອງ {customDateCount} ງວດ
                      </span>
                    )}
                    {showDateEditor ? (
                      <ChevronUp className="w-4 h-4 text-[#4B5563]" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#4B5563]" aria-hidden="true" />
                    )}
                  </button>
                  {customDateCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setCustomDueDates({})}
                      className="btn-tactile inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#B45309] bg-amber-50/90 border border-amber-200/80 hover:bg-amber-100/90 rounded-full cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>ຄືນຄ່າວັນທີ</span>
                    </button>
                  )}
                </div>

                {showDateEditor && (
                  <div className="max-h-56 overflow-y-auto overscroll-contain space-y-1.5 pt-1 border-t border-zinc-200/70">
                    {previewScheduleResult.schedule.map((row, idx) => {
                      const prevStatus = loan.schedule[idx]?.status;
                      const isEdited = Boolean(customDueDates[row.installmentNo]);
                      return (
                        <div
                          key={row.installmentNo}
                          className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/75 border border-white/90 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-num tabular-nums font-bold text-[#B45309] w-8">
                              #{row.installmentNo}
                            </span>
                            <span className="font-num tabular-nums text-[#4B5563]">
                              {formatCurrency(row.totalDue, currency)}
                            </span>
                            {prevStatus === 'paid' && (
                              <span className="text-[10px] font-semibold text-[#047857]">
                                · ຈ່າຍແລ້ວ
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <input
                              type="date"
                              aria-label={`ວັນກຳນົດງວດທີ ${row.installmentNo}`}
                              value={row.dueDate}
                              onChange={(e) => handleDueDateChange(row.installmentNo, e.target.value)}
                              className={`px-2 py-1 text-xs font-num tabular-nums rounded-lg border focus:outline-none focus:ring-2 focus:ring-[#D97706] ${
                                isEdited
                                  ? 'bg-amber-50/90 border-amber-300 text-[#B45309] font-semibold'
                                  : 'bg-white border-zinc-200 text-[#18181B]'
                              }`}
                            />
                            <span className="hidden sm:inline text-[11px] font-num tabular-nums text-[#6B7280] w-20 text-right">
                              {formatDateLao(row.dueDate)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="sm:col-span-2">
              <InterestDiscountControl
                currency={currency}
                maxInterest={previewScheduleResult.originalTotalInterest}
                enabled={interestDiscountEnabled}
                mode={interestDiscountMode}
                valueInput={interestDiscountValueInput}
                onChangeEnabled={setInterestDiscountEnabled}
                onChangeMode={setInterestDiscountMode}
                onChangeValueInput={setInterestDiscountValueInput}
                compact
              />
            </div>

            <div className="sm:col-span-2">
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-medium text-[#4B5563]">
                  ຄ່າປັບໃໝ ({unitName} / ມື້ຊັກຊ້າ)
                </label>
                <span className="text-xs font-num tabular-nums font-semibold text-[#B45309]">
                  ຄິດເປັນ {parsedPenaltyAmount > 0 && penaltyReferenceAmount > 0 ? `${livePenaltyRatePct}%` : '0%'}
                </span>
              </div>
              <input
                type="text"
                inputMode={allowDecimals ? 'decimal' : 'numeric'}
                value={penaltyAmountInput}
                onChange={(e) =>
                  setPenaltyAmountInput(formatMoneyInputText(e.target.value, allowDecimals))
                }
                placeholder={`ປ້ອນຄ່າປັບໃໝຕໍ່ມື້ (${unitName})`}
                className="w-full px-3.5 py-2 min-h-[44px] text-sm font-num tabular-nums text-[#18181B] bg-white/85 border border-white/90 rounded-xl shadow-xs placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706] transition-colors"
              />
              <p className="text-[11px] text-[#4B5563] mt-1 font-num tabular-nums">
                {parsedPenaltyAmount > 0 && penaltyReferenceAmount > 0
                  ? `ຄ່າປັບໃໝ ${formatCurrency(parsedPenaltyAmount, currency)}/ມື້ ≈ ${livePenaltyRatePct}% ຂອງຄ່າງວດທຳອິດ`
                  : 'ປ່ອຍວ່າງຖ້າບໍ່ຄິດຄ່າປັບໃໝ (0%)'}
              </p>
            </div>
          </div>
        </div>

        {/* Income & Collateral */}
        <div className="space-y-3 pt-3 border-t border-zinc-200/70">
          <h3 className="text-xs font-semibold text-[#18181B] uppercase tracking-wide">
            ຫຼັກຊັບຄ້ຳປະກັນ & ລາຍຮັບ
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#4B5563] mb-1">ປະເພດຫຼັກຊັບ</label>
              <select
                value={collateralType}
                onChange={(e) => setCollateralType(e.target.value as CollateralType)}
                className="w-full px-3.5 py-2 min-h-[44px] text-sm text-[#18181B] bg-white/85 border border-white/90 rounded-xl shadow-xs focus:outline-none focus:ring-2 focus:ring-[#D97706] transition-colors"
              >
                {Object.entries(COLLATERAL_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4B5563] mb-1">
                ມູນຄ່າປະເມີນ ({unitName})
              </label>
              <input
                type="text"
                inputMode={allowDecimals ? 'decimal' : 'numeric'}
                value={collateralValueInput}
                onChange={(e) =>
                  setCollateralValueInput(formatMoneyInputText(e.target.value, allowDecimals))
                }
                placeholder={`ປ້ອນມູນຄ່າປະເມີນ (${unitName})`}
                className="w-full px-3.5 py-2 min-h-[44px] text-sm font-num tabular-nums text-[#18181B] bg-white/85 border border-white/90 rounded-xl shadow-xs placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706] transition-colors"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#4B5563] mb-1">ລາຍລະອຽດຫຼັກຊັບ</label>
              <input
                type="text"
                value={collateralDesc}
                onChange={(e) => setCollateralDesc(e.target.value)}
                placeholder="ປ້ອນລາຍລະອຽດຫຼັກຊັບຄ້ຳປະກັນ"
                className="w-full px-3.5 py-2 min-h-[44px] text-sm text-[#18181B] bg-white/85 border border-white/90 rounded-xl shadow-xs placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706] transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4B5563] mb-1">
                ລາຍຮັບ/ເດືອນ ({unitName})
              </label>
              <input
                type="text"
                inputMode={allowDecimals ? 'decimal' : 'numeric'}
                value={monthlyIncomeInput}
                onChange={(e) =>
                  setMonthlyIncomeInput(formatMoneyInputText(e.target.value, allowDecimals))
                }
                placeholder={`ປ້ອນລາຍຮັບຕໍ່ເດືອນ (${unitName})`}
                className="w-full px-3.5 py-2 min-h-[44px] text-sm font-num tabular-nums text-[#18181B] bg-white/85 border border-white/90 rounded-xl shadow-xs placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706] transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4B5563] mb-1">
                ລາຍຈ່າຍ/ເດືອນ ({unitName})
              </label>
              <input
                type="text"
                inputMode={allowDecimals ? 'decimal' : 'numeric'}
                value={monthlyExpensesInput}
                onChange={(e) =>
                  setMonthlyExpensesInput(formatMoneyInputText(e.target.value, allowDecimals))
                }
                placeholder={`ປ້ອນລາຍຈ່າຍຕໍ່ເດືອນ (${unitName})`}
                className="w-full px-3.5 py-2 min-h-[44px] text-sm font-num tabular-nums text-[#18181B] bg-white/85 border border-white/90 rounded-xl shadow-xs placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706] transition-colors"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-3 border-t border-zinc-200/70">
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile min-h-[44px] px-5 py-2 text-sm font-medium text-[#18181B] bg-white/80 border border-white/90 hover:bg-white rounded-full cursor-pointer shadow-xs"
          >
            ຍົກເລີກ
          </button>
          <button
            type="submit"
            disabled={isScheduleBlocked}
            className="btn-tactile min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-[#18181B] hover:bg-[#27272A] rounded-full inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed shadow-sm"
          >
            <Save className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />
            <span>ບັນທຶກການແກ້ໄຂ</span>
          </button>
        </div>
      </form>
    </div>
  );
}
