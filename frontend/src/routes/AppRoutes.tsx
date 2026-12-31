import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { PageSkeleton } from "../components";
import { useAuth } from "../hooks/useAuth";
import { LoginPage } from "../pages/auth/LoginPage";
import { ProtectedRoute, getDashboardPath } from "./ProtectedRoute";

const AdminDashboardPage = lazy(() =>
  import("../pages/admin/AdminDashboardPage").then((m) => ({
    default: m.AdminDashboardPage,
  }))
);
const BatchesPage = lazy(() =>
  import("../pages/admin/BatchesPage").then((m) => ({
    default: m.BatchesPage,
  }))
);
const StaffDetailPage = lazy(() =>
  import("../pages/admin/StaffDetailPage").then((m) => ({
    default: m.StaffDetailPage,
  }))
);
const StaffFormPage = lazy(() =>
  import("../pages/admin/StaffFormPage").then((m) => ({
    default: m.StaffFormPage,
  }))
);
const StaffListPage = lazy(() =>
  import("../pages/admin/StaffListPage").then((m) => ({
    default: m.StaffListPage,
  }))
);
const StandardsPage = lazy(() =>
  import("../pages/admin/StandardsPage").then((m) => ({
    default: m.StandardsPage,
  }))
);
const StudentDetailPage = lazy(() =>
  import("../pages/admin/StudentDetailPage").then((m) => ({
    default: m.StudentDetailPage,
  }))
);
const StudentFormPage = lazy(() =>
  import("../pages/admin/StudentFormPage").then((m) => ({
    default: m.StudentFormPage,
  }))
);
const StudentsListPage = lazy(() =>
  import("../pages/admin/StudentsListPage").then((m) => ({
    default: m.StudentsListPage,
  }))
);
const ChangePasswordPage = lazy(() =>
  import("../pages/auth/ChangePasswordPage").then((m) => ({
    default: m.ChangePasswordPage,
  }))
);
const ProfilePage = lazy(() =>
  import("../pages/auth/ProfilePage").then((m) => ({
    default: m.ProfilePage,
  }))
);
const UnauthorizedPage = lazy(() =>
  import("../pages/auth/UnauthorizedPage").then((m) => ({
    default: m.UnauthorizedPage,
  }))
);
const StaffDashboardPage = lazy(() =>
  import("../pages/staff/StaffDashboardPage").then((m) => ({
    default: m.StaffDashboardPage,
  }))
);
const StaffMarkAttendancePage = lazy(() =>
  import("../pages/staff/StaffMarkAttendancePage").then((m) => ({
    default: m.StaffMarkAttendancePage,
  }))
);
const AttendanceRegisterPage = lazy(() =>
  import("../pages/staff/AttendanceRegisterPage").then((m) => ({
    default: m.AttendanceRegisterPage,
  }))
);
const StudentDashboardPage = lazy(() =>
  import("../pages/student/StudentDashboardPage").then((m) => ({
    default: m.StudentDashboardPage,
  }))
);
const StudentAttendanceDayPage = lazy(() =>
  import("../pages/student/StudentAttendanceDayPage").then((m) => ({
    default: m.StudentAttendanceDayPage,
  }))
);

function RootRedirect() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-glacier-50">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-glacier-600 border-t-transparent" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.must_change_password) {
    return <Navigate to="/change-password" replace />;
  }

  return <Navigate to={getDashboardPath(user.role)} replace />;
}

export function AppRoutes() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Routes>
        <Route path="/" element={<RootRedirect />} />
        <Route path="/login" element={<LoginPage />} />

        <Route element={<ProtectedRoute allowPasswordChangePending />}>
          <Route path="/change-password" element={<ChangePasswordPage />} />
          <Route path="/unauthorized" element={<UnauthorizedPage />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
          <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
          <Route path="/admin/students" element={<StudentsListPage />} />
          <Route
            path="/admin/students/standards/:standardId"
            element={<StudentsListPage />}
          />
          <Route
            path="/admin/students/standards/:standardId/:batchId"
            element={<StudentsListPage />}
          />
          <Route path="/admin/students/new" element={<StudentFormPage />} />
          <Route path="/admin/students/:id" element={<StudentDetailPage />} />
          <Route
            path="/admin/students/:id/edit"
            element={<StudentFormPage />}
          />
          <Route path="/admin/staff" element={<StaffListPage />} />
          <Route path="/admin/staff/new" element={<StaffFormPage />} />
          <Route path="/admin/staff/:id" element={<StaffDetailPage />} />
          <Route path="/admin/staff/:id/edit" element={<StaffFormPage />} />
          <Route path="/admin/standards" element={<StandardsPage />} />
          <Route path="/admin/batches" element={<BatchesPage />} />
          <Route path="/admin/attendance" element={<AttendanceRegisterPage />} />
          <Route
            path="/admin/attendance/:standardId"
            element={<AttendanceRegisterPage />}
          />
          <Route
            path="/admin/attendance/:standardId/:batchId"
            element={<AttendanceRegisterPage />}
          />
          <Route path="/admin/attendance/mark" element={<StaffMarkAttendancePage />} />
          <Route path="/admin/profile" element={<ProfilePage />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={["student"]} />}>
          <Route path="/student/dashboard" element={<StudentDashboardPage />} />
          <Route
            path="/student/attendance"
            element={<StudentDashboardPage mode="attendance" />}
          />
          <Route
            path="/student/attendance/day/:dayDate"
            element={<StudentAttendanceDayPage />}
          />
          <Route path="/student/profile" element={<ProfilePage />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={["staff"]} />}>
          <Route path="/staff/dashboard" element={<StaffDashboardPage />} />
          <Route path="/staff/attendance" element={<AttendanceRegisterPage />} />
          <Route
            path="/staff/attendance/:standardId"
            element={<AttendanceRegisterPage />}
          />
          <Route
            path="/staff/attendance/:standardId/:batchId"
            element={<AttendanceRegisterPage />}
          />
          <Route path="/staff/mark" element={<StaffMarkAttendancePage />} />
          <Route path="/staff/profile" element={<ProfilePage />} />
        </Route>

        <Route path="*" element={<RootRedirect />} />
      </Routes>
    </Suspense>
  );
}
