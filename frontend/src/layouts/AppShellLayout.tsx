import { ReactNode, useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  GraduationCap,
  LogOut,
  Menu,
  X,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { NotificationBell } from "../components/NotificationBell";
import { APP_BRAND } from "../utils/brand";
import {
  formatHeaderDateTime,
  getInitials,
  getTimeOfDayGreeting,
} from "../utils/theme";

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

interface AppShellLayoutProps {
  consoleName: string;
  roleLabel: string;
  navItems: NavItem[];
  profilePath: string;
  title: string;
  subtitle?: string;
  breadcrumbs?: BreadcrumbItem[];
  actions?: ReactNode;
  backTo?: string;
  onBack?: () => void;
  isDashboard?: boolean;
  children: ReactNode;
}

export function AppShellLayout({
  consoleName,
  roleLabel,
  navItems,
  profilePath,
  title,
  subtitle,
  actions,
  backTo,
  onBack,
  isDashboard = false,
  children,
}: AppShellLayoutProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const updateClock = () => setNow(new Date());
    const interval = window.setInterval(updateClock, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  const fullName = user?.full_name || user?.login_id || "User";
  const initials = getInitials(fullName, roleLabel[0] || "U");
  const greeting = getTimeOfDayGreeting(now);
  const formattedDateTime = formatHeaderDateTime(now);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[var(--crm-sidebar-bg)] text-[var(--crm-sidebar-text)]">
      {/* Brand + Role Console */}
      <div className="border-b border-[var(--crm-sidebar-border)] px-4 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--crm-accent)] text-white shadow-sm">
            <GraduationCap className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-tight text-[var(--crm-text-primary)]">
              {APP_BRAND.name}
            </p>
            <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-accent)]">
              {consoleName}
            </p>
          </div>
        </div>
      </div>

      {/* Navigation Links */}
      <nav
        className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
        aria-label={`${consoleName} navigation`}
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `crm-nav-item relative flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-[var(--crm-sidebar-active-bg)] font-semibold text-[var(--crm-sidebar-active-text)] shadow-sm before:absolute before:bottom-2 before:left-0 before:top-2 before:w-1 before:rounded-r-full before:bg-[var(--crm-accent)]"
                    : "text-[var(--crm-sidebar-text)] hover:bg-[var(--crm-sidebar-hover)] hover:text-[var(--crm-text-primary)]"
                }`
              }
            >
              <Icon className="crm-nav-icon h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Bottom User Card + Sign Out */}
      <div className="space-y-2.5 border-t border-[var(--crm-sidebar-border)] p-3">
        <Link
          to={profilePath}
          onClick={() => setMobileOpen(false)}
          className="crm-card-lift flex min-h-[44px] items-center gap-3 rounded-xl border border-white/80 bg-white/85 px-3 py-2.5 shadow-sm hover:bg-white"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--crm-accent-soft)] text-xs font-bold text-[var(--crm-accent)]">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-[var(--crm-text-primary)]">
              {fullName}
            </p>
            <div className="mt-0.5 flex items-center gap-1.5">
              <span
                className="h-2 w-2 shrink-0 rounded-full bg-[var(--crm-status-online)]"
                aria-hidden="true"
              />
              <span className="truncate text-xs font-medium capitalize text-[var(--crm-text-secondary)]">
                {user?.role ?? roleLabel}
              </span>
            </div>
          </div>
        </Link>

        <button
          type="button"
          onClick={handleLogout}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--crm-sidebar-border)] bg-white/75 px-3 py-2 text-sm font-medium text-[var(--crm-text-secondary)] transition-colors hover:bg-white hover:text-rose-700"
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--crm-content-bg)] text-[var(--crm-text-primary)] lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:sticky lg:top-0 lg:block lg:h-screen lg:w-64 lg:shrink-0 lg:border-r lg:border-[var(--crm-sidebar-border)]">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Out Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
        >
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-[var(--crm-sidebar-border)] shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-3 z-20 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg p-1.5 text-[var(--crm-text-secondary)] hover:bg-[var(--crm-sidebar-hover)]"
              aria-label="Close navigation menu"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-[var(--crm-surface-border)] bg-[var(--crm-surface-bg)] px-3 py-2.5 sm:px-6 sm:py-3">
          <div className="flex items-center justify-between gap-2 sm:gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--crm-surface-border)] bg-[var(--crm-surface-bg)] text-[var(--crm-text-secondary)] hover:bg-slate-50 lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-5 w-5" />
              </button>

              {!isDashboard && (backTo || onBack) && (
                backTo ? (
                  <Link
                    to={backTo}
                    aria-label="Back"
                    title="Back"
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--crm-surface-border)] bg-[var(--crm-surface-bg)] text-[var(--crm-text-secondary)] hover:bg-slate-50"
                  >
                    <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={onBack}
                    aria-label="Back"
                    title="Back"
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--crm-surface-border)] bg-[var(--crm-surface-bg)] text-[var(--crm-text-secondary)] hover:bg-slate-50"
                  >
                    <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </button>
                )
              )}

              {isDashboard ? (
                <div className="min-w-0">
                  <h1 className="truncate text-base font-bold tracking-tight text-[var(--crm-text-primary)] sm:text-xl">
                    {greeting},{" "}
                    <span className="text-[var(--crm-accent)]">{fullName}</span>
                  </h1>
                  <p className="truncate text-xs font-medium capitalize text-[var(--crm-text-muted)]">
                    {user?.role ?? roleLabel} · {APP_BRAND.name}
                  </p>
                </div>
              ) : (
                <div className="min-w-0">
                  <h1 className="truncate text-base font-semibold text-[var(--crm-text-primary)] sm:text-xl">
                    {title}
                  </h1>
                  {subtitle && (
                    <p className="hidden truncate text-xs text-[var(--crm-text-muted)] sm:block">
                      {subtitle}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
              {actions && <div className="hidden sm:flex sm:items-center">{actions}</div>}
              {isDashboard && (
                <div
                  className="hidden items-center gap-2 rounded-lg border border-[var(--crm-surface-border)] bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-[var(--crm-text-secondary)] sm:inline-flex"
                  title="Current date and time in your timezone"
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full bg-[var(--crm-status-online)]"
                    aria-hidden="true"
                  />
                  <span className="whitespace-nowrap">{formattedDateTime}</span>
                </div>
              )}
              <NotificationBell />
            </div>
          </div>

          {isDashboard && (
            <div
              className="mt-2 inline-flex items-center gap-2 rounded-lg border border-[var(--crm-surface-border)] bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-[var(--crm-text-secondary)] sm:hidden"
              title="Current date and time in your timezone"
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full bg-[var(--crm-status-online)]"
                aria-hidden="true"
              />
              <span>{formattedDateTime}</span>
            </div>
          )}

          {actions && <div className="mt-2 sm:hidden">{actions}</div>}
        </header>

        <main className="min-w-0 flex-1 p-4 sm:p-6">
          <div className="crm-page-enter mx-auto min-w-0 max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
