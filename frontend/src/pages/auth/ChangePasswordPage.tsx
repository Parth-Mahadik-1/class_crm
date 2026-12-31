import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, CheckCircle2, KeyRound, LogOut, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { getDashboardPath } from "../../routes/ProtectedRoute";
import {
  type ChangePasswordFormValues,
  changePasswordSchema,
} from "../../schemas/authSchemas";
import { getApiErrorMessage } from "../../utils/errors";

export function ChangePasswordPage() {
  const { user, changePassword, logout } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    watch,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      current_password: "",
      new_password: "",
      confirm_password: "",
    },
  });

  const watchedNewPassword = watch("new_password") || "";
  const passwordChecks = [
    { label: "At least 8 characters", ok: watchedNewPassword.length >= 8 },
    { label: "One uppercase letter (A-Z)", ok: /[A-Z]/.test(watchedNewPassword) },
    { label: "One lowercase letter (a-z)", ok: /[a-z]/.test(watchedNewPassword) },
    { label: "One number (0-9)", ok: /[0-9]/.test(watchedNewPassword) },
  ];

  async function onSubmit(values: ChangePasswordFormValues) {
    setServerError(null);
    try {
      const updatedUser = await changePassword(values);
      navigate(getDashboardPath(updatedUser.role), { replace: true });
    } catch (error) {
      setServerError(getApiErrorMessage(error, "Unable to change password."));
    }
  }

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-[#FAF8F5] px-4 py-8 sm:py-12">
      <div aria-hidden="true" className="glacier-login-bg pointer-events-none absolute inset-0 overflow-hidden">
        <div className="glacier-blob glacier-login-blob-sky" />
        <div className="glacier-blob glacier-login-blob-mint" />
        <div className="glacier-blob glacier-login-blob-deep" />
      </div>

      <div className="crm-panel-enter relative z-10 w-full max-w-md rounded-3xl border border-white/95 bg-white/85 p-6 shadow-[var(--shadow-glacier-lg)] backdrop-blur-2xl sm:p-8">
        <div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="glacier-brand-badge flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#8F001A]">
                Account Security
              </p>
              <h1 className="crm-page-title text-[#2B010B]">
                Change Password
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="glacier-btn-secondary inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>

        {user?.must_change_password && (
          <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm leading-relaxed text-amber-900">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <span>
              You signed in with a temporary password. Set a new password before
              continuing.
            </span>
          </div>
        )}

        {serverError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{serverError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
          <div>
            <label
              htmlFor="current_password"
              className="block text-sm font-medium text-slate-700"
            >
              Current / Temporary Password
            </label>
            <input
              id="current_password"
              type="password"
              autoComplete="current-password"
              aria-invalid={Boolean(errors.current_password)}
              className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-glacier-200 bg-white px-3.5 py-2 text-sm text-glacier-950 focus:border-glacier-600 focus:outline-none focus:ring-2 focus:ring-glacier-400/30"
              {...register("current_password")}
            />
            {errors.current_password && (
              <p role="alert" className="mt-1 text-xs text-rose-600">
                {errors.current_password.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="new_password"
              className="block text-sm font-medium text-slate-700"
            >
              New Password
            </label>
            <input
              id="new_password"
              type="password"
              autoComplete="new-password"
              aria-invalid={Boolean(errors.new_password)}
              className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-glacier-200 bg-white px-3.5 py-2 text-sm text-glacier-950 focus:border-glacier-600 focus:outline-none focus:ring-2 focus:ring-glacier-400/30"
              {...register("new_password")}
            />
            {errors.new_password && (
              <p role="alert" className="mt-1 text-xs text-rose-600">
                {errors.new_password.message}
              </p>
            )}

            <ul className="mt-2.5 space-y-1">
              {passwordChecks.map((check) => (
                <li
                  key={check.label}
                  className={`flex items-center gap-1.5 text-xs ${
                    check.ok ? "text-emerald-700" : "text-slate-500"
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{check.label}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <label
              htmlFor="confirm_password"
              className="block text-sm font-medium text-slate-700"
            >
              Confirm New Password
            </label>
            <input
              id="confirm_password"
              type="password"
              autoComplete="new-password"
              aria-invalid={Boolean(errors.confirm_password)}
              className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-glacier-200 bg-white px-3.5 py-2 text-sm text-glacier-950 focus:border-glacier-600 focus:outline-none focus:ring-2 focus:ring-glacier-400/30"
              {...register("confirm_password")}
            />
            {errors.confirm_password && (
              <p role="alert" className="mt-1 text-xs text-rose-600">
                {errors.confirm_password.message}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="glacier-btn-primary min-h-[44px] w-full rounded-xl px-4 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? "Updating password..." : "Update Password"}
          </button>

          {user && !user.must_change_password && (
            <Link
              to={getDashboardPath(user.role)}
              className="block text-center text-xs font-medium text-[#5C464A] hover:text-[#2B010B]"
            >
              Back to dashboard
            </Link>
          )}
        </form>
        </div>
      </div>
    </main>
  );
}
