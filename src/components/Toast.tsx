import { useEffect } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';

export interface ToastMessage {
  id: number;
  type: 'success' | 'error';
  text: string;
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDismiss, 4200);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;

  const isSuccess = toast.type === 'success';

  return (
    <div className="fixed bottom-5 right-5 z-[60] max-w-sm animate-fade-up">
      <div
        role="status"
        className={`flex items-start gap-3 px-4 py-3 rounded-xl shadow-lg border ${
          isSuccess
            ? 'bg-[#14532d] text-white border-[#14532d]'
            : 'bg-red-700 text-white border-red-800'
        }`}
      >
        {isSuccess ? (
          <CheckCircle2 className="h-5 w-5 text-[#dcfce7] shrink-0 mt-0.5" />
        ) : (
          <AlertCircle className="h-5 w-5 text-red-100 shrink-0 mt-0.5" />
        )}
        <p className="text-sm leading-snug flex-1">{toast.text}</p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup notifikasi"
          className="text-white/80 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
