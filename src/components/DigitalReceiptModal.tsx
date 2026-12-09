import { Check, CheckCircle2, Copy, Printer, Share2, WifiOff, X } from 'lucide-react';
import { useState } from 'react';
import { PaymentReceipt } from '../types/loan';
import { formatCurrency, formatDateTimeLao, resolveCurrency } from '../utils/loanMath';

import { ChampaLogo } from './ChampaLogo';

interface DigitalReceiptModalProps {
  receipt: PaymentReceipt | null;
  onClose: () => void;
}

export function DigitalReceiptModal({ receipt, onClose }: DigitalReceiptModalProps) {
  const [copied, setCopied] = useState(false);

  if (!receipt) return null;

  const cur = resolveCurrency(receipt.currency);

  const receiptText = [
    `ໃບຮັບເງິນດິຈິຕອນ — ຈຳປາ ລາຍວັນ`,
    `ເລກທີໃບບິນ: ${receipt.receiptNo}`,
    `ວັນທີ/ເວລາ: ${formatDateTimeLao(receipt.timestamp)}`,
    `ລະຫັດສັນຍາ: ${receipt.loanId}`,
    `ຊື່ລູກຄ້າ: ${receipt.customerName}`,
    `ລາຍການ: ${receipt.installmentLabel}`,
    `ຕົ້ນທຶນ: ${formatCurrency(receipt.principalPaid, cur)}`,
    `ດອກເບ້ຍ: ${formatCurrency(receipt.interestPaid, cur)}`,
    receipt.lateFeePaid && receipt.lateFeePaid > 0
      ? `ຄ່າປັບໃໝຊັກຊ້າ: ${formatCurrency(receipt.lateFeePaid, cur)}`
      : null,
    receipt.rebateGiven ? `ສ່ວນຫຼຸດດອກເບ້ຍປິດບັນຊີ: -${formatCurrency(receipt.rebateGiven, cur)}` : null,
    `ຍອດຊຳລະທັງໝົດ: ${formatCurrency(receipt.totalPaid, cur)}`,
    `ຕົ້ນທຶນຄົງເຫຼືອ: ${formatCurrency(receipt.remainingPrincipalAfter, cur)}`,
    `ຊ່ອງທາງ: ${receipt.channel === 'cash' ? 'ເງິນສົດ' : 'ໂອນຜ່ານທະນາຄານ'}`,
    `ພະນັກງານຮັບເງິນ: ${receipt.officerName}`,
  ]
    .filter(Boolean)
    .join('\n');

  const handleCopy = () => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(receiptText).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      });
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `ໃບຮັບເງິນ ${receipt.receiptNo}`,
          text: receiptText,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    handleCopy();
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/55 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-zinc-200 p-5 sm:p-6 space-y-5 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="receipt-modal-title" className="text-base font-bold text-zinc-900">
                ບັນທຶກການຮັບຊຳລະສຳເລັດ
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                {receipt.isOfflinePending
                  ? 'ບັນທຶກໃນຄິວອອບລາຍ · ລໍຖ້າຊິ້ງຂໍ້ມູນ'
                  : 'ອັບເດດຍອດບັນຊີ ແລະ Cloud ແລ້ວ'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ປິດໃບຮັບເງິນ"
            className="btn-tactile w-10 h-10 flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-800 hover:bg-zinc-100 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Printable Receipt Card */}
        <div
          id="printable-receipt"
          className="bg-[#FAF9F5] border border-amber-200/80 rounded-2xl p-4 sm:p-5 space-y-3 text-xs sm:text-sm"
        >
          <div className="text-center border-b border-dashed border-zinc-300 pb-3">
            <div className="flex justify-center mb-2">
              <ChampaLogo size={46} />
            </div>
            <div className="font-bold text-base text-zinc-900 tracking-wide">ຈຳປາ ລາຍວັນ</div>
            <div className="text-xs text-zinc-500 mt-0.5">ໃບຮັບເງິນດິຈິຕອນ (Digital Receipt)</div>
            <div className="text-xs font-num text-zinc-600 mt-1">{receipt.receiptNo}</div>
            {receipt.isOfflinePending && (
              <div className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 mt-1">
                <WifiOff className="w-3 h-3" aria-hidden="true" />
                <span>ບັນທຶກແບບອອບລາຍ (Pending Sync)</span>
              </div>
            )}
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-zinc-500">ວັນທີ / ເວລາ</span>
              <span className="font-num text-zinc-900">{formatDateTimeLao(receipt.timestamp)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-zinc-500">ລະຫັດສັນຍາ</span>
              <span className="font-num font-medium text-zinc-900">{receipt.loanId}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-zinc-500">ຊື່ລູກຄ້າ</span>
              <span className="font-medium text-zinc-900 text-right">{receipt.customerName}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-zinc-500">ລາຍການຊຳລະ</span>
              <span className="font-medium text-zinc-900 text-right">{receipt.installmentLabel}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-zinc-500">ຊຳລະຕົ້ນທຶນ</span>
              <span className="font-num text-zinc-900">{formatCurrency(receipt.principalPaid, cur)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-zinc-500">ຊຳລະດອກເບ້ຍ</span>
              <span className="font-num text-zinc-900">{formatCurrency(receipt.interestPaid, cur)}</span>
            </div>
            {typeof receipt.lateFeePaid === 'number' && receipt.lateFeePaid > 0 && (
              <div className="flex justify-between gap-2 text-red-700">
                <span>ຄ່າປັບໃໝຊັກຊ້າ</span>
                <span className="font-num">+{formatCurrency(receipt.lateFeePaid, cur)}</span>
              </div>
            )}
            {typeof receipt.rebateGiven === 'number' && receipt.rebateGiven > 0 && (
              <div className="flex justify-between gap-2 text-emerald-700">
                <span>ສ່ວນຫຼຸດດອກເບ້ຍປິດບັນຊີ</span>
                <span className="font-num">-{formatCurrency(receipt.rebateGiven, cur)}</span>
              </div>
            )}
          </div>

          <div className="border-t border-dashed border-zinc-300 pt-3 flex justify-between items-baseline">
            <span className="font-semibold text-zinc-900">ຍອດຮັບຊຳລະທັງໝົດ</span>
            <span className="text-lg font-bold font-num text-amber-800">
              {formatCurrency(receipt.totalPaid, cur)}
            </span>
          </div>

          <div className="border-t border-zinc-200 pt-2.5 space-y-1 text-[11px] text-zinc-500">
            <div className="flex justify-between">
              <span>ຕົ້ນທຶນຄົງເຫຼືອຫຼັງຊຳລະ</span>
              <span className="font-num font-semibold text-zinc-800">
                {formatCurrency(receipt.remainingPrincipalAfter, cur)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>ຊ່ອງທາງ: {receipt.channel === 'cash' ? 'ເງິນສົດ' : 'ໂອນຜ່ານທະນາຄານ'}</span>
              <span>ຜູ້ຮັບ: {receipt.officerName}</span>
            </div>
          </div>
        </div>

        {/* Receipt Action Buttons: Share Digital Receipt + Print */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleShare}
            className="btn-tactile min-h-[46px] px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-medium rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>ສົ່ງໃບຮັບເງິນດິຈິຕອນ</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="btn-tactile min-h-[46px] px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-xs sm:text-sm font-medium rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>ພິມໃບຮັບເງິນ</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="btn-tactile w-full min-h-[44px] px-4 py-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-medium rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-4 h-4 text-emerald-700" aria-hidden="true" />
              <span>ຄັດລອກຂໍ້ຄວາມໃບຮັບເງິນສຳລັບ WhatsApp/LINE ແລ້ວ</span>
            </>
          ) : (
            <>
              <Copy className="w-4 h-4" aria-hidden="true" />
              <span>ຄັດລອກຂໍ້ຄວາມສົ່ງຜ່ານແຊັດ (WhatsApp / LINE)</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
