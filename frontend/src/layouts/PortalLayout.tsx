import { ReactNode } from "react";
import { ClipboardCheck, LayoutDashboard, UserCircle } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import {
  AppShellLayout,
  type BreadcrumbItem,
  type NavGroup,
} from "./AppShellLayout";

interface PortalLayoutProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: BreadcrumbItem[];
  actions?: ReactNode;
  backTo?: string;
  onBack?: () => void;
  isDashboard?: boolean;
  children: ReactNode;
}

const STAFF_NAV_GROUPS: NavGroup[] = [
  {
    label: "Daily Sessions",
    items: [
      { to: "/staff/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { to: "/staff/attendance", label: "Attendance", icon: ClipboardCheck },
    ],
  },
  {
    label: "Account",
    items: [{ to: "/staff/profile", label: "Profile", icon: UserCircle }],
  },
];

const STUDENT_NAV_GROUPS: NavGroup[] = [
  {
    label: "Daily Sessions",
    items: [
      { to: "/student/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { to: "/student/attendance", label: "Attendance", icon: ClipboardCheck },
    ],
  },
  {
    label: "Account",
    items: [{ to: "/student/profile", label: "Profile", icon: UserCircle }],
  },
];

export function PortalLayout({
  title,
  subtitle,
  breadcrumbs = [],
  actions,
  backTo,
  onBack,
  isDashboard = false,
  children,
}: PortalLayoutProps) {
  const { user } = useAuth();
  const isStaff = user?.role === "staff";

  return (
    <AppShellLayout
      consoleName={isStaff ? "Staff Console" : "Student Console"}
      roleLabel={isStaff ? "Staff" : "Student"}
      navGroups={isStaff ? STAFF_NAV_GROUPS : STUDENT_NAV_GROUPS}
      profilePath={isStaff ? "/staff/profile" : "/student/profile"}
      title={title}
      subtitle={subtitle}
      breadcrumbs={breadcrumbs}
      actions={actions}
      backTo={backTo}
      onBack={onBack}
      isDashboard={isDashboard}
    >
      {children}
    </AppShellLayout>
  );
}
