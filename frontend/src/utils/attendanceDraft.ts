import type { AttendanceStatus } from "../services/attendanceService";

const DRAFT_PREFIX = "attendance_draft:";

export function getLocalTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getDefaultSessionLabel(now: Date = new Date()): "Morning" | "Evening" {
  return now.getHours() < 12 ? "Morning" : "Evening";
}

export function buildDraftKey(params: {
  standardId: string;
  batchId: string;
  sessionDate: string;
  label: string;
}): string {
  const normLabel = params.label.trim().toLowerCase() || "morning";
  return `${DRAFT_PREFIX}${params.standardId}:${params.batchId || "all"}:${params.sessionDate}:${normLabel}`;
}

export function readAttendanceDraft(
  key: string,
): Record<string, AttendanceStatus> | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const clean: Record<string, AttendanceStatus> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v === "present" || v === "absent" || v === "late") {
        clean[k] = v;
      }
    }
    return Object.keys(clean).length > 0 ? clean : null;
  } catch {
    return null;
  }
}

export function writeAttendanceDraft(
  key: string,
  marks: Record<string, AttendanceStatus>,
): void {
  try {
    const clean: Record<string, AttendanceStatus> = {};
    for (const [id, st] of Object.entries(marks)) {
      if (st === "present" || st === "absent" || st === "late") {
        clean[id] = st;
      }
    }
    window.sessionStorage.setItem(key, JSON.stringify(clean));
  } catch {
    // Ignore storage quota issues
  }
}

export function removeAttendanceDraft(key: string): void {
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

export function clearAllAttendanceDrafts(): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const k = window.sessionStorage.key(i);
      if (k && k.startsWith(DRAFT_PREFIX)) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.sessionStorage.removeItem(k);
    }
  } catch {
    // Ignore
  }
}
