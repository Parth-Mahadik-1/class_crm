import axios from "axios";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Info,
  RefreshCw,
  Save,
  Search,
  Share2,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ConfirmDialog,
  EmptyState,
  FormSelect,
  TableSkeleton,
} from "../../components";
import {
  ShareAttendanceModal,
  type SavedShareBatch,
} from "../../components/ShareAttendanceModal";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";
import { AdminLayout } from "../../layouts/AdminLayout";
import { PortalLayout } from "../../layouts/PortalLayout";
import {
  fetchMarkingSheet,
  fetchStaffBatches,
  fetchStaffStandards,
  saveSessionAttendance,
  type AttendanceStatus,
  type MarkingBatch,
  type StaffBatchItem,
  type StaffStandardItem,
} from "../../services/attendanceService";
import {
  buildDraftKey,
  getLocalTodayIso,
  readAttendanceDraft,
  removeAttendanceDraft,
  writeAttendanceDraft,
} from "../../utils/attendanceDraft";
import { getApiErrorMessage } from "../../utils/errors";
import { formatDate } from "../../utils/formatters";

const PRESET_LABELS = ["Morning", "Afternoon", "Evening"] as const;

function getLiveSessionSlot(now: Date = new Date()): (typeof PRESET_LABELS)[number] {
  const hour = now.getHours();
  if (hour < 12) return "Morning";
  if (hour < 17) return "Afternoon";
  return "Evening";
}

interface SavedSummaryState {
  standardName: string;
  batchNames: string[];
  sessionDate: string;
  label: string;
  counts: { present: number; absent: number; late: number; total: number };
  nextPendingBatch: StaffBatchItem | null;
}

export function StaffMarkAttendancePage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const Layout = isAdmin ? AdminLayout : PortalLayout;
  const dashboardPath = isAdmin ? "/admin/dashboard" : "/staff/dashboard";
  const registerPath = isAdmin ? "/admin/attendance" : "/staff/attendance";
  const markBasePath = isAdmin ? "/admin/attendance/mark" : "/staff/mark";

  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const todayIso = useMemo(() => getLocalTodayIso(), []);
  const defaultLabel = useMemo(() => getLiveSessionSlot(), []);

  const standardId = searchParams.get("standard_id") ?? "";
  const batchId = searchParams.get("batch_id") ?? "";
  const sessionDate = searchParams.get("date") ?? todayIso;
  const sessionLabel = searchParams.get("label") ?? defaultLabel;

  const [pickerOpen, setPickerOpen] = useState(!standardId);
  const [labelDraft, setLabelDraft] = useState(sessionLabel);
  useEffect(() => {
    setLabelDraft(sessionLabel);
  }, [sessionLabel]);

  const draftKey = useMemo(
    () =>
      buildDraftKey({
        standardId,
        batchId,
        sessionDate,
        label: sessionLabel,
      }),
    [standardId, batchId, sessionDate, sessionLabel]
  );

  const [standards, setStandards] = useState<StaffStandardItem[]>([]);
  const [batches, setBatches] = useState<StaffBatchItem[]>([]);
  const [standardName, setStandardName] = useState("");
  const [sheetBatches, setSheetBatches] = useState<MarkingBatch[]>([]);
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>({});
  const [baselineMarks, setBaselineMarks] = useState<
    Record<string, AttendanceStatus>
  >({});
  const [draftRestored, setDraftRestored] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [savedSummary, setSavedSummary] = useState<SavedSummaryState | null>(
    null
  );
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);

  const isDirty = useMemo(() => {
    const keys = Object.keys(marks);
    if (keys.length === 0) return false;
    return keys.some((k) => marks[k] !== baselineMarks[k]);
  }, [marks, baselineMarks]);

  useEffect(() => {
    if (!standardId || loading) return;
    if (isDirty) {
      writeAttendanceDraft(draftKey, marks);
    }
  }, [draftKey, isDirty, loading, marks, standardId]);

  useEffect(() => {
    if (!isDirty) return;
    function onBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    fetchStaffStandards()
      .then((stds) => {
        setStandards(stds);
        if (!standardId && stds.length > 0) {
          const params = new URLSearchParams(searchParams);
          params.set("standard_id", stds[0].id);
          if (!params.get("label")) params.set("label", defaultLabel);
          setSearchParams(params, { replace: true });
        }
      })
      .catch(() => {});
  }, [standardId, searchParams, setSearchParams, defaultLabel]);

  useEffect(() => {
    if (!standardId) {
      setBatches([]);
      return;
    }
    fetchStaffBatches({ standard_id: standardId })
      .then(setBatches)
      .catch(() => setBatches([]));
  }, [standardId]);

  const loadSheet = useCallback(async () => {
    if (!standardId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    setSaveError(null);
    setSavedSummary(null);
    setConflictMessage(null);
    try {
      const data = await fetchMarkingSheet({
        standard_id: standardId,
        batch_id: batchId || undefined,
        date: sessionDate,
        label: sessionLabel.trim() || defaultLabel,
      });
      setStandardName(data.standard.name);
      setSheetBatches(data.batches);
      const initial: Record<string, AttendanceStatus> = {};
      for (const b of data.batches) {
        for (const st of b.students) {
          initial[st.id] = st.status;
        }
      }
      setBaselineMarks(initial);

      const savedDraft = readAttendanceDraft(draftKey);
      if (savedDraft) {
        const merged = { ...initial };
        let restoredAny = false;
        for (const id of Object.keys(initial)) {
          if (savedDraft[id] && savedDraft[id] !== initial[id]) {
            merged[id] = savedDraft[id];
            restoredAny = true;
          }
        }
        setMarks(merged);
        setDraftRestored(restoredAny);
      } else {
        setMarks(initial);
        setDraftRestored(false);
      }
    } catch (err) {
      setLoadError(
        getApiErrorMessage(err, "Unable to load attendance roster.")
      );
    } finally {
      setLoading(false);
    }
  }, [standardId, batchId, sessionDate, sessionLabel, defaultLabel, draftKey]);

  useEffect(() => {
    loadSheet();
  }, [loadSheet]);

  function runWithUnsavedGuard(action: () => void) {
    if (isDirty) {
      setPendingAction(() => action);
    } else {
      action();
    }
  }

  function updateParam(updates: Record<string, string>) {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(updates)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setSearchParams(next);
  }

  function setStudentStatus(studentId: string, status: AttendanceStatus) {
    setSaveError(null);
    setMarks((prev) => ({ ...prev, [studentId]: status }));
  }

  function markAllVisible(status: AttendanceStatus) {
    setSaveError(null);
    const q = searchQuery.trim().toLowerCase();
    setMarks((prev) => {
      const next = { ...prev };
      for (const b of sheetBatches) {
        for (const st of b.students) {
          if (
            !q ||
            st.full_name.toLowerCase().includes(q) ||
            st.student_code.toLowerCase().includes(q)
          ) {
            next[st.id] = status;
          }
        }
      }
      return next;
    });
  }

  const filteredBatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sheetBatches.map((b) => ({
      ...b,
      students: q
        ? b.students.filter(
            (st) =>
              st.full_name.toLowerCase().includes(q) ||
              st.student_code.toLowerCase().includes(q)
          )
        : b.students,
    }));
  }, [sheetBatches, searchQuery]);

  const counts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let late = 0;
    for (const st of Object.values(marks)) {
      if (st === "present") present += 1;
      else if (st === "absent") absent += 1;
      else if (st === "late") late += 1;
    }
    return { present, absent, late, total: present + absent + late };
  }, [marks]);

  const anyAlreadyMarked = useMemo(
    () => sheetBatches.some((b) => b.existing_session !== null),
    [sheetBatches]
  );

  const savedShareBatches = useMemo<SavedShareBatch[]>(() => {
    return sheetBatches
      .filter((b) => b.existing_session !== null)
      .map((b) => ({
        id: b.id,
        name: b.name,
        sessionDate: b.existing_session!.session_date,
        sessionLabel: b.existing_session!.label,
        students: b.students.map((st) => ({
          id: st.id,
          full_name: st.full_name,
          status: baselineMarks[st.id] ?? st.status,
        })),
      }));
  }, [sheetBatches, baselineMarks]);

  const activeBatchHeading = useMemo(() => {
    if (sheetBatches.length === 1) return sheetBatches[0].name;
    if (sheetBatches.length > 1) return "All batches";
    const match = batches.find((b) => b.id === batchId);
    return match ? match.name : "Batch";
  }, [sheetBatches, batches, batchId]);

  async function handleSave(forceOverwrite = false) {
    if (saving) return;
    const cleanLabel = labelDraft.trim().replace(/\s+/g, " ");
    if (!cleanLabel) {
      setSaveError("Enter a session label (for example Morning).");
      return;
    }
    const nonEmptyBatches = sheetBatches.filter((b) => b.students.length > 0);
    if (nonEmptyBatches.length === 0) {
      setSaveError("No students in the selected batch(es) to save.");
      return;
    }

    setSaving(true);
    setSaveError(null);
    setConflictMessage(null);
    try {
      const results = await Promise.all(
        nonEmptyBatches.map((b) =>
          saveSessionAttendance({
            batch_id: b.id,
            session_date: sessionDate,
            label: cleanLabel,
            records: b.students.map((st) => ({
              student_id: st.id,
              status: marks[st.id] ?? "present",
            })),
            expected_updated_at: b.existing_session?.updated_at ?? null,
            expect_new: b.existing_session === null,
            force_overwrite: forceOverwrite,
          })
        )
      );

      removeAttendanceDraft(draftKey);
      setDraftRestored(false);
      setBaselineMarks({ ...marks });
      setSheetBatches((prev) =>
        prev.map((b) => {
          const match = results.find((r) => r.session.batch_id === b.id);
          return match
            ? {
                ...b,
                existing_session: {
                  id: match.session.id,
                  label: match.session.label,
                  session_date: match.session.session_date,
                  updated_at: match.session.updated_at,
                  marked_by_name: user?.full_name ?? null,
                },
              }
            : b;
        })
      );

      if (cleanLabel !== sessionLabel) {
        updateParam({ label: cleanLabel });
      }

      let nextPending: StaffBatchItem | null = null;
      try {
        const allToday = await fetchStaffBatches({ date: todayIso });
        const savedBatchIds = new Set(nonEmptyBatches.map((b) => b.id));
        nextPending =
          allToday.find(
            (b) =>
              b.marked_sessions_count === 0 &&
              b.students_count > 0 &&
              !savedBatchIds.has(b.id)
          ) ?? null;
      } catch {
        nextPending = null;
      }

      setSavedSummary({
        standardName: standardName || "Selected Standard",
        batchNames: nonEmptyBatches.map((b) => b.name),
        sessionDate,
        label: cleanLabel,
        counts: { ...counts },
        nextPendingBatch: nextPending,
      });

      showToast({
        type: "success",
        title: "Attendance saved",
        message: `${results.length} ${
          results.length === 1 ? "session" : "sessions"
        } saved for ${formatDate(sessionDate)} (${cleanLabel}).`,
      });
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 409) {
        const apiCode = (
          err.response.data as { error?: { code?: string; message?: string } }
        )?.error?.code;
        if (apiCode === "SESSION_MODIFIED_CONFLICT") {
          setConflictMessage(
            getApiErrorMessage(
              err,
              "Someone else saved attendance for this batch after you opened it. Confirm to overwrite their saved marks."
            )
          );
          return;
        }
      }
      const msg = getApiErrorMessage(
        err,
        "Save failed. Your marks are kept in a local draft. Try again."
      );
      setSaveError(msg);
      showToast({
        type: "error",
        title: "Could not save attendance",
        message: msg,
      });
    } finally {
      setSaving(false);
    }
  }

  function handleStudentKeyDown(
    studentId: string,
    e: React.KeyboardEvent<HTMLDivElement>
  ) {
    if (e.target instanceof HTMLInputElement) return;
    const key = e.key.toLowerCase();
    if (key === "p") setStudentStatus(studentId, "present");
    else if (key === "a") setStudentStatus(studentId, "absent");
    else if (key === "l") setStudentStatus(studentId, "late");
  }

  return (
    <Layout
      title="Mark Attendance"
      onBack={() => runWithUnsavedGuard(() => navigate(-1))}
      breadcrumbs={[
        { label: "Dashboard", to: dashboardPath },
        { label: "Attendance", to: registerPath },
        { label: "Mark" },
      ]}
    >
      <div className="space-y-4 pb-44 sm:pb-32">
        {/* Top bar back + status */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => runWithUnsavedGuard(() => navigate(dashboardPath))}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E5DDD8] bg-white px-3.5 py-2 text-sm font-medium text-[#2B010B] hover:border-[#FF6B7A] hover:bg-[#FFE7EA]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Dashboard
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {draftRestored && (
              <span className="rounded-full border border-[#E5DDD8] bg-[#FFE7EA] px-3 py-1 text-xs font-semibold text-[#540012]">
                Draft restored
              </span>
            )}
            {isDirty && (
              <span className="rounded-full border border-[#FF6B7A]/70 bg-[#FFE7EA] px-3 py-1 text-xs font-semibold text-[#8F001A]">
                Unsaved changes
              </span>
            )}
          </div>
        </div>

        {/* Post-Save Summary View */}
        {savedSummary ? (
          <section className="crm-surface rounded-2xl border border-[#E5DDD8] bg-white p-6 shadow-[var(--shadow-glacier-md)]">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#2B010B] text-[#FF6B7A]">
                  <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#2B010B]">
                    Attendance Saved
                  </h2>
                  <p className="mt-0.5 text-sm text-[#5C464A]">
                    {savedSummary.standardName} ·{" "}
                    {savedSummary.batchNames.join(", ")} ·{" "}
                    {formatDate(savedSummary.sessionDate)} ({savedSummary.label})
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-[#E5DDD8] bg-[#FAF8F5] p-3 text-center">
                <p className="text-xs font-medium text-[#5C464A]">Total</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-[#2B010B]">
                  {savedSummary.counts.total}
                </p>
              </div>
              <div className="rounded-xl border border-[#2B010B] bg-[#2B010B] p-3 text-center">
                <p className="text-xs font-medium text-[#FFE7EA]">Present</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-white">
                  {savedSummary.counts.present}
                </p>
              </div>
              <div className="rounded-xl border border-[#FF6B7A]/70 bg-[#FFE7EA] p-3 text-center">
                <p className="text-xs font-medium text-[#8F001A]">Absent</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-[#D4193C]">
                  {savedSummary.counts.absent}
                </p>
              </div>
              <div className="rounded-xl border border-[#FF6B7A]/50 bg-[#FAF8F5] p-3 text-center">
                <p className="text-xs font-medium text-[#8F001A]">Late</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-[#540012]">
                  {savedSummary.counts.late}
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setSavedSummary(null)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E5DDD8] bg-white px-4 py-2 text-sm font-semibold text-[#2B010B] hover:border-[#FF6B7A] hover:bg-[#FFE7EA]"
              >
                Edit Marks
              </button>

              {savedShareBatches.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShareModalOpen(true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E5DDD8] bg-[#FFE7EA] px-4 py-2 text-sm font-semibold text-[#540012] hover:border-[#FF6B7A]"
                >
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                  Share
                </button>
              )}

              {savedSummary.nextPendingBatch ? (
                <button
                  type="button"
                  onClick={() => {
                    const next = savedSummary.nextPendingBatch!;
                    setSavedSummary(null);
                    navigate(
                      `${markBasePath}?standard_id=${next.standard_id}&batch_id=${next.id}&date=${todayIso}&label=${encodeURIComponent(defaultLabel)}`
                    );
                  }}
                  className="glacier-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2 text-sm font-semibold"
                >
                  Next pending batch ({savedSummary.nextPendingBatch.standard_name} ·{" "}
                  {savedSummary.nextPendingBatch.name})
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : (
                <span className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2B010B] px-4 py-2 text-sm font-semibold text-white">
                  <CheckCircle2 className="h-4 w-4 text-[#FF6B7A]" aria-hidden="true" />
                  All batches marked for today
                </span>
              )}
            </div>
          </section>
        ) : (
          <>
            {/* Compact Selection Bar + "Choose another" */}
            <section className="crm-surface rounded-2xl border border-[#E5DDD8] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#8F001A]">
                    {standardName || "Select Standard"} · {activeBatchHeading}
                  </p>
                  <p className="mt-0.5 text-sm font-medium text-[#2B010B]">
                    {formatDate(sessionDate)} · Session:{" "}
                    <strong>{sessionLabel}</strong>
                  </p>
                </div>

                <button
                  type="button"
                  aria-expanded={pickerOpen}
                  onClick={() => setPickerOpen((v) => !v)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E5DDD8] bg-white px-3.5 py-2 text-xs font-semibold text-[#2B010B] hover:border-[#FF6B7A] hover:bg-[#FFE7EA]"
                >
                  <SlidersHorizontal
                    className="h-4 w-4 text-[#8F001A]"
                    aria-hidden="true"
                  />
                  Choose another
                  {pickerOpen ? (
                    <ChevronUp className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>

              {pickerOpen && (
                <div className="mt-4 grid gap-3 border-t border-[#E5DDD8] pt-4 sm:grid-cols-2 lg:grid-cols-4">
                  <FormSelect
                    id="mark-standard"
                    label="Standard"
                    value={standardId}
                    options={standards.map((s) => ({ value: s.id, label: s.name }))}
                    onChange={(e) => {
                      const nextStd = e.target.value;
                      runWithUnsavedGuard(() =>
                        updateParam({ standard_id: nextStd, batch_id: "" })
                      );
                    }}
                  />

                  <FormSelect
                    id="mark-batch"
                    label="Batch"
                    value={batchId}
                    options={[
                      { value: "", label: "All batches" },
                      ...batches.map((b) => ({
                        value: b.id,
                        label: `${b.name} (${b.students_count})`,
                      })),
                    ]}
                    onChange={(e) => {
                      const nextBatch = e.target.value;
                      runWithUnsavedGuard(() =>
                        updateParam({ batch_id: nextBatch })
                      );
                    }}
                  />

                  <div>
                    <label
                      htmlFor="mark-date"
                      className="block text-sm font-medium text-[#2B010B]"
                    >
                      Date
                    </label>
                    <input
                      id="mark-date"
                      type="date"
                      max={todayIso}
                      value={sessionDate}
                      onChange={(e) => {
                        const nextDate = e.target.value;
                        if (!nextDate || nextDate > todayIso) return;
                        runWithUnsavedGuard(() => updateParam({ date: nextDate }));
                      }}
                      className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-[#E5DDD8] bg-white px-3.5 py-2 text-sm text-[#2B010B] focus:border-[#8F001A] focus:outline-none focus:ring-2 focus:ring-[#FF6B7A]/25"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="mark-label"
                      className="block text-sm font-medium text-[#2B010B]"
                    >
                      Session Label
                    </label>
                    <input
                      id="mark-label"
                      type="text"
                      maxLength={60}
                      value={labelDraft}
                      onChange={(e) => setLabelDraft(e.target.value)}
                      onBlur={() => {
                        const clean = labelDraft.trim();
                        if (clean && clean !== sessionLabel) {
                          runWithUnsavedGuard(() => updateParam({ label: clean }));
                        }
                      }}
                      placeholder={defaultLabel}
                      className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-[#E5DDD8] bg-white px-3.5 py-2 text-sm text-[#2B010B] focus:border-[#8F001A] focus:outline-none focus:ring-2 focus:ring-[#FF6B7A]/25"
                    />
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {PRESET_LABELS.map((lbl) => (
                        <button
                          key={lbl}
                          type="button"
                          onClick={() =>
                            runWithUnsavedGuard(() => {
                              setLabelDraft(lbl);
                              updateParam({ label: lbl });
                            })
                          }
                          className={`min-h-[32px] rounded-lg px-2.5 py-1 text-xs font-semibold ${
                            sessionLabel.toLowerCase() === lbl.toLowerCase()
                              ? "bg-[#540012] text-white"
                              : "border border-[#E5DDD8] bg-[#FAF8F5] text-[#540012] hover:bg-[#FFE7EA]"
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5DDD8] pt-4">
                <div className="relative w-full sm:max-w-xs">
                  <Search
                    className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#857074]"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search student name or ID..."
                    aria-label="Search students"
                    className="block min-h-[44px] w-full rounded-xl border border-[#E5DDD8] bg-white py-2 pl-9 pr-3 text-sm text-[#2B010B] placeholder-[#857074] focus:border-[#8F001A] focus:outline-none focus:ring-2 focus:ring-[#FF6B7A]/25"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => markAllVisible("present")}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#2B010B] bg-[#2B010B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#540012]"
                  >
                    <Check className="h-4 w-4 text-[#FF6B7A]" aria-hidden="true" />
                    Mark all present
                  </button>
                  <button
                    type="button"
                    onClick={() => markAllVisible("absent")}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#FF6B7A] bg-[#FFE7EA] px-3.5 py-2 text-xs font-semibold text-[#8F001A] hover:bg-[#D4193C] hover:text-white"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                    Mark all absent
                  </button>
                </div>
              </div>
            </section>

            {/* Already marked notice */}
            {anyAlreadyMarked && !loading && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5DDD8] bg-[#FFE7EA]/65 px-4 py-3 text-sm text-[#2B010B]"
              >
                <div className="flex items-start gap-2.5">
                  <Info
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#8F001A]"
                    aria-hidden="true"
                  />
                  <span>
                    <strong>Already marked.</strong> Showing saved attendance for{" "}
                    <strong>{formatDate(sessionDate)}</strong> ({sessionLabel}).
                    Update any marks below and save.
                  </span>
                </div>
                {savedShareBatches.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShareModalOpen(true)}
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-[#E5DDD8] bg-white px-3.5 py-2 text-xs font-semibold text-[#540012] shadow-sm hover:border-[#FF6B7A] hover:bg-[#FFE7EA]"
                  >
                    <Share2 className="h-4 w-4" aria-hidden="true" />
                    Share
                  </button>
                )}
              </div>
            )}

            {loadError && (
              <div
                role="alert"
                className="rounded-xl border border-[#FF6B7A] bg-[#FFE7EA] px-4 py-3 text-sm font-medium text-[#540012]"
              >
                {loadError}
              </div>
            )}

            {/* Roster grouped by batch */}
            {loading ? (
              <TableSkeleton rows={8} cols={3} label="Loading batch roster" />
            ) : sheetBatches.length === 0 || counts.total === 0 ? (
              <EmptyState
                title="No active students found"
                description="There are no active students assigned to the selected standard or batch."
              />
            ) : (
              <div className="space-y-6">
                {filteredBatches.map((batch) => (
                  <section key={batch.id} className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-bold uppercase tracking-wider text-[#540012]">
                          {batch.name}
                        </h2>
                        <span className="rounded-full border border-[#E5DDD8] bg-[#FAF8F5] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#2B010B]">
                          {batch.students.length}
                        </span>
                        {batch.existing_session && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#2B010B] px-2.5 py-0.5 text-xs font-semibold text-white">
                            <CheckCircle2
                              className="h-3.5 w-3.5 text-[#FF6B7A]"
                              aria-hidden="true"
                            />
                            Already marked
                            {batch.existing_session.marked_by_name
                              ? ` by ${batch.existing_session.marked_by_name}`
                              : ""}
                          </span>
                        )}
                      </div>
                    </div>

                    {batch.students.length === 0 ? (
                      <p className="rounded-xl border border-[#E5DDD8] bg-white px-4 py-4 text-sm text-[#5C464A]">
                        No matching students in {batch.name}.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#E5DDD8] overflow-hidden rounded-2xl border border-[#E5DDD8] bg-white shadow-[var(--shadow-glacier-sm)]">
                        {batch.students.map((student) => {
                          const status = marks[student.id] ?? "present";
                          return (
                            <div
                              key={student.id}
                              tabIndex={0}
                              onKeyDown={(e) =>
                                handleStudentKeyDown(student.id, e)
                              }
                              className="flex flex-col gap-3 px-4 py-3.5 focus-visible:bg-[#FFE7EA]/45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8F001A] sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-[#2B010B]">
                                  {student.full_name}
                                </p>
                                <p className="font-mono text-xs text-[#857074]">
                                  {student.student_code} · Press P / A / L
                                </p>
                              </div>

                              <div
                                role="group"
                                aria-label={`Attendance for ${student.full_name}`}
                                className="grid grid-cols-3 gap-1.5 sm:w-auto sm:gap-2"
                              >
                                <button
                                  type="button"
                                  aria-pressed={status === "present"}
                                  onClick={() =>
                                    setStudentStatus(student.id, "present")
                                  }
                                  className={`inline-flex min-h-[44px] items-center justify-center gap-1 rounded-full border px-2.5 py-2 text-xs font-semibold transition sm:gap-1.5 sm:px-3.5 ${
                                    status === "present"
                                      ? "border-[#2B010B] bg-[#2B010B] text-white shadow-sm"
                                      : "border-[#E5DDD8] bg-[#FAF8F5] text-[#2B010B] hover:bg-[#FFE7EA]"
                                  }`}
                                >
                                  <Check
                                    className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4"
                                    aria-hidden="true"
                                  />
                                  <span>Present</span>
                                </button>

                                <button
                                  type="button"
                                  aria-pressed={status === "absent"}
                                  onClick={() =>
                                    setStudentStatus(student.id, "absent")
                                  }
                                  className={`inline-flex min-h-[44px] items-center justify-center gap-1 rounded-full border px-2.5 py-2 text-xs font-semibold transition sm:gap-1.5 sm:px-3.5 ${
                                    status === "absent"
                                      ? "border-[#D4193C] bg-[#D4193C] text-white shadow-sm"
                                      : "border-[#E5DDD8] bg-[#FAF8F5] text-[#2B010B] hover:bg-[#FFE7EA]"
                                  }`}
                                >
                                  <X
                                    className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4"
                                    aria-hidden="true"
                                  />
                                  <span>Absent</span>
                                </button>

                                <button
                                  type="button"
                                  aria-pressed={status === "late"}
                                  onClick={() =>
                                    setStudentStatus(student.id, "late")
                                  }
                                  className={`inline-flex min-h-[44px] items-center justify-center gap-1 rounded-full border px-2.5 py-2 text-xs font-semibold transition sm:gap-1.5 sm:px-3.5 ${
                                    status === "late"
                                      ? "border-[#8F001A] bg-[#8F001A] text-white shadow-sm"
                                      : "border-[#E5DDD8] bg-[#FAF8F5] text-[#2B010B] hover:border-[#FF6B7A] hover:bg-[#FFE7EA]"
                                  }`}
                                >
                                  <Clock
                                    className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4"
                                    aria-hidden="true"
                                  />
                                  <span>Late</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Fixed Bottom Action Bar */}
      {!savedSummary && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E5DDD8] bg-[#FAF8F5]/95 shadow-[0_-8px_24px_-8px_rgba(43,1,11,0.12)] backdrop-blur-md lg:pl-[270px]">
          <div className="mx-auto max-w-6xl px-4 py-3 sm:px-6">
            {saveError && (
              <div
                role="alert"
                className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-[#FF6B7A] bg-[#FFE7EA] px-3 py-2 text-xs font-medium text-[#540012]"
              >
                <span className="flex items-center gap-1.5">
                  <AlertCircle
                    className="h-4 w-4 shrink-0 text-[#D4193C]"
                    aria-hidden="true"
                  />
                  {saveError}
                </span>
                <button
                  type="button"
                  onClick={() => void handleSave(false)}
                  disabled={saving}
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-md bg-[#D4193C] px-2.5 py-1 font-semibold text-white hover:bg-[#8F001A]"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tabular-nums sm:gap-3 sm:text-sm">
                <span className="inline-flex items-center gap-1 rounded-lg bg-[#2B010B] px-2.5 py-1 text-white">
                  <Check className="h-3.5 w-3.5 text-[#FF6B7A]" aria-hidden="true" />
                  Present: {counts.present}
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg border border-[#FF6B7A]/70 bg-[#FFE7EA] px-2.5 py-1 text-[#D4193C]">
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Absent: {counts.absent}
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg border border-[#E5DDD8] bg-white px-2.5 py-1 text-[#8F001A]">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  Late: {counts.late}
                </span>
              </div>

              <button
                type="button"
                disabled={saving || loading || counts.total === 0}
                onClick={() => void handleSave(false)}
                className="glacier-btn-primary inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                {saving
                  ? "Saving..."
                  : anyAlreadyMarked
                  ? "Update Attendance"
                  : "Save Attendance"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Share Saved Attendance Modal */}
      <ShareAttendanceModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        standardName={standardName}
        savedBatches={savedShareBatches}
        hasUnsavedChanges={isDirty}
      />

      {/* Concurrent Edit / Overwrite Warning */}
      <ConfirmDialog
        open={Boolean(conflictMessage)}
        title="Session Updated Elsewhere"
        message={
          conflictMessage ??
          "Someone else saved this attendance session after you opened it."
        }
        confirmLabel="Overwrite Saved Marks"
        cancelLabel="Reload Latest"
        variant="danger"
        loading={saving}
        onConfirm={() => void handleSave(true)}
        onCancel={() => {
          setConflictMessage(null);
          removeAttendanceDraft(draftKey);
          void loadSheet();
        }}
      />

      {/* Unsaved Draft Discard Warning */}
      <ConfirmDialog
        open={Boolean(pendingAction)}
        title="Discard Unsaved Marks?"
        message="You have unsaved attendance marks. Leaving or switching filters will discard them."
        confirmLabel="Discard & Continue"
        variant="danger"
        onConfirm={() => {
          const fn = pendingAction;
          setPendingAction(null);
          removeAttendanceDraft(draftKey);
          fn?.();
        }}
        onCancel={() => setPendingAction(null)}
      />
    </Layout>
  );
}
