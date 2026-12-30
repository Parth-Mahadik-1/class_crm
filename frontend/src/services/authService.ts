import { api } from "./api";

export type UserRole = "admin" | "student" | "staff";

export interface AuthUser {
  id: string;
  login_id: string;
  role: UserRole;
  is_active: boolean;
  must_change_password: boolean;
  full_name: string;
  email: string | null;
  code: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface UserProfile extends AuthUser {
  date_of_birth?: string | null;
  gender?: string | null;
  contact_number?: string | null;
  address?: string | null;
  standard_name?: string | null;
  batch_name?: string | null;
  designation?: string | null;
}

export interface LoginPayload {
  login_id: string;
  password: string;
}

export interface ChangePasswordPayload {
  current_password: string;
  new_password: string;
  confirm_password: string;
}

export interface ChangeLoginIdPayload {
  login_id: string;
  current_password: string;
}

export interface DashboardPayload {
  message: string;
  user: AuthUser;
}

export async function loginRequest(payload: LoginPayload): Promise<AuthUser> {
  const response = await api.post<{ user: AuthUser }>("/auth/login", payload);
  return response.data.user;
}

export async function logoutRequest(): Promise<void> {
  await api.post("/auth/logout");
}

export async function fetchMeRequest(): Promise<AuthUser> {
  const response = await api.get<{ user: AuthUser }>("/auth/me");
  return response.data.user;
}

export async function fetchProfileRequest(): Promise<UserProfile> {
  const response = await api.get<{ profile: UserProfile }>("/auth/profile");
  return response.data.profile;
}

export async function changePasswordRequest(
  payload: ChangePasswordPayload
): Promise<AuthUser> {
  const response = await api.post<{ user: AuthUser; message: string }>(
    "/auth/change-password",
    payload
  );
  return response.data.user;
}

export async function changeAdminLoginIdRequest(
  payload: ChangeLoginIdPayload
): Promise<{ user: AuthUser; profile: UserProfile }> {
  const response = await api.post<{
    user: AuthUser;
    profile: UserProfile;
    message: string;
  }>("/admin/profile/login-id", payload);
  return { user: response.data.user, profile: response.data.profile };
}

export async function fetchRoleDashboard(
  role: UserRole
): Promise<DashboardPayload> {
  const response = await api.get<DashboardPayload>(`/${role}/dashboard`);
  return response.data;
}
