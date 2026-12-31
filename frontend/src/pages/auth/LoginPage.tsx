import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  Clock,
  Eye,
  EyeOff,
} from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { Navigate, useNavigate } from "react-router-dom";
import { BrandLogo } from "../../components/BrandLogo";
import { WelcomeCurtain } from "../../components/WelcomeCurtain";
import { useAuth } from "../../hooks/useAuth";
import { getDashboardPath } from "../../routes/ProtectedRoute";
import { type LoginFormValues, loginSchema } from "../../schemas/authSchemas";
import { APP_BRAND } from "../../utils/brand";
import { getApiErrorMessage } from "../../utils/errors";

const DESK_LETTERS = "on desk.".split("");

const DAILY_SESSIONS = [
  { id: "Morning", window: "Before 12 PM" },
  { id: "Afternoon", window: "12 PM – 5 PM" },
  { id: "Evening", window: "5 PM onward" },
] as const;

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

function getLiveSessionId(now: Date = new Date()): "Morning" | "Afternoon" | "Evening" {
  const hour = now.getHours();
  if (hour < 12) return "Morning";
  if (hour < 17) return "Afternoon";
  return "Evening";
}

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

  const activeSession = useMemo(() => getLiveSessionId(), []);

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

      <div className="relative z-10 mx-auto flex w-full max-w-[1160px] flex-1 flex-col px-5 pb-12 sm:px-8">
        {/* Clean Brand Masthead Bar */}
        <header className="flex h-20 items-center justify-between gap-4 border-b border-[#E5DDD8]/80 lg:h-[88px]">
          <BrandLogo
            name={APP_BRAND.name}
            subtitle={APP_BRAND.tagline}
            size="lg"
          />

          <div className="hidden items-center gap-2 rounded-full border border-[#E5DDD8] bg-white/85 px-3.5 py-1.5 text-xs font-medium text-[#5C464A] shadow-sm backdrop-blur-md sm:inline-flex">
            <span
              className="crm-pulse-ring h-2 w-2 rounded-full bg-[#D4193C]"
              aria-hidden="true"
            />
            <span>Active session:</span>
            <span className="font-semibold text-[#540012]">{activeSession}</span>
          </div>
        </header>

        {/* Distinct ClassDesk Architectural Split */}
        <div className="grid flex-1 gap-8 pt-8 lg:grid-cols-[minmax(0,1fr)_420px] lg:items-center lg:gap-16 lg:py-10">
          {/* Left: Editorial Institute Identity + Daily Sessions Preview */}
          <div className="min-w-0">
            <div className="crm-page-enter inline-flex items-center gap-2 rounded-full border border-[#FF6B7A]/55 bg-[#FFE7EA]/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8F001A]">
              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Coaching Institute Workspace</span>
            </div>

            <h1 className="mt-4 text-[44px] font-semibold leading-[1.04] tracking-[-0.04em] text-[#2B010B] sm:text-[58px] xl:text-[68px]">
              <span className="crm-page-enter block font-display font-bold text-[#857074]">
                Every batch,
              </span>
              <span
                className="crm-page-enter block"
                style={{ animationDelay: "0.06s" }}
              >
                every session,
              </span>
              <span
                className="crm-page-enter block text-[#540012]"
                style={{ animationDelay: "0.12s" }}
              >
                <span className="-mb-[0.2em] inline-block overflow-hidden pb-[0.2em] align-bottom">
                  {DESK_LETTERS.map((ch, idx) => (
                    <span
                      key={`${ch}-${idx}`}
                      className="glacier-welcome-letter"
                      style={{
                        animationDelay: `${0.16 + idx * 0.045}s`,
                      }}
                    >
                      {ch === " " ? "\u00A0" : ch}
                    </span>
                  ))}
                </span>
              </span>
            </h1>

            <p
              className="crm-page-enter mt-4 max-w-lg text-sm leading-relaxed text-[#5C464A] sm:text-base"
              style={{ animationDelay: "0.22s" }}
            >
              Session-wise attendance registers, faculty rosters, and student
              tracking in one unified institute workspace.
            </p>

            {/* Daily Sessions Preview Strip */}
            <div
              className="crm-page-enter mt-7 max-w-lg rounded-2xl border border-[#E5DDD8] bg-white/80 p-4 shadow-[var(--shadow-glacier-sm)] backdrop-blur-md"
              style={{ animationDelay: "0.26s" }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#8F001A]">
                  Daily Sessions Preview
                </span>
                <span className="text-[11px] font-medium text-[#5C464A]">
                  Registers · Faculty · Student Portal
                </span>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2">
                {DAILY_SESSIONS.map((session) => {
                  const isLive = session.id === activeSession;
                  return (
                    <div
                      key={session.id}
                      className={`rounded-xl border px-3 py-2.5 transition-colors ${
                        isLive
                          ? "border-[#540012] bg-[#540012] text-white shadow-sm"
                          : "border-[#E5DDD8] bg-[#FAF8F5] text-[#2B010B]"
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            isLive ? "bg-[#FF6B7A]" : "bg-[#8F001A]/35"
                          }`}
                          aria-hidden="true"
                        />
                        <span className="truncate text-xs font-semibold">
                          {session.id}
                        </span>
                      </div>
                      <p
                        className={`mt-0.5 truncate text-[10.5px] ${
                          isLive ? "text-[#FFE7EA]" : "text-[#857074]"
                        }`}
                      >
                        {session.window}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: Elevated Architectural Sign-In Card */}
          <div className="crm-panel-enter w-full max-w-[420px] justify-self-center lg:justify-self-end">
            <div className="isolate overflow-hidden rounded-3xl border border-[#E5DDD8] bg-white shadow-[var(--shadow-glacier-lg)]">
              <div className="cd-accent-rule px-6 py-3 sm:px-8">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#FFE7EA]">
                  Institute Sign In
                </p>
              </div>

              <div className="p-6 sm:p-8">
                <div className="mb-6">
                  <h2 className="font-display text-2xl font-bold tracking-[-0.02em] text-[#2B010B]">
                    Access your desk
                  </h2>
                </div>

                {serverError && (
                  <div
                    role="alert"
                    className="mb-5 flex items-start gap-2.5 rounded-2xl border border-[#FF6B7A] bg-[#FFE7EA] px-3.5 py-2.5 text-sm text-[#540012]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D4193C]" />
                    <span>{serverError}</span>
                  </div>
                )}

                <form
                  onSubmit={handleSubmit(onSubmit)}
                  className="space-y-4"
                  noValidate
                >
                  <div>
                    <label
                      htmlFor="login_id"
                      className="block text-[13px] font-semibold text-[#2B010B]"
                    >
                      Login ID
                    </label>
                    <input
                      id="login_id"
                      type="text"
                      autoComplete="username"
                      aria-invalid={Boolean(errors.login_id)}
                      placeholder="e.g. demo-admin or stu-0001"
                      className="mt-1.5 block min-h-[46px] w-full rounded-xl border border-[#E5DDD8] bg-[#FAF8F5]/70 px-3.5 py-2 text-base font-medium text-[#2B010B] placeholder-[#857074]/60 focus:border-[#540012] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D4193C]/20"
                      {...register("login_id")}
                    />
                    {errors.login_id && (
                      <p role="alert" className="mt-1.5 text-xs font-medium text-[#D4193C]">
                        {errors.login_id.message}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="password"
                      className="block text-[13px] font-semibold text-[#2B010B]"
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
                        className="block min-h-[46px] w-full rounded-xl border border-[#E5DDD8] bg-[#FAF8F5]/70 px-3.5 py-2 pr-11 text-base font-medium text-[#2B010B] placeholder-[#857074]/60 focus:border-[#540012] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D4193C]/20"
                        {...register("password")}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute inset-y-0 right-0 flex min-h-[44px] min-w-[44px] items-center justify-center text-[#5C464A] hover:text-[#540012]"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    {errors.password && (
                      <p role="alert" className="mt-1.5 text-xs font-medium text-[#D4193C]">
                        {errors.password.message}
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="glacier-btn-primary group mt-2 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <span>{isSubmitting ? "Signing in..." : "Sign in"}</span>
                    <ArrowRight
                      className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </button>
                </form>

                {/* Demo Accounts Collapsible Drawer */}
                <div className="mt-6 border-t border-[#E5DDD8] pt-4">
                  <button
                    type="button"
                    aria-expanded={demoOpen}
                    onClick={() => setDemoOpen((prev) => !prev)}
                    className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-2 py-2 text-sm font-semibold text-[#540012] hover:bg-[#FFE7EA]/60"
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
                    <div className="crm-drop-enter mt-2 space-y-1.5">
                      <p className="px-2 pb-1 text-xs text-[#5C464A]">
                        Sample logins for testing. Tap one to fill the form.
                      </p>
                      <div className="space-y-1.5">
                        {DEMO_ACCOUNTS.map((acc) => {
                          const isSelected = selectedDemoId === acc.loginId;
                          return (
                            <button
                              key={acc.loginId}
                              type="button"
                              onClick={() =>
                                applyDemoAccount(acc.loginId, acc.password)
                              }
                              className={`group flex min-h-[50px] w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left transition-colors ${
                                isSelected
                                  ? "border-[#D4193C] bg-[#FFE7EA] text-[#540012]"
                                  : "border-[#E5DDD8] bg-[#FAF8F5]/70 text-[#2B010B] hover:border-[#FF6B7A] hover:bg-[#FFE7EA]/55"
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold">
                                  {acc.label}
                                </p>
                                <p className="truncate font-mono text-[11px] text-[#5C464A]">
                                  {acc.loginId} · {acc.password}
                                </p>
                              </div>

                              <span
                                className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                  isSelected
                                    ? "bg-[#540012] text-white"
                                    : "bg-white text-[#8F001A] ring-1 ring-[#E5DDD8]"
                                }`}
                              >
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
        </div>
      </div>
    </main>
  );
}
