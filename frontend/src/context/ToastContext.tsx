import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import {
  createContext,
  useCallback,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type ToastType = "success" | "error" | "info";

export interface ToastInput {
  type?: ToastType;
  title: string;
  message?: string;
}

interface ToastItem extends Required<Pick<ToastInput, "type" | "title">> {
  id: string;
  message?: string;
}

interface ToastContextValue {
  showToast: (toast: ToastInput) => void;
  dismissToast: (id: string) => void;
}

export const ToastContext = createContext<ToastContextValue | null>(null);

const STYLE_MAP: Record<ToastType, { border: string; icon: typeof CheckCircle2; iconColor: string }> = {
  success: {
    border: "border-emerald-200 bg-emerald-50 text-emerald-950",
    icon: CheckCircle2,
    iconColor: "text-emerald-600",
  },
  error: {
    border: "border-rose-200 bg-rose-50 text-rose-950",
    icon: AlertCircle,
    iconColor: "text-rose-600",
  },
  info: {
    border: "border-sky-200 bg-sky-50 text-sky-950",
    icon: Info,
    iconColor: "text-sky-600",
  },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    ({ type = "info", title, message }: ToastInput) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev, { id, type, title, message }]);
      window.setTimeout(() => {
        dismissToast(id);
      }, 4500);
    },
    [dismissToast]
  );

  const value = useMemo(
    () => ({ showToast, dismissToast }),
    [showToast, dismissToast]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 top-4 z-50 flex w-full max-w-sm flex-col gap-2.5"
      >
        {toasts.map((toast) => {
          const cfg = STYLE_MAP[toast.type];
          const Icon = cfg.icon;
          return (
            <div
              key={toast.id}
              role="status"
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-md ${cfg.border}`}
            >
              <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${cfg.iconColor}`} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{toast.title}</p>
                {toast.message && (
                  <p className="mt-0.5 text-xs opacity-90">{toast.message}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="rounded p-0.5 opacity-60 hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
