import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Download,
  Edit3,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { CardGridSkeleton, EmptyState, TableSkeleton } from "../../components";
import { isValidUuid, NotFoundCard } from "../../components/NotFoundCard";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";
import { AdminLayout } from "../../layouts/AdminLayout";
import { PortalLayout } from "../../layouts/PortalLayout";
import {
  downloadBatchRegisterCsv,
  fetchBatchRegister,
  fetchStaffBatches,
  fetchStaffStandards,
  type AttendanceStatus,
  type BatchRegisterResponse,
  type StaffBatchItem,
  type StaffStandardItem,
} from "../../services/attendanceService";
import { isRequestCanceled } from "../../utils/academicCache";
import { getLocalTodayIso } from "../../utils/attendanceDraft";
import { getApiErrorMessage } from "../../utils/errors";
import { formatDate } from "../../utils/formatters";

function parseLocalIso(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatLocalIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getLiveSessionSlot(now: Date = new Date()): "Morning" | "Afternoon" | "Evening" {
  const hour = now.getHours();
  if (hour < 12) return "Morning";
  if (hour < 17) return "Afternoon";
  return "Evening";
}

const CELL_BADGE: Record<
  AttendanceStatus,
  { letter: string; label: string; className: string; icon: typeof Check }
> = {
  present: {
    letter: "P",
    label: "Present",
    className: "border-[#2B010B] bg-[#2B010B] text-white",
    icon: Check,
  },
  absent: {
    letter: "A",
    label: "Absent",
    className: "border-[#D4193C] bg-[#D4193C] text-white",
    icon: X,
  },
  late: {
    letter: "L",
    label: "Late",
    className: "border-[#FF6B7A]/70 bg-[#FFE7EA] text-[#8F001A]",
    icon: Clock,
  },
};

export function AttendanceRegisterPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const Layout = isAdmin ? AdminLayout : PortalLayout;
  const dashboardPath = isAdmin ? "/admin/dashboard" : "/staff/dashboard";
  const attendanceRoot = isAdmin ? "/admin/attendance" : "/staff/attendance";
  const markBasePath = isAdmin ? "/admin/attendance/mark" : "/staff/mark";

  const { standardId: routeStandardId, batchId: routeBatchId } = useParams<{
    standardId?: string;
    batchId?: string;
  }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const todayIso = useMemo(() => getLocalTodayIso(), []);
  const defaultLabel = useMemo(() => getLiveSessionSlot(), []);

  const periodParam = searchParams.get("period") === "week" ? "week" : "month";
  const anchorDate = searchParams.get("date") ?? todayIso;

  const hasInvalidRouteId =
    (routeStandardId !== undefined && !isValidUuid(routeStandardId)) ||
    (routeBatchId !== undefined && !isValidUuid(routeBatchId));

  const screen: "standards" | "batches" | "register" = routeBatchId
    ? "register"
    : routeStandardId
    ? "batches"
    : "standards";

  const [standards, setStandards] = useState<StaffStandardItem[]>([]);
  const [batches, setBatches] = useState<StaffBatchItem[]>([]);
  const [screenLoading, setScreenLoading] = useState(true);
  const [screenError, setScreenError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const [register, setRegister] = useState<BatchRegisterResponse | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  const parsedAnchor = useMemo(() => parseLocalIso(anchorDate), [anchorDate]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState<number>(() =>
    parsedAnchor.getFullYear()
  );
  const [weekPickerMonth, setWeekPickerMonth] = useState<Date>(parsedAnchor);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPickerYear(parsedAnchor.getFullYear());
    setWeekPickerMonth(parsedAnchor);
    setExportMessage(null);
  }, [parsedAnchor, routeBatchId]);

  useEffect(() => {
    if (!pickerOpen) return;
    function onDocMouseDown(e: MouseEvent) {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setPickerOpen(false);
    }
    document.addEventListener("mousedown", onDocMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [pickerOpen]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [routeStandardId, routeBatchId]);

  const monthShortNames = useMemo(
    () => [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ],
    []
  );

  const updateFilterParams = useCallback(
    (updates: Record<string, string>) => {
      const next = new URLSearchParams(searchParams);
      for (const [k, v] of Object.entries(updates)) {
        if (v) next.set(k, v);
        else next.delete(k);
      }
      setSearchParams(next);
    },
    [searchParams, setSearchParams]
  );

  useEffect(() => {
    if (hasInvalidRouteId) {
      setNotFound(true);
      setScreenLoading(false);
      return;
    }

    const controller = new AbortController();
    setScreenLoading(true);
    setScreenError(null);
    setNotFound(false);

    async function loadCurrentScreen() {
      try {
        if (screen === "standards") {
          const stds = await fetchStaffStandards(controller.signal);
          if (!controller.signal.aborted) {
            setStandards(stds);
          }
          return;
        }

        if (screen === "batches" && routeStandardId) {
          const [stds, stdBatches] = await Promise.all([
            fetchStaffStandards(controller.signal),
            fetchStaffBatches(
              { standard_id: routeStandardId, date: todayIso },
              controller.signal
            ),
          ]);
          if (controller.signal.aborted) return;
          const stdExists = stds.some((s) => s.id === routeStandardId);
          if (!stdExists) {
            setNotFound(true);
            return;
          }
          setStandards(stds);
          setBatches(stdBatches);
          return;
        }

        if (screen === "register" && routeStandardId && routeBatchId) {
          const reg = await fetchBatchRegister(
            {
              standard_id: routeStandardId,
              batch_id: routeBatchId,
              period: periodParam,
              date: anchorDate,
            },
            controller.signal
          );
          if (!controller.signal.aborted) {
            setRegister(reg);
          }
        }
      } catch (err) {
        if (isRequestCanceled(err)) return;
        const msg = getApiErrorMessage(
          err,
          "Unable to load attendance information."
        );
        if (
          msg.toLowerCase().includes("not found") ||
          msg.toLowerCase().includes("does not belong")
        ) {
          setNotFound(true);
        } else {
          setScreenError(msg);
        }
      } finally {
        if (!controller.signal.aborted) {
          setScreenLoading(false);
        }
      }
    }

    void loadCurrentScreen();
    return () => controller.abort();
  }, [
    hasInvalidRouteId,
    screen,
    routeStandardId,
    routeBatchId,
    todayIso,
    periodParam,
    anchorDate,
  ]);

  function stepPeriod(dir: -1 | 1) {
    const d = parseLocalIso(anchorDate);
    if (periodParam === "week") {
      d.setDate(d.getDate() + dir * 7);
    } else {
      d.setMonth(d.getMonth() + dir);
    }
    updateFilterParams({ date: formatLocalIso(d) });
  }

  async function handleExportCsv() {
    if (!routeBatchId || !routeStandardId || exporting) return;
    setExporting(true);
    setExportMessage(null);
    try {
      const filename = await downloadBatchRegisterCsv({
        standard_id: routeStandardId,
        batch_id: routeBatchId,
        year: parsedAnchor.getFullYear(),
        month: parsedAnchor.getMonth() + 1,
      });
      showToast({
        type: "success",
        title: "CSV exported",
        message: `Downloaded ${filename}`,
      });
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : getApiErrorMessage(err, "Could not export CSV register.");
      setExportMessage(msg);
      showToast({
        type: msg === "No attendance for this month" ? "info" : "error",
        title:
          msg === "No attendance for this month"
            ? "No attendance to export"
            : "Export failed",
        message: msg,
      });
    } finally {
      setExporting(false);
    }
  }

  function handleCardKeyDown(to: string, e: React.KeyboardEvent<HTMLAnchorElement>) {
    if (e.key === " ") {
      e.preventDefault();
      navigate(to);
    }
  }

  const selectedStandard = useMemo(
    () => standards.find((s) => s.id === routeStandardId) ?? null,
    [standards, routeStandardId]
  );

  const rangeLabel = useMemo(() => {
    const d = parseLocalIso(anchorDate);
    if (periodParam === "month") {
      return d.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    }
    const dayOffset = (d.getDay() + 6) % 7;
    const start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - dayOffset);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
    const startShort = start.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
    });
    const endShort = end.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
    return `${startShort} – ${endShort}`;
  }, [anchorDate, periodParam]);

  const headerTitle = useMemo(() => {
    if (notFound) return "Not found";
    if (screen === "standards") return "Attendance";
    if (screen === "batches") return selectedStandard?.name ?? "Batches";
    return register?.batch.name ?? "Batch Register";
  }, [notFound, screen, selectedStandard, register]);

  const backTo = useMemo(() => {
    if (screen === "batches") return attendanceRoot;
    if (screen === "register" && routeStandardId) {
      return `${attendanceRoot}/${routeStandardId}`;
    }
    return undefined;
  }, [screen, attendanceRoot, routeStandardId]);

  const breadcrumbs = useMemo(() => {
    const list: { label: string; to?: string }[] = [
      { label: "Dashboard", to: dashboardPath },
    ];
    if (screen === "standards") {
      list.push({ label: "Attendance" });
      return list;
    }
    list.push({ label: "Attendance", to: attendanceRoot });
    if (screen === "batches") {
      list.push({ label: selectedStandard?.name ?? "Standard" });
      return list;
    }
    list.push({
      label: register?.standard.name ?? selectedStandard?.name ?? "Standard",
      to: routeStandardId ? `${attendanceRoot}/${routeStandardId}` : attendanceRoot,
    });
    list.push({ label: register?.batch.name ?? "Batch" });
    return list;
  }, [
    dashboardPath,
    screen,
    attendanceRoot,
    selectedStandard,
    register,
    routeStandardId,
  ]);

  const markAction =
    !notFound && routeStandardId ? (
      <Link
        to={`${markBasePath}?standard_id=${routeStandardId}${
          routeBatchId ? `&batch_id=${routeBatchId}` : ""
        }&date=${todayIso}&label=${encodeURIComponent(defaultLabel)}`}
        className="glacier-btn-primary inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
      >
        <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
        Mark Attendance
      </Link>
    ) : undefined;

  return (
    <Layout
      title={headerTitle}
      breadcrumbs={breadcrumbs}
      backTo={backTo}
      actions={markAction}
    >
      {notFound ? (
        <NotFoundCard
          title="Not found"
          message="The selected standard or batch was not found or does not belong together."
          backTo={attendanceRoot}
          backLabel="Back to Attendance"
        />
      ) : screenError ? (
        <div
          role="alert"
          className="rounded-xl border border-[#FF6B7A] bg-[#FFE7EA] px-4 py-3 text-sm font-medium text-[#540012]"
        >
          {screenError}
        </div>
      ) : screen === "standards" ? (
        /* SCREEN 1: Standards only */
        screenLoading ? (
          <CardGridSkeleton count={4} />
        ) : standards.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="h-5 w-5" />}
            title="No active standards"
            description="Create a standard and batch before recording attendance."
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {standards.map((std) => {
              const target = `${attendanceRoot}/${std.id}`;
              return (
                <Link
                  key={std.id}
                  to={target}
                  onKeyDown={(e) => handleCardKeyDown(target, e)}
                  className="crm-card-lift crm-surface group flex min-h-[108px] flex-col justify-between rounded-2xl border border-[#E5DDD8] p-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8F001A]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base font-bold text-[#2B010B] group-hover:text-[#8F001A]">
                      {std.name}
                    </span>
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FFE7EA] text-[#8F001A]">
                      <BookOpen className="h-4 w-4" aria-hidden="true" />
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs text-[#5C464A]">
                    <span className="tabular-nums">
                      {std.batches_count}{" "}
                      {std.batches_count === 1 ? "batch" : "batches"} ·{" "}
                      {std.students_count}{" "}
                      {std.students_count === 1 ? "student" : "students"}
                    </span>
                    <ChevronRight
                      className="h-4 w-4 text-[#857074] transition-transform group-hover:translate-x-0.5 group-hover:text-[#8F001A]"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        )
      ) : screen === "batches" ? (
        /* SCREEN 2: Batches in Standard only */
        screenLoading ? (
          <CardGridSkeleton count={4} />
        ) : batches.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title={`No active batches in ${selectedStandard?.name ?? "this standard"}`}
            description="Add a batch under this standard to mark and view attendance."
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {batches.map((batch) => {
              const isMarked = batch.marked_sessions_count > 0;
              const target = `${attendanceRoot}/${routeStandardId}/${batch.id}?period=month&date=${todayIso}`;
              return (
                <Link
                  key={batch.id}
                  to={target}
                  onKeyDown={(e) => handleCardKeyDown(target, e)}
                  className="crm-card-lift crm-surface group flex min-h-[108px] flex-col justify-between rounded-2xl border border-[#E5DDD8] p-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8F001A]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-base font-bold text-[#2B010B] group-hover:text-[#8F001A]">
                      {batch.name}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        isMarked
                          ? "bg-[#2B010B] text-white"
                          : "border border-[#FF6B7A]/60 bg-[#FFE7EA] text-[#8F001A]"
                      }`}
                    >
                      {isMarked ? (
                        <CheckCircle2
                          className="h-3 w-3 text-[#FF6B7A]"
                          aria-hidden="true"
                        />
                      ) : (
                        <Clock className="h-3 w-3 text-[#8F001A]" aria-hidden="true" />
                      )}
                      {isMarked ? "Marked today" : "Pending today"}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs text-[#5C464A]">
                    <span className="tabular-nums">
                      {batch.students_count}{" "}
                      {batch.students_count === 1 ? "student" : "students"}
                    </span>
                    <span className="font-semibold text-[#540012] group-hover:underline">
                      Open register →
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )
      ) : (
        /* SCREEN 3: Batch Register only */
        <div className="space-y-4">
          <div
            ref={pickerRef}
            className="crm-surface relative rounded-2xl border border-[#E5DDD8] p-3 sm:p-4"
          >
            {/* Row 1: ‹   December 2026 ▾   › */}
            <div className="flex flex-nowrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => stepPeriod(-1)}
                aria-label={periodParam === "week" ? "Previous week" : "Previous month"}
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-[#E5DDD8] bg-white text-[#2B010B] hover:border-[#FF6B7A] hover:bg-[#FFE7EA]"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                aria-expanded={pickerOpen}
                aria-haspopup="dialog"
                onClick={() => setPickerOpen((v) => !v)}
                className="inline-flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-1 rounded-xl px-2 py-2 text-sm font-bold text-[#2B010B] hover:bg-[#FFE7EA]/60 sm:flex-initial sm:px-4 sm:text-base"
              >
                <span className="truncate">{rangeLabel}</span>
                <ChevronDown className="h-4 w-4 shrink-0 text-[#857074]" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => stepPeriod(1)}
                aria-label={periodParam === "week" ? "Next week" : "Next month"}
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-[#E5DDD8] bg-white text-[#2B010B] hover:border-[#FF6B7A] hover:bg-[#FFE7EA]"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Row 2: [ Month | Week ]   [download icon] */}
            <div className="mt-2.5 flex flex-nowrap items-center justify-between gap-2 border-t border-[#E5DDD8] pt-2.5">
              <div
                role="group"
                aria-label="Filter period"
                className="inline-flex shrink-0 rounded-xl border border-[#E5DDD8] bg-[#FAF8F5] p-1"
              >
                <button
                  type="button"
                  aria-pressed={periodParam === "month"}
                  onClick={() => {
                    setPickerOpen(false);
                    updateFilterParams({ period: "month" });
                  }}
                  className={`min-h-[44px] rounded-lg px-4 text-xs font-semibold transition ${
                    periodParam === "month"
                      ? "bg-[#540012] text-white shadow-sm"
                      : "text-[#5C464A] hover:text-[#2B010B]"
                  }`}
                >
                  Month
                </button>
                <button
                  type="button"
                  aria-pressed={periodParam === "week"}
                  onClick={() => {
                    setPickerOpen(false);
                    updateFilterParams({ period: "week" });
                  }}
                  className={`min-h-[44px] rounded-lg px-4 text-xs font-semibold transition ${
                    periodParam === "week"
                      ? "bg-[#540012] text-white shadow-sm"
                      : "text-[#5C464A] hover:text-[#2B010B]"
                  }`}
                >
                  Week
                </button>
              </div>

              <button
                type="button"
                aria-label="Export CSV"
                title="Export CSV"
                disabled={exporting || screenLoading}
                onClick={() => void handleExportCsv()}
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-[#E5DDD8] bg-white text-[#540012] shadow-sm hover:border-[#FF6B7A] hover:bg-[#FFE7EA] disabled:opacity-50"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Unified Month/Year + Week Date Picker Popover */}
            {pickerOpen && (
              <div
                role="dialog"
                aria-label={
                  periodParam === "week"
                    ? "Select week by date"
                    : "Select month and year"
                }
                className="crm-drop-enter absolute left-1/2 top-14 z-40 w-[calc(100vw-1.5rem)] max-w-sm -translate-x-1/2 overflow-x-auto rounded-2xl border border-[#E5DDD8] bg-white/95 p-3 shadow-[var(--shadow-glacier-lg)] backdrop-blur-xl sm:max-w-xs sm:p-4"
              >
                {periodParam === "month" ? (
                  <div>
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        aria-label="Previous year"
                        onClick={() => setPickerYear((y) => y - 1)}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E5DDD8] bg-white text-[#2B010B] hover:bg-[#FFE7EA]"
                      >
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <span className="text-sm font-bold text-[#2B010B]">
                        {pickerYear}
                      </span>
                      <button
                        type="button"
                        aria-label="Next year"
                        onClick={() => setPickerYear((y) => y + 1)}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E5DDD8] bg-white text-[#2B010B] hover:bg-[#FFE7EA]"
                      >
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {monthShortNames.map((mName, idx) => {
                        const isSelectedMonth =
                          parsedAnchor.getFullYear() === pickerYear &&
                          parsedAnchor.getMonth() === idx;
                        return (
                          <button
                            key={mName}
                            type="button"
                            onClick={() => {
                              const mm = String(idx + 1).padStart(2, "0");
                              updateFilterParams({
                                date: `${pickerYear}-${mm}-01`,
                              });
                              setPickerOpen(false);
                            }}
                            className={`min-h-[44px] rounded-xl text-xs font-semibold transition ${
                              isSelectedMonth
                                ? "bg-[#540012] text-white shadow-sm"
                                : "bg-[#FAF8F5] text-[#2B010B] hover:bg-[#FFE7EA] hover:text-[#540012]"
                            }`}
                          >
                            {mName}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="flex justify-center overflow-x-auto">
                    <DayPicker
                      mode="single"
                      captionLayout="dropdown"
                      startMonth={new Date(2020, 0, 1)}
                      endMonth={new Date(new Date().getFullYear() + 1, 11, 31)}
                      selected={parsedAnchor}
                      month={weekPickerMonth}
                      onMonthChange={setWeekPickerMonth}
                      onSelect={(selected) => {
                        if (!selected) return;
                        updateFilterParams({ date: formatLocalIso(selected) });
                        setPickerOpen(false);
                      }}
                    />
                  </div>
                )}

                <div className="mt-3 border-t border-[#E5DDD8] pt-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      updateFilterParams({ date: todayIso });
                      setPickerOpen(false);
                    }}
                    className="min-h-[44px] w-full rounded-xl border border-[#E5DDD8] bg-[#FFE7EA]/70 px-3 py-2 text-xs font-semibold text-[#540012] hover:bg-[#FFE7EA]"
                  >
                    Today
                  </button>
                </div>
              </div>
            )}
          </div>

          {exportMessage && (
            <div
              role="status"
              className="rounded-xl border border-[#FF6B7A]/70 bg-[#FFE7EA] px-4 py-3 text-sm font-medium text-[#540012]"
            >
              {exportMessage}
            </div>
          )}

          {screenLoading ? (
            <TableSkeleton rows={6} cols={6} label="Loading batch register" />
          ) : register && register.rows.length === 0 ? (
            <EmptyState
              title="No students in this batch"
              description="Add active students to this batch to track their attendance register."
            />
          ) : register ? (
            <div className="crm-surface overflow-hidden rounded-2xl border border-[#E5DDD8]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5DDD8] bg-[#FAF8F5] px-4 py-3">
                <p className="text-xs font-medium text-[#5C464A]">
                  {register.sessions.length}{" "}
                  {register.sessions.length === 1 ? "session" : "sessions"} in range ·
                  Click any session header to edit it
                </p>
                <p className="text-[11px] text-[#857074]">
                  P = Present · A = Absent · L = Late (counted as attended)
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-[#E5DDD8] text-sm">
                  <thead className="bg-[#FAF8F5]">
                    <tr>
                      <th
                        scope="col"
                        className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#5C464A]"
                      >
                        Student ID
                      </th>
                      <th
                        scope="col"
                        className="sticky left-0 z-10 whitespace-nowrap border-r border-[#E5DDD8] bg-[#FAF8F5]/95 px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#540012] backdrop-blur-sm"
                      >
                        Name
                      </th>
                      {register.sessions.map((sess) => (
                        <th
                          key={sess.id}
                          scope="col"
                          className="whitespace-nowrap px-3 py-2 text-center"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `${markBasePath}?standard_id=${register.standard.id}&batch_id=${register.batch.id}&date=${sess.session_date}&label=${encodeURIComponent(sess.label)}`
                              )
                            }
                            title={`Edit ${formatDate(sess.session_date)} (${sess.label})`}
                            className="inline-flex min-h-[44px] flex-col items-center justify-center rounded-lg px-2 py-1 text-xs font-semibold text-[#540012] hover:bg-[#FFE7EA]"
                          >
                            <span className="inline-flex items-center gap-1">
                              {formatDate(sess.session_date)}
                              <Edit3 className="h-3 w-3" aria-hidden="true" />
                            </span>
                            <span className="text-[11px] font-normal text-[#857074]">
                              {sess.label}
                            </span>
                          </button>
                        </th>
                      ))}
                      <th
                        scope="col"
                        className="whitespace-nowrap px-3 py-3 text-center text-xs font-semibold uppercase tracking-wider text-[#2B010B]"
                      >
                        Present
                      </th>
                      <th
                        scope="col"
                        className="whitespace-nowrap px-3 py-3 text-center text-xs font-semibold uppercase tracking-wider text-[#D4193C]"
                      >
                        Absent
                      </th>
                      <th
                        scope="col"
                        className="whitespace-nowrap px-3 py-3 text-center text-xs font-semibold uppercase tracking-wider text-[#8F001A]"
                      >
                        Late
                      </th>
                      <th
                        scope="col"
                        className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-[#540012]"
                      >
                        Percentage
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-[#E5DDD8]/80 bg-white tabular-nums">
                    {register.rows.map((row) => (
                      <tr key={row.student_id} className="crm-row-hover group">
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-[#2B010B]">
                          {row.student_code}
                        </td>
                        <td className="sticky left-0 z-10 whitespace-nowrap border-r border-[#E5DDD8] bg-white px-4 py-3 font-medium text-[#2B010B] group-hover:bg-[#FFE7EA]/45">
                          {row.full_name}
                        </td>
                        {register.sessions.map((sess) => {
                          const st = row.marks[sess.id];
                          if (!st) {
                            return (
                              <td
                                key={sess.id}
                                className="whitespace-nowrap px-3 py-3 text-center text-xs text-[#857074]"
                                aria-label="Not marked"
                              >
                                —
                              </td>
                            );
                          }
                          const badge = CELL_BADGE[st];
                          const Icon = badge.icon;
                          return (
                            <td
                              key={sess.id}
                              className="whitespace-nowrap px-3 py-3 text-center"
                            >
                              <span
                                aria-label={badge.label}
                                title={badge.label}
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-bold ${badge.className}`}
                              >
                                <Icon className="h-3 w-3" aria-hidden="true" />
                                {badge.letter}
                              </span>
                            </td>
                          );
                        })}
                        <td className="whitespace-nowrap px-3 py-3 text-center font-semibold text-[#2B010B]">
                          {row.present}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-center font-semibold text-[#D4193C]">
                          {row.absent}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-center font-semibold text-[#8F001A]">
                          {row.late}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-bold text-[#540012]">
                          {row.total_marked > 0 ? `${row.percentage}%` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </Layout>
  );
}
