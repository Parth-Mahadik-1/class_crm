import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  Eye,
  EyeOff,
} from "lucide-react";
import { useCallback, useState } from "react";
import { useForm } from "react-hook-form";
import { Navigate, useNavigate } from "react-router-dom";
import { BrandLogo } from "../../components/BrandLogo";
import { WelcomeCurtain } from "../../components/WelcomeCurtain";
import { useAuth } from "../../hooks/useAuth";
import { getDashboardPath } from "../../routes/ProtectedRoute";
import { type LoginFormValues, loginSchema } from "../../schemas/authSchemas";
import { APP_BRAND } from "../../utils/brand";
import { getApiErrorMessage } from "../../utils/errors";

const BRAND_LETTERS = "ClassDesk.".split("");

const DEMO_ACCOUNTS = [
  {
    role: "Admin",
    label: "Demo Admin",
    loginId: "demo-admin",
    password: "Admin@1234",
  },
  {
    role: "Staff",
    label: "Priya Mehta",
    loginId: "stf-0001",
    password: "Staff@1234",
  },
  {
    role: "Student",
    label: "Aarav Sharma",
    loginId: "stu-0001",
    password: "Student@1234",
  },
] as const;

export function LoginPage() {
  const { user, loading, login } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const [selectedDemoId, setSelectedDemoId] = useState<string | null>(null);
  const [welcomeTarget, setWelcomeTarget] = useState<{
    name: string;
    to: string;
  } | null>(null);

  const finishWelcome = useCallback(() => {
    if (!welcomeTarget) return;
    navigate(welcomeTarget.to, { replace: true });
  }, [navigate, welcomeTarget]);

  const {
    register,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      login_id: "",
      password: "",
    },
  });

  if (!loading && user && !welcomeTarget) {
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

  function applyDemoAccount(loginId: string, password: string) {
    setServerError(null);
    setSelectedDemoId(loginId);
    setValue("login_id", loginId, { shouldValidate: true, shouldDirty: true });
    setValue("password", password, { shouldValidate: true, shouldDirty: true });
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
        setWelcomeTarget({
          name: signedInUser.full_name || signedInUser.login_id,
          to: getDashboardPath(signedInUser.role),
        });
      }
    } catch (error) {
      setServerError(getApiErrorMessage(error, "Unable to sign in."));
    }
  }

  return (
    <main className="relative flex min-h-dvh flex-col overflow-hidden bg-[#FAF8F5]">
      {welcomeTarget && (
        <WelcomeCurtain name={welcomeTarget.name} onComplete={finishWelcome} />
      )}
      {/* Pure 6-Color Cherry Cola Ambient Mesh */}
      <div
        aria-hidden="true"
        className="glacier-login-bg pointer-events-none absolute inset-0 overflow-hidden"
      >
        <span className="glacier-blob glacier-login-blob-sky" />
        <span className="glacier-blob glacier-login-blob-mint" />
        <span className="glacier-blob glacier-login-blob-deep" />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-[1120px] px-5 pb-12 sm:px-8">
        {/* Clean Brand Header */}
        <header className="flex h-24 items-center lg:h-[88px]">
          <BrandLogo name={APP_BRAND.name} subtitle={APP_BRAND.tagline} size="lg" />
        </header>

        {/* BBM-Style Frameless Asymmetric Split */}
        <div className="grid gap-9 pt-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start lg:gap-20 lg:pt-[12vh]">
          {/* Left: Bold Kinetic Editorial Greeting */}
          <div className="min-w-0">
            <p className="text-[52px] font-semibold leading-[1.02] tracking-[-0.055em] text-[#2B010B] sm:text-7xl lg:hidden">
              <span className="crm-page-enter block text-[#857074]">Welcome</span>
              <span className="-mx-[0.08em] block overflow-hidden px-[0.08em] pb-[0.12em] pt-[0.04em]">
                {BRAND_LETTERS.map((ch, idx) => (
                  <span
                    key={`${ch}-${idx}`}
                    className="glacier-welcome-letter"
                    style={{ animationDelay: `${0.16 + idx * 0.055}s` }}
                  >
                    {ch}
                  </span>
                ))}
              </span>
            </p>
            <p
              className="crm-page-enter mt-2 text-xl font-medium tracking-[-0.025em] text-[#2B010B]/80 lg:hidden"
              style={{ animationDelay: "0.45s" }}
            >
              Let&apos;s get you signed in.
            </p>

            <h1 className="hidden text-balance text-[64px] font-semibold leading-[1.02] tracking-[-0.05em] text-[#2B010B] lg:block xl:text-[76px]">
              <span className="crm-page-enter block text-[#857074]">
                Hi there,
              </span>
              <span
                className="crm-page-enter block"
                style={{ animationDelay: "0.08s" }}
              >
                let&apos;s get you
              </span>
              <span
                className="crm-page-enter block"
                style={{ animationDelay: "0.14s" }}
              >
                <span className="inline-block overflow-hidden align-bottom">
                  {"signed in.".split("").map((ch, idx) => (
                    <span
                      key={`${ch}-${idx}`}
                      className="glacier-welcome-letter"
                      style={{
                        animationDelay: `${0.2 + idx * 0.045}s`,
                      }}
                    >
                      {ch === " " ? "\u00A0" : ch}
                    </span>
                  ))}
                </span>
              </span>
            </h1>
          </div>

          {/* Right: Completely Frameless BBM-Style Form */}
          <div className="crm-panel-enter w-full max-w-[400px]">
            {serverError && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200/80 bg-white/75 px-3.5 py-2.5 text-sm text-rose-900 backdrop-blur-md"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{serverError}</span>
              </div>
            )}

            <form
              onSubmit={handleSubmit(onSubmit)}
              className="space-y-6"
              noValidate
            >
              <div>
                <label
                  htmlFor="login_id"
                  className="block text-[13px] font-medium text-[#5C464A]"
                >
                  Login ID
                </label>
                <input
                  id="login_id"
                  type="text"
                  autoComplete="username"
                  aria-invalid={Boolean(errors.login_id)}
                  placeholder="e.g. admin or STU-0001"
                  className="glacier-line-input mt-0.5 block min-h-[44px] w-full py-2 text-base font-medium text-[#2B010B] placeholder-[#857074]/55 focus:outline-none"
                  {...register("login_id")}
                />
                {errors.login_id && (
                  <p role="alert" className="mt-1.5 text-xs text-rose-700">
                    {errors.login_id.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-[13px] font-medium text-[#5C464A]"
                >
                  Password
                </label>
                <div className="relative mt-0.5">
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    aria-invalid={Boolean(errors.password)}
                    placeholder="Enter your password"
                    className="glacier-line-input block min-h-[44px] w-full py-2 pr-11 text-base font-medium text-[#2B010B] placeholder-[#857074]/55 focus:outline-none"
                    {...register("password")}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute inset-y-0 right-0 flex min-h-[44px] min-w-[44px] items-center justify-end text-[#5C464A] hover:text-[#2B010B]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                {errors.password && (
                  <p role="alert" className="mt-1.5 text-xs text-rose-700">
                    {errors.password.message}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="glacier-btn-primary group mt-2 inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span>{isSubmitting ? "Signing in..." : "Sign in"}</span>
                <ArrowRight
                  className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </button>
            </form>

            {/* Demo Accounts Collapsible Drawer (no watermark) */}
            <div className="mt-6">
              <button
                type="button"
                aria-expanded={demoOpen}
                onClick={() => setDemoOpen((prev) => !prev)}
                className="flex min-h-[44px] w-full items-center justify-between py-2 text-sm font-medium text-[#5C464A] hover:text-[#2B010B]"
              >
                <span>Demo accounts</span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-200 ${
                    demoOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>

              {demoOpen && (
                <div className="crm-drop-enter mt-1">
                  <p className="pb-2 text-xs text-[#5C464A]">
                    Sample logins for testing. Tap one to fill the form.
                  </p>
                  <div className="divide-y divide-[#2B010B]/12">
                    {DEMO_ACCOUNTS.map((acc) => {
                      const isSelected = selectedDemoId === acc.loginId;
                      return (
                        <button
                          key={acc.loginId}
                          type="button"
                          onClick={() =>
                            applyDemoAccount(acc.loginId, acc.password)
                          }
                          className="group flex min-h-[52px] w-full items-center justify-between gap-4 py-2.5 text-left transition-colors"
                        >
                          <div className="min-w-0">
                            <p
                              className={`truncate text-sm font-medium transition-colors group-hover:text-[#8F001A] ${
                                isSelected
                                  ? "text-[#8F001A]"
                                  : "text-[#2B010B]"
                              }`}
                            >
                              {acc.label}
                            </p>
                            <p className="truncate text-xs text-[#5C464A]">
                              {acc.loginId} · {acc.password}
                            </p>
                          </div>

                          <span className="shrink-0 text-xs font-medium text-[#5C464A] group-hover:text-[#2B010B]">
                            {acc.role}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
