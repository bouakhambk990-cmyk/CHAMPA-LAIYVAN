import { Component, ErrorInfo, ReactNode } from 'react';
import { ChampaLogo } from './ChampaLogo';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'ເກີດຂໍ້ຜິດພາດທີ່ບໍ່ຄາດຄິດ',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application Error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#EEF2F8] flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white/75 backdrop-blur-xl border border-white/70 border-t-white/95 border-l-white/95 rounded-3xl shadow-[0_24px_56px_-14px_rgba(15,23,42,0.2)] p-6 space-y-4 text-center">
            <div className="flex justify-center">
              <ChampaLogo size={56} />
            </div>
            <h1 className="text-lg font-bold text-zinc-900">
              ຈຳປາ ລາຍວັນ — ພົບຂໍ້ຜິດພາດຂອງລະບົບ
            </h1>
            <p className="text-xs text-zinc-600 break-words bg-white/70 border border-white/90 rounded-2xl p-3 font-num">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-tactile w-full min-h-[44px] px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-sm font-medium rounded-full cursor-pointer shadow-sm"
            >
              ໂຫຼດໜ້າຈໍໃໝ່
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
