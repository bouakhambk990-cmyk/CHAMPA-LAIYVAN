import { Save, X } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { AuditEntry, InstallmentRow, LoanContract } from '../types/loan';
import {
  CURRENCY_CONFIG,
  formatMoneyInputText,
  formatNumberToInputText,
  parseMoneyInputText,
  resolveCurrency,
  roundForCurrency,
} from '../utils/loanMath';

interface EditAuditModalProps {
  entry: AuditEntry | null;
  onClose: () => void;
  onSave: (updated: AuditEntry) => void;
}

export function EditAuditModal({ entry, onClose, onSave }: EditAuditModalProps) {
  const [customerName, setCustomerName] = useState('');
  const [summary, setSummary] = useState('');
  const [amountInput, setAmountInput] = useState<string>('');
  const [officerName, setOfficerName] = useState('');

  useEffect(() => {
    if (!entry) return;
    const cur = resolveCurrency(entry.currency);
    setCustomerName(entry.customerName);
    setSummary(entry.summary);
    setAmountInput(
      typeof entry.amount === 'number' ? formatNumberToInputText(entry.amount, cur) : ''
    );
    setOfficerName(entry.officerName);
  }, [entry]);

  if (!entry) return null;

  const cur = resolveCurrency(entry.currency);
  const unitName = CURRENCY_CONFIG[cur].unitName;
  const allowDecimals = cur === 'USD';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsedAmount =
      amountInput.trim() === ''
        ? undefined
        : Math.max(0, parseMoneyInputText(amountInput, allowDecimals));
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/40 backdrop-blur-sm p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-audit-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-[95vw] sm:w-full sm:max-w-md bg-white/88 backdrop-blur-2xl rounded-3xl border border-white/90 p-4 sm:p-6 space-y-4 max-h-[88vh] overflow-y-auto overscroll-contain shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="edit-audit-title" className="text-base font-bold text-[#18181B]">
              ແກ້ໄຂປະຫວັດລາຍການ
            </h2>
            <p className="text-xs text-[#4B5563] mt-0.5 font-num tabular-nums">
              <span className="text-[#B45309] font-semibold">{entry.loanId}</span> · {CURRENCY_CONFIG[cur].label}
            </p>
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

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-[#4B5563] mb-1">ຊື່ລູກຄ້າ</label>
            <input
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full px-3.5 py-2 min-h-[44px] text-sm text-[#18181B] bg-white/85 border border-white/90 rounded-xl shadow-xs focus:outline-none focus:ring-2 focus:ring-[#D97706] transition-colors"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#4B5563] mb-1">
              ຈຳນວນເງິນ ({unitName})
            </label>
            <input
              type="text"
              inputMode={allowDecimals ? 'decimal' : 'numeric'}
              value={amountInput}
              onChange={(e) => setAmountInput(formatMoneyInputText(e.target.value, allowDecimals))}
              placeholder={`ປ້ອນຈຳນວນເງິນ (${unitName})`}
              className="w-full px-3.5 py-2 min-h-[44px] text-sm font-num tabular-nums text-[#18181B] bg-white/85 border border-white/90 rounded-xl shadow-xs placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706] transition-colors"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#4B5563] mb-1">ຜູ້ດຳເນີນການ</label>
            <input
              type="text"
              required
              value={officerName}
              onChange={(e) => setOfficerName(e.target.value)}
              className="w-full px-3.5 py-2 min-h-[44px] text-sm text-[#18181B] bg-white/85 border border-white/90 rounded-xl shadow-xs focus:outline-none focus:ring-2 focus:ring-[#D97706] transition-colors"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#4B5563] mb-1">ລາຍລະອຽດລາຍການ</label>
            <textarea
              rows={3}
              required
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="w-full px-3.5 py-2 text-sm text-[#18181B] bg-white/85 border border-white/90 rounded-xl shadow-xs focus:outline-none focus:ring-2 focus:ring-[#D97706] transition-colors"
            />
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
            className="btn-tactile min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-[#18181B] hover:bg-[#27272A] rounded-full inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm"
          >
            <Save className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />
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
  const [principalInput, setPrincipalInput] = useState('');
  const [interestInput, setInterestInput] = useState('');
  const [status, setStatus] = useState<InstallmentRow['status']>('pending');
  const [paidInput, setPaidInput] = useState('');
  const [lateFeeInput, setLateFeeInput] = useState('');

  useEffect(() => {
    if (!loan || !row) return;
    const cur = resolveCurrency(loan.currency);
    setDueDate(row.dueDate);
    setPrincipalInput(formatNumberToInputText(row.principalDue, cur));
    setInterestInput(formatNumberToInputText(row.interestDue, cur));
    setStatus(row.status);
    setPaidInput(formatNumberToInputText(row.paidAmount ?? row.totalDue, cur));
    setLateFeeInput(formatNumberToInputText(row.lateFeePaid ?? 0, cur));
  }, [loan, row]);

  if (!loan || !row) return null;

  const cur = resolveCurrency(loan.currency);
  const unitName = CURRENCY_CONFIG[cur].unitName;
  const allowDecimals = false;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanPrincipal = roundForCurrency(
      Math.max(0, parseMoneyInputText(principalInput, allowDecimals)),
      cur
    );
    const cleanInterest = roundForCurrency(
      Math.max(0, parseMoneyInputText(interestInput, allowDecimals)),
      cur
    );
    const cleanPaid = roundForCurrency(
      Math.max(0, parseMoneyInputText(paidInput, allowDecimals)),
      cur
    );
    const cleanLateFee = roundForCurrency(
      Math.max(0, parseMoneyInputText(lateFeeInput, allowDecimals)),
      cur
    );
    const totalDue = roundForCurrency(cleanPrincipal + cleanInterest, cur);
    const paidBase = Math.max(0, cleanPaid - cleanLateFee);
    const paidInterest =
      status === 'paid'
        ? cleanInterest
        : status === 'partial'
          ? Math.min(cleanInterest, paidBase)
          : 0;
    const paidPrincipal =
      status === 'paid'
        ? cleanPrincipal
        : status === 'partial'
          ? Math.min(cleanPrincipal, Math.max(0, paidBase - paidInterest))
          : 0;

    const prevOrigInterest = Math.max(
      0,
      Math.round(row.originalInterestDue ?? row.interestDue)
    );
    const nextOrigInterest =
      cleanInterest < prevOrigInterest ? prevOrigInterest : cleanInterest;
    const nextRowDiscount = Math.max(0, nextOrigInterest - cleanInterest);

    const updatedRow: InstallmentRow = {
      ...row,
      dueDate: dueDate || row.dueDate,
      principalDue: cleanPrincipal,
      originalInterestDue: nextOrigInterest,
      interestDiscountAmount: nextRowDiscount,
      interestDue: cleanInterest,
      totalDue,
      status,
      ...(status === 'paid' || status === 'partial'
        ? {
            paidAmount: status === 'paid' && cleanPaid <= 0 ? totalDue : cleanPaid,
            paidPrincipal,
            paidInterest,
            ...(cleanLateFee > 0 ? { lateFeePaid: cleanLateFee } : { lateFeePaid: undefined }),
            paidAt: row.paidAt || new Date().toISOString(),
          }
        : {
            paidAmount: undefined,
            paidPrincipal: undefined,
            paidInterest: undefined,
            lateFeePaid: undefined,
            lateFeeDiscountAmount: undefined,
            paidAt: undefined,
            partialPayments: undefined,
          }),
    };
    onSave(loan, updatedRow);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/40 backdrop-blur-sm p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-installment-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-[95vw] sm:w-full sm:max-w-md bg-white/88 backdrop-blur-2xl rounded-3xl border border-white/90 p-4 sm:p-6 space-y-4 max-h-[88vh] overflow-y-auto overscroll-contain shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="edit-installment-title" className="text-base font-bold text-[#18181B]">
              ແກ້ໄຂງວດຊຳລະ #{row.installmentNo}
            </h2>
            <p className="text-xs text-[#4B5563] mt-0.5 break-words">
              {loan.customerName} · <span className="font-num tabular-nums text-[#B45309] font-semibold">{loan.id}</span> ·{' '}
              <span>{CURRENCY_CONFIG[cur].label}</span>
            </p>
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#4B5563] mb-1">ວັນຄົບກຳນົດ</label>
            <input
              type="date"
              required
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full px-3.5 py-2 min-h-[44px] text-sm font-num tabular-nums text-[#18181B] bg-white/85 border border-white/90 rounded-xl shadow-xs focus:outline-none focus:ring-2 focus:ring-[#D97706] transition-colors"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#4B5563] mb-1">ສະຖານະງວດ</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as InstallmentRow['status'])}
              className="w-full px-3.5 py-2 min-h-[44px] text-sm text-[#18181B] bg-white/85 border border-white/90 rounded-xl shadow-xs focus:outline-none focus:ring-2 focus:ring-[#D97706] transition-colors"
            >
              <option value="pending">ລໍຖ້າຊຳລະ</option>
              <option value="partial">ຈ່າຍບາງສ່ວນ</option>
              <option value="overdue">ກາຍກຳນົດ</option>
              <option value="paid">ຈ່າຍແລ້ວ</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#4B5563] mb-1">
              ຕົ້ນທຶນ ({unitName})
            </label>
            <input
              type="text"
              inputMode={allowDecimals ? 'decimal' : 'numeric'}
              value={principalInput}
              onChange={(e) =>
                setPrincipalInput(formatMoneyInputText(e.target.value, allowDecimals))
              }
              placeholder={`ປ້ອນຕົ້ນທຶນ (${unitName})`}
              className="w-full px-3.5 py-2 min-h-[44px] text-sm font-num tabular-nums text-[#18181B] bg-white/85 border border-white/90 rounded-xl shadow-xs placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706] transition-colors"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#4B5563] mb-1">
              ດອກເບ້ຍ ({unitName})
            </label>
            <input
              type="text"
              inputMode={allowDecimals ? 'decimal' : 'numeric'}
              value={interestInput}
              onChange={(e) =>
                setInterestInput(formatMoneyInputText(e.target.value, allowDecimals))
              }
              placeholder={`ປ້ອນດອກເບ້ຍ (${unitName})`}
              className="w-full px-3.5 py-2 min-h-[44px] text-sm font-num tabular-nums text-[#18181B] bg-white/85 border border-white/90 rounded-xl shadow-xs placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706] transition-colors"
            />
          </div>
          {(status === 'paid' || status === 'partial') && (
            <>
              <div>
                <label className="block text-xs font-medium text-[#4B5563] mb-1">
                  ຍອດຮັບຊຳລະຈິງ ({unitName})
                </label>
                <input
                  type="text"
                  inputMode={allowDecimals ? 'decimal' : 'numeric'}
                  value={paidInput}
                  onChange={(e) =>
                    setPaidInput(formatMoneyInputText(e.target.value, allowDecimals))
                  }
                  placeholder={`ປ້ອນຍອດຊຳລະ (${unitName})`}
                  className="w-full px-3.5 py-2 min-h-[44px] text-sm font-num tabular-nums text-[#18181B] bg-white/85 border border-white/90 rounded-xl shadow-xs placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706] transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4B5563] mb-1">
                  ຄ່າປັບໃໝທີ່ຈ່າຍ ({unitName})
                </label>
                <input
                  type="text"
                  inputMode={allowDecimals ? 'decimal' : 'numeric'}
                  value={lateFeeInput}
                  onChange={(e) =>
                    setLateFeeInput(formatMoneyInputText(e.target.value, allowDecimals))
                  }
                  placeholder="0"
                  className="w-full px-3.5 py-2 min-h-[44px] text-sm font-num tabular-nums text-[#18181B] bg-white/85 border border-white/90 rounded-xl shadow-xs placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#D97706] transition-colors"
                />
              </div>
            </>
          )}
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
            className="btn-tactile min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-[#18181B] hover:bg-[#27272A] rounded-full inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm"
          >
            <Save className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />
            <span>ຕົກລົງບັນທຶກ</span>
          </button>
        </div>
      </form>
    </div>
  );
}
