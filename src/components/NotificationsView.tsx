import { Banknote, BellRing, Check, MessageSquareShare } from 'lucide-react';
import { useMemo, useState } from 'react';
import { LoanContract } from '../types/loan';
import {
  calculateInstallmentLateFee,
  daysBetweenIso,
  formatCurrency,
  formatDateLao,
  getNextUnpaidInstallment,
  getRowRemainingDue,
  getTodayIso,
  resolveCurrency,
} from '../utils/loanMath';
import { StatusText } from './StatusText';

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
    setSentReminderIds((prev) => ({ ...prev, [loan.id]: true }));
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
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 tracking-tight">
            ລະບົບແຈ້ງເຕືອນລ່ວງໜ້າ (Proactive Notifications)
          </h1>
          <p className="text-sm text-zinc-600 mt-1">
            ແຈ້ງເຕືອນກ່ອນຮອດກຳນົດ 3 ວັນ, 7 ວັນ ແລະ ລາຍການກາຍກຳນົດ ເພື່ອຫຼຸດອັດຕາໜີ້ເສຍ (NPL)
          </p>
        </div>

        <div className="flex items-center gap-1.5 p-1 bg-zinc-200/70 rounded-xl overflow-x-auto">
          {[
            { key: 'all', label: `ທັງໝົດ (${alertItems.length})` },
            { key: '3days', label: 'ກ່ອນ 3 ວັນ' },
            { key: '7days', label: 'ກ່ອນ 7 ວັນ' },
            { key: 'overdue', label: 'ກາຍກຳນົດ / NPL' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setWindowFilter(tab.key as AlertWindowFilter)}
              className={`px-3.5 py-2 min-h-[44px] text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                windowFilter === tab.key
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <section className="bg-white border border-zinc-200 rounded-2xl divide-y divide-zinc-200">
        {filteredAlerts.length === 0 ? (
          <div className="p-10 text-center">
            <BellRing className="w-8 h-8 text-zinc-400 mx-auto mb-2" aria-hidden="true" />
            <p className="text-sm font-medium text-zinc-900">ບໍ່ມີລາຍການແຈ້ງເຕືອນໃນຊ່ວງເວລານີ້</p>
            <p className="text-xs text-zinc-500 mt-1">ສັນຍາທັງໝົດຢູ່ໃນສະຖານະປົກກະຕິ</p>
          </div>
        ) : (
          filteredAlerts.map(({ loan, next, daysDelta }) => {
            const cur = resolveCurrency(loan.currency);
            const reminderSent = !!sentReminderIds[loan.id];
            const { lateFee } = calculateInstallmentLateFee(
              next,
              todayIso,
              loan.dailyPenaltyRate,
              loan.dailyPenaltyAmount,
              cur
            );
            return (
              <div
                key={loan.id}
                className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-amber-50/30 transition-colors"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onInspectLoan(loan)}
                      className="text-sm font-semibold text-zinc-900 hover:text-amber-700 text-left cursor-pointer"
                    >
                      {loan.customerName}
                    </button>
                    <span className="text-zinc-300" aria-hidden="true">·</span>
                    <span className="text-xs font-num text-zinc-600">{loan.id}</span>
                    <span className="text-zinc-300" aria-hidden="true">·</span>
                    <StatusText status={loan.status} daysDelta={daysDelta} />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600">
                    <span>ເບີໂທ: {loan.customerPhone}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      ງວດທີ <span className="font-num font-medium">{next.installmentNo}</span> ຄົບກຳນົດ{' '}
                      <span className="font-num font-medium">{formatDateLao(next.dueDate)}</span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      ຍອດຕ້ອງຊຳລະ:{' '}
                      <span className="font-num font-semibold text-zinc-900">
                        {formatCurrency(getRowRemainingDue(next) + lateFee, cur)}
                      </span>
                      {next.status === 'partial' && (
                        <span className="text-amber-800 font-medium ml-1">(ຄ້າງຈ່າຍບາງສ່ວນ)</span>
                      )}
                      {lateFee > 0 && (
                        <span className="text-red-700 font-num ml-1">
                          (ລວມປັບໃໝ {formatCurrency(lateFee, cur)})
                        </span>
                      )}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      handleSendReminder(loan, getRowRemainingDue(next), next.dueDate, lateFee)
                    }
                    className={`btn-tactile flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[44px] text-xs font-medium rounded-xl border whitespace-nowrap cursor-pointer ${
                      reminderSent
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                    }`}
                  >
                    {reminderSent ? (
                      <>
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>ຄັດລອກຂໍ້ຄວາມແຈ້ງເຕືອນແລ້ວ</span>
                      </>
                    ) : (
                      <>
                        <MessageSquareShare className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>ແຈ້ງເຕືອນລູກຄ້າ</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onCollectPayment(loan)}
                    className="btn-tactile flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[44px] text-xs font-medium text-amber-50 bg-zinc-900 hover:bg-zinc-800 rounded-xl whitespace-nowrap cursor-pointer"
                  >
                    <Banknote className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                    <span>ຮັບຊຳລະເງິນ</span>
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
