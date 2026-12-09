import {
  ArrowLeftRight,
  Banknote,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Landmark,
  Pencil,
  Printer,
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
  getNextUnpaidInstallment,
  getRemainingPrincipal,
  getRowPaidBaseTotal,
  getRowRemainingDue,
  getTodayIso,
  resolveCurrency,
} from '../utils/loanMath';
import { ChampaLogo, drawChampaLogoOnCanvas, loadChampaLogoImage } from './ChampaLogo';
import { StatusText } from './StatusText';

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
}: LoanDetailDrawerProps) {
  const [savedPng, setSavedPng] = useState(false);

  if (!loan) return null;

  const cur = resolveCurrency(loan.currency);
  const isAdminManager = currentOfficer.roleCode === 'manager';
  const todayIso = getTodayIso();
  const next = getNextUnpaidInstallment(loan);
  const daysDelta = next ? daysBetweenIso(todayIso, next.dueDate) : undefined;
  const remPrincipal = getRemainingPrincipal(loan);
  const paidCount = loan.schedule.filter((r) => r.status === 'paid').length;
  const progressPct = Math.round((paidCount / Math.max(1, loan.termCount)) * 100);
  const penaltyText =
    typeof loan.dailyPenaltyAmount === 'number' && loan.dailyPenaltyAmount > 0
      ? `${formatCurrency(loan.dailyPenaltyAmount, cur)}/ມື້ (${loan.dailyPenaltyRate ?? 0}%)`
      : `${loan.dailyPenaltyRate ?? 0.15}%/ມື້`;

  const handleExportSchedulePng = async () => {
    const logoImg = await loadChampaLogoImage();

    const canvas = document.createElement('canvas');
    const width = 1080;
    const headerHeight = 250;
    const tableHeaderHeight = 52;
    const footerHeight = 96;

    const rowLayouts = loan.schedule.map((row) => {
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
      const extraLines = (hasPartialSummary ? 1 : 0) + historyLines.length;
      const height = 52 + extraLines * 22;
      return { row, paidBase, remDue, historyLines, hasPartialSummary, height };
    });

    const totalRowsHeight = rowLayouts.reduce((s, r) => s + r.height, 0);
    const height = headerHeight + tableHeaderHeight + totalRowsHeight + footerHeight;

    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    // Top warm banner
    ctx.fillStyle = '#FAF9F5';
    ctx.fillRect(0, 0, width, 215);
    ctx.strokeStyle = '#E5D5B5';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(36, 215);
    ctx.lineTo(width - 36, 215);
    ctx.stroke();

    // Real App Logo on Top-Left
    drawChampaLogoOnCanvas(ctx, logoImg, 40, 28, 74);

    // Brand + Contract Title beside logo (no employee/user names)
    const textStartX = 132;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#92400E';
    ctx.font = 'bold 20px Phetsarath, sans-serif';
    ctx.fillText('ຈຳປາ ລາຍວັນ (CHAMPA LAIYVAN) · ຕາຕະລາງຜ່ອນຊຳລະສິນເຊື່ອ', textStartX, 52);

    ctx.fillStyle = '#18181B';
    ctx.font = 'bold 30px Phetsarath, sans-serif';
    ctx.fillText(loan.customerName, textStartX, 94);

    ctx.fillStyle = '#52525B';
    ctx.font = '19px Phetsarath, sans-serif';
    ctx.fillText(
      `ລະຫັດສັນຍາ: ${loan.id}   |   ເບີໂທ: ${loan.customerPhone}   |   ທີ່ຢູ່: ${loan.villageDistrict}`,
      40,
      136
    );

    ctx.fillStyle = '#3F3F46';
    ctx.font = 'bold 19px Phetsarath, sans-serif';
    ctx.fillText(
      `ວົງເງິນກູ້: ${formatCurrency(loan.principalAmount, cur)}   |   ຕົ້ນທຶນຄົງຄ້າງ: ${formatCurrency(remPrincipal, cur)}   |   ຄືບໜ້າ: ${paidCount}/${loan.termCount} ງວດ (${progressPct}%)`,
      40,
      170
    );

    ctx.fillStyle = '#71717A';
    ctx.font = '17px Phetsarath, sans-serif';
    ctx.fillText(
      `ອັດຕາດອກເບ້ຍ: ${loan.monthlyInterestRate}% (${loan.interestMethod === 'flat' ? 'ຄົງທີ່' : 'ຫຼຸດຕົ້ນຫຼຸດດອກ'})   |   ວັນທີເລີ່ມສັນຍາ: ${formatDateLao(loan.startDate)}`,
      40,
      199
    );

    // Table Header
    const colX = {
      no: 50,
      due: 120,
      principal: 385,
      interest: 545,
      total: 745,
      status: 775,
    };
    const tableTop = headerHeight - 10;

    ctx.fillStyle = '#F4F4F5';
    ctx.fillRect(36, tableTop, width - 72, tableHeaderHeight);
    ctx.strokeStyle = '#E4E4E7';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(36, tableTop, width - 72, tableHeaderHeight);

    ctx.fillStyle = '#3F3F46';
    ctx.font = 'bold 18px Phetsarath, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('ງວດ', colX.no, tableTop + 32);
    ctx.fillText('ວັນຄົບກຳນົດ', colX.due, tableTop + 32);
    ctx.textAlign = 'right';
    ctx.fillText('ຕົ້ນທຶນ', colX.principal, tableTop + 32);
    ctx.fillText('ດອກເບ້ຍ', colX.interest, tableTop + 32);
    ctx.fillText('ລວມ / ປັບໃໝ', colX.total, tableTop + 32);
    ctx.textAlign = 'left';
    ctx.fillText('ສະຖານະ / ຈ່າຍຍ່ອຍ', colX.status, tableTop + 32);

    // Table Rows
    let y = tableTop + tableHeaderHeight;
    rowLayouts.forEach(({ row, paidBase, remDue, historyLines, hasPartialSummary, height: rHeight }, idx) => {
      const { overdueDays, lateFee } = calculateInstallmentLateFee(
        row,
        todayIso,
        loan.dailyPenaltyRate,
        loan.dailyPenaltyAmount,
        cur
      );

      if (idx % 2 === 1) {
        ctx.fillStyle = '#FAFAFA';
        ctx.fillRect(36, y, width - 72, rHeight);
      }
      ctx.strokeStyle = '#F4F4F5';
      ctx.beginPath();
      ctx.moveTo(36, y + rHeight);
      ctx.lineTo(width - 36, y + rHeight);
      ctx.stroke();

      const textY = y + 31;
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

      ctx.fillStyle = lateFee > 0 ? '#B91C1C' : '#18181B';
      ctx.font = 'bold 17px Phetsarath, sans-serif';
      const totalLabel =
        lateFee > 0
          ? `${formatCurrency(row.totalDue, cur)} (+${formatCurrency(lateFee, cur)})`
          : formatCurrency(row.totalDue, cur);
      ctx.fillText(totalLabel, colX.total, textY);

      ctx.textAlign = 'left';
      if (row.status === 'paid') {
        ctx.fillStyle = '#047857';
        ctx.font = 'bold 17px Phetsarath, sans-serif';
        ctx.fillText('ຈ່າຍແລ້ວ', colX.status, textY);
      } else if (row.status === 'partial') {
        ctx.fillStyle = overdueDays > 0 ? '#B91C1C' : '#B45309';
        ctx.font = 'bold 17px Phetsarath, sans-serif';
        ctx.fillText(
          overdueDays > 0 ? `ຈ່າຍບາງສ່ວນ (ກາຍ ${overdueDays} ວັນ)` : 'ຈ່າຍບາງສ່ວນ',
          colX.status,
          textY
        );
      } else if (row.status === 'overdue' || overdueDays > 0) {
        ctx.fillStyle = '#B91C1C';
        ctx.font = 'bold 17px Phetsarath, sans-serif';
        ctx.fillText(`ກາຍກຳນົດ ${overdueDays} ວັນ`, colX.status, textY);
      } else {
        ctx.fillStyle = '#71717A';
        ctx.font = '17px Phetsarath, sans-serif';
        ctx.fillText('ລໍຖ້າຊຳລະ', colX.status, textY);
      }

      let subY = textY + 22;
      if (hasPartialSummary) {
        ctx.fillStyle = '#52525B';
        ctx.font = '14px Phetsarath, sans-serif';
        ctx.fillText(
          `ຈ່າຍແລ້ວ ${formatCurrency(paidBase, cur)} · ຄ້າງ ${formatCurrency(remDue, cur)}`,
          colX.status,
          subY
        );
        subY += 21;
      }
      for (const hLine of historyLines) {
        ctx.fillStyle = '#71717A';
        ctx.font = '13px Phetsarath, sans-serif';
        ctx.fillText(hLine, colX.status, subY);
        subY += 20;
      }

      y += rHeight;
    });

    // Footer summary
    ctx.fillStyle = '#71717A';
    ctx.font = '16px Phetsarath, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      `ສະກຸນເງິນ: ${CURRENCY_CONFIG[cur].label}   ·   ດອກເບ້ຍຮັບແລ້ວ: ${formatCurrency(loan.totalInterestPaid, cur)}`,
      40,
      y + 42
    );
    ctx.textAlign = 'right';
    ctx.fillText(`ພິມວັນທີ: ${formatDateLao(todayIso)}`, width - 40, y + 42);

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
      className="fixed inset-0 z-40 flex items-center sm:items-stretch justify-center sm:justify-end bg-zinc-950/50 backdrop-blur-xs p-2 sm:p-0"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-loan-title"
    >
      <div className="w-[96vw] sm:w-full max-w-3xl bg-white max-h-[92vh] sm:max-h-none sm:h-full flex flex-col rounded-2xl sm:rounded-none border border-zinc-200 sm:border-0 sm:border-l shadow-xl overflow-hidden">
        {/* Clean Non-Cramped Contract Header */}
        <div className="p-4 sm:px-6 sm:py-4 bg-white border-b border-zinc-200 space-y-3 shrink-0">
          {/* Top Row: App Logo + Customer Name + Close Button */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              <ChampaLogo size={38} className="mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <h2
                    id="drawer-loan-title"
                    className="text-lg sm:text-xl font-bold text-zinc-900 leading-snug break-words"
                  >
                    {loan.customerName}
                  </h2>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-zinc-100 border border-zinc-200 text-xs font-num font-semibold text-zinc-800 whitespace-nowrap shrink-0">
                    {loan.id}
                  </span>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200/80 text-xs font-semibold text-amber-800 whitespace-nowrap shrink-0">
                    {CURRENCY_CONFIG[cur].label}
                  </span>
                </div>

                {/* Metadata Row: Address, Non-wrapping Phone, Status */}
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-[13px] text-zinc-600">
                  <span className="break-words">{loan.villageDistrict}</span>
                  <span className="text-zinc-300" aria-hidden="true">·</span>
                  <span className="font-num font-medium text-zinc-800 whitespace-nowrap shrink-0">
                    {loan.customerPhone}
                  </span>
                  <span className="text-zinc-300" aria-hidden="true">·</span>
                  <span className="whitespace-nowrap shrink-0">
                    <StatusText status={loan.status} daysDelta={daysDelta} />
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="ປິດລາຍລະອຽດ"
              className="btn-tactile min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          {/* Dedicated Action Toolbar Row (No Squeezing Customer Info) */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {isAdminManager && onEditLoan && (
              <button
                type="button"
                onClick={() => onEditLoan(loan)}
                className="btn-tactile min-h-[44px] px-3.5 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs sm:text-[13px] font-medium rounded-xl inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>ແກ້ໄຂ</span>
              </button>
            )}
            {isAdminManager && onDeleteLoan && (
              <button
                type="button"
                onClick={() => onDeleteLoan(loan)}
                className="btn-tactile min-h-[44px] px-3.5 py-2 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs sm:text-[13px] font-medium rounded-xl inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>ລຶບ</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onPrintContract(loan)}
              className="btn-tactile min-h-[44px] px-3.5 py-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 border border-zinc-200 text-xs sm:text-[13px] font-medium rounded-xl inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>ພິມສັນຍາ</span>
            </button>
            <button
              type="button"
              onClick={handleExportSchedulePng}
              className="btn-tactile min-h-[44px] px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs sm:text-[13px] font-medium rounded-xl inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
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
        <div className="flex-1 overflow-y-auto overscroll-contain bg-zinc-50/80 p-3.5 sm:p-5 space-y-4">
          {/* Balanced Financial Overview & Risk Card */}
          <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3.5 shadow-2xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-zinc-50/90 border border-zinc-200/70 rounded-xl p-2.5 min-w-0">
                <div className="text-[11px] sm:text-xs text-zinc-500">ວົງເງິນກູ້ເລີ່ມຕົ້ນ</div>
                <div className="font-num font-bold text-sm sm:text-base text-zinc-900 mt-0.5 tabular-nums break-words">
                  {formatCurrency(loan.principalAmount, cur)}
                </div>
              </div>
              <div className="bg-blue-50/60 border border-blue-200/70 rounded-xl p-2.5 min-w-0">
                <div className="text-[11px] sm:text-xs text-blue-700">ຕົ້ນທຶນຄົງຄ້າງ</div>
                <div className="font-num font-bold text-sm sm:text-base text-blue-800 mt-0.5 tabular-nums break-words">
                  {formatCurrency(remPrincipal, cur)}
                </div>
              </div>
              <div className="bg-emerald-50/60 border border-emerald-200/70 rounded-xl p-2.5 min-w-0">
                <div className="text-[11px] sm:text-xs text-emerald-700">ດອກເບ້ຍຮັບແລ້ວ</div>
                <div className="font-num font-bold text-sm sm:text-base text-emerald-700 mt-0.5 tabular-nums break-words">
                  {formatCurrency(loan.totalInterestPaid, cur)}
                </div>
              </div>
              <div className="bg-zinc-50/90 border border-zinc-200/70 rounded-xl p-2.5 min-w-0">
                <div className="text-[11px] sm:text-xs text-zinc-500">ອັດຕາດອກເບ້ຍ</div>
                <div className="font-num font-bold text-sm text-zinc-900 mt-0.5 tabular-nums leading-snug">
                  {loan.monthlyInterestRate}%{' '}
                  <span className="text-xs font-normal text-zinc-600">
                    ({loan.interestMethod === 'flat' ? 'ຄົງທີ່' : 'ຫຼຸດຕົ້ນຫຼຸດດອກ'})
                  </span>
                </div>
              </div>
            </div>

            {/* Credit Score & Collateral Compact Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="bg-zinc-50/70 border border-zinc-200/80 rounded-xl p-3 space-y-1">
                <div className="flex items-center justify-between gap-2 font-semibold text-zinc-900">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
                    <span>ການປະເມີນຄວາມສ່ຽງ</span>
                  </span>
                  {loan.creditAnalysis && (
                    <span className="font-num text-amber-800 whitespace-nowrap">
                      ເກຣດ {loan.creditAnalysis.riskGrade} ({loan.creditAnalysis.creditScore}/100)
                    </span>
                  )}
                </div>
                {loan.creditAnalysis ? (
                  <div className="text-zinc-600 font-num leading-relaxed">
                    DTI: {loan.creditAnalysis.dtiRatio}% · ລາຍຮັບ {formatCurrency(loan.creditAnalysis.monthlyIncome, cur)}/ເດືອນ
                  </div>
                ) : (
                  <div className="text-zinc-500">ຍັງບໍ່ໄດ້ບັນທຶກຄະແນນ DTI</div>
                )}
              </div>

              <div className="bg-zinc-50/70 border border-zinc-200/80 rounded-xl p-3 space-y-1">
                <div className="flex items-center justify-between gap-2 font-semibold text-zinc-900">
                  <span className="inline-flex items-center gap-1.5">
                    <Landmark className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
                    <span>ຫຼັກຊັບຄ້ຳປະກັນ</span>
                  </span>
                  {loan.collateral && loan.collateral.estimatedValue > 0 && (
                    <span className="font-num text-zinc-700 whitespace-nowrap">
                      LTV {loan.collateral.ltvRatio}%
                    </span>
                  )}
                </div>
                {loan.collateral ? (
                  <div className="text-zinc-600 break-words leading-relaxed" title={loan.collateral.description}>
                    {COLLATERAL_LABELS[loan.collateral.type]} · {loan.collateral.description}
                  </div>
                ) : (
                  <div className="text-zinc-500">ບໍ່ມີຂໍ້ມູນຫຼັກຊັບ</div>
                )}
              </div>
            </div>

            {/* Start Date, Penalty & Progress Bar (No user/staff names) */}
            <div className="pt-1 border-t border-zinc-100 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
                <div className="flex items-center gap-1.5 font-medium text-zinc-800 whitespace-nowrap">
                  <CalendarDays className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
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
                <div className="w-full h-2.5 bg-zinc-200/80 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-amber-600 transition-all duration-300 rounded-full"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Schedule Table Card with Clear Borders, Scroll Hint & Quick PNG Save */}
          <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-2xs">
            <div className="px-4 py-3 border-b border-zinc-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm sm:text-base font-bold text-zinc-900">
                    ຕາຕະລາງຜ່ອນຊຳລະ
                  </h3>
                  <span className="text-xs font-num font-semibold text-zinc-600 whitespace-nowrap">
                    ({loan.schedule.length} ງວດ)
                  </span>
                </div>
                <p className="md:hidden inline-flex items-center gap-1 text-[11px] text-amber-800 font-medium mt-0.5">
                  <ArrowLeftRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>ເລື່ອນຊ້າຍ-ຂວາໃນຕາຕະລາງເພື່ອເບິ່ງຄົບທຸກຖັນ</span>
                </p>
              </div>

              <button
                type="button"
                onClick={handleExportSchedulePng}
                className="btn-tactile min-h-[44px] px-3.5 py-2 bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-xs font-medium rounded-xl inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
              >
                {savedPng ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                    <span>ບັນທຶກຕາຕະລາງ PNG ແລ້ວ</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                    <span>ບັນທຶກຕາຕະລາງເປັນຮູບ (PNG)</span>
                  </>
                )}
              </button>
            </div>

            <div className="overflow-x-auto overscroll-contain">
              <table className="w-full min-w-[640px] text-left border-collapse">
                <thead className="bg-zinc-50 border-b border-zinc-200 text-xs font-semibold text-zinc-700">
                  <tr>
                    <th className="py-3 px-3.5 whitespace-nowrap">ງວດ</th>
                    <th className="py-3 px-3 whitespace-nowrap">ວັນຄົບກຳນົດ</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">ຕົ້ນທຶນ</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">ດອກເບ້ຍ</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">ລວມ / ປັບໃໝ</th>
                    <th className="py-3 px-3.5 whitespace-nowrap">ສະຖານະ</th>
                    {isAdminManager && (
                      <th className="py-3 px-3.5 text-right whitespace-nowrap">ຈັດການ</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-xs sm:text-[13px]">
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
                    const hasPartialPayments =
                      row.partialPayments && row.partialPayments.length > 0;
                    return (
                      <tr
                        key={row.installmentNo}
                        className={
                          row.status === 'paid'
                            ? 'bg-zinc-50/70'
                            : row.status === 'partial'
                              ? 'bg-amber-50/35'
                              : 'hover:bg-amber-50/20'
                        }
                      >
                        <td className="py-3 px-3.5 font-num font-semibold text-zinc-900 whitespace-nowrap align-top">
                          #{row.installmentNo}
                        </td>
                        <td className="py-3 px-3 font-num text-zinc-700 whitespace-nowrap align-top">
                          {formatDateLao(row.dueDate)}
                        </td>
                        <td className="py-3 px-3 text-right font-num text-zinc-800 tabular-nums whitespace-nowrap align-top">
                          {formatCurrency(row.principalDue, cur)}
                        </td>
                        <td className="py-3 px-3 text-right font-num text-emerald-700 tabular-nums whitespace-nowrap align-top">
                          {formatCurrency(row.interestDue, cur)}
                        </td>
                        <td className="py-3 px-3 text-right font-num tabular-nums whitespace-nowrap align-top">
                          <div className="font-semibold text-zinc-900">
                            {formatCurrency(row.totalDue, cur)}
                          </div>
                          {paidBase > 0 && row.status !== 'paid' && (
                            <div className="text-[11px] font-medium text-emerald-700 mt-0.5">
                              ຈ່າຍແລ້ວ {formatCurrency(paidBase, cur)}
                            </div>
                          )}
                          {remDue > 0 && paidBase > 0 && (
                            <div className="text-[11px] font-semibold text-amber-800">
                              ຄ້າງ {formatCurrency(remDue, cur)}
                            </div>
                          )}
                          {lateFee > 0 && (
                            <div className="text-[11px] font-medium text-red-700">
                              +ປັບໃໝ {formatCurrency(lateFee, cur)} ({overdueDays} ວັນ)
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap align-top">
                          {row.status === 'paid' ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>ຈ່າຍແລ້ວ</span>
                            </span>
                          ) : row.status === 'partial' ? (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1 text-amber-800 font-semibold">
                                <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>ຈ່າຍບາງສ່ວນ</span>
                              </span>
                              {overdueDays > 0 && (
                                <div className="text-[11px] text-red-700 font-medium">
                                  ກາຍກຳນົດ {overdueDays} ວັນ
                                </div>
                              )}
                            </div>
                          ) : row.status === 'overdue' || overdueDays > 0 ? (
                            <span className="inline-flex items-center gap-1 text-red-700 font-semibold">
                              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>ກາຍກຳນົດ {overdueDays} ວັນ</span>
                            </span>
                          ) : (
                            <span className="text-zinc-500 font-medium">ລໍຖ້າຊຳລະ</span>
                          )}
                          {hasPartialPayments &&
                            (row.status === 'partial' || row.partialPayments!.length > 1) && (
                              <div className="mt-1 space-y-0.5 text-[11px] text-zinc-500 font-num">
                                {row.partialPayments!.map((pmt) => (
                                  <div key={pmt.id}>
                                    {formatDateLao(pmt.timestamp)}: +{formatCurrency(pmt.amount, cur)}
                                  </div>
                                ))}
                              </div>
                            )}
                        </td>
                        {isAdminManager && (
                          <td className="py-2.5 px-3.5 text-right whitespace-nowrap align-top">
                            <div className="inline-flex items-center gap-2">
                              {onEditInstallment && (
                                <button
                                  type="button"
                                  onClick={() => onEditInstallment(loan, row)}
                                  title="ແກ້ໄຂງວດຊຳລະ"
                                  className="btn-tactile min-h-[44px] px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                  <span>ແກ້ໄຂ</span>
                                </button>
                              )}
                              {(row.status === 'paid' ||
                                row.status === 'partial' ||
                                (row.paidAmount ?? 0) > 0) &&
                                onDeleteInstallmentPayment && (
                                  <button
                                    type="button"
                                    onClick={() => onDeleteInstallmentPayment(loan, row)}
                                    title="ລຶບປະຫວັດການຊຳລະງວດນີ້"
                                    className="btn-tactile min-h-[44px] px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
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
        </div>

        {/* Footer Actions */}
        {loan.status !== 'closed' && (
          <div className="p-3.5 sm:p-4 border-t border-zinc-200 bg-white flex flex-col sm:flex-row gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onCollectPayment(loan);
              }}
              className="btn-tactile flex-1 min-h-[46px] px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-sm font-medium rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer"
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
              className="btn-tactile flex-1 min-h-[46px] px-4 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-sm font-medium rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>ຊຳລະປິດບັນຊີກ່ອນກຳນົດ</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
