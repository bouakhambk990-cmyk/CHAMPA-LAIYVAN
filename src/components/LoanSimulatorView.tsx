import {
  AlertCircle,
  AlertTriangle,
  Calculator,
  CheckCircle2,
  FilePlus2,
  Loader2,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { FormEvent, useMemo, useRef, useState } from 'react';
import {
  CollateralType,
  CurrencyCode,
  InterestMethod,
  LoanContract,
  PaymentFrequency,
  StaffOfficer,
} from '../types/loan';
import {
  calculateCreditAnalysis,
  calculatePenaltyPercent,
  COLLATERAL_LABELS,
  CURRENCY_CODES,
  CURRENCY_CONFIG,
  formatCurrency,
  formatDateLao,
  formatDateTimeLao,
  formatMoneyInputText,
  FREQUENCY_LABELS,
  FREQUENCY_SHORT_LABELS,
  generateAmortizationSchedule,
  generateUniqueContractId,
  getMonthlyInstallmentEquivalent,
  getTodayIso,
  parseMoneyInputText,
  PERIODS_PER_MONTH,
  resolveCurrency,
} from '../utils/loanMath';

interface LoanSimulatorViewProps {
  currentOfficer: StaffOfficer;
  isOfflineMode: boolean;
  existingLoans?: LoanContract[];
  onCreateLoan: (loan: LoanContract) => Promise<void> | void;
}

const RECENT_DUPLICATE_WINDOW_MS = 24 * 60 * 60 * 1000;
const SAME_NAME_SHORT_WINDOW_MS = 15 * 60 * 1000;

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizePhone(value: string): string {
  return value.replace(/\D/g, '');
}

const FREQUENCY_OPTIONS: PaymentFrequency[] = [
  'daily',
  'weekly',
  'every_10_days',
  'every_15_days',
  'monthly',
];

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

function sanitizeIntText(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  const num = Math.min(365, parseInt(digits, 10));
  return num > 0 ? String(num) : '';
}

export function LoanSimulatorView({
  currentOfficer,
  isOfflineMode,
  existingLoans = [],
  onCreateLoan,
}: LoanSimulatorViewProps) {
  const todayIso = getTodayIso();
  const scheduleRef = useRef<HTMLDivElement | null>(null);
  const customerNameInputRef = useRef<HTMLInputElement | null>(null);
  const isSavingRef = useRef(false);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [villageDistrict, setVillageDistrict] = useState('');
  const [purpose, setPurpose] = useState('');

  const [currency, setCurrency] = useState<CurrencyCode>('LAK');
  const [principalInput, setPrincipalInput] = useState('');
  const [interestRateInput, setInterestRateInput] = useState('');
  const [termCountInput, setTermCountInput] = useState('');
  const [penaltyAmountInput, setPenaltyAmountInput] = useState('');
  const [interestMethod, setInterestMethod] = useState<InterestMethod>('reducing');
  const [frequency, setFrequency] = useState<PaymentFrequency>('monthly');
  const [startDate, setStartDate] = useState<string>(todayIso);

  // Credit Scoring & DTI inputs
  const [monthlyIncomeInput, setMonthlyIncomeInput] = useState('');
  const [monthlyExpensesInput, setMonthlyExpensesInput] = useState('');

  // Collateral inputs
  const [collateralType, setCollateralType] = useState<CollateralType>('land_title');
  const [collateralDesc, setCollateralDesc] = useState('');
  const [collateralValueInput, setCollateralValueInput] = useState('');

  const [isSaving, setIsSaving] = useState(false);
  const [recentSavedLoans, setRecentSavedLoans] = useState<LoanContract[]>([]);
  const [duplicateConfirmedKey, setDuplicateConfirmedKey] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const allowDecimals = currency === 'USD';
  const currencyMeta = CURRENCY_CONFIG[currency];
  const unitName = currencyMeta.unitName;

  const principalAmount = parseMoneyInputText(principalInput, allowDecimals);
  const monthlyInterestRate =
    interestRateInput === '' ? 0 : Math.min(100, Number(interestRateInput) || 0);
  const termCount =
    termCountInput === '' ? 0 : Math.max(0, Math.min(365, parseInt(termCountInput, 10) || 0));
  const penaltyAmount = parseMoneyInputText(penaltyAmountInput, allowDecimals);
  const monthlyIncome = parseMoneyInputText(monthlyIncomeInput, allowDecimals);
  const monthlyExpenses = parseMoneyInputText(monthlyExpensesInput, allowDecimals);
  const collateralValue = parseMoneyInputText(collateralValueInput, allowDecimals);

  const handleCurrencyChange = (nextCur: CurrencyCode) => {
    setCurrency(nextCur);
    const nextAllowDecimals = nextCur === 'USD';
    setPrincipalInput((prev) => formatMoneyInputText(prev, nextAllowDecimals));
    setPenaltyAmountInput((prev) => formatMoneyInputText(prev, nextAllowDecimals));
    setMonthlyIncomeInput((prev) => formatMoneyInputText(prev, nextAllowDecimals));
    setMonthlyExpensesInput((prev) => formatMoneyInputText(prev, nextAllowDecimals));
    setCollateralValueInput((prev) => formatMoneyInputText(prev, nextAllowDecimals));
  };

  const simulatedSchedule = useMemo(() => {
    if (principalAmount <= 0 || termCount <= 0) return [];
    return generateAmortizationSchedule({
      principalAmount,
      monthlyInterestRate,
      termCount,
      interestMethod,
      frequency,
      startDate: startDate || todayIso,
      currency,
    });
  }, [
    principalAmount,
    monthlyInterestRate,
    termCount,
    interestMethod,
    frequency,
    startDate,
    todayIso,
    currency,
  ]);

  const totals = useMemo(() => {
    const totalPrincipal = simulatedSchedule.reduce((s, r) => s + r.principalDue, 0);
    const totalInterest = simulatedSchedule.reduce((s, r) => s + r.interestDue, 0);
    const totalPayable = simulatedSchedule.reduce((s, r) => s + r.totalDue, 0);
    const firstInstallment = simulatedSchedule[0]?.totalDue ?? 0;
    return { totalPrincipal, totalInterest, totalPayable, firstInstallment };
  }, [simulatedSchedule]);

  const penaltyReferenceAmount =
    totals.firstInstallment > 0 ? totals.firstInstallment : principalAmount;
  const livePenaltyRatePct = calculatePenaltyPercent(penaltyAmount, penaltyReferenceAmount);

  const hasCreditInputs = principalAmount > 0 && monthlyIncome > 0;

  const liveCreditAnalysis = useMemo(() => {
    const firstDue = simulatedSchedule[0]?.totalDue ?? 0;
    const monthlyInstallmentEquivalent = getMonthlyInstallmentEquivalent(firstDue, frequency);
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
    frequency,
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

  const periodsPerMonth = PERIODS_PER_MONTH[frequency] ?? 1;
  const periodRatePct = interestRateInput !== '' ? monthlyInterestRate / periodsPerMonth : null;
  const equivalentMonths =
    termCount > 0 ? Math.round((termCount / periodsPerMonth) * 10) / 10 : null;

  const allKnownLoans = useMemo(() => {
    const map = new Map<string, LoanContract>();
    for (const loan of recentSavedLoans) {
      map.set(loan.id, loan);
    }
    for (const loan of existingLoans) {
      if (!map.has(loan.id)) {
        map.set(loan.id, loan);
      }
    }
    return Array.from(map.values());
  }, [existingLoans, recentSavedLoans]);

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
    setVillageDistrict('');
    setPurpose('');
    setCurrency('LAK');
    setPrincipalInput('');
    setInterestRateInput('');
    setTermCountInput('');
    setPenaltyAmountInput('');
    setInterestMethod('reducing');
    setFrequency('monthly');
    setStartDate(todayIso);
    setMonthlyIncomeInput('');
    setMonthlyExpensesInput('');
    setCollateralType('land_title');
    setCollateralDesc('');
    setCollateralValueInput('');
    setDuplicateConfirmedKey(null);
  };

  const handleSimulate = () => {
    setSaveMessage(null);
    if (principalAmount <= 0 || termCount <= 0) {
      setFormError('ກະລຸນາປ້ອນວົງເງິນກູ້ຢືມ ແລະ ຈຳນວນງວດກ່ອນຈຳລອງຕາຕະລາງ');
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

    if (!customerName.trim()) {
      setFormError('ກະລຸນາປ້ອນຊື່ ແລະ ນາມສະກຸນລູກຄ້າ');
      return;
    }
    if (principalAmount <= 0) {
      setFormError('ກະລຸນາປ້ອນວົງເງິນກູ້ຢືມໃຫ້ຖືກຕ້ອງ');
      return;
    }
    if (interestRateInput.trim() === '') {
      setFormError('ກະລຸນາປ້ອນອັດຕາດອກເບ້ຍຕໍ່ເດືອນ (%)');
      return;
    }
    if (termCount <= 0) {
      setFormError('ກະລຸນາປ້ອນຈຳນວນງວດ (ຢ່າງໜ້ອຍ 1 ງວດ)');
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
      const freshSchedule = generateAmortizationSchedule({
        principalAmount,
        monthlyInterestRate,
        termCount,
        interestMethod,
        frequency,
        startDate: startDate || todayIso,
        currency,
      });

      const newId = generateUniqueContractId(allKnownLoans);
      const nowIso = new Date().toISOString();
      const firstDueAmount = freshSchedule[0]?.totalDue ?? principalAmount;
      const computedPenaltyPct = Math.min(
        100,
        calculatePenaltyPercent(penaltyAmount, firstDueAmount)
      );

      const newLoan: LoanContract = {
        id: newId,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim() || '020 0000 0000',
        villageDistrict: villageDistrict.trim() || 'ນະຄອນຫຼວງວຽງຈັນ',
        purpose: purpose.trim() || 'ທຶນໝູນວຽນທຸລະກິດ',
        currency,
        principalAmount,
        monthlyInterestRate,
        termCount,
        interestMethod,
        frequency,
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
        creditAnalysis: liveCreditAnalysis,
        collateral: {
          type: collateralType,
          description:
            collateralType === 'none'
              ? 'ສິນເຊື່ອບໍ່ມີຫຼັກຊັບຄ້ຳປະກັນ'
              : collateralDesc.trim() || COLLATERAL_LABELS[collateralType],
          estimatedValue: collateralType === 'none' ? 0 : Math.max(0, collateralValue),
          ltvRatio: collateralType === 'none' || collateralValue <= 0 ? 100 : ltvRatio,
          verified: true,
        },
        approvalStatus: 'approved',
        approvedBy: currentOfficer.name,
        approvedAt: nowIso,
      };

      await onCreateLoan(newLoan);
      setRecentSavedLoans((prev) => [newLoan, ...prev]);
      const createdAmountText = formatCurrency(principalAmount, currency);
      resetFormFields();
      setSaveMessage(
        isOfflineMode
          ? `ບັນທຶກສັນຍາ ${newId} (${createdAmountText}) ໄວ້ໃນຄິວອອບລາຍ ແລະ ລ້າງຟອມແລ້ວ`
          : `ບັນທຶກ ແລະ ເປີດໃຊ້ງານສັນຍາ ${newId} (${createdAmountText}) ສຳເລັດແລ້ວ — ຟອມຖືກລ້າງພ້ອມສ້າງສັນຍາໃໝ່`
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

  const riskColorClass = !hasCreditInputs
    ? 'text-zinc-500'
    : liveCreditAnalysis.riskGrade === 'A'
      ? 'text-emerald-700'
      : liveCreditAnalysis.riskGrade === 'B'
        ? 'text-amber-700'
        : liveCreditAnalysis.riskGrade === 'C'
          ? 'text-orange-700'
          : 'text-red-700';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 tracking-tight">
            ສ້າງສັນຍາ, ປະເມີນຄວາມສ່ຽງ (DTI) ແລະ ຈຳລອງງວດຜ່ອນຊຳລະ
          </h1>
          <p className="text-sm text-zinc-600 mt-1">
            ຮອງຮັບ 3 ສະກຸນເງິນ (ກີບ, ບາດ, ໂດລາ), ຄຳນວນຄ່າປັບໃໝອັດຕະໂນມັດ ແລະ ເປີດໃຊ້ງານສັນຍາທັນທີ
          </p>
        </div>
        <button
          type="button"
          onClick={handleReset}
          disabled={isSaving}
          className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] text-xs font-medium text-zinc-700 bg-white border border-zinc-200 hover:bg-zinc-50 rounded-xl whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>ລ້າງຟອມ</span>
        </button>
      </div>

      {saveMessage && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 className="w-4.5 h-4.5 text-emerald-700 shrink-0" aria-hidden="true" />
            <span>{saveMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setSaveMessage(null);
              customerNameInputRef.current?.focus();
            }}
            className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 hover:bg-emerald-100 rounded-lg whitespace-nowrap cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>ສ້າງສັນຍາໃໝ່</span>
          </button>
        </div>
      )}

      {formError && (
        <div className="flex items-center gap-2.5 p-3.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-900">
          <AlertCircle className="w-4.5 h-4.5 text-red-700 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}

      {/* 2-Column Desktop Split / Stacked Mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Input Form */}
        <form
          onSubmit={handleCreateSubmit}
          className="lg:col-span-5 bg-white border border-zinc-200 rounded-2xl p-5 space-y-4"
        >
          <h2 className="text-base font-semibold text-zinc-900">
            1. ຂໍ້ມູນລູກຄ້າ ແລະ ເງື່ອນໄຂສິນເຊື່ອ
          </h2>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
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
                className="w-full px-3 py-2 min-h-[44px] text-sm border border-zinc-200 rounded-xl placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">ເບີໂທຕິດຕໍ່</label>
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="ເຊັ່ນ: 020 xxxx xxxx"
                  className="w-full px-3 py-2 min-h-[44px] text-sm font-num border border-zinc-200 rounded-xl placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">ວັນທີເລີ່ມສັນຍາ</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 min-h-[44px] text-sm font-num border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">ທີ່ຢູ່ (ບ້ານ / ເມືອງ)</label>
              <input
                type="text"
                value={villageDistrict}
                onChange={(e) => setVillageDistrict(e.target.value)}
                placeholder="ປ້ອນບ້ານ, ເມືອງ, ແຂວງ"
                className="w-full px-3 py-2 min-h-[44px] text-sm border border-zinc-200 rounded-xl placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">ຈຸດປະສົງການກູ້ຢືມ</label>
              <input
                type="text"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="ປ້ອນຈຸດປະສົງການກູ້ຢືມ"
                className="w-full px-3 py-2 min-h-[44px] text-sm border border-zinc-200 rounded-xl placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
            </div>
          </div>

          <hr className="border-zinc-200" />

          {/* Currency Selector */}
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1.5">
              ສະກຸນເງິນສັນຍາ
            </label>
            <div className="grid grid-cols-3 gap-1 p-1 bg-zinc-100 rounded-xl">
              {CURRENCY_CODES.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => handleCurrencyChange(code)}
                  className={`py-2 px-2 min-h-[44px] text-xs font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                    currency === code
                      ? 'bg-white text-zinc-900 shadow-sm'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {CURRENCY_CONFIG[code].label}
                </button>
              ))}
            </div>
          </div>

          {/* Interest Method Segmented Toggle */}
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1.5">
              ຮູບແບບການຄິດໄລ່ດອກເບ້ຍ
            </label>
            <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-100 rounded-xl">
              <button
                type="button"
                onClick={() => setInterestMethod('reducing')}
                className={`py-2 px-3 min-h-[44px] text-xs font-medium rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  interestMethod === 'reducing'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                ຫຼຸດຕົ້ນຫຼຸດດອກ (Reducing)
              </button>
              <button
                type="button"
                onClick={() => setInterestMethod('flat')}
                className={`py-2 px-3 min-h-[40px] text-xs font-medium rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  interestMethod === 'flat'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                ຄົງທີ່ (Flat Rate)
              </button>
            </div>
          </div>

          {/* 5 Payment Frequencies Selector */}
          <div>
            <label htmlFor="frequency-select" className="block text-xs font-medium text-zinc-700 mb-1.5">
              ຄວາມຖີ່ການຜ່ອນຊຳລະ
            </label>
            <select
              id="frequency-select"
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as PaymentFrequency)}
              className="w-full px-3 py-2 min-h-[44px] text-sm font-medium bg-white border border-zinc-200 rounded-xl text-zinc-800 focus:outline-none focus:ring-2 focus:ring-amber-600"
            >
              {FREQUENCY_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {FREQUENCY_LABELS[opt]}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-zinc-500 mt-1">
              {frequency === 'daily'
                ? 'ຄຳນວນງວດຕໍ່ເນື່ອງທຸກໆ 1 ມື້ (30 ງວດ = 1 ເດືອນ)'
                : frequency === 'weekly'
                  ? 'ຄຳນວນງວດທຸກໆ 7 ມື້ (4 ງວດ = 1 ເດືອນ)'
                  : frequency === 'every_10_days'
                    ? 'ຄຳນວນງວດທຸກໆ 10 ມື້ (3 ງວດ = 1 ເດືອນ)'
                    : frequency === 'every_15_days'
                      ? 'ຄຳນວນງວດທຸກໆ 15 ມື້ (2 ງວດ = 1 ເດືອນ)'
                      : 'ຄຳນວນງວດທຸກໆ 1 ເດືອນ (1 ງວດ = 1 ເດືອນ)'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                ວົງເງິນກູ້ຢືມ ({unitName} / {currency})
              </label>
              <input
                type="text"
                inputMode={allowDecimals ? 'decimal' : 'numeric'}
                value={principalInput}
                onChange={(e) => setPrincipalInput(formatMoneyInputText(e.target.value, allowDecimals))}
                placeholder={`ປ້ອນວົງເງິນກູ້ (${unitName})`}
                className="w-full px-3 py-2 min-h-[44px] text-sm font-num font-semibold border border-zinc-200 rounded-xl placeholder:text-zinc-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                ອັດຕາດອກເບ້ຍ (%/ເດືອນ)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={interestRateInput}
                onChange={(e) => setInterestRateInput(sanitizeDecimalText(e.target.value))}
                placeholder="ເຊັ່ນ: 2.5"
                className="w-full px-3 py-2 min-h-[44px] text-sm font-num border border-zinc-200 rounded-xl placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
              {periodRatePct !== null && frequency !== 'monthly' && (
                <p className="text-[11px] text-zinc-500 mt-1 font-num">
                  ອັດຕາຕໍ່ງວດ ({FREQUENCY_SHORT_LABELS[frequency]}) ≈ {periodRatePct.toFixed(3)}%/ງວດ
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                ຈຳນວນງວດ
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={termCountInput}
                onChange={(e) => setTermCountInput(sanitizeIntText(e.target.value))}
                placeholder="ປ້ອນຈຳນວນງວດ"
                className="w-full px-3 py-2 min-h-[44px] text-sm font-num border border-zinc-200 rounded-xl placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
              {equivalentMonths !== null && (
                <p className="text-[11px] text-amber-800 mt-1 font-num">
                  ≈ {equivalentMonths} ເດືອນ
                </p>
              )}
            </div>

            {/* Penalty Fee Input (Money -> Live Percentage) */}
            <div className="sm:col-span-3">
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-medium text-zinc-700">
                  ຄ່າປັບໃໝ ({unitName} / ມື້ຊັກຊ້າ)
                </label>
                <span className="text-xs font-num font-semibold text-amber-800">
                  ຄິດເປັນ {penaltyAmount > 0 && penaltyReferenceAmount > 0 ? `${livePenaltyRatePct}%` : '0%'}
                </span>
              </div>
              <input
                type="text"
                inputMode={allowDecimals ? 'decimal' : 'numeric'}
                value={penaltyAmountInput}
                onChange={(e) => setPenaltyAmountInput(formatMoneyInputText(e.target.value, allowDecimals))}
                placeholder={`ປ້ອນຄ່າປັບໃໝຕໍ່ມື້ (${unitName})`}
                className="w-full px-3 py-2 min-h-[44px] text-sm font-num border border-zinc-200 rounded-xl placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
              <p className="text-[11px] text-zinc-500 mt-1 font-num">
                {penaltyAmount > 0 && penaltyReferenceAmount > 0
                  ? `ຄ່າປັບໃໝ ${formatCurrency(penaltyAmount, currency)}/ມື້ ≈ ${livePenaltyRatePct}% ຂອງ${totals.firstInstallment > 0 ? 'ຄ່າງວດທຳອິດ' : 'ວົງເງິນກູ້'}`
                  : 'ປ່ອຍວ່າງຖ້າບໍ່ຄິດຄ່າປັບໃໝ (0%)'}
              </p>
            </div>
          </div>

          <hr className="border-zinc-200" />

          {/* Section 2: Credit Scoring & DTI */}
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-zinc-900">
              2. ວິເຄາະຄວາມສາມາດຊຳລະໜີ້ (DTI & Credit Scoring)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  ລາຍຮັບຕໍ່ເດືອນ ({unitName})
                </label>
                <input
                  type="text"
                  inputMode={allowDecimals ? 'decimal' : 'numeric'}
                  value={monthlyIncomeInput}
                  onChange={(e) =>
                    setMonthlyIncomeInput(formatMoneyInputText(e.target.value, allowDecimals))
                  }
                  placeholder={`ປ້ອນລາຍຮັບຕໍ່ເດືອນ (${unitName})`}
                  className="w-full px-3 py-2 min-h-[44px] text-sm font-num border border-zinc-200 rounded-xl placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  ລາຍຈ່າຍ/ໜີ້ສິນອື່ນ ({unitName})
                </label>
                <input
                  type="text"
                  inputMode={allowDecimals ? 'decimal' : 'numeric'}
                  value={monthlyExpensesInput}
                  onChange={(e) =>
                    setMonthlyExpensesInput(formatMoneyInputText(e.target.value, allowDecimals))
                  }
                  placeholder={`ປ້ອນລາຍຈ່າຍຕໍ່ເດືອນ (${unitName})`}
                  className="w-full px-3 py-2 min-h-[44px] text-sm font-num border border-zinc-200 rounded-xl placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>
            </div>
          </div>

          <hr className="border-zinc-200" />

          {/* Section 3: Collateral Management */}
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-zinc-900">
              3. ຂໍ້ມູນຫຼັກຊັບຄ້ຳປະກັນ (Collateral)
            </h2>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">ປະເພດຫຼັກຊັບ</label>
              <select
                value={collateralType}
                onChange={(e) => setCollateralType(e.target.value as CollateralType)}
                className="w-full px-3 py-2 min-h-[44px] text-sm bg-white border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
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
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    ລາຍລະອຽດ / ເລກທີເອກະສານ
                  </label>
                  <input
                    type="text"
                    value={collateralDesc}
                    onChange={(e) => setCollateralDesc(e.target.value)}
                    placeholder="ປ້ອນລາຍລະອຽດ ຫຼື ເລກທີເອກະສານຫຼັກຊັບ"
                    className="w-full px-3 py-2 min-h-[44px] text-sm border border-zinc-200 rounded-xl placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-600"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    ມູນຄ່າປະເມີນຫຼັກຊັບ ({unitName})
                  </label>
                  <input
                    type="text"
                    inputMode={allowDecimals ? 'decimal' : 'numeric'}
                    value={collateralValueInput}
                    onChange={(e) =>
                      setCollateralValueInput(formatMoneyInputText(e.target.value, allowDecimals))
                    }
                    placeholder={`ປ້ອນມູນຄ່າປະເມີນຫຼັກຊັບ (${unitName})`}
                    className="w-full px-3 py-2 min-h-[42px] text-sm font-num border border-zinc-200 rounded-xl placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-600"
                  />
                </div>
              </div>
            )}
          </div>

          {recentDuplicateMatch && (
            <div className="flex items-start gap-2.5 p-3 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <div className="font-semibold">
                  ແຈ້ງເຕືອນຂໍ້ມູນຊ້ຳ ({recentDuplicateMatch.reason})
                </div>
                <p className="text-amber-900 leading-relaxed">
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
              disabled={isSaving}
              className="btn-tactile flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-sm font-medium rounded-xl whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Calculator className="w-4 h-4 text-amber-300" aria-hidden="true" />
              <span>ຈຳລອງຕາຕະລາງ</span>
            </button>
            <button
              type="submit"
              disabled={isSaving}
              aria-busy={isSaving}
              className={`btn-tactile flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-white text-sm font-medium rounded-xl whitespace-nowrap cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                isDuplicateConfirmed && !isSaving
                  ? 'bg-orange-600 hover:bg-orange-700'
                  : 'bg-amber-600 hover:bg-amber-700'
              }`}
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>ກຳລັງບັນທຶກ...</span>
                </>
              ) : isDuplicateConfirmed ? (
                <>
                  <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                  <span>ຢືນຢັນສ້າງສັນຍາຊ້ຳ</span>
                </>
              ) : (
                <>
                  <FilePlus2 className="w-4 h-4" aria-hidden="true" />
                  <span>ບັນທຶກ ແລະ ເປີດໃຊ້ງານສັນຍາ</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Right: Credit Risk Card + Transparent Amortization Schedule Preview */}
        <div className="lg:col-span-7 space-y-5">
          {/* Live Credit Scoring & Collateral Assessment Panel */}
          <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {!hasCreditInputs ||
                liveCreditAnalysis.riskGrade === 'A' ||
                liveCreditAnalysis.riskGrade === 'B' ? (
                  <ShieldCheck
                    className={`w-5 h-5 shrink-0 ${
                      hasCreditInputs ? 'text-emerald-700' : 'text-zinc-400'
                    }`}
                    aria-hidden="true"
                  />
                ) : (
                  <ShieldAlert className="w-5 h-5 text-orange-700 shrink-0" aria-hidden="true" />
                )}
                <h2 className="text-base font-semibold text-zinc-900">
                  ຜົນການປະເມີນຄວາມສ່ຽງສິນເຊື່ອ (Credit Scoring & DTI)
                </h2>
              </div>
              <span className={`font-num text-sm font-bold ${riskColorClass}`}>
                {hasCreditInputs
                  ? `ເກຣດ ${liveCreditAnalysis.riskGrade} · ${liveCreditAnalysis.creditScore}/100 ຄະແນນ`
                  : 'ລໍຖ້າຂໍ້ມູນປະເມີນ'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-1">
              <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200/80">
                <div className="text-xs text-zinc-500">ອັດຕາສ່ວນໜີ້ຕໍ່ລາຍຮັບ (DTI)</div>
                <div
                  className={`text-base font-bold font-num mt-0.5 ${
                    !hasCreditInputs
                      ? 'text-zinc-400'
                      : liveCreditAnalysis.dtiRatio <= 40
                        ? 'text-emerald-700'
                        : liveCreditAnalysis.dtiRatio <= 55
                          ? 'text-amber-700'
                          : 'text-red-700'
                  }`}
                >
                  {hasCreditInputs ? `${liveCreditAnalysis.dtiRatio}%` : '—'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200/80">
                <div className="text-xs text-zinc-500">ສັດສ່ວນກູ້ຕໍ່ຫຼັກຊັບ (LTV)</div>
                <div className="text-base font-bold font-num text-zinc-900 mt-0.5">
                  {collateralType === 'none'
                    ? 'ບໍ່ມີຫຼັກຊັບ'
                    : principalAmount > 0 && collateralValue > 0
                      ? `${ltvRatio}%`
                      : '—'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200/80">
                <div className="text-xs text-zinc-500">ຄ່າປັບໃໝຊັກຊ້າ/ມື້</div>
                <div className="text-sm font-bold font-num text-zinc-900 mt-0.5">
                  {penaltyAmount > 0
                    ? `${formatCurrency(penaltyAmount, currency)} (${livePenaltyRatePct}%)`
                    : '0%'}
                </div>
              </div>
            </div>

            <p className="text-xs text-zinc-700 bg-[#FAF9F5] border border-amber-200/70 rounded-xl px-3.5 py-2.5">
              <span className="font-semibold text-zinc-900">ຄຳແນະນຳລະບົບ:</span>{' '}
              {hasCreditInputs
                ? liveCreditAnalysis.recommendation
                : 'ປ້ອນວົງເງິນກູ້ ແລະ ລາຍຮັບຕໍ່ເດືອນ ເພື່ອໃຫ້ລະບົບປະເມີນຄະແນນຄວາມສ່ຽງ ແລະ DTI ອັດຕະໂນມັດ'}
            </p>
          </div>

          <div
            ref={scheduleRef}
            className="bg-white border border-zinc-200 rounded-2xl overflow-hidden"
          >
            <div className="p-5 border-b border-zinc-200">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-zinc-900">
                    ຕາຕະລາງການຜ່ອນຊຳລະ (Amortization Schedule)
                  </h2>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    ກວດສອບລາຍລະອຽດຕົ້ນທຶນ ແລະ ດອກເບ້ຍແຕ່ລະງວດ ({currencyMeta.label})
                  </p>
                </div>
                <span className="text-xs font-medium text-amber-800 font-num">
                  {simulatedSchedule.length} ງວດ · {FREQUENCY_SHORT_LABELS[frequency]} ·{' '}
                  {interestMethod === 'flat' ? 'Flat Rate' : 'Reducing'}
                </span>
              </div>

              {/* Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-4 border-t border-zinc-100">
                <div>
                  <div className="text-xs text-zinc-500">ຈ່າຍງວດທຳອິດ</div>
                  <div className="text-sm font-bold text-zinc-900 font-num mt-0.5">
                    {formatCurrency(totals.firstInstallment, currency)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-zinc-500">ຕົ້ນທຶນທັງໝົດ</div>
                  <div className="text-sm font-bold text-amber-800 font-num mt-0.5">
                    {formatCurrency(totals.totalPrincipal, currency)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-zinc-500">ດອກເບ້ຍລວມ</div>
                  <div className="text-sm font-bold text-emerald-700 font-num mt-0.5">
                    {formatCurrency(totals.totalInterest, currency)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-zinc-500">ຍອດຊຳລະລວມ</div>
                  <div className="text-sm font-bold text-zinc-900 font-num mt-0.5">
                    {formatCurrency(totals.totalPayable, currency)}
                  </div>
                </div>
              </div>
            </div>

            {simulatedSchedule.length === 0 ? (
              <div className="p-8 text-center text-xs sm:text-sm text-zinc-500">
                ປ້ອນວົງເງິນກູ້ຢືມ, ອັດຕາດອກເບ້ຍ ແລະ ຈຳນວນງວດ ເພື່ອສະແດງຕາຕະລາງຜ່ອນຊຳລະອັດຕະໂນມັດ
              </div>
            ) : (
              <div className="max-h-[460px] overflow-x-auto overflow-y-auto overscroll-contain">
                <table className="w-full min-w-[540px] text-left border-collapse">
                  <thead className="sticky top-0 bg-zinc-50 border-b border-zinc-200 text-xs font-semibold text-zinc-600 z-10">
                    <tr>
                      <th className="py-2.5 px-3">ງວດ</th>
                      <th className="py-2.5 px-3">ວັນຄົບກຳນົດ</th>
                      <th className="py-2.5 px-3 text-right">ຕົ້ນທຶນ</th>
                      <th className="py-2.5 px-3 text-right">ດອກເບ້ຍ</th>
                      <th className="py-2.5 px-3 text-right">ລວມຕ້ອງຊຳລະ</th>
                      <th className="py-2.5 px-3 text-right">ຍອດຄົງເຫຼືອ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 text-xs sm:text-sm">
                    {simulatedSchedule.map((row) => (
                      <tr key={row.installmentNo} className="hover:bg-zinc-50/70">
                        <td className="py-2.5 px-3 font-num font-medium text-zinc-700">
                          #{row.installmentNo}
                        </td>
                        <td className="py-2.5 px-3 font-num text-zinc-600 whitespace-nowrap">
                          {formatDateLao(row.dueDate)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-zinc-800 whitespace-nowrap">
                          {formatCurrency(row.principalDue, currency)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-emerald-700 whitespace-nowrap">
                          {formatCurrency(row.interestDue, currency)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num font-semibold text-zinc-900 whitespace-nowrap">
                          {formatCurrency(row.totalDue, currency)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-zinc-500 whitespace-nowrap">
                          {formatCurrency(row.endingBalance, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
