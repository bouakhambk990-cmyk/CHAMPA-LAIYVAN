import { AlertCircle, AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
import { LoanStatus } from '../types/loan';

interface StatusTextProps {
  status: LoanStatus;
  daysDelta?: number;
}

export function StatusText({ status, daysDelta }: StatusTextProps) {
  switch (status) {
    case 'active':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>ປົກກະຕິ</span>
        </span>
      );
    case 'due_soon':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            {typeof daysDelta === 'number' && daysDelta === 0
              ? 'ຮອດກຳນົດມື້ນີ້'
              : typeof daysDelta === 'number' && daysDelta > 0
                ? `ອີກ ${daysDelta} ວັນຮອດກຳນົດ`
                : 'ໃກ້ຮອດກຳນົດ'}
          </span>
        </span>
      );
    case 'overdue':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-700 whitespace-nowrap">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            {typeof daysDelta === 'number' && daysDelta < 0
              ? `ກາຍກຳນົດ ${Math.abs(daysDelta)} ວັນ`
              : 'ກາຍກຳນົດຊຳລະ'}
          </span>
        </span>
      );
    case 'npl':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            {typeof daysDelta === 'number' && daysDelta < 0
              ? `ໜີ້ເສຍ NPL (${Math.abs(daysDelta)} ວັນ)`
              : 'ໜີ້ເສຍ (NPL)'}
          </span>
        </span>
      );
    case 'closed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>ປິດບັນຊີແລ້ວ</span>
        </span>
      );
  }
}
