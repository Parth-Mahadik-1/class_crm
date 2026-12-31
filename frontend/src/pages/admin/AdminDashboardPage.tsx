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

export function AdminDashboardPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [todayBatches, setTodayBatches] = useState<StaffBatchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    let active = true;
    const todayIso = getLocalTodayIso();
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
        if (active) setError(getApiErrorMessage(err, "Unable to load dashboard stats."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const statCards = useMemo(
    () => [
      {
        label: "Total Students",
        value: stats?.total_students ?? 0,
        subtitle: `${stats?.total_students ?? 0} enrolled`,
        icon: GraduationCap,
        iconColor: "text-[#8F001A]",
        to: "/admin/students?level=students&status=all",
      },
      {
        label: "Active Students",
        value: stats?.active_students ?? 0,
        subtitle: `${stats?.active_students ?? 0} active now`,
        icon: Users,
        iconColor: "text-[#D4193C]",
        to: "/admin/students?status=active",
      },
      {
        label: "Total Staff",
        value: stats?.total_staff ?? 0,
        subtitle: `${stats?.total_staff ?? 0} faculty`,
        icon: UserCheck,
        iconColor: "text-[#540012]",
        to: "/admin/staff?status=all",
      },
      {
        label: "Active Staff",
        value: stats?.active_staff ?? 0,
        subtitle: `${stats?.active_staff ?? 0} active now`,
        icon: UserCheck,
        iconColor: "text-[#5C464A]",
        to: "/admin/staff?status=active",
      },
    ],
    [stats]
  );

  const markedTodayCount = useMemo(
    () => todayBatches.filter((b) => b.marked_sessions_count > 0).length,
    [todayBatches]
  );

  const timeFormatted = useMemo(
    () =>
      now.toLocaleTimeString(undefined, {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }).toLowerCase(),
    [now]
  );

  const dateFormatted = useMemo(
    () =>
      now.toLocaleDateString("en-GB", {
        weekday: "long",
        day: "numeric",
        month: "long",
      }),
    [now]
  );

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
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
        >
          {error}
        </div>
      ) : (
        <div className="space-y-8">
          {/* BBM-Style Editorial Hero Greeting + Oversized Clock */}
          <section className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0">
              <h1 className="text-[36px] font-semibold leading-[1.04] tracking-[-0.04em] text-[#2B010B] sm:text-[48px] lg:text-[52px]">
                <span className="block text-[#857074]">Hi {displayName},</span>
                <span>
                  {todayBatches.length === 0
                    ? `${stats?.active_students ?? 0} students active.`
                    : `${markedTodayCount} of ${todayBatches.length} ${
                        todayBatches.length === 1 ? "batch" : "batches"
                      } marked.`}
                </span>
              </h1>

              <div className="mt-3.5 flex flex-wrap items-center gap-2 text-sm text-[#5C464A]">
                <span
                  className="h-2 w-2 rounded-full bg-[#D4193C]"
                  aria-hidden="true"
                />
                <span className="tabular-nums">
                  {stats?.active_students ?? 0} active students ·{" "}
                  {stats?.active_staff ?? 0} active staff
                </span>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                <Link
                  to="/admin/attendance"
                  className="glacier-btn-primary inline-flex min-h-[46px] items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold"
                >
                  <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                  Mark Attendance
                </Link>
                <Link
                  to="/admin/students/new"
                  className="glacier-btn-secondary inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium"
                >
                  <Plus className="h-4 w-4 text-[#8F001A]" aria-hidden="true" />
                  Create Student
                </Link>
                <Link
                  to="/admin/staff/new"
                  className="glacier-btn-secondary inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium"
                >
                  <Plus className="h-4 w-4 text-[#8F001A]" aria-hidden="true" />
                  Create Staff
                </Link>
              </div>
            </div>

            <div className="shrink-0 lg:text-right">
              <p className="text-[44px] font-semibold leading-none tracking-[-0.045em] tabular-nums text-[#2B010B] sm:text-[56px] lg:text-[64px]">
                {timeFormatted}
              </p>
              <p className="mt-2 text-sm font-medium text-[#5C464A]">
                {dateFormatted}
              </p>
              <p className="mt-0.5 text-xs text-[#857074]">
                {APP_BRAND.name} · Admin Console
              </p>
            </div>
          </section>

          {/* BBM-Style 4-Column Hairline-Separated Stat Strip */}
          <section
            aria-label="Key institute totals"
            className="crm-stagger grid grid-cols-2 border-y border-[#E5DDD8] lg:grid-cols-4 lg:divide-x lg:divide-[#E5DDD8]"
          >
            {statCards.map(({ label, value, subtitle, icon: Icon, iconColor, to }, idx) => (
              <Link
                key={label}
                to={to}
                className={`group flex flex-col justify-between p-4 transition-colors hover:bg-white/60 sm:px-6 sm:py-5 ${
                  idx % 2 === 0 ? "border-r border-[#E5DDD8] lg:border-r-0" : ""
                } ${idx < 2 ? "border-b border-[#E5DDD8] lg:border-b-0" : ""}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <Icon className={`h-5 w-5 ${iconColor}`} aria-hidden="true" />
                  <span className="crm-kpi-value text-[#2B010B]">
                    {value}
                  </span>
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

          {/* BBM-Style 2-Column Editorial Split */}
          <section className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-0">
            {/* Left: Today's Attendance Batches */}
            <div className="min-w-0 space-y-4 lg:pr-10">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-semibold tracking-tight text-[#2B010B]">
                    Today&apos;s Attendance
                  </h2>
                  <p className="mt-0.5 text-xs text-[#857074]">
                    Pending batches appear first. Select a batch to mark attendance.
                  </p>
                </div>
                <Link
                  to="/admin/attendance"
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1 text-sm font-semibold text-[#8F001A] hover:text-[#540012]"
                >
                  Open Register
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <TodayBatchCards
                batches={todayBatches}
                markBasePath="/admin/attendance/mark"
              />
            </div>

            {/* Right: Recently Created Accounts */}
            <div className="min-w-0 space-y-4 lg:border-l lg:border-[#E5DDD8] lg:pl-10">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xl font-semibold tracking-tight text-[#2B010B]">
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
                <div className="rounded-2xl border border-dashed border-[#E5DDD8] bg-white/60 p-6 text-center text-sm text-[#5C464A]">
                  No accounts yet. Create a student or staff account above.
                </div>
              ) : (
                <div className="divide-y divide-[#E5DDD8]">
                  {recentAccounts.slice(0, 6).map((row) => (
                    <Link
                      key={`${row.role}-${row.id}`}
                      to={
                        row.role === "student"
                          ? `/admin/students/${row.id}`
                          : `/admin/staff/${row.id}`
                      }
                      className="group flex items-center justify-between gap-3 py-3 transition-colors hover:bg-white/50"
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
