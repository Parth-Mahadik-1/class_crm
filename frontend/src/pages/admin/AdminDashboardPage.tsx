import {
  ClipboardCheck,
  GraduationCap,
  Plus,
  UserCheck,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  DataTable,
  LoadingState,
  StatusBadge,
  type TableColumn,
} from "../../components";
import { TodayBatchCards } from "../../components/TodayBatchCards";
import { AdminLayout } from "../../layouts/AdminLayout";
import {
  fetchDashboardStats,
  type DashboardStats,
  type RecentAccountItem,
} from "../../services/accountService";
import {
  fetchStaffBatches,
  type StaffBatchItem,
} from "../../services/attendanceService";
import { getLocalTodayIso } from "../../utils/attendanceDraft";
import { getApiErrorMessage } from "../../utils/errors";
import { formatDate } from "../../utils/formatters";

export function AdminDashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [todayBatches, setTodayBatches] = useState<StaffBatchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
        icon: GraduationCap,
        tone: "bg-indigo-50 text-indigo-600",
        to: "/admin/students?level=students&status=all",
      },
      {
        label: "Active Students",
        value: stats?.active_students ?? 0,
        icon: Users,
        tone: "bg-emerald-50 text-emerald-600",
        to: "/admin/students?status=active",
      },
      {
        label: "Total Staff",
        value: stats?.total_staff ?? 0,
        icon: UserCheck,
        tone: "bg-sky-50 text-sky-600",
        to: "/admin/staff?status=all",
      },
      {
        label: "Active Staff",
        value: stats?.active_staff ?? 0,
        icon: UserCheck,
        tone: "bg-teal-50 text-teal-600",
        to: "/admin/staff?status=active",
      },
    ],
    [stats]
  );

  const recentColumns = useMemo<TableColumn<RecentAccountItem>[]>(
    () => [
      {
        key: "code",
        header: "Account ID",
        render: (row) => (
          <span className="font-mono text-xs font-semibold text-slate-900">
            {row.code}
          </span>
        ),
      },
      {
        key: "full_name",
        header: "Full Name",
        render: (row) => (
          <Link
            to={
              row.role === "student"
                ? `/admin/students/${row.id}`
                : `/admin/staff/${row.id}`
            }
            className="font-medium text-indigo-700 hover:underline"
          >
            {row.full_name}
          </Link>
        ),
      },
      {
        key: "role",
        header: "Role",
        render: (row) => (
          <span
            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
              row.role === "student"
                ? "bg-sky-100 text-sky-700"
                : "bg-emerald-100 text-emerald-700"
            }`}
          >
            {row.role}
          </span>
        ),
      },
      {
        key: "login_id",
        header: "Login ID",
        render: (row) => (
          <span className="font-mono text-xs text-slate-700">
            {row.login_id}
          </span>
        ),
      },
      {
        key: "status",
        header: "Status",
        render: (row) => <StatusBadge active={row.is_active} />,
      },
      {
        key: "created_at",
        header: "Created Date",
        render: (row) => (
          <span className="whitespace-nowrap text-xs text-slate-500">
            {formatDate(row.created_at)}
          </span>
        ),
      },
    ],
    []
  );

  return (
    <AdminLayout
      title="Dashboard"
      subtitle="Live account overview and quick actions"
      breadcrumbs={[{ label: "Dashboard" }]}
      isDashboard
    >
      {loading ? (
        <LoadingState message="Loading dashboard statistics..." />
      ) : error ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {error}
        </div>
      ) : (
        <div className="space-y-6">
          {/* KPI figures */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {statCards.map(({ label, value, icon: Icon, tone, to }) => (
              <Link
                key={label}
                to={to}
                className="crm-card-lift block rounded-xl border border-slate-200 bg-white p-5 shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    {label}
                  </span>
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-lg ${tone}`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                </div>
                <p className="mt-3 text-3xl font-bold text-slate-900">
                  {value}
                </p>
                <p className="mt-1 text-xs font-medium text-indigo-600">
                  View list →
                </p>
              </Link>
            ))}
          </div>

          {/* Quick actions */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
              Quick Actions
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Link
                to="/admin/students/new"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
              >
                <Plus className="h-4 w-4" />
                Create Student
              </Link>
              <Link
                to="/admin/staff/new"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
              >
                <Plus className="h-4 w-4" />
                Create Staff
              </Link>
              <Link
                to="/admin/students"
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <GraduationCap className="h-4 w-4" />
                Manage Students
              </Link>
              <Link
                to="/admin/staff"
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <UserCheck className="h-4 w-4" />
                Manage Staff
              </Link>
            </div>
          </section>

          {/* Today's attendance batches */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Today&apos;s Attendance
                </h2>
                <p className="text-xs text-slate-500">
                  Pending batches appear first. Tap any card to mark attendance.
                </p>
              </div>
              <Link
                to="/admin/attendance"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ClipboardCheck className="h-3.5 w-3.5 text-indigo-600" />
                Open Register
              </Link>
            </div>
            <TodayBatchCards
              batches={todayBatches}
              markBasePath="/admin/attendance/mark"
            />
          </section>

          {/* Recently created accounts */}
          <section className="space-y-3">
            <h2 className="text-base font-semibold text-slate-900">
              Recently Created Accounts
            </h2>
            <DataTable
              columns={recentColumns}
              data={stats?.recently_created_accounts ?? []}
              keyExtractor={(row) => `${row.role}-${row.id}`}
              emptyTitle="No accounts created yet"
              emptyDescription="Use Create Student or Create Staff above to add your first accounts."
            />
          </section>
        </div>
      )}
    </AdminLayout>
  );
}
