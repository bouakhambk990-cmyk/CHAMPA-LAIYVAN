import {
  Banknote,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Landmark,
  Pencil,
  Printer,
  ReceiptText,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { InstallmentRow, LoanContract, StaffOfficer } from '../types/loan';
import {
  calculateInstallmentLateFee,
  COLLATERAL_LABELS,
  CURRENCY_CONFIG,
  daysBetweenIso,
  formatCurrency,
  formatDateLao,
  getContractAddressDisplay,
  getContractPhoneDisplay,
  getFrequencyShortLabel,
  getLoanInterestSummary,
  getNextUnpaidInstallment,
  getRemainingPrincipal,
  getRowPaidBaseTotal,
  getRowRemainingDue,
  getTodayIso,
  hasContractCollateral,
  hasContractCreditAnalysis,
  resolveCurrency,
} from '../utils/loanMath';
import { ChampaLogo, drawChampaLogoOnCanvas, loadChampaLogoImage } from './ChampaLogo';
import { StatusText } from './StatusText';
import { TactileIconBadge } from './TactileIconBadge';

interface LoanDetailDrawerProps {
  loan: LoanContract | null;
  currentOfficer: StaffOfficer;
  onClose: () => void;
  onCollectPayment: (loan: LoanContract) => void;
  onEarlyPayoff: (loan: LoanContract) => void;
  onPrintContract: (loan: LoanContract) => void;
  onEditLoan?: (loan: LoanContract) => void;
  onDeleteLoan?: (loan: LoanContract) => void;
  onEditInstallment?: (loan: LoanContract, row: InstallmentRow) => void;
  onDeleteInstallmentPayment?: (loan: LoanContract, row: InstallmentRow) => void;
  onOpenRowReceipt?: (loan: LoanContract, row: InstallmentRow) => void;
}

export function LoanDetailDrawer({
  loan,
  currentOfficer,
  onClose,
  onCollectPayment,
  onEarlyPayoff,
  onPrintContract,
  onEditLoan,
  onDeleteLoan,
  onEditInstallment,
  onDeleteInstallmentPayment,
  onOpenRowReceipt,
}: LoanDetailDrawerProps) {
  const [savedPng, setSavedPng] = useState(false);

  if (!loan) return null;

  const cur = resolveCurrency(loan.currency);
  const isAdminManager = currentOfficer.roleCode === 'manager';
  const showManageColumn = isAdminManager || Boolean(onOpenRowReceipt);
  const todayIso = getTodayIso();
  const next = getNextUnpaidInstallment(loan);
  const daysDelta = next ? daysBetweenIso(todayIso, next.dueDate) : undefined;
  const remPrincipal = getRemainingPrincipal(loan);
  const paidCount = loan.schedule.filter((r) => r.status === 'paid').length;
  const progressPct = Math.round((paidCount / Math.max(1, loan.termCount)) * 100);
  const frequencyShortLabel = getFrequencyShortLabel(loan.frequency, loan.customIntervalDays);
  const interestSummary = getLoanInterestSummary(loan);
  const hasInterestDiscount = interestSummary.discountAmount > 0;
  const phoneDisplay = getContractPhoneDisplay(loan.customerPhone);
  const addressDisplay = getContractAddressDisplay(loan.villageDistrict);
  const showCreditCard = hasContractCreditAnalysis(loan);
  const showCollateralCard = hasContractCollateral(loan);
  const penaltyText =
    typeof loan.dailyPenaltyAmount === 'number' && loan.dailyPenaltyAmount > 0
      ? `${formatCurrency(loan.dailyPenaltyAmount, cur)}/ມື້ (${loan.dailyPenaltyRate ?? 0}%)`
      : `${loan.dailyPenaltyRate ?? 0.15}%/ມື້`;

  const handleExportSchedulePng = async () => {
    const logoImg = await loadChampaLogoImage();

    const canvas = document.createElement('canvas');
    const width = 1080;
    const pad = 36;
    const cardW = width - pad * 2;
    const headerCardH = hasInterestDiscount ? 248 : 224;
    const colHeaderH = 44;
    const rowGap = 10;
    const footerH = 74;

    const rowLayouts = loan.schedule.map((row) => {
      const { overdueDays, lateFee } = calculateInstallmentLateFee(
        row,
        todayIso,
        loan.dailyPenaltyRate,
        loan.dailyPenaltyAmount,
        cur
      );
      const paidBase = getRowPaidBaseTotal(row);
      const remDue = getRowRemainingDue(row);
      const historyLines =
        row.partialPayments &&
        row.partialPayments.length > 0 &&
        (row.status === 'partial' || row.partialPayments.length > 1)
          ? row.partialPayments.slice(-4).map(
              (p) => `${formatDateLao(p.timestamp)}: +${formatCurrency(p.amount, cur)}`
            )
          : [];
      const hasPartialSummary = row.status === 'partial' || (paidBase > 0 && remDue > 0);
      const rowOrigInt = row.originalInterestDue ?? row.interestDue;
      const rowDiscount =
        row.interestDiscountAmount ?? Math.max(0, rowOrigInt - row.interestDue);
      const extraLines = Math.max(
        (hasPartialSummary ? 1 : 0) + historyLines.length + (lateFee > 0 ? 1 : 0),
        rowDiscount > 0 ? 1 : 0
      );
      const height = 58 + extraLines * 21;
      return {
        row,
        overdueDays,
        lateFee,
        paidBase,
        remDue,
        rowOrigInt,
        rowDiscount,
        historyLines,
        hasPartialSummary,
        height,
      };
    });

    const totalRowsHeight =
      rowLayouts.reduce((s, r) => s + r.height, 0) +
      Math.max(0, rowLayouts.length - 1) * rowGap;
    const height = pad + headerCardH + 22 + colHeaderH + 8 + totalRowsHeight + footerH + pad;

    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Soft Ambient Gradient Backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, '#EEF2F8');
    bgGrad.addColorStop(0.55, '#F4F6FA');
    bgGrad.addColorStop(1, '#F7F3EA');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    const blob1 = ctx.createRadialGradient(160, 120, 20, 160, 120, 320);
    blob1.addColorStop(0, 'rgba(245, 158, 11, 0.14)');
    blob1.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = blob1;
    ctx.fillRect(0, 0, width, height);

    const blob2 = ctx.createRadialGradient(width - 140, height - 160, 20, width - 140, height - 160, 340);
    blob2.addColorStop(0, 'rgba(56, 189, 248, 0.12)');
    blob2.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = blob2;
    ctx.fillRect(0, 0, width, height);

    // Translucent Glass Header Card
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.10)';
    ctx.shadowBlur = 26;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.beginPath();
    ctx.roundRect(pad, pad, cardW, headerCardH, 24);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(pad, pad, cardW, headerCardH, 24);
    ctx.stroke();

    // Real App Logo on Top-Left (no staff/user names)
    drawChampaLogoOnCanvas(ctx, logoImg, pad + 26, pad + 24, 72);

    const textStartX = pad + 118;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#92400E';
    ctx.font = 'bold 19px Phetsarath, sans-serif';
    ctx.fillText('ຈຳປາ ລາຍວັນ (CHAMPA LAIYVAN) · ຕາຕະລາງຜ່ອນຊຳລະ', textStartX, pad + 48);

    ctx.fillStyle = '#18181B';
    ctx.font = 'bold 30px Phetsarath, sans-serif';
    ctx.fillText(loan.customerName, textStartX, pad + 88);

    ctx.fillStyle = '#52525B';
    ctx.font = '18px Phetsarath, sans-serif';
    const pngHeaderMeta = [
      `ສັນຍາ: ${loan.id}`,
      phoneDisplay ? `ເບີໂທ: ${phoneDisplay}` : '',
      addressDisplay,
    ]
      .filter(Boolean)
      .join('   ·   ');
    ctx.fillText(pngHeaderMeta, pad + 26, pad + 132);

    ctx.fillStyle = '#18181B';
    ctx.font = 'bold 19px Phetsarath, sans-serif';
    ctx.fillText(
      `ວົງເງິນກູ້: ${formatCurrency(loan.principalAmount, cur)}   ·   ຕົ້ນທຶນຄົງຄ້າງ: ${formatCurrency(remPrincipal, cur)}   ·   ຄືບໜ້າ: ${paidCount}/${loan.termCount} ງວດ (${progressPct}%)`,
      pad + 26,
      pad + 168
    );

    ctx.fillStyle = '#71717A';
    ctx.font = '16px Phetsarath, sans-serif';
    ctx.fillText(
      `ດອກເບ້ຍ: ${loan.monthlyInterestRate}% (${loan.interestMethod === 'flat' ? 'ຄົງທີ່' : 'ຫຼຸດຕົ້ນຫຼຸດດອກ'})   ·   ຄວາມຖີ່: ${frequencyShortLabel}   ·   ເລີ່ມ: ${formatDateLao(loan.startDate)}`,
      pad + 26,
      pad + 198
    );

    if (hasInterestDiscount) {
      ctx.fillStyle = '#047857';
      ctx.font = 'bold 16px Phetsarath, sans-serif';
      ctx.fillText(
        `ດອກເບ້ຍເດີມ: ${formatCurrency(interestSummary.originalTotalInterest, cur)}   ·   ສ່ວນຫຼຸດດອກເບ້ຍ: -${formatCurrency(interestSummary.discountAmount, cur)}   ·   ດອກເບ້ຍສຸດທິ: ${formatCurrency(interestSummary.netTotalInterest, cur)}`,
        pad + 26,
        pad + 226
      );
    }

    // Column Headers
    const colX = {
      no: pad + 22,
      due: pad + 96,
      principal: pad + 385,
      interest: pad + 545,
      total: pad + 745,
      status: pad + 775,
    };
    const colHeaderTop = pad + headerCardH + 22;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.roundRect(pad, colHeaderTop, cardW, colHeaderH, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(228, 228, 231, 0.9)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(pad, colHeaderTop, cardW, colHeaderH, 14);
    ctx.stroke();

    ctx.fillStyle = '#52525B';
    ctx.font = 'bold 16px Phetsarath, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('ງວດ', colX.no, colHeaderTop + 28);
    ctx.fillText('ວັນກຳນົດ', colX.due, colHeaderTop + 28);
    ctx.textAlign = 'right';
    ctx.fillText('ຕົ້ນທຶນ', colX.principal, colHeaderTop + 28);
    ctx.fillText('ດອກເບ້ຍ', colX.interest, colHeaderTop + 28);
    ctx.fillText('ຍອດຕ້ອງຈ່າຍ', colX.total, colHeaderTop + 28);
    ctx.textAlign = 'left';
    ctx.fillText('ສະຖານະ / ຈ່າຍຍ່ອຍ', colX.status, colHeaderTop + 28);

    // Airy Glass Row Cards
    let y = colHeaderTop + colHeaderH + 8;
    rowLayouts.forEach(
      ({ row, overdueDays, lateFee, paidBase, remDue, rowOrigInt, rowDiscount, historyLines, hasPartialSummary, height: rHeight }) => {
        const isPaid = row.status === 'paid';
        const isPartial = row.status === 'partial';
        const isOverdue = !isPaid && (row.status === 'overdue' || overdueDays > 0);

        ctx.save();
        ctx.shadowColor = 'rgba(15, 23, 42, 0.05)';
        ctx.shadowBlur = 12;
        ctx.shadowOffsetY = 4;
        ctx.fillStyle = isPaid
          ? 'rgba(236, 253, 245, 0.92)'
          : isPartial
            ? 'rgba(255, 251, 235, 0.94)'
            : isOverdue
              ? 'rgba(254, 242, 242, 0.92)'
              : 'rgba(255, 255, 255, 0.88)';
        ctx.beginPath();
        ctx.roundRect(pad, y, cardW, rHeight, 16);
        ctx.fill();
        ctx.restore();

        ctx.strokeStyle = isPaid
          ? 'rgba(167, 243, 208, 0.95)'
          : isPartial
            ? 'rgba(253, 230, 138, 0.95)'
            : isOverdue
              ? 'rgba(254, 202, 202, 0.95)'
              : 'rgba(255, 255, 255, 0.95)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(pad, y, cardW, rHeight, 16);
        ctx.stroke();

        const textY = y + 34;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#18181B';
        ctx.font = 'bold 17px monospace';
        ctx.fillText(`#${row.installmentNo}`, colX.no, textY);

        ctx.fillStyle = '#52525B';
        ctx.font = '17px Phetsarath, sans-serif';
        ctx.fillText(formatDateLao(row.dueDate), colX.due, textY);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#18181B';
        ctx.font = '17px Phetsarath, sans-serif';
        ctx.fillText(formatCurrency(row.principalDue, cur), colX.principal, textY);

        ctx.fillStyle = '#047857';
        ctx.fillText(formatCurrency(row.interestDue, cur), colX.interest, textY);
        if (rowDiscount > 0) {
          ctx.fillStyle = '#52525B';
          ctx.font = '12px Phetsarath, sans-serif';
          ctx.fillText(
            `ເດີມ ${formatCurrency(rowOrigInt, cur)} (ຫຼຸດ -${formatCurrency(rowDiscount, cur)})`,
            colX.interest,
            textY + 20
          );
        }

        ctx.fillStyle = lateFee > 0 ? '#B91C1C' : '#18181B';
        ctx.font = 'bold 17px Phetsarath, sans-serif';
        ctx.fillText(formatCurrency(row.totalDue, cur), colX.total, textY);

        ctx.textAlign = 'left';
        if (isPaid) {
          ctx.fillStyle = '#047857';
          ctx.font = 'bold 17px Phetsarath, sans-serif';
          ctx.fillText('ຈ່າຍແລ້ວ', colX.status, textY);
        } else if (isPartial) {
          ctx.fillStyle = overdueDays > 0 ? '#B91C1C' : '#B45309';
          ctx.font = 'bold 17px Phetsarath, sans-serif';
          ctx.fillText(
            overdueDays > 0 ? `ຈ່າຍບາງສ່ວນ (ກາຍ ${overdueDays} ວັນ)` : 'ຈ່າຍບາງສ່ວນ',
            colX.status,
            textY
          );
        } else if (isOverdue) {
          ctx.fillStyle = '#B91C1C';
          ctx.font = 'bold 17px Phetsarath, sans-serif';
          ctx.fillText(`ກາຍກຳນົດ ${overdueDays} ວັນ`, colX.status, textY);
        } else {
          ctx.fillStyle = '#71717A';
          ctx.font = '17px Phetsarath, sans-serif';
          ctx.fillText('ລໍຖ້າຊຳລະ', colX.status, textY);
        }

        let subY = textY + 21;
        if (lateFee > 0) {
          ctx.textAlign = 'right';
          ctx.fillStyle = '#B91C1C';
          ctx.font = '14px Phetsarath, sans-serif';
          ctx.fillText(`+ປັບໃໝ ${formatCurrency(lateFee, cur)}`, colX.total, subY);
        }
        ctx.textAlign = 'left';
        if (hasPartialSummary) {
          ctx.fillStyle = '#52525B';
          ctx.font = '14px Phetsarath, sans-serif';
          ctx.fillText(
            `ຈ່າຍແລ້ວ ${formatCurrency(paidBase, cur)} · ຄ້າງ ${formatCurrency(remDue, cur)}`,
            colX.status,
            subY
          );
          subY += 21;
        } else if (lateFee > 0) {
          subY += 21;
        }
        for (const hLine of historyLines) {
          ctx.fillStyle = '#71717A';
          ctx.font = '13px Phetsarath, sans-serif';
          ctx.fillText(hLine, colX.status, subY);
          subY += 20;
        }

        y += rHeight + rowGap;
      }
    );

    // Footer summary
    ctx.strokeStyle = 'rgba(161, 161, 170, 0.35)';
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(pad, y + 14);
    ctx.lineTo(width - pad, y + 14);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#52525B';
    ctx.font = '16px Phetsarath, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      `ສະກຸນເງິນ: ${CURRENCY_CONFIG[cur].label}   ·   ດອກເບ້ຍຮັບແລ້ວ: ${formatCurrency(loan.totalInterestPaid, cur)}`,
      pad + 6,
      y + 46
    );
    ctx.textAlign = 'right';
    ctx.fillText(`ພິມວັນທີ: ${formatDateLao(todayIso)}`, width - pad - 6, y + 46);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `champa-schedule-${loan.id}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setSavedPng(true);
      setTimeout(() => setSavedPng(false), 2400);
    }, 'image/png');
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center sm:items-stretch justify-center sm:justify-end bg-zinc-950/35 backdrop-blur-sm p-2 sm:p-0"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-loan-title"
    >
      <div className="w-[96vw] sm:w-full max-w-3xl bg-white/88 backdrop-blur-xl max-h-[92vh] sm:max-h-none sm:h-full flex flex-col rounded-3xl sm:rounded-none border border-white/90 sm:border-0 sm:border-l sm:border-white/90 shadow-2xl overflow-hidden">
        {/* Clean Glass Contract Header */}
        <div className="p-4 sm:px-6 sm:py-4 bg-white/75 backdrop-blur-md border-b border-zinc-200/60 space-y-3 shrink-0">
          {/* Top Row: App Logo + Customer Name + Close Button */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              <ChampaLogo size={42} className="mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <h2
                    id="drawer-loan-title"
                    className="text-lg sm:text-xl font-bold text-zinc-900 leading-snug break-words"
                  >
                    {loan.customerName}
                  </h2>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-zinc-900/5 border border-zinc-900/10 text-xs font-num font-semibold text-zinc-800 whitespace-nowrap shrink-0">
                    {loan.id}
                  </span>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-500/12 border border-amber-500/25 text-xs font-semibold text-amber-800 whitespace-nowrap shrink-0">
                    {CURRENCY_CONFIG[cur].label}
                  </span>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/80 border border-zinc-200/80 text-xs font-medium text-zinc-700 whitespace-nowrap shrink-0">
                    {frequencyShortLabel}
                  </span>
                </div>

                {/* Metadata Row: Only filled Address/Phone + Status */}
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-[13px] text-zinc-600">
                  {addressDisplay && (
                    <>
                      <span className="break-words">{addressDisplay}</span>
                      <span className="text-zinc-300" aria-hidden="true">·</span>
                    </>
                  )}
                  {phoneDisplay && (
                    <>
                      <span className="font-num font-medium text-zinc-800 whitespace-nowrap shrink-0">
                        {phoneDisplay}
                      </span>
                      <span className="text-zinc-300" aria-hidden="true">·</span>
                    </>
                  )}
                  <span className="whitespace-nowrap shrink-0">
                    <StatusText status={loan.status} daysDelta={daysDelta} compact />
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="ປິດລາຍລະອຽດ"
              className="btn-tactile min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-white/70 border border-white/80 text-zinc-500 hover:text-zinc-900 hover:bg-white cursor-pointer shrink-0 shadow-xs"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          {/* Dedicated Action Toolbar Row (Glass Pills) */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {isAdminManager && onEditLoan && (
              <button
                type="button"
                onClick={() => onEditLoan(loan)}
                className="btn-tactile min-h-[44px] px-3.5 py-2 bg-blue-500/10 hover:bg-blue-500/20 text-blue-700 border border-blue-500/20 text-xs sm:text-[13px] font-medium rounded-full inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>ແກ້ໄຂ</span>
              </button>
            )}
            {isAdminManager && onDeleteLoan && (
              <button
                type="button"
                onClick={() => onDeleteLoan(loan)}
                className="btn-tactile min-h-[44px] px-3.5 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-700 border border-red-500/20 text-xs sm:text-[13px] font-medium rounded-full inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>ລຶບ</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onPrintContract(loan)}
              className="btn-tactile min-h-[44px] px-3.5 py-2 bg-white/75 hover:bg-white text-zinc-800 border border-zinc-200/80 text-xs sm:text-[13px] font-medium rounded-full inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer shadow-xs"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>ພິມສັນຍາ</span>
            </button>
            <button
              type="button"
              onClick={handleExportSchedulePng}
              className="btn-tactile min-h-[44px] px-3.5 py-2 bg-amber-500/12 hover:bg-amber-500/22 text-amber-900 border border-amber-500/25 text-xs sm:text-[13px] font-medium rounded-full inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {savedPng ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                  <span>ບັນທຶກຮູບ PNG ແລ້ວ</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
                  <span>ບັນທຶກຮູບ PNG</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Unified Smooth Vertical Scroll Content: Summary Cards + Schedule Card */}
        <div className="flex-1 overflow-y-auto overscroll-contain bg-slate-100/40 p-3.5 sm:p-5 space-y-4">
          {/* Balanced Financial Overview & Risk Card */}
          <div className="glass-surface rounded-3xl p-4 space-y-3.5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white/60 border border-white/65 border-t-white/95 border-l-white/95 rounded-2xl p-2.5 min-w-0 shadow-[inset_0_1px_1px_rgba(255,255,255,0.85)]">
                <div className="text-[11px] sm:text-xs text-zinc-500">ວົງເງິນກູ້</div>
                <div className="font-num font-bold text-sm sm:text-base text-zinc-900 mt-0.5 tabular-nums break-words">
                  {formatCurrency(loan.principalAmount, cur)}
                </div>
              </div>
              <div className="bg-sky-500/12 border border-sky-400/25 border-t-white/80 border-l-white/80 rounded-2xl p-2.5 min-w-0 shadow-[inset_0_1px_1px_rgba(255,255,255,0.75)]">
                <div className="text-[11px] sm:text-xs text-sky-800">ຕົ້ນທຶນຄົງຄ້າງ</div>
                <div className="font-num font-bold text-sm sm:text-base text-sky-900 mt-0.5 tabular-nums break-words">
                  {formatCurrency(remPrincipal, cur)}
                </div>
              </div>
              <div className="bg-emerald-500/12 border border-emerald-400/25 border-t-white/80 border-l-white/80 rounded-2xl p-2.5 min-w-0 shadow-[inset_0_1px_1px_rgba(255,255,255,0.75)]">
                <div className="text-[11px] sm:text-xs text-emerald-800">ດອກເບ້ຍຮັບແລ້ວ</div>
                <div className="font-num font-bold text-sm sm:text-base text-emerald-800 mt-0.5 tabular-nums break-words">
                  {formatCurrency(loan.totalInterestPaid, cur)}
                </div>
              </div>
              <div className="bg-white/60 border border-white/65 border-t-white/95 border-l-white/95 rounded-2xl p-2.5 min-w-0 shadow-[inset_0_1px_1px_rgba(255,255,255,0.85)]">
                <div className="text-[11px] sm:text-xs text-zinc-500">ອັດຕາດອກເບ້ຍ</div>
                <div className="font-num font-bold text-sm text-zinc-900 mt-0.5 tabular-nums leading-snug">
                  {loan.monthlyInterestRate}%{' '}
                  <span className="text-xs font-normal text-zinc-600">
                    ({loan.interestMethod === 'flat' ? 'ຄົງທີ່' : 'ຫຼຸດຕົ້ນ'})
                  </span>
                </div>
              </div>
            </div>

            {hasInterestDiscount && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-emerald-500/8 border border-emerald-500/20 rounded-2xl p-3 text-xs">
                <div className="flex sm:flex-col items-center sm:items-start justify-between gap-1">
                  <span className="text-zinc-600">ດອກເບ້ຍເດີມ</span>
                  <span className="font-num tabular-nums font-semibold text-zinc-900">
                    {formatCurrency(interestSummary.originalTotalInterest, cur)}
                  </span>
                </div>
                <div className="flex sm:flex-col items-center sm:items-start justify-between gap-1">
                  <span className="text-emerald-800">ສ່ວນຫຼຸດດອກເບ້ຍ</span>
                  <span className="font-num tabular-nums font-bold text-emerald-700">
                    -{formatCurrency(interestSummary.discountAmount, cur)}
                  </span>
                </div>
                <div className="flex sm:flex-col items-center sm:items-start justify-between gap-1">
                  <span className="text-zinc-700">ດອກເບ້ຍສຸດທິ</span>
                  <span className="font-num tabular-nums font-bold text-emerald-800">
                    {formatCurrency(interestSummary.netTotalInterest, cur)}
                  </span>
                </div>
              </div>
            )}

            {/* Credit Score & Collateral Compact Row (Only shown when real data was entered) */}
            {(showCreditCard || showCollateralCard) && (
              <div
                className={`grid grid-cols-1 ${
                  showCreditCard && showCollateralCard ? 'sm:grid-cols-2' : ''
                } gap-2.5 text-xs`}
              >
                {showCreditCard && loan.creditAnalysis && (
                  <div className="bg-white/55 border border-white/80 rounded-xl p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 font-semibold text-zinc-900">
                      <span className="inline-flex items-center gap-2">
                        <TactileIconBadge icon={ShieldCheck} tone="amber" size="xs" rounded="lg" />
                        <span>ການປະເມີນຄວາມສ່ຽງ</span>
                      </span>
                      <span className="font-num text-amber-800 whitespace-nowrap">
                        ເກຣດ {loan.creditAnalysis.riskGrade} ({loan.creditAnalysis.creditScore}/100)
                      </span>
                    </div>
                    <div className="text-zinc-600 font-num leading-relaxed">
                      DTI: {loan.creditAnalysis.dtiRatio}% · ລາຍຮັບ {formatCurrency(loan.creditAnalysis.monthlyIncome, cur)}/ເດືອນ
                    </div>
                  </div>
                )}

                {showCollateralCard && loan.collateral && (
                  <div className="bg-white/55 border border-white/80 rounded-xl p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 font-semibold text-zinc-900">
                      <span className="inline-flex items-center gap-2">
                        <TactileIconBadge icon={Landmark} tone="blue" size="xs" rounded="lg" />
                        <span>ຫຼັກຊັບຄ້ຳປະກັນ</span>
                      </span>
                      {loan.collateral.estimatedValue > 0 && (
                        <span className="font-num text-zinc-700 whitespace-nowrap">
                          LTV {loan.collateral.ltvRatio}%
                        </span>
                      )}
                    </div>
                    <div className="text-zinc-600 break-words leading-relaxed" title={loan.collateral.description}>
                      {COLLATERAL_LABELS[loan.collateral.type]} · {loan.collateral.description}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Start Date, Penalty & Progress Bar (No user/staff names) */}
            <div className="pt-2 border-t border-zinc-200/60 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
                <div className="flex items-center gap-2 font-medium text-zinc-800 whitespace-nowrap">
                  <TactileIconBadge icon={CalendarDays} tone="amber" size="xs" rounded="lg" />
                  <span>ວັນທີເລີ່ມສັນຍາ: <span className="font-num">{formatDateLao(loan.startDate)}</span></span>
                </div>
                <div className="text-zinc-600 font-num whitespace-nowrap">
                  ຄ່າປັບໃໝຊັກຊ້າ: <span className="font-semibold text-zinc-900">{penaltyText}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-zinc-600">
                  <span className="font-medium">ຄວາມຄືບໜ້າການຜ່ອນຊຳລະ</span>
                  <span className="font-num font-semibold text-zinc-900 whitespace-nowrap">
                    {paidCount} / {loan.termCount} ງວດ ({progressPct}%)
                  </span>
                </div>
                <div className="w-full h-2.5 bg-zinc-900/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-amber-600 transition-all duration-300 rounded-full"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Schedule Glass Row Cards (Zero Mobile Horizontal Overflow) */}
          <div className="glass-surface rounded-3xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-zinc-200/60 bg-white/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <TactileIconBadge icon={CalendarDays} tone="amber" size="sm" />
                <h3 className="text-sm sm:text-base font-bold text-zinc-900">
                  ຕາຕະລາງຜ່ອນຊຳລະ
                </h3>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/12 border border-amber-500/20 text-xs font-num font-semibold text-amber-800 whitespace-nowrap tabular-nums">
                  {loan.schedule.length} ງວດ · {frequencyShortLabel}
                </span>
              </div>

              <button
                type="button"
                onClick={handleExportSchedulePng}
                className="btn-tactile min-h-[44px] px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-xs font-medium rounded-full inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0 shadow-sm"
              >
                {savedPng ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                    <span>ບັນທຶກຕາຕະລາງ PNG ແລ້ວ</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                    <span>ບັນທຶກຕາຕະລາງ PNG</span>
                  </>
                )}
              </button>
            </div>

            <div className="p-3 sm:p-4 space-y-2.5">
              {/* Desktop Column Header */}
              <div className="hidden md:grid md:grid-cols-12 gap-2 px-3.5 pb-0.5 text-[11px] font-semibold text-zinc-500">
                <div className="col-span-1">ງວດ</div>
                <div className="col-span-2">ວັນກຳນົດ</div>
                <div className="col-span-3 text-right">ຍອດຕ້ອງຈ່າຍ (ຕົ້ນ / ດອກ)</div>
                <div className={showManageColumn ? 'col-span-3' : 'col-span-6'}>ສະຖານະ</div>
                {showManageColumn && <div className="col-span-3 text-right">ຈັດການ</div>}
              </div>

              {loan.schedule.map((row) => {
                const { overdueDays, lateFee } = calculateInstallmentLateFee(
                  row,
                  todayIso,
                  loan.dailyPenaltyRate,
                  loan.dailyPenaltyAmount,
                  cur
                );
                const paidBase = getRowPaidBaseTotal(row);
                const remDue = getRowRemainingDue(row);
                const rowOrigInt = row.originalInterestDue ?? row.interestDue;
                const rowDiscount =
                  row.interestDiscountAmount ?? Math.max(0, rowOrigInt - row.interestDue);
                const hasPaidActivity =
                  row.status === 'paid' ||
                  row.status === 'partial' ||
                  (row.paidAmount ?? 0) > 0;
                const hasPartialPayments =
                  row.partialPayments && row.partialPayments.length > 0;
                const isOverdue = row.status !== 'paid' && (row.status === 'overdue' || overdueDays > 0);

                const rowToneClass =
                  row.status === 'paid'
                    ? 'bg-emerald-500/8 border-emerald-500/20 border-t-white/90 border-l-white/90'
                    : row.status === 'partial'
                      ? 'bg-amber-500/10 border-amber-500/25 border-t-white/90 border-l-white/90'
                      : isOverdue
                        ? 'bg-red-500/8 border-red-500/20 border-t-white/90 border-l-white/90'
                        : 'bg-white/55 border-white/65 border-t-white/95 border-l-white/95';

                const statusBadge =
                  row.status === 'paid' ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/12 text-emerald-700 text-[11px] font-semibold whitespace-nowrap">
                      <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>ຈ່າຍແລ້ວ</span>
                    </span>
                  ) : row.status === 'partial' ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 text-[11px] font-semibold whitespace-nowrap">
                      <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>
                        ຈ່າຍບາງສ່ວນ{overdueDays > 0 ? ` · ກາຍ ${overdueDays} ວັນ` : ''}
                      </span>
                    </span>
                  ) : isOverdue ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/12 text-red-700 text-[11px] font-semibold whitespace-nowrap">
                      <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>ກາຍ {overdueDays} ວັນ</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-zinc-900/5 text-zinc-600 text-[11px] font-medium whitespace-nowrap">
                      ລໍຖ້າ
                    </span>
                  );

                const showReceiptBtn = hasPaidActivity && onOpenRowReceipt;
                const showEditBtn = isAdminManager && onEditInstallment;
                const showDeleteBtn = isAdminManager && hasPaidActivity && onDeleteInstallmentPayment;
                const hasActionButtons = Boolean(showReceiptBtn || showEditBtn || showDeleteBtn);

                return (
                  <div
                    key={row.installmentNo}
                    className={`glass-card-hover rounded-2xl border p-3 sm:px-3.5 sm:py-3 shadow-[0_6px_16px_-10px_rgba(15,23,42,0.12),inset_0_1px_1px_rgba(255,255,255,0.85)] ${rowToneClass}`}
                  >
                    {/* Mobile Compact Card Layout */}
                    <div className="md:hidden space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-zinc-900/6 text-xs font-num tabular-nums font-bold text-zinc-900">
                            #{row.installmentNo}
                          </span>
                          <span className="text-xs font-num tabular-nums text-zinc-600">
                            {formatDateLao(row.dueDate)}
                          </span>
                        </div>
                        <span className="text-sm font-bold font-num tabular-nums text-zinc-900 whitespace-nowrap">
                          {formatCurrency(row.totalDue, cur)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-zinc-500 font-num tabular-nums">
                          ຕົ້ນ {formatCurrency(row.principalDue, cur)} ·{' '}
                          {rowDiscount > 0 ? (
                            <>
                              ດອກສຸດທິ{' '}
                              <span className="text-emerald-700 font-semibold">
                                {formatCurrency(row.interestDue, cur)}
                              </span>
                            </>
                          ) : (
                            <>
                              ດອກ{' '}
                              <span className="text-emerald-700 font-medium">
                                {formatCurrency(row.interestDue, cur)}
                              </span>
                            </>
                          )}
                        </span>
                        {statusBadge}
                      </div>

                      {rowDiscount > 0 && (
                        <div className="text-[11px] text-zinc-500 font-num tabular-nums">
                          ດອກເດີມ {formatCurrency(rowOrigInt, cur)} · ຫຼຸດ{' '}
                          <span className="text-emerald-700 font-semibold">
                            -{formatCurrency(rowDiscount, cur)}
                          </span>
                        </div>
                      )}

                      {((paidBase > 0 && row.status !== 'paid') || lateFee > 0) && (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-num tabular-nums pt-0.5">
                          {paidBase > 0 && row.status !== 'paid' && (
                            <span className="text-amber-800 font-medium">
                              ຈ່າຍແລ້ວ {formatCurrency(paidBase, cur)} · ຄ້າງ{' '}
                              {formatCurrency(remDue, cur)}
                            </span>
                          )}
                          {lateFee > 0 && (
                            <span className="text-red-700 font-semibold">
                              +ປັບໃໝ {formatCurrency(lateFee, cur)}
                            </span>
                          )}
                        </div>
                      )}

                      {hasPartialPayments &&
                        (row.status === 'partial' || row.partialPayments!.length > 1) && (
                          <div className="rounded-xl bg-white/60 border border-white/80 px-2.5 py-1.5 space-y-0.5 text-[11px] text-zinc-600 font-num tabular-nums">
                            {row.partialPayments!.map((pmt) => (
                              <div key={pmt.id} className="flex items-center justify-between gap-2">
                                <span>{formatDateLao(pmt.timestamp)}</span>
                                <span className="font-semibold text-emerald-700">
                                  +{formatCurrency(pmt.amount, cur)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                      {hasActionButtons && (
                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-200/50">
                          {showReceiptBtn && (
                            <button
                              type="button"
                              onClick={() => onOpenRowReceipt!(loan, row)}
                              className="btn-tactile flex-1 min-h-[44px] px-3 py-1.5 text-xs font-medium text-amber-900 bg-amber-500/12 hover:bg-amber-500/22 border border-amber-500/25 rounded-full inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <ReceiptText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>ໃບບິນ</span>
                            </button>
                          )}
                          {showEditBtn && (
                            <button
                              type="button"
                              onClick={() => onEditInstallment!(loan, row)}
                              className="btn-tactile flex-1 min-h-[44px] px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 rounded-full inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>ແກ້ໄຂ</span>
                            </button>
                          )}
                          {showDeleteBtn && (
                            <button
                              type="button"
                              onClick={() => onDeleteInstallmentPayment!(loan, row)}
                              className="btn-tactile flex-1 min-h-[44px] px-3 py-1.5 text-xs font-medium text-red-700 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 rounded-full inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>ລຶບ</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Desktop Airy Glass Row Layout */}
                    <div className="hidden md:grid md:grid-cols-12 gap-2 items-center text-xs sm:text-[13px]">
                      <div className="col-span-1 font-num tabular-nums font-bold text-zinc-900">
                        #{row.installmentNo}
                      </div>

                      <div className="col-span-2 font-num tabular-nums text-zinc-600 whitespace-nowrap">
                        {formatDateLao(row.dueDate)}
                      </div>

                      <div className="col-span-3 text-right font-num tabular-nums">
                        <div className="font-bold text-zinc-900">
                          {formatCurrency(row.totalDue, cur)}
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          ຕົ້ນ {formatCurrency(row.principalDue, cur)} ·{' '}
                          {rowDiscount > 0 ? (
                            <>
                              ດອກສຸດທິ{' '}
                              <span className="text-emerald-700 font-semibold">
                                {formatCurrency(row.interestDue, cur)}
                              </span>
                            </>
                          ) : (
                            <>
                              ດອກ{' '}
                              <span className="text-emerald-700">
                                {formatCurrency(row.interestDue, cur)}
                              </span>
                            </>
                          )}
                        </div>
                        {rowDiscount > 0 && (
                          <div className="text-[10px] text-zinc-500">
                            ເດີມ {formatCurrency(rowOrigInt, cur)} · ຫຼຸດ{' '}
                            <span className="text-emerald-700 font-semibold">
                              -{formatCurrency(rowDiscount, cur)}
                            </span>
                          </div>
                        )}
                        {paidBase > 0 && row.status !== 'paid' && (
                          <div className="text-[11px] text-amber-800 font-medium">
                            ຈ່າຍ {formatCurrency(paidBase, cur)} · ຄ້າງ {formatCurrency(remDue, cur)}
                          </div>
                        )}
                        {lateFee > 0 && (
                          <div className="text-[11px] text-red-700 font-medium">
                            +ປັບໃໝ {formatCurrency(lateFee, cur)}
                          </div>
                        )}
                      </div>

                      <div className={`${showManageColumn ? 'col-span-3' : 'col-span-6'} space-y-1`}>
                        <div>{statusBadge}</div>
                        {hasPartialPayments &&
                          (row.status === 'partial' || row.partialPayments!.length > 1) && (
                            <div className="space-y-0.5 text-[11px] text-zinc-500 font-num tabular-nums">
                              {row.partialPayments!.map((pmt) => (
                                <div key={pmt.id}>
                                  {formatDateLao(pmt.timestamp)}: +{formatCurrency(pmt.amount, cur)}
                                </div>
                              ))}
                            </div>
                          )}
                      </div>

                      {showManageColumn && (
                        <div className="col-span-3 flex flex-wrap items-center justify-end gap-1.5">
                          {showReceiptBtn && (
                            <button
                              type="button"
                              onClick={() => onOpenRowReceipt!(loan, row)}
                              title="ເບິ່ງໃບຮັບເງິນ"
                              aria-label="ເບິ່ງໃບຮັບເງິນ"
                              className="btn-tactile min-h-[44px] min-w-[44px] px-2.5 py-1.5 text-xs font-medium text-amber-900 bg-amber-500/12 hover:bg-amber-500/22 border border-amber-500/25 rounded-full inline-flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <ReceiptText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>ໃບບິນ</span>
                            </button>
                          )}
                          {showEditBtn && (
                            <button
                              type="button"
                              onClick={() => onEditInstallment!(loan, row)}
                              title="ແກ້ໄຂງວດຊຳລະ"
                              aria-label="ແກ້ໄຂງວດຊຳລະ"
                              className="btn-tactile min-h-[44px] min-w-[44px] px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 rounded-full inline-flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>ແກ້ໄຂ</span>
                            </button>
                          )}
                          {showDeleteBtn && (
                            <button
                              type="button"
                              onClick={() => onDeleteInstallmentPayment!(loan, row)}
                              title="ລຶບປະຫວັດການຊຳລະງວດນີ້"
                              aria-label="ລຶບປະຫວັດການຊຳລະງວດນີ້"
                              className="btn-tactile min-h-[44px] min-w-[44px] px-2.5 py-1.5 text-xs font-medium text-red-700 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 rounded-full inline-flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>ລຶບ</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        {loan.status !== 'closed' && (
          <div className="p-3.5 sm:p-4 border-t border-zinc-200/60 bg-white/75 backdrop-blur-md flex flex-col sm:flex-row gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onCollectPayment(loan);
              }}
              className="btn-tactile flex-1 min-h-[46px] px-5 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-sm font-medium rounded-full inline-flex items-center justify-center gap-2 cursor-pointer shadow-md"
            >
              <Banknote className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
              <span>ຮັບຊຳລະງວດຖັດໄປ</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onEarlyPayoff(loan);
              }}
              className="btn-tactile flex-1 min-h-[46px] px-5 py-2.5 bg-amber-500/12 hover:bg-amber-500/22 text-amber-900 border border-amber-500/25 text-sm font-medium rounded-full inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>ຊຳລະປິດບັນຊີກ່ອນກຳນົດ</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
