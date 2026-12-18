import {
  AlertCircle,
  AlertTriangle,
  Calculator,
  CalendarRange,
  Check,
  CheckCircle2,
  Download,
  FilePlus2,
  Landmark,
  Loader2,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { FormEvent, useMemo, useRef, useState } from 'react';
import {
  CollateralType,
  CurrencyCode,
  InterestDiscountMode,
  InterestMethod,
  LoanContract,
  StaffOfficer,
} from '../types/loan';
import {
  applyScheduleInterestDiscount,
  calculateCreditAnalysis,
  calculateEffectiveInterestRatePct,
  calculatePenaltyPercent,
  COLLATERAL_LABELS,
  createInternalLoanId,
  CURRENCY_CODES,
  CURRENCY_CONFIG,
  formatCurrency,
  formatDateLao,
  formatDateTimeLao,
  formatMoneyInputText,
  formatPaymentScheduleSummary,
  generateAmortizationSchedule,
  generateRecycledContractId,
  getEffectivePeriodRatePct,
  getLoanDocKey,
  getMonthlyInstallmentEquivalent,
  getScheduleDateRuleSummary,
  getTodayIso,
  MAX_SCHEDULE_CYCLE_DAYS,
  parseMoneyInputText,
  resolveCurrency,
  validateCustomScheduleTerms,
} from '../utils/loanMath';
import { drawCustomerPhotoOnCanvas, loadImageFromSrc } from '../utils/imageCompression';
import { drawChampaLogoOnCanvas, loadChampaLogoImage } from './ChampaLogo';
import { CustomerPhotoPicker } from './CustomerPhotoPicker';
import { InterestDiscountControl, parseInterestDiscountInput } from './InterestDiscountControl';
import { ScrollReveal } from './ScrollReveal';
import { TactileIconBadge } from './TactileIconBadge';

interface LoanSimulatorViewProps {
  currentOfficer: StaffOfficer;
  isOfflineMode: boolean;
  canCreateLoans?: boolean;
  existingLoans?: LoanContract[];
  onCreateLoan: (loan: LoanContract, recycledFromLoan?: LoanContract) => Promise<void> | void;
}

const RECENT_DUPLICATE_WINDOW_MS = 24 * 60 * 60 * 1000;
const SAME_NAME_SHORT_WINDOW_MS = 15 * 60 * 1000;

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizePhone(value: string): string {
  return value.replace(/\D/g, '');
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

export function LoanSimulatorView({
  currentOfficer,
  isOfflineMode,
  canCreateLoans = true,
  existingLoans = [],
  onCreateLoan,
}: LoanSimulatorViewProps) {
  const todayIso = getTodayIso();
  const scheduleRef = useRef<HTMLDivElement | null>(null);
  const customerNameInputRef = useRef<HTMLInputElement | null>(null);
  const isSavingRef = useRef(false);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerPhoto, setCustomerPhoto] = useState<string | undefined>(undefined);
  const [includePhotoInPng, setIncludePhotoInPng] = useState(true);
  const [villageDistrict, setVillageDistrict] = useState('');
  const [purpose, setPurpose] = useState('');

  const [currency, setCurrency] = useState<CurrencyCode>('LAK');
  const [principalInput, setPrincipalInput] = useState('');
  const [interestRateInput, setInterestRateInput] = useState('');
  const [penaltyAmountInput, setPenaltyAmountInput] = useState('');
  const [interestMethod, setInterestMethod] = useState<InterestMethod>('reducing');
  const [termCountInput, setTermCountInput] = useState('5');
  const [daysPerInstallmentInput, setDaysPerInstallmentInput] = useState('5');
  const [startDate, setStartDate] = useState<string>(todayIso);
  const [customDueDates, setCustomDueDates] = useState<Record<number, string>>({});
  const [savedPreviewPng, setSavedPreviewPng] = useState(false);

  // Interest Discount inputs
  const [interestDiscountEnabled, setInterestDiscountEnabled] = useState(false);
  const [interestDiscountMode, setInterestDiscountMode] = useState<InterestDiscountMode>('amount');
  const [interestDiscountValueInput, setInterestDiscountValueInput] = useState('');

  // Credit Scoring & DTI inputs
  const [monthlyIncomeInput, setMonthlyIncomeInput] = useState('');
  const [monthlyExpensesInput, setMonthlyExpensesInput] = useState('');

  // Collateral inputs
  const [collateralType, setCollateralType] = useState<CollateralType>('none');
  const [collateralDesc, setCollateralDesc] = useState('');
  const [collateralValueInput, setCollateralValueInput] = useState('');

  const [isSaving, setIsSaving] = useState(false);
  const [recentSavedLoans, setRecentSavedLoans] = useState<LoanContract[]>([]);
  const [duplicateConfirmedKey, setDuplicateConfirmedKey] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const allowDecimals = false;
  const currencyMeta = CURRENCY_CONFIG[currency];
  const unitName = currencyMeta.unitName;

  const principalAmount = parseMoneyInputText(principalInput, allowDecimals);
  const monthlyInterestRate =
    interestRateInput === '' ? 0 : Math.min(100, Number(interestRateInput) || 0);
  const penaltyAmount = parseMoneyInputText(penaltyAmountInput, allowDecimals);
  const monthlyIncome = parseMoneyInputText(monthlyIncomeInput, allowDecimals);
  const monthlyExpenses = parseMoneyInputText(monthlyExpensesInput, allowDecimals);
  const collateralValue = parseMoneyInputText(collateralValueInput, allowDecimals);

  const handleCurrencyChange = (nextCur: CurrencyCode) => {
    setCurrency(nextCur);
    setPrincipalInput((prev) => formatMoneyInputText(prev, false));
    setPenaltyAmountInput((prev) => formatMoneyInputText(prev, false));
    if (interestDiscountMode === 'amount') {
      setInterestDiscountValueInput((prev) => formatMoneyInputText(prev, false));
    }
    setMonthlyIncomeInput((prev) => formatMoneyInputText(prev, false));
    setMonthlyExpensesInput((prev) => formatMoneyInputText(prev, false));
    setCollateralValueInput((prev) => formatMoneyInputText(prev, false));
  };

  const rawTermCount = termCountInput === '' ? 0 : parseInt(termCountInput, 10) || 0;
  const rawDaysPerInstallment =
    daysPerInstallmentInput === '' ? 0 : parseInt(daysPerInstallmentInput, 10) || 0;
  const scheduleValidation = validateCustomScheduleTerms(rawTermCount, rawDaysPerInstallment);
  const isScheduleTermsValid = scheduleValidation.valid;
  const termCount = scheduleValidation.termCount;
  const daysPerInstallment = scheduleValidation.daysPerInstallment;
  const totalCycleDays = scheduleValidation.totalDays;
  const scheduleSummaryText = isScheduleTermsValid
    ? formatPaymentScheduleSummary(termCount, daysPerInstallment)
    : null;

  const baseSimulatedSchedule = useMemo(() => {
    if (!isScheduleTermsValid || principalAmount <= 0 || termCount <= 0 || daysPerInstallment <= 0) {
      return [];
    }
    return generateAmortizationSchedule({
      principalAmount,
      monthlyInterestRate,
      termCount,
      interestMethod,
      frequency: 'custom',
      customIntervalDays: daysPerInstallment,
      startDate: startDate || todayIso,
      currency,
      customDueDates,
    });
  }, [
    isScheduleTermsValid,
    principalAmount,
    monthlyInterestRate,
    termCount,
    daysPerInstallment,
    interestMethod,
    startDate,
    todayIso,
    currency,
    customDueDates,
  ]);

  const parsedDiscountValue = parseInterestDiscountInput(
    interestDiscountMode,
    interestDiscountValueInput
  );

  const discountedScheduleResult = useMemo(
    () =>
      applyScheduleInterestDiscount({
        schedule: baseSimulatedSchedule,
        enabled: interestDiscountEnabled,
        mode: interestDiscountMode,
        value: parsedDiscountValue,
        currency,
      }),
    [
      baseSimulatedSchedule,
      interestDiscountEnabled,
      interestDiscountMode,
      parsedDiscountValue,
      currency,
    ]
  );

  const simulatedSchedule = discountedScheduleResult.schedule;

  const totals = useMemo(() => {
    const totalPrincipal = simulatedSchedule.reduce((s, r) => s + r.principalDue, 0);
    const totalInterest = simulatedSchedule.reduce((s, r) => s + r.interestDue, 0);
    const totalPayable = simulatedSchedule.reduce((s, r) => s + r.totalDue, 0);
    const firstInstallment = simulatedSchedule[0]?.totalDue ?? 0;
    const effectiveInterestPct = calculateEffectiveInterestRatePct(totalPrincipal, totalInterest);
    const originalInterestPct = calculateEffectiveInterestRatePct(
      totalPrincipal,
      discountedScheduleResult.originalTotalInterest
    );
    return {
      totalPrincipal,
      totalInterest,
      originalTotalInterest: discountedScheduleResult.originalTotalInterest,
      discountAmount: discountedScheduleResult.discountAmount,
      totalPayable,
      firstInstallment,
      effectiveInterestPct,
      originalInterestPct,
    };
  }, [simulatedSchedule, discountedScheduleResult]);

  const penaltyReferenceAmount =
    totals.firstInstallment > 0 ? totals.firstInstallment : principalAmount;
  const livePenaltyRatePct = calculatePenaltyPercent(penaltyAmount, penaltyReferenceAmount);

  const hasCreditInputs = principalAmount > 0 && monthlyIncome > 0;

  const liveCreditAnalysis = useMemo(() => {
    const firstDue = simulatedSchedule[0]?.totalDue ?? 0;
    const monthlyInstallmentEquivalent =
      isScheduleTermsValid && daysPerInstallment > 0
        ? getMonthlyInstallmentEquivalent(firstDue, 'custom', daysPerInstallment, termCount)
        : 0;
    return calculateCreditAnalysis({
      monthlyIncome,
      monthlyExpenses,
      monthlyInstallmentEquivalent,
      principalAmount,
      collateralValue: collateralType === 'none' ? 0 : collateralValue,
      collateralType,
      currency,
    });
  }, [
    simulatedSchedule,
    isScheduleTermsValid,
    daysPerInstallment,
    termCount,
    monthlyIncome,
    monthlyExpenses,
    principalAmount,
    collateralValue,
    collateralType,
    currency,
  ]);

  const ltvRatio = useMemo(() => {
    if (collateralType === 'none' || collateralValue <= 0 || principalAmount <= 0) return 0;
    return Math.round((principalAmount / collateralValue) * 1000) / 10;
  }, [principalAmount, collateralValue, collateralType]);

  const periodRatePct =
    interestRateInput !== '' && isScheduleTermsValid && termCount > 0
      ? getEffectivePeriodRatePct(monthlyInterestRate, termCount, interestMethod)
      : null;
  const dateRuleSummary = isScheduleTermsValid
    ? getScheduleDateRuleSummary('custom', daysPerInstallment)
    : `ຜົນລວມຈຳນວນວັນຕ້ອງບໍ່ເກີນ ${MAX_SCHEDULE_CYCLE_DAYS} ວັນຕໍ່ເດືອນ (ເດືອນ 31 ວັນ ນັບ 30 ວັນ · ກຸມພາ 28–29 ວັນຕາມຈິງ)`;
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

  const allKnownLoans = useMemo(() => {
    const map = new Map<string, LoanContract>();
    const existingKeys = new Set(existingLoans.map((l) => getLoanDocKey(l)));
    const nowMs = Date.now();
    for (const loan of recentSavedLoans) {
      const key = getLoanDocKey(loan);
      const ageMs = nowMs - Date.parse(loan.createdAt);
      if (existingKeys.has(key) || (Number.isFinite(ageMs) && ageMs < 5000)) {
        map.set(key, loan);
      }
    }
    for (const loan of existingLoans) {
      const key = getLoanDocKey(loan);
      if (!map.has(key)) {
        map.set(key, loan);
      }
    }
    return Array.from(map.values());
  }, [existingLoans, recentSavedLoans]);

  const nextContractIdInfo = useMemo(
    () => generateRecycledContractId(allKnownLoans),
    [allKnownLoans]
  );

  const recentDuplicateMatch = useMemo(() => {
    const normalizedName = normalizeText(customerName);
    const normalizedPhone = normalizePhone(customerPhone);
    if (!normalizedName && normalizedPhone.length < 6) return null;

    const nowMs = Date.now();
    const candidates = allKnownLoans
      .filter((loan) => !loan.isDeleted)
      .filter((loan) => {
        const createdMs = Date.parse(loan.createdAt);
        return Number.isFinite(createdMs) && nowMs - createdMs <= RECENT_DUPLICATE_WINDOW_MS;
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    for (const loan of candidates) {
      const loanName = normalizeText(loan.customerName);
      const loanPhone = normalizePhone(loan.customerPhone);
      const loanCurrency = resolveCurrency(loan.currency);
      const ageMs = nowMs - Date.parse(loan.createdAt);

      const nameMatches = Boolean(normalizedName) && loanName === normalizedName;
      const phoneMatches =
        normalizedPhone.length >= 6 &&
        loanPhone.length >= 6 &&
        loanPhone !== '02000000000' &&
        loanPhone === normalizedPhone;
      const amountMatches =
        principalAmount > 0 && loan.principalAmount === principalAmount && loanCurrency === currency;

      if (nameMatches && amountMatches) {
        return { loan, reason: 'ຊື່ລູກຄ້າ ແລະ ວົງເງິນກູ້ຄືກັນ' };
      }
      if (phoneMatches && amountMatches) {
        return { loan, reason: 'ເບີໂທ ແລະ ວົງເງິນກູ້ຄືກັນ' };
      }
      if (nameMatches && phoneMatches) {
        return { loan, reason: 'ຊື່ລູກຄ້າ ແລະ ເບີໂທຄືກັນ' };
      }
      if (nameMatches && ageMs <= SAME_NAME_SHORT_WINDOW_MS) {
        return { loan, reason: 'ຫາກໍສ້າງສັນຍາໃຫ້ລູກຄ້າຊື່ດຽວກັນນີ້ບໍ່ດົນ' };
      }
    }

    return null;
  }, [allKnownLoans, customerName, customerPhone, principalAmount, currency]);

  const currentDuplicateKey = recentDuplicateMatch
    ? `${recentDuplicateMatch.loan.id}|${normalizeText(customerName)}|${normalizePhone(customerPhone)}|${principalAmount}|${currency}`
    : null;
  const isDuplicateConfirmed =
    Boolean(currentDuplicateKey) && duplicateConfirmedKey === currentDuplicateKey;

  const resetFormFields = () => {
    setCustomerName('');
    setCustomerPhone('');
    setCustomerPhoto(undefined);
    setVillageDistrict('');
    setPurpose('');
    setCurrency('LAK');
    setPrincipalInput('');
    setInterestRateInput('');
    setPenaltyAmountInput('');
    setInterestMethod('reducing');
    setTermCountInput('5');
    setDaysPerInstallmentInput('5');
    setStartDate(todayIso);
    setCustomDueDates({});
    setInterestDiscountEnabled(false);
    setInterestDiscountMode('amount');
    setInterestDiscountValueInput('');
    setMonthlyIncomeInput('');
    setMonthlyExpensesInput('');
    setCollateralType('none');
    setCollateralDesc('');
    setCollateralValueInput('');
    setDuplicateConfirmedKey(null);
  };

  const handleSimulate = () => {
    setSaveMessage(null);
    if (!isScheduleTermsValid) {
      setFormError(
        scheduleValidation.error ??
          `ຜົນລວມຈຳນວນວັນຕ້ອງບໍ່ເກີນ ${MAX_SCHEDULE_CYCLE_DAYS} ວັນຕໍ່ເດືອນ`
      );
      return;
    }
    if (principalAmount <= 0) {
      setFormError('ກະລຸນາປ້ອນວົງເງິນກູ້ຢືມກ່ອນຈຳລອງຕາຕະລາງ');
      return;
    }
    setFormError(null);
    scheduleRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSaving || isSavingRef.current) return;

    setSaveMessage(null);
    setFormError(null);

    if (!canCreateLoans) {
      setFormError(
        `ບັນຊີ "${currentOfficer.role}" ສາມາດຈຳລອງຕາຕະລາງ ແລະ ກວດສອບເທົ່ານັ້ນ — ບໍ່ມີສິດສ້າງສັນຍາໃໝ່`
      );
      return;
    }

    if (!customerName.trim()) {
      setFormError('ກະລຸນາປ້ອນຊື່ ແລະ ນາມສະກຸນລູກຄ້າ');
      return;
    }
    if (!isScheduleTermsValid) {
      setFormError(
        scheduleValidation.error ??
          `ຜົນລວມຈຳນວນວັນຕ້ອງບໍ່ເກີນ ${MAX_SCHEDULE_CYCLE_DAYS} ວັນຕໍ່ເດືອນ`
      );
      return;
    }
    if (principalAmount <= 0) {
      setFormError('ກະລຸນາປ້ອນວົງເງິນກູ້ຢືມໃຫ້ຖືກຕ້ອງ');
      return;
    }
    if (interestRateInput.trim() === '') {
      setFormError('ກະລຸນາປ້ອນອັດຕາດອກເບ້ຍ (%)');
      return;
    }

    if (recentDuplicateMatch && currentDuplicateKey && !isDuplicateConfirmed) {
      setDuplicateConfirmedKey(currentDuplicateKey);
      setFormError(
        `ກວດພົບຂໍ້ມູນຊ້ຳກັບສັນຍາ ${recentDuplicateMatch.loan.id} (${recentDuplicateMatch.reason}) — ກະລຸນາກວດສອບກ່ອນ ຖ້າຕ້ອງການສ້າງສັນຍາໃໝ່ແທ້ ໃຫ້ກົດປຸ່ມ "ຢືນຢັນສ້າງສັນຍາຊ້ຳ"`
      );
      return;
    }

    isSavingRef.current = true;
    setIsSaving(true);

    try {
      const rawSchedule = generateAmortizationSchedule({
        principalAmount,
        monthlyInterestRate,
        termCount,
        interestMethod,
        frequency: 'custom',
        customIntervalDays: daysPerInstallment,
        startDate: startDate || todayIso,
        currency,
        customDueDates,
      });

      const discountAppliedResult = applyScheduleInterestDiscount({
        schedule: rawSchedule,
        enabled: interestDiscountEnabled,
        mode: interestDiscountMode,
        value: parsedDiscountValue,
        currency,
      });
      const freshSchedule = discountAppliedResult.schedule;

      const recycledResult = generateRecycledContractId(allKnownLoans);
      const newId = recycledResult.id;
      const internalId = createInternalLoanId();
      const nowIso = new Date().toISOString();
      const firstDueAmount = freshSchedule[0]?.totalDue ?? principalAmount;
      const computedPenaltyPct = Math.min(
        100,
        calculatePenaltyPercent(penaltyAmount, firstDueAmount)
      );

      const hasCollateralInput =
        collateralType !== 'none' &&
        (collateralDesc.trim() !== '' || collateralValue > 0);

      const newLoan: LoanContract = {
        id: newId,
        internalId,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        ...(customerPhoto ? { customerPhoto } : {}),
        villageDistrict: villageDistrict.trim(),
        purpose: purpose.trim(),
        currency,
        principalAmount,
        monthlyInterestRate,
        interestRateBasis: 'total_contract',
        termCount,
        interestMethod,
        frequency: 'custom',
        customIntervalDays: daysPerInstallment,
        startDate: startDate || todayIso,
        createdAt: nowIso,
        createdBy: currentOfficer.id,
        officerName: currentOfficer.name,
        schedule: freshSchedule,
        status: 'active',
        totalInterestPaid: 0,
        totalPrincipalPaid: 0,
        totalLateFeePaid: 0,
        dailyPenaltyAmount: penaltyAmount,
        dailyPenaltyRate: computedPenaltyPct,
        interestDiscountEnabled,
        ...(interestDiscountEnabled
          ? {
              interestDiscountMode,
              interestDiscountValue: parsedDiscountValue,
            }
          : {}),
        originalTotalInterest: discountAppliedResult.originalTotalInterest,
        interestDiscountAmount: discountAppliedResult.discountAmount,
        ...(hasCreditInputs ? { creditAnalysis: liveCreditAnalysis } : {}),
        ...(hasCollateralInput
          ? {
              collateral: {
                type: collateralType,
                description: collateralDesc.trim() || COLLATERAL_LABELS[collateralType],
                estimatedValue: Math.max(0, collateralValue),
                ltvRatio: collateralValue <= 0 ? 100 : ltvRatio,
                verified: true,
              },
            }
          : {}),
        approvalStatus: 'approved',
        approvedBy: currentOfficer.name,
        approvedAt: nowIso,
      };

      await onCreateLoan(newLoan, recycledResult.recycledFromLoan);
      setRecentSavedLoans((prev) => {
        const archivedKey = recycledResult.recycledFromLoan
          ? getLoanDocKey(recycledResult.recycledFromLoan)
          : null;
        const nextPrev = archivedKey
          ? prev.map((item) =>
              getLoanDocKey(item) === archivedKey
                ? {
                    ...item,
                    isArchived: true,
                    archivedAt: nowIso,
                    recycledToInternalId: internalId,
                  }
                : item
            )
          : prev;
        return [newLoan, ...nextPrev];
      });
      const createdAmountText = formatCurrency(principalAmount, currency);
      resetFormFields();
      const recycledTag = recycledResult.isRecycled ? ' (ນຳໃຊ້ລະຫັດປິດສັນຍາຄືນ)' : '';
      setSaveMessage(
        isOfflineMode
          ? `ບັນທຶກສັນຍາ ${newId}${recycledTag} (${createdAmountText}) ໄວ້ໃນຄິວອອບລາຍ ແລະ ລ້າງຟອມແລ້ວ`
          : `ບັນທຶກ ແລະ ເປີດໃຊ້ງານສັນຍາ ${newId}${recycledTag} (${createdAmountText}) ສຳເລັດແລ້ວ — ຟອມຖືກລ້າງພ້ອມສ້າງສັນຍາໃໝ່`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setFormError(`ເກີດຂໍ້ຜິດພາດໃນການບັນທຶກສັນຍາ: ${msg}`);
    } finally {
      isSavingRef.current = false;
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    if (isSaving || isSavingRef.current) return;
    resetFormFields();
    setSaveMessage(null);
    setFormError(null);
  };

  const handleExportSimulatedPng = async () => {
    if (simulatedSchedule.length === 0) return;
    const [logoImg, customerPhotoImg] = await Promise.all([
      loadChampaLogoImage(),
      includePhotoInPng && customerPhoto ? loadImageFromSrc(customerPhoto) : Promise.resolve(null),
    ]);
    const canvas = document.createElement('canvas');
    const width = 1080;
    const pad = 36;
    const cardW = width - pad * 2;
    const headerCardH = totals.discountAmount > 0 ? 228 : 202;
    const colHeaderH = 44;
    const rowH = 54;
    const rowGap = 8;
    const footerH = 66;
    const totalRowsH =
      simulatedSchedule.length * rowH + Math.max(0, simulatedSchedule.length - 1) * rowGap;
    const height = pad + headerCardH + 20 + colHeaderH + 8 + totalRowsH + footerH + pad;

    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, '#E0F2FE');
    bgGrad.addColorStop(0.35, '#FEF9C3');
    bgGrad.addColorStop(0.7, '#FFEDD5');
    bgGrad.addColorStop(1, '#FCE7F3');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.shadowColor = 'rgba(24, 24, 27, 0.08)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
    ctx.beginPath();
    ctx.roundRect(pad, pad, cardW, headerCardH, 24);
    ctx.fill();
    ctx.restore();

    drawChampaLogoOnCanvas(ctx, logoImg, pad + 26, pad + 24, 68);
    if (customerPhotoImg) {
      drawCustomerPhotoOnCanvas(ctx, customerPhotoImg, pad + cardW - 118, pad + 22, 92, 18);
    }
    const textX = pad + 112;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#B45309';
    ctx.font = 'bold 18px Phetsarath, sans-serif';
    ctx.fillText('ຈຳປາ ລາຍວັນ (CHAMPA LAIYVAN) · ຕາຕະລາງຜ່ອນຊຳລະ (ຈຳລອງ)', textX, pad + 44);

    ctx.fillStyle = '#18181B';
    ctx.font = 'bold 26px Phetsarath, sans-serif';
    ctx.fillText(customerName.trim() || nextContractIdInfo.id, textX, pad + 82);

    ctx.fillStyle = '#4B5563';
    ctx.font = '16px Phetsarath, sans-serif';
    ctx.fillText(
      `ເລີ່ມສັນຍາ: ${formatDateLao(startDate || todayIso)}   ·   ${formatPaymentScheduleSummary(simulatedSchedule.length, daysPerInstallment)}   ·   ${interestMethod === 'flat' ? 'ຄົງທີ່ (Flat)' : 'ຫຼຸດຕົ້ນຫຼຸດດອກ'}   ·   ${currencyMeta.label}`,
      pad + 26,
      pad + 124
    );

    ctx.fillStyle = '#18181B';
    ctx.font = 'bold 18px Phetsarath, sans-serif';
    ctx.fillText(
      `ວົງເງິນກູ້: ${formatCurrency(totals.totalPrincipal, currency)}   ·   ດອກເບ້ຍ: ${formatCurrency(totals.totalInterest, currency)} (${totals.effectiveInterestPct}%)   ·   ລວມຊຳລະ: ${formatCurrency(totals.totalPayable, currency)}`,
      pad + 26,
      pad + 158
    );

    ctx.fillStyle = '#4B5563';
    ctx.font = '14px Phetsarath, sans-serif';
    ctx.fillText(dateRuleSummary, pad + 26, pad + 186);

    if (totals.discountAmount > 0) {
      ctx.fillStyle = '#047857';
      ctx.font = 'bold 15px Phetsarath, sans-serif';
      ctx.fillText(
        `ດອກເບ້ຍເດີມ: ${formatCurrency(totals.originalTotalInterest, currency)} (${totals.originalInterestPct}%)   ·   ສ່ວນຫຼຸດ: -${formatCurrency(totals.discountAmount, currency)}`,
        pad + 26,
        pad + 212
      );
    }

    const colTop = pad + headerCardH + 20;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.beginPath();
    ctx.roundRect(pad, colTop, cardW, colHeaderH, 14);
    ctx.fill();

    const colX = {
      no: pad + 22,
      due: pad + 110,
      principal: pad + 420,
      interest: pad + 600,
      total: pad + 800,
      balance: pad + cardW - 22,
    };

    ctx.fillStyle = '#4B5563';
    ctx.font = 'bold 15px Phetsarath, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('ງວດ', colX.no, colTop + 28);
    ctx.fillText('ວັນກຳນົດ', colX.due, colTop + 28);
    ctx.textAlign = 'right';
    ctx.fillText('ຕົ້ນທຶນ', colX.principal, colTop + 28);
    ctx.fillText('ດອກເບ້ຍ', colX.interest, colTop + 28);
    ctx.fillText('ຍອດຕ້ອງຈ່າຍ', colX.total, colTop + 28);
    ctx.fillText('ຄົງເຫຼືອ', colX.balance, colTop + 28);

    let ry = colTop + colHeaderH + 8;
    simulatedSchedule.forEach((row) => {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.beginPath();
      ctx.roundRect(pad, ry, cardW, rowH, 14);
      ctx.fill();
      ctx.strokeStyle = '#E4E4E7';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(pad, ry, cardW, rowH, 14);
      ctx.stroke();

      const ty = ry + 33;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#B45309';
      ctx.font = 'bold 16px monospace';
      ctx.fillText(`#${row.installmentNo}`, colX.no, ty);

      ctx.fillStyle = '#18181B';
      ctx.font = '16px Phetsarath, sans-serif';
      ctx.fillText(formatDateLao(row.dueDate), colX.due, ty);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#18181B';
      ctx.fillText(formatCurrency(row.principalDue, currency), colX.principal, ty);
      ctx.fillStyle = '#047857';
      ctx.fillText(formatCurrency(row.interestDue, currency), colX.interest, ty);
      ctx.fillStyle = '#18181B';
      ctx.font = 'bold 16px Phetsarath, sans-serif';
      ctx.fillText(formatCurrency(row.totalDue, currency), colX.total, ty);
      ctx.fillStyle = '#4B5563';
      ctx.font = '16px Phetsarath, sans-serif';
      ctx.fillText(formatCurrency(row.endingBalance, currency), colX.balance, ty);

      ry += rowH + rowGap;
    });

    ctx.fillStyle = '#4B5563';
    ctx.font = '14px Phetsarath, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`ພິມວັນທີ: ${formatDateLao(todayIso)}`, pad + 8, ry + 36);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `champa-simulator-${nextContractIdInfo.id}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setSavedPreviewPng(true);
      setTimeout(() => setSavedPreviewPng(false), 2400);
    }, 'image/png');
  };

  const riskColorClass = !hasCreditInputs
    ? 'text-[#6B7280]'
    : liveCreditAnalysis.riskGrade === 'A'
      ? 'text-[#047857]'
      : liveCreditAnalysis.riskGrade === 'B'
        ? 'text-[#B45309]'
        : liveCreditAnalysis.riskGrade === 'C'
          ? 'text-[#C2410C]'
          : 'text-[#DC2626]';

  return (
    <div className="space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="editorial-kicker text-[#B45309]">ສ້າງລາຍການໃໝ່</p>
          <h1 className="text-xl sm:text-2xl font-bold text-[#18181B] tracking-tight mt-0.5">
            ສ້າງສັນຍາ & ຈຳລອງງວດ
          </h1>
        </div>
        <button
          type="button"
          onClick={handleReset}
          disabled={isSaving}
          className="btn-tactile inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] text-xs font-medium text-[#18181B] bg-white/80 border border-white/90 hover:bg-white rounded-full whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#D97706]" aria-hidden="true" />
          <span>ລ້າງຟອມ</span>
        </button>
      </div>

      {saveMessage && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-emerald-50/90 border border-emerald-200/80 rounded-2xl text-sm text-[#047857] shadow-sm backdrop-blur-md">
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 className="w-4.5 h-4.5 text-[#059669] shrink-0" aria-hidden="true" />
            <span>{saveMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setSaveMessage(null);
              customerNameInputRef.current?.focus();
            }}
            className="btn-tactile inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] text-xs font-semibold text-[#047857] bg-white/85 border border-emerald-200/80 hover:bg-white rounded-full whitespace-nowrap cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>ສ້າງສັນຍາໃໝ່</span>
          </button>
        </div>
      )}

      {!canCreateLoans && (
        <div className="flex items-start gap-2.5 p-4 bg-amber-50/90 border border-amber-200/80 rounded-2xl text-xs sm:text-sm text-[#B45309] shadow-sm backdrop-blur-md">
          <AlertTriangle className="w-4.5 h-4.5 text-[#D97706] shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            ບັນຊີຂອງທ່ານມີສິດ <strong>{currentOfficer.role}</strong> (ກວດກາ ແລະ ອ່ານຂໍ້ມູນຢ່າງດຽວ) — ທ່ານສາມາດຈຳລອງຕາຕະລາງຜ່ອນຊຳລະໄດ້ ແຕ່ບໍ່ສາມາດບັນທຶກສັນຍາໃໝ່ລົງຖານຂໍ້ມູນໄດ້.
          </span>
        </div>
      )}

      {formError && (
        <div className="flex items-center gap-2.5 p-4 bg-red-50/90 border border-red-200/80 rounded-2xl text-sm text-[#DC2626] shadow-sm backdrop-blur-md">
          <AlertCircle className="w-4.5 h-4.5 text-[#DC2626] shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}

      {/* 2-Column Desktop Split / Stacked Mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Input Form */}
        <ScrollReveal className="lg:col-span-5">
          <form
            onSubmit={handleCreateSubmit}
            className="glass-surface rounded-3xl p-5 sm:p-6 space-y-4"
          >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <TactileIconBadge icon={UserCheck} tone="amber" size="sm" />
              <h2 className="text-base font-semibold text-[#18181B]">
                1. ຂໍ້ມູນລູກຄ້າ & ເງື່ອນໄຂ
              </h2>
            </div>
            <span
              className={`text-xs font-num tabular-nums font-semibold whitespace-nowrap ${
                nextContractIdInfo.isRecycled ? 'text-[#047857]' : 'text-[#B45309]'
              }`}
            >
              {nextContractIdInfo.id}
              {nextContractIdInfo.isRecycled ? ' · ນຳໃຊ້ຄືນ' : ''}
            </span>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#4B5563] mb-1">
                ຊື່ ແລະ ນາມສະກຸນລູກຄ້າ
              </label>
              <input
                ref={customerNameInputRef}
                type="text"
                value={customerName}
                onChange={(e) => {
                  setCustomerName(e.target.value);
                  setDuplicateConfirmedKey(null);
                }}
                placeholder="ປ້ອນຊື່ ແລະ ນາມສະກຸນລູກຄ້າ"
                className="w-full px-3.5 py-2 min-h-[44px] text-sm bg-white/85 border border-white/90 text-[#18181B] rounded-xl placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#4B5563] mb-1">ເບີໂທຕິດຕໍ່</label>
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="ເຊັ່ນ: 020 xxxx xxxx"
                  className="w-full px-3.5 py-2 min-h-[44px] text-sm font-num bg-white/85 border border-white/90 text-[#18181B] rounded-xl placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4B5563] mb-1">ວັນທີເລີ່ມສັນຍາ</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setCustomDueDates({});
                  }}
                  className="w-full px-3.5 py-2 min-h-[44px] text-sm font-num bg-white/85 border border-white/90 text-[#18181B] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#D97706]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4B5563] mb-1">ທີ່ຢູ່ (ບ້ານ / ເມືອງ)</label>
              <input
                type="text"
                value={villageDistrict}
                onChange={(e) => setVillageDistrict(e.target.value)}
                placeholder="ປ້ອນບ້ານ, ເມືອງ, ແຂວງ"
                className="w-full px-3.5 py-2 min-h-[44px] text-sm bg-white/85 border border-white/90 text-[#18181B] rounded-xl placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4B5563] mb-1">ຈຸດປະສົງການກູ້ຢືມ</label>
              <input
                type="text"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="ປ້ອນຈຸດປະສົງການກູ້ຢືມ"
                className="w-full px-3.5 py-2 min-h-[44px] text-sm bg-white/85 border border-white/90 text-[#18181B] rounded-xl placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
              />
            </div>

            <CustomerPhotoPicker
              value={customerPhoto}
              customerName={customerName}
              onChange={setCustomerPhoto}
              disabled={isSaving}
            />
          </div>

          <hr className="border-zinc-200/70" />

          {/* Currency Selector */}
          <div>
            <label className="block text-xs font-medium text-[#4B5563] mb-1.5">
              ສະກຸນເງິນສັນຍາ
            </label>
            <div className="grid grid-cols-3 gap-1 p-1 bg-white/60 border border-white/85 rounded-full">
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

          {/* Interest Method Segmented Toggle */}
          <div>
            <label className="block text-xs font-medium text-[#4B5563] mb-1.5">
              ຮູບແບບການຄິດໄລ່ດອກເບ້ຍ
            </label>
            <div className="grid grid-cols-2 gap-1 p-1 bg-white/60 border border-white/85 rounded-full">
              <button
                type="button"
                onClick={() => setInterestMethod('reducing')}
                className={`py-2 px-3 min-h-[44px] text-xs font-medium rounded-full transition-all whitespace-nowrap cursor-pointer ${
                  interestMethod === 'reducing'
                    ? 'bg-[#18181B] text-white shadow-sm'
                    : 'text-[#4B5563] hover:text-[#18181B] hover:bg-white/85'
                }`}
              >
                ຫຼຸດຕົ້ນຫຼຸດດອກ
              </button>
              <button
                type="button"
                onClick={() => setInterestMethod('flat')}
                className={`py-2 px-3 min-h-[44px] text-xs font-medium rounded-full transition-all whitespace-nowrap cursor-pointer ${
                  interestMethod === 'flat'
                    ? 'bg-[#18181B] text-white shadow-sm'
                    : 'text-[#4B5563] hover:text-[#18181B] hover:bg-white/85'
                }`}
              >
                ຄົງທີ່ (Flat Rate)
              </button>
            </div>
          </div>

          {/* Custom Payment Schedule: Term Count & Days per Installment (Max 30 days/month) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="block text-xs font-medium text-[#4B5563]">
                ຄວາມຖີ່ການຜ່ອນຊຳລະ
              </span>
              <span
                className={`text-[11px] font-num tabular-nums font-semibold ${
                  isScheduleTermsValid ? 'text-[#B45309]' : 'text-[#DC2626]'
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
                  htmlFor="term-count-input"
                  className="block text-xs font-medium text-[#4B5563] mb-1"
                >
                  ຈຳນວນງວດ
                </label>
                <div className="relative">
                  <input
                    id="term-count-input"
                    type="text"
                    inputMode="numeric"
                    value={termCountInput}
                    onChange={(e) => {
                      setTermCountInput(sanitizeScheduleIntText(e.target.value));
                      setCustomDueDates({});
                      setFormError(null);
                    }}
                    placeholder="ເຊັ່ນ: 3, 5"
                    aria-invalid={!isScheduleTermsValid}
                    className={`w-full pl-3.5 pr-12 py-2 min-h-[44px] text-sm font-num font-semibold bg-white/85 rounded-xl text-[#18181B] placeholder:text-[#6B7280] placeholder:font-normal focus:outline-none focus:ring-2 tabular-nums ${
                      !isScheduleTermsValid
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
                  htmlFor="days-per-installment-input"
                  className="block text-xs font-medium text-[#4B5563] mb-1"
                >
                  ຈຳນວນວັນຕໍ່ງວດ
                </label>
                <div className="relative">
                  <input
                    id="days-per-installment-input"
                    type="text"
                    inputMode="numeric"
                    value={daysPerInstallmentInput}
                    onChange={(e) => {
                      setDaysPerInstallmentInput(sanitizeScheduleIntText(e.target.value));
                      setCustomDueDates({});
                      setFormError(null);
                    }}
                    placeholder="ເຊັ່ນ: 3, 5"
                    aria-invalid={!isScheduleTermsValid}
                    className={`w-full pl-3.5 pr-11 py-2 min-h-[44px] text-sm font-num font-semibold bg-white/85 rounded-xl text-[#18181B] placeholder:text-[#6B7280] placeholder:font-normal focus:outline-none focus:ring-2 tabular-nums ${
                      !isScheduleTermsValid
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

            {!isScheduleTermsValid ? (
              <div
                role="alert"
                className="flex items-start gap-2 p-3 rounded-2xl bg-red-50/95 border border-red-200/90 text-xs text-[#DC2626]"
              >
                <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" aria-hidden="true" />
                <span className="leading-relaxed font-medium">{scheduleValidation.error}</span>
              </div>
            ) : (
              <div className="p-3 rounded-2xl bg-amber-50/80 border border-amber-200/80 space-y-1">
                <div className="text-xs font-semibold text-[#18181B] font-num tabular-nums">
                  {scheduleSummaryText}
                </div>
                <p className="text-[11px] text-[#B45309] font-num tabular-nums leading-relaxed">
                  {dateRuleSummary}
                </p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-[#4B5563] mb-1">
                ວົງເງິນກູ້ຢືມ ({unitName} / {currency})
              </label>
              <input
                type="text"
                inputMode={allowDecimals ? 'decimal' : 'numeric'}
                value={principalInput}
                onChange={(e) => setPrincipalInput(formatMoneyInputText(e.target.value, allowDecimals))}
                placeholder={`ປ້ອນວົງເງິນກູ້ (${unitName})`}
                className="w-full px-3.5 py-2 min-h-[44px] text-sm font-num font-semibold bg-white/85 border border-white/90 text-[#18181B] rounded-xl placeholder:text-[#6B7280] placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-[#D97706] tabular-nums"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-[#4B5563] mb-1">
                ອັດຕາດອກເບ້ຍ (% ຕໍ່ສັນຍາ)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={interestRateInput}
                onChange={(e) => setInterestRateInput(sanitizeDecimalText(e.target.value))}
                placeholder="ເຊັ່ນ: 10 ຫຼື 20"
                className="w-full px-3.5 py-2 min-h-[44px] text-sm font-num bg-white/85 border border-white/90 text-[#18181B] rounded-xl placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706] tabular-nums"
              />
              {periodRatePct !== null && (
                <p className="text-[11px] text-[#4B5563] mt-1 font-num tabular-nums leading-relaxed">
                  {interestMethod === 'flat'
                    ? `ຄົງທີ່ຄົບ ${monthlyInterestRate}% ຕໍ່ສັນຍາ · ສະເລ່ຍ ≈ ${periodRatePct.toFixed(2)}%/ງວດ (${termCount} ງວດ / ງວດລະ ${daysPerInstallment} ວັນ)`
                    : `ປັບຕົວຄູນຫຼຸດຕົ້ນ ≈ ${periodRatePct.toFixed(3)}%/ງວດ · ລວມດອກເບ້ຍຄົບ ${monthlyInterestRate}% ຕໍ່ສັນຍາ (${termCount} ງວດ)`}
                </p>
              )}
            </div>

            {/* Interest Discount Control */}
            <div className="sm:col-span-3">
              <InterestDiscountControl
                currency={currency}
                maxInterest={totals.originalTotalInterest}
                enabled={interestDiscountEnabled}
                mode={interestDiscountMode}
                valueInput={interestDiscountValueInput}
                onChangeEnabled={setInterestDiscountEnabled}
                onChangeMode={setInterestDiscountMode}
                onChangeValueInput={setInterestDiscountValueInput}
                compact
              />
            </div>

            {/* Penalty Fee Input (Money -> Live Percentage) */}
            <div className="sm:col-span-3">
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-medium text-[#4B5563]">
                  ຄ່າປັບໃໝ ({unitName} / ມື້ຊັກຊ້າ)
                </label>
                <span className="text-xs font-num font-semibold text-[#B45309] tabular-nums">
                  {penaltyAmount > 0 && penaltyReferenceAmount > 0 ? `${livePenaltyRatePct}%` : '0%'}
                </span>
              </div>
              <input
                type="text"
                inputMode={allowDecimals ? 'decimal' : 'numeric'}
                value={penaltyAmountInput}
                onChange={(e) => setPenaltyAmountInput(formatMoneyInputText(e.target.value, allowDecimals))}
                placeholder={`ປ້ອນຄ່າປັບໃໝຕໍ່ມື້ (${unitName})`}
                className="w-full px-3.5 py-2 min-h-[44px] text-sm font-num bg-white/85 border border-white/90 text-[#18181B] rounded-xl placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706] tabular-nums"
              />
              <p className="text-[11px] text-[#4B5563] mt-1 font-num">
                {penaltyAmount > 0 && penaltyReferenceAmount > 0
                  ? `${formatCurrency(penaltyAmount, currency)}/ມື້ ≈ ${livePenaltyRatePct}% ຂອງ${totals.firstInstallment > 0 ? 'ຄ່າງວດທຳອິດ' : 'ວົງເງນກູ້'}`
                  : 'ປ່ອຍວ່າງຖ້າບໍ່ຄິດຄ່າປັບໃໝ (0%)'}
              </p>
            </div>
          </div>

          <hr className="border-zinc-200/70" />

          {/* Section 2: Credit Scoring & DTI */}
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <TactileIconBadge icon={ShieldCheck} tone="amber" size="sm" />
              <h2 className="text-sm font-semibold text-[#18181B]">
                2. ວິເຄາະຄວາມສາມາດຊຳລະໜີ້ (DTI)
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#4B5563] mb-1">
                  ລາຍຮັບຕໍ່ເດືອນ ({unitName})
                </label>
                <input
                  type="text"
                  inputMode={allowDecimals ? 'decimal' : 'numeric'}
                  value={monthlyIncomeInput}
                  onChange={(e) =>
                    setMonthlyIncomeInput(formatMoneyInputText(e.target.value, allowDecimals))
                  }
                  placeholder={`ລາຍຮັບ/ເດືອນ (${unitName})`}
                  className="w-full px-3.5 py-2 min-h-[44px] text-sm font-num bg-white/85 border border-white/90 text-[#18181B] rounded-xl placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4B5563] mb-1">
                  ລາຍຈ່າຍອື່ນ ({unitName})
                </label>
                <input
                  type="text"
                  inputMode={allowDecimals ? 'decimal' : 'numeric'}
                  value={monthlyExpensesInput}
                  onChange={(e) =>
                    setMonthlyExpensesInput(formatMoneyInputText(e.target.value, allowDecimals))
                  }
                  placeholder={`ລາຍຈ່າຍ/ເດືອນ (${unitName})`}
                  className="w-full px-3.5 py-2 min-h-[44px] text-sm font-num bg-white/85 border border-white/90 text-[#18181B] rounded-xl placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706] tabular-nums"
                />
              </div>
            </div>
          </div>

          <hr className="border-zinc-200/70" />

          {/* Section 3: Collateral Management */}
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <TactileIconBadge icon={Landmark} tone="emerald" size="sm" />
              <h2 className="text-sm font-semibold text-[#18181B]">
                3. ຫຼັກຊັບຄ້ຳປະກັນ
              </h2>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4B5563] mb-1">ປະເພດຫຼັກຊັບ</label>
              <select
                value={collateralType}
                onChange={(e) => setCollateralType(e.target.value as CollateralType)}
                className="w-full px-3.5 py-2 min-h-[44px] text-sm bg-white/85 border border-white/90 rounded-xl text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
              >
                {Object.entries(COLLATERAL_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            {collateralType !== 'none' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#4B5563] mb-1">
                    ລາຍລະອຽດ / ເລກທີເອກະສານ
                  </label>
                  <input
                    type="text"
                    value={collateralDesc}
                    onChange={(e) => setCollateralDesc(e.target.value)}
                    placeholder="ປ້ອນລາຍລະອຽດ ຫຼື ເລກທີເອກະສານຫຼັກຊັບ"
                    className="w-full px-3.5 py-2 min-h-[44px] text-sm bg-white/85 border border-white/90 text-[#18181B] rounded-xl placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#4B5563] mb-1">
                    ມູນຄ່າປະເມີນຫຼັກຊັບ ({unitName})
                  </label>
                  <input
                    type="text"
                    inputMode={allowDecimals ? 'decimal' : 'numeric'}
                    value={collateralValueInput}
                    onChange={(e) =>
                      setCollateralValueInput(formatMoneyInputText(e.target.value, allowDecimals))
                    }
                    placeholder={`ມູນຄ່າປະເມີນ (${unitName})`}
                    className="w-full px-3.5 py-2 min-h-[44px] text-sm font-num bg-white/85 border border-white/90 text-[#18181B] rounded-xl placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706] tabular-nums"
                  />
                </div>
              </div>
            )}
          </div>

          {recentDuplicateMatch && (
            <div className="flex items-start gap-2.5 p-3.5 bg-amber-50/90 border border-amber-200/80 rounded-2xl text-xs text-[#B45309]">
              <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <div className="font-semibold">
                  ແຈ້ງເຕືອນຂໍ້ມູນຊ້ຳ ({recentDuplicateMatch.reason})
                </div>
                <p className="leading-relaxed">
                  ສັນຍາ <span className="font-num font-semibold">{recentDuplicateMatch.loan.id}</span>{' '}
                  ຂອງ <span className="font-semibold">{recentDuplicateMatch.loan.customerName}</span>{' '}
                  ວົງເງິນ{' '}
                  <span className="font-num font-semibold">
                    {formatCurrency(
                      recentDuplicateMatch.loan.principalAmount,
                      resolveCurrency(recentDuplicateMatch.loan.currency)
                    )}
                  </span>{' '}
                  ຫາກໍສ້າງເມື່ອ{' '}
                  <span className="font-num">
                    {formatDateTimeLao(recentDuplicateMatch.loan.createdAt)}
                  </span>
                  {isDuplicateConfirmed
                    ? ' — ກົດ "ຢືນຢັນສ້າງສັນຍາຊ້ຳ" ຖ້າຕ້ອງການບັນທຶກຕໍ່.'
                    : ' — ກະລຸນາກວດສອບກ່ອນເພື່ອປ້ອງກັນການບັນທຶກຊ້ຳ.'}
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={handleSimulate}
              disabled={isSaving || !isScheduleTermsValid}
              className="btn-tactile flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[46px] bg-white/80 hover:bg-white text-[#18181B] border border-white/90 text-sm font-medium rounded-full whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
            >
              <Calculator className="w-4 h-4 text-[#D97706]" aria-hidden="true" />
              <span>ຈຳລອງຕາຕະລາງ</span>
            </button>
            <button
              type="submit"
              disabled={isSaving || !canCreateLoans || !isScheduleTermsValid}
              aria-busy={isSaving}
              className={`btn-tactile flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[46px] text-sm font-medium rounded-full whitespace-nowrap cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed shadow-sm ${
                isDuplicateConfirmed && !isSaving
                  ? 'bg-amber-600 hover:bg-amber-700 text-white'
                  : 'bg-[#18181B] hover:bg-[#27272A] text-white'
              }`}
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>ກຳລັງບັນທຶກ...</span>
                </>
              ) : !canCreateLoans ? (
                <>
                  <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                  <span>ກວດກາຢ່າງດຽວ (ບໍ່ມີສິດສ້າງ)</span>
                </>
              ) : isDuplicateConfirmed ? (
                <>
                  <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                  <span>ຢືນຢັນສ້າງສັນຍາຊ້ຳ</span>
                </>
              ) : (
                <>
                  <FilePlus2 className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />
                  <span>ບັນທຶກ ແລະ ເປີດໃຊ້ງານສັນຍາ</span>
                </>
              )}
            </button>
          </div>
          </form>
        </ScrollReveal>

        {/* Right: Credit Risk Card + Transparent Amortization Schedule Preview */}
        <ScrollReveal delayMs={70} className="lg:col-span-7 space-y-5">
          {/* Live Credit Scoring & Collateral Assessment Panel */}
          <div className="glass-surface rounded-3xl p-5 sm:p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <TactileIconBadge
                  icon={
                    !hasCreditInputs ||
                    liveCreditAnalysis.riskGrade === 'A' ||
                    liveCreditAnalysis.riskGrade === 'B'
                      ? ShieldCheck
                      : ShieldAlert
                  }
                  tone={
                    !hasCreditInputs
                      ? 'zinc'
                      : liveCreditAnalysis.riskGrade === 'A' ||
                          liveCreditAnalysis.riskGrade === 'B'
                        ? 'emerald'
                        : 'orange'
                  }
                  size="sm"
                />
                <h2 className="text-base font-semibold text-[#18181B]">
                  ປະເມີນຄວາມສ່ຽງ (DTI)
                </h2>
              </div>
              <span className={`font-num tabular-nums text-sm font-bold ${riskColorClass}`}>
                {hasCreditInputs
                  ? `ເກຣດ ${liveCreditAnalysis.riskGrade} · ${liveCreditAnalysis.creditScore}/100`
                  : 'ລໍຖ້າຂໍ້ມູນປະເມີນ'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-1">
              <div className="p-3 rounded-2xl bg-white/55 border border-white/85">
                <div className="text-xs text-[#4B5563]">ອັດຕາໜີ້ (DTI)</div>
                <div
                  className={`text-base font-bold font-num mt-0.5 tabular-nums ${
                    !hasCreditInputs
                      ? 'text-[#6B7280]'
                      : liveCreditAnalysis.dtiRatio <= 40
                        ? 'text-[#047857]'
                        : liveCreditAnalysis.dtiRatio <= 55
                          ? 'text-[#B45309]'
                          : 'text-[#DC2626]'
                  }`}
                >
                  {hasCreditInputs ? `${liveCreditAnalysis.dtiRatio}%` : '—'}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-white/55 border border-white/85">
                <div className="text-xs text-[#4B5563]">LTV ຫຼັກຊັບ</div>
                <div className="text-base font-bold font-num text-[#18181B] mt-0.5 tabular-nums">
                  {collateralType === 'none'
                    ? 'ບໍ່ມີຫຼັກຊັບ'
                    : principalAmount > 0 && collateralValue > 0
                      ? `${ltvRatio}%`
                      : '—'}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-white/55 border border-white/85">
                <div className="text-xs text-[#4B5563]">ປັບໃໝ/ມື້</div>
                <div className="text-sm font-bold font-num text-[#18181B] mt-0.5 tabular-nums">
                  {penaltyAmount > 0
                    ? `${formatCurrency(penaltyAmount, currency)} (${livePenaltyRatePct}%)`
                    : '0%'}
                </div>
              </div>
            </div>

            <p className="text-xs text-[#4B5563] bg-amber-50/85 border border-amber-200/80 rounded-2xl px-3.5 py-2.5">
              <span className="font-semibold text-[#18181B]">ຄຳແນະນຳ:</span>{' '}
              {hasCreditInputs
                ? liveCreditAnalysis.recommendation
                : 'ປ້ອນວົງເງິນກູ້ ແລະ ລາຍຮັບຕໍ່ເດືອນ ເພື່ອໃຫ້ລະບົບປະເມີນອັດຕະໂນມັດ'}
            </p>
          </div>

          <div
            ref={scheduleRef}
            className="glass-surface rounded-3xl overflow-hidden"
          >
            <div className="p-5 sm:p-6 border-b border-zinc-200/70 bg-white/45">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <TactileIconBadge icon={CalendarRange} tone="amber" size="sm" />
                  <div>
                    <h2 className="text-base font-semibold text-[#18181B]">
                      ຕາຕະລາງຜ່ອນຊຳລະ ({currencyMeta.label})
                    </h2>
                    <p className="text-[11px] text-[#4B5563] font-num tabular-nums mt-0.5">
                      {dateRuleSummary}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {customDateCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setCustomDueDates({})}
                      className="btn-tactile inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] text-[11px] font-medium text-[#B45309] bg-amber-50/90 border border-amber-200/80 hover:bg-amber-100/90 rounded-full cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>ຄືນຄ່າວັນທີ ({customDateCount})</span>
                    </button>
                  )}
                  {simulatedSchedule.length > 0 && customerPhoto && (
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-[11px] font-medium text-[#4B5563] bg-white/75 border border-white/90 rounded-full cursor-pointer select-none whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={includePhotoInPng}
                        onChange={(e) => setIncludePhotoInPng(e.target.checked)}
                        className="w-3.5 h-3.5 accent-[#D97706] rounded cursor-pointer"
                      />
                      <span>ໃສ່ຮູບໃນ PNG</span>
                    </label>
                  )}
                  {simulatedSchedule.length > 0 && (
                    <button
                      type="button"
                      onClick={handleExportSimulatedPng}
                      className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[36px] text-xs font-medium text-[#18181B] bg-white/85 border border-white/90 hover:bg-white rounded-full cursor-pointer whitespace-nowrap shadow-xs"
                    >
                      {savedPreviewPng ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#047857] shrink-0" aria-hidden="true" />
                          <span>ບັນທຶກ PNG ແລ້ວ</span>
                        </>
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5 text-[#D97706] shrink-0" aria-hidden="true" />
                          <span>ສົ່ງອອກ PNG</span>
                        </>
                      )}
                    </button>
                  )}
                  <span
                    className={`text-xs font-medium font-num tabular-nums ${
                      isScheduleTermsValid ? 'text-[#B45309]' : 'text-[#DC2626]'
                    }`}
                  >
                    {isScheduleTermsValid
                      ? `${scheduleSummaryText} · ${interestMethod === 'flat' ? 'Flat' : 'Reducing'}`
                      : 'ເງື່ອນໄຂງວດບໍ່ຖືກຕ້ອງ'}
                  </span>
                </div>
              </div>

              {/* Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-4 border-t border-zinc-200/70">
                <div>
                  <div className="text-xs text-[#4B5563]">ຈ່າຍງວດທຳອິດ</div>
                  <div className="text-sm font-bold text-[#18181B] font-num mt-0.5 tabular-nums">
                    {formatCurrency(totals.firstInstallment, currency)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#4B5563]">ຕົ້ນທຶນທັງໝົດ</div>
                  <div className="text-sm font-bold text-[#B45309] font-num mt-0.5 tabular-nums">
                    {formatCurrency(totals.totalPrincipal, currency)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#4B5563]">
                    {totals.discountAmount > 0 ? 'ດອກເບ້ຍສຸດທິ' : 'ດອກເບ້ຍລວມ'}
                  </div>
                  <div className="text-sm font-bold text-[#047857] font-num mt-0.5 tabular-nums">
                    {formatCurrency(totals.totalInterest, currency)}
                  </div>
                  {totals.totalPrincipal > 0 && (
                    <div className="text-[11px] font-num tabular-nums font-semibold text-[#047857] mt-0.5">
                      ທຽບເທົ່າ {totals.effectiveInterestPct}%
                    </div>
                  )}
                  {totals.discountAmount > 0 && (
                    <div className="text-[11px] font-num tabular-nums text-[#4B5563] mt-0.5 space-y-0.5">
                      <div className="line-through">
                        ເດີມ: {formatCurrency(totals.originalTotalInterest, currency)} ({totals.originalInterestPct}%)
                      </div>
                      <div className="text-[#047857] font-semibold">
                        ສ່ວນຫຼຸດ: -{formatCurrency(totals.discountAmount, currency)}
                      </div>
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-xs text-[#4B5563]">ຍອດຊຳລະລວມ</div>
                  <div className="text-sm font-bold text-[#18181B] font-num mt-0.5 tabular-nums">
                    {formatCurrency(totals.totalPayable, currency)}
                  </div>
                </div>
              </div>
            </div>

            {simulatedSchedule.length === 0 ? (
              <div className="p-8 text-center text-xs sm:text-sm text-[#4B5563]">
                {!isScheduleTermsValid ? (
                  <span className="text-[#DC2626] font-medium">
                    {scheduleValidation.error}
                  </span>
                ) : (
                  'ປ້ອນວົງເງິນກູ້ຢືມ ແລະ ອັດຕາດອກເບ້ຍ ເພື່ອສະແດງຕາຕະລາງຜ່ອນຊຳລະ'
                )}
              </div>
            ) : (
              <div className="max-h-[480px] overflow-y-auto overscroll-contain p-3 sm:p-4 space-y-2">
                <div className="px-1 text-[11px] text-[#6B7280]">
                  ສາມາດກົດປ່ຽນວັນທີຄົບກຳນົດໃນແຕ່ລະງວດໄດ້ໂດຍກົງຖ້າຕ້ອງການປັບສະເພາະກໍລະນີ
                </div>
                {/* Desktop Column Header */}
                <div className="hidden md:grid md:grid-cols-12 gap-2 px-3.5 pb-1 text-[11px] font-semibold text-[#4B5563]">
                  <div className="col-span-1">ງວດ</div>
                  <div className="col-span-3">ວັນກຳນົດ (ແກ້ໄດ້)</div>
                  <div className="col-span-2 text-right">ຕົ້ນທຶນ</div>
                  <div className="col-span-2 text-right">ດອກເບ້ຍ</div>
                  <div className="col-span-2 text-right">ຍອດຕ້ອງຈ່າຍ</div>
                  <div className="col-span-2 text-right">ຄົງເຫຼືອ</div>
                </div>

                {simulatedSchedule.map((row) => {
                  const rowDisc = row.interestDiscountAmount ?? 0;
                  const rowOrigInt = row.originalInterestDue ?? row.interestDue;
                  const isCustomDate = Boolean(customDueDates[row.installmentNo]);
                  return (
                    <div
                      key={row.installmentNo}
                      className="glass-card-hover rounded-2xl bg-white/60 border border-white/85 p-3 sm:px-3.5 sm:py-2.5"
                    >
                      {/* Mobile Compact Card (Zero Horizontal Overflow) */}
                      <div className="md:hidden space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xs font-num tabular-nums font-bold text-[#B45309]">
                              #{row.installmentNo}
                            </span>
                            <input
                              type="date"
                              aria-label={`ວັນກຳນົດງວດທີ ${row.installmentNo}`}
                              value={row.dueDate}
                              onChange={(e) => handleDueDateChange(row.installmentNo, e.target.value)}
                              className={`px-2 py-1 text-xs font-num tabular-nums rounded-lg border focus:outline-none focus:ring-2 focus:ring-[#D97706] ${
                                isCustomDate
                                  ? 'bg-amber-50/90 border-amber-300 text-[#B45309] font-semibold'
                                  : 'bg-white/85 border-zinc-200/80 text-[#18181B]'
                              }`}
                            />
                          </div>
                          <span className="text-sm font-bold font-num tabular-nums text-[#18181B] whitespace-nowrap">
                            {formatCurrency(row.totalDue, currency)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#4B5563] font-num tabular-nums">
                          <span>
                            ຕົ້ນ {formatCurrency(row.principalDue, currency)} · ດອກ{' '}
                            {rowDisc > 0 && (
                              <span className="line-through text-[#6B7280] mr-1">
                                {formatCurrency(rowOrigInt, currency)}
                              </span>
                            )}
                            <span className="text-[#047857] font-medium">
                              {formatCurrency(row.interestDue, currency)}
                            </span>
                          </span>
                          <span className="whitespace-nowrap">
                            ເຫຼືອ {formatCurrency(row.endingBalance, currency)}
                          </span>
                        </div>
                      </div>

                      {/* Desktop Airy Row */}
                      <div className="hidden md:grid md:grid-cols-12 gap-2 items-center text-xs sm:text-[13px]">
                        <div className="col-span-1 font-num tabular-nums font-bold text-[#B45309]">
                          #{row.installmentNo}
                        </div>
                        <div className="col-span-3">
                          <input
                            type="date"
                            aria-label={`ວັນກຳນົດງວດທີ ${row.installmentNo}`}
                            value={row.dueDate}
                            onChange={(e) => handleDueDateChange(row.installmentNo, e.target.value)}
                            className={`w-full max-w-[144px] px-2 py-1 text-xs font-num tabular-nums rounded-lg border focus:outline-none focus:ring-2 focus:ring-[#D97706] ${
                              isCustomDate
                                ? 'bg-amber-50/90 border-amber-300 text-[#B45309] font-semibold'
                                : 'bg-white/85 border-zinc-200/80 text-[#18181B]'
                            }`}
                          />
                        </div>
                        <div className="col-span-2 text-right font-num tabular-nums text-[#18181B] whitespace-nowrap">
                          {formatCurrency(row.principalDue, currency)}
                        </div>
                        <div className="col-span-2 text-right font-num tabular-nums text-[#047857] whitespace-nowrap">
                          <div>{formatCurrency(row.interestDue, currency)}</div>
                          {rowDisc > 0 && (
                            <div className="text-[10px] text-[#6B7280] line-through">
                              {formatCurrency(rowOrigInt, currency)}
                            </div>
                          )}
                        </div>
                        <div className="col-span-2 text-right font-num tabular-nums font-bold text-[#18181B] whitespace-nowrap">
                          {formatCurrency(row.totalDue, currency)}
                        </div>
                        <div className="col-span-2 text-right font-num tabular-nums text-[#4B5563] whitespace-nowrap">
                          {formatCurrency(row.endingBalance, currency)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </ScrollReveal>
      </div>
    </div>
  );
}
