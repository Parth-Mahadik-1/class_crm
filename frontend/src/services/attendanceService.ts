import axios from "axios";
import { api } from "./api";
import {
  getCachedValue,
  invalidateAcademicCache,
  setCachedValue,
} from "../utils/academicCache";

export type AttendanceStatus = "present" | "absent" | "late";

export interface StaffStandardItem {
  id: string;
  name: string;
  is_active: boolean;
  batches_count: number;
  students_count: number;
}

export interface StaffBatchItem {
  id: string;
  name: string;
  standard_id: string;
  standard_name: string;
  is_active: boolean;
  students_count: number;
  marked_sessions_count: number;
}

export interface MarkingStudent {
  id: string;
  student_code: string;
  full_name: string;
  status: AttendanceStatus;
}

export interface MarkingBatch {
  id: string;
  name: string;
  standard_id: string;
  existing_session: {
    id: string;
    label: string;
    session_date: string;
    updated_at: string | null;
    marked_by_name?: string | null;
  } | null;
  students: MarkingStudent[];
}

export interface MarkingSheetResponse {
  standard: { id: string; name: string };
  date: string;
  label: string;
  batches: MarkingBatch[];
}

export interface ClassSessionSummary {
  id: string;
  batch_id: string;
  batch_name: string;
  standard_id: string;
  standard_name: string;
  session_date: string;
  label: string;
  counts: {
    total: number;
    present: number;
    absent: number;
    late: number;
  };
  created_at: string | null;
  updated_at: string | null;
}

export interface SaveSessionPayload {
  batch_id: string;
  session_date: string;
  label: string;
  records: { student_id: string; status: AttendanceStatus }[];
  expected_updated_at?: string | null;
  expect_new?: boolean;
  force_overwrite?: boolean;
}

export interface StudentAttendanceRecord {
  id: string;
  session_id: string;
  session_date: string;
  label: string;
  batch_name: string;
  standard_name: string;
  status: AttendanceStatus;
  marked_at: string | null;
}

export interface StudentAttendanceResponse {
  period: "week" | "month";
  start_date: string;
  end_date: string;
  summary: {
    total_sessions: number;
    present: number;
    absent: number;
    late: number;
    attended: number;
    attendance_percentage: number;
  };
  records: StudentAttendanceRecord[];
}

export interface RegisterSessionColumn {
  id: string;
  session_date: string;
  label: string;
  updated_at: string | null;
}

export interface RegisterStudentRow {
  student_id: string;
  student_code: string;
  full_name: string;
  is_active: boolean;
  marks: Record<string, AttendanceStatus>;
  present: number;
  absent: number;
  late: number;
  attended: number;
  total_marked: number;
  percentage: number;
}

export interface BatchRegisterResponse {
  standard: { id: string; name: string };
  batch: { id: string; name: string };
  period: "week" | "month" | "custom";
  start_date: string;
  end_date: string;
  sessions: RegisterSessionColumn[];
  rows: RegisterStudentRow[];
}

export async function fetchStaffStandards(
  signal?: AbortSignal
): Promise<StaffStandardItem[]> {
  const cacheKey = "attendance_meta:staff_standards";
  const cached = getCachedValue<StaffStandardItem[]>(cacheKey);
  if (cached) return cached;

  const res = await api.get<{ standards: StaffStandardItem[] }>(
    "/staff/standards",
    { signal }
  );
  setCachedValue(cacheKey, res.data.standards);
  return res.data.standards;
}

export async function fetchStaffBatches(
  params?: {
    standard_id?: string;
    date?: string;
  },
  signal?: AbortSignal
): Promise<StaffBatchItem[]> {
  const cacheKey = `attendance_meta:staff_batches:${params?.standard_id ?? "all"}:${params?.date ?? ""}`;
  const cached = getCachedValue<StaffBatchItem[]>(cacheKey);
  if (cached) return cached;

  const res = await api.get<{ batches: StaffBatchItem[] }>("/staff/batches", {
    params,
    signal,
  });
  setCachedValue(cacheKey, res.data.batches);
  return res.data.batches;
}

export async function fetchMarkingSheet(
  params: {
    standard_id: string;
    batch_id?: string;
    date: string;
    label: string;
  },
  signal?: AbortSignal
): Promise<MarkingSheetResponse> {
  const res = await api.get<MarkingSheetResponse>("/staff/marking-sheet", {
    params,
    signal,
  });
  return res.data;
}

export async function fetchStaffSessions(
  params?: {
    date?: string;
    batch_id?: string;
    standard_id?: string;
    page?: number;
    per_page?: number;
  },
  signal?: AbortSignal
): Promise<{ sessions: ClassSessionSummary[] }> {
  const res = await api.get<{ sessions: ClassSessionSummary[] }>(
    "/staff/sessions",
    { params, signal }
  );
  return res.data;
}

export async function saveSessionAttendance(
  payload: SaveSessionPayload
): Promise<{ session: ClassSessionSummary; created: boolean }> {
  const res = await api.post<{
    session: ClassSessionSummary;
    created: boolean;
  }>("/staff/sessions", payload);
  invalidateAcademicCache();
  return res.data;
}

export async function fetchStudentAttendance(
  params: {
    period: "week" | "month";
    date: string;
  },
  signal?: AbortSignal
): Promise<StudentAttendanceResponse> {
  const res = await api.get<StudentAttendanceResponse>("/student/attendance", {
    params,
    signal,
  });
  return res.data;
}

export async function fetchBatchRegister(
  params: {
    standard_id?: string;
    batch_id: string;
    period: "week" | "month";
    date: string;
  },
  signal?: AbortSignal
): Promise<BatchRegisterResponse> {
  const res = await api.get<BatchRegisterResponse>("/staff/register", {
    params,
    signal,
  });
  return res.data;
}

export async function downloadBatchRegisterCsv(params: {
  standard_id: string;
  batch_id: string;
  year: number;
  month: number;
}): Promise<string> {
  try {
    const res = await api.get<Blob>("/staff/register/export", {
      params,
      responseType: "blob",
    });
    const disposition = String(res.headers["content-disposition"] ?? "");
    const match = /filename="?([^"]+)"?/i.exec(disposition);
    const monthStr = String(params.month).padStart(2, "0");
    const filename = match?.[1] ?? `attendance_${params.year}-${monthStr}.csv`;

    const blobUrl = window.URL.createObjectURL(res.data);
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(blobUrl);
    return filename;
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.data instanceof Blob) {
      try {
        const text = await err.response.data.text();
        const parsed = JSON.parse(text) as { error?: { message?: string } };
        if (parsed?.error?.message) {
          throw new Error(parsed.error.message);
        }
      } catch (inner) {
        if (inner instanceof Error && inner.message && !inner.message.startsWith("Unexpected token")) {
          throw inner;
        }
      }
    }
    throw err;
  }
}
