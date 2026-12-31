import { Calendar, Check, Clock, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { CardGridSkeleton, EmptyState } from "../../components";
import { isValidIsoDate, NotFoundCard } from "../../components/NotFoundCard";
import { PortalLayout } from "../../layouts/PortalLayout";
import {
  fetchStudentAttendance,
  type AttendanceStatus,
  type StudentAttendanceRecord,
} from "../../services/attendanceService";
import { isRequestCanceled } from "../../utils/academicCache";
import { getApiErrorMessage } from "../../utils/errors";
import { formatDate } from "../../utils/formatters";

const STATUS_META: Record<
  AttendanceStatus,
  { letter: string; label: string; pillClass: string; icon: typeof Check }
> = {
  present: {
    letter: "P",
    label: "Present",
    pillClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
    icon: Check,
  },
  absent: {
    letter: "A",
    label: "Absent",
    pillClass: "bg-rose-100 text-rose-800 border-rose-200",
    icon: X,
  },
  late: {
    letter: "L",
    label: "Late",
    pillClass: "bg-amber-100 text-amber-800 border-amber-200",
    icon: Clock,
  },
};

export function StudentAttendanceDayPage() {
  const { dayDate } = useParams<{ dayDate: string }>();
  const [searchParams] = useSearchParams();
  const returnPeriod = searchParams.get("period") === "week" ? "week" : "month";
  const returnDate = searchParams.get("date") ?? dayDate ?? "";

  const validDay = isValidIsoDate(dayDate);
  const backUrl = `/student/attendance?period=${returnPeriod}${
    isValidIsoDate(returnDate) ? `&date=${returnDate}` : ""
  }`;

  const [records, setRecords] = useState<StudentAttendanceRecord[]>([]);
  const [loading, setLoading] = useState(validDay);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [dayDate]);

  useEffect(() => {
    if (!validDay || !dayDate) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetchStudentAttendance({ period: "week", date: dayDate }, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setRecords(res.records.filter((r) => r.session_date === dayDate));
        }
      })
      .catch((err) => {
        if (!isRequestCanceled(err)) {
          setError(getApiErrorMessage(err, "Unable to load sessions for this date."));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [validDay, dayDate]);

  const titleDate = useMemo(
    () => (validDay && dayDate ? formatDate(dayDate) : "Not found"),
    [validDay, dayDate]
  );

  return (
    <PortalLayout
      title={titleDate}
      backTo={backUrl}
      breadcrumbs={[
        { label: "Dashboard", to: "/student/dashboard" },
        { label: "Attendance", to: backUrl },
        { label: titleDate },
      ]}
    >
      {!validDay ? (
        <NotFoundCard
          title="Not found"
          message="The requested attendance date is invalid."
          backTo="/student/attendance"
          backLabel="Back to Attendance"
        />
      ) : loading ? (
        <CardGridSkeleton count={2} />
      ) : error ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {error}
        </div>
      ) : records.length === 0 ? (
        <EmptyState
          icon={<Calendar className="h-5 w-5" />}
          title={`No sessions on ${titleDate}`}
          description="No attendance sessions were marked on this date."
        />
      ) : (
        <div className="crm-stagger space-y-3">
          {records.map((rec) => {
            const meta = STATUS_META[rec.status];
            const Icon = meta.icon;
            return (
              <div
                key={rec.id}
                className="crm-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4"
              >
                <div>
                  <p className="text-base font-bold text-glacier-950">
                    {rec.label}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--crm-text-muted)]">
                    {rec.standard_name} · {rec.batch_name}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${meta.pillClass}`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {meta.label} ({meta.letter})
                </span>
              </div>
            );
          })}
        </div>
      )}
    </PortalLayout>
  );
}
