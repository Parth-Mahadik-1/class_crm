import { api } from "./api";
import { invalidateAcademicCache } from "../utils/academicCache";

export interface PaginationMeta {
  page: number;
  per_page: number;
  total: number;
  pages: number;
}

export interface GeneratedCredentials {
  login_id: string;
  temporary_password: string;
}

export interface CodePreview {
  code: string;
  login_id: string;
}

export interface HistoryEntry {
  id: string;
  entity_type: "student" | "staff" | "standard" | "batch";
  entity_id: string;
  action: "create" | "update" | "activate" | "deactivate" | "delete" | "undo";
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  changed_by: string | null;
  changed_by_login_id: string | null;
  changed_by_name: string | null;
  changed_at: string | null;
}

export interface RecentAccountItem {
  id: string;
  code: string;
  full_name: string;
  login_id: string;
  role: "student" | "staff";
  is_active: boolean;
  must_change_password: boolean;
  created_at: string | null;
}

export interface DashboardStats {
  total_students: number;
  active_students: number;
  total_staff: number;
  active_staff: number;
  recently_created_accounts: RecentAccountItem[];
}

export interface StudentRecord {
  id: string;
  user_id: string;
  student_code: string;
  full_name: string;
  login_id: string;
  date_of_birth: string | null;
  gender: "male" | "female" | "other" | null;
  contact_number: string;
  email: string | null;
  address: string | null;
  standard_id: string;
  standard_name: string | null;
  batch_id: string;
  batch_name: string | null;
  is_active: boolean;
  must_change_password: boolean;
  created_at: string | null;
  updated_at: string | null;
}

export interface StaffRecord {
  id: string;
  user_id: string;
  staff_code: string;
  full_name: string;
  login_id: string;
  date_of_birth: string | null;
  gender: "male" | "female" | "other" | null;
  contact_number: string;
  email: string;
  address: string | null;
  designation: string | null;
  is_active: boolean;
  must_change_password: boolean;
  created_at: string | null;
  updated_at: string | null;
}

export interface BaseAccountPayload {
  full_name: string;
  date_of_birth?: string | null;
  gender?: string | null;
  contact_number: string;
  email?: string | null;
  address?: string | null;
  login_id?: string;
  generate_password?: boolean;
  password?: string;
  confirm_password?: string;
  is_active: boolean;
}

export interface StudentPayload extends BaseAccountPayload {
  student_code?: string;
  standard_id: string;
  batch_id: string;
}

export interface StaffPayload extends BaseAccountPayload {
  staff_code?: string;
  email: string;
  designation?: string | null;
}

export interface StudentListParams {
  search?: string;
  standard_id?: string;
  batch_id?: string;
  status?: string;
  page?: number;
  per_page?: number;
}

export interface StaffListParams {
  search?: string;
  status?: string;
  page?: number;
  per_page?: number;
}

export async function fetchNextStudentCode(): Promise<CodePreview> {
  const res = await api.get<CodePreview>("/admin/students/next-code");
  return res.data;
}

export async function fetchStudents(
  params: StudentListParams = {},
  signal?: AbortSignal
): Promise<{
  students: StudentRecord[];
  pagination: PaginationMeta;
}> {
  const res = await api.get<{
    students: StudentRecord[];
    pagination: PaginationMeta;
  }>("/admin/students", { params, signal });
  return res.data;
}

export async function fetchStudent(id: string): Promise<StudentRecord> {
  const res = await api.get<{ student: StudentRecord }>(`/admin/students/${id}`);
  return res.data.student;
}

export async function createStudent(payload: StudentPayload): Promise<{
  student: StudentRecord;
  credentials: GeneratedCredentials;
}> {
  const res = await api.post<{
    student: StudentRecord;
    credentials: GeneratedCredentials;
  }>("/admin/students", payload);
  invalidateAcademicCache();
  return res.data;
}

export async function updateStudent(
  id: string,
  payload: StudentPayload
): Promise<StudentRecord> {
  const res = await api.put<{ student: StudentRecord }>(
    `/admin/students/${id}`,
    payload
  );
  invalidateAcademicCache();
  return res.data.student;
}

export async function updateStudentStatus(
  id: string,
  is_active: boolean
): Promise<StudentRecord> {
  const res = await api.patch<{ student: StudentRecord }>(
    `/admin/students/${id}/status`,
    { is_active }
  );
  invalidateAcademicCache();
  return res.data.student;
}

export async function fetchStudentHistory(id: string): Promise<HistoryEntry[]> {
  const res = await api.get<{ history: HistoryEntry[] }>(
    `/admin/students/${id}/history`
  );
  return res.data.history;
}

export async function undoStudent(id: string): Promise<StudentRecord> {
  const res = await api.post<{ student: StudentRecord }>(
    `/admin/students/${id}/undo`
  );
  invalidateAcademicCache();
  return res.data.student;
}

export async function resetStudentPassword(id: string): Promise<{
  student: StudentRecord;
  credentials: GeneratedCredentials;
}> {
  const res = await api.post<{
    student: StudentRecord;
    credentials: GeneratedCredentials;
  }>(`/admin/students/${id}/reset-password`);
  return res.data;
}

export async function fetchNextStaffCode(): Promise<CodePreview> {
  const res = await api.get<CodePreview>("/admin/staff/next-code");
  return res.data;
}

export async function fetchStaffList(params: StaffListParams = {}): Promise<{
  staff: StaffRecord[];
  pagination: PaginationMeta;
}> {
  const res = await api.get<{
    staff: StaffRecord[];
    pagination: PaginationMeta;
  }>("/admin/staff", { params });
  return res.data;
}

export async function fetchStaffMember(id: string): Promise<StaffRecord> {
  const res = await api.get<{ staff: StaffRecord }>(`/admin/staff/${id}`);
  return res.data.staff;
}

export async function createStaff(payload: StaffPayload): Promise<{
  staff: StaffRecord;
  credentials: GeneratedCredentials;
}> {
  const res = await api.post<{
    staff: StaffRecord;
    credentials: GeneratedCredentials;
  }>("/admin/staff", payload);
  return res.data;
}

export async function updateStaff(
  id: string,
  payload: StaffPayload
): Promise<StaffRecord> {
  const res = await api.put<{ staff: StaffRecord }>(
    `/admin/staff/${id}`,
    payload
  );
  return res.data.staff;
}

export async function updateStaffStatus(
  id: string,
  is_active: boolean
): Promise<StaffRecord> {
  const res = await api.patch<{ staff: StaffRecord }>(
    `/admin/staff/${id}/status`,
    { is_active }
  );
  return res.data.staff;
}

export async function fetchStaffHistory(id: string): Promise<HistoryEntry[]> {
  const res = await api.get<{ history: HistoryEntry[] }>(
    `/admin/staff/${id}/history`
  );
  return res.data.history;
}

export async function undoStaff(id: string): Promise<StaffRecord> {
  const res = await api.post<{ staff: StaffRecord }>(`/admin/staff/${id}/undo`);
  return res.data.staff;
}

export async function resetStaffPassword(id: string): Promise<{
  staff: StaffRecord;
  credentials: GeneratedCredentials;
}> {
  const res = await api.post<{
    staff: StaffRecord;
    credentials: GeneratedCredentials;
  }>(`/admin/staff/${id}/reset-password`);
  return res.data;
}

export async function fetchDashboardStats(): Promise<DashboardStats> {
  const res = await api.get<DashboardStats>("/admin/dashboard/stats");
  return res.data;
}
