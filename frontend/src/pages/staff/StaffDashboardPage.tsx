import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  ClipboardCheck,
  Layers,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CardGridSkeleton, EmptyState } from "../../components";
import { TodayBatchCards } from "../../components/TodayBatchCards";
import { useAuth } from "../../hooks/useAuth";
import { PortalLayout } from "../../layouts/PortalLayout";
import {
  fetchStaffBatches,
  fetchStaffSessions,
  fetchStaffStandards,
  type ClassSessionSummary,
  type StaffBatchItem,
  type StaffStandardItem,
} from "../../services/attendanceService";
import { APP_BRAND } from "../../utils/brand";
import { getApiErrorMessage } from "../../utils/errors";

function getLocalTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function StaffDashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const todayIso = useMemo(() => getLocalTodayIso(), []);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(interval);
  }, []);

  const [standards, setStandards] = useState<StaffStandardItem[]>([]);
  const [batches, setBatches] = useState<StaffBatchItem[]>([]);
  const [todaySessions, setTodaySessions] = useState<ClassSessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [stds, batchList, sessRes] = await Promise.all([
        fetchStaffStandards(),
        fetchStaffBatches({ date: todayIso }),
        fetchStaffSessions({ date: todayIso, per_page: 50 }),
      ]);
      setStandards(stds);
      setBatches(batchList);
      setTodaySessions(sessRes.sessions);
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to load attendance dashboard."));
    } finally {
      setLoading(false);
    }
  }, [todayIso]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const batchesByStandard = useMemo(() => {
    const map = new Map<string, StaffBatchItem[]>();
    for (const b of batches) {
      const list = map.get(b.standard_id) ?? [];
      list.push(b);
      map.set(b.standard_id, list);
    }
    return map;
  }, [batches]);

  const markedCount = useMemo(
    () => batches.filter((b) => b.marked_sessions_count > 0).length,
    [batches]
  );
  const pendingCount = batches.length - markedCount;

  const timeFormatted = useMemo(
    () =>
      now
        .toLocaleTimeString(undefined, {
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        })
        .toLowerCase(),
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

  const displayName = user?.full_name || user?.login_id || "Staff";

  return (
    <PortalLayout title="Dashboard" isDashboard>
      <div className="space-y-8">
        {/* BBM-Style Editorial Hero Greeting + Clock */}
        <section className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h1 className="text-[36px] font-semibold leading-[1.04] tracking-[-0.04em] text-[#2B010B] sm:text-[48px] lg:text-[52px]">
              <span className="block text-[#857074]">Hi {displayName},</span>
              <span>
                {markedCount} of {batches.length}{" "}
                {batches.length === 1 ? "batch" : "batches"} marked.
              </span>
            </h1>

            <div className="mt-3.5 flex flex-wrap items-center gap-2 text-sm text-[#5C464A]">
              <span
                className={`h-2 w-2 rounded-full ${
                  pendingCount === 0 ? "bg-[#2B010B]" : "bg-[#D4193C]"
                }`}
                aria-hidden="true"
              />
              <span className="tabular-nums">
                {markedCount} marked today · {pendingCount} pending
              </span>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <Link
                to="/staff/mark"
                className="glacier-btn-primary inline-flex min-h-[46px] items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold"
              >
                <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                Mark Attendance
              </Link>
              <Link
                to="/staff/attendance"
                className="glacier-btn-secondary inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-5 py-2 text-sm font-medium"
              >
                Open Register
                <ArrowRight className="h-3.5 w-3.5 text-[#8F001A]" aria-hidden="true" />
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
              {APP_BRAND.name} · Staff Console
            </p>
          </div>
        </section>

        {/* 4-Column Hairline Strip */}
        <section className="grid grid-cols-2 border-y border-[#E5DDD8] lg:grid-cols-4 lg:divide-x lg:divide-[#E5DDD8]">
          <div className="border-b border-r border-[#E5DDD8] p-4 sm:px-6 sm:py-5 lg:border-b-0 lg:border-r-0">
            <p className="text-xs font-medium text-[#857074]">Standards</p>
            <p className="crm-kpi-value mt-2 text-[#2B010B]">{standards.length}</p>
          </div>
          <div className="border-b border-[#E5DDD8] p-4 sm:px-6 sm:py-5 lg:border-b-0">
            <p className="text-xs font-medium text-[#857074]">Total Batches</p>
            <p className="crm-kpi-value mt-2 text-[#2B010B]">{batches.length}</p>
          </div>
          <div className="border-r border-[#E5DDD8] p-4 sm:px-6 sm:py-5 lg:border-r-0">
            <p className="text-xs font-medium text-[#2B010B]">Marked Today</p>
            <p className="crm-kpi-value mt-2 text-[#2B010B]">{markedCount}</p>
          </div>
          <div className="p-4 sm:px-6 sm:py-5">
            <p className="text-xs font-medium text-[#8F001A]">Pending Today</p>
            <p className="crm-kpi-value mt-2 text-[#8F001A]">{pendingCount}</p>
          </div>
        </section>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
          >
            {error}
          </div>
        )}

        {/* Today's Batches */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xl font-semibold tracking-tight text-[#2B010B]">
                Today&apos;s Batches
              </h3>
              <p className="text-xs text-[#857074]">
                Pending batches appear first. Select a batch to mark attendance.
              </p>
            </div>
            <Link
              to="/staff/attendance"
              className="glacier-btn-secondary inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
            >
              <ClipboardCheck className="h-4 w-4 text-[#8F001A]" />
              Open Register
            </Link>
          </div>
          <TodayBatchCards
            batches={batches}
            markBasePath="/staff/mark"
            loading={loading}
            error={error}
          />
        </section>

        {/* Standards + Marked Sessions Split */}
        <section className="grid gap-8 lg:grid-cols-2 lg:gap-0">
          <div className="min-w-0 space-y-3 lg:pr-10">
            <h3 className="text-xl font-semibold tracking-tight text-[#2B010B]">
              Standards
            </h3>

            {loading ? (
              <CardGridSkeleton count={4} />
            ) : standards.length === 0 ? (
              <EmptyState
                icon={<BookOpen className="h-5 w-5" />}
                title="No active standards available"
                description="Ask an administrator to create standards and batches before marking attendance."
              />
            ) : (
              <div className="divide-y divide-[#E5DDD8] border-y border-[#E5DDD8]">
                {standards.map((std) => {
                  const stdBatches = batchesByStandard.get(std.id) ?? [];
                  const stdMarked = stdBatches.filter(
                    (b) => b.marked_sessions_count > 0
                  ).length;
                  const target = `/staff/attendance/${std.id}`;

                  return (
                    <Link
                      key={std.id}
                      to={target}
                      onKeyDown={(e) => {
                        if (e.key === " ") {
                          e.preventDefault();
                          navigate(target);
                        }
                      }}
                      className="group flex min-h-[68px] items-center justify-between gap-3 py-3 transition-colors hover:bg-white/60"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFE7EA] text-[#540012]">
                          <BookOpen className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <h4 className="truncate text-base font-semibold text-[#2B010B] group-hover:text-[#8F001A]">
                            {std.name}
                          </h4>
                          <p className="text-xs tabular-nums text-[#857074]">
                            {stdBatches.length}{" "}
                            {stdBatches.length === 1 ? "batch" : "batches"} ·{" "}
                            {stdMarked}/{stdBatches.length} marked today
                          </p>
                        </div>
                      </div>
                      <ChevronRight
                        className="h-4 w-4 shrink-0 text-[#857074] transition-transform group-hover:translate-x-0.5 group-hover:text-[#8F001A]"
                        aria-hidden="true"
                      />
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          <div className="min-w-0 space-y-3 lg:border-l lg:border-[#E5DDD8] lg:pl-10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xl font-semibold tracking-tight text-[#2B010B]">
                Today&apos;s Marked Sessions
              </h3>
              <span className="text-xs text-[#857074]">
                Select a session to review or edit
              </span>
            </div>

            {!loading && todaySessions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#E5DDD8] bg-white/60 p-6 text-center text-sm text-[#5C464A]">
                <Layers className="mx-auto h-5 w-5 text-[#857074]" />
                <p className="mt-2">No attendance sessions saved today.</p>
              </div>
            ) : (
              <div className="divide-y divide-[#E5DDD8] border-y border-[#E5DDD8]">
                {todaySessions.map((sess) => (
                  <Link
                    key={sess.id}
                    to={`/staff/mark?standard_id=${sess.standard_id}&batch_id=${sess.batch_id}&date=${sess.session_date}&label=${encodeURIComponent(sess.label)}`}
                    className="group flex items-center justify-between gap-3 py-3.5 transition-colors hover:bg-white/60"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <ClipboardCheck className="h-4 w-4 shrink-0 text-[#540012]" />
                        <span className="truncate text-sm font-semibold text-[#2B010B] group-hover:text-[#8F001A]">
                          {sess.standard_name} · {sess.batch_name}
                        </span>
                      </div>
                      <p className="mt-1 text-xs tabular-nums text-[#5C464A]">
                        Session: <strong>{sess.label}</strong> ·{" "}
                        <span className="font-semibold text-[#2B010B]">
                          {sess.counts.present} P
                        </span>{" "}
                        ·{" "}
                        <span className="font-semibold text-[#D4193C]">
                          {sess.counts.absent} A
                        </span>{" "}
                        ·{" "}
                        <span className="font-semibold text-[#8F001A]">
                          {sess.counts.late} L
                        </span>
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-[#8F001A]">
                      Edit
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </PortalLayout>
  );
}
