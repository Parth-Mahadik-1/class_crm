import type { AttendanceStatus } from "../services/attendanceService";

const CATEGORY_HEADING: Record<AttendanceStatus, string> = {
  absent: "Absent",
  present: "Present",
  late: "Late",
};

export function formatDdMmYyyy(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (m) {
    return `${m[3]}-${m[2]}-${m[1]}`;
  }
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

export function buildAttendanceShareMessage(params: {
  standardName: string;
  batchName: string;
  sessionDate: string;
  sessionLabel: string;
  category: AttendanceStatus;
  studentNames: string[];
}): string {
  const header = `${params.standardName}, Batch ${params.batchName} | ${formatDdMmYyyy(
    params.sessionDate
  )}, ${params.sessionLabel}`;
  const heading = `${CATEGORY_HEADING[params.category]}:`;
  const numbered = params.studentNames.map((name, idx) => `${idx + 1}. ${name}`);
  return [header, heading, ...numbered].join("\n");
}

export function buildWhatsAppShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export async function shareAttendanceMessage(
  message: string
): Promise<"shared" | "whatsapp" | "cancelled"> {
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ text: message });
      return "shared";
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return "cancelled";
      }
      // Fall through to WhatsApp web link if navigator.share is rejected by desktop browser
    }
  }

  window.open(buildWhatsAppShareUrl(message), "_blank", "noopener,noreferrer");
  return "whatsapp";
}
