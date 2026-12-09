import { Save, X } from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  CollateralType,
  CurrencyCode,
  InterestMethod,
  LoanContract,
  PaymentFrequency,
} from '../types/loan';
import {
  calculateCreditAnalysis,
  calculatePenaltyPercent,
  COLLATERAL_LABELS,
  CURRENCY_CODES,
  CURRENCY_CONFIG,
  deriveLoanStatus,
  formatCurrency,
  formatMoneyInputText,
  formatNumberToInputText,
  FREQUENCY_LABELS,
  generateAmortizationSchedule,
  getMonthlyInstallmentEquivalent,
  getTodayIso,
  parseMoneyInputText,
  resolveCurrency,
  roundForCurrency,
} from '../utils/loanMath';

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

function sanitizeIntText(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  const num = Math.min(365, parseInt(digits, 10));
  return num > 0 ? String(num) : '';
}

export function EditLoanModal({ loan, onClose, onSave }: EditLoanModalProps) {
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
  const [startDate, setStartDate] = useState('');

  const [collateralType, setCollateralType] = useState<CollateralType>('land_title');
  const [collateralDesc, setCollateralDesc] = useState('');
  const [collateralValueInput, setCollateralValueInput] = useState('');

  const [monthlyIncomeInput, setMonthlyIncomeInput] = useState('');
  const [monthlyExpensesInput, setMonthlyExpensesInput] = useState('');

  useEffect(() => {
    if (!loan) return;
    const cur = resolveCurrency(loan.currency);
    setCustomerName(loan.customerName);
    setCustomerPhone(loan.customerPhone);
    setVillageDistrict(loan.villageDistrict);
    setPurpose(loan.purpose);
    setCurrency(cur);
    setPrincipalInput(formatNumberToInputText(loan.principalAmount, cur));
    setInterestRateInput(String(loan.monthlyInterestRate ?? 0));
    setTermCountInput(String(loan.termCount ?? 1));

    const firstDue = loan.schedule[0]?.totalDue || loan.principalAmount;
    const initialPenaltyAmt =
      typeof loan.dailyPenaltyAmount === 'number'
        ? loan.dailyPenaltyAmount
        : loan.dailyPenaltyRate && loan.dailyPenaltyRate > 0
          ? roundForCurrency(firstDue * (loan.dailyPenaltyRate / 100), cur)
          : 0;
    setPenaltyAmountInput(formatNumberToInputText(initialPenaltyAmt, cur));

    setInterestMethod(loan.interestMethod);
    setFrequency(loan.frequency);
    setStartDate(loan.startDate);
    setCollateralType(loan.collateral?.type ?? 'none');
    setCollateralDesc(loan.collateral?.description ?? '');
    setCollateralValueInput(formatNumberToInputText(loan.collateral?.estimatedValue, cur));
    setMonthlyIncomeInput(formatNumberToInputText(loan.creditAnalysis?.monthlyIncome, cur));
    setMonthlyExpensesInput(formatNumberToInputText(loan.creditAnalysis?.monthlyExpenses, cur));
  }, [loan]);

  const allowDecimals = currency === 'USD';
  const unitName = CURRENCY_CONFIG[currency].unitName;
  const parsedPrincipal = parseMoneyInputText(principalInput, allowDecimals);
  const parsedRate =
    interestRateInput === '' ? 0 : Math.max(0, Math.min(100, Number(interestRateInput) || 0));
  const parsedTerm =
    termCountInput === '' ? 0 : Math.max(0, Math.min(365, parseInt(termCountInput, 10) || 0));
  const parsedPenaltyAmount = parseMoneyInputText(penaltyAmountInput, allowDecimals);
  const parsedCollateralVal = parseMoneyInputText(collateralValueInput, allowDecimals);
  const parsedIncome = parseMoneyInputText(monthlyIncomeInput, allowDecimals);
  const parsedExpenses = parseMoneyInputText(monthlyExpensesInput, allowDecimals);

  const previewFirstInstallment = useMemo(() => {
    if (parsedPrincipal <= 0 || parsedTerm <= 0) return 0;
    const rows = generateAmortizationSchedule({
      principalAmount: parsedPrincipal,
      monthlyInterestRate: parsedRate,
      termCount: parsedTerm,
      interestMethod,
      frequency,
      startDate: startDate || getTodayIso(),
      currency,
    });
    return rows[0]?.totalDue ?? 0;
  }, [parsedPrincipal, parsedRate, parsedTerm, interestMethod, frequency, startDate, currency]);

  if (!loan) return null;

  const penaltyReferenceAmount =
    previewFirstInstallment > 0 ? previewFirstInstallment : parsedPrincipal || loan.principalAmount;
  const livePenaltyRatePct = calculatePenaltyPercent(parsedPenaltyAmount, penaltyReferenceAmount);

  const handleCurrencyChange = (nextCur: CurrencyCode) => {
    setCurrency(nextCur);
    const nextAllowDecimals = nextCur === 'USD';
    setPrincipalInput((prev) => formatMoneyInputText(prev, nextAllowDecimals));
    setPenaltyAmountInput((prev) => formatMoneyInputText(prev, nextAllowDecimals));
    setCollateralValueInput((prev) => formatMoneyInputText(prev, nextAllowDecimals));
    setMonthlyIncomeInput((prev) => formatMoneyInputText(prev, nextAllowDecimals));
    setMonthlyExpensesInput((prev) => formatMoneyInputText(prev, nextAllowDecimals));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanPrincipal = Math.max(1, parsedPrincipal || loan.principalAmount);
    const cleanRate = Math.max(0, Math.min(100, parsedRate));
    const cleanTerm = Math.max(1, Math.min(365, parsedTerm || loan.termCount || 1));
    const todayIso = getTodayIso();

    const termsChanged =
      cleanPrincipal !== loan.principalAmount ||
      cleanRate !== loan.monthlyInterestRate ||
      cleanTerm !== loan.termCount ||
      interestMethod !== loan.interestMethod ||
      frequency !== loan.frequency ||
      startDate !== loan.startDate ||
      currency !== resolveCurrency(loan.currency);

    let nextSchedule = loan.schedule;
    let totalPrincipalPaid = loan.totalPrincipalPaid;
    let totalInterestPaid = loan.totalInterestPaid;

    if (termsChanged) {
      const previouslyPaidCount = loan.schedule.filter((r) => r.status === 'paid').length;
      const regenerated = generateAmortizationSchedule({
        principalAmount: cleanPrincipal,
        monthlyInterestRate: cleanRate,
        termCount: cleanTerm,
        interestMethod,
        frequency,
        startDate: startDate || loan.startDate,
        currency,
      });

      totalPrincipalPaid = 0;
      totalInterestPaid = 0;

      nextSchedule = regenerated.map((row, idx) => {
        const prevRow = loan.schedule[idx];
        if (idx < previouslyPaidCount && prevRow?.status === 'paid') {
          totalPrincipalPaid = roundForCurrency(totalPrincipalPaid + row.principalDue, currency);
          totalInterestPaid = roundForCurrency(totalInterestPaid + row.interestDue, currency);
          return {
            ...row,
            status: 'paid' as const,
            paidAmount: prevRow.paidAmount ?? row.totalDue,
            ...(typeof prevRow.lateFeePaid === 'number' ? { lateFeePaid: prevRow.lateFeePaid } : {}),
            paidAt: prevRow.paidAt ?? `${row.dueDate}T10:00:00`,
          };
        }
        if (row.dueDate < todayIso) {
          return { ...row, status: 'overdue' as const };
        }
        return row;
      });
    }

    const firstDue = nextSchedule[0]?.totalDue ?? cleanPrincipal;
    const monthlyEquivalent = getMonthlyInstallmentEquivalent(firstDue, frequency);
    const creditAnalysis = calculateCreditAnalysis({
      monthlyIncome: Math.max(0, parsedIncome),
      monthlyExpenses: Math.max(0, parsedExpenses),
      monthlyInstallmentEquivalent: monthlyEquivalent,
      principalAmount: cleanPrincipal,
      collateralValue: collateralType === 'none' ? 0 : Math.max(0, parsedCollateralVal),
      collateralType,
      currency,
    });

    const cleanColVal = collateralType === 'none' ? 0 : Math.max(0, parsedCollateralVal);
    const ltvRatio =
      cleanColVal > 0 ? Math.round((cleanPrincipal / cleanColVal) * 1000) / 10 : 100;

    const computedPenaltyPct = Math.min(
      100,
      calculatePenaltyPercent(parsedPenaltyAmount, firstDue)
    );

    const updatedLoan: LoanContract = {
      ...loan,
      customerName: customerName.trim() || loan.customerName,
      customerPhone: customerPhone.trim() || loan.customerPhone,
      villageDistrict: villageDistrict.trim() || loan.villageDistrict,
      purpose: purpose.trim() || loan.purpose,
      currency,
      principalAmount: cleanPrincipal,
      monthlyInterestRate: cleanRate,
      termCount: cleanTerm,
      interestMethod,
      frequency,
      startDate: startDate || loan.startDate,
      dailyPenaltyAmount: parsedPenaltyAmount,
      dailyPenaltyRate: computedPenaltyPct,
      approvalStatus: 'approved',
      schedule: nextSchedule,
      totalPrincipalPaid,
      totalInterestPaid,
      status: loan.earlyPayoffClosed ? 'closed' : deriveLoanStatus(nextSchedule, todayIso),
      creditAnalysis,
      collateral: {
        type: collateralType,
        description:
          collateralDesc.trim() ||
          (collateralType === 'none' ? 'ບໍ່ມີຫຼັກຊັບຄ້ຳປະກັນ' : COLLATERAL_LABELS[collateralType]),
        estimatedValue: cleanColVal,
        ltvRatio,
        verified: collateralType !== 'none',
      },
    };

    onSave(updatedLoan);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-loan-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-[95vw] sm:w-full sm:max-w-2xl bg-white rounded-2xl border border-zinc-200 p-4 sm:p-6 space-y-5 max-h-[88vh] overflow-y-auto overscroll-contain shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="edit-loan-title" className="text-base sm:text-lg font-bold text-zinc-900">
              ແກ້ໄຂຂໍ້ມູນສັນຍາ ແລະ ລູກຄ້າ
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5 font-num">{loan.id}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ປິດ"
            className="btn-tactile min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Customer Info */}
        <div className="space-y-3">
          <h3 className="text-xs font-semibold text-zinc-700 uppercase tracking-wide">
            ຂໍ້ມູນລູກຄ້າ
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">ຊື່ ແລະ ນາມສະກຸນ</label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="ປ້ອນຊື່ ແລະ ນາມສະກຸນ"
                className="w-full px-3 py-2 min-h-[44px] text-sm bg-zinc-50 border border-zinc-200 rounded-xl placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">ເບີໂທລະສັບ</label>
              <input
                type="text"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="ເຊັ່ນ: 020 xxxx xxxx"
                className="w-full px-3 py-2 min-h-[44px] text-sm font-num bg-zinc-50 border border-zinc-200 rounded-xl placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">ບ້ານ / ເມືອງ</label>
              <input
                type="text"
                required
                value={villageDistrict}
                onChange={(e) => setVillageDistrict(e.target.value)}
                placeholder="ປ້ອນບ້ານ, ເມືອງ"
                className="w-full px-3 py-2 min-h-[44px] text-sm bg-zinc-50 border border-zinc-200 rounded-xl placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">ເປົ້າໝາຍການກູ້</label>
              <input
                type="text"
                required
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="ປ້ອນຈຸດປະສົງການກູ້"
                className="w-full px-3 py-2 min-h-[44px] text-sm bg-zinc-50 border border-zinc-200 rounded-xl placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              />
            </div>
          </div>
        </div>

        {/* Loan Terms */}
        <div className="space-y-3 pt-2 border-t border-zinc-100">
          <h3 className="text-xs font-semibold text-zinc-700 uppercase tracking-wide">
            ເງື່ອນໄຂສັນຍາສິນເຊື່ອ
          </h3>

          {/* Currency selector */}
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1.5">ສະກຸນເງິນ</label>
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                ວົງເງິນກູ້ ({unitName})
              </label>
              <input
                type="text"
                inputMode={allowDecimals ? 'decimal' : 'numeric'}
                required
                value={principalInput}
                onChange={(e) => setPrincipalInput(formatMoneyInputText(e.target.value, allowDecimals))}
                placeholder={`ປ້ອນວົງເງິນກູ້ (${unitName})`}
                className="w-full px-3 py-2 min-h-[44px] text-sm font-num bg-zinc-50 border border-zinc-200 rounded-xl placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">ດອກເບ້ຍ (%/ເດືອນ)</label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={interestRateInput}
                onChange={(e) => setInterestRateInput(sanitizeDecimalText(e.target.value))}
                placeholder="ເຊັ່ນ: 2.5"
                className="w-full px-3 py-2 min-h-[44px] text-sm font-num bg-zinc-50 border border-zinc-200 rounded-xl placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">ຈຳນວນງວດ</label>
              <input
                type="text"
                inputMode="numeric"
                required
                value={termCountInput}
                onChange={(e) => setTermCountInput(sanitizeIntText(e.target.value))}
                placeholder="ປ້ອນຈຳນວນງວດ"
                className="w-full px-3 py-2 min-h-[44px] text-sm font-num bg-zinc-50 border border-zinc-200 rounded-xl placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">ວິທີຄິດໄລ່ດອກເບ້ຍ</label>
              <select
                value={interestMethod}
                onChange={(e) => setInterestMethod(e.target.value as InterestMethod)}
                className="w-full px-3 py-2 min-h-[44px] text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              >
                <option value="reducing">ຫຼຸດຕົ້ນຫຼຸດດອກ (Reducing)</option>
                <option value="flat">ຄົງທີ່ (Flat Rate)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">ຮອບຊຳລະ</label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as PaymentFrequency)}
                className="w-full px-3 py-2 min-h-[44px] text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              >
                {Object.entries(FREQUENCY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">ວັນທີເລີ່ມສັນຍາ</label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 min-h-[44px] text-sm font-num bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              />
            </div>

            <div className="sm:col-span-3">
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-medium text-zinc-700">
                  ຄ່າປັບໃໝ ({unitName} / ມື້ຊັກຊ້າ)
                </label>
                <span className="text-xs font-num font-semibold text-amber-800">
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
                className="w-full px-3 py-2 min-h-[44px] text-sm font-num bg-zinc-50 border border-zinc-200 rounded-xl placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              />
              <p className="text-[11px] text-zinc-500 mt-1 font-num">
                {parsedPenaltyAmount > 0 && penaltyReferenceAmount > 0
                  ? `ຄ່າປັບໃໝ ${formatCurrency(parsedPenaltyAmount, currency)}/ມື້ ≈ ${livePenaltyRatePct}% ຂອງຄ່າງວດທຳອິດ`
                  : 'ປ່ອຍວ່າງຖ້າບໍ່ຄິດຄ່າປັບໃໝ (0%)'}
              </p>
            </div>
          </div>
        </div>

        {/* Income & Collateral */}
        <div className="space-y-3 pt-2 border-t border-zinc-100">
          <h3 className="text-xs font-semibold text-zinc-700 uppercase tracking-wide">
            ຫຼັກຊັບຄ້ຳປະກັນ & ລາຍຮັບ
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">ປະເພດຫຼັກຊັບ</label>
              <select
                value={collateralType}
                onChange={(e) => setCollateralType(e.target.value as CollateralType)}
                className="w-full px-3 py-2 min-h-[44px] text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              >
                {Object.entries(COLLATERAL_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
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
                className="w-full px-3 py-2 min-h-[44px] text-sm font-num bg-zinc-50 border border-zinc-200 rounded-xl placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-700 mb-1">ລາຍລະອຽດຫຼັກຊັບ</label>
              <input
                type="text"
                value={collateralDesc}
                onChange={(e) => setCollateralDesc(e.target.value)}
                placeholder="ປ້ອນລາຍລະອຽດຫຼັກຊັບຄ້ຳປະກັນ"
                className="w-full px-3 py-2 min-h-[44px] text-sm bg-zinc-50 border border-zinc-200 rounded-xl placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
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
                className="w-full px-3 py-2 min-h-[44px] text-sm font-num bg-zinc-50 border border-zinc-200 rounded-xl placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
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
                className="w-full px-3 py-2 min-h-[44px] text-sm font-num bg-zinc-50 border border-zinc-200 rounded-xl placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2 border-t border-zinc-100">
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile min-h-[44px] px-4 py-2 text-sm font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-xl cursor-pointer"
          >
            ຍົກເລີກ
          </button>
          <button
            type="submit"
            className="btn-tactile min-h-[44px] px-5 py-2 text-sm font-semibold text-amber-50 bg-zinc-900 hover:bg-zinc-800 rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4 text-amber-300" aria-hidden="true" />
            <span>ບັນທຶກການແກ້ໄຂ</span>
          </button>
        </div>
      </form>
    </div>
  );
}
