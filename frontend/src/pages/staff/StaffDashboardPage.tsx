import {
  BookOpen,
  Calendar,
  ChevronRight,
  ClipboardCheck,
  Layers,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CardGridSkeleton, EmptyState } from "../../components";
import { TodayBatchCards } from "../../components/TodayBatchCards";
import { PortalLayout } from "../../layouts/PortalLayout";
import {
  fetchStaffBatches,
  fetchStaffSessions,
  fetchStaffStandards,
  type ClassSessionSummary,
  type StaffBatchItem,
  type StaffStandardItem,
} from "../../services/attendanceService";
import { getApiErrorMessage } from "../../utils/errors";

function getLocalTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function StaffDashboardPage() {
  const navigate = useNavigate();
  const todayIso = useMemo(() => getLocalTodayIso(), []);
  const todayFormatted = useMemo(
    () =>
      new Date().toLocaleDateString(undefined, {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      }),
    []
  );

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

  return (
    <PortalLayout title="Dashboard" isDashboard>
      <div className="space-y-6">
        {/* Today's Banner */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                <Calendar className="h-3.5 w-3.5" />
                {todayFormatted}
              </div>
              <h2 className="mt-2 text-xl font-bold text-slate-900">
                Today&apos;s Attendance
              </h2>
              <p className="mt-0.5 text-sm text-slate-600">
                Pick a standard and batch to mark attendance in seconds.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-center">
                <p className="text-xs font-medium text-emerald-700">
                  Marked Today
                </p>
                <p className="text-lg font-bold text-emerald-900">
                  {markedCount}
                </p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-center">
                <p className="text-xs font-medium text-amber-700">
                  Pending Today
                </p>
                <p className="text-lg font-bold text-amber-900">
                  {pendingCount}
                </p>
              </div>
            </div>
          </div>
        </section>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            {error}
          </div>
        )}

        {/* Today's Batches (Pending First) */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Today&apos;s Batches
              </h3>
              <p className="text-xs text-slate-500">
                Pending batches appear first. Tap a card to mark attendance immediately.
              </p>
            </div>
            <Link
              to="/staff/attendance"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ClipboardCheck className="h-4 w-4 text-indigo-600" />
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

        {/* Standards Grid */}
        <section className="space-y-3">
          <h3 className="text-base font-semibold text-slate-900">Standards</h3>

          {loading ? (
            <CardGridSkeleton count={4} />
          ) : standards.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="h-5 w-5" />}
              title="No active standards available"
              description="Ask an administrator to create standards and batches before marking attendance."
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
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
                    className="crm-card-lift flex min-h-[96px] items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                        <BookOpen className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="truncate text-base font-bold text-slate-900">
                          {std.name}
                        </h4>
                        <p className="text-xs text-slate-500">
                          {stdBatches.length}{" "}
                          {stdBatches.length === 1 ? "batch" : "batches"} ·{" "}
                          {stdMarked}/{stdBatches.length} marked today
                        </p>
                      </div>
                    </div>
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-slate-400"
                      aria-hidden="true"
                    />
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* Today's Marked Sessions */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">
              Today&apos;s Marked Sessions
            </h3>
            <span className="text-xs text-slate-500">
              Tap any session to review or edit
            </span>
          </div>

          {!loading && todaySessions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
              <Layers className="mx-auto h-5 w-5 text-slate-400" />
              <p className="mt-2">
                No attendance sessions saved yet for today. Pick a standard or
                batch above to start marking.
              </p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {todaySessions.map((sess) => (
                <Link
                  key={sess.id}
                  to={`/staff/mark?standard_id=${sess.standard_id}&batch_id=${sess.batch_id}&date=${sess.session_date}&label=${encodeURIComponent(sess.label)}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-indigo-300"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <ClipboardCheck className="h-4 w-4 text-emerald-600" />
                      <span className="text-sm font-bold text-slate-900">
                        {sess.standard_name} · {sess.batch_name}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Session: <strong>{sess.label}</strong> ·{" "}
                      <span className="text-emerald-700">
                        {sess.counts.present} P
                      </span>{" "}
                      ·{" "}
                      <span className="text-rose-700">
                        {sess.counts.absent} A
                      </span>{" "}
                      ·{" "}
                      <span className="text-amber-700">
                        {sess.counts.late} L
                      </span>
                    </p>
                  </div>
                  <span className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-indigo-700">
                    Edit
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </PortalLayout>
  );
}
