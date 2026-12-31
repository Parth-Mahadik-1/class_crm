import {
  ArrowRight,
  ClipboardCheck,
  GraduationCap,
  Plus,
  UserCheck,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { LoadingState, StatusBadge } from "../../components";
import { TodayBatchCards } from "../../components/TodayBatchCards";
import { useAuth } from "../../hooks/useAuth";
import { AdminLayout } from "../../layouts/AdminLayout";
import {
  fetchDashboardStats,
  type DashboardStats,
} from "../../services/accountService";
import {
  fetchStaffBatches,
  type StaffBatchItem,
} from "../../services/attendanceService";
import { getLocalTodayIso } from "../../utils/attendanceDraft";
import { APP_BRAND } from "../../utils/brand";
import { getApiErrorMessage } from "../../utils/errors";
import { formatDate } from "../../utils/formatters";
import { getInitials } from "../../utils/theme";

const SESSION_SLOTS = ["Morning", "Afternoon", "Evening"] as const;

function getLiveSessionSlot(now: Date = new Date()): (typeof SESSION_SLOTS)[number] {
  const hour = now.getHours();
  if (hour < 12) return "Morning";
  if (hour < 17) return "Afternoon";
  return "Evening";
}

export function AdminDashboardPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [todayBatches, setTodayBatches] = useState<StaffBatchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());

  const todayIso = useMemo(() => getLocalTodayIso(), []);
  const liveSession = useMemo(() => getLiveSessionSlot(now), [now]);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchDashboardStats(),
      fetchStaffBatches({ date: todayIso }),
    ])
      .then(([res, batchesRes]) => {
        if (active) {
          setStats(res);
          setTodayBatches(batchesRes);
        }
      })
      .catch((err) => {
        if (active)
          setError(getApiErrorMessage(err, "Unable to load dashboard stats."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [todayIso]);

  const activeStudents = stats?.active_students ?? 0;
  const activeStaff = stats?.active_staff ?? 0;

  const statCards = useMemo(
    () => [
      {
        label: "Total Students",
        value: stats?.total_students ?? 0,
        subtitle: `${stats?.total_students ?? 0} enrolled`,
        icon: GraduationCap,
        to: "/admin/students?level=students&status=all",
      },
      {
        label: "Active Students",
        value: activeStudents,
        subtitle: `${activeStudents} active now`,
        icon: Users,
        to: "/admin/students?status=active",
      },
      {
        label: "Total Staff",
        value: stats?.total_staff ?? 0,
        subtitle: `${stats?.total_staff ?? 0} faculty`,
        icon: UserCheck,
        to: "/admin/staff?status=all",
      },
      {
        label: "Active Staff",
        value: activeStaff,
        subtitle: `${activeStaff} active now`,
        icon: UserCheck,
        to: "/admin/staff?status=active",
      },
    ],
    [stats, activeStudents, activeStaff]
  );

  const markedTodayCount = useMemo(
    () => todayBatches.filter((b) => b.marked_sessions_count > 0).length,
    [todayBatches]
  );

  const completionPct = useMemo(() => {
    if (todayBatches.length === 0) return 0;
    return Math.round((markedTodayCount / todayBatches.length) * 100);
  }, [markedTodayCount, todayBatches.length]);

  const compactDateTime = useMemo(() => {
    const datePart = now.toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
    const timePart = now
      .toLocaleTimeString(undefined, {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      })
      .toLowerCase();
    return `${datePart} · ${timePart}`;
  }, [now]);

  const displayName = user?.full_name || user?.login_id || "Admin";
  const recentAccounts = stats?.recently_created_accounts ?? [];

  return (
    <AdminLayout
      title="Dashboard"
      breadcrumbs={[{ label: "Dashboard" }]}
      isDashboard
    >
      {loading ? (
        <LoadingState message="Loading dashboard..." />
      ) : error ? (
        <div
          role="alert"
          className="rounded-xl border border-[#FF6B7A] bg-[#FFE7EA] px-4 py-3 text-sm font-medium text-[#540012]"
        >
          {error}
        </div>
      ) : (
        <div className="space-y-7">
          {/* Cherry Cola Architectural Command Masthead */}
          <section className="relative overflow-hidden rounded-3xl border border-[#540012] bg-gradient-to-br from-[#2B010B] via-[#540012] to-[#8F001A] p-5 text-white shadow-[var(--shadow-glacier-lg)] sm:p-7">
            <div
              className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-[#D4193C]/25 blur-3xl"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -bottom-24 left-1/3 h-52 w-52 rounded-full bg-[#FF6B7A]/15 blur-3xl"
              aria-hidden="true"
            />

            <div className="relative space-y-5">
              {/* Top Session + Console Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#FFE7EA]/15 pb-3.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex items-center gap-2 rounded-full border border-[#FFE7EA]/25 bg-[#2B010B]/60 px-3 py-1 text-xs font-semibold text-[#FFE7EA]">
                    <span
                      className="h-2 w-2 rounded-full bg-[#D4193C] ring-2 ring-[#FF6B7A]/40"
                      aria-hidden="true"
                    />
                    {liveSession} Session
                  </span>
                  <span className="text-xs font-medium tabular-nums text-[#FFE7EA]/80">
                    {compactDateTime}
                  </span>
                </div>
                <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#FFE7EA]/75">
                  {APP_BRAND.name} · Admin Console
                </span>
              </div>

              {/* Greeting + Session Completion Grid */}
              <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-end">
                <div className="min-w-0">
                  <h1 className="font-display text-[30px] font-semibold leading-[1.1] tracking-[-0.02em] text-white sm:text-[38px] lg:text-[42px]">
                    <span className="block font-sans text-lg font-medium tracking-normal text-[#FFE7EA]/85 sm:text-xl">
                      Hi {displayName},
                    </span>
                    <span>
                      {todayBatches.length === 0
                        ? `${activeStudents} ${
                            activeStudents === 1 ? "student" : "students"
                          } active.`
                        : `${markedTodayCount} of ${todayBatches.length} ${
                            todayBatches.length === 1 ? "batch" : "batches"
                          } marked.`}
                    </span>
                  </h1>

                  <p className="mt-2.5 text-sm tabular-nums text-[#FFE7EA]/85">
                    {activeStudents} active{" "}
                    {activeStudents === 1 ? "student" : "students"} ·{" "}
                    {activeStaff} active{" "}
                    {activeStaff === 1 ? "staff member" : "staff"}
                  </p>

                  {/* Primary & Secondary CTAs */}
                  <div className="mt-5 flex flex-wrap items-center gap-2.5">
                    <Link
                      to={`/admin/attendance/mark?date=${todayIso}&label=${encodeURIComponent(liveSession)}`}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white px-5 py-2 text-sm font-semibold text-[#2B010B] shadow-sm transition hover:bg-[#FFE7EA]"
                    >
                      <ClipboardCheck className="h-4 w-4 text-[#8F001A]" aria-hidden="true" />
                      Mark Attendance
                    </Link>
                    <Link
                      to="/admin/students/new"
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#FFE7EA]/25 bg-white/10 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/20"
                    >
                      <Plus className="h-4 w-4 text-[#FF6B7A]" aria-hidden="true" />
                      Create Student
                    </Link>
                    <Link
                      to="/admin/staff/new"
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#FFE7EA]/25 bg-white/10 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/20"
                    >
                      <Plus className="h-4 w-4 text-[#FF6B7A]" aria-hidden="true" />
                      Create Staff
                    </Link>
                  </div>
                </div>

                {/* Right Panel: Completion Progress & 1-Click Session Switcher */}
                <div className="rounded-2xl border border-[#FFE7EA]/20 bg-[#2B010B]/45 p-4 backdrop-blur-sm">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#FFE7EA]">
                    <span>Daily Batch Progress</span>
                    <span className="tabular-nums">
                      {markedTodayCount}/{todayBatches.length} ({completionPct}%)
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#2B010B]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#FF6B7A] to-white transition-all duration-300"
                      style={{ width: `${completionPct}%` }}
                    />
                  </div>

                  <p className="mt-3.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FFE7EA]/75">
                    Quick-Mark Session
                  </p>
                  <div className="mt-2 grid grid-cols-3 gap-1.5">
                    {SESSION_SLOTS.map((slot) => {
                      const isLive = slot === liveSession;
                      return (
                        <Link
                          key={slot}
                          to={`/admin/attendance/mark?date=${todayIso}&label=${encodeURIComponent(slot)}`}
                          className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-semibold transition ${
                            isLive
                              ? "bg-[#FFE7EA] text-[#2B010B] shadow-sm hover:bg-white"
                              : "border border-[#FFE7EA]/20 bg-white/10 text-white hover:bg-white/20"
                          }`}
                        >
                          {isLive && (
                            <span
                              className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#D4193C]"
                              aria-hidden="true"
                            />
                          )}
                          <span>{slot}</span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Elevated 4-Card KPI Strip (Immediate visibility, zero stagger delay) */}
          <section
            aria-label="Key institute totals"
            className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
          >
            {statCards.map(({ label, value, subtitle, icon: Icon, to }) => (
              <Link
                key={label}
                to={to}
                className="crm-card-lift group flex flex-col justify-between rounded-2xl border border-[#E5DDD8] bg-white p-4 sm:p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFE7EA] text-[#8F001A] transition-colors group-hover:bg-[#540012] group-hover:text-white">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <span className="crm-kpi-value text-[#2B010B]">{value}</span>
                </div>
                <div className="mt-4">
                  <p className="text-sm font-semibold text-[#2B010B] group-hover:text-[#8F001A]">
                    {label}
                  </p>
                  <p className="mt-0.5 text-xs tabular-nums text-[#857074]">
                    {subtitle}
                  </p>
                </div>
              </Link>
            ))}
          </section>

          {/* 2-Column Editorial Split */}
          <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
            {/* Left: Today's Batches */}
            <div className="min-w-0 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold tracking-tight text-[#2B010B]">
                    Today&apos;s Batches
                  </h2>
                  <p className="mt-0.5 text-xs text-[#857074]">
                    Pending batches appear first. Choose a batch or session pill to mark.
                  </p>
                </div>
                <Link
                  to="/admin/attendance"
                  className="glacier-btn-secondary inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold"
                >
                  Open Register
                  <ArrowRight className="h-3.5 w-3.5 text-[#8F001A]" aria-hidden="true" />
                </Link>
              </div>

              <TodayBatchCards
                batches={todayBatches}
                markBasePath="/admin/attendance/mark"
              />
            </div>

            {/* Right: Recently Created Accounts */}
            <div className="min-w-0 rounded-2xl border border-[#E5DDD8] bg-white p-5 shadow-[var(--shadow-glacier-sm)]">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E5DDD8]">
                <h2 className="text-base font-bold tracking-tight text-[#2B010B]">
                  Recently Created Accounts
                </h2>
                <Link
                  to="/admin/students"
                  className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#8F001A] hover:text-[#540012]"
                >
                  View all
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              {recentAccounts.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-[#E5DDD8] bg-[#FAF8F5] p-6 text-center text-sm text-[#5C464A]">
                  No accounts yet. Create a student or staff account above.
                </div>
              ) : (
                <div className="mt-1 divide-y divide-[#E5DDD8]/80">
                  {recentAccounts.slice(0, 6).map((row) => (
                    <Link
                      key={`${row.role}-${row.id}`}
                      to={
                        row.role === "student"
                          ? `/admin/students/${row.id}`
                          : `/admin/staff/${row.id}`
                      }
                      className="group flex items-center justify-between gap-3 py-3 transition-colors hover:bg-[#FFE7EA]/30 -mx-2 px-2 rounded-xl"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FFE7EA] text-xs font-bold text-[#540012]">
                          {getInitials(row.full_name)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#2B010B] group-hover:text-[#8F001A]">
                            {row.full_name}
                          </p>
                          <p className="truncate font-mono text-xs text-[#857074]">
                            {row.code} · {row.role} · {formatDate(row.created_at)}
                          </p>
                        </div>
                      </div>
                      <StatusBadge active={row.is_active} />
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </AdminLayout>
  );
}
