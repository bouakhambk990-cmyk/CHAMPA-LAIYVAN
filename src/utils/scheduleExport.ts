import * as XLSX from 'xlsx';
import {
  CurrencyCode,
  InstallmentRow,
  InterestMethod,
  InterestRateBasis,
} from '../types/loan';
import {
  calculateEffectiveInterestRatePct,
  computeScheduleRunningBalances,
  CURRENCY_CONFIG,
  formatDateLao,
  getRateBasisDisplayText,
  resolveCurrency,
} from './loanMath';

export interface ExportScheduleExcelParams {
  title?: string;
  contractId?: string;
  customerName?: string;
  currency?: CurrencyCode;
  principalAmount: number;
  interestRate: number;
  interestRateBasis?: InterestRateBasis;
  interestMethod: InterestMethod;
  frequencyLabel: string;
  startDate: string;
  schedule: InstallmentRow[];
}

function getRowStatusLabelLao(status: InstallmentRow['status']): string {
  if (status === 'paid') return 'ຈ່າຍແລ້ວ';
  if (status === 'partial') return 'ຈ່າຍບາງສ່ວນ';
  if (status === 'overdue') return 'ກາຍກຳນົດ';
  return 'ລໍຖ້າຊຳລະ';
}

export function exportScheduleToExcel(params: ExportScheduleExcelParams): void {
  const {
    title = 'ຕາຕະລາງຜ່ອນຊຳລະ',
    contractId,
    customerName,
    principalAmount,
    interestRate,
    interestRateBasis = 'monthly',
    interestMethod,
    frequencyLabel,
    startDate,
    schedule,
  } = params;

  const cur = resolveCurrency(params.currency);
  const curLabel = CURRENCY_CONFIG[cur].label;
  const balances = computeScheduleRunningBalances(schedule);

  const totalPrincipal = schedule.reduce((s, r) => s + Math.round(r.principalDue), 0);
  const totalInterest = schedule.reduce((s, r) => s + Math.round(r.interestDue), 0);
  const totalPayable = schedule.reduce((s, r) => s + Math.round(r.totalDue), 0);
  const effectivePct = calculateEffectiveInterestRatePct(totalPrincipal || principalAmount, totalInterest);

  const methodLabel =
    interestMethod === 'flat' ? 'ຄົງທີ່ (Flat Rate)' : 'ຫຼຸດຕົ້ນຫຼຸດດອກ (Reducing)';
  const rateText = getRateBasisDisplayText(interestRate, interestRateBasis);

  const rows: (string | number)[][] = [
    [`ຈຳປາ ລາຍວັນ (CHAMPA LAIYVAN) — ${title}`],
    [
      'ລະຫັດສັນຍາ:',
      contractId?.trim() || 'ຕົວຢ່າງຈຳລອງ',
      'ຊື່ລູກຄ້າ:',
      customerName?.trim() || '-',
      'ວັນທີເລີ່ມສັນຍາ:',
      formatDateLao(startDate),
    ],
    [
      'ສະກຸນເງິນ:',
      curLabel,
      'ວົງເງິນຕົ້ນທຶນ:',
      Math.round(principalAmount),
      'ອັດຕາດອກເບ້ຍ:',
      `${rateText} · ${methodLabel} (ທຽບເທົ່າ ${effectivePct}%)`,
    ],
    [
      'ຮອບການຈ່າຍ:',
      frequencyLabel,
      'ຈຳນວນງວດ:',
      schedule.length,
      'ດອກເບ້ຍລວມ:',
      totalInterest,
    ],
    [],
    [
      'ງວດທີ',
      'ວັນທີຈ່າຍ',
      'ຕົ້ນທຶນຕໍ່ງວດ',
      'ດອກເບ້ຍຕໍ່ງວດ',
      'ຍອດລວມຈ່າຍຕໍ່ງວດ',
      'ຍອດຄ້າງຕົ້ນທຶນ',
      'ຍອດຄ້າງດອກເບ້ຍ',
      'ຍອດລວມຄ້າງ',
      'ສະຖານະ',
    ],
  ];

  const dataStartRowIdx = rows.length;
  schedule.forEach((row, idx) => {
    const bal = balances[idx] ?? {
      remainingPrincipalAfter: 0,
      remainingInterestAfter: 0,
      remainingTotalAfter: 0,
    };
    rows.push([
      row.installmentNo,
      formatDateLao(row.dueDate),
      Math.round(row.principalDue),
      Math.round(row.interestDue),
      Math.round(row.totalDue),
      bal.remainingPrincipalAfter,
      bal.remainingInterestAfter,
      bal.remainingTotalAfter,
      getRowStatusLabelLao(row.status),
    ]);
  });

  const summaryRowIdx = rows.length;
  rows.push([
    'ລວມທັງໝົດ',
    `${schedule.length} ງວດ`,
    totalPrincipal,
    totalInterest,
    totalPayable,
    0,
    0,
    0,
    '',
  ]);

  const ws = XLSX.utils.aoa_to_sheet(rows);

  // Format numeric currency cells with thousand separators
  const numCols = [2, 3, 4, 5, 6, 7];
  for (let r = dataStartRowIdx; r <= summaryRowIdx; r++) {
    for (const c of numCols) {
      const cellRef = XLSX.utils.encode_cell({ r, c });
      const cell = ws[cellRef];
      if (cell && typeof cell.v === 'number') {
        cell.z = '#,##0';
      }
    }
  }
  // Format header numeric values (principal row 2 col 3, total interest row 3 col 5)
  for (const pos of [
    { r: 2, c: 3 },
    { r: 3, c: 5 },
  ]) {
    const cellRef = XLSX.utils.encode_cell(pos);
    const cell = ws[cellRef];
    if (cell && typeof cell.v === 'number') {
      cell.z = '#,##0';
    }
  }

  ws['!cols'] = [
    { wch: 12 },
    { wch: 16 },
    { wch: 18 },
    { wch: 18 },
    { wch: 20 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 16 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'ຕາຕະລາງຜ່ອນຊຳລະ');

  const safeId = (contractId || 'preview')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-');
  XLSX.writeFile(wb, `champa-schedule-${safeId}.xlsx`);
}
