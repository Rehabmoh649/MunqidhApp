import { useEffect } from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

export type ToastKind = 'success' | 'error' | 'info';

interface ToastProps {
  kind: ToastKind;
  message: string;
  onDismiss: () => void;
  durationMs?: number;
}

const kindStyles: Record<ToastKind, { bg: string; icon: JSX.Element }> = {
  success: {
    bg: 'bg-teal text-white',
    icon: <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden />,
  },
  error: {
    bg: 'bg-coral text-white',
    icon: <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden />,
  },
  info: {
    bg: 'bg-white text-slate-ink border border-mint',
    icon: <Info className="w-5 h-5 shrink-0 text-teal" aria-hidden />,
  },
};

export function Toast({ kind, message, onDismiss, durationMs = 4000 }: ToastProps) {
  useEffect(() => {
    const t = setTimeout(onDismiss, durationMs);
    return () => clearTimeout(t);
  }, [onDismiss, durationMs]);

  const s = kindStyles[kind];

  return (
    <div
      role="status"
      className={`fixed inset-x-4 bottom-6 z-50 flex items-center gap-3 rounded-2xl px-4 py-3 shadow-lifted animate-toast-in ${s.bg}`}
    >
      {s.icon}
      <p className="flex-1 text-sm font-semibold leading-snug">{message}</p>
      <button
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="rounded-full p-1 opacity-80 hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
      >
        <X className="w-4 h-4" aria-hidden />
      </button>
    </div>
  );
}
