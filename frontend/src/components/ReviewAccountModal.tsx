import { CheckCircle2, X } from "lucide-react";
import { useEffect } from "react";

export interface ReviewSection {
  title: string;
  fields: { label: string; value: string }[];
}

interface ReviewAccountModalProps {
  open: boolean;
  roleLabel: "Student" | "Staff";
  sections: ReviewSection[];
  submitting: boolean;
  onBack: () => void;
  onConfirm: () => void;
}

export function ReviewAccountModal({
  open,
  roleLabel,
  sections,
  submitting,
  onBack,
  onConfirm,
}: ReviewAccountModalProps) {
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !submitting) {
        onBack();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, submitting, onBack]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="review-account-title"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                Review {roleLabel} Details
              </p>
              <h2
                id="review-account-title"
                className="text-lg font-bold text-slate-900"
              >
                Confirm before creating account
              </h2>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onBack}
            aria-label="Close review"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          {sections.map((section) => (
            <div
              key={section.title}
              className="rounded-xl border border-slate-200 bg-slate-50 p-4"
            >
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {section.title}
              </h3>
              <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                {section.fields.map((field) => (
                  <div key={field.label}>
                    <dt className="text-xs text-slate-500">{field.label}</dt>
                    <dd className="mt-0.5 text-sm font-medium text-slate-900">
                      {field.value || "—"}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap justify-end gap-2.5">
          <button
            type="button"
            disabled={submitting}
            onClick={onBack}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Back to edit
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={onConfirm}
            className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Creating..." : "Confirm and create"}
          </button>
        </div>
      </div>
    </div>
  );
}
