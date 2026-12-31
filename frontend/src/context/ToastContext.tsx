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

const STYLE_MAP: Record<ToastType, { iconColor: string }> = {
  success: {
    iconColor: "text-[#FFE7EA]",
  },
  error: {
    iconColor: "text-[#FF6B7A]",
  },
  info: {
    iconColor: "text-[#FF6B7A]",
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
        className="pointer-events-none fixed left-4 right-4 top-4 z-[80] flex flex-col gap-2.5 sm:left-auto sm:w-full sm:max-w-sm"
      >
        {toasts.map((toast) => {
          const cfg = STYLE_MAP[toast.type];
          const Icon =
            toast.type === "success"
              ? CheckCircle2
              : toast.type === "error"
                ? AlertCircle
                : Info;
          return (
            <div
              key={toast.id}
              role="status"
              className="crm-panel-enter pointer-events-auto flex items-start gap-3 rounded-2xl bg-[#2B010B] p-3.5 text-white shadow-[var(--shadow-glacier-lg)]"
            >
              <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${cfg.iconColor}`} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white">{toast.title}</p>
                {toast.message && (
                  <p className="mt-0.5 text-xs text-white/80">{toast.message}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="inline-flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-full p-1 text-white/70 hover:bg-white/10 hover:text-white"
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
