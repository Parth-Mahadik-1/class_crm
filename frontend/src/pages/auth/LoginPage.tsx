import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Eye, EyeOff, GraduationCap, Lock } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { getDashboardPath } from "../../routes/ProtectedRoute";
import { type LoginFormValues, loginSchema } from "../../schemas/authSchemas";
import { APP_BRAND } from "../../utils/brand";
import { getApiErrorMessage } from "../../utils/errors";

export function LoginPage() {
  const { user, loading, login } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      login_id: "",
      password: "",
    },
  });

  if (!loading && user) {
    return (
      <Navigate
        to={
          user.must_change_password
            ? "/change-password"
            : getDashboardPath(user.role)
        }
        replace
      />
    );
  }

  async function onSubmit(values: LoginFormValues) {
    setServerError(null);
    try {
      const signedInUser = await login({
        login_id: values.login_id.trim(),
        password: values.password,
      });

      if (signedInUser.must_change_password) {
        navigate("/change-password", { replace: true });
      } else {
        navigate(getDashboardPath(signedInUser.role), { replace: true });
      }
    } catch (error) {
      setServerError(getApiErrorMessage(error, "Unable to sign in."));
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="crm-panel-enter w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <GraduationCap className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              {APP_BRAND.name}
            </p>
            <h1 className="text-xl font-bold text-slate-900">Sign in</h1>
          </div>
        </div>

        <p className="mt-3 text-sm text-slate-600">
          Enter your Login ID and password to access your Admin, Staff, or
          Student area.
        </p>

        {serverError && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{serverError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
          <div>
            <label
              htmlFor="login_id"
              className="block text-sm font-medium text-slate-700"
            >
              Login ID
            </label>
            <input
              id="login_id"
              type="text"
              autoComplete="username"
              aria-invalid={Boolean(errors.login_id)}
              placeholder="e.g. admin or STU-0001"
              className="mt-1.5 block min-h-[44px] w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              {...register("login_id")}
            />
            {errors.login_id && (
              <p role="alert" className="mt-1 text-xs text-rose-600">
                {errors.login_id.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-sm font-medium text-slate-700"
            >
              Password
            </label>
            <div className="relative mt-1.5">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                aria-invalid={Boolean(errors.password)}
                placeholder="Enter your password"
                className="block min-h-[44px] w-full rounded-lg border border-slate-300 py-2 pl-3.5 pr-12 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                {...register("password")}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 flex min-h-[44px] min-w-[44px] items-center justify-center text-slate-400 hover:text-slate-600"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            {errors.password && (
              <p role="alert" className="mt-1 text-xs text-rose-600">
                {errors.password.message}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Lock className="h-4 w-4" />
            {isSubmitting ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </div>
    </main>
  );
}
