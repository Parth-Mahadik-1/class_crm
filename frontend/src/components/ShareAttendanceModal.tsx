import { Check, Copy, Share2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { AttendanceStatus } from "../services/attendanceService";
import {
  buildAttendanceShareMessage,
  shareAttendanceMessage,
} from "../utils/attendanceShare";

export interface SavedShareBatch {
  id: string;
  name: string;
  sessionDate: string;
  sessionLabel: string;
  students: { id: string; full_name: string; status: AttendanceStatus }[];
}

interface ShareAttendanceModalProps {
  open: boolean;
  onClose: () => void;
  standardName: string;
  savedBatches: SavedShareBatch[];
  hasUnsavedChanges?: boolean;
}

const STATUS_TABS: { value: AttendanceStatus; label: string }[] = [
  { value: "absent", label: "Absent" },
  { value: "present", label: "Present" },
  { value: "late", label: "Late" },
];

async function copyTextWithFallback(text: string): Promise<boolean> {
  if (
    typeof navigator !== "undefined" &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === "function"
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall back to hidden textarea copy if Clipboard API fails
    }
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    textarea.style.top = "0";
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const copied = document.execCommand("copy");
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}

export function ShareAttendanceModal({
  open,
  onClose,
  standardName,
  savedBatches,
  hasUnsavedChanges = false,
}: ShareAttendanceModalProps) {
  const [category, setCategory] = useState<AttendanceStatus>("absent");
  const [selectedBatchId, setSelectedBatchId] = useState<string>("");
  const [sharing, setSharing] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    setCategory("absent");
    setSelectedBatchId(savedBatches[0]?.id ?? "");
    setCopyState("idle");
  }, [open, savedBatches]);

  useEffect(() => {
    setCopyState("idle");
  }, [category, selectedBatchId]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !sharing) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, sharing, onClose]);

  const activeBatch = useMemo(
    () =>
      savedBatches.find((b) => b.id === selectedBatchId) ??
      savedBatches[0] ??
      null,
    [savedBatches, selectedBatchId]
  );

  const countsByStatus = useMemo(() => {
    const counts: Record<AttendanceStatus, number> = {
      absent: 0,
      present: 0,
      late: 0,
    };
    if (!activeBatch) return counts;
    for (const st of activeBatch.students) {
      counts[st.status] += 1;
    }
    return counts;
  }, [activeBatch]);

  const matchingNames = useMemo(() => {
    if (!activeBatch) return [];
    return activeBatch.students
      .filter((st) => st.status === category)
      .map((st) => st.full_name);
  }, [activeBatch, category]);

  const previewMessage = useMemo(() => {
    if (!activeBatch || matchingNames.length === 0) return "";
    return buildAttendanceShareMessage({
      standardName: standardName || "Standard",
      batchName: activeBatch.name,
      sessionDate: activeBatch.sessionDate,
      sessionLabel: activeBatch.sessionLabel,
      category,
      studentNames: matchingNames,
    });
  }, [activeBatch, standardName, category, matchingNames]);

  if (!open || !activeBatch) return null;

  const isEmpty = matchingNames.length === 0;

  async function handleCopy() {
    if (isEmpty || !previewMessage) return;
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    const ok = await copyTextWithFallback(previewMessage);
    setCopyState(ok ? "copied" : "failed");
    if (ok) {
      copyTimerRef.current = window.setTimeout(() => {
        setCopyState("idle");
        copyTimerRef.current = null;
      }, 2000);
    }
  }

  async function handleConfirmShare() {
    if (isEmpty || sharing || !previewMessage) return;
    setSharing(true);
    try {
      await shareAttendanceMessage(previewMessage);
    } finally {
      setSharing(false);
    }
  }

  return (
    <div
      className="crm-backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-[#2B010B]/45 backdrop-blur-[3px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-attendance-title"
    >
      <div className="crm-panel-enter max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[#E5DDD8] bg-white p-5 shadow-[var(--shadow-glacier-lg)] sm:rounded-3xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="share-attendance-title"
              className="text-base font-bold text-[#2B010B] sm:text-lg"
            >
              Share Attendance Summary
            </h2>
            <p className="mt-0.5 text-xs text-[#5C464A]">
              Includes student names from saved attendance only.
            </p>
          </div>
          <button
            type="button"
            disabled={sharing}
            onClick={onClose}
            aria-label="Close share dialog"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[#857074] hover:bg-[#FFE7EA] hover:text-[#2B010B]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {hasUnsavedChanges && (
          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
            Showing last saved attendance (unsaved edits are not included until you save).
          </p>
        )}

        {savedBatches.length > 1 && (
          <div className="mt-4">
            <label
              htmlFor="share-batch-select"
              className="block text-xs font-semibold uppercase tracking-wider text-[#5C464A]"
            >
              Saved Batch
            </label>
            <select
              id="share-batch-select"
              value={activeBatch.id}
              onChange={(e) => setSelectedBatchId(e.target.value)}
              className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-[#E5DDD8] bg-white px-3 py-2 text-sm font-medium text-[#2B010B] focus:border-[#8F001A] focus:outline-none focus:ring-2 focus:ring-[#FF6B7A]/25"
            >
              {savedBatches.map((b) => (
                <option key={b.id} value={b.id}>
                  Batch {b.name} ({b.sessionLabel})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="mt-4">
          <span className="block text-xs font-semibold uppercase tracking-wider text-[#5C464A]">
            Include Students
          </span>
          <div
            role="radiogroup"
            aria-label="Attendance status to share"
            className="mt-2 grid grid-cols-3 gap-2"
          >
            {STATUS_TABS.map((tab) => {
              const selected = category === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setCategory(tab.value)}
                  className={`inline-flex min-h-[44px] items-center justify-center rounded-full border px-2.5 py-2 text-xs font-semibold transition sm:text-sm ${
                    selected
                      ? "border-[#540012] bg-[#540012] text-white shadow-sm"
                      : "border-[#E5DDD8] bg-white text-[#2B010B] hover:bg-[#FFE7EA]"
                  }`}
                >
                  {tab.label} ({countsByStatus[tab.value]})
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4">
          <span className="block text-xs font-semibold uppercase tracking-wider text-[#5C464A]">
            Message Preview
          </span>
          <div className="mt-2 rounded-2xl border border-[#E5DDD8] bg-[#FAF8F5] p-3.5">
            {isEmpty ? (
              <p className="py-4 text-center text-sm font-medium text-[#5C464A]">
                No students to share
              </p>
            ) : (
              <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-[#2B010B]">
                {previewMessage}
              </pre>
            )}
          </div>
        </div>

        {copyState === "failed" && (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
          >
            Could not copy
          </p>
        )}

        <div className="mt-5 grid grid-cols-3 gap-2 sm:flex sm:justify-end">
          <button
            type="button"
            disabled={sharing}
            onClick={onClose}
            className="glacier-btn-secondary min-h-[44px] rounded-full px-3 py-2 text-xs font-semibold sm:px-5 sm:text-sm"
          >
            Close
          </button>
          <button
            type="button"
            disabled={isEmpty || sharing}
            onClick={() => void handleCopy()}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold transition sm:px-5 sm:text-sm ${
              copyState === "copied"
                ? "border-[#540012] bg-[#540012] text-white"
                : "border-[#E5DDD8] bg-white text-[#2B010B] hover:bg-[#FFE7EA]"
            } disabled:cursor-not-allowed disabled:opacity-50`}
          >
            {copyState === "copied" ? (
              <>
                <Check className="h-4 w-4 shrink-0 text-white" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Copy</span>
              </>
            )}
          </button>
          <button
            type="button"
            disabled={isEmpty || sharing}
            onClick={() => void handleConfirmShare()}
            className="glacier-btn-primary inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 sm:px-5 sm:text-sm"
          >
            <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{sharing ? "Sharing..." : "Share"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
