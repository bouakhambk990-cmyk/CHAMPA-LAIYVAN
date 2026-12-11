import { Delete, Fingerprint, Lock, ShieldCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CurrencyCode } from '../types/loan';
import { formatCurrency } from '../utils/loanMath';

interface PinVerificationModalProps {
  isOpen: boolean;
  title: string;
  subtitle: string;
  amount: number;
  currency?: CurrencyCode;
  actionSummary?: string;
  securityNote?: string;
  expectedPin: string;
  officerName: string;
  onCancel: () => void;
  onVerified: (method: 'PIN' | 'BIOMETRIC') => void;
}

export function PinVerificationModal({
  isOpen,
  title,
  subtitle,
  amount,
  currency = 'LAK',
  actionSummary,
  securityNote,
  expectedPin,
  officerName,
  onCancel,
  onVerified,
}: PinVerificationModalProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [biometricScanning, setBiometricScanning] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setPin('');
      setError(null);
      setBiometricScanning(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleDigit = (digit: string) => {
    if (pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    setError(null);

    if (next.length === 4) {
      if (next === expectedPin) {
        onVerified('PIN');
      } else {
        setError('ລະຫັດ PIN ບໍ່ຖືກຕ້ອງ ກະລຸນາລອງໃໝ່');
        setTimeout(() => setPin(''), 350);
      }
    }
  };

  const handleBackspace = () => {
    setPin((prev) => prev.slice(0, -1));
    setError(null);
  };

  const handleBiometric = () => {
    setBiometricScanning(true);
    setError(null);
    setTimeout(() => {
      setBiometricScanning(false);
      onVerified('BIOMETRIC');
    }, 450);
  };

  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/40 backdrop-blur-sm p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-modal-title"
    >
      <div className="w-[95vw] sm:w-full sm:max-w-sm bg-white/88 backdrop-blur-2xl rounded-3xl border border-white/90 p-4 sm:p-6 space-y-5 max-h-[88vh] overflow-y-auto overscroll-contain shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-50/90 text-[#B45309] border border-amber-200/80 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="pin-modal-title" className="text-base font-bold text-[#18181B]">
                {title}
              </h2>
              <p className="text-xs text-[#4B5563] mt-0.5 break-words">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="ປິດໜ້າຕ່າງຢືນຢັນ"
            className="btn-tactile min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-white/80 border border-white/90 text-[#4B5563] hover:text-[#18181B] hover:bg-white cursor-pointer shrink-0 shadow-xs"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="bg-amber-50/85 border border-amber-200/80 rounded-2xl p-3.5 text-center space-y-1">
          <div className="text-xs text-[#4B5563]">ພະນັກງານຜູ້ຢືນຢັນ: {officerName}</div>
          {actionSummary ? (
            <div className="text-sm font-bold text-[#DC2626]">{actionSummary}</div>
          ) : (
            <div className="text-xl font-bold text-[#18181B] font-num tabular-nums">{formatCurrency(amount, currency)}</div>
          )}
        </div>

        {/* 4-dot PIN display */}
        <div className="space-y-2 text-center">
          <div className="flex items-center justify-center gap-3.5 py-2">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className={`w-4 h-4 rounded-full border-2 transition-colors ${
                  pin.length > idx
                    ? 'bg-[#18181B] border-[#18181B]'
                    : 'bg-white/85 border-zinc-300'
                }`}
              />
            ))}
          </div>
          {error ? (
            <p className="text-xs font-medium text-[#DC2626]">{error}</p>
          ) : (
            <p className="text-xs text-[#4B5563]">
              ປ້ອນລະຫັດ PIN 4 ຫຼັກເພື່ອຢືນຢັນ (PIN ທົດສອບ: <span className="font-num font-semibold text-[#18181B]">1234</span>)
            </p>
          )}
        </div>

        {/* Numeric Keypad optimized for 44px+ mobile touch */}
        <div className="grid grid-cols-3 gap-2.5">
          {digits.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleDigit(d)}
              className="btn-tactile min-h-[50px] rounded-2xl bg-white/80 hover:bg-white border border-white/90 text-lg font-num font-semibold text-[#18181B] cursor-pointer shadow-xs"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={handleBiometric}
            disabled={biometricScanning}
            className="btn-tactile min-h-[50px] rounded-2xl bg-emerald-50/90 hover:bg-emerald-100/90 border border-emerald-200/80 text-[#047857] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer"
          >
            <Fingerprint className="w-5 h-5" aria-hidden="true" />
            <span>{biometricScanning ? 'ກຳລັງສະແກນ' : 'ລາຍນິ້ວມື'}</span>
          </button>
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="btn-tactile min-h-[50px] rounded-2xl bg-white/80 hover:bg-white border border-white/90 text-lg font-num font-semibold text-[#18181B] cursor-pointer shadow-xs"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="ລຶບຕົວເລກ"
            className="btn-tactile min-h-[50px] rounded-2xl bg-white/80 hover:bg-white border border-white/90 text-[#4B5563] hover:text-[#18181B] flex items-center justify-center cursor-pointer shadow-xs"
          >
            <Delete className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#4B5563] pt-1">
          <ShieldCheck className="w-3.5 h-3.5 text-[#047857] shrink-0" aria-hidden="true" />
          <span>{securityNote || 'ປ້ອງກັນການກົດຮັບເງິນຜິດພາດ'}</span>
        </div>
      </div>
    </div>
  );
}
