import { Check, Download, FileSpreadsheet, FileText, Landmark, Printer, ShieldAlert, UserCheck, X } from 'lucide-react';
import { useState } from 'react';
import { LoanContract } from '../types/loan';
import {
  calculateEffectiveInterestRatePct,
  COLLATERAL_LABELS,
  computeScheduleRunningBalances,
  CURRENCY_CONFIG,
  formatCurrency,
  formatDateLao,
  getContractAddressDisplay,
  getContractPhoneDisplay,
  getContractPurposeDisplay,
  getFrequencyShortLabel,
  getLoanInterestSummary,
  getRateBasisDisplayText,
  getRowPaidBaseTotal,
  getRowRemainingDue,
  hasContractCollateral,
  resolveCurrency,
} from '../utils/loanMath';
import { drawCustomerPhotoOnCanvas, loadImageFromSrc } from '../utils/imageCompression';
import { exportScheduleToExcel } from '../utils/scheduleExport';
import { ChampaLogo, drawChampaLogoOnCanvas, loadChampaLogoImage } from './ChampaLogo';
import { CustomerAvatar } from './CustomerAvatar';
import { PhotoLightboxModal } from './PhotoLightboxModal';
import { TactileIconBadge } from './TactileIconBadge';

interface LoanContractPrintModalProps {
  loan: LoanContract | null;
  onClose: () => void;
}

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else if (current) {
      lines.push(current);
      if (ctx.measureText(word).width <= maxWidth) {
        current = word;
      } else {
        let chunk = '';
        for (const ch of word) {
          if (ctx.measureText(chunk + ch).width <= maxWidth) {
            chunk += ch;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      }
    } else {
      let chunk = '';
      for (const ch of word) {
        if (ctx.measureText(chunk + ch).width <= maxWidth) {
          chunk += ch;
        } else {
          if (chunk) lines.push(chunk);
          chunk = ch;
        }
      }
      current = chunk;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

export function LoanContractPrintModal({ loan, onClose }: LoanContractPrintModalProps) {
  const [savedPng, setSavedPng] = useState(false);
  const [includePhotoInPng, setIncludePhotoInPng] = useState(true);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  if (!loan) return null;

  const cur = resolveCurrency(loan.currency);
  const interestSummary = getLoanInterestSummary(loan);
  const hasInterestDiscount = interestSummary.discountAmount > 0;
  const totalScheduledInterest = interestSummary.netTotalInterest;
  const effectiveInterestPct = calculateEffectiveInterestRatePct(
    loan.principalAmount,
    totalScheduledInterest
  );
  const totalScheduledPayable = loan.schedule.reduce((s, r) => s + r.totalDue, 0);
  const frequencyShortLabel = getFrequencyShortLabel(
    loan.frequency,
    loan.customIntervalDays,
    loan.firstInstallmentDays
  );
  const scheduleBalances = computeScheduleRunningBalances(loan.schedule);
  const rateDisplayText = getRateBasisDisplayText(loan.monthlyInterestRate, loan.interestRateBasis);
  const phoneDisplay = getContractPhoneDisplay(loan.customerPhone);
  const addressDisplay = getContractAddressDisplay(loan.villageDistrict);
  const purposeDisplay = getContractPurposeDisplay(loan.purpose);
  const showCollateral = hasContractCollateral(loan);
  const penaltyClauseText =
    typeof loan.dailyPenaltyAmount === 'number' && loan.dailyPenaltyAmount > 0
      ? `${formatCurrency(loan.dailyPenaltyAmount, cur)} ຕໍ່ມື້ (${loan.dailyPenaltyRate ?? 0}%)`
      : `${loan.dailyPenaltyRate ?? 0.15}% ຕໍ່ມື້`;

  const handleExportExcel = () => {
    exportScheduleToExcel({
      title: 'ໃບສັນຍາເງິນກູ້ຢືມ ແລະ ຕາຕະລາງຜ່ອນຊຳລະ',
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
    });
  };

  const handleSaveContractPng = async () => {
    const [logoImg, customerPhotoImg] = await Promise.all([
      loadChampaLogoImage(),
      includePhotoInPng && loan.customerPhoto
        ? loadImageFromSrc(loan.customerPhoto)
        : Promise.resolve(null),
    ]);

    const canvas = document.createElement('canvas');
    const width = 1280;
    const outerPad = 36;
    const sheetX = outerPad;
    const sheetY = outerPad;
    const sheetW = width - outerPad * 2;
    const innerPad = 36;
    const contentW = sheetW - innerPad * 2;
    const halfGap = 18;
    const halfW = (contentW - halfGap) / 2;

    const measureCtx = canvas.getContext('2d');
    if (!measureCtx) return;

    const fontReg = '16px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
    const fontBold = 'bold 16px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';

    const borrowerItems = [
      `ຊື່ ແລະ ນາມສະກຸນ: ${loan.customerName}`,
      phoneDisplay ? `ເບີໂທຕິດຕໍ່: ${phoneDisplay}` : '',
      addressDisplay ? `ທີ່ຢູ່: ${addressDisplay}` : '',
      purposeDisplay ? `ຈຸດປະສົງ: ${purposeDisplay}` : '',
    ].filter(Boolean);

    const financeItems = [
      `ວົງເງິນຕົ້ນທຶນ: ${formatCurrency(loan.principalAmount, cur)}`,
      `ອັດຕາດອກເບ້ຍ: ${rateDisplayText} (${loan.interestMethod === 'flat' ? 'ຄົງທີ່ Flat Rate' : 'ຫຼຸດຕົ້ນຫຼຸດດອກ'})`,
      `ໄລຍະເວລາ: ${loan.termCount} ງວດ (${frequencyShortLabel})`,
      ...(hasInterestDiscount
        ? [
            `ດອກເບ້ຍເດີມ: ${formatCurrency(interestSummary.originalTotalInterest, cur)} · ສ່ວນຫຼຸດ: -${formatCurrency(interestSummary.discountAmount, cur)}`,
            `ດອກເບ້ຍສຸດທິ: ${formatCurrency(totalScheduledInterest, cur)} (${effectiveInterestPct}%) · ລວມຕ້ອງຊຳລະ: ${formatCurrency(totalScheduledPayable, cur)}`,
          ]
        : [
            `ດອກເບ້ຍທັງໝົດ: ${formatCurrency(totalScheduledInterest, cur)} (ທຽບເທົ່າ ${effectiveInterestPct}%) · ລວມຕ້ອງຊຳລະ: ${formatCurrency(totalScheduledPayable, cur)}`,
          ]),
    ];

    measureCtx.font = fontReg;
    const borrowerTextMaxW = customerPhotoImg ? halfW - 134 : halfW - 36;
    const borrowerWrapped = borrowerItems.flatMap((t) =>
      wrapCanvasLines(measureCtx, t, borrowerTextMaxW)
    );
    const financeWrapped = financeItems.flatMap((t) => wrapCanvasLines(measureCtx, t, halfW - 36));
    const infoBoxH = Math.max(
      customerPhotoImg ? 136 : 0,
      62 + Math.max(borrowerWrapped.length, financeWrapped.length) * 26 + 16
    );

    const penaltyFullText = `ຫາກຜູ້ກູ້ຢືມຊຳລະຊ້າກວ່າວັນຄົບກຳນົດ ຈະຖືກຄິດໄລ່ຄ່າປັບໃໝຊັກຊ້າ ${penaltyClauseText} ສຳລັບງວດທີ່ຄ້າງຊຳລະ.`;
    const penaltyTextMaxW = showCollateral ? halfW - 36 : contentW - 36;
    const penaltyLines = wrapCanvasLines(measureCtx, penaltyFullText, penaltyTextMaxW);

    const collateralItems =
      showCollateral && loan.collateral
        ? [
            `ປະເພດ: ${COLLATERAL_LABELS[loan.collateral.type]}`,
            loan.collateral.description ? `ລາຍລະອຽດ: ${loan.collateral.description}` : '',
            loan.collateral.estimatedValue > 0
              ? `ມູນຄ່າປະເມີນ: ${formatCurrency(loan.collateral.estimatedValue, cur)} (LTV ${loan.collateral.ltvRatio}%)`
              : '',
          ].filter(Boolean)
        : [];
    const collateralLines = collateralItems.flatMap((t) => wrapCanvasLines(measureCtx, t, halfW - 36));
    const clauseBoxH =
      62 + Math.max(penaltyLines.length, collateralLines.length) * 24 + 16;

    const headerH = 114;
    const titleH = 44;
    const tableHeadH = 46;
    const tableRowH = 52;
    const tableBodyH = loan.schedule.length * tableRowH;
    const sigH = 144;

    const sheetH =
      innerPad +
      headerH +
      20 +
      titleH +
      16 +
      infoBoxH +
      16 +
      clauseBoxH +
      24 +
      32 +
      tableHeadH +
      tableBodyH +
      28 +
      sigH +
      innerPad;

    const height = sheetH + outerPad * 2;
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

    // Main Frosted Glass Contract Sheet
    ctx.save();
    ctx.shadowColor = 'rgba(24, 24, 27, 0.10)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.roundRect(sheetX, sheetY, sheetW, sheetH, 28);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(sheetX, sheetY, sheetW, sheetH, 28);
    ctx.stroke();

    const cx = sheetX + innerPad;
    let cy = sheetY + innerPad;

    // Header: Logo + Brand Name (without institution wording) + Contract Metadata
    drawChampaLogoOnCanvas(ctx, logoImg, cx, cy + 4, 68);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#18181B';
    ctx.font = 'bold 24px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
    ctx.fillText('ຈຳປາ ລາຍວັນ (CHAMPA LAIYVAN)', cx + 86, cy + 34);

    ctx.fillStyle = '#4B5563';
    ctx.font = '16px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
    ctx.fillText('ລາຍວັນ-ລາຍເດືອນ', cx + 86, cy + 62);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#18181B';
    ctx.font = fontBold;
    ctx.fillText(`ເລກທີສັນຍາ: ${loan.id}`, cx + contentW, cy + 26);
    ctx.fillStyle = '#4B5563';
    ctx.font = fontReg;
    ctx.fillText(`ວັນທີເລີ່ມສັນຍາ: ${formatDateLao(loan.startDate)}`, cx + contentW, cy + 52);
    ctx.fillText(`ສະກຸນເງິນ: ${CURRENCY_CONFIG[cur].label}`, cx + contentW, cy + 78);

    cy += headerH;
    ctx.strokeStyle = '#E4E4E7';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + contentW, cy);
    ctx.stroke();
    ctx.setLineDash([]);

    cy += 20;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#18181B';
    ctx.font = 'bold 22px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
    ctx.fillText('ສັນຍາເງິນກູ້ຢືມ ແລະ ຕາຕະລາງການຜ່ອນຊຳລະ', cx + contentW / 2, cy + 28);
    cy += titleH + 16;

    // Borrower & Loan Terms Card
    ctx.fillStyle = 'rgba(248, 250, 252, 0.86)';
    ctx.beginPath();
    ctx.roundRect(cx, cy, contentW, infoBoxH, 18);
    ctx.fill();
    ctx.strokeStyle = '#E4E4E7';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(cx, cy, contentW, infoBoxH, 18);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#18181B';
    ctx.font = fontBold;
    ctx.fillText('ຂໍ້ມູນຜູ້ກູ້ຢືມ', cx + 18, cy + 32);
    ctx.fillText('ເງື່ອນໄຂທາງການເງິນ', cx + halfW + halfGap + 18, cy + 32);

    ctx.fillStyle = '#374151';
    ctx.font = fontReg;
    borrowerWrapped.forEach((line, idx) => {
      ctx.fillText(line, cx + 18, cy + 62 + idx * 26);
    });
    if (customerPhotoImg) {
      drawCustomerPhotoOnCanvas(ctx, customerPhotoImg, cx + halfW - 108, cy + 20, 92, 16);
    }
    financeWrapped.forEach((line, idx) => {
      ctx.fillText(line, cx + halfW + halfGap + 18, cy + 62 + idx * 26);
    });

    cy += infoBoxH + 16;

    // Collateral & Penalty Clause Card
    ctx.fillStyle = 'rgba(248, 250, 252, 0.86)';
    ctx.beginPath();
    ctx.roundRect(cx, cy, contentW, clauseBoxH, 18);
    ctx.fill();
    ctx.strokeStyle = '#E4E4E7';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(cx, cy, contentW, clauseBoxH, 18);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#18181B';
    ctx.font = fontBold;
    if (showCollateral) {
      ctx.fillText('ຫຼັກຊັບຄ້ຳປະກັນ', cx + 18, cy + 32);
      ctx.fillText('ຂໍ້ກຳນົດຄ່າປັບໃໝຊັກຊ້າ', cx + halfW + halfGap + 18, cy + 32);
      ctx.fillStyle = '#4B5563';
      ctx.font = fontReg;
      collateralLines.forEach((line, idx) => {
        ctx.fillText(line, cx + 18, cy + 60 + idx * 24);
      });
      penaltyLines.forEach((line, idx) => {
        ctx.fillText(line, cx + halfW + halfGap + 18, cy + 60 + idx * 24);
      });
    } else {
      ctx.fillText('ຂໍ້ກຳນົດຄ່າປັບໃໝຊັກຊ້າ', cx + 18, cy + 32);
      ctx.fillStyle = '#4B5563';
      ctx.font = fontReg;
      penaltyLines.forEach((line, idx) => {
        ctx.fillText(line, cx + 18, cy + 60 + idx * 24);
      });
    }

    cy += clauseBoxH + 24;

    // Schedule Section Heading
    ctx.textAlign = 'left';
    ctx.fillStyle = '#18181B';
    ctx.font = fontBold;
    ctx.fillText('ຕາຕະລາງຜ່ອນຊຳລະປະກອບສັນຍາ', cx, cy + 20);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#4B5563';
    ctx.font = '15px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
    ctx.fillText(`${loan.schedule.length} ງວດ · ${frequencyShortLabel}`, cx + contentW, cy + 20);
    cy += 32;

    // Schedule Table Container
    const tableTotalH = tableHeadH + tableBodyH;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(cx, cy, contentW, tableTotalH, 16);
    ctx.fill();
    ctx.strokeStyle = '#E4E4E7';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(cx, cy, contentW, tableTotalH, 16);
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.roundRect(cx, cy, contentW, tableHeadH, [16, 16, 0, 0]);
    ctx.fill();

    const tCol = {
      no: cx + 14,
      due: cx + 62,
      principal: cx + 298,
      interest: cx + 414,
      total: cx + 580,
      remPrincipal: cx + 716,
      remInterest: cx + 846,
      remTotal: cx + 986,
      status: cx + 1010,
    };

    const headY = cy + 29;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#6B7280';
    ctx.font = 'bold 12px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
    ctx.fillText('ງວດ', tCol.no, headY);

    ctx.fillStyle = '#18181B';
    ctx.font = 'bold 15px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
    ctx.fillText('ວັນທີຈ່າຍ', tCol.due, headY);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#6B7280';
    ctx.font = '600 12px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
    ctx.fillText('ຕົ້ນທຶນ', tCol.principal, headY);
    ctx.fillText('ດອກເບ້ຍ', tCol.interest, headY);

    ctx.fillStyle = '#18181B';
    ctx.font = 'bold 15px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
    ctx.fillText('ລວມຈ່າຍ', tCol.total, headY);

    ctx.fillStyle = '#6B7280';
    ctx.font = '600 12px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
    ctx.fillText('ຄ້າງຕົ້ນທຶນ', tCol.remPrincipal, headY);
    ctx.fillText('ຄ້າງດອກເບ້ຍ', tCol.remInterest, headY);
    ctx.fillText('ລວມຄ້າງ', tCol.remTotal, headY);
    ctx.textAlign = 'left';
    ctx.fillText('ສະຖານະ', tCol.status, headY);

    let ry = cy + tableHeadH;
    loan.schedule.forEach((r, idx) => {
      const bal = scheduleBalances[idx] ?? {
        remainingPrincipalAfter: r.endingBalance,
        remainingInterestAfter: 0,
        remainingTotalAfter: r.endingBalance,
      };
      const isPaid = r.status === 'paid';
      const isPartial = r.status === 'partial';
      const isOverdue = r.status === 'overdue';

      if (isPaid) {
        ctx.fillStyle = 'rgba(236, 253, 245, 0.55)';
        ctx.fillRect(cx + 1, ry, contentW - 2, tableRowH);
      } else if (isPartial) {
        ctx.fillStyle = 'rgba(255, 251, 235, 0.55)';
        ctx.fillRect(cx + 1, ry, contentW - 2, tableRowH);
      } else if (isOverdue) {
        ctx.fillStyle = 'rgba(254, 242, 242, 0.55)';
        ctx.fillRect(cx + 1, ry, contentW - 2, tableRowH);
      }

      ctx.strokeStyle = '#E4E4E7';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, ry);
      ctx.lineTo(cx + contentW, ry);
      ctx.stroke();

      const textY = ry + 32;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#6B7280';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(`#${r.installmentNo}`, tCol.no, textY);

      // Emphasized Due Date
      ctx.font = 'bold 16px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
      ctx.fillStyle = '#18181B';
      ctx.fillText(formatDateLao(r.dueDate), tCol.due, textY);

      // Softened secondary columns
      ctx.textAlign = 'right';
      ctx.font = '12px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
      ctx.fillStyle = '#6B7280';
      ctx.fillText(formatCurrency(r.principalDue, cur), tCol.principal, textY);
      ctx.fillStyle = '#059669';
      ctx.fillText(formatCurrency(r.interestDue, cur), tCol.interest, textY);

      // Highlighted Total Due pill
      const totalLabel = formatCurrency(r.totalDue, cur);
      ctx.font = 'bold 17px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
      const tw = ctx.measureText(totalLabel).width;
      const pW = Math.min(156, Math.max(104, tw + 22));
      const pH = 32;
      const pX = tCol.total - pW + 8;
      const pY = textY - 22;
      ctx.fillStyle = isPaid
        ? '#D1FAE5'
        : isPartial
          ? '#FEF3C7'
          : isOverdue
            ? '#FEE2E2'
            : '#F1F5F9';
      ctx.beginPath();
      ctx.roundRect(pX, pY, pW, pH, 9);
      ctx.fill();
      ctx.strokeStyle = isPaid
        ? '#6EE7B7'
        : isPartial
          ? '#FCD34D'
          : isOverdue
            ? '#FCA5A5'
            : '#CBD5E1';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(pX, pY, pW, pH, 9);
      ctx.stroke();

      ctx.fillStyle = isPaid
        ? '#065F46'
        : isPartial
          ? '#92400E'
          : isOverdue
            ? '#991B1B'
            : '#0F172A';
      ctx.fillText(totalLabel, tCol.total - 3, textY);

      // Softened secondary remaining columns
      ctx.fillStyle = '#6B7280';
      ctx.font = '12px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
      ctx.fillText(formatCurrency(bal.remainingPrincipalAfter, cur), tCol.remPrincipal, textY);
      ctx.fillStyle = '#059669';
      ctx.fillText(formatCurrency(bal.remainingInterestAfter, cur), tCol.remInterest, textY);
      ctx.fillStyle = '#92400E';
      ctx.font = '600 12px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
      ctx.fillText(formatCurrency(bal.remainingTotalAfter, cur), tCol.remTotal, textY);

      ctx.textAlign = 'left';
      if (isPaid) {
        ctx.fillStyle = '#047857';
        ctx.font = 'bold 13px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
        ctx.fillText('ຈ່າຍແລ້ວ', tCol.status, textY);
      } else if (r.status === 'partial') {
        ctx.fillStyle = '#B45309';
        ctx.font = 'bold 13px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
        ctx.fillText('ຈ່າຍບາງສ່ວນ', tCol.status, textY);
      } else {
        ctx.fillStyle = '#6B7280';
        ctx.font = '13px "Phetsarath OT", Phetsarath, "Noto Sans Lao", sans-serif';
        ctx.fillText('ລໍຖ້າຊຳລະ', tCol.status, textY);
      }

      ry += tableRowH;
    });

    // Signatures Section (Borrower & Lender without institution wording)
    cy += tableTotalH + 28;
    const leftSigCenter = cx + contentW * 0.25;
    const rightSigCenter = cx + contentW * 0.75;
    const sigLineW = 300;

    ctx.textAlign = 'center';
    ctx.fillStyle = '#18181B';
    ctx.font = fontBold;
    ctx.fillText('ລາຍເຊັນຜູ້ກູ້ຢືມ', leftSigCenter, cy + 24);
    ctx.fillText('(ຜູ້ໃຫ້ກູ້)', rightSigCenter, cy + 24);

    ctx.strokeStyle = '#D4D4D8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(leftSigCenter - sigLineW / 2, cy + 92);
    ctx.lineTo(leftSigCenter + sigLineW / 2, cy + 92);
    ctx.moveTo(rightSigCenter - sigLineW / 2, cy + 92);
    ctx.lineTo(rightSigCenter + sigLineW / 2, cy + 92);
    ctx.stroke();

    ctx.fillStyle = '#4B5563';
    ctx.font = fontReg;
    ctx.fillText(loan.customerName, leftSigCenter, cy + 118);
    ctx.fillText('ຈຳປາ ລາຍວັນ (CHAMPA LAIYVAN)', rightSigCenter, cy + 118);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `champa-contract-${loan.id}.png`;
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/40 backdrop-blur-sm p-2.5 sm:p-6 overflow-y-auto print:bg-white print:p-0 print:backdrop-blur-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contract-print-title"
    >
      <div className="w-[95vw] sm:w-full max-w-4xl print:max-w-none print:w-full bg-white/88 backdrop-blur-2xl rounded-3xl border border-white/90 overflow-hidden shadow-2xl my-auto max-h-[88vh] sm:max-h-[92vh] flex flex-col print:bg-white print:shadow-none print:border-0 print:rounded-none print:max-h-none print:backdrop-blur-none">
        {/* Modal Header (hidden during print) */}
        <div className="px-4 py-3.5 sm:px-5 bg-white/55 border-b border-dashed border-zinc-200 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="min-w-0">
            <h2 id="contract-print-title" className="text-sm sm:text-base font-bold text-[#18181B]">
              ໃບສັນຍາເງິນກູ້ຢືມ
            </h2>
            <p className="text-xs text-[#B45309] mt-0.5 font-num tabular-nums font-semibold">{loan.id}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {loan.customerPhoto && (
              <label className="min-h-[40px] px-3 py-1.5 bg-white/80 border border-white/90 rounded-full inline-flex items-center gap-1.5 text-xs font-medium text-[#4B5563] cursor-pointer select-none whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={includePhotoInPng}
                  onChange={(e) => setIncludePhotoInPng(e.target.checked)}
                  className="w-3.5 h-3.5 accent-[#D97706] rounded cursor-pointer"
                />
                <span>ໃສ່ຮູບໃນ PNG</span>
              </label>
            )}
            <button
              type="button"
              onClick={handleExportExcel}
              className="btn-tactile min-h-[44px] px-3.5 py-2 bg-emerald-50/90 hover:bg-emerald-100/90 text-[#047857] border border-emerald-200/80 text-xs font-medium rounded-full inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#047857] shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">ສົ່ງອອກ Excel</span>
              <span className="sm:hidden">Excel</span>
            </button>
            <button
              type="button"
              onClick={handleSaveContractPng}
              className="btn-tactile min-h-[44px] px-3.5 py-2 bg-amber-50/90 hover:bg-amber-100/90 text-[#B45309] border border-amber-200/80 text-xs font-medium rounded-full inline-flex items-center gap-1.5 cursor-pointer"
            >
              {savedPng ? (
                <>
                  <Check className="w-4 h-4 text-[#047857] shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">ບັນທຶກຮູບ PNG ແລ້ວ</span>
                  <span className="sm:hidden">PNG ແລ້ວ</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4 text-[#B45309] shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">ບັນທຶກຮູບ PNG</span>
                  <span className="sm:hidden">PNG</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="btn-tactile min-h-[44px] px-4 py-2 bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-medium rounded-full inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Printer className="w-4 h-4 text-[#F59E0B] shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">ພິມສັນຍາ / PDF</span>
              <span className="sm:hidden">ພິມສັນຍາ</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="ປິດ"
              className="btn-tactile min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-white/80 border border-white/90 text-[#4B5563] hover:text-[#18181B] hover:bg-white cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div
          id="printable-contract"
          className="p-4 sm:p-8 overflow-y-auto overscroll-contain space-y-5 text-sm text-[#18181B] bg-white/75 print:bg-white print:p-0"
        >
          {/* Official Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4 border-b border-dashed border-zinc-200 pb-4 print:border-solid print:border-zinc-300">
            <div className="flex items-center gap-3.5 min-w-0">
              <ChampaLogo size={48} />
              <div className="min-w-0">
                <div className="text-base sm:text-lg font-bold tracking-tight text-[#18181B]">
                  ຈຳປາ ລາຍວັນ (CHAMPA LAIYVAN)
                </div>
                <div className="text-xs text-[#4B5563]">
                  ລາຍວັນ-ລາຍເດືອນ
                </div>
              </div>
            </div>
            <div className="sm:text-right text-xs space-y-0.5 shrink-0">
              <div className="font-semibold whitespace-nowrap text-[#18181B]">
                ເລກທີສັນຍາ: <span className="font-num tabular-nums text-[#B45309]">{loan.id}</span>
              </div>
              <div className="text-[#4B5563] whitespace-nowrap">
                ວັນທີເລີ່ມສັນຍາ: <span className="font-num tabular-nums">{formatDateLao(loan.startDate)}</span>
              </div>
              <div className="text-[#4B5563] whitespace-nowrap">
                ສະກຸນເງິນ: <span className="font-semibold text-[#18181B]">{CURRENCY_CONFIG[cur].label}</span>
              </div>
            </div>
          </div>

          <h3 className="text-center text-base font-bold text-[#18181B]">
            ສັນຍາເງິນກູ້ຢືມ ແລະ ຕາຕະລາງການຜ່ອນຊຳລະ
          </h3>

          {/* Borrower & Loan Terms */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-white/60 border border-white/85 rounded-2xl p-4 text-xs print:bg-white print:border-zinc-300 print:shadow-none">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex items-center gap-2 font-bold text-[#18181B] mb-1.5">
                  <TactileIconBadge icon={UserCheck} tone="amber" size="xs" rounded="lg" />
                  <span>ຂໍ້ມູນຜູ້ກູ້ຢືມ</span>
                </div>
                <div>ຊື່ ແລະ ນາມສະກຸນ: <span className="font-semibold break-words">{loan.customerName}</span></div>
                {phoneDisplay && (
                  <div>ເບີໂທຕິດຕໍ່: <span className="font-num tabular-nums whitespace-nowrap">{phoneDisplay}</span></div>
                )}
                {addressDisplay && (
                  <div>ທີ່ຢູ່: <span className="break-words">{addressDisplay}</span></div>
                )}
                {purposeDisplay && (
                  <div>ຈຸດປະສົງ: <span className="break-words">{purposeDisplay}</span></div>
                )}
              </div>
              {loan.customerPhoto && (
                <CustomerAvatar
                  src={loan.customerPhoto}
                  name={loan.customerName}
                  size="lg"
                  onClick={() => setLightboxOpen(true)}
                  className="shrink-0"
                />
              )}
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-[#18181B] mb-1.5">
                <TactileIconBadge icon={FileText} tone="emerald" size="xs" rounded="lg" />
                <span>ເງື່ອນໄຂທາງການເງິນ</span>
              </div>
              <div>ວົງເງິນຕົ້ນທຶນ: <span className="font-num tabular-nums font-bold">{formatCurrency(loan.principalAmount, cur)}</span></div>
              <div>
                ອັດຕາດອກເບ້ຍ:{' '}
                <span className="font-num tabular-nums font-semibold">
                  {rateDisplayText} ({loan.interestMethod === 'flat' ? 'ຄົງທີ່ Flat Rate' : 'ຫຼຸດຕົ້ນຫຼຸດດອກ'})
                </span>
              </div>
              <div>
                ໄລຍະເວລາ:{' '}
                <span className="font-num tabular-nums">
                  {loan.termCount} ງວດ ({frequencyShortLabel})
                </span>
              </div>
              {hasInterestDiscount ? (
                <>
                  <div>
                    ດອກເບ້ຍເດີມ:{' '}
                    <span className="font-num tabular-nums">{formatCurrency(interestSummary.originalTotalInterest, cur)}</span> ·{' '}
                    ສ່ວນຫຼຸດດອກເບ້ຍ:{' '}
                    <span className="font-num tabular-nums font-semibold text-[#047857]">
                      -{formatCurrency(interestSummary.discountAmount, cur)}
                    </span>
                  </div>
                  <div>
                    ດອກເບ້ຍສຸດທິ:{' '}
                    <span className="font-num tabular-nums font-semibold text-[#047857]">
                      {formatCurrency(totalScheduledInterest, cur)} ({effectiveInterestPct}%)
                    </span>{' '}
                    · ລວມຕ້ອງຊຳລະ:{' '}
                    <span className="font-num tabular-nums font-bold">{formatCurrency(totalScheduledPayable, cur)}</span>
                  </div>
                </>
              ) : (
                <div>
                  ດອກເບ້ຍທັງໝົດ:{' '}
                  <span className="font-num tabular-nums font-semibold text-[#047857]">
                    {formatCurrency(totalScheduledInterest, cur)} (ທຽບເທົ່າ {effectiveInterestPct}%)
                  </span>{' '}
                  · ລວມຕ້ອງຊຳລະ:{' '}
                  <span className="font-num tabular-nums font-bold">{formatCurrency(totalScheduledPayable, cur)}</span>
                </div>
              )}
            </div>
          </div>

          {/* Collateral (only if entered) & Penalty Clause */}
          <div
            className={`grid grid-cols-1 ${
              showCollateral ? 'sm:grid-cols-2' : ''
            } gap-4 bg-white/60 border border-white/85 rounded-2xl p-4 text-xs print:bg-white print:border-zinc-300 print:shadow-none`}
          >
            {showCollateral && loan.collateral && (
              <div>
                <div className="flex items-center gap-2 font-bold text-[#18181B] mb-1.5">
                  <TactileIconBadge icon={Landmark} tone="emerald" size="xs" rounded="lg" />
                  <span>ຫຼັກຊັບຄ້ຳປະກັນ</span>
                </div>
                <div className="space-y-1">
                  <div>ປະເພດ: {COLLATERAL_LABELS[loan.collateral.type]}</div>
                  {loan.collateral.description && (
                    <div>ລາຍລະອຽດ: {loan.collateral.description}</div>
                  )}
                  {loan.collateral.estimatedValue > 0 && (
                    <div>
                      ມູນຄ່າປະເມີນ:{' '}
                      <span className="font-num tabular-nums font-semibold">{formatCurrency(loan.collateral.estimatedValue, cur)}</span>{' '}
                      (LTV <span className="font-num tabular-nums">{loan.collateral.ltvRatio}%</span>)
                    </div>
                  )}
                </div>
              </div>
            )}
            <div>
              <div className="flex items-center gap-2 font-bold text-[#18181B] mb-1.5">
                <TactileIconBadge icon={ShieldAlert} tone="orange" size="xs" rounded="lg" />
                <span>ຂໍ້ກຳນົດຄ່າປັບໃໝຊັກຊ້າ</span>
              </div>
              <p className="text-[#4B5563] leading-relaxed">
                ຫາກຜູ້ກູ້ຢືມຊຳລະຊ້າກວ່າວັນຄົບກຳນົດ ຈະຖືກຄິດໄລ່ຄ່າປັບໃໝຊັກຊ້າ{' '}
                <span className="font-num tabular-nums font-semibold text-[#18181B]">{penaltyClauseText}</span>{' '}
                ສຳລັບງວດທີ່ຄ້າງຊຳລະ.
              </p>
            </div>
          </div>

          {/* Amortization Schedule: Mobile Cards + Desktop/Print Crisp Table */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="text-xs font-bold text-[#18181B]">ຕາຕະລາງຜ່ອນຊຳລະປະກອບສັນຍາ</div>
              <span className="text-[11px] font-num tabular-nums text-[#4B5563]">
                {loan.schedule.length} ງວດ · {frequencyShortLabel}
              </span>
            </div>

            {/* Mobile Cards (hidden on md+ and print) */}
            <div className="md:hidden print:hidden space-y-2">
              {loan.schedule.map((r, idx) => {
                const paidBase = getRowPaidBaseTotal(r);
                const remDue = getRowRemainingDue(r);
                const rowOrigInt = r.originalInterestDue ?? r.interestDue;
                const rowDiscount = r.interestDiscountAmount ?? Math.max(0, rowOrigInt - r.interestDue);
                const bal = scheduleBalances[idx] ?? {
                  remainingPrincipalAfter: r.endingBalance,
                  remainingInterestAfter: 0,
                  remainingTotalAfter: r.endingBalance,
                };
                return (
                  <div
                    key={r.installmentNo}
                    className="rounded-2xl bg-white/60 border border-white/85 p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-xs font-num tabular-nums font-semibold text-[#6B7280] whitespace-nowrap">
                          #{r.installmentNo}
                        </span>
                        <span className="text-sm sm:text-base font-semibold font-num tabular-nums text-[#18181B] whitespace-nowrap">
                          {formatDateLao(r.dueDate)}
                        </span>
                      </div>
                      <span
                        className={`text-base sm:text-lg font-bold font-num tabular-nums whitespace-nowrap px-2.5 py-1 rounded-xl border ${
                          r.status === 'paid'
                            ? 'bg-emerald-50/95 text-[#065F46] border-emerald-200/90'
                            : r.status === 'partial'
                              ? 'bg-amber-50/95 text-[#92400E] border-amber-200/90'
                              : r.status === 'overdue'
                                ? 'bg-red-50/95 text-[#991B1B] border-red-200/90'
                                : 'bg-slate-100/90 text-[#0F172A] border-slate-200/90'
                        }`}
                      >
                        {formatCurrency(r.totalDue, cur)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-num tabular-nums text-[#6B7280]">
                      <span>
                        ຕົ້ນ {formatCurrency(r.principalDue, cur)} ·{' '}
                        {rowDiscount > 0 ? (
                          <>
                            ດອກສຸດທິ{' '}
                            <span className="text-[#059669] font-medium">{formatCurrency(r.interestDue, cur)}</span>
                          </>
                        ) : (
                          <>
                            ດອກ{' '}
                            <span className="text-[#059669]">{formatCurrency(r.interestDue, cur)}</span>
                          </>
                        )}
                      </span>
                      {r.status === 'paid' ? (
                        <span className="text-[#047857] font-semibold">ຈ່າຍແລ້ວ</span>
                      ) : r.status === 'partial' ? (
                        <span className="text-[#B45309] font-semibold">ຈ່າຍບາງສ່ວນ</span>
                      ) : (
                        <span className="text-[#6B7280]">ລໍຖ້າ</span>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-white/70 border border-white/85 px-2.5 py-1.5 text-[10px] font-num tabular-nums">
                      <div>
                        <div className="text-[#9CA3AF]">ຄ້າງຕົ້ນທຶນ</div>
                        <div className="font-medium text-[#6B7280]">{formatCurrency(bal.remainingPrincipalAfter, cur)}</div>
                      </div>
                      <div>
                        <div className="text-[#9CA3AF]">ຄ້າງດອກເບ້ຍ</div>
                        <div className="font-medium text-[#059669]/85">{formatCurrency(bal.remainingInterestAfter, cur)}</div>
                      </div>
                      <div>
                        <div className="text-[#9CA3AF]">ລວມຄ້າງ</div>
                        <div className="font-semibold text-[#92400E]/90">{formatCurrency(bal.remainingTotalAfter, cur)}</div>
                      </div>
                    </div>
                    {rowDiscount > 0 && (
                      <div className="text-[10px] font-num tabular-nums text-[#4B5563]">
                        ດອກເດີມ {formatCurrency(rowOrigInt, cur)} · ຫຼຸດ{' '}
                        <span className="text-[#047857] font-semibold">-{formatCurrency(rowDiscount, cur)}</span>
                      </div>
                    )}

                    {r.status === 'partial' && (
                      <div className="text-[11px] font-num tabular-nums text-[#B45309] space-y-0.5 pt-0.5">
                        <div>
                          ຈ່າຍ {formatCurrency(paidBase, cur)} · ຄ້າງ {formatCurrency(remDue, cur)}
                        </div>
                        {r.partialPayments?.map((p) => (
                          <div key={p.id} className="text-[10px] text-[#6B7280]">
                            {formatDateLao(p.timestamp)}: +{formatCurrency(p.amount, cur)}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Screen & Print Table */}
            <div className="hidden md:block print:block bg-white/75 border border-white/90 rounded-2xl overflow-x-auto print:overflow-visible print:bg-white print:border-zinc-300 print:rounded-lg">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead className="bg-white/65 print:bg-zinc-50 text-[#6B7280]">
                  <tr>
                    <th className="py-3 px-2 border-b border-zinc-200/70 print:border-zinc-300 font-medium whitespace-nowrap">ງວດ</th>
                    <th className="py-3 px-2.5 border-b border-zinc-200/70 print:border-zinc-300 text-xs font-bold text-[#18181B] whitespace-nowrap">ວັນທີຈ່າຍ</th>
                    <th className="py-3 px-2 border-b border-zinc-200/70 print:border-zinc-300 text-right font-medium whitespace-nowrap">ຕົ້ນທຶນ</th>
                    <th className="py-3 px-2 border-b border-zinc-200/70 print:border-zinc-300 text-right font-medium whitespace-nowrap">ດອກເບ້ຍ</th>
                    <th className="py-3 px-2.5 border-b border-zinc-200/70 print:border-zinc-300 text-right text-xs font-bold text-[#18181B] whitespace-nowrap">ລວມຈ່າຍ</th>
                    <th className="py-3 px-2 border-b border-zinc-200/70 print:border-zinc-300 text-right font-medium whitespace-nowrap">ຄ້າງຕົ້ນທຶນ</th>
                    <th className="py-3 px-2 border-b border-zinc-200/70 print:border-zinc-300 text-right font-medium whitespace-nowrap">ຄ້າງດອກເບ້ຍ</th>
                    <th className="py-3 px-2 border-b border-zinc-200/70 print:border-zinc-300 text-right font-medium whitespace-nowrap">ລວມຄ້າງ</th>
                    <th className="py-3 px-2 border-b border-zinc-200/70 print:border-zinc-300 font-medium whitespace-nowrap">ສະຖານະ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/70">
                  {loan.schedule.map((r, idx) => {
                    const paidBase = getRowPaidBaseTotal(r);
                    const remDue = getRowRemainingDue(r);
                    const rowOrigInt = r.originalInterestDue ?? r.interestDue;
                    const rowDiscount = r.interestDiscountAmount ?? Math.max(0, rowOrigInt - r.interestDue);
                    const bal = scheduleBalances[idx] ?? {
                      remainingPrincipalAfter: r.endingBalance,
                      remainingInterestAfter: 0,
                      remainingTotalAfter: r.endingBalance,
                    };
                    return (
                      <tr key={r.installmentNo} className="hover:bg-white/70 print:hover:bg-transparent">
                        <td className="py-3 px-2 font-num tabular-nums align-middle font-semibold text-[#6B7280] whitespace-nowrap">
                          #{r.installmentNo}
                        </td>
                        <td className="py-3 px-2.5 font-num tabular-nums text-sm font-semibold text-[#18181B] whitespace-nowrap align-middle">
                          {formatDateLao(r.dueDate)}
                        </td>
                        <td className="py-3 px-2 text-right font-num tabular-nums text-[11px] text-[#6B7280] whitespace-nowrap align-middle">
                          {formatCurrency(r.principalDue, cur)}
                        </td>
                        <td className="py-3 px-2 text-right font-num tabular-nums text-[11px] text-[#059669]/90 whitespace-nowrap align-middle">
                          <div>{formatCurrency(r.interestDue, cur)}</div>
                          {rowDiscount > 0 && (
                            <div className="text-[10px] text-[#9CA3AF]">
                              ເດີມ {formatCurrency(rowOrigInt, cur)} · ຫຼຸດ{' '}
                              <span className="text-[#047857]">-{formatCurrency(rowDiscount, cur)}</span>
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-num tabular-nums whitespace-nowrap align-middle">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-xl border text-base font-bold tabular-nums ${
                              r.status === 'paid'
                                ? 'bg-emerald-50/95 text-[#065F46] border-emerald-200/90 print:bg-emerald-50 print:border-emerald-300'
                                : r.status === 'partial'
                                  ? 'bg-amber-50/95 text-[#92400E] border-amber-200/90 print:bg-amber-50 print:border-amber-300'
                                  : r.status === 'overdue'
                                    ? 'bg-red-50/95 text-[#991B1B] border-red-200/90 print:bg-red-50 print:border-red-300'
                                    : 'bg-slate-100/90 text-[#0F172A] border-slate-200/90 print:bg-slate-50 print:border-slate-300'
                            }`}
                          >
                            {formatCurrency(r.totalDue, cur)}
                          </span>
                          {r.status === 'partial' && (
                            <div className="text-[10px] font-normal text-[#B45309] mt-0.5">
                              ຈ່າຍ {formatCurrency(paidBase, cur)} · ຄ້າງ {formatCurrency(remDue, cur)}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-2 text-right font-num tabular-nums text-[11px] text-[#6B7280] whitespace-nowrap align-middle">
                          {formatCurrency(bal.remainingPrincipalAfter, cur)}
                        </td>
                        <td className="py-3 px-2 text-right font-num tabular-nums text-[11px] text-[#059669]/85 whitespace-nowrap align-middle">
                          {formatCurrency(bal.remainingInterestAfter, cur)}
                        </td>
                        <td className="py-3 px-2 text-right font-num tabular-nums text-[11px] font-medium text-[#92400E]/85 whitespace-nowrap align-middle">
                          {formatCurrency(bal.remainingTotalAfter, cur)}
                        </td>
                        <td className="py-3 px-2 whitespace-nowrap align-middle">
                          {r.status === 'paid' ? (
                            <span className="text-[#047857] font-semibold">ຈ່າຍແລ້ວ</span>
                          ) : r.status === 'partial' ? (
                            <div className="space-y-0.5">
                              <span className="text-[#B45309] font-semibold">ຈ່າຍບາງສ່ວນ</span>
                              {r.partialPayments?.map((p) => (
                                <div key={p.id} className="text-[10px] text-[#6B7280] font-num tabular-nums">
                                  {formatDateLao(p.timestamp)}: +{formatCurrency(p.amount, cur)}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="text-[#6B7280]">ລໍຖ້າຊຳລະ</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Signatures (Borrower & Lender — no institution or staff names) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-8 pt-6 text-center text-xs print:grid-cols-2">
            <div className="space-y-10">
              <div className="font-semibold text-[#18181B]">ລາຍເຊັນຜູ້ກູ້ຢືມ</div>
              <div className="border-t border-zinc-300 pt-1 text-[#4B5563]">{loan.customerName}</div>
            </div>
            <div className="space-y-10">
              <div className="font-semibold text-[#18181B]">(ຜູ້ໃຫ້ກູ້)</div>
              <div className="border-t border-zinc-300 pt-1 text-[#4B5563]">
                ຈຳປາ ລາຍວັນ (CHAMPA LAIYVAN)
              </div>
            </div>
          </div>
        </div>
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
