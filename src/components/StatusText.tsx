import { AlertCircle, AlertTriangle, CheckCircle2, Clock, RefreshCw } from 'lucide-react';
import { LoanStatus } from '../types/loan';

interface StatusTextProps {
  status: LoanStatus;
  daysDelta?: number;
  compact?: boolean;
  isRolledOver?: boolean;
}

export function StatusText({
  status,
  daysDelta,
  compact = false,
  isRolledOver = false,
}: StatusTextProps) {
  switch (status) {
    case 'active':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-sky-50/90 text-[#0369A1] border border-sky-200/80 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>ປົກກະຕິ</span>
        </span>
      );
    case 'due_soon':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50/90 text-[#B45309] border border-amber-200/80 whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            {compact
              ? 'ໃກ້ກຳນົດ'
              : typeof daysDelta === 'number' && daysDelta === 0
                ? 'ຮອດກຳນົດມື້ນີ້'
                : typeof daysDelta === 'number' && daysDelta > 0
                  ? `ອີກ ${daysDelta} ວັນ`
                  : 'ໃກ້ກຳນົດ'}
          </span>
        </span>
      );
    case 'overdue':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-orange-50/90 text-[#C2410C] border border-orange-200/80 whitespace-nowrap">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            {compact
              ? 'ຄ້າງຈ່າຍ'
              : typeof daysDelta === 'number' && daysDelta < 0
                ? `ກາຍ ${Math.abs(daysDelta)} ວັນ`
                : 'ຄ້າງຈ່າຍ'}
          </span>
        </span>
      );
    case 'npl':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-50/90 text-[#B91C1C] border border-red-200/80 whitespace-nowrap">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            {compact
              ? 'ໜີ້ເສຍ'
              : typeof daysDelta === 'number' && daysDelta < 0
                ? `NPL ${Math.abs(daysDelta)} ວັນ`
                : 'ໜີ້ເສຍ'}
          </span>
        </span>
      );
    case 'closed':
      if (isRolledOver) {
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50/95 text-[#B45309] border border-amber-300/80 whitespace-nowrap">
            <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{compact ? 'ອ່ວຍບັນຊີ' : 'ສຳເລັດ / ອ່ວຍບັນຊີ'}</span>
          </span>
        );
      }
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50/90 text-[#047857] border border-emerald-200/80 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>ສຳເລັດ</span>
        </span>
      );
  }
}
