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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="review-changes-title"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
              <PencilLine className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                Review Edits
              </p>
              <h2
                id="review-changes-title"
                className="text-lg font-bold text-slate-900"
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
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {loginIdChanged && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <span>
              <strong>Login ID changed.</strong> You must share the updated
              Login ID with the user so they can sign in.
            </span>
          </div>
        )}

        <div className="mt-4">
          {changes.length === 0 ? (
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
              No changes were made.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-slate-50">
              {changes.map((c) => (
                <div key={c.label} className="px-4 py-3 text-sm">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    {c.label}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="rounded bg-rose-50 px-2 py-0.5 text-xs text-rose-800 line-through">
                      {c.oldValue || "—"}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                    <span className="rounded bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800">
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
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Back to edit
          </button>
          <button
            type="button"
            disabled={submitting || changes.length === 0}
            onClick={onConfirm}
            className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Saving..." : "Confirm & Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
