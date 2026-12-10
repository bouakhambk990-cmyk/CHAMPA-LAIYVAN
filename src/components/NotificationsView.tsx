import { Banknote, BellRing, Check, MessageSquareShare } from 'lucide-react';
import { useMemo, useState } from 'react';
import { LoanContract } from '../types/loan';
import {
  calculateInstallmentLateFee,
  daysBetweenIso,
  formatCurrency,
  formatDateLao,
  getContractPhoneDisplay,
  getLoanDocKey,
  getNextUnpaidInstallment,
  getRowRemainingDue,
  getTodayIso,
  resolveCurrency,
} from '../utils/loanMath';
import { StatusText } from './StatusText';
import { TactileIconBadge } from './TactileIconBadge';

interface NotificationsViewProps {
  loans: LoanContract[];
  onCollectPayment: (loan: LoanContract) => void;
  onInspectLoan: (loan: LoanContract) => void;
}

type AlertWindowFilter = 'all' | '3days' | '7days' | 'overdue';

export function NotificationsView({
  loans,
  onCollectPayment,
  onInspectLoan,
}: NotificationsViewProps) {
  const todayIso = getTodayIso();
  const [windowFilter, setWindowFilter] = useState<AlertWindowFilter>('all');
  const [sentReminderIds, setSentReminderIds] = useState<Record<string, boolean>>({});

  const alertItems = useMemo(() => {
    return loans
      .filter((l) => l.status !== 'closed')
      .map((loan) => {
        const next = getNextUnpaidInstallment(loan);
        if (!next) return null;
        const daysDelta = daysBetweenIso(todayIso, next.dueDate);
        return { loan, next, daysDelta };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .filter((item) => item.daysDelta <= 7)
      .sort((a, b) => a.daysDelta - b.daysDelta);
  }, [loans, todayIso]);

  const filteredAlerts = useMemo(() => {
    return alertItems.filter((item) => {
      if (windowFilter === '3days') return item.daysDelta >= 0 && item.daysDelta <= 3;
      if (windowFilter === '7days') return item.daysDelta >= 0 && item.daysDelta <= 7;
      if (windowFilter === 'overdue') return item.daysDelta < 0;
      return true;
    });
  }, [alertItems, windowFilter]);

  const handleSendReminder = (
    loan: LoanContract,
    amount: number,
    dueDate: string,
    lateFee: number
  ) => {
    const cur = resolveCurrency(loan.currency);
    setSentReminderIds((prev) => ({ ...prev, [getLoanDocKey(loan)]: true }));
    const lateLine =
      lateFee > 0
        ? `\nຄ່າປັບໃໝຊັກຊ້າ: ${formatCurrency(lateFee, cur)}\nລວມທັງໝົດ: ${formatCurrency(amount + lateFee, cur)}`
        : '';
    const text = `ແຈ້ງເຕືອນການຊຳລະສິນເຊື່ອ ຈຳປາ ລາຍວັນ\nລະຫັດສັນຍາ: ${loan.id}\nລູກຄ້າ: ${loan.customerName}\nວັນຄົບກຳນົດ: ${formatDateLao(dueDate)}\nຄ່າງວດ: ${formatCurrency(amount, cur)}${lateLine}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 tracking-tight">
          ແຈ້ງເຕືອນຊຳລະເງິນ
        </h1>

        <div className="flex items-center gap-1 p-1 glass-surface rounded-full overflow-x-auto">
          {[
            { key: 'all', label: `ທັງໝົດ (${alertItems.length})` },
            { key: '3days', label: 'ກ່ອນ 3 ວັນ' },
            { key: '7days', label: 'ກ່ອນ 7 ວັນ' },
            { key: 'overdue', label: 'ກາຍກຳນົດ' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setWindowFilter(tab.key as AlertWindowFilter)}
              className={`px-4 py-2 min-h-[44px] text-xs font-medium rounded-full transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                windowFilter === tab.key
                  ? 'bg-zinc-900 text-amber-50 shadow-sm'
                  : 'text-zinc-600 hover:text-zinc-900 hover:bg-white/60'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <section className="glass-surface rounded-3xl divide-y divide-zinc-200/50 overflow-hidden">
        {filteredAlerts.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <TactileIconBadge icon={BellRing} tone="amber" size="lg" rounded="2xl" className="mx-auto mb-1" />
            <p className="text-sm font-medium text-zinc-900">ບໍ່ມີລາຍການແຈ້ງເຕືອນໃນຊ່ວງນີ້</p>
            <p className="text-xs text-zinc-500">ສັນຍາທັງໝົດຢູ່ໃນສະຖານະປົກກະຕິ</p>
          </div>
        ) : (
          filteredAlerts.map(({ loan, next, daysDelta }) => {
            const docKey = getLoanDocKey(loan);
            const cur = resolveCurrency(loan.currency);
            const reminderSent = !!sentReminderIds[docKey];
            const phoneDisplay = getContractPhoneDisplay(loan.customerPhone);
            const { lateFee } = calculateInstallmentLateFee(
              next,
              todayIso,
              loan.dailyPenaltyRate,
              loan.dailyPenaltyAmount,
              cur
            );
            return (
              <div
                key={docKey}
                className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-white/70 transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <TactileIconBadge
                    icon={BellRing}
                    tone={daysDelta < 0 ? 'red' : 'amber'}
                    size="sm"
                    className="mt-0.5"
                  />
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onInspectLoan(loan)}
                        className="text-sm sm:text-base font-bold text-zinc-900 hover:text-amber-700 text-left cursor-pointer"
                      >
                        {loan.customerName}
                      </button>
                      <span className="px-2 py-0.5 rounded-full bg-zinc-900/5 border border-zinc-900/10 text-xs font-num font-semibold text-zinc-700">
                        {loan.id}
                      </span>
                      <StatusText status={loan.status} daysDelta={daysDelta} compact />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600">
                      {phoneDisplay && (
                        <>
                          <span className="font-num whitespace-nowrap">{phoneDisplay}</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span>
                        ງວດ <span className="font-num font-semibold text-zinc-900">#{next.installmentNo}</span> ({formatDateLao(next.dueDate)})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        ຍອດຕ້ອງຊຳລະ:{' '}
                        <span className="font-num font-bold text-zinc-900 tabular-nums">
                          {formatCurrency(getRowRemainingDue(next) + lateFee, cur)}
                        </span>
                        {next.status === 'partial' && (
                          <span className="text-amber-800 font-medium ml-1">(ຄ້າງບາງສ່ວນ)</span>
                        )}
                        {lateFee > 0 && (
                          <span className="text-red-700 font-num ml-1">
                            (+ປັບໃໝ {formatCurrency(lateFee, cur)})
                          </span>
                        )}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      handleSendReminder(loan, getRowRemainingDue(next), next.dueDate, lateFee)
                    }
                    className={`btn-tactile flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] text-xs font-medium rounded-full border whitespace-nowrap cursor-pointer ${
                      reminderSent
                        ? 'bg-emerald-500/12 text-emerald-800 border-emerald-500/25'
                        : 'bg-white/75 text-zinc-700 border-zinc-200/80 hover:bg-white'
                    }`}
                  >
                    {reminderSent ? (
                      <>
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>ຄັດລອກແລ້ວ</span>
                      </>
                    ) : (
                      <>
                        <MessageSquareShare className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>ແຈ້ງເຕືອນ</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onCollectPayment(loan)}
                    className="btn-tactile flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] text-xs font-medium text-amber-50 bg-zinc-900 hover:bg-zinc-800 rounded-full whitespace-nowrap cursor-pointer shadow-sm"
                  >
                    <Banknote className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                    <span>ຮັບເງິນ</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
