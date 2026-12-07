import { Calculator, CheckCircle2, FilePlus2, RotateCcw } from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { InterestMethod, LoanContract, PaymentFrequency } from '../types/loan';
import {
  formatDateLao,
  formatLAK,
  generateAmortizationSchedule,
  getTodayIso,
} from '../utils/loanMath';

interface LoanSimulatorViewProps {
  currentOfficerName: string;
  currentOfficerId: string;
  isOfflineMode: boolean;
  onCreateLoan: (loan: LoanContract) => void;
}

export function LoanSimulatorView({
  currentOfficerName,
  currentOfficerId,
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

    const newId = `LN-2026-${String(Math.floor(1000 + Math.random() * 9000))}`;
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
      createdAt: new Date().toISOString(),
      createdBy: currentOfficerId,
      officerName: currentOfficerName,
      schedule: freshSchedule,
      status: 'active',
      totalInterestPaid: 0,
      totalPrincipalPaid: 0,
    };

    onCreateLoan(newLoan);
    setSaveMessage(
      isOfflineMode
        ? `ບັນທຶກສັນຍາ ${newId} ໄວ້ໃນຄິວອອບລາຍແລ້ວ (ຈະຊິ້ງເມື່ອອອນລາຍ)`
        : `ບັນທຶກສັນຍາສິນເຊື່ອ ${newId} ສຳເລັດແລ້ວ`
    );
  };

  const handleReset = () => {
    setPrincipalAmount(20000000);
    setMonthlyInterestRate(2.0);
    setTermCount(12);
    setInterestMethod('reducing');
    setFrequency('monthly');
    setStartDate(todayIso);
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 tracking-tight">
            ສ້າງສັນຍາໃໝ່ ແລະ ຈຳລອງຕາຕະລາງຜ່ອນຊຳລະ
          </h1>
          <p className="text-sm text-zinc-600 mt-1">
            ຮອງຮັບດອກເບ້ຍແບບຄົງທີ່ (Flat Rate) ແລະ ຫຼຸດຕົ້ນຫຼຸດດອກ (Reducing Balance) ທັງລາຍເດືອນ ແລະ ລາຍວັນ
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
          <h2 className="text-base font-semibold text-zinc-900">ຂໍ້ມູນສັນຍາ ແລະ ເງື່ອນໄຂການກູ້ຢືມ</h2>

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

          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleSimulate}
              className="btn-tactile flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-sm font-medium rounded-xl whitespace-nowrap cursor-pointer"
            >
              <Calculator className="w-4 h-4 text-amber-300" aria-hidden="true" />
              <span>ກວດສອບຕົວຢ່າງ (Simulate)</span>
            </button>
            <button
              type="submit"
              className="btn-tactile flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] bg-amber-600 hover:bg-amber-700 text-white text-sm font-medium rounded-xl whitespace-nowrap cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4" aria-hidden="true" />
              <span>ບັນທຶກສັນຍາຈິງ</span>
            </button>
          </div>
        </form>

        {/* Right: Transparent Amortization Schedule Preview */}
        <div className="lg:col-span-7 bg-white border border-zinc-200 rounded-2xl overflow-hidden">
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

          <div className="max-h-[520px] overflow-auto">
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
  );
}
