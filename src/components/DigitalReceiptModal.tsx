import { Banknote, Building2, Check, Download, Loader2, Printer, RotateCcw, Share2, WifiOff, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PaymentReceipt } from '../types/loan';
import { formatCurrency, formatDateTimeLao, resolveCurrency } from '../utils/loanMath';

import { ChampaLogo, drawChampaLogoOnCanvas, loadChampaLogoImage } from './ChampaLogo';
import { TactileIconBadge } from './TactileIconBadge';

interface DigitalReceiptModalProps {
  receipt: PaymentReceipt | null;
  onClose: () => void;
  onRevertPayment?: (receipt: PaymentReceipt) => Promise<void> | void;
  isReverting?: boolean;
}

export function DigitalReceiptModal({
  receipt,
  onClose,
  onRevertPayment,
  isReverting = false,
}: DigitalReceiptModalProps) {
  const [imageSaved, setImageSaved] = useState(false);
  const [sharedCopied, setSharedCopied] = useState(false);
  const [confirmingRevert, setConfirmingRevert] = useState(false);

  useEffect(() => {
    setConfirmingRevert(false);
  }, [receipt?.receiptNo]);

  if (!receipt) return null;

  const cur = resolveCurrency(receipt.currency);
  const discountShown =
    typeof receipt.interestDiscount === 'number' && receipt.interestDiscount > 0
      ? receipt.interestDiscount
      : typeof receipt.rebateGiven === 'number' && receipt.rebateGiven > 0
        ? receipt.rebateGiven
        : 0;
  const origInterestShown =
    typeof receipt.originalInterest === 'number' && receipt.originalInterest > 0
      ? receipt.originalInterest
      : discountShown > 0
        ? receipt.interestPaid + discountShown
        : undefined;

  const lateFeeDiscountShown =
    typeof receipt.lateFeeDiscount === 'number' && receipt.lateFeeDiscount > 0
      ? receipt.lateFeeDiscount
      : 0;
  const origLateFeeShown =
    typeof receipt.originalLateFee === 'number' && receipt.originalLateFee > 0
      ? receipt.originalLateFee
      : lateFeeDiscountShown > 0
        ? (receipt.lateFeePaid ?? 0) + lateFeeDiscountShown
        : undefined;
  const netLateFeePaid = receipt.lateFeePaid ?? 0;

  const receiptText = [
    `ໃບຮັບເງິນ — ຈຳປາ ລາຍວັນ`,
    `ເລກທີໃບຮັບເງິນ: ${receipt.receiptNo}`,
    `ວັນທີ/ເວລາ: ${formatDateTimeLao(receipt.timestamp)}`,
    `ລະຫັດສັນຍາ: ${receipt.loanId}`,
    `ຊື່ລູກຄ້າ: ${receipt.customerName}`,
    `ລາຍການ: ${receipt.installmentLabel}`,
    `ຕົ້ນທຶນ: ${formatCurrency(receipt.principalPaid, cur)}`,
    ...(discountShown > 0 && origInterestShown !== undefined
      ? [
          `ດອກເບ້ຍເດີມ: ${formatCurrency(origInterestShown, cur)}`,
          `ສ່ວນຫຼຸດດອກເບ້ຍ: -${formatCurrency(discountShown, cur)}`,
          `ດອກເບ້ຍສຸດທິ: ${formatCurrency(receipt.interestPaid, cur)}`,
        ]
      : [`ດອກເບ້ຍ: ${formatCurrency(receipt.interestPaid, cur)}`]),
    ...(lateFeeDiscountShown > 0 && origLateFeeShown !== undefined
      ? [
          `ຄ່າປັບໃໝເດີມ: +${formatCurrency(origLateFeeShown, cur)}`,
          `ສ່ວນຫຼຸດຄ່າປັບໃໝ: -${formatCurrency(lateFeeDiscountShown, cur)}`,
          `ຄ່າປັບໃໝສຸດທິ: +${formatCurrency(netLateFeePaid, cur)}`,
        ]
      : netLateFeePaid > 0
        ? [`ຄ່າປັບໃໝ: +${formatCurrency(netLateFeePaid, cur)}`]
        : []),
    `ຍອດທີ່ຈ່າຍຄັ້ງນີ້: ${formatCurrency(receipt.totalPaid, cur)}`,
    receipt.isPartialPayment && typeof receipt.remainingInstallmentBalanceAfter === 'number'
      ? `ຍອດຄ້າງງວດນີ້: ${formatCurrency(receipt.remainingInstallmentBalanceAfter, cur)}`
      : null,
    `ຕົ້ນທຶນຄົງຄ້າງ: ${formatCurrency(receipt.remainingPrincipalAfter, cur)}`,
    typeof receipt.remainingInterestAfter === 'number'
      ? `ດອກເບ້ຍຄົງຄ້າງ: ${formatCurrency(receipt.remainingInterestAfter, cur)}`
      : null,
    typeof receipt.remainingTotalAfter === 'number'
      ? `ຍອດລວມຄ້າງທັງໝົດ: ${formatCurrency(receipt.remainingTotalAfter, cur)}`
      : null,
  ]
    .filter(Boolean)
    .join('\n');

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `ໃບຮັບເງິນ ${receipt.receiptNo}`,
          text: receiptText,
        });
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(receiptText).then(() => {
        setSharedCopied(true);
        setTimeout(() => setSharedCopied(false), 2000);
      });
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleSaveImage = async () => {
    const logoImg = await loadChampaLogoImage();
    const canvas = document.createElement('canvas');
    const width = 760;
    const rows: Array<{ label: string; value: string; accent?: string }> = [
      { label: 'ວັນທີ / ເວລາ', value: formatDateTimeLao(receipt.timestamp) },
      { label: 'ລະຫັດສັນຍາ', value: receipt.loanId },
      { label: 'ຊື່ລູກຄ້າ', value: receipt.customerName },
      { label: 'ລາຍການ', value: receipt.installmentLabel },
      { label: 'ຕົ້ນທຶນ', value: formatCurrency(receipt.principalPaid, cur) },
    ];
    if (discountShown > 0 && origInterestShown !== undefined) {
      rows.push({
        label: 'ດອກເບ້ຍເດີມ',
        value: formatCurrency(origInterestShown, cur),
      });
      rows.push({
        label: 'ສ່ວນຫຼຸດດອກເບ້ຍ',
        value: `-${formatCurrency(discountShown, cur)}`,
        accent: '#047857',
      });
      rows.push({
        label: 'ດອກເບ້ຍສຸດທິ',
        value: formatCurrency(receipt.interestPaid, cur),
        accent: '#047857',
      });
    } else {
      rows.push({
        label: 'ດອກເບ້ຍ',
        value: formatCurrency(receipt.interestPaid, cur),
      });
    }
    if (lateFeeDiscountShown > 0 && origLateFeeShown !== undefined) {
      rows.push({
        label: 'ຄ່າປັບໃໝເດີມ',
        value: `+${formatCurrency(origLateFeeShown, cur)}`,
      });
      rows.push({
        label: 'ສ່ວນຫຼຸດຄ່າປັບໃໝ',
        value: `-${formatCurrency(lateFeeDiscountShown, cur)}`,
        accent: '#047857',
      });
      rows.push({
        label: 'ຄ່າປັບໃໝສຸດທິ',
        value: `+${formatCurrency(netLateFeePaid, cur)}`,
        accent: netLateFeePaid > 0 ? '#DC2626' : '#047857',
      });
    } else if (netLateFeePaid > 0) {
      rows.push({
        label: 'ຄ່າປັບໃໝ',
        value: `+${formatCurrency(netLateFeePaid, cur)}`,
        accent: '#DC2626',
      });
    }
    if (receipt.isPartialPayment && typeof receipt.remainingInstallmentBalanceAfter === 'number') {
      rows.push({
        label: 'ຄ້າງງວດນີ້',
        value: formatCurrency(receipt.remainingInstallmentBalanceAfter, cur),
        accent: '#B45309',
      });
    }

    const hasRemInterest = typeof receipt.remainingInterestAfter === 'number';
    const hasRemTotal = typeof receipt.remainingTotalAfter === 'number';
    const extraRemainingRows = (hasRemInterest ? 1 : 0) + (hasRemTotal ? 1 : 0);

    const rowHeight = 46;
    const height = 400 + rows.length * rowHeight + 170 + extraRemainingRows * 36;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Soft Pastel Gradient Backdrop + Frosted Slip Card
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, '#E0F2FE');
    bgGrad.addColorStop(0.38, '#FEF9C3');
    bgGrad.addColorStop(0.72, '#FFEDD5');
    bgGrad.addColorStop(1, '#FCE7F3');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    const drawRoundedRect = (x: number, yRect: number, w: number, h: number, r: number) => {
      ctx.beginPath();
      ctx.roundRect(x, yRect, w, h, r);
    };

    ctx.save();
    ctx.shadowColor = 'rgba(24, 24, 27, 0.10)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 12;
    drawRoundedRect(28, 28, width - 56, height - 56, 28);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
    ctx.fill();
    ctx.restore();

    drawRoundedRect(28, 28, width - 56, height - 56, 28);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Logo + Header
    drawChampaLogoOnCanvas(ctx, logoImg, width / 2 - 34, 56, 68);
    ctx.textAlign = 'center';

    ctx.fillStyle = '#18181B';
    ctx.font = 'bold 28px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
    ctx.fillText('ຈຳປາ ລາຍວັນ', width / 2, 162);

    ctx.fillStyle = '#B45309';
    ctx.font = 'bold 21px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
    ctx.fillText('ໃບຮັບເງິນ', width / 2, 196);

    ctx.fillStyle = '#4B5563';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(`${receipt.receiptNo} · ${formatDateTimeLao(receipt.timestamp)}`, width / 2, 228);

    // Dashed divider
    ctx.strokeStyle = '#E4E4E7';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(60, 256);
    ctx.lineTo(width - 60, 256);
    ctx.stroke();
    ctx.setLineDash([]);

    // Rows
    let y = 302;
    for (const r of rows) {
      ctx.textAlign = 'left';
      ctx.fillStyle = r.accent ?? '#4B5563';
      ctx.font = '20px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
      ctx.fillText(r.label, 62, y);

      ctx.textAlign = 'right';
      ctx.fillStyle = r.accent ?? '#18181B';
      ctx.font = 'bold 20px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
      ctx.fillText(r.value, width - 62, y);
      y += rowHeight;
    }

    // Dashed summary divider
    ctx.strokeStyle = '#E4E4E7';
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(60, y - 10);
    ctx.lineTo(width - 60, y - 10);
    ctx.stroke();
    ctx.setLineDash([]);

    // Paid Total
    y += 42;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#18181B';
    ctx.font = 'bold 23px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
    ctx.fillText('ຍອດທີ່ຈ່າຍຄັ້ງນີ້', 62, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#047857';
    ctx.font = 'bold 30px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
    ctx.fillText(formatCurrency(receipt.totalPaid, cur), width - 62, y);

    // Remaining Balances
    y += 50;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#4B5563';
    ctx.font = '19px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
    ctx.fillText('ຕົ້ນທຶນຄົງຄ້າງ', 62, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#18181B';
    ctx.font = 'bold 20px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
    ctx.fillText(formatCurrency(receipt.remainingPrincipalAfter, cur), width - 62, y);

    if (hasRemInterest && typeof receipt.remainingInterestAfter === 'number') {
      y += 36;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#4B5563';
      ctx.font = '19px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
      ctx.fillText('ດອກເບ້ຍຄົງຄ້າງ', 62, y);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#047857';
      ctx.font = 'bold 20px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
      ctx.fillText(formatCurrency(receipt.remainingInterestAfter, cur), width - 62, y);
    }

    if (hasRemTotal && typeof receipt.remainingTotalAfter === 'number') {
      y += 36;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#18181B';
      ctx.font = 'bold 19px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
      ctx.fillText('ຍອດລວມຄ້າງທັງໝົດ', 62, y);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#18181B';
      ctx.font = 'bold 21px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
      ctx.fillText(formatCurrency(receipt.remainingTotalAfter, cur), width - 62, y);
    }

    y += 38;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#6B7280';
    ctx.font = '18px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
    ctx.fillText(
      `ຊ່ອງທາງ: ${receipt.channel === 'cash' ? 'ເງິນສົດ' : 'ໂອນຜ່ານທະນາຄານ'}`,
      62,
      y
    );

    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `champa-receipt-${receipt.receiptNo}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setImageSaved(true);
      setTimeout(() => setImageSaved(false), 2400);
    }, 'image/png');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/40 backdrop-blur-md p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="relative w-[95vw] sm:w-full sm:max-w-[420px] max-h-[90vh] overflow-y-auto overscroll-contain space-y-3 p-0.5">
        {/* Frosted Pastel Glass Receipt Slip */}
        <div
          id="printable-receipt"
          className="relative bg-white/88 backdrop-blur-2xl border border-white/90 rounded-3xl shadow-[0_24px_48px_-12px_rgba(24,24,27,0.16),0_4px_16px_-2px_rgba(24,24,27,0.06)] p-5 sm:p-7 space-y-5 text-sm print:bg-white print:shadow-none print:backdrop-blur-none"
        >
          {/* Close Button */}
          <button
            type="button"
            onClick={onClose}
            aria-label="ປິດໃບຮັບເງິນ"
            className="btn-tactile absolute top-4 right-4 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-[#4B5563] hover:text-[#18181B] bg-white/80 hover:bg-white border border-white/90 shadow-xs cursor-pointer print:hidden"
          >
            <X className="w-4.5 h-4.5" aria-hidden="true" />
          </button>

          {/* Slip Header */}
          <div className="text-center space-y-1.5 pt-1 pb-4 border-b border-dashed border-zinc-200">
            <div className="flex justify-center mb-2.5">
              <ChampaLogo size={52} />
            </div>
            <div className="font-bold text-base text-[#18181B] tracking-tight">ຈຳປາ ລາຍວັນ</div>
            <h2 id="receipt-modal-title" className="text-sm font-semibold text-[#B45309]">
              ໃບຮັບເງິນ
            </h2>
            <div className="text-xs font-num tabular-nums text-[#4B5563] pt-0.5">
              {receipt.receiptNo}
            </div>
            <div className="text-xs font-num tabular-nums text-[#6B7280]">
              {formatDateTimeLao(receipt.timestamp)}
            </div>
            {receipt.isOfflinePending && (
              <div className="inline-flex items-center gap-1 text-[11px] font-medium text-[#B45309] pt-1">
                <WifiOff className="w-3 h-3" aria-hidden="true" />
                <span>ລໍຖ້າຊິ້ງ (ອອບລາຍ)</span>
              </div>
            )}
          </div>

          {/* Customer, Contract & Payment Lines */}
          <div className="space-y-2.5 text-xs sm:text-[13px] leading-relaxed">
            <div className="flex justify-between gap-4">
              <span className="text-[#4B5563] shrink-0">ຊື່ລູກຄ້າ</span>
              <span className="font-semibold text-[#18181B] text-right break-words min-w-0">
                {receipt.customerName}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#4B5563] shrink-0">ລະຫັດສັນຍາ</span>
              <span className="font-num tabular-nums font-semibold text-[#B45309]">
                {receipt.loanId}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#4B5563] shrink-0">ລາຍການ</span>
              <span className="font-medium text-[#18181B] text-right font-num tabular-nums">
                {receipt.installmentLabel}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#4B5563] shrink-0">ຕົ້ນທຶນ</span>
              <span className="font-num tabular-nums font-medium text-[#18181B]">
                {formatCurrency(receipt.principalPaid, cur)}
              </span>
            </div>
            {discountShown > 0 && origInterestShown !== undefined ? (
              <>
                <div className="flex justify-between gap-4">
                  <span className="text-[#4B5563] shrink-0">ດອກເບ້ຍເດີມ</span>
                  <span className="font-num tabular-nums font-medium text-[#6B7280]">
                    {formatCurrency(origInterestShown, cur)}
                  </span>
                </div>
                <div className="flex justify-between gap-4 text-[#047857]">
                  <span className="shrink-0">ສ່ວນຫຼຸດດອກເບ້ຍ</span>
                  <span className="font-num tabular-nums font-semibold">
                    -{formatCurrency(discountShown, cur)}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[#4B5563] font-medium shrink-0">ດອກເບ້ຍສຸດທິ</span>
                  <span className="font-num tabular-nums font-semibold text-[#047857]">
                    {formatCurrency(receipt.interestPaid, cur)}
                  </span>
                </div>
              </>
            ) : (
              <div className="flex justify-between gap-4">
                <span className="text-[#4B5563] shrink-0">ດອກເບ້ຍ</span>
                <span className="font-num tabular-nums font-medium text-[#047857]">
                  {formatCurrency(receipt.interestPaid, cur)}
                </span>
              </div>
            )}
            {lateFeeDiscountShown > 0 && origLateFeeShown !== undefined ? (
              <>
                <div className="flex justify-between gap-4">
                  <span className="text-[#4B5563] shrink-0">ຄ່າປັບໃໝເດີມ</span>
                  <span className="font-num tabular-nums font-medium text-[#6B7280]">
                    +{formatCurrency(origLateFeeShown, cur)}
                  </span>
                </div>
                <div className="flex justify-between gap-4 text-[#047857]">
                  <span className="shrink-0">ສ່ວນຫຼຸດຄ່າປັບໃໝ</span>
                  <span className="font-num tabular-nums font-semibold">
                    -{formatCurrency(lateFeeDiscountShown, cur)}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[#4B5563] font-medium shrink-0">ຄ່າປັບໃໝສຸດທິ</span>
                  <span
                    className={`font-num tabular-nums font-semibold ${
                      netLateFeePaid > 0 ? 'text-[#DC2626]' : 'text-[#047857]'
                    }`}
                  >
                    +{formatCurrency(netLateFeePaid, cur)}
                  </span>
                </div>
              </>
            ) : (
              netLateFeePaid > 0 && (
                <div className="flex justify-between gap-4 text-[#DC2626]">
                  <span>ຄ່າປັບໃໝ</span>
                  <span className="font-num tabular-nums font-semibold">
                    +{formatCurrency(netLateFeePaid, cur)}
                  </span>
                </div>
              )
            )}
          </div>

          {/* Summary Section separated by dashed border */}
          <div className="border-t border-dashed border-zinc-200 pt-4 space-y-2.5">
            <div className="flex justify-between items-baseline gap-3">
              <span className="font-semibold text-[#18181B]">ຍອດທີ່ຈ່າຍຄັ້ງນີ້</span>
              <span className="text-xl sm:text-2xl font-bold font-num tabular-nums text-[#047857]">
                {formatCurrency(receipt.totalPaid, cur)}
              </span>
            </div>

            {receipt.isPartialPayment &&
              typeof receipt.remainingInstallmentBalanceAfter === 'number' && (
                <div className="flex justify-between gap-3 text-xs text-[#B45309] font-medium">
                  <span>ຍອດຄ້າງງວດນີ້</span>
                  <span className="font-num tabular-nums font-bold">
                    {formatCurrency(receipt.remainingInstallmentBalanceAfter, cur)}
                  </span>
                </div>
              )}

            <div className="flex justify-between gap-3 text-xs sm:text-[13px] text-[#4B5563] pt-1">
              <span>ຕົ້ນທຶນຄົງຄ້າງ</span>
              <span className="font-num tabular-nums font-bold text-[#18181B]">
                {formatCurrency(receipt.remainingPrincipalAfter, cur)}
              </span>
            </div>

            {typeof receipt.remainingInterestAfter === 'number' && (
              <div className="flex justify-between gap-3 text-xs sm:text-[13px] text-[#4B5563]">
                <span>ດອກເບ້ຍຄົງຄ້າງ</span>
                <span className="font-num tabular-nums font-semibold text-[#047857]">
                  {formatCurrency(receipt.remainingInterestAfter, cur)}
                </span>
              </div>
            )}

            {typeof receipt.remainingTotalAfter === 'number' && (
              <div className="flex justify-between gap-3 text-xs sm:text-[13px] text-[#18181B]">
                <span className="font-semibold">ຍອດລວມຄ້າງທັງໝົດ</span>
                <span className="font-num tabular-nums font-bold text-[#18181B]">
                  {formatCurrency(receipt.remainingTotalAfter, cur)}
                </span>
              </div>
            )}

            {receipt.officerName && (
              <div className="flex items-center justify-between gap-3 text-xs text-[#4B5563]">
                <span>ຜູ້ຮັບເງິນ</span>
                <span className="font-medium text-[#18181B] text-right truncate">
                  {receipt.officerName}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 text-xs text-[#4B5563]">
              <span>ຊ່ອງທາງ</span>
              <span className="inline-flex items-center gap-1.5 font-medium text-[#18181B]">
                <TactileIconBadge
                  icon={receipt.channel === 'cash' ? Banknote : Building2}
                  tone={receipt.channel === 'cash' ? 'emerald' : 'amber'}
                  size="xs"
                  rounded="lg"
                />
                <span>{receipt.channel === 'cash' ? 'ເງິນສົດ' : 'ໂອນຜ່ານທະນາຄານ'}</span>
              </span>
            </div>
          </div>
        </div>

        {/* Tactile Action Bar */}
        <div className="flex items-center justify-center gap-2.5 px-1 print:hidden">
          <button
            type="button"
            onClick={handleSaveImage}
            className="btn-tactile flex-1 min-h-[44px] px-3 py-2 bg-white/85 hover:bg-white border border-white/90 text-[#18181B] text-xs font-semibold rounded-full inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer whitespace-nowrap backdrop-blur-md"
          >
            {imageSaved ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#059669] shrink-0" aria-hidden="true" />
                <span>ບັນທຶກແລ້ວ</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5 text-[#D97706] shrink-0" aria-hidden="true" />
                <span>ບັນທຶກ PNG</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="btn-tactile flex-1 min-h-[44px] px-3 py-2 bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-semibold rounded-full inline-flex items-center justify-center gap-1.5 shadow-md cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" aria-hidden="true" />
            <span>ພິມ</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="btn-tactile flex-1 min-h-[44px] px-3 py-2 bg-white/85 hover:bg-white border border-white/90 text-[#18181B] text-xs font-semibold rounded-full inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer whitespace-nowrap backdrop-blur-md"
          >
            {sharedCopied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#059669] shrink-0" aria-hidden="true" />
                <span>ຄັດລອກແລ້ວ</span>
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5 text-[#D97706] shrink-0" aria-hidden="true" />
                <span>ແຊຣ໌</span>
              </>
            )}
          </button>
        </div>

        {/* Safe Undo / Revert Entry Control */}
        {onRevertPayment && receipt.receiptNo && (
          <div className="px-1 print:hidden">
            {!confirmingRevert ? (
              <button
                type="button"
                disabled={isReverting}
                onClick={() => setConfirmingRevert(true)}
                className="btn-tactile w-full min-h-[44px] px-4 py-2 bg-red-50/92 hover:bg-red-100/95 border border-red-200/90 text-[#B91C1C] text-xs font-semibold rounded-full inline-flex items-center justify-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50 backdrop-blur-md"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>ຍົກເລີກການລົງບັນທຶກນີ້</span>
              </button>
            ) : (
              <div className="p-3.5 rounded-2xl bg-red-50/96 border border-red-200 shadow-md space-y-2.5 text-xs">
                <p className="text-[#991B1B] font-medium leading-relaxed text-center">
                  ຢືນຢັນຍົກເລີກລາຍການ {receipt.installmentLabel} ({formatCurrency(receipt.totalPaid, cur)})?
                  ລະບົບຈະຄືນສະຖານະງວດ ແລະ ຍອດຄົງຄ້າງກັບໄປເປັນຄືເກົ່າ.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isReverting}
                    onClick={() => setConfirmingRevert(false)}
                    className="btn-tactile flex-1 min-h-[40px] px-3 py-1.5 rounded-full bg-white border border-zinc-200 text-[#4B5563] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    ບໍ່ຍົກເລີກ
                  </button>
                  <button
                    type="button"
                    disabled={isReverting}
                    onClick={async () => {
                      await onRevertPayment(receipt);
                      setConfirmingRevert(false);
                    }}
                    className="btn-tactile flex-1 min-h-[40px] px-3 py-1.5 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {isReverting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                        <span>ກຳລັງຍົກເລີກ...</span>
                      </>
                    ) : (
                      <>
                        <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>ຢືນຢັນຍົກເລີກ</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
