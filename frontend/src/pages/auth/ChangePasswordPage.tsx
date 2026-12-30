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
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                Account Security
              </p>
              <h1 className="text-xl font-bold text-slate-900">
                Change Password
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>

        {user?.must_change_password && (
          <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <span>
              You are signed in with a temporary password. Set a new personal
              password before accessing your dashboard.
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
              className="mt-1.5 block min-h-[44px] w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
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
              className="mt-1.5 block min-h-[44px] w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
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
              className="mt-1.5 block min-h-[44px] w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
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
            className="min-h-[44px] w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? "Updating password..." : "Update Password"}
          </button>

          {user && !user.must_change_password && (
            <Link
              to={getDashboardPath(user.role)}
              className="block text-center text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              Back to dashboard
            </Link>
          )}
        </form>
      </div>
    </main>
  );
}
