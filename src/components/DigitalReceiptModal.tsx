import { Check, CheckCircle2, Copy, Download, Printer, Share2, WifiOff, X } from 'lucide-react';
import { useState } from 'react';
import { PaymentReceipt } from '../types/loan';
import { formatCurrency, formatDateTimeLao, resolveCurrency } from '../utils/loanMath';

import { ChampaLogo, drawChampaLogoOnCanvas, loadChampaLogoImage } from './ChampaLogo';

interface DigitalReceiptModalProps {
  receipt: PaymentReceipt | null;
  onClose: () => void;
}

export function DigitalReceiptModal({ receipt, onClose }: DigitalReceiptModalProps) {
  const [copied, setCopied] = useState(false);
  const [imageSaved, setImageSaved] = useState(false);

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
    receipt.isPartialPayment && typeof receipt.remainingInstallmentBalanceAfter === 'number'
      ? `ຍອດຄ້າງງວດນີ້ຫຼັງຊຳລະ: ${formatCurrency(receipt.remainingInstallmentBalanceAfter, cur)}`
      : null,
    receipt.excessAppliedNote ? `ໝາຍເຫດ: ${receipt.excessAppliedNote}` : null,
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

  const handleSaveImage = async () => {
    const logoImg = await loadChampaLogoImage();
    const canvas = document.createElement('canvas');
    const width = 760;
    const rows: Array<{ label: string; value: string; accent?: string }> = [
      { label: 'ວັນທີ / ເວລາ', value: formatDateTimeLao(receipt.timestamp) },
      { label: 'ລະຫັດສັນຍາ', value: receipt.loanId },
      { label: 'ຊື່ລູກຄ້າ', value: receipt.customerName },
      { label: 'ລາຍການຊຳລະ', value: receipt.installmentLabel },
      { label: 'ຊຳລະຕົ້ນທຶນ', value: formatCurrency(receipt.principalPaid, cur) },
      { label: 'ຊຳລະດອກເບ້ຍ', value: formatCurrency(receipt.interestPaid, cur) },
    ];
    if (typeof receipt.lateFeePaid === 'number' && receipt.lateFeePaid > 0) {
      rows.push({
        label: 'ຄ່າປັບໃໝຊັກຊ້າ',
        value: `+${formatCurrency(receipt.lateFeePaid, cur)}`,
        accent: '#B91C1C',
      });
    }
    if (typeof receipt.rebateGiven === 'number' && receipt.rebateGiven > 0) {
      rows.push({
        label: 'ສ່ວນຫຼຸດດອກເບ້ຍປິດບັນຊີ',
        value: `-${formatCurrency(receipt.rebateGiven, cur)}`,
        accent: '#047857',
      });
    }
    if (receipt.isPartialPayment && typeof receipt.remainingInstallmentBalanceAfter === 'number') {
      rows.push({
        label: 'ຍອດຄ້າງງວດນີ້ຫຼັງຊຳລະ',
        value: formatCurrency(receipt.remainingInstallmentBalanceAfter, cur),
        accent: '#B45309',
      });
    }

    const rowHeight = 46;
    const height = 390 + rows.length * rowHeight + 170;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background card
    ctx.fillStyle = '#FAF9F5';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = '#E5D5B5';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, width - 48, height - 48);

    // Real App Logo + Header
    drawChampaLogoOnCanvas(ctx, logoImg, width / 2 - 36, 48, 72);
    ctx.textAlign = 'center';

    ctx.fillStyle = '#18181B';
    ctx.font = 'bold 30px Phetsarath, sans-serif';
    ctx.fillText('ຈຳປາ ລາຍວັນ (CHAMPA LAIYVAN)', width / 2, 160);

    ctx.fillStyle = '#71717A';
    ctx.font = '20px Phetsarath, sans-serif';
    ctx.fillText('ໃບຮັບເງິນດິຈິຕອນ (Digital Receipt)', width / 2, 194);

    ctx.fillStyle = '#3F3F46';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(receipt.receiptNo, width / 2, 226);

    // Dashed divider
    ctx.strokeStyle = '#D4D4D8';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(56, 254);
    ctx.lineTo(width - 56, 254);
    ctx.stroke();
    ctx.setLineDash([]);

    // Detail rows
    let y = 300;
    for (const r of rows) {
      ctx.textAlign = 'left';
      ctx.fillStyle = r.accent ?? '#52525B';
      ctx.font = '21px Phetsarath, sans-serif';
      ctx.fillText(r.label, 58, y);

      ctx.textAlign = 'right';
      ctx.fillStyle = r.accent ?? '#18181B';
      ctx.font = 'bold 21px Phetsarath, sans-serif';
      ctx.fillText(r.value, width - 58, y);
      y += rowHeight;
    }

    // Total divider
    ctx.strokeStyle = '#D4D4D8';
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(56, y - 10);
    ctx.lineTo(width - 56, y - 10);
    ctx.stroke();
    ctx.setLineDash([]);

    // Total paid
    y += 42;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#18181B';
    ctx.font = 'bold 24px Phetsarath, sans-serif';
    ctx.fillText('ຍອດຮັບຊຳລະທັງໝົດ', 58, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#92400E';
    ctx.font = 'bold 30px Phetsarath, sans-serif';
    ctx.fillText(formatCurrency(receipt.totalPaid, cur), width - 58, y);

    // Footer metadata
    y += 52;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#52525B';
    ctx.font = '19px Phetsarath, sans-serif';
    ctx.fillText('ຕົ້ນທຶນຄົງເຫຼືອຫຼັງຊຳລະ:', 58, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#18181B';
    ctx.font = 'bold 19px Phetsarath, sans-serif';
    ctx.fillText(formatCurrency(receipt.remainingPrincipalAfter, cur), width - 58, y);

    y += 38;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#71717A';
    ctx.font = '18px Phetsarath, sans-serif';
    ctx.fillText(
      `ຊ່ອງທາງ: ${receipt.channel === 'cash' ? 'ເງິນສົດ' : 'ໂອນຜ່ານທະນາຄານ'}`,
      58,
      y
    );
    ctx.textAlign = 'right';
    ctx.fillText(`ຜູ້ຮັບ: ${receipt.officerName}`, width - 58, y);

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/55 backdrop-blur-xs p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="w-[95vw] sm:w-full sm:max-w-md bg-white rounded-2xl border border-zinc-200 p-4 sm:p-6 space-y-4 max-h-[88vh] overflow-y-auto overscroll-contain shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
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
            className="btn-tactile min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 cursor-pointer shrink-0"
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
              <span className="text-zinc-500 shrink-0">ວັນທີ / ເວລາ</span>
              <span className="font-num text-zinc-900 text-right">{formatDateTimeLao(receipt.timestamp)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-zinc-500 shrink-0">ລະຫັດສັນຍາ</span>
              <span className="font-num font-medium text-zinc-900">{receipt.loanId}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-zinc-500 shrink-0">ຊື່ລູກຄ້າ</span>
              <span className="font-medium text-zinc-900 text-right break-words min-w-0">{receipt.customerName}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-zinc-500 shrink-0">ລາຍການຊຳລະ</span>
              <span className="font-medium text-zinc-900 text-right">{receipt.installmentLabel}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-zinc-500 shrink-0">ຊຳລະຕົ້ນທຶນ</span>
              <span className="font-num text-zinc-900 tabular-nums">{formatCurrency(receipt.principalPaid, cur)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-zinc-500 shrink-0">ຊຳລະດອກເບ້ຍ</span>
              <span className="font-num text-zinc-900 tabular-nums">{formatCurrency(receipt.interestPaid, cur)}</span>
            </div>
            {typeof receipt.lateFeePaid === 'number' && receipt.lateFeePaid > 0 && (
              <div className="flex justify-between gap-2 text-red-700">
                <span>ຄ່າປັບໃໝຊັກຊ້າ</span>
                <span className="font-num tabular-nums">+{formatCurrency(receipt.lateFeePaid, cur)}</span>
              </div>
            )}
            {typeof receipt.rebateGiven === 'number' && receipt.rebateGiven > 0 && (
              <div className="flex justify-between gap-2 text-emerald-700">
                <span>ສ່ວນຫຼຸດດອກເບ້ຍປິດບັນຊີ</span>
                <span className="font-num tabular-nums">-{formatCurrency(receipt.rebateGiven, cur)}</span>
              </div>
            )}
          </div>

          <div className="border-t border-dashed border-zinc-300 pt-3 flex justify-between items-baseline gap-2">
            <span className="font-semibold text-zinc-900">ຍອດຮັບຊຳລະທັງໝົດ</span>
            <span className="text-lg font-bold font-num text-amber-800 tabular-nums">
              {formatCurrency(receipt.totalPaid, cur)}
            </span>
          </div>

          <div className="border-t border-zinc-200 pt-2.5 space-y-1 text-[11px] text-zinc-500">
            {receipt.isPartialPayment &&
              typeof receipt.remainingInstallmentBalanceAfter === 'number' && (
                <div className="flex justify-between gap-2 text-amber-800 font-semibold">
                  <span>ຍອດຄ້າງງວດນີ້ຫຼັງຊຳລະ</span>
                  <span className="font-num tabular-nums">
                    {formatCurrency(receipt.remainingInstallmentBalanceAfter, cur)}
                  </span>
                </div>
              )}
            {receipt.excessAppliedNote && (
              <div className="text-blue-800 font-medium">{receipt.excessAppliedNote}</div>
            )}
            <div className="flex justify-between gap-2">
              <span>ຕົ້ນທຶນຄົງເຫຼືອຫຼັງຊຳລະ</span>
              <span className="font-num font-semibold text-zinc-800 tabular-nums">
                {formatCurrency(receipt.remainingPrincipalAfter, cur)}
              </span>
            </div>
            <div className="flex justify-between gap-2 flex-wrap">
              <span>ຊ່ອງທາງ: {receipt.channel === 'cash' ? 'ເງິນສົດ' : 'ໂອນຜ່ານທະນາຄານ'}</span>
              <span>ຜູ້ຮັບ: {receipt.officerName}</span>
            </div>
          </div>
        </div>

        {/* Receipt Action Buttons: Save Image + Share + Print */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleSaveImage}
            className="btn-tactile min-h-[44px] px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-medium rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {imageSaved ? (
              <>
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>ບັນທຶກຮູບພາບແລ້ວ</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>ບັນທຶກຮູບພາບ</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="btn-tactile min-h-[44px] px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-xs sm:text-sm font-medium rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>ພິມໃບຮັບເງິນ</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="btn-tactile min-h-[44px] px-4 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs sm:text-sm font-medium rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>ສົ່ງໃບຮັບເງິນ</span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="btn-tactile min-h-[44px] px-4 py-2.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs sm:text-sm font-medium rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                <span>ຄັດລອກແລ້ວ</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>ຄັດລອກຂໍ້ຄວາມ</span>
              </>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="btn-tactile w-full min-h-[44px] px-4 py-2.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-sm font-medium rounded-xl cursor-pointer"
        >
          ປິດໜ້າຕ່າງ
        </button>
      </div>
    </div>
  );
}

