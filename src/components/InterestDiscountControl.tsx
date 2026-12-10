import { Percent, Tag } from 'lucide-react';
import { CurrencyCode, InterestDiscountMode } from '../types/loan';
import {
  computeInterestDiscountAmount,
  CURRENCY_CONFIG,
  formatCurrency,
  formatMoneyInputText,
  parseMoneyInputText,
} from '../utils/loanMath';

interface InterestDiscountControlProps {
  title?: string;
  currency: CurrencyCode;
  maxInterest: number;
  enabled: boolean;
  mode: InterestDiscountMode;
  valueInput: string;
  onChangeEnabled: (enabled: boolean) => void;
  onChangeMode: (mode: InterestDiscountMode) => void;
  onChangeValueInput: (valueInput: string) => void;
  compact?: boolean;
}

function sanitizePercentInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  if (!cleaned) return '';
  const firstDot = cleaned.indexOf('.');
  const normalized =
    firstDot === -1
      ? cleaned
      : cleaned.slice(0, firstDot + 1) + cleaned.slice(firstDot + 1).replace(/\./g, '');
  const parts = normalized.split('.');
  const limited = parts.length > 1 ? `${parts[0]}.${parts[1].slice(0, 2)}` : normalized;
  const num = Number(limited);
  if (Number.isFinite(num) && num > 100) return '100';
  return limited;
}

export function parseInterestDiscountInput(
  mode: InterestDiscountMode,
  valueInput: string
): number {
  if (!valueInput.trim()) return 0;
  if (mode === 'percent') {
    const num = Number(valueInput);
    return Number.isFinite(num) ? Math.min(100, Math.max(0, num)) : 0;
  }
  return Math.max(0, parseMoneyInputText(valueInput, false));
}

export function InterestDiscountControl({
  title = 'ການຫຼຸດດອກເບ້ຍ',
  currency,
  maxInterest,
  enabled,
  mode,
  valueInput,
  onChangeEnabled,
  onChangeMode,
  onChangeValueInput,
  compact = false,
}: InterestDiscountControlProps) {
  const curCfg = CURRENCY_CONFIG[currency];
  const parsedValue = parseInterestDiscountInput(mode, valueInput);
  const discountAmount = enabled
    ? computeInterestDiscountAmount(maxInterest, mode, parsedValue, currency)
    : 0;
  const netInterest = Math.max(0, maxInterest - discountAmount);
  const exceedsMaxAmount =
    enabled && mode === 'amount' && maxInterest > 0 && parsedValue > maxInterest;

  const handleModeSwitch = (nextMode: InterestDiscountMode) => {
    if (nextMode === mode) return;
    onChangeMode(nextMode);
    if (!enabled) return;
    if (nextMode === 'percent' && maxInterest > 0 && parsedValue > 0) {
      const pct = Math.min(100, Math.round((discountAmount / maxInterest) * 10000) / 100);
      onChangeValueInput(pct > 0 ? String(pct) : '');
    } else if (nextMode === 'amount' && maxInterest > 0 && parsedValue > 0) {
      const amt = computeInterestDiscountAmount(maxInterest, 'percent', parsedValue, currency);
      onChangeValueInput(amt > 0 ? formatMoneyInputText(String(amt), false) : '');
    } else {
      onChangeValueInput('');
    }
  };

  const handleAmountChange = (raw: string) => {
    const formatted = formatMoneyInputText(raw, false);
    const num = parseMoneyInputText(formatted, false);
    if (maxInterest > 0 && num > maxInterest) {
      onChangeValueInput(formatMoneyInputText(String(Math.round(maxInterest)), false));
      return;
    }
    onChangeValueInput(formatted);
  };

  return (
    <div
      className={`rounded-2xl bg-white/55 border border-white/85 shadow-[inset_0_1px_1px_rgba(255,255,255,0.85)] ${
        compact ? 'p-3.5 space-y-2.5' : 'p-4 space-y-3'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
          <Tag className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
          <span>{title}</span>
        </span>
        {enabled && discountAmount > 0 && (
          <span className="text-[11px] font-num tabular-nums font-semibold text-emerald-700">
            ຫຼຸດ -{formatCurrency(discountAmount, currency)}
          </span>
        )}
      </div>

      {/* Explicit Toggle: ບໍ່ຫຼຸດດອກເບ້ຍ vs ຫຼຸດດອກເບ້ຍ */}
      <div className="grid grid-cols-2 gap-1 p-1 bg-white/60 border border-white/85 rounded-full">
        <button
          type="button"
          onClick={() => onChangeEnabled(false)}
          className={`min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-full transition-all whitespace-nowrap cursor-pointer ${
            !enabled
              ? 'bg-zinc-900 text-amber-50 shadow-sm'
              : 'text-zinc-600 hover:text-zinc-900 hover:bg-white/70'
          }`}
        >
          ບໍ່ຫຼຸດດອກເບ້ຍ
        </button>
        <button
          type="button"
          onClick={() => onChangeEnabled(true)}
          className={`min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-full transition-all whitespace-nowrap cursor-pointer ${
            enabled
              ? 'bg-emerald-700 text-white shadow-sm'
              : 'text-zinc-600 hover:text-zinc-900 hover:bg-white/70'
          }`}
        >
          ຫຼຸດດອກເບ້ຍ
        </button>
      </div>

      {enabled && (
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-700">ຫຼຸດເທົ່າໃດ</span>
            <div className="inline-flex items-center gap-1 p-0.5 bg-white/75 border border-white/90 rounded-full">
              <button
                type="button"
                onClick={() => handleModeSwitch('amount')}
                className={`min-h-[34px] px-2.5 py-1 text-[11px] font-semibold rounded-full transition-all cursor-pointer whitespace-nowrap ${
                  mode === 'amount'
                    ? 'bg-zinc-900 text-amber-50'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                ຈຳນວນເງິນ
              </button>
              <button
                type="button"
                onClick={() => handleModeSwitch('percent')}
                className={`min-h-[34px] px-2.5 py-1 text-[11px] font-semibold rounded-full transition-all inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                  mode === 'percent'
                    ? 'bg-zinc-900 text-amber-50'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <Percent className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>ເປີເຊັນ (%)</span>
              </button>
            </div>
          </div>

          {mode === 'amount' ? (
            <div className="space-y-1">
              <div className="relative">
                <input
                  type="text"
                  inputMode="numeric"
                  value={valueInput}
                  onChange={(e) => handleAmountChange(e.target.value)}
                  placeholder={`ປ້ອນຈຳນວນສ່ວນຫຼຸດ (${curCfg.unitName})`}
                  className="w-full px-3.5 py-2 pr-16 min-h-[44px] text-sm font-num font-semibold bg-white/85 border border-white/95 rounded-xl placeholder:text-zinc-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white shadow-2xs tabular-nums"
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-zinc-500 pointer-events-none">
                  {curCfg.unitName}
                </span>
              </div>
              {maxInterest > 0 && (
                <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500 font-num tabular-nums">
                  <span>ສູງສຸດບໍ່ເກີນ: {formatCurrency(maxInterest, currency)}</span>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeValueInput(
                        formatMoneyInputText(String(Math.round(maxInterest)), false)
                      )
                    }
                    className="text-emerald-700 font-semibold hover:underline cursor-pointer"
                  >
                    ຫຼຸດທັງໝົດ 100%
                  </button>
                </div>
              )}
              {exceedsMaxAmount && (
                <p className="text-[11px] text-amber-800 font-medium">
                  ຈຳນວນສ່ວນຫຼຸດຖືກຈຳກັດບໍ່ໃຫ້ເກີນດອກເບ້ຍເດີມ ({formatCurrency(maxInterest, currency)})
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="relative">
                <input
                  type="text"
                  inputMode="decimal"
                  value={valueInput}
                  onChange={(e) => onChangeValueInput(sanitizePercentInput(e.target.value))}
                  placeholder="ປ້ອນ % ສ່ວນຫຼຸດ (0 - 100)"
                  className="w-full px-3.5 py-2 pr-10 min-h-[44px] text-sm font-num font-semibold bg-white/85 border border-white/95 rounded-xl placeholder:text-zinc-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white shadow-2xs tabular-nums"
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-zinc-500 pointer-events-none">
                  %
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[10, 25, 50, 100].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => onChangeValueInput(String(pct))}
                    className={`min-h-[36px] px-2 py-1 rounded-xl text-xs font-num font-semibold border transition-all cursor-pointer tabular-nums ${
                      parsedValue === pct
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white/75 text-zinc-700 border-white/90 hover:bg-white'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>
          )}

          {maxInterest > 0 && (
            <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/20 p-2.5 space-y-1 text-xs font-num tabular-nums">
              <div className="flex items-center justify-between text-zinc-600">
                <span>ດອກເບ້ຍເດີມ:</span>
                <span>{formatCurrency(maxInterest, currency)}</span>
              </div>
              <div className="flex items-center justify-between text-emerald-700 font-medium">
                <span>ສ່ວນຫຼຸດດອກເບ້ຍ:</span>
                <span>-{formatCurrency(discountAmount, currency)}</span>
              </div>
              <div className="flex items-center justify-between font-bold text-zinc-900 pt-1 border-t border-emerald-500/20">
                <span>ດອກເບ້ຍສຸດທິ:</span>
                <span>{formatCurrency(netInterest, currency)}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
