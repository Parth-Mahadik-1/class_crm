import { Check, Copy, KeyRound, ShieldAlert, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { GeneratedCredentials } from "../services/accountService";

interface CredentialsModalProps {
  open: boolean;
  accountName: string;
  roleLabel: "Student" | "Staff";
  credentials: GeneratedCredentials | null;
  title?: string;
  onClose: () => void;
}

export function CredentialsModal({
  open,
  accountName,
  roleLabel,
  credentials,
  title = "Account created",
  onClose,
}: CredentialsModalProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCopiedKey(null);
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !credentials) return null;

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setCopiedKey(null);
    }
  }

  return (
    <div
      className="crm-backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-[#2B010B]/45 backdrop-blur-[3px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="credentials-modal-title"
    >
      <div className="crm-panel-enter max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[#E5DDD8] bg-white p-5 shadow-[var(--shadow-glacier-lg)] sm:rounded-3xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFE7EA] text-[#540012]">
              <KeyRound className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#8F001A]">
                {roleLabel} Credentials
              </p>
              <h2
                id="credentials-modal-title"
                className="text-base font-bold text-[#2B010B] sm:text-lg"
              >
                {title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close credentials dialog"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[#857074] hover:bg-[#FFE7EA] hover:text-[#2B010B]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <span>
            This temporary password appears <strong>once</strong> and is not
            stored in plain text. Share it with <strong>{accountName}</strong>{" "}
            now; they will set a new password on first sign-in.
          </span>
        </div>

        <div className="mt-5 space-y-3">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E5DDD8] bg-[#FAF8F5] px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#857074]">Login ID</p>
              <p className="truncate font-mono text-sm font-semibold text-[#2B010B]">
                {credentials.login_id}
              </p>
            </div>
            <button
              type="button"
              onClick={() => copyText("login_id", credentials.login_id)}
              className="glacier-btn-secondary inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium"
            >
              {copiedKey === "login_id" ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#8F001A]" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </>
              )}
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E5DDD8] bg-[#FAF8F5] px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#857074]">
                Temporary Password
              </p>
              <p className="truncate font-mono text-sm font-semibold text-[#2B010B]">
                {credentials.temporary_password}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                copyText("password", credentials.temporary_password)
              }
              className="glacier-btn-secondary inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium"
            >
              {copiedKey === "password" ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#8F001A]" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </>
              )}
            </button>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap justify-between gap-2">
          <button
            type="button"
            onClick={() =>
              copyText(
                "both",
                `Login ID: ${credentials.login_id}\nTemporary Password: ${credentials.temporary_password}`
              )
            }
            className="glacier-btn-secondary inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
          >
            {copiedKey === "both" ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#8F001A]" />
                Copied Both
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy Both Credentials
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="glacier-btn-primary min-h-[44px] rounded-full px-5 py-2 text-sm font-semibold"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
