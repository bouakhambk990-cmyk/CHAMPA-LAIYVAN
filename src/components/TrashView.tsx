import { Clock, RotateCcw, Search, ShieldAlert, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { LoanContract } from '../types/loan';
import {
  CURRENCY_CONFIG,
  formatCurrency,
  formatDateTimeLao,
  getContractPhoneDisplay,
  getLoanDocKey,
  getTrashRemainingDays,
  resolveCurrency,
  TRASH_RETENTION_DAYS,
} from '../utils/loanMath';
import { TactileIconBadge } from './TactileIconBadge';

interface TrashViewProps {
  trashedLoans: LoanContract[];
  isAdminManager: boolean;
  onRestoreLoan: (loan: LoanContract) => void;
  onPermanentDeleteLoan: (loan: LoanContract) => void;
}

export function TrashView({
  trashedLoans,
  isAdminManager,
  onRestoreLoan,
  onPermanentDeleteLoan,
}: TrashViewProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredTrash = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sorted = [...trashedLoans].sort((a, b) => {
      const tA = a.deletedAt ? Date.parse(a.deletedAt) : 0;
      const tB = b.deletedAt ? Date.parse(b.deletedAt) : 0;
      return tB - tA;
    });
    if (!q) return sorted;
    return sorted.filter(
      (loan) =>
        loan.id.toLowerCase().includes(q) ||
        loan.customerName.toLowerCase().includes(q) ||
        getContractPhoneDisplay(loan.customerPhone).toLowerCase().includes(q) ||
        (loan.deletedBy ?? '').toLowerCase().includes(q)
    );
  }, [trashedLoans, searchQuery]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 tracking-tight">
          ຖັງຂີ້ເຫຍື້ອ ({TRASH_RETENTION_DAYS} ມື້)
        </h1>

        <div className="text-xs font-semibold text-zinc-800 glass-surface rounded-full px-4 py-2 whitespace-nowrap self-start sm:self-center">
          ທັງໝົດ: <span className="font-num tabular-nums text-amber-800">{trashedLoans.length}</span> ສັນຍາ
        </div>
      </div>

      {!isAdminManager && (
        <div className="rounded-3xl bg-amber-500/12 backdrop-blur-md border border-amber-500/25 p-4 flex items-center gap-3 text-xs sm:text-sm text-amber-900 shadow-sm">
          <TactileIconBadge icon={ShieldAlert} tone="amber" size="sm" />
          <span>ສະເພາະ Admin ເທົ່ານັ້ນທີ່ສາມາດກູ້ຄືນ ຫຼື ລຶບສັນຍາຖາວອນໄດ້</span>
        </div>
      )}

      <section className="glass-surface rounded-3xl overflow-hidden">
        <div className="p-4 border-b border-zinc-200/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ຄົ້ນຫາລະຫັດ CP-..., ຊື່ລູກຄ້າ, ເບີໂທ..."
              className="w-full pl-10 pr-4 py-2.5 min-h-[44px] text-sm bg-white/65 border border-white/80 rounded-full focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white shadow-2xs"
            />
          </div>
          <div className="text-xs text-zinc-500">
            ສະແດງ <span className="font-num font-semibold text-zinc-800">{filteredTrash.length}</span> ລາຍການ
          </div>
        </div>

        {filteredTrash.length === 0 ? (
          <div className="p-10 text-center space-y-2.5">
            <TactileIconBadge icon={Trash2} tone="zinc" size="lg" rounded="2xl" className="mx-auto" />
            <p className="text-sm font-medium text-zinc-900">
              {trashedLoans.length === 0 ? 'ບໍ່ມີສັນຍາໃນຖັງຂີ້ເຫຍື້ອ' : 'ບໍ່ພົບລາຍການທີ່ຄົ້ນຫາ'}
            </p>
            <p className="text-xs text-zinc-500">
              {trashedLoans.length === 0
                ? 'ສັນຍາທີ່ຖືກລຶບຈະເກັບໄວ້ຢູ່ທີ່ນີ້ 30 ມື້ກ່ອນລຶບຖາວອນ'
                : 'ລອງປ່ຽນຄຳຄົ້ນຫາໃໝ່ອີກຄັ້ງ'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200/50">
            {filteredTrash.map((loan) => {
              const cur = resolveCurrency(loan.currency);
              const daysLeft = getTrashRemainingDays(loan.expiresAt, loan.deletedAt);
              const urgentExpiry = daysLeft <= 5;

              return (
                <div
                  key={getLoanDocKey(loan)}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-white/60 transition-colors"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm sm:text-base font-bold text-zinc-900">
                        {loan.customerName}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/12 border border-amber-500/20 font-num text-xs font-semibold text-amber-900">
                        {loan.id}
                      </span>
                      <span className="text-xs font-medium text-zinc-600">
                        {CURRENCY_CONFIG[cur].label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-600">
                      <span>
                        ວົງເງິນ:{' '}
                        <span className="font-num font-bold text-zinc-900 tabular-nums">
                          {formatCurrency(loan.principalAmount, cur)}
                        </span>
                      </span>
                      <span className="text-zinc-300" aria-hidden="true">·</span>
                      <span>
                        ລຶບເມື່ອ:{' '}
                        <span className="font-num">
                          {loan.deletedAt ? formatDateTimeLao(loan.deletedAt) : '-'}
                        </span>
                      </span>
                      {loan.deletedBy && (
                        <>
                          <span className="text-zinc-300" aria-hidden="true">·</span>
                          <span>ໂດຍ: {loan.deletedBy}</span>
                        </>
                      )}
                    </div>

                    <div
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                        urgentExpiry ? 'text-red-700' : 'text-amber-800'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {daysLeft > 0
                          ? `ເຫຼືອອີກ ${daysLeft} ມື້ ກ່ອນລຶບຖາວອນ`
                          : 'ຄົບກຳນົດ 30 ມື້ແລ້ວ'}
                      </span>
                    </div>
                  </div>

                  {isAdminManager && (
                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onRestoreLoan(loan)}
                        className="btn-tactile flex-1 sm:flex-none min-h-[44px] px-4 py-2.5 text-xs sm:text-sm font-semibold text-emerald-800 bg-emerald-500/12 hover:bg-emerald-500/22 border border-emerald-500/25 rounded-full inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>ກູ້ຄືນ</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onPermanentDeleteLoan(loan)}
                        className="btn-tactile flex-1 sm:flex-none min-h-[44px] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-full inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shadow-sm"
                      >
                        <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>ລຶບຖາວອນ</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
