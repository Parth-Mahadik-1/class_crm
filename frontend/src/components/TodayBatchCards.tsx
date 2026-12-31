import { ArrowUpRight, CheckCircle2, Clock, Users } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router-dom";
import type { StaffBatchItem } from "../services/attendanceService";
import { getLocalTodayIso } from "../utils/attendanceDraft";

interface TodayBatchCardsProps {
  batches: StaffBatchItem[];
  markBasePath: "/staff/mark" | "/admin/attendance/mark";
  loading?: boolean;
  error?: string | null;
}

const SESSION_SLOTS = ["Morning", "Afternoon", "Evening"] as const;

function getLiveSessionSlot(now: Date = new Date()): (typeof SESSION_SLOTS)[number] {
  const hour = now.getHours();
  if (hour < 12) return "Morning";
  if (hour < 17) return "Afternoon";
  return "Evening";
}

export function TodayBatchCards({
  batches,
  markBasePath,
  loading = false,
  error = null,
}: TodayBatchCardsProps) {
  const todayIso = useMemo(() => getLocalTodayIso(), []);
  const activeSlot = useMemo(() => getLiveSessionSlot(), []);

  const sortedBatches = useMemo(() => {
    return [...batches].sort((a, b) => {
      const aPending = a.marked_sessions_count === 0 ? 0 : 1;
      const bPending = b.marked_sessions_count === 0 ? 0 : 1;
      if (aPending !== bPending) return aPending - bPending;
      const stdCmp = a.standard_name.localeCompare(b.standard_name);
      if (stdCmp !== 0) return stdCmp;
      return a.name.localeCompare(b.name);
    });
  }, [batches]);

  if (loading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-32 animate-pulse rounded-2xl border border-[#E5DDD8] bg-white p-4"
          />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-[#FF6B7A] bg-[#FFE7EA] px-4 py-3 text-sm font-medium text-[#540012]"
      >
        {error}
      </div>
    );
  }

  if (sortedBatches.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[#E5DDD8] bg-white/80 p-6 text-center text-sm text-[#5C464A]">
        No active batches available for attendance today.
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {sortedBatches.map((batch) => {
        const isMarked = batch.marked_sessions_count > 0;
        const defaultTarget = `${markBasePath}?standard_id=${batch.standard_id}&batch_id=${batch.id}&date=${todayIso}&label=${encodeURIComponent(activeSlot)}`;

        return (
          <div
            key={batch.id}
            className="crm-card-lift flex flex-col justify-between rounded-2xl border border-[#E5DDD8] bg-white p-4"
          >
            <Link
              to={defaultTarget}
              className="group block rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8F001A]"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-bold uppercase tracking-[0.14em] text-[#8F001A]">
                    {batch.standard_name}
                  </p>
                  <h3 className="mt-1 flex items-center gap-1.5 truncate text-base font-bold text-[#2B010B] group-hover:text-[#8F001A]">
                    <span className="truncate">{batch.name}</span>
                    <ArrowUpRight
                      className="h-3.5 w-3.5 shrink-0 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                      aria-hidden="true"
                    />
                  </h3>
                </div>

                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                    isMarked
                      ? "bg-[#2B010B] text-white"
                      : "border border-[#FF6B7A]/60 bg-[#FFE7EA] text-[#8F001A]"
                  }`}
                >
                  {isMarked ? (
                    <CheckCircle2
                      className="h-3.5 w-3.5 text-[#FF6B7A]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Clock
                      className="h-3.5 w-3.5 text-[#8F001A]"
                      aria-hidden="true"
                    />
                  )}
                  {isMarked ? "Marked" : "Pending"}
                </span>
              </div>

              <div className="mt-2.5 flex items-center justify-between text-xs text-[#5C464A]">
                <span className="inline-flex items-center gap-1.5 font-medium tabular-nums">
                  <Users
                    className="h-3.5 w-3.5 text-[#857074]"
                    aria-hidden="true"
                  />
                  {batch.students_count}{" "}
                  {batch.students_count === 1 ? "student" : "students"}
                </span>
                <span className="font-semibold text-[#540012] group-hover:underline">
                  {isMarked ? "Review / Edit" : "Mark now"}
                </span>
              </div>
            </Link>

            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#E5DDD8]/80 pt-2.5">
              <span className="mr-1 text-[10px] font-semibold uppercase tracking-wider text-[#857074]">
                Session
              </span>
              {SESSION_SLOTS.map((slot) => {
                const isLive = slot === activeSlot;
                const slotTarget = `${markBasePath}?standard_id=${batch.standard_id}&batch_id=${batch.id}&date=${todayIso}&label=${encodeURIComponent(slot)}`;
                return (
                  <Link
                    key={slot}
                    to={slotTarget}
                    className={`inline-flex min-h-[28px] items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                      isLive
                        ? "bg-[#540012] text-white hover:bg-[#8F001A]"
                        : "border border-[#E5DDD8] bg-[#FAF8F5] text-[#5C464A] hover:border-[#FF6B7A] hover:bg-[#FFE7EA] hover:text-[#540012]"
                    }`}
                  >
                    {isLive && (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-[#FF6B7A]"
                        aria-hidden="true"
                      />
                    )}
                    {slot}
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
