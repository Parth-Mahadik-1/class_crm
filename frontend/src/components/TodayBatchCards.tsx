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
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-600">
        No active batches available for attendance today.
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
            className="crm-card-lift flex min-h-[104px] flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold uppercase tracking-wider text-indigo-700">
                  {batch.standard_name}
                </p>
                <h3 className="mt-0.5 truncate text-base font-bold text-slate-900">
                  {batch.name}
                </h3>
              </div>
              <span
                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                  isMarked
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-100 text-amber-900"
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

            <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Users className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                {batch.students_count}{" "}
                {batch.students_count === 1 ? "student" : "students"}
              </span>
              <span className="font-semibold text-indigo-700">
                {isMarked ? "Review / Edit" : "Mark now"} →
              </span>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
