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
import { useAuth } from "../../hooks/useAuth";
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
    pillClass: "bg-[#2B010B] text-white border-[#2B010B]",
    dayClass: "border-[#E5DDD8] bg-white",
    icon: Check,
  },
  absent: {
    letter: "A",
    label: "Absent",
    pillClass: "bg-[#D4193C] text-white border-[#D4193C]",
    dayClass: "border-[#FF6B7A]/60 bg-[#FFE7EA]/75",
    icon: X,
  },
  late: {
    letter: "L",
    label: "Late",
    pillClass: "bg-[#FFE7EA] text-[#8F001A] border-[#FF6B7A]/50",
    dayClass: "border-[#E5DDD8] bg-[#FAF8F5]",
    icon: Clock,
  },
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function StudentDashboardPage({
  mode = "dashboard",
}: {
  mode?: "dashboard" | "attendance";
} = {}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const todayIso = useMemo(() => formatLocalIso(new Date()), []);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(interval);
  }, []);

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

  const displayName = user?.full_name || user?.login_id || "Student";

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
      <div className="space-y-8">
        {mode === "dashboard" && (
          <section className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0">
              <h1 className="text-[36px] font-semibold leading-[1.04] tracking-[-0.04em] text-[#2B010B] sm:text-[48px] lg:text-[52px]">
                <span className="block text-[#857074]">Hi {displayName},</span>
                <span>
                  {data ? `${data.summary.attendance_percentage}% attendance.` : "your attendance."}
                </span>
              </h1>
              <div className="mt-3.5 flex flex-wrap items-center gap-2 text-sm text-[#5C464A]">
                <span className="h-2 w-2 rounded-full bg-[#D4193C]" aria-hidden="true" />
                <span className="tabular-nums">
                  {data
                    ? `${data.summary.present} present · ${data.summary.absent} absent · ${data.summary.late} late`
                    : "Loading attendance summary"}
                </span>
              </div>
            </div>

            <div className="shrink-0 lg:text-right">
              <p className="text-[44px] font-semibold leading-none tracking-[-0.045em] tabular-nums text-[#2B010B] sm:text-[56px] lg:text-[64px]">
                {timeFormatted}
              </p>
              <p className="mt-2 text-sm font-medium text-[#5C464A]">
                {dateFormatted}
              </p>
            </div>
          </section>
        )}

        {/* Summary Strip */}
        <section className="crm-stagger grid grid-cols-2 border-y border-[#E5DDD8] sm:grid-cols-4 sm:divide-x sm:divide-[#E5DDD8]">
          <div className="border-b border-r border-[#E5DDD8] p-4 sm:border-b-0 sm:border-r-0 sm:px-6 sm:py-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#857074]">
              Attendance %
            </p>
            <p className="crm-kpi-value mt-2 text-[#540012]">
              {data ? `${data.summary.attendance_percentage}%` : "—"}
            </p>
            <p className="mt-1 text-[11px] text-[#857074]">
              Late counts as attended
            </p>
          </div>

          <div className="border-b border-[#E5DDD8] p-4 sm:border-b-0 sm:px-6 sm:py-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#2B010B]">
              Present
            </p>
            <p className="crm-kpi-value mt-2 text-[#2B010B]">
              {data ? data.summary.present : "—"}
            </p>
            <p className="mt-1 text-[11px] text-[#5C464A]">Code: P</p>
          </div>

          <div className="border-r border-[#E5DDD8] p-4 sm:border-r-0 sm:px-6 sm:py-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#8F001A]">
              Absent
            </p>
            <p className="crm-kpi-value mt-2 text-[#8F001A]">
              {data ? data.summary.absent : "—"}
            </p>
            <p className="mt-1 text-[11px] text-[#5C464A]">Code: A</p>
          </div>

          <div className="p-4 sm:px-6 sm:py-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-800">
              Late
            </p>
            <p className="crm-kpi-value mt-2 text-amber-900">
              {data ? data.summary.late : "—"}
            </p>
            <p className="mt-1 text-[11px] text-[#5C464A]">Code: L</p>
          </div>
        </section>

        {/* Controls Bar */}
        <section className="crm-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3 sm:p-4">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => stepPeriod(-1)}
              aria-label={`Previous ${period}`}
              className="glacier-btn-secondary inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl px-2.5"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={jumpToToday}
              className="glacier-btn-secondary inline-flex min-h-[44px] shrink-0 items-center rounded-xl px-3 text-xs font-semibold"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => stepPeriod(1)}
              aria-label={`Next ${period}`}
              className="glacier-btn-secondary inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl px-2.5"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <h2 className="ml-1 truncate text-sm font-bold text-[#2B010B] sm:text-base">
              {rangeHeading}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="View mode"
              className="inline-flex rounded-xl border border-[#E5DDD8] bg-[#FAF8F5] p-1"
            >
              <button
                type="button"
                onClick={() => updateParams("month", anchorDate)}
                className={`min-h-[44px] rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  period === "month"
                    ? "bg-[#540012] text-white shadow-sm"
                    : "text-[#5C464A] hover:text-[#2B010B]"
                }`}
              >
                Month
              </button>
              <button
                type="button"
                onClick={() => updateParams("week", anchorDate)}
                className={`min-h-[44px] rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  period === "week"
                    ? "bg-[#540012] text-white shadow-sm"
                    : "text-[#5C464A] hover:text-[#2B010B]"
                }`}
              >
                Week
              </button>
            </div>

            <button
              type="button"
              onClick={() => void loadAttendance()}
              aria-label="Refresh attendance"
              className="glacier-btn-secondary inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold"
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
          <section className="crm-surface rounded-2xl border p-3 sm:p-5">
            <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-muted)] sm:gap-2 sm:text-xs">
              {WEEKDAYS.map((wd) => (
                <div key={wd} className="py-1.5">
                  {wd}
                </div>
              ))}
            </div>

            <div className="mt-1 grid grid-cols-7 gap-1 sm:gap-2">
              {monthCells.map((cell, idx) => {
                if (!cell) {
                  return <div key={`blank-${idx}`} className="min-h-[54px] sm:min-h-[82px]" />;
                }
                const dayRecs = recordsByDay.get(cell.iso) ?? [];
                const isToday = todayIso === cell.iso;
                const primaryStatus = dayRecs[0]?.status;
                const dayStyle = primaryStatus
                  ? STATUS_META[primaryStatus].dayClass
                  : "border-[#E5DDD8] bg-white/85";

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => openDayScreen(cell.iso)}
                    className={`flex min-h-[54px] min-w-0 flex-col items-start justify-between overflow-hidden rounded-xl border p-1 text-left transition hover:border-[#8F001A] sm:min-h-[82px] sm:p-2 ${dayStyle}`}
                  >
                    <span
                      className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums sm:h-6 sm:w-6 sm:text-xs ${
                        isToday
                          ? "bg-[#540012] text-white"
                          : "text-[#2B010B]"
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
          <section className="crm-stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
            {weekDays.map((wd) => {
              const dayRecs = recordsByDay.get(wd.iso) ?? [];
              const isToday = todayIso === wd.iso;
              return (
                <button
                  key={wd.iso}
                  type="button"
                  onClick={() => openDayScreen(wd.iso)}
                  className="crm-card-lift crm-surface flex min-h-[120px] flex-col rounded-2xl border p-3.5 text-left"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase text-[var(--crm-text-muted)]">
                      {wd.weekday}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        isToday
                          ? "bg-[#540012] text-white"
                          : "bg-[#FFE7EA] text-[#540012]"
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
