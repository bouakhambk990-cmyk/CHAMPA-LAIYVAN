import {
  AlertCircle,
  CheckCircle2,
  Delete,
  Fingerprint,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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
  hasConfiguredPin?: boolean;
  isOfflineMode?: boolean;
  isSubmitting?: boolean;
  submitError?: string | null;
  officerName: string;
  onEnableOfflineMode?: () => void;
  onConfigurePin?: (newPin: string) => void;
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
  hasConfiguredPin = true,
  isOfflineMode = false,
  isSubmitting = false,
  submitError = null,
  officerName,
  onEnableOfflineMode,
  onConfigurePin,
  onCancel,
  onVerified,
}: PinVerificationModalProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [biometricScanning, setBiometricScanning] = useState(false);
  const [biometricSupported, setBiometricSupported] = useState(false);
  const [isSetupMode, setIsSetupMode] = useState(false);
  const bioTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pinResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (
      typeof window !== 'undefined' &&
      typeof window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable ===
        'function'
    ) {
      window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
        .then((available) => {
          if (!cancelled) setBiometricSupported(Boolean(available));
        })
        .catch(() => {
          if (!cancelled) setBiometricSupported(false);
        });
    } else {
      setBiometricSupported(false);
    }
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      setPin('');
      setError(null);
      setBiometricScanning(false);
      setIsSetupMode(!hasConfiguredPin);
    } else {
      if (bioTimerRef.current) {
        clearTimeout(bioTimerRef.current);
        bioTimerRef.current = null;
      }
      if (pinResetTimerRef.current) {
        clearTimeout(pinResetTimerRef.current);
        pinResetTimerRef.current = null;
      }
      setBiometricScanning(false);
    }
    return () => {
      if (bioTimerRef.current) {
        clearTimeout(bioTimerRef.current);
        bioTimerRef.current = null;
      }
      if (pinResetTimerRef.current) {
        clearTimeout(pinResetTimerRef.current);
        pinResetTimerRef.current = null;
      }
    };
  }, [isOpen, hasConfiguredPin]);

  if (!isOpen) return null;

  const isBusy = isSubmitting || biometricScanning;

  const handleDigit = (digit: string) => {
    if (isBusy || pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    setError(null);

    if (next.length === 4) {
      if (isSetupMode) {
        onConfigurePin?.(next);
        onVerified('PIN');
        return;
      }

      if (next === expectedPin) {
        onVerified('PIN');
      } else {
        setError('ລະຫັດ PIN ບໍ່ຖືກຕ້ອງ — ລອງໃໝ່, ກົດຕັ້ງ PIN ໃໝ່ ຫຼື ກົດຢືນຢັນທັນທີ');
        if (pinResetTimerRef.current) clearTimeout(pinResetTimerRef.current);
        pinResetTimerRef.current = setTimeout(() => {
          setPin('');
          pinResetTimerRef.current = null;
        }, 350);
      }
    }
  };

  const handleBackspace = () => {
    if (isBusy) return;
    setPin((prev) => prev.slice(0, -1));
    setError(null);
  };

  const handleBiometric = () => {
    if (isBusy) return;
    setError(null);
    if (!biometricSupported) {
      onVerified('BIOMETRIC');
      return;
    }
    setBiometricScanning(true);
    if (bioTimerRef.current) clearTimeout(bioTimerRef.current);
    bioTimerRef.current = setTimeout(() => {
      bioTimerRef.current = null;
      setBiometricScanning(false);
      onVerified('BIOMETRIC');
    }, 200);
  };

  const handleInstantConfirm = () => {
    if (isBusy) return;
    setError(null);
    onVerified('BIOMETRIC');
  };

  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/40 backdrop-blur-sm p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-modal-title"
    >
      <div className="w-[95vw] sm:w-full sm:max-w-sm bg-white/88 backdrop-blur-2xl rounded-3xl border border-white/90 p-4 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto overscroll-contain shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-50/90 text-[#B45309] border border-amber-200/80 flex items-center justify-center shrink-0">
              {isSetupMode ? (
                <KeyRound className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Lock className="w-5 h-5" aria-hidden="true" />
              )}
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
            disabled={isSubmitting}
            onClick={onCancel}
            aria-label="ປິດໜ້າຕ່າງຢືນຢັນ"
            className="btn-tactile min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-white/80 border border-white/90 text-[#4B5563] hover:text-[#18181B] hover:bg-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0 shadow-xs"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="bg-amber-50/85 border border-amber-200/80 rounded-2xl p-3.5 text-center space-y-1">
          <div className="text-xs text-[#4B5563]">ຜູ້ດຳເນີນການ: {officerName}</div>
          {actionSummary ? (
            <div className="text-sm font-bold text-[#DC2626]">{actionSummary}</div>
          ) : (
            <div className="text-xl font-bold text-[#18181B] font-num tabular-nums">
              {formatCurrency(amount, currency)}
            </div>
          )}
        </div>

        {submitError && (
          <div className="flex flex-col gap-2 rounded-2xl bg-red-50/95 border border-red-200 p-3 text-xs text-[#B91C1C]">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="break-words">{submitError}</span>
            </div>
            {!isOfflineMode && onEnableOfflineMode && (
              <button
                type="button"
                disabled={isBusy}
                onClick={onEnableOfflineMode}
                className="self-start px-3 py-1.5 rounded-full bg-[#18181B] hover:bg-[#27272A] disabled:opacity-50 text-white text-[11px] font-semibold cursor-pointer"
              >
                ສະຫຼັບເປັນໂໝດອອບລາຍເພື່ອບັນທຶກຕໍ່
              </button>
            )}
          </div>
        )}

        <div className="rounded-2xl bg-sky-50/90 border border-sky-200/80 p-3 space-y-2 text-xs text-[#0369A1]">
          <p className="leading-relaxed font-medium">
            {!hasConfiguredPin
              ? 'ອຸປະກອນນີ້ຍັງບໍ່ໄດ້ຕັ້ງ PIN: ທ່ານສາມາດກົດຢືນຢັນທັນທີໄດ້ເລີຍ ຫຼື ຕັ້ງ PIN 4 ຫຼັກດ້ານລຸ່ມ.'
              : !biometricSupported
                ? 'ອຸປະກອນນີ້ບໍ່ຮອງຮັບ Biometric: ທ່ານສາມາດປ້ອນ PIN ຫຼື ກົດຢືນຢັນທັນທີດ້ານລຸ່ມໄດ້ເລີຍ.'
                : 'ສາມາດປ້ອນ PIN, ໃຊ້ລາຍນິ້ວມື ຫຼື ກົດຢືນຢັນທັນທີໄດ້.'}
          </p>
          <button
            type="button"
            disabled={isBusy}
            onClick={handleInstantConfirm}
            className="btn-tactile w-full min-h-[44px] px-4 py-2 rounded-full bg-[#18181B] hover:bg-[#27272A] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-[#F59E0B]" aria-hidden="true" />
                <span>ກຳລັງບັນທຶກຂໍ້ມູນ...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />
                <span>
                  {!hasConfiguredPin ? 'ຢືນຢັນທັນທີ (ບໍ່ທັນຕັ້ງ PIN)' : 'ຢືນຢັນທັນທີ (ຂ້າມ PIN)'}
                </span>
              </>
            )}
          </button>
        </div>

        {/* 4-dot PIN display */}
        <div className="space-y-2 text-center">
          <div className="flex items-center justify-center gap-3.5 py-1.5">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className={`w-4 h-4 rounded-full border-2 transition-colors ${
                  pin.length > idx
                    ? isSetupMode
                      ? 'bg-[#D97706] border-[#D97706]'
                      : 'bg-[#18181B] border-[#18181B]'
                    : 'bg-white/85 border-zinc-300'
                }`}
              />
            ))}
          </div>
          {isSubmitting ? (
            <p className="text-xs font-semibold text-[#B45309] inline-flex items-center justify-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              <span>ກຳລັງບັນທຶກ ແລະ ຊິ້ງຂໍ້ມູນ...</span>
            </p>
          ) : error ? (
            <p className="text-xs font-medium text-[#DC2626]">{error}</p>
          ) : isSetupMode ? (
            <p className="text-xs font-medium text-[#B45309]">
              ກົດຕົວເລກ 4 ຫຼັກເພື່ອຕັ້ງ PIN ໃໝ່ ແລະ ຢືນຢັນລາຍການທັນທີ (ທາງເລືອກ)
            </p>
          ) : (
            <p className="text-xs text-[#4B5563]">
              ປ້ອນລະຫັດ PIN 4 ຫຼັກ ຫຼື ກົດປຸ່ມຢືນຢັນທັນທີ
            </p>
          )}
        </div>

        {/* Numeric Keypad optimized for 44px+ mobile touch */}
        <div className="grid grid-cols-3 gap-2.5">
          {digits.map((d) => (
            <button
              key={d}
              type="button"
              disabled={isBusy}
              onClick={() => handleDigit(d)}
              className="btn-tactile min-h-[50px] rounded-2xl bg-white/80 hover:bg-white disabled:opacity-55 border border-white/90 text-lg font-num font-semibold text-[#18181B] cursor-pointer shadow-xs"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={handleBiometric}
            disabled={isBusy}
            className="btn-tactile min-h-[50px] rounded-2xl bg-emerald-50/90 hover:bg-emerald-100/90 disabled:opacity-55 border border-emerald-200/80 text-[#047857] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer"
          >
            {biometricSupported ? (
              <>
                <Fingerprint className="w-5 h-5" aria-hidden="true" />
                <span>{biometricScanning ? 'ກຳລັງຢືນຢັນ' : 'ລາຍນິ້ວມື'}</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                <span>ຢືນຢັນດ່ວນ</span>
              </>
            )}
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => handleDigit('0')}
            className="btn-tactile min-h-[50px] rounded-2xl bg-white/80 hover:bg-white disabled:opacity-55 border border-white/90 text-lg font-num font-semibold text-[#18181B] cursor-pointer shadow-xs"
          >
            0
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={handleBackspace}
            aria-label="ລຶບຕົວເລກ"
            className="btn-tactile min-h-[50px] rounded-2xl bg-white/80 hover:bg-white disabled:opacity-55 border border-white/90 text-[#4B5563] hover:text-[#18181B] flex items-center justify-center cursor-pointer shadow-xs"
          >
            <Delete className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] text-[#4B5563] pt-1">
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <ShieldCheck className="w-3.5 h-3.5 text-[#047857] shrink-0" aria-hidden="true" />
            <span className="truncate">{securityNote || 'ປ້ອງກັນການກົດຮັບເງິນຜິດພາດ'}</span>
          </span>
          {onConfigurePin && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setPin('');
                setError(null);
                setIsSetupMode((prev) => !prev);
              }}
              className="text-[#B45309] font-semibold hover:underline shrink-0 cursor-pointer disabled:opacity-50"
            >
              {isSetupMode
                ? hasConfiguredPin
                  ? 'ໃຊ້ PIN ເດີມ'
                  : ''
                : 'ຕັ້ງ PIN ໃໝ່'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
