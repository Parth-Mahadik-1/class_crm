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
import { APP_BRAND } from "../../utils/brand";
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

function getLiveSessionSlot(now: Date = new Date()): "Morning" | "Afternoon" | "Evening" {
  const hour = now.getHours();
  if (hour < 12) return "Morning";
  if (hour < 17) return "Afternoon";
  return "Evening";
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
  const liveSession = useMemo(() => getLiveSessionSlot(now), [now]);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(interval);
  }, []);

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
    const leadingBlanks = (start.getDay() + 6) % 7;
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

  const pct = data?.summary.attendance_percentage ?? 0;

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
      <div className="space-y-7">
        {mode === "dashboard" && (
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
                  {APP_BRAND.name} · Student Portal
                </span>
              </div>

              <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-end">
                <div className="min-w-0">
                  <h1 className="font-display text-[30px] font-semibold leading-[1.1] tracking-[-0.02em] text-white sm:text-[38px] lg:text-[42px]">
                    <span className="block font-sans text-lg font-medium tracking-normal text-[#FFE7EA]/85 sm:text-xl">
                      Hi {displayName},
                    </span>
                    <span>
                      {data
                        ? `${data.summary.attendance_percentage}% attendance.`
                        : "your attendance."}
                    </span>
                  </h1>
                  <p className="mt-2.5 text-sm tabular-nums text-[#FFE7EA]/85">
                    {data
                      ? `${data.summary.present} present · ${data.summary.absent} absent · ${data.summary.late} late`
                      : "Loading attendance summary"}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#FFE7EA]/20 bg-[#2B010B]/45 p-4 backdrop-blur-sm">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#FFE7EA]">
                    <span>Attendance Standing</span>
                    <span className="tabular-nums">{data ? `${pct}%` : "—"}</span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#2B010B]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#FF6B7A] to-white transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                    />
                  </div>
                  <p className="mt-3 text-[11px] text-[#FFE7EA]/80">
                    Tap any date below to inspect session-wise marks.
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Elevated 4-Card Summary Strip */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          <div className="rounded-2xl border border-[#E5DDD8] bg-white p-4 shadow-[var(--shadow-glacier-sm)] sm:p-5">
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

          <div className="rounded-2xl border border-[#E5DDD8] bg-white p-4 shadow-[var(--shadow-glacier-sm)] sm:p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#2B010B]">
              Present
            </p>
            <p className="crm-kpi-value mt-2 text-[#2B010B]">
              {data ? data.summary.present : "—"}
            </p>
            <p className="mt-1 text-[11px] text-[#5C464A]">Code: P</p>
          </div>

          <div className="rounded-2xl border border-[#E5DDD8] bg-white p-4 shadow-[var(--shadow-glacier-sm)] sm:p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#D4193C]">
              Absent
            </p>
            <p className="crm-kpi-value mt-2 text-[#D4193C]">
              {data ? data.summary.absent : "—"}
            </p>
            <p className="mt-1 text-[11px] text-[#5C464A]">Code: A</p>
          </div>

          <div className="rounded-2xl border border-[#E5DDD8] bg-white p-4 shadow-[var(--shadow-glacier-sm)] sm:p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#8F001A]">
              Late
            </p>
            <p className="crm-kpi-value mt-2 text-[#8F001A]">
              {data ? data.summary.late : "—"}
            </p>
            <p className="mt-1 text-[11px] text-[#5C464A]">Code: L</p>
          </div>
        </section>

        {/* Controls Bar */}
        <section className="crm-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5DDD8] p-3 sm:p-4">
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
            className="rounded-xl border border-[#FF6B7A] bg-[#FFE7EA] px-4 py-3 text-sm font-medium text-[#540012]"
          >
            {error}
          </div>
        )}

        {/* Calendar / Week Grid */}
        {loading ? (
          <CardGridSkeleton count={6} />
        ) : period === "month" ? (
          <section className="crm-surface rounded-2xl border border-[#E5DDD8] p-3 sm:p-5">
            <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold uppercase tracking-wider text-[#857074] sm:gap-2 sm:text-xs">
              {WEEKDAYS.map((wd) => (
                <div key={wd} className="py-1.5">
                  {wd}
                </div>
              ))}
            </div>

            <div className="mt-1 grid grid-cols-7 gap-1 sm:gap-2">
              {monthCells.map((cell, idx) => {
                if (!cell) {
                  return (
                    <div
                      key={`blank-${idx}`}
                      className="min-h-[54px] sm:min-h-[82px]"
                    />
                  );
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
                        isToday ? "bg-[#540012] text-white" : "text-[#2B010B]"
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
                  className="crm-card-lift crm-surface flex min-h-[120px] flex-col rounded-2xl border border-[#E5DDD8] p-3.5 text-left"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase text-[#857074]">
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
                      <p className="text-xs text-[#857074]">No sessions</p>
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
