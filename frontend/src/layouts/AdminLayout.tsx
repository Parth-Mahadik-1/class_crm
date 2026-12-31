import { ReactNode } from "react";
import {
  Briefcase,
  ClipboardCheck,
  GraduationCap,
  Layers,
  LayoutDashboard,
  Users,
} from "lucide-react";
import {
  AppShellLayout,
  type BreadcrumbItem,
  type NavGroup,
} from "./AppShellLayout";

export type { BreadcrumbItem };

interface AdminLayoutProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: BreadcrumbItem[];
  actions?: ReactNode;
  backTo?: string;
  onBack?: () => void;
  isDashboard?: boolean;
  children: ReactNode;
}

const ADMIN_NAV_GROUPS: NavGroup[] = [
  {
    label: "Daily Sessions",
    items: [
      { to: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { to: "/admin/attendance", label: "Attendance", icon: ClipboardCheck },
    ],
  },
  {
    label: "People",
    items: [
      { to: "/admin/students", label: "Students", icon: GraduationCap },
      { to: "/admin/staff", label: "Staff", icon: Briefcase },
    ],
  },
  {
    label: "Academics",
    items: [
      { to: "/admin/standards", label: "Standards", icon: Layers },
      { to: "/admin/batches", label: "Batches", icon: Users },
    ],
  },
];

export function AdminLayout({
  title,
  subtitle,
  breadcrumbs = [],
  actions,
  backTo,
  onBack,
  isDashboard = false,
  children,
}: AdminLayoutProps) {
  return (
    <AppShellLayout
      consoleName="Admin Console"
      roleLabel="Administrator"
      navGroups={ADMIN_NAV_GROUPS}
      profilePath="/admin/profile"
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
