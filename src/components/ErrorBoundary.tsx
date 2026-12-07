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
        <div className="min-h-screen bg-[#F4F6FB] flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white border border-zinc-200 rounded-2xl p-6 space-y-4 text-center">
            <div className="flex justify-center">
              <ChampaLogo size={52} />
            </div>
            <h1 className="text-lg font-bold text-zinc-900">
              ຈຳປາ ລາຍວັນ — ພົບຂໍ້ຜິດພາດຂອງລະບົບ
            </h1>
            <p className="text-xs text-zinc-600 break-words bg-zinc-50 border border-zinc-200 rounded-xl p-3 font-num">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-tactile w-full min-h-[44px] px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-amber-50 text-sm font-medium rounded-xl cursor-pointer"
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
