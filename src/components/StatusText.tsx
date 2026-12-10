import { AlertCircle, AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
import { LoanStatus } from '../types/loan';

interface StatusTextProps {
  status: LoanStatus;
  daysDelta?: number;
  compact?: boolean;
}

export function StatusText({ status, daysDelta, compact = false }: StatusTextProps) {
  switch (status) {
    case 'active':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/12 text-emerald-800 border border-emerald-500/20 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>ປົກກະຕິ</span>
        </span>
      );
    case 'due_soon':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-900 border border-amber-500/25 whitespace-nowrap">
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
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-orange-500/15 text-orange-800 border border-orange-500/25 whitespace-nowrap">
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
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-500/15 text-red-800 border border-red-500/25 whitespace-nowrap">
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
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-800 border border-emerald-500/25 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>ສຳເລັດ</span>
        </span>
      );
  }
}
