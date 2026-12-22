import {
  ArrowRight,
  Banknote,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FileSpreadsheet,
  History,
  Landmark,
  Layers,
  Pencil,
  Printer,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { InstallmentRow, LoanContract, StaffOfficer } from '../types/loan';
import {
  calculateEffectiveInterestRatePct,
  calculateInstallmentLateFee,
  COLLATERAL_LABELS,
  computeScheduleRunningBalances,
  CURRENCY_CONFIG,
  daysBetweenIso,
  extractLoanPaymentBatches,
  formatCurrency,
  formatDateLao,
  formatDateTimeLao,
  getContractAddressDisplay,
  getContractPhoneDisplay,
  getFrequencyShortLabel,
  getLoanInterestSummary,
  getLoanRemainingTotals,
  getNextUnpaidInstallment,
  getRateBasisDisplayText,
  getRemainingPrincipal,
  getRowPaidBaseTotal,
  getRowRemainingDue,
  getTodayIso,
  hasContractCollateral,
  hasContractCreditAnalysis,
  resolveCurrency,
} from '../utils/loanMath';
import { drawCustomerPhotoOnCanvas, loadImageFromSrc } from '../utils/imageCompression';
import { exportScheduleToExcel } from '../utils/scheduleExport';
import { ChampaLogo, drawChampaLogoOnCanvas, loadChampaLogoImage } from './ChampaLogo';
import { CustomerAvatar } from './CustomerAvatar';
import { PhotoLightboxModal } from './PhotoLightboxModal';
import { StatusText } from './StatusText';
import { TactileIconBadge } from './TactileIconBadge';

interface LoanDetailDrawerProps {
  loan: LoanContract | null;
  currentOfficer: StaffOfficer;
  canManage?: boolean;
  onClose: () => void;
  onCollectPayment: (loan: LoanContract) => void;
  onBulkPayment?: (loan: LoanContract) => void;
  onEarlyPayoff: (loan: LoanContract) => void;
  onRolloverLoan?: (loan: LoanContract) => void;
  onInspectLoanByDocKey?: (docKey: string) => void;
  onPrintContract: (loan: LoanContract) => void;
  onEditLoan?: (loan: LoanContract) => void;
  onDeleteLoan?: (loan: LoanContract) => void;
  onEditInstallment?: (loan: LoanContract, row: InstallmentRow) => void;
  onDeleteInstallmentPayment?: (loan: LoanContract, row: InstallmentRow) => void;
  onOpenRowReceipt?: (loan: LoanContract, row: InstallmentRow) => void;
  onOpenBatchReceipt?: (loan: LoanContract, receiptNo: string) => void;
  onRevertPaymentBatch?: (
    loan: LoanContract,
    receiptNo: string,
    label: string,
    amount: number
  ) => void;
}

export function LoanDetailDrawer({
  loan,
  currentOfficer,
  canManage,
  onClose,
  onCollectPayment,
  onBulkPayment,
  onEarlyPayoff,
  onRolloverLoan,
  onInspectLoanByDocKey,
  onPrintContract,
  onEditLoan,
  onDeleteLoan,
  onEditInstallment,
  onDeleteInstallmentPayment,
  onOpenRowReceipt,
  onOpenBatchReceipt,
  onRevertPaymentBatch,
}: LoanDetailDrawerProps) {
  const [savedPng, setSavedPng] = useState(false);
  const [includePhotoInPng, setIncludePhotoInPng] = useState(true);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'schedule' | 'history'>('schedule');
  const [expandedHistoryRound, setExpandedHistoryRound] = useState<number | null>(null);

  const loanKey = loan?.internalId || loan?.id || '';
  useEffect(() => {
    setDrawerTab('schedule');
    setExpandedHistoryRound(null);
  }, [loanKey]);

  if (!loan) return null;

  const cur = resolveCurrency(loan.currency);
  const isAdminManager = canManage ?? currentOfficer.roleCode === 'manager';
  const showManageColumn = isAdminManager || Boolean(onOpenRowReceipt);
  const todayIso = getTodayIso();
  const next = getNextUnpaidInstallment(loan);
  const daysDelta = next ? daysBetweenIso(todayIso, next.dueDate) : undefined;
  const remPrincipal = getRemainingPrincipal(loan);
  const remainingTotals = getLoanRemainingTotals(loan);
  const scheduleBalances = computeScheduleRunningBalances(loan.schedule);
  const paymentBatches = extractLoanPaymentBatches(loan);
  const unpaidInstallmentsCount = loan.schedule.filter(
    (r) => r.status !== 'paid' && getRowRemainingDue(r) > 0
  ).length;
  const paidCount = loan.schedule.filter((r) => r.status === 'paid').length;
  const progressPct = Math.round((paidCount / Math.max(1, loan.termCount)) * 100);
  const frequencyShortLabel = getFrequencyShortLabel(
    loan.frequency,
    loan.customIntervalDays,
    loan.firstInstallmentDays
  );
  const rateDisplayText = getRateBasisDisplayText(loan.monthlyInterestRate, loan.interestRateBasis);
  const interestSummary = getLoanInterestSummary(loan);
  const effectiveInterestPct = calculateEffectiveInterestRatePct(
    loan.principalAmount,
    interestSummary.netTotalInterest
  );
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
    const [logoImg, customerPhotoImg] = await Promise.all([
      loadChampaLogoImage(),
      includePhotoInPng && loan.customerPhoto
        ? loadImageFromSrc(loan.customerPhoto)
        : Promise.resolve(null),
    ]);

    const canvas = document.createElement('canvas');
    const width = 1280;
    const pad = 36;
    const cardW = width - pad * 2;
    const headerCardH = hasInterestDiscount ? 248 : 224;
    const colHeaderH = 48;
    const rowGap = 10;
    const footerH = 74;

    const rowLayouts = loan.schedule.map((row, idx) => {
      const bal = scheduleBalances[idx] ?? {
        remainingPrincipalAfter: 0,
        remainingInterestAfter: 0,
        remainingTotalAfter: 0,
      };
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
              (p) =>
                `${formatDateLao(p.timestamp)}: +${formatCurrency(p.amount, cur)}${
                  (p.lateFeeDiscountApplied ?? 0) > 0
                    ? ` (ຫຼຸດປັບໃໝ -${formatCurrency(p.lateFeeDiscountApplied!, cur)})`
                    : ''
                }`
            )
          : [];
      const hasPartialSummary = row.status === 'partial' || (paidBase > 0 && remDue > 0);
      const rowOrigInt = row.originalInterestDue ?? row.interestDue;
      const rowDiscount =
        row.interestDiscountAmount ?? Math.max(0, rowOrigInt - row.interestDue);
      const rowLateFeePaid = row.lateFeePaid ?? 0;
      const rowLateFeeDiscount = row.lateFeeDiscountAmount ?? 0;
      const hasFeeSubline =
        lateFee > 0 || rowLateFeePaid > 0 || rowLateFeeDiscount > 0;
      const extraLines = Math.max(
        (hasPartialSummary ? 1 : 0) + historyLines.length + (hasFeeSubline ? 1 : 0),
        (rowDiscount > 0 ? 1 : 0) + (hasFeeSubline ? 1 : 0)
      );
      const height = 66 + extraLines * 22;
      return {
        row,
        bal,
        overdueDays,
        lateFee,
        rowLateFeePaid,
        rowLateFeeDiscount,
        hasFeeSubline,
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

    // Soft Pastel Gradient Backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, '#E0F2FE');
    bgGrad.addColorStop(0.35, '#FEF9C3');
    bgGrad.addColorStop(0.7, '#FFEDD5');
    bgGrad.addColorStop(1, '#FCE7F3');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    const blob1 = ctx.createRadialGradient(160, 120, 20, 160, 120, 320);
    blob1.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
    blob1.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = blob1;
    ctx.fillRect(0, 0, width, height);

    const blob2 = ctx.createRadialGradient(width - 140, height - 160, 20, width - 140, height - 160, 340);
    blob2.addColorStop(0, 'rgba(244, 114, 182, 0.12)');
    blob2.addColorStop(1, 'rgba(244, 114, 182, 0)');
    ctx.fillStyle = blob2;
    ctx.fillRect(0, 0, width, height);

    // Header Card
    ctx.save();
    ctx.shadowColor = 'rgba(24, 24, 27, 0.08)';
    ctx.shadowBlur = 26;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
    ctx.beginPath();
    ctx.roundRect(pad, pad, cardW, headerCardH, 24);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(pad, pad, cardW, headerCardH, 24);
    ctx.stroke();

    // Real App Logo on Top-Left (no staff/user names)
    drawChampaLogoOnCanvas(ctx, logoImg, pad + 26, pad + 24, 72);

    if (customerPhotoImg) {
      drawCustomerPhotoOnCanvas(ctx, customerPhotoImg, pad + cardW - 122, pad + 20, 96, 20);
    }

    const textStartX = pad + 118;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#B45309';
    ctx.font = 'bold 19px Phetsarath, sans-serif';
    ctx.fillText('ຈຳປາ ລາຍວັນ (CHAMPA LAIYVAN) · ຕາຕະລາງຜ່ອນຊຳລະ', textStartX, pad + 48);

    ctx.fillStyle = '#18181B';
    ctx.font = 'bold 30px Phetsarath, sans-serif';
    ctx.fillText(loan.customerName, textStartX, pad + 88);

    ctx.fillStyle = '#4B5563';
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
    ctx.font = 'bold 18px Phetsarath, sans-serif';
    ctx.fillText(
      `ວົງເງິນກູ້: ${formatCurrency(loan.principalAmount, cur)}   ·   ຄ້າງຕົ້ນ: ${formatCurrency(remainingTotals.remainingPrincipal, cur)}   ·   ຄ້າງດອກ: ${formatCurrency(remainingTotals.remainingInterest, cur)}   ·   ລວມຄ້າງ: ${formatCurrency(remainingTotals.remainingTotal, cur)}   ·   ຄືບໜ້າ: ${paidCount}/${loan.termCount} ງວດ (${progressPct}%)`,
      pad + 26,
      pad + 168
    );

    ctx.fillStyle = '#4B5563';
    ctx.font = '16px Phetsarath, sans-serif';
    ctx.fillText(
      `ດອກເບ້ຍ: ${rateDisplayText} (${loan.interestMethod === 'flat' ? 'ຄົງທີ່' : 'ຫຼຸດຕົ້ນຫຼຸດດອກ'})   ·   ດອກເບ້ຍລວມ: ${formatCurrency(interestSummary.netTotalInterest, cur)} (ທຽບເທົ່າ ${effectiveInterestPct}%)   ·   ${frequencyShortLabel}   ·   ເລີ່ມ: ${formatDateLao(loan.startDate)}`,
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

    // Column Headers (Full CP08 columns across 1280px width — balanced for Date & Total emphasis)
    const colX = {
      no: pad + 18,
      due: pad + 72,
      principal: pad + 318,
      interest: pad + 440,
      total: pad + 610,
      remPrincipal: pad + 748,
      remInterest: pad + 868,
      remTotal: pad + 992,
      status: pad + 1016,
    };
    const colHeaderTop = pad + headerCardH + 22;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.80)';
    ctx.beginPath();
    ctx.roundRect(pad, colHeaderTop, cardW, colHeaderH, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(pad, colHeaderTop, cardW, colHeaderH, 14);
    ctx.stroke();

    const colHeaderY = colHeaderTop + 30;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#6B7280';
    ctx.font = 'bold 13px Phetsarath, sans-serif';
    ctx.fillText('ງວດ', colX.no, colHeaderY);

    ctx.fillStyle = '#18181B';
    ctx.font = 'bold 16px Phetsarath, sans-serif';
    ctx.fillText('ວັນທີຈ່າຍ', colX.due, colHeaderY);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#6B7280';
    ctx.font = '600 13px Phetsarath, sans-serif';
    ctx.fillText('ຕົ້ນທຶນ', colX.principal, colHeaderY);
    ctx.fillText('ດອກເບ້ຍ', colX.interest, colHeaderY);

    ctx.fillStyle = '#18181B';
    ctx.font = 'bold 16px Phetsarath, sans-serif';
    ctx.fillText('ລວມຈ່າຍ', colX.total, colHeaderY);

    ctx.fillStyle = '#6B7280';
    ctx.font = '600 13px Phetsarath, sans-serif';
    ctx.fillText('ຄ້າງຕົ້ນ', colX.remPrincipal, colHeaderY);
    ctx.fillText('ຄ້າງດອກ', colX.remInterest, colHeaderY);
    ctx.fillText('ລວມຄ້າງ', colX.remTotal, colHeaderY);

    ctx.textAlign = 'left';
    ctx.fillText('ສະຖານະ', colX.status, colHeaderY);

    // Airy Row Cards
    let y = colHeaderTop + colHeaderH + 8;
    rowLayouts.forEach(
      ({ row, bal, overdueDays, lateFee, rowLateFeePaid, rowLateFeeDiscount, hasFeeSubline, paidBase, remDue, rowOrigInt, rowDiscount, historyLines, hasPartialSummary, height: rHeight }) => {
        const isPaid = row.status === 'paid';
        const isPartial = row.status === 'partial';
        const isOverdue = !isPaid && (row.status === 'overdue' || overdueDays > 0);

        ctx.save();
        ctx.shadowColor = 'rgba(24, 24, 27, 0.04)';
        ctx.shadowBlur = 12;
        ctx.shadowOffsetY = 4;
        ctx.fillStyle = isPaid
          ? '#ECFDF5'
          : isPartial
            ? '#FFFBEB'
            : isOverdue
              ? '#FEF2F2'
              : 'rgba(255, 255, 255, 0.90)';
        ctx.beginPath();
        ctx.roundRect(pad, y, cardW, rHeight, 16);
        ctx.fill();
        ctx.restore();

        ctx.strokeStyle = isPaid
          ? '#A7F3D0'
          : isPartial
            ? '#FDE68A'
            : isOverdue
              ? '#FECACA'
              : '#E4E4E7';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(pad, y, cardW, rHeight, 16);
        ctx.stroke();

        const textY = y + 39;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#52525B';
        ctx.font = 'bold 14px monospace';
        ctx.fillText(`#${row.installmentNo}`, colX.no, textY);

        // Emphasized Due Date column
        ctx.fillStyle = '#18181B';
        ctx.font = 'bold 17px Phetsarath, sans-serif';
        ctx.fillText(formatDateLao(row.dueDate), colX.due, textY);

        // Softened secondary columns: principal & interest
        ctx.textAlign = 'right';
        ctx.fillStyle = '#6B7280';
        ctx.font = '13px Phetsarath, sans-serif';
        ctx.fillText(formatCurrency(row.principalDue, cur), colX.principal, textY);

        ctx.fillStyle = '#059669';
        ctx.fillText(formatCurrency(row.interestDue, cur), colX.interest, textY);
        if (rowDiscount > 0) {
          ctx.fillStyle = '#6B7280';
          ctx.font = '11px Phetsarath, sans-serif';
          ctx.fillText(
            `ເດີມ ${formatCurrency(rowOrigInt, cur)} (ຫຼຸດ -${formatCurrency(rowDiscount, cur)})`,
            colX.interest,
            textY + 20
          );
        }

        // Most prominent Total Due pill highlight
        const totalText = formatCurrency(row.totalDue, cur);
        ctx.font = 'bold 19px Phetsarath, sans-serif';
        const totalTextW = ctx.measureText(totalText).width;
        const pillPadX = 12;
        const pillW = Math.min(158, Math.max(106, totalTextW + pillPadX * 2));
        const pillH = 34;
        const pillX = colX.total - pillW + 8;
        const pillY = textY - 24;

        ctx.fillStyle = isPaid
          ? '#D1FAE5'
          : isPartial
            ? '#FEF3C7'
            : isOverdue
              ? '#FEE2E2'
              : '#F1F5F9';
        ctx.beginPath();
        ctx.roundRect(pillX, pillY, pillW, pillH, 10);
        ctx.fill();
        ctx.strokeStyle = isPaid
          ? '#6EE7B7'
          : isPartial
            ? '#FCD34D'
            : isOverdue
              ? '#FCA5A5'
              : '#CBD5E1';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.roundRect(pillX, pillY, pillW, pillH, 10);
        ctx.stroke();

        ctx.fillStyle = isPaid
          ? '#065F46'
          : isPartial
            ? '#92400E'
            : isOverdue || lateFee > 0
              ? '#991B1B'
              : '#0F172A';
        ctx.fillText(totalText, colX.total - 4, textY);

        // Softened secondary balance columns
        ctx.fillStyle = '#6B7280';
        ctx.font = '13px Phetsarath, sans-serif';
        ctx.fillText(formatCurrency(bal.remainingPrincipalAfter, cur), colX.remPrincipal, textY);

        ctx.fillStyle = '#059669';
        ctx.fillText(formatCurrency(bal.remainingInterestAfter, cur), colX.remInterest, textY);

        ctx.fillStyle = '#92400E';
        ctx.font = '600 13px Phetsarath, sans-serif';
        ctx.fillText(formatCurrency(bal.remainingTotalAfter, cur), colX.remTotal, textY);

        ctx.textAlign = 'left';
        if (isPaid) {
          ctx.fillStyle = '#047857';
          ctx.font = 'bold 15px Phetsarath, sans-serif';
          ctx.fillText('ຈ່າຍແລ້ວ', colX.status, textY);
        } else if (isPartial) {
          ctx.fillStyle = overdueDays > 0 ? '#DC2626' : '#B45309';
          ctx.font = 'bold 15px Phetsarath, sans-serif';
          ctx.fillText(
            overdueDays > 0 ? `ບາງສ່ວນ (ກາຍ ${overdueDays}ວ)` : 'ຈ່າຍບາງສ່ວນ',
            colX.status,
            textY
          );
        } else if (isOverdue) {
          ctx.fillStyle = '#DC2626';
          ctx.font = 'bold 15px Phetsarath, sans-serif';
          ctx.fillText(`ກາຍ ${overdueDays} ວັນ`, colX.status, textY);
        } else {
          ctx.fillStyle = '#6B7280';
          ctx.font = '15px Phetsarath, sans-serif';
          ctx.fillText('ລໍຖ້າ', colX.status, textY);
        }

        let subY = textY + 21;
        if (hasFeeSubline) {
          ctx.textAlign = 'right';
          ctx.font = '13px Phetsarath, sans-serif';
          if (lateFee > 0) {
            ctx.fillStyle = '#DC2626';
            const suffix =
              rowLateFeeDiscount > 0
                ? ` (ຫຼຸດ -${formatCurrency(rowLateFeeDiscount, cur)})`
                : '';
            ctx.fillText(`+ປັບ ${formatCurrency(lateFee, cur)}${suffix}`, colX.total, subY);
          } else if (rowLateFeePaid > 0) {
            ctx.fillStyle = '#DC2626';
            const suffix =
              rowLateFeeDiscount > 0
                ? ` (ຫຼຸດ -${formatCurrency(rowLateFeeDiscount, cur)})`
                : '';
            ctx.fillText(`+ປັບ ${formatCurrency(rowLateFeePaid, cur)}${suffix}`, colX.total, subY);
          } else if (rowLateFeeDiscount > 0) {
            ctx.fillStyle = '#047857';
            ctx.fillText(`ຫຼຸດປັບ -${formatCurrency(rowLateFeeDiscount, cur)}`, colX.total, subY);
          }
        }
        ctx.textAlign = 'left';
        if (hasPartialSummary) {
          ctx.fillStyle = '#4B5563';
          ctx.font = '13px Phetsarath, sans-serif';
          ctx.fillText(
            `ຈ່າຍ ${formatCurrency(paidBase, cur)} · ຄ້າງ ${formatCurrency(remDue, cur)}`,
            colX.status,
            subY
          );
          subY += 21;
        } else if (hasFeeSubline) {
          subY += 21;
        }
        for (const hLine of historyLines) {
          ctx.fillStyle = '#6B7280';
          ctx.font = '12px Phetsarath, sans-serif';
          ctx.fillText(hLine, colX.status, subY);
          subY += 20;
        }

        y += rHeight + rowGap;
      }
    );

    // Footer summary
    ctx.strokeStyle = '#D4D4D8';
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(pad, y + 14);
    ctx.lineTo(width - pad, y + 14);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#4B5563';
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
    <>
    <div
      className="fixed inset-0 z-40 flex items-center sm:items-stretch justify-center sm:justify-end bg-zinc-900/40 backdrop-blur-sm p-2 sm:p-0"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-loan-title"
    >
      <div className="w-[96vw] sm:w-full max-w-4xl bg-white/88 backdrop-blur-2xl max-h-[92vh] sm:max-h-none sm:h-full flex flex-col rounded-3xl sm:rounded-none border border-white/90 sm:border-0 sm:border-l sm:border-white/90 shadow-2xl overflow-hidden">
        {/* Clean Frosted Header */}
        <div className="p-4 sm:px-6 sm:py-5 bg-white/75 backdrop-blur-md border-b border-zinc-200/70 space-y-3 shrink-0">
          {/* Top Row: Customer Photo or App Logo + Customer Name + Close Button */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              {loan.customerPhoto ? (
                <CustomerAvatar
                  src={loan.customerPhoto}
                  name={loan.customerName}
                  size="lg"
                  onClick={() => setLightboxOpen(true)}
                  className="mt-0.5"
                />
              ) : (
                <ChampaLogo size={42} className="mt-0.5 shrink-0" />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <h2
                    id="drawer-loan-title"
                    className="text-lg sm:text-xl font-bold text-[#18181B] leading-snug break-words"
                  >
                    {loan.customerName}
                  </h2>
                  <span className="text-xs font-num font-semibold text-[#B45309] whitespace-nowrap shrink-0">
                    · {loan.id}
                  </span>
                  {((loan.rolloverRound ?? 1) > 1 || (loan.renewHistory?.length ?? 0) > 0) && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100/90 text-[#B45309] border border-amber-300/80 whitespace-nowrap font-num">
                      ຮອບທີ {loan.rolloverRound ?? (loan.renewHistory?.length ?? 0) + 1}
                    </span>
                  )}
                  <span className="text-xs font-semibold text-[#4B5563] whitespace-nowrap shrink-0">
                    · {CURRENCY_CONFIG[cur].label} · {frequencyShortLabel}
                  </span>
                </div>

                {/* Metadata Row: Only filled Address/Phone + Status */}
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-[13px] text-[#4B5563]">
                  {addressDisplay && (
                    <>
                      <span className="break-words">{addressDisplay}</span>
                      <span className="text-zinc-300" aria-hidden="true">·</span>
                    </>
                  )}
                  {phoneDisplay && (
                    <>
                      <span className="font-num font-medium text-[#18181B] whitespace-nowrap shrink-0">
                        {phoneDisplay}
                      </span>
                      <span className="text-zinc-300" aria-hidden="true">·</span>
                    </>
                  )}
                  <span className="whitespace-nowrap shrink-0">
                    <StatusText
                      status={loan.status}
                      daysDelta={daysDelta}
                      compact
                      isRolledOver={loan.isRolledOver}
                    />
                  </span>
                  {loan.renewedFromContractId && (
                    <button
                      type="button"
                      onClick={() => {
                        if (loan.renewedFromInternalId && onInspectLoanByDocKey) {
                          onInspectLoanByDocKey(loan.renewedFromInternalId);
                        }
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50/90 text-[#B45309] border border-amber-200/80 whitespace-nowrap ${
                        loan.renewedFromInternalId && onInspectLoanByDocKey
                          ? 'hover:bg-amber-100 cursor-pointer'
                          : 'cursor-default'
                      }`}
                    >
                      <History className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>ຕໍ່ຈາກ {loan.renewedFromContractId}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="ປິດລາຍລະອຽດ"
              className="btn-tactile min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-white/80 border border-white/90 text-[#4B5563] hover:text-[#18181B] hover:bg-white cursor-pointer shrink-0 shadow-xs"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          {/* Dedicated Action Toolbar Row */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {isAdminManager && onEditLoan && (
              <button
                type="button"
                onClick={() => onEditLoan(loan)}
                className="btn-tactile min-h-[44px] px-3.5 py-2 bg-sky-50/90 hover:bg-sky-100/90 text-[#0369A1] border border-sky-200/80 text-xs sm:text-[13px] font-medium rounded-full inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>ແກ້ໄຂ</span>
              </button>
            )}
            {isAdminManager && onDeleteLoan && (
              <button
                type="button"
                onClick={() => onDeleteLoan(loan)}
                className="btn-tactile min-h-[44px] px-3.5 py-2 bg-red-50/90 hover:bg-red-100/90 text-[#DC2626] border border-red-200/80 text-xs sm:text-[13px] font-medium rounded-full inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>ລຶບ</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onPrintContract(loan)}
              className="btn-tactile min-h-[44px] px-3.5 py-2 bg-white/85 hover:bg-white text-[#18181B] border border-white/90 text-xs sm:text-[13px] font-medium rounded-full inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer shadow-xs"
            >
              <Printer className="w-3.5 h-3.5 text-[#4B5563] shrink-0" aria-hidden="true" />
              <span>ພິມສັນຍາ</span>
            </button>
            {onRolloverLoan && !loan.isRolledOver && (
              <button
                type="button"
                onClick={() => onRolloverLoan(loan)}
                className="btn-tactile min-h-[44px] px-3.5 py-2 bg-amber-50/95 hover:bg-amber-100 text-[#B45309] border border-amber-300/80 text-xs sm:text-[13px] font-semibold rounded-full inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer shadow-xs"
              >
                <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>ອ່ວຍບັນຊີ / ເປີດໃໝ່</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportSchedulePng}
              className="btn-tactile min-h-[44px] px-3.5 py-2 bg-amber-50/90 hover:bg-amber-100/90 text-[#B45309] border border-amber-200/80 text-xs sm:text-[13px] font-medium rounded-full inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {savedPng ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#047857] shrink-0" aria-hidden="true" />
                  <span>ບັນທຶກຮູບ PNG ແລ້ວ</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5 text-[#B45309] shrink-0" aria-hidden="true" />
                  <span>ບັນທຶກຮູບ PNG</span>
                </>
              )}
            </button>
            {loan.customerPhoto && (
              <label className="min-h-[44px] px-3 py-2 bg-white/80 border border-white/90 rounded-full inline-flex items-center gap-1.5 text-xs font-medium text-[#4B5563] cursor-pointer select-none whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={includePhotoInPng}
                  onChange={(e) => setIncludePhotoInPng(e.target.checked)}
                  className="w-3.5 h-3.5 accent-[#D97706] rounded cursor-pointer"
                />
                <span>ໃສ່ຮູບໃນ PNG</span>
              </label>
            )}
          </div>

          {/* Tab Switcher: Current Schedule vs Renew History */}
          <div className="flex items-center gap-1.5 pt-1 overflow-x-auto">
            <button
              type="button"
              onClick={() => setDrawerTab('schedule')}
              className={`min-h-[40px] px-4 py-1.5 text-xs sm:text-[13px] font-semibold rounded-full inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-all ${
                drawerTab === 'schedule'
                  ? 'bg-[#18181B] text-white shadow-xs'
                  : 'bg-white/75 text-[#4B5563] hover:text-[#18181B] border border-zinc-200/80'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>ຕາຕະລາງຜ່ອນຊຳລະ</span>
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab('history')}
              className={`min-h-[40px] px-4 py-1.5 text-xs sm:text-[13px] font-semibold rounded-full inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-all ${
                drawerTab === 'history'
                  ? 'bg-[#18181B] text-white shadow-xs'
                  : 'bg-white/75 text-[#4B5563] hover:text-[#18181B] border border-zinc-200/80'
              }`}
            >
              <History className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>ປະຫວັດຮອບກ່ອນໜ້າ (Renew History)</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-num font-bold ${
                  drawerTab === 'history'
                    ? 'bg-amber-400 text-[#18181B]'
                    : 'bg-amber-100 text-[#B45309]'
                }`}
              >
                {loan.renewHistory?.length ?? 0}
              </span>
            </button>
          </div>
        </div>

        {/* Unified Smooth Vertical Scroll Content: Summary Cards + Schedule Card / Renew History */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5">
          {loan.isRolledOver && loan.renewedToContractId && (
            <div className="rounded-2xl bg-amber-50/95 border border-amber-300/80 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <RefreshCw className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="text-xs sm:text-[13px] text-[#78350F] leading-relaxed">
                  <div className="font-bold">
                    ສັນຍານີ້ຖືກອ່ວຍບັນຊີໄປຮອບໃໝ່ແລ້ວ ({loan.renewedToContractId})
                  </div>
                  <div className="text-[#92400E]">
                    {loan.rolloverMode === 'carry_forward'
                      ? 'ຮູບແບບ: ຍົກຕົ້ນທຶນຄົງຄ້າງໄປຮອບໃໝ່ (ບໍ່ນັບຊ້ຳໃນຍອດເງິນທຶນ)'
                      : 'ຮູບແບບ: ປິດບັນຊີຮອບເກົ່າ & ເປີດສັນຍາໃໝ່'}
                    {loan.rolledOverAt ? ` · ${formatDateTimeLao(loan.rolledOverAt)}` : ''}
                  </div>
                </div>
              </div>
              {loan.renewedToInternalId && onInspectLoanByDocKey && (
                <button
                  type="button"
                  onClick={() => onInspectLoanByDocKey(loan.renewedToInternalId!)}
                  className="btn-tactile min-h-[40px] px-4 py-2 bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-semibold rounded-full inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
                >
                  <span>ເບິ່ງສັນຍາໃໝ່ {loan.renewedToContractId}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          {drawerTab === 'history' ? (
            <div className="space-y-4">
              {!loan.renewHistory || loan.renewHistory.length === 0 ? (
                <div className="glass-surface rounded-3xl p-8 text-center space-y-2">
                  <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-50 border border-amber-200/80 flex items-center justify-center">
                    <History className="w-6 h-6 text-[#B45309]" aria-hidden="true" />
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-[#18181B]">
                    ຍັງບໍ່ມີປະຫວັດຮອບກ່ອນໜ້າ
                  </h3>
                  <p className="text-xs sm:text-[13px] text-[#4B5563] max-w-md mx-auto">
                    ເມື່ອມີການອ່ວຍບັນຊີ ຫຼື ຕໍ່ສັນຍາໃໝ່ ປະຫວັດການຊຳລະ ແລະ ຕາຕະລາງງວດຂອງຮອບເກົ່າຈະຖືກບັນທຶກໄວ້ຢູ່ບ່ອນນີ້ໂດຍບໍ່ລຶບ.
                  </p>
                  {onRolloverLoan && !loan.isRolledOver && (
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => onRolloverLoan(loan)}
                        className="btn-tactile min-h-[42px] px-4 py-2 bg-amber-50 hover:bg-amber-100 text-[#B45309] border border-amber-300/80 text-xs font-semibold rounded-full inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>ອ່ວຍບັນຊີ / ເປີດໃໝ່</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                [...loan.renewHistory]
                  .sort((a, b) => b.roundNumber - a.roundNumber)
                  .map((h) => {
                    const isExpanded = expandedHistoryRound === h.roundNumber;
                    const modeLabel =
                      h.mode === 'carry_forward'
                        ? 'ຮັບຍອດຕົ້ນທຶນຄົງຄ້າງມາຕໍ່'
                        : 'ປິດຮອບເກົ່າ & ເປີດສັນຍາໃໝ່';
                    return (
                      <div
                        key={`${h.previousInternalId || h.previousContractId}-${h.roundNumber}`}
                        className="glass-surface rounded-3xl overflow-hidden border border-white/90"
                      >
                        <div className="p-4 sm:p-5 bg-white/60 border-b border-zinc-200/70 space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#18181B] text-white font-num">
                                  ຮອບທີ {h.roundNumber}
                                </span>
                                <span className="text-sm font-bold text-[#18181B] font-num">
                                  {h.previousContractId}
                                </span>
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-[#B45309] border border-amber-200/80">
                                  {modeLabel}
                                </span>
                              </div>
                              <div className="text-xs text-[#4B5563]">
                                ໄລຍະສັນຍາ: {formatDateLao(h.startDate)}
                                {h.closedDate ? ` – ${formatDateLao(h.closedDate)}` : ''}
                                {' · '}
                                ອ່ວຍບັນຊີວັນທີ {formatDateTimeLao(h.renewedAt)}
                              </div>
                            </div>

                            {h.previousInternalId && onInspectLoanByDocKey && (
                              <button
                                type="button"
                                onClick={() => onInspectLoanByDocKey(h.previousInternalId!)}
                                className="btn-tactile min-h-[36px] px-3 py-1 text-xs font-semibold text-[#0369A1] bg-sky-50/90 hover:bg-sky-100 border border-sky-200/80 rounded-full inline-flex items-center gap-1 cursor-pointer"
                              >
                                <span>ເປີດສັນຍາເກົ່າ</span>
                                <ArrowRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                            <div className="rounded-xl bg-white/75 border border-white/90 p-2.5">
                              <div className="text-[10px] text-[#6B7280]">ວົງເງິນຮອບເກົ່າ</div>
                              <div className="font-num font-bold text-[#18181B] mt-0.5">
                                {formatCurrency(h.originalPrincipal, cur)}
                              </div>
                            </div>
                            <div className="rounded-xl bg-emerald-50/75 border border-emerald-200/70 p-2.5">
                              <div className="text-[10px] text-[#047857]">ຕົ້ນທຶນຮັບແລ້ວ</div>
                              <div className="font-num font-bold text-[#047857] mt-0.5">
                                {formatCurrency(h.totalPrincipalPaid, cur)}
                              </div>
                            </div>
                            <div className="rounded-xl bg-emerald-50/75 border border-emerald-200/70 p-2.5">
                              <div className="text-[10px] text-[#047857]">ດອກເບ້ຍ / ປັບໃໝຮັບແລ້ວ</div>
                              <div className="font-num font-bold text-[#047857] mt-0.5">
                                {formatCurrency(h.totalInterestPaid, cur)}
                                {h.totalLateFeePaid > 0
                                  ? ` / ${formatCurrency(h.totalLateFeePaid, cur)}`
                                  : ''}
                              </div>
                            </div>
                            <div className="rounded-xl bg-amber-50/85 border border-amber-200/80 p-2.5">
                              <div className="text-[10px] text-[#B45309]">
                                {h.mode === 'carry_forward' ? 'ຍົກຕົ້ນທຶນມາຕໍ່' : 'ຕົ້ນທຶນປິດຮອບ'}
                              </div>
                              <div className="font-num font-bold text-[#B45309] mt-0.5">
                                {formatCurrency(h.carriedPrincipal, cur)}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#4B5563] font-num">
                            <span>ເຕີມເງິນໃໝ່ (Top-up): {formatCurrency(h.topUpAmount, cur)}</span>
                            <span>ວົງເງິນຮອບໃໝ່: {formatCurrency(h.newPrincipalAmount, cur)}</span>
                            <span>ຈຳນວນງວດຮອບເກົ່າ: {h.termCount} ງວດ</span>
                          </div>

                          {h.note && (
                            <div className="text-xs text-[#374151] bg-white/70 border border-zinc-200/70 rounded-xl px-3 py-2">
                              <span className="font-semibold text-[#18181B]">ໝາຍເຫດ:</span> {h.note}
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              setExpandedHistoryRound(isExpanded ? null : h.roundNumber)
                            }
                            className="btn-tactile min-h-[38px] px-3.5 py-1.5 bg-white/85 hover:bg-white border border-zinc-200/80 rounded-full text-xs font-semibold text-[#18181B] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5 text-[#B45309]" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5 text-[#B45309]" aria-hidden="true" />
                            )}
                            <span>
                              {isExpanded
                                ? 'ເຊື່ອງຕາຕະລາງ ແລະ ປະຫວັດຮັບເງິນຮອບເກົ່າ'
                                : `ເບິ່ງຕາຕະລາງ & ປະຫວັດຮັບເງິນຮອບເກົ່າ (${h.previousSchedule.length} ງວດ)`}
                            </span>
                          </button>
                        </div>

                        {isExpanded && (
                          <div className="p-3 sm:p-4 overflow-x-auto bg-white/40">
                            <table className="w-full text-xs border-collapse min-w-[600px]">
                              <thead>
                                <tr className="text-left text-[#4B5563] border-b border-zinc-200/80">
                                  <th className="py-2 px-2 font-semibold">ງວດ</th>
                                  <th className="py-2 px-2 font-semibold">ກຳນົດຈ່າຍ</th>
                                  <th className="py-2 px-2 font-semibold text-right">ຕົ້ນທຶນ</th>
                                  <th className="py-2 px-2 font-semibold text-right">ດອກເບ້ຍ</th>
                                  <th className="py-2 px-2 font-semibold text-right">ຮັບແລ້ວ</th>
                                  <th className="py-2 px-2 font-semibold">ສະຖານະ / ໃບບິນ</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-zinc-200/60">
                                {h.previousSchedule.map((row) => {
                                  const rowPaid =
                                    (row.paidPrincipal ?? 0) +
                                    (row.paidInterest ?? 0) +
                                    (row.lateFeePaid ?? 0);
                                  return (
                                    <tr key={row.installmentNo} className="align-top">
                                      <td className="py-2 px-2 font-num font-semibold text-[#18181B]">
                                        {row.installmentNo}
                                      </td>
                                      <td className="py-2 px-2 font-num text-[#374151] whitespace-nowrap">
                                        {formatDateLao(row.dueDate)}
                                      </td>
                                      <td className="py-2 px-2 text-right font-num tabular-nums text-[#18181B]">
                                        {formatCurrency(row.principalDue, cur)}
                                      </td>
                                      <td className="py-2 px-2 text-right font-num tabular-nums text-[#047857]">
                                        {formatCurrency(row.interestDue, cur)}
                                      </td>
                                      <td className="py-2 px-2 text-right font-num tabular-nums font-semibold text-[#047857]">
                                        {formatCurrency(rowPaid || row.paidAmount || 0, cur)}
                                      </td>
                                      <td className="py-2 px-2 text-[#4B5563] space-y-1">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span
                                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                              row.status === 'paid'
                                                ? 'bg-emerald-50 text-[#047857] border border-emerald-200'
                                                : row.status === 'partial'
                                                  ? 'bg-amber-50 text-[#B45309] border border-amber-200'
                                                  : 'bg-zinc-100 text-[#4B5563]'
                                            }`}
                                          >
                                            {row.status === 'paid'
                                              ? 'ຈ່າຍແລ້ວ'
                                              : row.status === 'partial'
                                                ? 'ຈ່າຍບາງສ່ວນ'
                                                : 'ຍັງບໍ່ຈ່າຍ'}
                                          </span>
                                          {row.paidAt && (
                                            <span className="font-num text-[10px] text-[#6B7280]">
                                              · {formatDateTimeLao(row.paidAt)}
                                            </span>
                                          )}
                                        </div>
                                        {row.partialPayments && row.partialPayments.length > 0 && (
                                          <div className="pl-2 border-l-2 border-amber-200 space-y-0.5">
                                            {row.partialPayments.map((pp) => (
                                              <div
                                                key={pp.id}
                                                className="text-[10px] font-num text-[#4B5563]"
                                              >
                                                {formatDateTimeLao(pp.timestamp)} ·{' '}
                                                {formatCurrency(pp.amount, cur)}
                                                {pp.receiptNo ? ` (${pp.receiptNo})` : ''}
                                                {pp.channel === 'cash' ? ' · ສົດ' : ' · ໂອນ'}
                                              </div>
                                            ))}
                                          </div>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    );
                  })
              )}
            </div>
          ) : (
            <>
          {/* Balanced Financial Overview & Risk Card */}
          <div className="glass-surface rounded-3xl p-4 sm:p-5 space-y-3.5">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              <div className="bg-white/55 border border-white/85 rounded-2xl p-3 min-w-0">
                <div className="text-[11px] sm:text-xs text-[#4B5563]">ວົງເງິນກູ້</div>
                <div className="font-num font-bold text-sm text-[#18181B] mt-0.5 tabular-nums break-words">
                  {formatCurrency(loan.principalAmount, cur)}
                </div>
              </div>
              <div className="bg-amber-50/85 border border-amber-200/80 rounded-2xl p-3 min-w-0">
                <div className="text-[11px] sm:text-xs text-[#B45309]">ຍອດຄ້າງຕົ້ນທຶນ</div>
                <div className="font-num font-bold text-sm text-[#B45309] mt-0.5 tabular-nums break-words">
                  {formatCurrency(remPrincipal, cur)}
                </div>
              </div>
              <div className="bg-emerald-50/85 border border-emerald-200/80 rounded-2xl p-3 min-w-0">
                <div className="text-[11px] sm:text-xs text-[#047857]">ຍອດຄ້າງດອກເບ້ຍ</div>
                <div className="font-num font-bold text-sm text-[#047857] mt-0.5 tabular-nums break-words">
                  {formatCurrency(remainingTotals.remainingInterest, cur)}
                </div>
              </div>
              <div className="bg-amber-50/90 border border-amber-200/90 rounded-2xl p-3 min-w-0">
                <div className="text-[11px] sm:text-xs text-[#18181B]">ຍອດລວມຄ້າງ</div>
                <div className="font-num font-bold text-sm text-[#18181B] mt-0.5 tabular-nums break-words">
                  {formatCurrency(remainingTotals.remainingTotal, cur)}
                </div>
              </div>
              <div className="bg-emerald-50/75 border border-emerald-200/70 rounded-2xl p-3 min-w-0">
                <div className="text-[11px] sm:text-xs text-[#047857]">ດອກເບ້ຍຮັບແລ້ວ</div>
                <div className="font-num font-bold text-sm text-[#047857] mt-0.5 tabular-nums break-words">
                  {formatCurrency(loan.totalInterestPaid, cur)}
                </div>
              </div>
              <div className="bg-white/55 border border-white/85 rounded-2xl p-3 min-w-0">
                <div className="text-[11px] sm:text-xs text-[#4B5563]">ອັດຕາດອກເບ້ຍ</div>
                <div className="font-num font-bold text-xs sm:text-sm text-[#18181B] mt-0.5 tabular-nums leading-snug">
                  {rateDisplayText}{' '}
                  <span className="text-[11px] font-normal text-[#4B5563] block">
                    ({loan.interestMethod === 'flat' ? 'ຄົງທີ່' : 'ຫຼຸດຕົ້ນ'}) · ທຽບເທົ່າ {effectiveInterestPct}%
                  </span>
                  <span className="text-[11px] font-semibold text-[#047857] block">
                    ລວມ {formatCurrency(interestSummary.netTotalInterest, cur)}
                  </span>
                </div>
              </div>
            </div>

            {hasInterestDiscount && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-emerald-50/85 border border-emerald-200/80 rounded-2xl p-3 text-xs">
                <div className="flex sm:flex-col items-center sm:items-start justify-between gap-1">
                  <span className="text-[#4B5563]">ດອກເບ້ຍເດີມ</span>
                  <span className="font-num tabular-nums font-semibold text-[#18181B]">
                    {formatCurrency(interestSummary.originalTotalInterest, cur)}
                  </span>
                </div>
                <div className="flex sm:flex-col items-center sm:items-start justify-between gap-1">
                  <span className="text-[#047857]">ສ່ວນຫຼຸດດອກເບ້ຍ</span>
                  <span className="font-num tabular-nums font-bold text-[#047857]">
                    -{formatCurrency(interestSummary.discountAmount, cur)}
                  </span>
                </div>
                <div className="flex sm:flex-col items-center sm:items-start justify-between gap-1">
                  <span className="text-[#4B5563]">ດອກເບ້ຍສຸດທິ</span>
                  <span className="font-num tabular-nums font-bold text-[#047857]">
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
                  <div className="bg-white/55 border border-white/85 rounded-xl p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 font-semibold text-[#18181B]">
                      <span className="inline-flex items-center gap-2">
                        <TactileIconBadge icon={ShieldCheck} tone="amber" size="xs" rounded="lg" />
                        <span>ການປະເມີນຄວາມສ່ຽງ</span>
                      </span>
                      <span className="font-num text-[#B45309] whitespace-nowrap">
                        ເກຣດ {loan.creditAnalysis.riskGrade} ({loan.creditAnalysis.creditScore}/100)
                      </span>
                    </div>
                    <div className="text-[#4B5563] font-num leading-relaxed">
                      DTI: {loan.creditAnalysis.dtiRatio}% · ລາຍຮັບ {formatCurrency(loan.creditAnalysis.monthlyIncome, cur)}/ເດືອນ
                    </div>
                  </div>
                )}

                {showCollateralCard && loan.collateral && (
                  <div className="bg-white/55 border border-white/85 rounded-xl p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 font-semibold text-[#18181B]">
                      <span className="inline-flex items-center gap-2">
                        <TactileIconBadge icon={Landmark} tone="emerald" size="xs" rounded="lg" />
                        <span>ຫຼັກຊັບຄ້ຳປະກັນ</span>
                      </span>
                      {loan.collateral.estimatedValue > 0 && (
                        <span className="font-num text-[#4B5563] whitespace-nowrap">
                          LTV {loan.collateral.ltvRatio}%
                        </span>
                      )}
                    </div>
                    <div className="text-[#4B5563] break-words leading-relaxed" title={loan.collateral.description}>
                      {COLLATERAL_LABELS[loan.collateral.type]} · {loan.collateral.description}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Start Date, Penalty & Progress Bar (No user/staff names) */}
            <div className="pt-2 border-t border-zinc-200/70 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
                <div className="flex items-center gap-2 font-medium text-[#18181B] whitespace-nowrap">
                  <TactileIconBadge icon={CalendarDays} tone="amber" size="xs" rounded="lg" />
                  <span>ວັນທີເລີ່ມສັນຍາ: <span className="font-num">{formatDateLao(loan.startDate)}</span></span>
                </div>
                <div className="text-[#4B5563] font-num whitespace-nowrap">
                  ຄ່າປັບໃໝຊັກຊ້າ: <span className="font-semibold text-[#18181B]">{penaltyText}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[#4B5563]">
                  <span className="font-medium">ຄວາມຄືບໜ້າການຜ່ອນຊຳລະ</span>
                  <span className="font-num font-semibold text-[#047857] whitespace-nowrap">
                    {paidCount} / {loan.termCount} ງວດ ({progressPct}%)
                  </span>
                </div>
                <div className="w-full h-2.5 bg-zinc-200/70 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#059669] transition-all duration-300 rounded-full"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Schedule Row Cards (Zero Mobile Horizontal Overflow) */}
          <div className="glass-surface rounded-3xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-zinc-200/70 bg-white/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <TactileIconBadge icon={CalendarDays} tone="amber" size="sm" />
                <h3 className="text-sm sm:text-base font-bold text-[#18181B]">
                  ຕາຕະລາງຜ່ອນຊຳລະ
                </h3>
                <span className="text-xs font-num font-semibold text-[#B45309] whitespace-nowrap tabular-nums">
                  · {loan.schedule.length} ງວດ · {frequencyShortLabel}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    exportScheduleToExcel({
                      title: 'ຕາຕະລາງຜ່ອນຊຳລະ',
                      contractId: loan.id,
                      customerName: loan.customerName,
                      currency: cur,
                      principalAmount: loan.principalAmount,
                      interestRate: loan.monthlyInterestRate,
                      interestRateBasis: loan.interestRateBasis,
                      interestMethod: loan.interestMethod,
                      frequencyLabel: frequencyShortLabel,
                      startDate: loan.startDate,
                      schedule: loan.schedule,
                    })
                  }
                  className="btn-tactile min-h-[44px] px-3.5 py-2 bg-emerald-50/90 hover:bg-emerald-100/90 text-[#047857] border border-emerald-200/80 text-xs font-semibold rounded-full inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0 shadow-xs"
                >
                  <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>ສົ່ງອອກ Excel</span>
                </button>
                {loan.status !== 'closed' && unpaidInstallmentsCount >= 1 && onBulkPayment && (
                  <button
                    type="button"
                    onClick={() => onBulkPayment(loan)}
                    className="btn-tactile min-h-[44px] px-3.5 py-2 bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold rounded-full inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0 shadow-sm"
                  >
                    <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>ຈ່າຍຫຼາຍງວດ (ລົງເທື່ອດ່ຽວ)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExportSchedulePng}
                  className="btn-tactile min-h-[44px] px-4 py-2 bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-medium rounded-full inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0 shadow-sm"
                >
                  {savedPng ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                      <span>ບັນທຶກຕາຕະລາງ PNG ແລ້ວ</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4 text-[#F59E0B] shrink-0" aria-hidden="true" />
                      <span>ບັນທຶກຕາຕະລາງ PNG</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="p-3 sm:p-4 space-y-2.5">
              {/* Mobile Compact Cards (CP08 full breakdown + actions) */}
              <div className="md:hidden space-y-2.5">
                {loan.schedule.map((row, idx) => {
                  const bal = scheduleBalances[idx] ?? {
                    remainingPrincipalAfter: 0,
                    remainingInterestAfter: 0,
                    remainingTotalAfter: 0,
                  };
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
                  const rowLateFeePaid = row.lateFeePaid ?? 0;
                  const rowLateFeeDiscount = row.lateFeeDiscountAmount ?? 0;
                  const hasPaidActivity =
                    row.status === 'paid' ||
                    row.status === 'partial' ||
                    (row.paidAmount ?? 0) > 0;
                  const hasPartialPayments =
                    row.partialPayments && row.partialPayments.length > 0;
                  const isOverdue = row.status !== 'paid' && (row.status === 'overdue' || overdueDays > 0);

                  const rowToneClass =
                    row.status === 'paid'
                      ? 'bg-emerald-50/85 border-emerald-200/80'
                      : row.status === 'partial'
                        ? 'bg-amber-50/85 border-amber-200/80'
                        : isOverdue
                          ? 'bg-red-50/85 border-red-200/80'
                          : 'bg-white/65 border-white/90';

                  const statusBadge =
                    row.status === 'paid' ? (
                      <span className="inline-flex items-center gap-1 text-[#047857] text-[11px] font-semibold whitespace-nowrap">
                        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>ຈ່າຍແລ້ວ</span>
                      </span>
                    ) : row.status === 'partial' ? (
                      <span className="inline-flex items-center gap-1 text-[#B45309] text-[11px] font-semibold whitespace-nowrap">
                        <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>
                          ຈ່າຍບາງສ່ວນ{overdueDays > 0 ? ` · ກາຍ ${overdueDays} ວັນ` : ''}
                        </span>
                      </span>
                    ) : isOverdue ? (
                      <span className="inline-flex items-center gap-1 text-[#DC2626] text-[11px] font-semibold whitespace-nowrap">
                        <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>ກາຍ {overdueDays} ວັນ</span>
                      </span>
                    ) : (
                      <span className="text-[#6B7280] text-[11px] font-medium whitespace-nowrap">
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
                      className={`glass-card-hover rounded-2xl border p-3 space-y-2 ${rowToneClass}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-xs font-num tabular-nums font-semibold text-[#6B7280] whitespace-nowrap">
                            #{row.installmentNo}
                          </span>
                          <span className="text-sm sm:text-base font-semibold font-num tabular-nums text-[#18181B] whitespace-nowrap">
                            {formatDateLao(row.dueDate)}
                          </span>
                        </div>
                        <span
                          className={`text-base sm:text-lg font-bold font-num tabular-nums whitespace-nowrap px-2.5 py-1 rounded-xl border ${
                            row.status === 'paid'
                              ? 'bg-emerald-50/95 text-[#065F46] border-emerald-200/90'
                              : row.status === 'partial'
                                ? 'bg-amber-50/95 text-[#92400E] border-amber-200/90'
                                : isOverdue
                                  ? 'bg-red-50/95 text-[#991B1B] border-red-200/90'
                                  : 'bg-slate-100/90 text-[#0F172A] border-slate-200/90'
                          }`}
                        >
                          {formatCurrency(row.totalDue, cur)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-[#6B7280] font-num tabular-nums">
                          ຕົ້ນ {formatCurrency(row.principalDue, cur)} ·{' '}
                          {rowDiscount > 0 ? (
                            <>
                              ດອກສຸດທິ{' '}
                              <span className="text-[#059669] font-medium">
                                {formatCurrency(row.interestDue, cur)}
                              </span>
                            </>
                          ) : (
                            <>
                              ດອກ{' '}
                              <span className="text-[#059669]">
                                {formatCurrency(row.interestDue, cur)}
                              </span>
                            </>
                          )}
                        </span>
                        {statusBadge}
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-zinc-200/60 text-[10px] font-num tabular-nums">
                        <div>
                          <div className="text-[#9CA3AF]">ຄ້າງຕົ້ນ</div>
                          <div className="font-medium text-[#6B7280]">
                            {formatCurrency(bal.remainingPrincipalAfter, cur)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[#9CA3AF]">ຄ້າງດອກ</div>
                          <div className="font-medium text-[#059669]/85">
                            {formatCurrency(bal.remainingInterestAfter, cur)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[#9CA3AF]">ລວມຄ້າງ</div>
                          <div className="font-semibold text-[#92400E]/90">
                            {formatCurrency(bal.remainingTotalAfter, cur)}
                          </div>
                        </div>
                      </div>

                      {rowDiscount > 0 && (
                        <div className="text-[11px] text-[#4B5563] font-num tabular-nums">
                          ດອກເດີມ {formatCurrency(rowOrigInt, cur)} · ຫຼຸດ{' '}
                          <span className="text-[#047857] font-semibold">
                            -{formatCurrency(rowDiscount, cur)}
                          </span>
                        </div>
                      )}

                      {((paidBase > 0 && row.status !== 'paid') ||
                        lateFee > 0 ||
                        rowLateFeePaid > 0 ||
                        rowLateFeeDiscount > 0) && (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-num tabular-nums pt-0.5">
                          {paidBase > 0 && row.status !== 'paid' && (
                            <span className="text-[#B45309] font-medium">
                              ຈ່າຍແລ້ວ {formatCurrency(paidBase, cur)} · ຄ້າງ{' '}
                              {formatCurrency(remDue, cur)}
                            </span>
                          )}
                          <div className="flex flex-wrap items-center gap-2">
                            {lateFee > 0 ? (
                              <span className="text-[#DC2626] font-semibold">
                                +ປັບໃໝ {formatCurrency(lateFee, cur)}
                              </span>
                            ) : (
                              rowLateFeePaid > 0 && (
                                <span className="text-[#DC2626] font-semibold">
                                  +ປັບໃໝ {formatCurrency(rowLateFeePaid, cur)}
                                </span>
                              )
                            )}
                            {rowLateFeeDiscount > 0 && (
                              <span className="text-[#047857] font-semibold">
                                ຫຼຸດປັບໃໝ -{formatCurrency(rowLateFeeDiscount, cur)}
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {hasPartialPayments &&
                        (row.status === 'partial' || row.partialPayments!.length > 1) && (
                          <div className="rounded-xl bg-white/80 border border-white/90 px-2.5 py-1.5 space-y-0.5 text-[11px] text-[#4B5563] font-num tabular-nums">
                            {row.partialPayments!.map((pmt) => (
                              <div key={pmt.id} className="flex items-center justify-between gap-2">
                                <span>{formatDateLao(pmt.timestamp)}</span>
                                <span className="font-semibold text-[#047857]">
                                  +{formatCurrency(pmt.amount, cur)}
                                  {(pmt.lateFeeDiscountApplied ?? 0) > 0 && (
                                    <span className="ml-1 text-[10px] font-medium text-[#047857]">
                                      (ຫຼຸດປັບໃໝ -{formatCurrency(pmt.lateFeeDiscountApplied!, cur)})
                                    </span>
                                  )}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                      {hasActionButtons && (
                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-200/70">
                          {showReceiptBtn && (
                            <button
                              type="button"
                              onClick={() => onOpenRowReceipt!(loan, row)}
                              className="btn-tactile flex-1 min-h-[44px] px-3 py-1.5 text-xs font-medium text-[#B45309] bg-amber-50/90 hover:bg-amber-100/90 border border-amber-200/80 rounded-full inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <ReceiptText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>ໃບບິນ</span>
                            </button>
                          )}
                          {showEditBtn && (
                            <button
                              type="button"
                              onClick={() => onEditInstallment!(loan, row)}
                              className="btn-tactile flex-1 min-h-[44px] px-3 py-1.5 text-xs font-medium text-[#0369A1] bg-sky-50/90 hover:bg-sky-100/90 border border-sky-200/80 rounded-full inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>ແກ້ໄຂ</span>
                            </button>
                          )}
                          {showDeleteBtn && (
                            <button
                              type="button"
                              onClick={() => onDeleteInstallmentPayment!(loan, row)}
                              className="btn-tactile flex-1 min-h-[44px] px-3 py-1.5 text-xs font-medium text-[#DC2626] bg-red-50/90 hover:bg-red-100/90 border border-red-200/80 rounded-full inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>ລຶບ</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Desktop Full CP08 Table */}
              <div className="hidden md:block overflow-x-auto rounded-2xl bg-white/75 border border-white/90">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead className="bg-white/80 text-[#6B7280]">
                    <tr>
                      <th className="py-3 px-2.5 border-b border-zinc-200/70 font-medium whitespace-nowrap">ງວດ</th>
                      <th className="py-3 px-2.5 border-b border-zinc-200/70 text-xs font-bold text-[#18181B] whitespace-nowrap">ວັນທີຈ່າຍ</th>
                      <th className="py-3 px-2 border-b border-zinc-200/70 text-right font-medium whitespace-nowrap">ຕົ້ນທຶນ</th>
                      <th className="py-3 px-2 border-b border-zinc-200/70 text-right font-medium whitespace-nowrap">ດອກເບ້ຍ</th>
                      <th className="py-3 px-2.5 border-b border-zinc-200/70 text-right text-xs font-bold text-[#18181B] whitespace-nowrap">ລວມຈ່າຍ</th>
                      <th className="py-3 px-2 border-b border-zinc-200/70 text-right font-medium whitespace-nowrap">ຄ້າງຕົ້ນ</th>
                      <th className="py-3 px-2 border-b border-zinc-200/70 text-right font-medium whitespace-nowrap">ຄ້າງດອກ</th>
                      <th className="py-3 px-2 border-b border-zinc-200/70 text-right font-medium whitespace-nowrap">ລວມຄ້າງ</th>
                      <th className="py-3 px-2 border-b border-zinc-200/70 font-medium whitespace-nowrap">ສະຖານະ</th>
                      {showManageColumn && (
                        <th className="py-3 px-2.5 border-b border-zinc-200/70 text-right font-medium whitespace-nowrap">ຈັດການ</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200/60">
                    {loan.schedule.map((row, idx) => {
                      const bal = scheduleBalances[idx] ?? {
                        remainingPrincipalAfter: 0,
                        remainingInterestAfter: 0,
                        remainingTotalAfter: 0,
                      };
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
                      const rowLateFeePaid = row.lateFeePaid ?? 0;
                      const rowLateFeeDiscount = row.lateFeeDiscountAmount ?? 0;
                      const hasPaidActivity =
                        row.status === 'paid' ||
                        row.status === 'partial' ||
                        (row.paidAmount ?? 0) > 0;
                      const hasPartialPayments =
                        row.partialPayments && row.partialPayments.length > 0;
                      const isOverdue =
                        row.status !== 'paid' && (row.status === 'overdue' || overdueDays > 0);

                      const rowBgClass =
                        row.status === 'paid'
                          ? 'bg-emerald-50/45'
                          : row.status === 'partial'
                            ? 'bg-amber-50/45'
                            : isOverdue
                              ? 'bg-red-50/45'
                              : '';

                      const statusBadge =
                        row.status === 'paid' ? (
                          <span className="inline-flex items-center gap-1 text-[#047857] text-[11px] font-semibold whitespace-nowrap">
                            <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>ຈ່າຍແລ້ວ</span>
                          </span>
                        ) : row.status === 'partial' ? (
                          <span className="inline-flex items-center gap-1 text-[#B45309] text-[11px] font-semibold whitespace-nowrap">
                            <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>
                              ຈ່າຍບາງສ່ວນ{overdueDays > 0 ? ` · ກາຍ ${overdueDays} ວັນ` : ''}
                            </span>
                          </span>
                        ) : isOverdue ? (
                          <span className="inline-flex items-center gap-1 text-[#DC2626] text-[11px] font-semibold whitespace-nowrap">
                            <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>ກາຍ {overdueDays} ວັນ</span>
                          </span>
                        ) : (
                          <span className="text-[#6B7280] text-[11px] font-medium whitespace-nowrap">
                            ລໍຖ້າ
                          </span>
                        );

                      const showReceiptBtn = hasPaidActivity && onOpenRowReceipt;
                      const showEditBtn = isAdminManager && onEditInstallment;
                      const showDeleteBtn =
                        isAdminManager && hasPaidActivity && onDeleteInstallmentPayment;

                      return (
                        <tr key={row.installmentNo} className={`${rowBgClass} hover:bg-white/85`}>
                          <td className="py-3 px-2.5 font-num tabular-nums font-semibold text-[#6B7280] align-middle whitespace-nowrap">
                            #{row.installmentNo}
                          </td>
                          <td className="py-3 px-2.5 font-num tabular-nums text-sm font-semibold text-[#18181B] align-middle whitespace-nowrap">
                            {formatDateLao(row.dueDate)}
                          </td>
                          <td className="py-3 px-2 text-right font-num tabular-nums text-[11px] text-[#6B7280] align-middle whitespace-nowrap">
                            {formatCurrency(row.principalDue, cur)}
                          </td>
                          <td className="py-3 px-2 text-right font-num tabular-nums text-[11px] text-[#059669]/90 align-middle whitespace-nowrap">
                            <div>{formatCurrency(row.interestDue, cur)}</div>
                            {rowDiscount > 0 && (
                              <div className="text-[10px] text-[#9CA3AF] line-through">
                                {formatCurrency(rowOrigInt, cur)}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-num tabular-nums align-middle whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-xl border text-base font-bold tabular-nums ${
                                row.status === 'paid'
                                  ? 'bg-emerald-50/95 text-[#065F46] border-emerald-200/90'
                                  : row.status === 'partial'
                                    ? 'bg-amber-50/95 text-[#92400E] border-amber-200/90'
                                    : isOverdue
                                      ? 'bg-red-50/95 text-[#991B1B] border-red-200/90'
                                      : 'bg-slate-100/90 text-[#0F172A] border-slate-200/90'
                              }`}
                            >
                              {formatCurrency(row.totalDue, cur)}
                            </span>
                            {paidBase > 0 && row.status !== 'paid' && (
                              <div className="text-[10px] text-[#B45309] font-medium mt-0.5">
                                ຈ່າຍ {formatCurrency(paidBase, cur)} · ຄ້າງ {formatCurrency(remDue, cur)}
                              </div>
                            )}
                            {lateFee > 0 ? (
                              <div className="text-[10px] text-[#DC2626] font-medium mt-0.5">
                                +ປັບໃໝ {formatCurrency(lateFee, cur)}
                              </div>
                            ) : (
                              rowLateFeePaid > 0 && (
                                <div className="text-[10px] text-[#DC2626] font-medium mt-0.5">
                                  +ປັບໃໝ {formatCurrency(rowLateFeePaid, cur)}
                                </div>
                              )
                            )}
                            {rowLateFeeDiscount > 0 && (
                              <div className="text-[10px] text-[#047857] font-semibold mt-0.5">
                                ຫຼຸດປັບໃໝ -{formatCurrency(rowLateFeeDiscount, cur)}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-2 text-right font-num tabular-nums text-[11px] text-[#6B7280] align-middle whitespace-nowrap">
                            {formatCurrency(bal.remainingPrincipalAfter, cur)}
                          </td>
                          <td className="py-3 px-2 text-right font-num tabular-nums text-[11px] text-[#059669]/85 align-middle whitespace-nowrap">
                            {formatCurrency(bal.remainingInterestAfter, cur)}
                          </td>
                          <td className="py-3 px-2 text-right font-num tabular-nums text-[11px] font-medium text-[#92400E]/85 align-middle whitespace-nowrap">
                            {formatCurrency(bal.remainingTotalAfter, cur)}
                          </td>
                          <td className="py-2.5 px-2 align-top">
                            <div>{statusBadge}</div>
                            {hasPartialPayments &&
                              (row.status === 'partial' || row.partialPayments!.length > 1) && (
                                <div className="space-y-0.5 text-[10px] text-[#4B5563] font-num tabular-nums mt-0.5">
                                  {row.partialPayments!.map((pmt) => (
                                    <div key={pmt.id} className="whitespace-nowrap">
                                      {formatDateLao(pmt.timestamp)}: +{formatCurrency(pmt.amount, cur)}
                                    </div>
                                  ))}
                                </div>
                              )}
                          </td>
                          {showManageColumn && (
                            <td className="py-2 px-2.5 align-top">
                              <div className="flex items-center justify-end gap-1">
                                {showReceiptBtn && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenRowReceipt!(loan, row)}
                                    title="ເບິ່ງໃບຮັບເງິນ"
                                    aria-label="ເບິ່ງໃບຮັບເງິນ"
                                    className="btn-tactile min-h-[36px] min-w-[36px] px-2 py-1 text-[11px] font-medium text-[#B45309] bg-amber-50/90 hover:bg-amber-100/90 border border-amber-200/80 rounded-full inline-flex items-center justify-center gap-1 cursor-pointer"
                                  >
                                    <ReceiptText className="w-3 h-3 shrink-0" aria-hidden="true" />
                                    <span>ບິນ</span>
                                  </button>
                                )}
                                {showEditBtn && (
                                  <button
                                    type="button"
                                    onClick={() => onEditInstallment!(loan, row)}
                                    title="ແກ້ໄຂງວດຊຳລະ"
                                    aria-label="ແກ້ໄຂງວດຊຳລະ"
                                    className="btn-tactile min-h-[36px] min-w-[36px] px-2 py-1 text-[11px] font-medium text-[#0369A1] bg-sky-50/90 hover:bg-sky-100/90 border border-sky-200/80 rounded-full inline-flex items-center justify-center gap-1 cursor-pointer"
                                  >
                                    <Pencil className="w-3 h-3 shrink-0" aria-hidden="true" />
                                    <span>ແກ້</span>
                                  </button>
                                )}
                                {showDeleteBtn && (
                                  <button
                                    type="button"
                                    onClick={() => onDeleteInstallmentPayment!(loan, row)}
                                    title="ລຶບປະຫວັດການຊຳລະງວດນີ້"
                                    aria-label="ລຶບປະຫວັດການຊຳລະງວດນີ້"
                                    className="btn-tactile min-h-[36px] min-w-[36px] px-2 py-1 text-[11px] font-medium text-[#DC2626] bg-red-50/90 hover:bg-red-100/90 border border-red-200/80 rounded-full inline-flex items-center justify-center gap-1 cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                                    <span>ລຶບ</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Recorded Payment Receipts & Bulk Payment Batches (with Undo / Revert) */}
            {paymentBatches.length > 0 && (
              <div className="mt-4 bg-white/65 border border-white/90 rounded-2xl overflow-hidden shadow-xs">
                <div className="px-4 py-3 border-b border-zinc-200/70 bg-white/55 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ReceiptText className="w-4 h-4 text-[#059669]" aria-hidden="true" />
                    <h4 className="text-xs sm:text-sm font-bold text-[#18181B]">
                      ປະຫວັດໃບຮັບເງິນ & ລາຍການລົງເທື່ອດ່ຽວ ({paymentBatches.length})
                    </h4>
                  </div>
                  <span className="text-[11px] text-[#4B5563]">ກົດເບິ່ງບິນ ຫຼື ຍົກເລີກລາຍການ</span>
                </div>

                <div className="divide-y divide-zinc-200/60">
                  {paymentBatches.map((batch) => (
                    <div
                      key={batch.receiptNo}
                      className="p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-white/70 transition-colors"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="font-bold text-[#18181B]">
                            {batch.isBulk ? `ຊຳລະຫຼາຍງວດ (${batch.installmentRangeLabel})` : batch.installmentRangeLabel}
                          </span>
                          {batch.isBulk && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 border border-emerald-200 text-[#047857]">
                              ລົງເທື່ອດ່ຽວ · {batch.installments.length} ງວດ
                            </span>
                          )}
                          <span className="text-zinc-300">·</span>
                          <span className="font-num text-[#B45309] font-semibold">
                            {batch.receiptNo}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#4B5563] font-num tabular-nums">
                          {formatDateTimeLao(batch.timestamp)} · ຕົ້ນທຶນ{' '}
                          {formatCurrency(batch.principalPaid, cur)} + ດອກເບ້ຍ{' '}
                          {formatCurrency(batch.interestPaid, cur)}
                          {batch.lateFeePaid > 0
                            ? ` + ປັບໃໝ ${formatCurrency(batch.lateFeePaid, cur)}`
                            : ''}{' '}
                          · {batch.channel === 'cash' ? 'ເງິນສົດ' : 'ໂອນ'}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 shrink-0">
                        <span className="font-num font-bold text-sm text-[#047857] tabular-nums">
                          {formatCurrency(batch.totalAmount, cur)}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {onOpenBatchReceipt && (
                            <button
                              type="button"
                              onClick={() => onOpenBatchReceipt(loan, batch.receiptNo)}
                              className="btn-tactile min-h-[36px] px-3 py-1 text-[11px] font-semibold text-[#B45309] bg-amber-50/90 hover:bg-amber-100 border border-amber-200/80 rounded-full inline-flex items-center gap-1 cursor-pointer"
                            >
                              <ReceiptText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>ໃບຮັບເງິນ</span>
                            </button>
                          )}
                          {onRevertPaymentBatch && (
                            <button
                              type="button"
                              onClick={() =>
                                onRevertPaymentBatch(
                                  loan,
                                  batch.receiptNo,
                                  batch.isBulk
                                    ? `ຊຳລະຫຼາຍງວດ (${batch.installmentRangeLabel})`
                                    : batch.installmentRangeLabel,
                                  batch.totalAmount
                                )
                              }
                              className="btn-tactile min-h-[36px] px-3 py-1 text-[11px] font-semibold text-[#DC2626] bg-red-50/90 hover:bg-red-100 border border-red-200/80 rounded-full inline-flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>ຍົກເລີກການລົງບັນທຶກນີ້</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
            </>
          )}
        </div>

        {/* Footer Actions */}
        {loan.status !== 'closed' ? (
          <div className="p-3.5 sm:p-4 border-t border-zinc-200/70 bg-white/75 backdrop-blur-md flex flex-col sm:flex-row gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onCollectPayment(loan);
              }}
              className="btn-tactile flex-1 min-h-[46px] px-4 py-2.5 bg-[#18181B] hover:bg-[#27272A] text-white text-xs sm:text-sm font-medium rounded-full inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
            >
              <Banknote className="w-4 h-4 text-[#F59E0B] shrink-0" aria-hidden="true" />
              <span>ຮັບຊຳລະງວດຖັດໄປ</span>
            </button>
            {onBulkPayment && unpaidInstallmentsCount >= 1 && (
              <button
                type="button"
                onClick={() => onBulkPayment(loan)}
                className="btn-tactile flex-1 min-h-[46px] px-4 py-2.5 bg-[#059669] hover:bg-[#047857] text-white text-xs sm:text-sm font-semibold rounded-full inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
              >
                <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>ຈ່າຍຫຼາຍງວດ (ລົງເທື່ອດ່ຽວ)</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onClose();
                onEarlyPayoff(loan);
              }}
              className="btn-tactile flex-1 min-h-[46px] px-4 py-2.5 bg-amber-50/90 hover:bg-amber-100/90 text-[#B45309] border border-amber-200/80 text-xs sm:text-sm font-medium rounded-full inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>ຊຳລະປິດບັນຊີກ່ອນກຳນົດ</span>
            </button>
            {onRolloverLoan && !loan.isRolledOver && (
              <button
                type="button"
                onClick={() => onRolloverLoan(loan)}
                className="btn-tactile min-h-[46px] px-4 py-2.5 bg-white/90 hover:bg-amber-50 text-[#B45309] border border-amber-300/80 text-xs sm:text-sm font-semibold rounded-full inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>ອ່ວຍບັນຊີ</span>
              </button>
            )}
          </div>
        ) : (
          onRolloverLoan &&
          !loan.isRolledOver && (
            <div className="p-3.5 sm:p-4 border-t border-zinc-200/70 bg-white/75 backdrop-blur-md flex shrink-0">
              <button
                type="button"
                onClick={() => onRolloverLoan(loan)}
                className="btn-tactile flex-1 min-h-[46px] px-4 py-2.5 bg-[#18181B] hover:bg-[#27272A] text-white text-xs sm:text-sm font-semibold rounded-full inline-flex items-center justify-center gap-2 cursor-pointer shadow-md"
              >
                <RefreshCw className="w-4 h-4 text-[#F59E0B] shrink-0" aria-hidden="true" />
                <span>ອ່ວຍບັນຊີ / ເປີດໃໝ່</span>
              </button>
            </div>
          )
        )}
      </div>
    </div>

    <PhotoLightboxModal
      src={lightboxOpen && loan.customerPhoto ? loan.customerPhoto : null}
      customerName={loan.customerName}
      subtitle={`ສັນຍາ ${loan.id}`}
      onClose={() => setLightboxOpen(false)}
    />
    </>
  );
}
