import { AuditEntry, LoanContract, StaffOfficer } from '../types/loan';
import {
  deriveLoanStatus,
  generateAmortizationSchedule,
  getTodayIso,
  shiftDaysIso,
} from '../utils/loanMath';

export const STAFF_OFFICERS: StaffOfficer[] = [
  {
    id: 'STF-001',
    name: 'ທ້າວ ບຸນມີ ໄຊຍະວົງ',
    role: 'ພະນັກງານສິນເຊື່ອພາກສະໜາມ',
    branch: 'ສາຂານະຄອນຫຼວງວຽງຈັນ',
    pin: '1234',
  },
  {
    id: 'STF-002',
    name: 'ນາງ ຄຳຫຼ້າ ພົມມະຈັນ',
    role: 'ຜູ້ຈັດການສາຂາ',
    branch: 'ສາຂານະຄອນຫຼວງວຽງຈັນ',
    pin: '1234',
  },
];

function buildSeedContract(
  id: string,
  customerName: string,
  customerPhone: string,
  villageDistrict: string,
  purpose: string,
  principalAmount: number,
  monthlyInterestRate: number,
  termCount: number,
  interestMethod: 'flat' | 'reducing',
  frequency: 'monthly' | 'daily',
  startDate: string,
  paidCount: number,
  officerName: string,
  todayIso: string
): LoanContract {
  const rawSchedule = generateAmortizationSchedule({
    principalAmount,
    monthlyInterestRate,
    termCount,
    interestMethod,
    frequency,
    startDate,
  });

  let totalPrincipalPaid = 0;
  let totalInterestPaid = 0;

  const schedule = rawSchedule.map((row, idx) => {
    if (idx < paidCount) {
      totalPrincipalPaid += row.principalDue;
      totalInterestPaid += row.interestDue;
      return {
        ...row,
        status: 'paid' as const,
        paidAmount: row.totalDue,
        paidAt: `${row.dueDate}T10:15:00`,
      };
    }
    if (row.dueDate < todayIso) {
      return { ...row, status: 'overdue' as const };
    }
    return row;
  });

  return {
    id,
    customerName,
    customerPhone,
    villageDistrict,
    purpose,
    principalAmount,
    monthlyInterestRate,
    termCount,
    interestMethod,
    frequency,
    startDate,
    createdAt: `${startDate}T09:00:00`,
    createdBy: 'STF-001',
    officerName,
    schedule,
    status: deriveLoanStatus(schedule, todayIso),
    totalInterestPaid,
    totalPrincipalPaid,
  };
}

export function createInitialLoans(): LoanContract[] {
  const today = getTodayIso();

  return [
    // 1. Due in 2 days (Proactive 3-day alert)
    buildSeedContract(
      'LN-2026-0104',
      'ນາງ ສົມໃຈ ວົງສະຫວັນ',
      '020 5541 2890',
      'ບ້ານ ໂພນຕ້ອງ, ຈັນທະບູລີ',
      'ທຶນໝູນວຽນຮ້ານຂາຍເຄື່ອງຍ່ອຍ',
      24000000,
      2.2,
      12,
      'reducing',
      'monthly',
      shiftDaysIso(today, -88),
      2,
      'ທ້າວ ບຸນມີ ໄຊຍະວົງ',
      today
    ),
    // 2. Due in 5 days (Proactive 7-day alert)
    buildSeedContract(
      'LN-2026-0109',
      'ທ້າວ ວິໄລພອນ ແກ້ວມະນີ',
      '020 7782 1104',
      'ບ້ານ ດົງໂດກ, ໄຊທານີ',
      'ຂະຫຍາຍອູ່ສ້ອມແປງລົດຈັກ',
      18000000,
      1.8,
      10,
      'flat',
      'monthly',
      shiftDaysIso(today, -55),
      1,
      'ທ້າວ ບຸນມີ ໄຊຍະວົງ',
      today
    ),
    // 3. Daily loan due tomorrow (Proactive 3-day alert)
    buildSeedContract(
      'LN-2026-0115',
      'ນາງ ບົວຄຳ ສີປະເສີດ',
      '020 9914 3302',
      'ຕະຫຼາດເຊົ້າ, ສີສັດຕະນາກ',
      'ທຶນຂາຍຜັກ ແລະ ອາຫານສົດລາຍວັນ',
      6000000,
      3.0,
      30,
      'flat',
      'daily',
      shiftDaysIso(today, -14),
      14,
      'ທ້າວ ບຸນມີ ໄຊຍະວົງ',
      today
    ),
    // 4. Overdue by 6 days
    buildSeedContract(
      'LN-2026-0092',
      'ທ້າວ ຄຳພັນ ລາດຊະວົງ',
      '020 2231 8741',
      'ບ້ານ ທ່າງ່ອນ, ໄຊທານີ',
      'ກະສິກຳປູກຜັກອິນຊີ',
      30000000,
      2.0,
      12,
      'reducing',
      'monthly',
      shiftDaysIso(today, -96),
      2,
      'ນາງ ຄຳຫຼ້າ ພົມມະຈັນ',
      today
    ),
    // 5. NPL (Overdue > 30 days)
    buildSeedContract(
      'LN-2026-0061',
      'ທ້າວ ສີທົນ ພັນທະວົງ',
      '020 5820 4419',
      'ບ້ານ ນາຊາຍທອງ, ນາຊາຍທອງ',
      'ຊື້ລົດຂົນສົ່ງສິນຄ້າຂະໜາດນ້ອຍ',
      45000000,
      2.5,
      12,
      'reducing',
      'monthly',
      shiftDaysIso(today, -160),
      3,
      'ນາງ ຄຳຫຼ້າ ພົມມະຈັນ',
      today
    ),
    // 6. Healthy active loan
    buildSeedContract(
      'LN-2026-0122',
      'ນາງ ມະນີວັນ ຈັນທະລາ',
      '020 5510 9921',
      'ບ້ານ ວັດໄຕ, ສີໂຄດຕະບອງ',
      'ຮ້ານຕັດຫຍິບ ແລະ ແຟຊັ່ນ',
      15000000,
      1.9,
      6,
      'reducing',
      'monthly',
      shiftDaysIso(today, -12),
      0,
      'ທ້າວ ບຸນມີ ໄຊຍະວົງ',
      today
    ),
    // 7. Closed loan (paid off completely)
    buildSeedContract(
      'LN-2025-0048',
      'ນາງ ແສງດາວ ບຸນທະວີ',
      '020 2890 1122',
      'ບ້ານ ໜອງບອນ, ໄຊເສດຖາ',
      'ຮ້ານກາເຟ ແລະ ເບເກີຣີ',
      12000000,
      2.0,
      6,
      'flat',
      'monthly',
      shiftDaysIso(today, -190),
      6,
      'ນາງ ຄຳຫຼ້າ ພົມມະຈັນ',
      today
    ),
  ];
}

export function createInitialAuditLog(): AuditEntry[] {
  const today = getTodayIso();
  return [
    {
      id: 'AUD-9014',
      timestamp: `${shiftDaysIso(today, -1)}T15:42:00`,
      officerId: 'STF-001',
      officerName: 'ທ້າວ ບຸນມີ ໄຊຍະວົງ',
      officerRole: 'ພະນັກງານສິນເຊື່ອພາກສະໜາມ',
      actionType: 'COLLECT_PAYMENT',
      loanId: 'LN-2026-0115',
      customerName: 'ນາງ ບົວຄຳ ສີປະເສີດ',
      summary: 'ຮັບຊຳລະງວດທີ 14 (ລາຍວັນ) ຜ່ານເງິນສົດ',
      amount: 206000,
      verifiedMethod: 'PIN',
    },
    {
      id: 'AUD-9013',
      timestamp: `${shiftDaysIso(today, -3)}T11:20:00`,
      officerId: 'STF-002',
      officerName: 'ນາງ ຄຳຫຼ້າ ພົມມະຈັນ',
      officerRole: 'ຜູ້ຈັດການສາຂາ',
      actionType: 'COLLECT_PAYMENT',
      loanId: 'LN-2025-0048',
      customerName: 'ນາງ ແສງດາວ ບຸນທະວີ',
      summary: 'ຮັບຊຳລະງວດສຸດທ້າຍ (ງວດທີ 6) ປິດສັນຍາສຳເລັດ',
      amount: 2240000,
      verifiedMethod: 'BIOMETRIC',
    },
    {
      id: 'AUD-9012',
      timestamp: `${shiftDaysIso(today, -12)}T09:15:00`,
      officerId: 'STF-001',
      officerName: 'ທ້າວ ບຸນມີ ໄຊຍະວົງ',
      officerRole: 'ພະນັກງານສິນເຊື່ອພາກສະໜາມ',
      actionType: 'CREATE_LOAN',
      loanId: 'LN-2026-0122',
      customerName: 'ນາງ ມະນີວັນ ຈັນທະລາ',
      summary: 'ສ້າງສັນຍາສິນເຊື່ອໃໝ່ (ຫຼຸດຕົ້ນຫຼຸດດອກ 6 ເດືອນ, 1.9%/ເດືອນ)',
      amount: 15000000,
      verifiedMethod: 'SYSTEM',
    },
  ];
}
