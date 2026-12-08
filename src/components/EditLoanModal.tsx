import { Save, X } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import {
  ApprovalStatus,
  CollateralType,
  InterestMethod,
  LoanContract,
  PaymentFrequency,
} from '../types/loan';
import {
  calculateCreditAnalysis,
  COLLATERAL_LABELS,
  deriveLoanStatus,
  generateAmortizationSchedule,
  getTodayIso,
} from '../utils/loanMath';

interface EditLoanModalProps {
  loan: LoanContract | null;
  onClose: () => void;
  onSave: (updatedLoan: LoanContract) => void;
}

export function EditLoanModal({ loan, onClose, onSave }: EditLoanModalProps) {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [villageDistrict, setVillageDistrict] = useState('');
  const [purpose, setPurpose] = useState('');
  const [principalAmount, setPrincipalAmount] = useState(0);
  const [monthlyInterestRate, setMonthlyInterestRate] = useState(0);
  const [termCount, setTermCount] = useState(1);
  const [interestMethod, setInterestMethod] = useState<InterestMethod>('reducing');
  const [frequency, setFrequency] = useState<PaymentFrequency>('monthly');
  const [startDate, setStartDate] = useState('');
  const [dailyPenaltyRate, setDailyPenaltyRate] = useState(0.15);
  const [approvalStatus, setApprovalStatus] = useState<ApprovalStatus>('approved');

  const [collateralType, setCollateralType] = useState<CollateralType>('land_title');
  const [collateralDesc, setCollateralDesc] = useState('');
  const [collateralValue, setCollateralValue] = useState(0);

  const [monthlyIncome, setMonthlyIncome] = useState(10000000);
  const [monthlyExpenses, setMonthlyExpenses] = useState(2000000);

  useEffect(() => {
    if (!loan) return;
    setCustomerName(loan.customerName);
    setCustomerPhone(loan.customerPhone);
    setVillageDistrict(loan.villageDistrict);
    setPurpose(loan.purpose);
    setPrincipalAmount(loan.principalAmount);
    setMonthlyInterestRate(loan.monthlyInterestRate);
    setTermCount(loan.termCount);
    setInterestMethod(loan.interestMethod);
    setFrequency(loan.frequency);
    setStartDate(loan.startDate);
    setDailyPenaltyRate(loan.dailyPenaltyRate ?? 0.15);
    setApprovalStatus(loan.approvalStatus ?? 'approved');
    setCollateralType(loan.collateral?.type ?? 'none');
    setCollateralDesc(loan.collateral?.description ?? '');
    setCollateralValue(loan.collateral?.estimatedValue ?? 0);
    setMonthlyIncome(loan.creditAnalysis?.monthlyIncome ?? 10000000);
    setMonthlyExpenses(loan.creditAnalysis?.monthlyExpenses ?? 2000000);
  }, [loan]);

  if (!loan) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanPrincipal = Math.max(100000, Number(principalAmount) || loan.principalAmount);
    const cleanRate = Math.max(0, Math.min(100, Number(monthlyInterestRate) || 0));
    const cleanTerm = Math.max(1, Math.min(365, Math.round(Number(termCount) || 1)));
    const cleanPenalty = Math.max(0, Math.min(10, Number(dailyPenaltyRate) || 0));
    const todayIso = getTodayIso();

    const termsChanged =
      cleanPrincipal !== loan.principalAmount ||
      cleanRate !== loan.monthlyInterestRate ||
      cleanTerm !== loan.termCount ||
      interestMethod !== loan.interestMethod ||
      frequency !== loan.frequency ||
      startDate !== loan.startDate;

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
      });

      totalPrincipalPaid = 0;
      totalInterestPaid = 0;

      nextSchedule = regenerated.map((row, idx) => {
        const prevRow = loan.schedule[idx];
        if (idx < previouslyPaidCount && prevRow?.status === 'paid') {
          totalPrincipalPaid += row.principalDue;
          totalInterestPaid += row.interestDue;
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

    const firstDue = nextSchedule[0]?.totalDue ?? 0;
    const monthlyEquivalent = frequency === 'daily' ? firstDue * 30 : firstDue;
    const creditAnalysis = calculateCreditAnalysis({
      monthlyIncome: Math.max(0, Number(monthlyIncome) || 0),
      monthlyExpenses: Math.max(0, Number(monthlyExpenses) || 0),
      monthlyInstallmentEquivalent: monthlyEquivalent,
      principalAmount: cleanPrincipal,
      collateralValue: collateralType === 'none' ? 0 : Math.max(0, Number(collateralValue) || 0),
      collateralType,
    });

    const cleanColVal = collateralType === 'none' ? 0 : Math.max(0, Number(collateralValue) || 0);
    const ltvRatio =
      cleanColVal > 0 ? Math.round((cleanPrincipal / cleanColVal) * 1000) / 10 : 100;

    const updatedLoan: LoanContract = {
      ...loan,
      customerName: customerName.trim() || loan.customerName,
      customerPhone: customerPhone.trim() || loan.customerPhone,
      villageDistrict: villageDistrict.trim() || loan.villageDistrict,
      purpose: purpose.trim() || loan.purpose,
      principalAmount: cleanPrincipal,
      monthlyInterestRate: cleanRate,
      termCount: cleanTerm,
      interestMethod,
      frequency,
      startDate: startDate || loan.startDate,
      dailyPenaltyRate: cleanPenalty,
      approvalStatus,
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-loan-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-2xl bg-white rounded-t-3xl sm:rounded-2xl border border-zinc-200 p-5 sm:p-6 space-y-5 max-h-[92vh] overflow-y-auto shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="edit-loan-title" className="text-lg font-bold text-zinc-900">
              ແກ້ໄຂຂໍ້ມູນສັນຍາ ແລະ ລູກຄ້າ
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5 font-num">{loan.id}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ປິດ"
            className="btn-tactile w-10 h-10 flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer"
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
                className="w-full px-3 py-2 min-h-[42px] text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">ເບີໂທລະສັບ</label>
              <input
                type="text"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="w-full px-3 py-2 min-h-[42px] text-sm font-num bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">ບ້ານ / ເມືອງ</label>
              <input
                type="text"
                required
                value={villageDistrict}
                onChange={(e) => setVillageDistrict(e.target.value)}
                className="w-full px-3 py-2 min-h-[42px] text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">ເປົ້າໝາຍການກູ້</label>
              <input
                type="text"
                required
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                className="w-full px-3 py-2 min-h-[42px] text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              />
            </div>
          </div>
        </div>

        {/* Loan Terms */}
        <div className="space-y-3 pt-2 border-t border-zinc-100">
          <h3 className="text-xs font-semibold text-zinc-700 uppercase tracking-wide">
            ເງື່ອນໄຂສັນຍາສິນເຊື່ອ
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">ວົງເງິນກູ້ (ກີບ)</label>
              <input
                type="number"
                min={100000}
                step={100000}
                required
                value={principalAmount}
                onChange={(e) => setPrincipalAmount(Number(e.target.value))}
                className="w-full px-3 py-2 min-h-[42px] text-sm font-num bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">ດອກເບ້ຍ (%/ເດືອນ)</label>
              <input
                type="number"
                min={0}
                max={100}
                step={0.1}
                required
                value={monthlyInterestRate}
                onChange={(e) => setMonthlyInterestRate(Number(e.target.value))}
                className="w-full px-3 py-2 min-h-[42px] text-sm font-num bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">ຈຳນວນງວດ</label>
              <input
                type="number"
                min={1}
                max={365}
                required
                value={termCount}
                onChange={(e) => setTermCount(Number(e.target.value))}
                className="w-full px-3 py-2 min-h-[42px] text-sm font-num bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">ວິທີຄິດໄລ່ດອກເບ້ຍ</label>
              <select
                value={interestMethod}
                onChange={(e) => setInterestMethod(e.target.value as InterestMethod)}
                className="w-full px-3 py-2 min-h-[42px] text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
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
                className="w-full px-3 py-2 min-h-[42px] text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              >
                <option value="monthly">ລາຍເດືອນ</option>
                <option value="daily">ລາຍວັນ</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">ວັນທີເລີ່ມສັນຍາ</label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 min-h-[42px] text-sm font-num bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">ຄ່າປັບຊ້າ (%/ມື້)</label>
              <input
                type="number"
                min={0}
                max={10}
                step={0.05}
                value={dailyPenaltyRate}
                onChange={(e) => setDailyPenaltyRate(Number(e.target.value))}
                className="w-full px-3 py-2 min-h-[42px] text-sm font-num bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-700 mb-1">ສະຖານະອະນຸມັດ</label>
              <select
                value={approvalStatus}
                onChange={(e) => setApprovalStatus(e.target.value as ApprovalStatus)}
                className="w-full px-3 py-2 min-h-[42px] text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              >
                <option value="pending_review">ລໍຖ້າກວດກາ</option>
                <option value="reviewed">ກວດກາຜ່ານແລ້ວ</option>
                <option value="approved">ອະນຸມັດແລ້ວ</option>
                <option value="rejected">ປະຕິເສດ</option>
              </select>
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
                className="w-full px-3 py-2 min-h-[42px] text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              >
                {Object.entries(COLLATERAL_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">ມູນຄ່າປະເມີນ (ກີບ)</label>
              <input
                type="number"
                min={0}
                step={500000}
                value={collateralValue}
                onChange={(e) => setCollateralValue(Number(e.target.value))}
                className="w-full px-3 py-2 min-h-[42px] text-sm font-num bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-700 mb-1">ລາຍລະອຽດຫຼັກຊັບ</label>
              <input
                type="text"
                value={collateralDesc}
                onChange={(e) => setCollateralDesc(e.target.value)}
                className="w-full px-3 py-2 min-h-[42px] text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">ລາຍຮັບ/ເດືອນ (ກີບ)</label>
              <input
                type="number"
                min={0}
                step={100000}
                value={monthlyIncome}
                onChange={(e) => setMonthlyIncome(Number(e.target.value))}
                className="w-full px-3 py-2 min-h-[42px] text-sm font-num bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">ລາຍຈ່າຍ/ເດືອນ (ກີບ)</label>
              <input
                type="number"
                min={0}
                step={100000}
                value={monthlyExpenses}
                onChange={(e) => setMonthlyExpenses(Number(e.target.value))}
                className="w-full px-3 py-2 min-h-[42px] text-sm font-num bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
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
