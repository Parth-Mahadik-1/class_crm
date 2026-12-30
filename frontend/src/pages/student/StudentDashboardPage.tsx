import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  RefreshCw,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { CardGridSkeleton } from "../../components";
import { isValidIsoDate } from "../../components/NotFoundCard";
import { PortalLayout } from "../../layouts/PortalLayout";
import {
  fetchStudentAttendance,
  type AttendanceStatus,
  type StudentAttendanceRecord,
  type StudentAttendanceResponse,
} from "../../services/attendanceService";
import { isRequestCanceled } from "../../utils/academicCache";
import { getApiErrorMessage } from "../../utils/errors";

function formatLocalIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseLocalIso(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

const STATUS_META: Record<
  AttendanceStatus,
  {
    letter: string;
    label: string;
    pillClass: string;
    dayClass: string;
    icon: typeof Check;
  }
> = {
  present: {
    letter: "P",
    label: "Present",
    pillClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
    dayClass: "border-emerald-200 bg-emerald-50",
    icon: Check,
  },
  absent: {
    letter: "A",
    label: "Absent",
    pillClass: "bg-rose-100 text-rose-800 border-rose-200",
    dayClass: "border-rose-200 bg-rose-50",
    icon: X,
  },
  late: {
    letter: "L",
    label: "Late",
    pillClass: "bg-amber-100 text-amber-800 border-amber-200",
    dayClass: "border-amber-200 bg-amber-50",
    icon: Clock,
  },
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function StudentDashboardPage({
  mode = "dashboard",
}: {
  mode?: "dashboard" | "attendance";
} = {}) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const todayIso = useMemo(() => formatLocalIso(new Date()), []);

  const period: "month" | "week" =
    searchParams.get("period") === "week" ? "week" : "month";
  const urlDate = searchParams.get("date");
  const anchorDate = isValidIsoDate(urlDate ?? undefined) ? urlDate! : todayIso;

  const [data, setData] = useState<StudentAttendanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const updateParams = useCallback(
    (nextPeriod: "month" | "week", nextDate: string) => {
      setSearchParams({ period: nextPeriod, date: nextDate }, { replace: true });
    },
    [setSearchParams]
  );

  const loadAttendance = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchStudentAttendance(
          { period, date: anchorDate },
          signal
        );
        if (!signal?.aborted) {
          setData(res);
        }
      } catch (err) {
        if (!isRequestCanceled(err)) {
          setError(getApiErrorMessage(err, "Unable to load your attendance."));
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [period, anchorDate]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadAttendance(controller.signal);
    return () => controller.abort();
  }, [loadAttendance]);

  const recordsByDay = useMemo(() => {
    const map = new Map<string, StudentAttendanceRecord[]>();
    for (const rec of data?.records ?? []) {
      const list = map.get(rec.session_date) ?? [];
      list.push(rec);
      map.set(rec.session_date, list);
    }
    return map;
  }, [data]);

  function stepPeriod(direction: -1 | 1) {
    const current = parseLocalIso(anchorDate);
    if (period === "month") {
      const moved = new Date(
        current.getFullYear(),
        current.getMonth() + direction,
        1
      );
      updateParams(period, formatLocalIso(moved));
    } else {
      current.setDate(current.getDate() + direction * 7);
      updateParams(period, formatLocalIso(current));
    }
  }

  function jumpToToday() {
    updateParams(period, todayIso);
  }

  function openDayScreen(dayIso: string) {
    navigate(
      `/student/attendance/day/${dayIso}?period=${period}&date=${anchorDate}`
    );
  }

  const rangeHeading = useMemo(() => {
    const d = parseLocalIso(anchorDate);
    if (period === "month") {
      return d.toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
      });
    }
    if (data) {
      const start = parseLocalIso(data.start_date);
      const end = parseLocalIso(data.end_date);
      return `${start.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      })} – ${end.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })}`;
    }
    return anchorDate;
  }, [anchorDate, period, data]);

  const monthCells = useMemo(() => {
    if (period !== "month" || !data) return [];
    const start = parseLocalIso(data.start_date);
    const end = parseLocalIso(data.end_date);
    const leadingBlanks = (start.getDay() + 6) % 7; // Monday = 0
    const cells: ({ iso: string; dayNum: number } | null)[] = [];
    for (let i = 0; i < leadingBlanks; i++) cells.push(null);
    for (let day = 1; day <= end.getDate(); day++) {
      const dt = new Date(start.getFullYear(), start.getMonth(), day);
      cells.push({ iso: formatLocalIso(dt), dayNum: day });
    }
    return cells;
  }, [period, data]);

  const weekDays = useMemo(() => {
    if (period !== "week" || !data) return [];
    const start = parseLocalIso(data.start_date);
    return Array.from({ length: 7 }).map((_, idx) => {
      const dt = new Date(start);
      dt.setDate(start.getDate() + idx);
      return {
        iso: formatLocalIso(dt),
        weekday: dt.toLocaleDateString(undefined, { weekday: "short" }),
        dayLabel: dt.toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
        }),
      };
    });
  }, [period, data]);

  return (
    <PortalLayout
      title={mode === "dashboard" ? "Dashboard" : "My Attendance"}
      isDashboard={mode === "dashboard"}
      breadcrumbs={
        mode === "attendance"
          ? [
              { label: "Dashboard", to: "/student/dashboard" },
              { label: "Attendance" },
            ]
          : []
      }
    >
      <div className="space-y-6">
        {/* Summary Cards */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Attendance %
            </p>
            <p className="mt-2 text-2xl font-bold text-indigo-700 sm:text-3xl">
              {data ? `${data.summary.attendance_percentage}%` : "—"}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Late counts as attended
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              Present
            </p>
            <p className="mt-2 text-2xl font-bold text-emerald-900 sm:text-3xl">
              {data ? data.summary.present : "—"}
            </p>
            <p className="mt-1 text-[11px] text-emerald-700">Letter: P</p>
          </div>

          <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-rose-700">
              Absent
            </p>
            <p className="mt-2 text-2xl font-bold text-rose-900 sm:text-3xl">
              {data ? data.summary.absent : "—"}
            </p>
            <p className="mt-1 text-[11px] text-rose-700">Letter: A</p>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-800">
              Late
            </p>
            <p className="mt-2 text-2xl font-bold text-amber-900 sm:text-3xl">
              {data ? data.summary.late : "—"}
            </p>
            <p className="mt-1 text-[11px] text-amber-800">Letter: L</p>
          </div>
        </section>

        {/* Controls Bar */}
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => stepPeriod(-1)}
              aria-label={`Previous ${period}`}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white px-2.5 text-slate-700 hover:bg-slate-50"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={jumpToToday}
              className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => stepPeriod(1)}
              aria-label={`Next ${period}`}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white px-2.5 text-slate-700 hover:bg-slate-50"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <h2 className="ml-1 text-sm font-bold text-slate-900 sm:text-base">
              {rangeHeading}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="View mode"
              className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1"
            >
              <button
                type="button"
                onClick={() => updateParams("month", anchorDate)}
                className={`min-h-[44px] rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  period === "month"
                    ? "bg-white text-indigo-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Month
              </button>
              <button
                type="button"
                onClick={() => updateParams("week", anchorDate)}
                className={`min-h-[44px] rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  period === "week"
                    ? "bg-white text-indigo-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Week
              </button>
            </div>

            <button
              type="button"
              onClick={() => void loadAttendance()}
              aria-label="Refresh attendance"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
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

        {/* Calendar / Week Grid */}
        {loading ? (
          <CardGridSkeleton count={6} />
        ) : period === "month" ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5">
            <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500 sm:gap-2 sm:text-xs">
              {WEEKDAYS.map((wd) => (
                <div key={wd} className="py-1.5">
                  {wd}
                </div>
              ))}
            </div>

            <div className="mt-1 grid grid-cols-7 gap-1.5 sm:gap-2">
              {monthCells.map((cell, idx) => {
                if (!cell) {
                  return <div key={`blank-${idx}`} className="min-h-[60px] sm:min-h-[76px]" />;
                }
                const dayRecs = recordsByDay.get(cell.iso) ?? [];
                const isToday = todayIso === cell.iso;
                const primaryStatus = dayRecs[0]?.status;
                const dayStyle = primaryStatus
                  ? STATUS_META[primaryStatus].dayClass
                  : "border-slate-200 bg-white";

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => openDayScreen(cell.iso)}
                    className={`flex min-h-[64px] flex-col items-start justify-between rounded-xl border p-1.5 text-left transition hover:border-indigo-300 sm:min-h-[82px] sm:p-2 ${dayStyle}`}
                  >
                    <span
                      className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold sm:h-6 sm:w-6 sm:text-xs ${
                        isToday
                          ? "bg-indigo-600 text-white"
                          : "text-slate-700"
                      }`}
                    >
                      {cell.dayNum}
                    </span>

                    {dayRecs.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {dayRecs.map((rec) => {
                          const meta = STATUS_META[rec.status];
                          return (
                            <span
                              key={rec.id}
                              title={`${rec.label}: ${meta.label}`}
                              className={`inline-flex items-center justify-center rounded border px-1.5 py-0.5 text-[10px] font-bold sm:text-xs ${meta.pillClass}`}
                            >
                              {meta.letter}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        ) : (
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
            {weekDays.map((wd) => {
              const dayRecs = recordsByDay.get(wd.iso) ?? [];
              const isToday = todayIso === wd.iso;
              return (
                <button
                  key={wd.iso}
                  type="button"
                  onClick={() => openDayScreen(wd.iso)}
                  className="crm-card-lift flex min-h-[120px] flex-col rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-sm hover:border-indigo-300"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase text-slate-500">
                      {wd.weekday}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        isToday
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {wd.dayLabel}
                    </span>
                  </div>

                  <div className="mt-3 flex-1 space-y-1.5">
                    {dayRecs.length === 0 ? (
                      <p className="text-xs text-slate-400">No sessions</p>
                    ) : (
                      dayRecs.map((rec) => {
                        const meta = STATUS_META[rec.status];
                        return (
                          <div
                            key={rec.id}
                            className={`flex items-center justify-between gap-1 rounded-lg border px-2 py-1 text-xs font-semibold ${meta.pillClass}`}
                          >
                            <span className="truncate">{rec.label}</span>
                            <span>{meta.letter}</span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </button>
              );
            })}
          </section>
        )}
      </div>
    </PortalLayout>
  );
}
