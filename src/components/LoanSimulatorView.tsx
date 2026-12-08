import {
  Calculator,
  CheckCircle2,
  FilePlus2,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import {
  CollateralType,
  InterestMethod,
  LoanContract,
  PaymentFrequency,
  StaffOfficer,
} from '../types/loan';
import {
  calculateCreditAnalysis,
  COLLATERAL_LABELS,
  formatDateLao,
  formatLAK,
  generateAmortizationSchedule,
  getTodayIso,
} from '../utils/loanMath';

interface LoanSimulatorViewProps {
  currentOfficer: StaffOfficer;
  isOfflineMode: boolean;
  onCreateLoan: (loan: LoanContract) => void;
}

export function LoanSimulatorView({
  currentOfficer,
  isOfflineMode,
  onCreateLoan,
}: LoanSimulatorViewProps) {
  const todayIso = getTodayIso();

  const [customerName, setCustomerName] = useState('ທ້າວ ສຸລິຍາ ພົມມະວົງ');
  const [customerPhone, setCustomerPhone] = useState('020 5567 8890');
  const [villageDistrict, setVillageDistrict] = useState('ບ້ານ ໂພນສະຫວ່າງ, ຈັນທະບູລີ');
  const [purpose, setPurpose] = useState('ທຶນຂະຫຍາຍຮ້ານຄ້າ ແລະ ຊື້ອຸປະກອນ');

  const [principalAmount, setPrincipalAmount] = useState<number>(20000000);
  const [monthlyInterestRate, setMonthlyInterestRate] = useState<number>(2.0);
  const [termCount, setTermCount] = useState<number>(12);
  const [interestMethod, setInterestMethod] = useState<InterestMethod>('reducing');
  const [frequency, setFrequency] = useState<PaymentFrequency>('monthly');
  const [startDate, setStartDate] = useState<string>(todayIso);

  // Credit Scoring & DTI inputs
  const [monthlyIncome, setMonthlyIncome] = useState<number>(10500000);
  const [monthlyExpenses, setMonthlyExpenses] = useState<number>(2200000);

  // Collateral inputs
  const [collateralType, setCollateralType] = useState<CollateralType>('land_title');
  const [collateralDesc, setCollateralDesc] = useState('ໃບຕາດິນຂອບທອງ ບ້ານ ໂພນສະຫວ່າງ');
  const [collateralValue, setCollateralValue] = useState<number>(45000000);

  const [simulatedSchedule, setSimulatedSchedule] = useState(() =>
    generateAmortizationSchedule({
      principalAmount: 20000000,
      monthlyInterestRate: 2.0,
      termCount: 12,
      interestMethod: 'reducing',
      frequency: 'monthly',
      startDate: todayIso,
    })
  );
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const handleSimulate = () => {
    const rows = generateAmortizationSchedule({
      principalAmount: Math.max(100000, principalAmount),
      monthlyInterestRate: Math.max(0, monthlyInterestRate),
      termCount: Math.max(1, Math.min(365, termCount)),
      interestMethod,
      frequency,
      startDate,
    });
    setSimulatedSchedule(rows);
    setSaveMessage(null);
  };

  const totals = useMemo(() => {
    const totalPrincipal = simulatedSchedule.reduce((s, r) => s + r.principalDue, 0);
    const totalInterest = simulatedSchedule.reduce((s, r) => s + r.interestDue, 0);
    const totalPayable = simulatedSchedule.reduce((s, r) => s + r.totalDue, 0);
    const firstInstallment = simulatedSchedule[0]?.totalDue ?? 0;
    return { totalPrincipal, totalInterest, totalPayable, firstInstallment };
  }, [simulatedSchedule]);

  const liveCreditAnalysis = useMemo(() => {
    const liveSchedule = generateAmortizationSchedule({
      principalAmount: Math.max(100000, principalAmount),
      monthlyInterestRate: Math.max(0, monthlyInterestRate),
      termCount: Math.max(1, Math.min(365, termCount)),
      interestMethod,
      frequency,
      startDate,
    });
    const firstDue = liveSchedule[0]?.totalDue ?? 0;
    const monthlyInstallmentEquivalent = frequency === 'daily' ? firstDue * 30 : firstDue;
    return calculateCreditAnalysis({
      monthlyIncome,
      monthlyExpenses,
      monthlyInstallmentEquivalent,
      principalAmount,
      collateralValue: collateralType === 'none' ? 0 : collateralValue,
      collateralType,
    });
  }, [
    principalAmount,
    monthlyInterestRate,
    termCount,
    interestMethod,
    frequency,
    startDate,
    monthlyIncome,
    monthlyExpenses,
    collateralValue,
    collateralType,
  ]);

  const ltvRatio = useMemo(() => {
    if (collateralType === 'none' || collateralValue <= 0) return 100;
    return Math.round((principalAmount / collateralValue) * 1000) / 10;
  }, [principalAmount, collateralValue, collateralType]);

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || principalAmount <= 0 || termCount <= 0) return;

    const freshSchedule = generateAmortizationSchedule({
      principalAmount,
      monthlyInterestRate,
      termCount,
      interestMethod,
      frequency,
      startDate,
    });
    setSimulatedSchedule(freshSchedule);

    const canDirectApprove =
      currentOfficer.roleCode === 'manager' &&
      (liveCreditAnalysis.riskGrade === 'A' || liveCreditAnalysis.riskGrade === 'B');

    const newId = `LN-2026-${String(Math.floor(1000 + Math.random() * 9000))}`;
    const nowIso = new Date().toISOString();

    const newLoan: LoanContract = {
      id: newId,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim() || '020 0000 0000',
      villageDistrict: villageDistrict.trim() || 'ນະຄອນຫຼວງວຽງຈັນ',
      purpose: purpose.trim() || 'ທຶນໝູນວຽນທຸລະກິດ',
      principalAmount,
      monthlyInterestRate,
      termCount,
      interestMethod,
      frequency,
      startDate,
      createdAt: nowIso,
      createdBy: currentOfficer.id,
      officerName: currentOfficer.name,
      schedule: freshSchedule,
      status: 'active',
      totalInterestPaid: 0,
      totalPrincipalPaid: 0,
      totalLateFeePaid: 0,
      dailyPenaltyRate: 0.15,
      creditAnalysis: liveCreditAnalysis,
      collateral: {
        type: collateralType,
        description:
          collateralType === 'none'
            ? 'ສິນເຊື່ອບໍ່ມີຫຼັກຊັບຄ້ຳປະກັນ'
            : collateralDesc.trim() || COLLATERAL_LABELS[collateralType],
        estimatedValue: collateralType === 'none' ? 0 : Math.max(0, collateralValue),
        ltvRatio,
        verified: currentOfficer.roleCode !== 'officer',
      },
      approvalStatus: canDirectApprove ? 'approved' : 'pending_review',
      approvedBy: canDirectApprove ? currentOfficer.name : undefined,
      approvedAt: canDirectApprove ? nowIso : undefined,
    };

    onCreateLoan(newLoan);
    setSaveMessage(
      isOfflineMode
        ? `ບັນທຶກສັນຍາ ${newId} ໄວ້ໃນຄິວອອບລາຍແລ້ວ (ຈະຊິ້ງເມື່ອອອນລາຍ)`
        : canDirectApprove
          ? `ອະນຸມັດ ແລະ ບັນທຶກສັນຍາ ${newId} ສຳເລັດແລ້ວ`
          : `ສ້າງຄຳຮ້ອງສັນຍາ ${newId} ສຳເລັດ — ສົ່ງເຂົ້າຂັ້ນຕອນກວດກາ ແລະ ອະນຸມັດແລ້ວ`
    );
  };

  const handleReset = () => {
    setPrincipalAmount(20000000);
    setMonthlyInterestRate(2.0);
    setTermCount(12);
    setInterestMethod('reducing');
    setFrequency('monthly');
    setStartDate(todayIso);
    setMonthlyIncome(10500000);
    setMonthlyExpenses(2200000);
    setCollateralType('land_title');
    setCollateralDesc('ໃບຕາດິນຂອບທອງ ບ້ານ ໂພນສະຫວ່າງ');
    setCollateralValue(45000000);
    setSimulatedSchedule(
      generateAmortizationSchedule({
        principalAmount: 20000000,
        monthlyInterestRate: 2.0,
        termCount: 12,
        interestMethod: 'reducing',
        frequency: 'monthly',
        startDate: todayIso,
      })
    );
    setSaveMessage(null);
  };

  const riskColorClass =
    liveCreditAnalysis.riskGrade === 'A'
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
            ຄິດໄລ່ດອກເບ້ຍແບບຄົງທີ່ ຫຼື ຫຼຸດຕົ້ນຫຼຸດດອກ ພ້ອມວິເຄາະ DTI, ຫຼັກຊັບຄ້ຳປະກັນ ແລະ ຂັ້ນຕອນອະນຸມັດສິນເຊື່ອ
          </p>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] text-xs font-medium text-zinc-700 bg-white border border-zinc-200 hover:bg-zinc-50 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>ຄ່າເລີ່ມຕົ້ນ</span>
        </button>
      </div>

      {saveMessage && (
        <div className="flex items-center gap-2.5 p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-900">
          <CheckCircle2 className="w-4.5 h-4.5 text-emerald-700 shrink-0" aria-hidden="true" />
          <span>{saveMessage}</span>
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
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full px-3 py-2 min-h-[42px] text-sm border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">ເບີໂທຕິດຕໍ່</label>
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full px-3 py-2 min-h-[42px] text-sm font-num border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">ວັນທີເລີ່ມສັນຍາ</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 min-h-[42px] text-sm font-num border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">ທີ່ຢູ່ (ບ້ານ / ເມືອງ)</label>
              <input
                type="text"
                value={villageDistrict}
                onChange={(e) => setVillageDistrict(e.target.value)}
                className="w-full px-3 py-2 min-h-[42px] text-sm border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">ຈຸດປະສົງການກູ້ຢືມ</label>
              <input
                type="text"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                className="w-full px-3 py-2 min-h-[42px] text-sm border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
            </div>
          </div>

          <hr className="border-zinc-200" />

          {/* Interest Method Segmented Toggle */}
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1.5">
              ຮູບແບບການຄິດໄລ່ດອກເບ້ຍ
            </label>
            <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-100 rounded-xl">
              <button
                type="button"
                onClick={() => setInterestMethod('reducing')}
                className={`py-2 px-3 min-h-[40px] text-xs font-medium rounded-lg transition-all whitespace-nowrap cursor-pointer ${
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

          {/* Frequency Segmented Toggle */}
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1.5">ຄວາມຖີ່ການຜ່ອນຊຳລະ</label>
            <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-100 rounded-xl">
              <button
                type="button"
                onClick={() => setFrequency('monthly')}
                className={`py-2 px-3 min-h-[40px] text-xs font-medium rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  frequency === 'monthly'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                ລາຍເດືອນ (Monthly)
              </button>
              <button
                type="button"
                onClick={() => setFrequency('daily')}
                className={`py-2 px-3 min-h-[40px] text-xs font-medium rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  frequency === 'daily'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                ລາຍວັນ (Daily)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                ວົງເງິນກູ້ຢືມ (ກີບ / LAK)
              </label>
              <input
                type="number"
                min={100000}
                step={100000}
                value={principalAmount}
                onChange={(e) => setPrincipalAmount(Number(e.target.value))}
                className="w-full px-3 py-2 min-h-[42px] text-sm font-num font-semibold border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                ອັດຕາດອກເບ້ຍ (%/ເດືອນ)
              </label>
              <input
                type="number"
                min={0}
                max={30}
                step={0.1}
                value={monthlyInterestRate}
                onChange={(e) => setMonthlyInterestRate(Number(e.target.value))}
                className="w-full px-3 py-2 min-h-[42px] text-sm font-num border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
              {frequency === 'daily' && (
                <p className="text-[11px] text-zinc-500 mt-1 font-num">
                  ອັດຕາຕໍ່ມື້ ≈ {(monthlyInterestRate / 30).toFixed(3)}%/ມື້
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                ຈຳນວນ ({frequency === 'daily' ? 'ມື້' : 'ເດືອນ'})
              </label>
              <input
                type="number"
                min={1}
                max={365}
                value={termCount}
                onChange={(e) => setTermCount(Number(e.target.value))}
                className="w-full px-3 py-2 min-h-[42px] text-sm font-num border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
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
                  ລາຍຮັບຕໍ່ເດືອນ (ກີບ)
                </label>
                <input
                  type="number"
                  min={0}
                  step={100000}
                  value={monthlyIncome}
                  onChange={(e) => setMonthlyIncome(Number(e.target.value))}
                  className="w-full px-3 py-2 min-h-[42px] text-sm font-num border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  ລາຍຈ່າຍ/ໜີ້ສິນອື່ນ (ກີບ)
                </label>
                <input
                  type="number"
                  min={0}
                  step={100000}
                  value={monthlyExpenses}
                  onChange={(e) => setMonthlyExpenses(Number(e.target.value))}
                  className="w-full px-3 py-2 min-h-[42px] text-sm font-num border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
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
                className="w-full px-3 py-2 min-h-[42px] text-sm bg-white border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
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
                    className="w-full px-3 py-2 min-h-[42px] text-sm border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    ມູນຄ່າປະເມີນຫຼັກຊັບ (ກີບ)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={500000}
                    value={collateralValue}
                    onChange={(e) => setCollateralValue(Number(e.target.value))}
                    className="w-full px-3 py-2 min-h-[42px] text-sm font-num border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleSimulate}
              className="btn-tactile flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-sm font-medium rounded-xl whitespace-nowrap cursor-pointer"
            >
              <Calculator className="w-4 h-4 text-amber-300" aria-hidden="true" />
              <span>ຈຳລອງຕາຕະລາງ</span>
            </button>
            <button
              type="submit"
              className="btn-tactile flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] bg-amber-600 hover:bg-amber-700 text-white text-sm font-medium rounded-xl whitespace-nowrap cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4" aria-hidden="true" />
              <span>
                {currentOfficer.roleCode === 'manager' &&
                (liveCreditAnalysis.riskGrade === 'A' || liveCreditAnalysis.riskGrade === 'B')
                  ? 'ອະນຸມັດ & ບັນທຶກ'
                  : 'ສົ່ງຂໍອະນຸມັດສັນຍາ'}
              </span>
            </button>
          </div>
        </form>

        {/* Right: Credit Risk Card + Transparent Amortization Schedule Preview */}
        <div className="lg:col-span-7 space-y-5">
          {/* Live Credit Scoring & Collateral Assessment Panel */}
          <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {liveCreditAnalysis.riskGrade === 'A' || liveCreditAnalysis.riskGrade === 'B' ? (
                  <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" aria-hidden="true" />
                ) : (
                  <ShieldAlert className="w-5 h-5 text-orange-700 shrink-0" aria-hidden="true" />
                )}
                <h2 className="text-base font-semibold text-zinc-900">
                  ຜົນການປະເມີນຄວາມສ່ຽງສິນເຊື່ອ (Credit Scoring & DTI)
                </h2>
              </div>
              <span className={`font-num text-sm font-bold ${riskColorClass}`}>
                ເກຣດ {liveCreditAnalysis.riskGrade} · {liveCreditAnalysis.creditScore}/100 ຄະແນນ
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-1">
              <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200/80">
                <div className="text-xs text-zinc-500">ອັດຕາສ່ວນໜີ້ຕໍ່ລາຍຮັບ (DTI)</div>
                <div
                  className={`text-base font-bold font-num mt-0.5 ${
                    liveCreditAnalysis.dtiRatio <= 40
                      ? 'text-emerald-700'
                      : liveCreditAnalysis.dtiRatio <= 55
                        ? 'text-amber-700'
                        : 'text-red-700'
                  }`}
                >
                  {liveCreditAnalysis.dtiRatio}%
                </div>
              </div>
              <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200/80">
                <div className="text-xs text-zinc-500">ສັດສ່ວນກູ້ຕໍ່ຫຼັກຊັບ (LTV)</div>
                <div className="text-base font-bold font-num text-zinc-900 mt-0.5">
                  {collateralType === 'none' ? 'ບໍ່ມີຫຼັກຊັບ' : `${ltvRatio}%`}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200/80">
                <div className="text-xs text-zinc-500">ຂັ້ນຕອນອະນຸມັດ</div>
                <div className="text-xs font-semibold text-zinc-900 mt-1">
                  {currentOfficer.roleCode === 'manager' &&
                  (liveCreditAnalysis.riskGrade === 'A' || liveCreditAnalysis.riskGrade === 'B')
                    ? 'ອະນຸມັດທັນທີ (ຜູ້ຈັດການ)'
                    : 'ຜ່ານຜູ້ກວດກາ → ຜູ້ຈັດການ'}
                </div>
              </div>
            </div>

            <p className="text-xs text-zinc-700 bg-[#FAF9F5] border border-amber-200/70 rounded-xl px-3.5 py-2.5">
              <span className="font-semibold text-zinc-900">ຄຳແນະນຳລະບົບ:</span>{' '}
              {liveCreditAnalysis.recommendation}
            </p>
          </div>

          <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-zinc-200">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-zinc-900">
                    ຕາຕະລາງການຜ່ອນຊຳລະ (Amortization Schedule)
                  </h2>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    ກວດສອບລາຍລະອຽດຕົ້ນທຶນ ແລະ ດອກເບ້ຍແຕ່ລະງວດຢ່າງໂປ່ງໃສກ່ອນບັນທຶກສັນຍາ
                  </p>
                </div>
                <span className="text-xs font-medium text-amber-800 font-num">
                  {simulatedSchedule.length} ງວດ · {interestMethod === 'flat' ? 'Flat Rate' : 'Reducing'}
                </span>
              </div>

              {/* Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-4 border-t border-zinc-100">
                <div>
                  <div className="text-xs text-zinc-500">ຈ່າຍງວດທຳອິດ</div>
                  <div className="text-sm font-bold text-zinc-900 font-num mt-0.5">
                    {formatLAK(totals.firstInstallment)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-zinc-500">ຕົ້ນທຶນທັງໝົດ</div>
                  <div className="text-sm font-bold text-amber-800 font-num mt-0.5">
                    {formatLAK(totals.totalPrincipal)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-zinc-500">ດອກເບ້ຍລວມ</div>
                  <div className="text-sm font-bold text-emerald-700 font-num mt-0.5">
                    {formatLAK(totals.totalInterest)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-zinc-500">ຍອດຊຳລະລວມ</div>
                  <div className="text-sm font-bold text-zinc-900 font-num mt-0.5">
                    {formatLAK(totals.totalPayable)}
                  </div>
                </div>
              </div>
            </div>

            <div className="max-h-[460px] overflow-auto">
              <table className="w-full text-left border-collapse">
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
                        {formatLAK(row.principalDue)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-num text-emerald-700 whitespace-nowrap">
                        {formatLAK(row.interestDue)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-num font-semibold text-zinc-900 whitespace-nowrap">
                        {formatLAK(row.totalDue)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-num text-zinc-500 whitespace-nowrap">
                        {formatLAK(row.endingBalance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
