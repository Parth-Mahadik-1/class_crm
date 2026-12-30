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
  title = "Account Created — Hand Over Credentials",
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="credentials-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                {roleLabel} Credentials
              </p>
              <h2
                id="credentials-modal-title"
                className="text-lg font-bold text-slate-900"
              >
                {title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close credentials dialog"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <span>
            This temporary password is displayed <strong>once only</strong> and
            is not stored in plain text. Copy and hand it over to{" "}
            <strong>{accountName}</strong> now—they will be required to change it
            on first sign-in.
          </span>
        </div>

        <div className="mt-5 space-y-3">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">Login ID</p>
              <p className="truncate font-mono text-sm font-semibold text-slate-900">
                {credentials.login_id}
              </p>
            </div>
            <button
              type="button"
              onClick={() => copyText("login_id", credentials.login_id)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              {copiedKey === "login_id" ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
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

          <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">
                Temporary Password
              </p>
              <p className="truncate font-mono text-sm font-semibold text-slate-900">
                {credentials.temporary_password}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                copyText("password", credentials.temporary_password)
              }
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              {copiedKey === "password" ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            {copiedKey === "both" ? (
              <>
                <Check className="h-3.5 w-3.5" />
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
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
