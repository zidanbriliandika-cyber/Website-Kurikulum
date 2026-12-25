import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let readable = error.message;
    try {
      const parsed = JSON.parse(error.message) as { error?: string; path?: string };
      if (parsed.error) {
        readable = parsed.error.includes('Missing or insufficient permissions')
          ? `Akses ditolak untuk path "${parsed.path || 'data'}". Pastikan akun Anda telah disetujui dan memiliki peran yang sesuai.`
          : parsed.error;
      }
    } catch {
      // plain error message
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught error:', error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="min-h-screen bg-[#f8faf5] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-sm border border-[#14532d]/15 p-8 text-center">
          <div className="mx-auto mb-4 h-12 w-12 rounded-full bg-red-50 flex items-center justify-center">
            <AlertTriangle className="h-6 w-6 text-red-700" />
          </div>
          <h1 className="font-display text-xl font-semibold text-[#14532d]">
            Terjadi Kendala Sistem
          </h1>
          <p className="text-sm text-[#526358] mt-2 leading-relaxed">
            {this.state.message || 'Aplikasi mengalami kesalahan tak terduga.'}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-medium transition-colors cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            Muat Ulang Halaman
          </button>
        </div>
      </div>
    );
  }
}
