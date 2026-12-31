import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import type { UserRole } from "../services/authService";

export function getDashboardPath(role: UserRole): string {
  switch (role) {
    case "admin":
      return "/admin/dashboard";
    case "student":
      return "/student/dashboard";
    case "staff":
      return "/staff/dashboard";
  }
}

interface ProtectedRouteProps {
  allowedRoles?: UserRole[];
  allowPasswordChangePending?: boolean;
}

export function ProtectedRoute({
  allowedRoles,
  allowPasswordChangePending = false,
}: ProtectedRouteProps) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-glacier-50">
        <div className="crm-surface flex items-center gap-3 rounded-xl border px-5 py-3">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-glacier-600 border-t-transparent" />
          <span className="text-sm font-medium text-glacier-950">
            Checking session...
          </span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.must_change_password && !allowPasswordChangePending) {
    return <Navigate to="/change-password" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <Outlet />;
}
