import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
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
import { getLocalTodayIso } from "../../utils/attendanceDraft";
import { APP_BRAND } from "../../utils/brand";
import { getApiErrorMessage } from "../../utils/errors";

const SESSION_SLOTS = ["Morning", "Afternoon", "Evening"] as const;

function getLiveSessionSlot(now: Date = new Date()): (typeof SESSION_SLOTS)[number] {
  const hour = now.getHours();
  if (hour < 12) return "Morning";
  if (hour < 17) return "Afternoon";
  return "Evening";
}

export function StaffDashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const todayIso = useMemo(() => getLocalTodayIso(), []);
  const [now, setNow] = useState(() => new Date());
  const liveSession = useMemo(() => getLiveSessionSlot(now), [now]);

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

  const completionPct = useMemo(() => {
    if (batches.length === 0) return 0;
    return Math.round((markedCount / batches.length) * 100);
  }, [markedCount, batches.length]);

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

  const displayName = user?.full_name || user?.login_id || "Staff";

  return (
    <PortalLayout title="Dashboard" isDashboard>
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
                {APP_BRAND.name} · Staff Console
              </span>
            </div>

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-end">
              <div className="min-w-0">
                <h1 className="font-display text-[30px] font-semibold leading-[1.1] tracking-[-0.02em] text-white sm:text-[38px] lg:text-[42px]">
                  <span className="block font-sans text-lg font-medium tracking-normal text-[#FFE7EA]/85 sm:text-xl">
                    Hi {displayName},
                  </span>
                  <span>
                    {markedCount} of {batches.length}{" "}
                    {batches.length === 1 ? "batch" : "batches"} marked.
                  </span>
                </h1>

                <p className="mt-2.5 text-sm tabular-nums text-[#FFE7EA]/85">
                  {markedCount} marked today · {pendingCount} pending
                </p>

                <div className="mt-5 flex flex-wrap items-center gap-2.5">
                  <Link
                    to={`/staff/mark?date=${todayIso}&label=${encodeURIComponent(liveSession)}`}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white px-5 py-2 text-sm font-semibold text-[#2B010B] shadow-sm transition hover:bg-[#FFE7EA]"
                  >
                    <ClipboardCheck className="h-4 w-4 text-[#8F001A]" aria-hidden="true" />
                    Mark Attendance
                  </Link>
                  <Link
                    to="/staff/attendance"
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#FFE7EA]/25 bg-white/10 px-5 py-2 text-sm font-medium text-white transition hover:bg-white/20"
                  >
                    Open Register
                    <ArrowRight className="h-3.5 w-3.5 text-[#FF6B7A]" aria-hidden="true" />
                  </Link>
                </div>
              </div>

              <div className="rounded-2xl border border-[#FFE7EA]/20 bg-[#2B010B]/45 p-4 backdrop-blur-sm">
                <div className="flex items-center justify-between text-xs font-semibold text-[#FFE7EA]">
                  <span>Today&apos;s Session Coverage</span>
                  <span className="tabular-nums">
                    {markedCount}/{batches.length} ({completionPct}%)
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
                        to={`/staff/mark?date=${todayIso}&label=${encodeURIComponent(slot)}`}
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

        {/* Elevated 4-Card KPI Strip */}
        <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#E5DDD8] bg-white p-4 shadow-[var(--shadow-glacier-sm)] sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFE7EA] text-[#8F001A]">
                <BookOpen className="h-4 w-4" aria-hidden="true" />
              </div>
              <span className="crm-kpi-value text-[#2B010B]">
                {standards.length}
              </span>
            </div>
            <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-[#857074]">
              Standards
            </p>
          </div>

          <div className="rounded-2xl border border-[#E5DDD8] bg-white p-4 shadow-[var(--shadow-glacier-sm)] sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFE7EA] text-[#540012]">
                <Layers className="h-4 w-4" aria-hidden="true" />
              </div>
              <span className="crm-kpi-value text-[#2B010B]">
                {batches.length}
              </span>
            </div>
            <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-[#857074]">
              Total Batches
            </p>
          </div>

          <div className="rounded-2xl border border-[#E5DDD8] bg-white p-4 shadow-[var(--shadow-glacier-sm)] sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2B010B] text-[#FF6B7A]">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              </div>
              <span className="crm-kpi-value text-[#2B010B]">{markedCount}</span>
            </div>
            <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-[#2B010B]">
              Marked Today
            </p>
          </div>

          <div className="rounded-2xl border border-[#E5DDD8] bg-white p-4 shadow-[var(--shadow-glacier-sm)] sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFE7EA] text-[#D4193C]">
                <Clock className="h-4 w-4" aria-hidden="true" />
              </div>
              <span className="crm-kpi-value text-[#8F001A]">{pendingCount}</span>
            </div>
            <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-[#8F001A]">
              Pending Today
            </p>
          </div>
        </section>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-[#FF6B7A] bg-[#FFE7EA] px-4 py-3 text-sm font-medium text-[#540012]"
          >
            {error}
          </div>
        )}

        {/* Today's Batches */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-[#2B010B]">
                Today&apos;s Batches
              </h2>
              <p className="text-xs text-[#857074]">
                Pending batches appear first. Select a batch or session pill to mark attendance.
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
        <section className="grid gap-6 lg:grid-cols-2 lg:items-start">
          <div className="min-w-0 rounded-2xl border border-[#E5DDD8] bg-white p-5 shadow-[var(--shadow-glacier-sm)]">
            <h3 className="border-b border-[#E5DDD8] pb-3 text-base font-bold tracking-tight text-[#2B010B]">
              Standards
            </h3>

            {loading ? (
              <div className="pt-4">
                <CardGridSkeleton count={4} />
              </div>
            ) : standards.length === 0 ? (
              <div className="pt-4">
                <EmptyState
                  icon={<BookOpen className="h-5 w-5" />}
                  title="No active standards available"
                  description="Ask an administrator to create standards and batches before marking attendance."
                />
              </div>
            ) : (
              <div className="mt-1 divide-y divide-[#E5DDD8]/80">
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
                      className="group -mx-2 flex min-h-[64px] items-center justify-between gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-[#FFE7EA]/35"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFE7EA] text-[#540012] transition-colors group-hover:bg-[#540012] group-hover:text-white">
                          <BookOpen className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <h4 className="truncate text-sm font-bold text-[#2B010B] group-hover:text-[#8F001A]">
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

          <div className="min-w-0 rounded-2xl border border-[#E5DDD8] bg-white p-5 shadow-[var(--shadow-glacier-sm)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5DDD8] pb-3">
              <h3 className="text-base font-bold tracking-tight text-[#2B010B]">
                Today&apos;s Marked Sessions
              </h3>
              <span className="text-xs text-[#857074]">
                Select a session to review or edit
              </span>
            </div>

            {!loading && todaySessions.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-[#E5DDD8] bg-[#FAF8F5] p-6 text-center text-sm text-[#5C464A]">
                <Layers className="mx-auto h-5 w-5 text-[#857074]" />
                <p className="mt-2">No attendance sessions saved today.</p>
              </div>
            ) : (
              <div className="mt-1 divide-y divide-[#E5DDD8]/80">
                {todaySessions.map((sess) => (
                  <Link
                    key={sess.id}
                    to={`/staff/mark?standard_id=${sess.standard_id}&batch_id=${sess.batch_id}&date=${sess.session_date}&label=${encodeURIComponent(sess.label)}`}
                    className="group -mx-2 flex items-center justify-between gap-3 rounded-xl px-2 py-3.5 transition-colors hover:bg-[#FFE7EA]/35"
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
                    <span className="shrink-0 rounded-full border border-[#E5DDD8] bg-[#FAF8F5] px-3 py-1 text-xs font-semibold text-[#8F001A] group-hover:border-[#FF6B7A] group-hover:bg-[#FFE7EA]">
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
