import { AlertTriangle, ArrowRight, PencilLine, X } from "lucide-react";
import { useEffect } from "react";

export interface FieldChange {
  label: string;
  oldValue: string;
  newValue: string;
}

interface ReviewChangesModalProps {
  open: boolean;
  title?: string;
  changes: FieldChange[];
  loginIdChanged?: boolean;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ReviewChangesModal({
  open,
  title = "Confirm Changes",
  changes,
  loginIdChanged = false,
  submitting,
  onCancel,
  onConfirm,
}: ReviewChangesModalProps) {
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !submitting) {
        onCancel();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, submitting, onCancel]);

  if (!open) return null;

  return (
    <div
      className="crm-backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-[#2B010B]/45 backdrop-blur-[3px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="review-changes-title"
    >
      <div className="crm-panel-enter max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-[#E5DDD8] bg-white p-5 shadow-[var(--shadow-glacier-lg)] sm:rounded-3xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFE7EA] text-[#8F001A]">
              <PencilLine className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#8F001A]">
                Review Edits
              </p>
              <h2
                id="review-changes-title"
                className="text-lg font-bold text-[#2B010B]"
              >
                {title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            aria-label="Close review changes"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#857074] hover:bg-[#FFE7EA] hover:text-[#2B010B] disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {loginIdChanged && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <span>
              <strong>Login ID changed.</strong> You must share the updated
              Login ID with the user so they can sign in.
            </span>
          </div>
        )}

        <div className="mt-4">
          {changes.length === 0 ? (
            <p className="rounded-xl border border-[#E5DDD8] bg-[#FAF8F5] px-4 py-3 text-sm text-[#5C464A]">
              No changes were made.
            </p>
          ) : (
            <div className="divide-y divide-[#E5DDD8] rounded-2xl border border-[#E5DDD8] bg-[#FAF8F5]/75">
              {changes.map((c) => (
                <div key={c.label} className="px-4 py-3 text-sm">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#857074]">
                    {c.label}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="rounded bg-rose-50 px-2 py-0.5 text-xs text-rose-800 line-through">
                      {c.oldValue || "—"}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#857074]" />
                    <span className="rounded bg-[#2B010B] px-2 py-0.5 text-xs font-semibold text-white">
                      {c.newValue || "—"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-6 flex flex-wrap justify-end gap-2.5">
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="glacier-btn-secondary min-h-[44px] rounded-full px-5 py-2 text-sm font-medium disabled:opacity-50"
          >
            Back to edit
          </button>
          <button
            type="button"
            disabled={submitting || changes.length === 0}
            onClick={onConfirm}
            className="glacier-btn-primary min-h-[44px] rounded-full px-5 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Saving..." : "Confirm & Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
