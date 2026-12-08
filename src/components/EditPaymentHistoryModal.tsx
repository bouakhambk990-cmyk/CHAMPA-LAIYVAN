import { Save, X } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { AuditEntry, InstallmentRow, LoanContract } from '../types/loan';

interface EditAuditModalProps {
  entry: AuditEntry | null;
  onClose: () => void;
  onSave: (updated: AuditEntry) => void;
}

export function EditAuditModal({ entry, onClose, onSave }: EditAuditModalProps) {
  const [customerName, setCustomerName] = useState('');
  const [summary, setSummary] = useState('');
  const [amount, setAmount] = useState<string>('');
  const [officerName, setOfficerName] = useState('');

  useEffect(() => {
    if (!entry) return;
    setCustomerName(entry.customerName);
    setSummary(entry.summary);
    setAmount(typeof entry.amount === 'number' ? String(entry.amount) : '');
    setOfficerName(entry.officerName);
  }, [entry]);

  if (!entry) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsedAmount = amount.trim() === '' ? undefined : Math.max(0, Number(amount) || 0);
    onSave({
      ...entry,
      customerName: customerName.trim() || entry.customerName,
      summary: summary.trim() || entry.summary,
      officerName: officerName.trim() || entry.officerName,
      amount: parsedAmount,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-audit-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-zinc-200 p-5 sm:p-6 space-y-4 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="edit-audit-title" className="text-base font-bold text-zinc-900">
              ແກ້ໄຂປະຫວັດລາຍການ
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5 font-num">{entry.loanId}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ປິດ"
            className="btn-tactile w-9 h-9 flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">ຊື່ລູກຄ້າ</label>
            <input
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full px-3 py-2 min-h-[42px] text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">ຈຳນວນເງິນ (ກີບ)</label>
            <input
              type="number"
              min={0}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="ປ່ອຍວ່າງຖ້າບໍ່ມີຍອດເງິນ"
              className="w-full px-3 py-2 min-h-[42px] text-sm font-num bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">ຜູ້ດຳເນີນການ</label>
            <input
              type="text"
              required
              value={officerName}
              onChange={(e) => setOfficerName(e.target.value)}
              className="w-full px-3 py-2 min-h-[42px] text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">ລາຍລະອຽດລາຍການ</label>
            <textarea
              rows={3}
              required
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
            />
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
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
            <span>ຕົກລົງບັນທຶກ</span>
          </button>
        </div>
      </form>
    </div>
  );
}

interface EditInstallmentModalProps {
  loan: LoanContract | null;
  row: InstallmentRow | null;
  onClose: () => void;
  onSave: (loan: LoanContract, updatedRow: InstallmentRow) => void;
}

export function EditInstallmentModal({ loan, row, onClose, onSave }: EditInstallmentModalProps) {
  const [dueDate, setDueDate] = useState('');
  const [principalDue, setPrincipalDue] = useState(0);
  const [interestDue, setInterestDue] = useState(0);
  const [status, setStatus] = useState<InstallmentRow['status']>('pending');
  const [paidAmount, setPaidAmount] = useState(0);
  const [lateFeePaid, setLateFeePaid] = useState(0);

  useEffect(() => {
    if (!row) return;
    setDueDate(row.dueDate);
    setPrincipalDue(row.principalDue);
    setInterestDue(row.interestDue);
    setStatus(row.status);
    setPaidAmount(row.paidAmount ?? row.totalDue);
    setLateFeePaid(row.lateFeePaid ?? 0);
  }, [row]);

  if (!loan || !row) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanPrincipal = Math.max(0, Number(principalDue) || 0);
    const cleanInterest = Math.max(0, Number(interestDue) || 0);
    const totalDue = cleanPrincipal + cleanInterest;
    const updatedRow: InstallmentRow = {
      ...row,
      dueDate: dueDate || row.dueDate,
      principalDue: cleanPrincipal,
      interestDue: cleanInterest,
      totalDue,
      status,
      ...(status === 'paid'
        ? {
            paidAmount: Math.max(0, Number(paidAmount) || totalDue),
            ...(lateFeePaid > 0 ? { lateFeePaid: Math.max(0, Number(lateFeePaid) || 0) } : {}),
            paidAt: row.paidAt || new Date().toISOString(),
          }
        : {
            paidAmount: undefined,
            lateFeePaid: undefined,
            paidAt: undefined,
          }),
    };
    onSave(loan, updatedRow);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-installment-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-zinc-200 p-5 sm:p-6 space-y-4 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="edit-installment-title" className="text-base font-bold text-zinc-900">
              ແກ້ໄຂງວດຊຳລະ #{row.installmentNo}
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              {loan.customerName} · <span className="font-num">{loan.id}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ປິດ"
            className="btn-tactile w-9 h-9 flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">ວັນຄົບກຳນົດ</label>
            <input
              type="date"
              required
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full px-3 py-2 min-h-[42px] text-sm font-num bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">ສະຖານະງວດ</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as InstallmentRow['status'])}
              className="w-full px-3 py-2 min-h-[42px] text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
            >
              <option value="pending">ລໍຖ້າຊຳລະ</option>
              <option value="overdue">ກາຍກຳນົດ</option>
              <option value="paid">ຈ່າຍແລ້ວ</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">ຕົ້ນທຶນ (ກີບ)</label>
            <input
              type="number"
              min={0}
              value={principalDue}
              onChange={(e) => setPrincipalDue(Number(e.target.value))}
              className="w-full px-3 py-2 min-h-[42px] text-sm font-num bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">ດອກເບ້ຍ (ກີບ)</label>
            <input
              type="number"
              min={0}
              value={interestDue}
              onChange={(e) => setInterestDue(Number(e.target.value))}
              className="w-full px-3 py-2 min-h-[42px] text-sm font-num bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
            />
          </div>
          {status === 'paid' && (
            <>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">ຍອດຮັບຊຳລະຈິງ (ກີບ)</label>
                <input
                  type="number"
                  min={0}
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 min-h-[42px] text-sm font-num bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">ຄ່າປັບໃໝທີ່ຈ່າຍ (ກີບ)</label>
                <input
                  type="number"
                  min={0}
                  value={lateFeePaid}
                  onChange={(e) => setLateFeePaid(Number(e.target.value))}
                  className="w-full px-3 py-2 min-h-[42px] text-sm font-num bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
                />
              </div>
            </>
          )}
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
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
            <span>ຕົກລົງບັນທຶກ</span>
          </button>
        </div>
      </form>
    </div>
  );
}
