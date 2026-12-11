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
import { ScrollReveal } from './ScrollReveal';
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
    <div className="space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="editorial-kicker text-[11px] font-semibold text-[#B45309] mb-1">
            ການຕິດຕາມຄ່າງວດ
          </p>
          <h1 className="text-2xl sm:text-[28px] font-bold text-[#18181B] tracking-tight">
            ແຈ້ງເຕືອນຊຳລະເງິນ
          </h1>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white/75 border border-white/90 rounded-full overflow-x-auto shadow-2xs backdrop-blur-md">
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
              className={`btn-tactile px-4 py-2 min-h-[40px] text-xs font-semibold rounded-full whitespace-nowrap shrink-0 cursor-pointer ${
                windowFilter === tab.key
                  ? 'bg-[#18181B] text-white shadow-sm'
                  : 'text-[#4B5563] hover:text-[#18181B] hover:bg-white/85'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <ScrollReveal>
        <section className="glass-surface rounded-3xl divide-y divide-zinc-200/70 overflow-hidden">
          {filteredAlerts.length === 0 ? (
            <div className="p-12 text-center space-y-2.5">
              <TactileIconBadge icon={BellRing} tone="amber" size="lg" rounded="2xl" className="mx-auto mb-1" />
              <p className="text-sm font-semibold text-[#18181B]">ບໍ່ມີລາຍການແຈ້ງເຕືອນໃນຊ່ວງນີ້</p>
              <p className="text-xs text-[#4B5563]">ສັນຍາທັງໝົດຢູ່ໃນສະຖານະປົກກະຕິ</p>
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
                  className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-white/60 transition-colors"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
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
                          className="text-sm sm:text-base font-bold text-[#18181B] hover:text-[#D97706] text-left cursor-pointer"
                        >
                          {loan.customerName}
                        </button>
                        <span className="text-zinc-300" aria-hidden="true">·</span>
                        <span className="text-xs font-num font-semibold text-[#B45309]">
                          {loan.id}
                        </span>
                        <StatusText status={loan.status} daysDelta={daysDelta} compact />
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#4B5563]">
                        {phoneDisplay && (
                          <>
                            <span className="font-num whitespace-nowrap">{phoneDisplay}</span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span>
                          ງວດ <span className="font-num font-semibold text-[#18181B]">#{next.installmentNo}</span> ({formatDateLao(next.dueDate)})
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          ຍອດຕ້ອງຊຳລະ:{' '}
                          <span className="font-num font-bold text-[#18181B] tabular-nums">
                            {formatCurrency(getRowRemainingDue(next) + lateFee, cur)}
                          </span>
                          {next.status === 'partial' && (
                            <span className="text-[#B45309] font-medium ml-1">(ຄ້າງບາງສ່ວນ)</span>
                          )}
                          {lateFee > 0 && (
                            <span className="text-[#DC2626] font-num ml-1">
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
                      className={`btn-tactile flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] text-xs font-semibold rounded-full border whitespace-nowrap cursor-pointer ${
                        reminderSent
                          ? 'bg-emerald-50/90 text-[#047857] border-emerald-200/80'
                          : 'bg-white/80 text-[#18181B] border-white/90 hover:bg-white'
                      }`}
                    >
                      {reminderSent ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#059669]" aria-hidden="true" />
                          <span>ຄັດລອກແລ້ວ</span>
                        </>
                      ) : (
                        <>
                          <MessageSquareShare className="w-3.5 h-3.5 text-[#D97706]" aria-hidden="true" />
                          <span>ແຈ້ງເຕືອນ</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onCollectPayment(loan)}
                      className="btn-tactile flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] text-xs font-semibold text-white bg-[#18181B] hover:bg-[#27272A] rounded-full whitespace-nowrap cursor-pointer shadow-sm"
                    >
                      <Banknote className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
                      <span>ຮັບເງິນ</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </section>
      </ScrollReveal>
    </div>
  );
}
