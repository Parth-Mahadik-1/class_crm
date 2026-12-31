import { CheckCircle2, Clock, Users } from "lucide-react";
import { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { StaffBatchItem } from "../services/attendanceService";
import { getDefaultSessionLabel, getLocalTodayIso } from "../utils/attendanceDraft";

interface TodayBatchCardsProps {
  batches: StaffBatchItem[];
  markBasePath: "/staff/mark" | "/admin/attendance/mark";
  loading?: boolean;
  error?: string | null;
}

export function TodayBatchCards({
  batches,
  markBasePath,
  loading = false,
  error = null,
}: TodayBatchCardsProps) {
  const navigate = useNavigate();
  const todayIso = useMemo(() => getLocalTodayIso(), []);
  const defaultLabel = useMemo(() => getDefaultSessionLabel(), []);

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
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white p-4"
          />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
      >
        {error}
      </div>
    );
  }

  if (sortedBatches.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[#E5DDD8] bg-white/60 p-6 text-center text-sm text-[#5C464A]">
        No active batches available for attendance today.
      </div>
    );
  }

  return (
    <div className="crm-stagger grid gap-3 sm:grid-cols-2">
      {sortedBatches.map((batch) => {
        const isMarked = batch.marked_sessions_count > 0;
        const target = `${markBasePath}?standard_id=${batch.standard_id}&batch_id=${batch.id}&date=${todayIso}&label=${encodeURIComponent(defaultLabel)}`;
        return (
          <Link
            key={batch.id}
            to={target}
            onKeyDown={(e) => {
              if (e.key === " ") {
                e.preventDefault();
                navigate(target);
              }
            }}
            className="crm-card-lift crm-surface flex min-h-[104px] flex-col justify-between rounded-2xl border p-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8F001A]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold uppercase tracking-wider text-[#8F001A]">
                  {batch.standard_name}
                </p>
                <h3 className="mt-0.5 truncate text-base font-bold text-[#2B010B]">
                  {batch.name}
                </h3>
              </div>
              <span
                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                  isMarked
                    ? "bg-[#2B010B] text-white"
                    : "bg-[#FFE7EA] text-[#8F001A]"
                }`}
              >
                {isMarked ? (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {isMarked ? "Marked" : "Pending"}
              </span>
            </div>

            <div className="mt-3 flex items-center justify-between text-xs text-[#5C464A]">
              <span className="inline-flex items-center gap-1.5 font-medium tabular-nums">
                <Users className="h-3.5 w-3.5 text-[#857074]" aria-hidden="true" />
                {batch.students_count}{" "}
                {batch.students_count === 1 ? "student" : "students"}
              </span>
              <span className="font-semibold text-[#540012]">
                {isMarked ? "Review / Edit" : "Mark now"}
              </span>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
