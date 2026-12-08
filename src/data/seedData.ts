import { AuditEntry, CollateralType, LoanContract, StaffOfficer } from '../types/loan';
import {
  calculateCreditAnalysis,
  deriveLoanStatus,
  generateAmortizationSchedule,
  getTodayIso,
  shiftDaysIso,
} from '../utils/loanMath';

export const SEED_LOAN_IDS: readonly string[] = [
  'LN-2026-0104',
  'LN-2026-0109',
  'LN-2026-0115',
  'LN-2026-0092',
  'LN-2026-0061',
  'LN-2026-0122',
  'LN-2026-0129',
  'LN-2025-0048',
];

export const SEED_AUDIT_IDS: readonly string[] = [
  'AUD-9015',
  'AUD-9014',
  'AUD-9013',
  'AUD-9012',
];

export const STAFF_OFFICERS: StaffOfficer[] = [
  {
    id: 'STF-001',
    name: 'ທ້າວ ບຸນມີ ໄຊຍະວົງ',
    roleCode: 'officer',
    role: 'ພະນັກງານສິນເຊື່ອພາກສະໜາມ',
    branch: 'ສາຂານະຄອນຫຼວງວຽງຈັນ',
    pin: '1234',
  },
  {
    id: 'STF-003',
    name: 'ນາງ ວັນດີ ແສງມະນີ',
    roleCode: 'reviewer',
    role: 'ຜູ້ກວດກາ ແລະ ການເງິນ',
    branch: 'ສາຂານະຄອນຫຼວງວຽງຈັນ',
    pin: '1234',
  },
  {
    id: 'STF-002',
    name: 'ນາງ ຄຳຫຼ້າ ພົມມະຈັນ',
    roleCode: 'manager',
    role: 'ຜູ້ຈັດການສາຂາ',
    branch: 'ສາຂານະຄອນຫຼວງວຽງຈັນ',
    pin: '1234',
  },
];

interface SeedExtra {
  monthlyIncome: number;
  monthlyExpenses: number;
  collateralType: CollateralType;
  collateralDesc: string;
  collateralValue: number;
  approvalStatus?: 'pending_review' | 'reviewed' | 'approved';
}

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
  todayIso: string,
  extra: SeedExtra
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

  const firstDue = rawSchedule[0]?.totalDue ?? 0;
  const monthlyEquivalent = frequency === 'daily' ? firstDue * 30 : firstDue;
  const creditAnalysis = calculateCreditAnalysis({
    monthlyIncome: extra.monthlyIncome,
    monthlyExpenses: extra.monthlyExpenses,
    monthlyInstallmentEquivalent: monthlyEquivalent,
    principalAmount,
    collateralValue: extra.collateralValue,
    collateralType: extra.collateralType,
  });

  const ltvRatio =
    extra.collateralValue > 0
      ? Math.round((principalAmount / extra.collateralValue) * 1000) / 10
      : 100;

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
    totalLateFeePaid: 0,
    dailyPenaltyRate: 0.15,
    creditAnalysis,
    collateral: {
      type: extra.collateralType,
      description: extra.collateralDesc,
      estimatedValue: extra.collateralValue,
      ltvRatio,
      verified: true,
    },
    approvalStatus: extra.approvalStatus ?? 'approved',
    reviewedBy: 'ນາງ ວັນດີ ແສງມະນີ',
    approvedBy: extra.approvalStatus === 'pending_review' ? undefined : 'ນາງ ຄຳຫຼ້າ ພົມມະຈັນ',
    approvedAt: extra.approvalStatus === 'pending_review' ? undefined : `${startDate}T11:30:00`,
  };
}

export function createInitialLoans(): LoanContract[] {
  const today = getTodayIso();

  return [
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
      today,
      {
        monthlyIncome: 11500000,
        monthlyExpenses: 2500000,
        collateralType: 'land_title',
        collateralDesc: 'ໃບຕາດິນຂອບທອງ ເລກທີ 418/ຈທບ (ເນື້ອທີ່ 320 ຕມ)',
        collateralValue: 65000000,
      }
    ),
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
      today,
      {
        monthlyIncome: 9000000,
        monthlyExpenses: 2000000,
        collateralType: 'vehicle_reg',
        collateralDesc: 'ໃບທະບຽນລົດກະບະ Hilux Vigo ປີ 2019 (ກກ 4421)',
        collateralValue: 45000000,
      }
    ),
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
      today,
      {
        monthlyIncome: 12000000,
        monthlyExpenses: 2200000,
        collateralType: 'guarantor',
        collateralDesc: 'ຜູ້ຄ້ຳປະກັນ: ທ້າວ ຄຳໃສ ສີປະເສີດ (ເຈົ້າຂອງຮ້ານຕະຫຼາດເຊົ້າ)',
        collateralValue: 10000000,
      }
    ),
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
      today,
      {
        monthlyIncome: 8200000,
        monthlyExpenses: 2600000,
        collateralType: 'land_title',
        collateralDesc: 'ໃບຕາດິນສວນ ບ້ານ ທ່າງ່ອນ ເລກທີ 1102/ຊທນ',
        collateralValue: 55000000,
      }
    ),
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
      today,
      {
        monthlyIncome: 9500000,
        monthlyExpenses: 3200000,
        collateralType: 'vehicle_reg',
        collateralDesc: 'ທະບຽນລົດບັນທຸກ Kia 1.5 ໂຕນ (ບກ 7782)',
        collateralValue: 52000000,
      }
    ),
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
      today,
      {
        monthlyIncome: 11000000,
        monthlyExpenses: 1800000,
        collateralType: 'savings_asset',
        collateralDesc: 'ປຶ້ມເງິນຝາກຄ້ຳປະກັນ 20,000,000 ກີບ',
        collateralValue: 20000000,
      }
    ),
    buildSeedContract(
      'LN-2026-0129',
      'ທ້າວ ປະເສີດ ບຸນມາ',
      '020 9123 7781',
      'ບ້ານ ດອນກອຍ, ສີສັດຕະນາກ',
      'ທຶນນຳເຂົ້າອຸປະກອນກໍ່ສ້າງ',
      35000000,
      2.1,
      12,
      'reducing',
      'monthly',
      today,
      0,
      'ທ້າວ ບຸນມີ ໄຊຍະວົງ',
      today,
      {
        monthlyIncome: 10500000,
        monthlyExpenses: 3100000,
        collateralType: 'land_title',
        collateralDesc: 'ໃບຕາດິນ ບ້ານ ດອນກອຍ ເລກທີ 890/ສສນ',
        collateralValue: 60000000,
        approvalStatus: 'pending_review',
      }
    ),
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
      today,
      {
        monthlyIncome: 10000000,
        monthlyExpenses: 2000000,
        collateralType: 'savings_asset',
        collateralDesc: 'ຄຳຮູບປະພັນ ແລະ ອຸປະກອນຮ້ານກາເຟ',
        collateralValue: 22000000,
      }
    ),
  ];
}

export function createInitialAuditLog(): AuditEntry[] {
  const today = getTodayIso();
  return [
    {
      id: 'AUD-9015',
      timestamp: `${today}T09:10:00`,
      officerId: 'STF-001',
      officerName: 'ທ້າວ ບຸນມີ ໄຊຍະວົງ',
      officerRole: 'ພະນັກງານສິນເຊື່ອພາກສະໜາມ',
      actionType: 'CREATE_LOAN',
      loanId: 'LN-2026-0129',
      customerName: 'ທ້າວ ປະເສີດ ບຸນມາ',
      summary: 'ສົ່ງຄຳຮ້ອງຂໍກູ້ຢືມລໍຖ້າກວດກາ ແລະ ອະນຸມັດ (35,000,000 ₭ · ໃບຕາດິນ)',
      amount: 35000000,
      verifiedMethod: 'SYSTEM',
    },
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
