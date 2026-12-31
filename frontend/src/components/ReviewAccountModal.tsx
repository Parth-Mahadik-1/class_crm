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
      className="crm-backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-[#2B010B]/45 backdrop-blur-[3px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="review-account-title"
    >
      <div className="crm-panel-enter max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-[#E5DDD8] bg-white p-5 shadow-[var(--shadow-glacier-lg)] sm:rounded-3xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFE7EA] text-[#8F001A]">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#8F001A]">
                Review {roleLabel} Details
              </p>
              <h2
                id="review-account-title"
                className="text-lg font-bold text-[#2B010B]"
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
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#857074] hover:bg-[#FFE7EA] hover:text-[#2B010B] disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          {sections.map((section) => (
            <div
              key={section.title}
              className="rounded-2xl border border-[#E5DDD8] bg-[#FAF8F5]/75 p-4"
            >
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#857074]">
                {section.title}
              </h3>
              <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                {section.fields.map((field) => (
                  <div key={field.label}>
                    <dt className="text-xs text-[#857074]">{field.label}</dt>
                    <dd className="mt-0.5 text-sm font-medium text-[#2B010B]">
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
            className="glacier-btn-secondary min-h-[44px] rounded-full px-5 py-2 text-sm font-medium disabled:opacity-50"
          >
            Back to edit
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={onConfirm}
            className="glacier-btn-primary min-h-[44px] rounded-full px-5 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Creating..." : "Confirm and create"}
          </button>
        </div>
      </div>
    </div>
  );
}
