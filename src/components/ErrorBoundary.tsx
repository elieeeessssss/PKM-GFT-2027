import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Terjadi gangguan pada tampilan 3D.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('ARCH-SHIELD ErrorBoundary:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="flex h-full w-full items-center justify-center bg-[#040b15] p-6 text-slate-200">
          <div className="max-w-md rounded-xl border border-sky-500/30 bg-[#081322] p-6 text-center shadow-2xl">
            <h1 className="text-base font-semibold text-white">ARCH-SHIELD — Pemulihan Antarmuka</h1>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-lg border border-sky-500/60 bg-sky-500/15 px-4 py-2 text-xs font-medium text-sky-200 transition-colors hover:bg-sky-500/25"
            >
              Muat Ulang Prototipe
            </button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}
