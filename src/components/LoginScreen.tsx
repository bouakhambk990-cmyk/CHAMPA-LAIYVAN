import { AlertCircle, Loader2, LogIn } from 'lucide-react';
import { ChampaLogo } from './ChampaLogo';

interface LoginScreenProps {
  isSigningIn: boolean;
  error: string | null;
  onSignInGoogle: () => void;
}

export function LoginScreen({ isSigningIn, error, onSignInGoogle }: LoginScreenProps) {
  return (
    <div className="relative min-h-screen text-[#1F2937] flex items-center justify-center p-4 sm:p-6 overflow-x-clip">
      {/* Subtle Ambient Background matching main app */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div className="animate-ambient-slow absolute -top-28 -left-24 w-[460px] h-[460px] rounded-full bg-[#BAE6FD]/50 blur-3xl" />
        <div className="animate-ambient-reverse absolute -top-20 right-[-6%] w-[460px] h-[460px] rounded-full bg-[#FDE68A]/45 blur-3xl" />
        <div className="animate-ambient-slow absolute bottom-[-10%] left-[18%] w-[420px] h-[380px] rounded-full bg-[#FED7AA]/40 blur-3xl" />
        <div className="animate-ambient-reverse absolute bottom-[-8%] right-[12%] w-[440px] h-[400px] rounded-full bg-[#FBCFE8]/35 blur-3xl" />
      </div>

      <main className="relative z-10 w-full max-w-sm glass-surface rounded-3xl p-7 sm:p-8 space-y-7 text-center shadow-[0_24px_60px_-20px_rgba(24,24,27,0.16)] border border-white/90">
        <div className="space-y-3">
          <div className="flex justify-center">
            <ChampaLogo size={72} />
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-[#18181B]">
              ຈຳປາ ລາຍວັນ
            </h1>
            <p className="text-[11px] font-semibold tracking-widest text-[#D97706] uppercase">
              CHAMPA LAIYVAN
            </p>
          </div>
          <p className="text-xs sm:text-sm text-[#4B5563] leading-relaxed pt-1">
            ເຂົ້າສູ່ລະບົບດ້ວຍບັນຊີ Google ເພື່ອເຂົ້າໃຊ້ຖານຂໍ້ມູນ ແລະ ຊິ້ງທຸກອຸປະກອນທັນທີ
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-2xl bg-red-50/90 border border-red-200/80 p-3.5 text-xs text-[#B91C1C] flex items-start gap-2.5 text-left"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span className="break-words min-w-0 leading-relaxed">{error}</span>
          </div>
        )}

        <button
          type="button"
          onClick={onSignInGoogle}
          disabled={isSigningIn}
          className="btn-tactile w-full min-h-[52px] px-5 py-3 rounded-full bg-[#18181B] hover:bg-[#27272A] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2.5 cursor-pointer shadow-[0_12px_28px_-10px_rgba(24,24,27,0.45)] transition-all"
        >
          {isSigningIn ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-[#F59E0B]" aria-hidden="true" />
              <span>ກຳລັງເຂົ້າສູ່ລະບົບ...</span>
            </>
          ) : (
            <>
              <LogIn className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />
              <span>ເຂົ້າສູ່ລະບົບດ້ວຍ Google</span>
            </>
          )}
        </button>

        <p className="text-[11px] text-[#6B7280]">
          ໃຊ້ Firebase Auth (Google Sign-In) · ບໍ່ຕ້ອງຕັ້ງຄ່າສິດຫຼາຍຂັ້ນຕອນ
        </p>
      </main>
    </div>
  );
}
