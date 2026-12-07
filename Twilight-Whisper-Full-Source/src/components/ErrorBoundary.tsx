import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Đã xảy ra sự cố không mong muốn.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('UI ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh flex items-center justify-center p-6 tw-forest-bg">
          <div className="tw-glass-strong max-w-md w-full rounded-3xl p-8 text-center space-y-4">
            <h1 className="font-display text-3xl font-semibold text-[#1F2430] dark:text-[#F3F6FC]">
              Twilight Whisper
            </h1>
            <p className="text-sm text-[#4C5568] dark:text-[#B6C2DC] leading-relaxed">
              Khu rừng hoàng hôn vừa gặp một chút gián đoạn khi tải dữ liệu. Bạn có thể tải lại trang để tiếp tục.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl text-sm font-medium text-white bg-[#E49B39] hover:bg-[#cf8828] dark:bg-[#9B60F5] dark:hover:bg-[#884ae8] transition-colors cursor-pointer"
            >
              Tải lại trang
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
