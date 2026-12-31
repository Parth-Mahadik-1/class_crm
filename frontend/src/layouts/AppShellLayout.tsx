import { type CSSProperties, ReactNode, useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  ClipboardCheck,
  LogOut,
  Menu,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { BrandLogo } from "../components/BrandLogo";
import { useAuth } from "../hooks/useAuth";
import { NotificationBell } from "../components/NotificationBell";
import { APP_BRAND } from "../utils/brand";
import { getInitials } from "../utils/theme";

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

let hasAnimatedDesktopShell = false;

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
  const { pathname } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuClosing, setMenuClosing] = useState(false);
  const [playPanelIntro] = useState(() => !hasAnimatedDesktopShell);

  useEffect(() => {
    hasAnimatedDesktopShell = true;
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setMenuClosing(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuClosing(true);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOpen]);

  async function handleLogout() {
    hasAnimatedDesktopShell = false;
    await logout();
    navigate("/login", { replace: true });
  }

  const fullName = user?.full_name || user?.login_id || "User";
  const initials = getInitials(fullName, roleLabel[0] || "U");

  const isMarkRoute =
    pathname.endsWith("/mark") || pathname.includes("/attendance/mark");
  const quickAction =
    user?.role === "admin"
      ? { to: "/admin/attendance/mark", label: "Mark Attendance", icon: ClipboardCheck }
      : user?.role === "staff"
      ? { to: "/staff/mark", label: "Mark Attendance", icon: ClipboardCheck }
      : { to: profilePath, label: "Profile", icon: UserRound };
  const dockItems = navItems.slice(0, 4);
  const QuickActionIcon = quickAction.icon;

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#FAF8F5] text-[#2B010B] lg:flex">
      {/* Mobile & Tablet Ambient Colors (low-GPU Cherry Cola radial gradients) */}
      <div
        aria-hidden="true"
        className="bbm-colors-page pointer-events-none fixed inset-0 -z-10 overflow-hidden lg:hidden"
      >
        <span className="bbm-menu-blob bbm-menu-blob-rose" />
        <span className="bbm-menu-blob bbm-menu-blob-leaf" />
        <span className="bbm-menu-blob bbm-menu-blob-cola" />
      </div>

      {/* Desktop Warm Stone Canvas */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 hidden overflow-hidden bg-[#FAF8F5] lg:block"
      >
        <div className="glacier-blob glacier-page-blob-sky" />
        <div className="glacier-blob glacier-page-blob-mint" />
        <div className="glacier-blob glacier-page-blob-iris" />
      </div>

      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:sticky lg:top-0 lg:block lg:h-screen lg:w-[270px] lg:shrink-0 lg:border-r lg:border-[#E5DDD8] ${
          playPanelIntro ? "bbm-panel-in" : ""
        }`}
      >
        <div className="relative flex h-full flex-col overflow-hidden bg-[#FAF8F5] text-[#2B010B]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden"
          >
            <div className="glacier-blob cherry-panel-blob-rose blur-3xl" />
            <div className="glacier-blob cherry-panel-blob-leaf blur-3xl" />
            <div className="glacier-blob cherry-panel-blob-cola blur-3xl" />
          </div>

          {/* Brand + Role Console */}
          <div className="relative z-10 px-6 pb-4 pt-6">
            <BrandLogo name={APP_BRAND.name} subtitle={consoleName} size="md" />
          </div>

          {/* Hairline-Separated BBM Navigation Links */}
          <nav
            className="relative z-10 flex-1 overflow-y-auto px-6 py-2"
            aria-label={`${consoleName} navigation`}
          >
            <div className="divide-y divide-[#540012]/16">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `group flex min-h-[48px] items-center gap-3 py-2.5 text-[16px] tracking-[-0.02em] transition-colors ${
                        isActive
                          ? "font-semibold text-[#540012]"
                          : "font-medium text-[#2B010B] hover:text-[#8F001A]"
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon
                          className={`h-[18px] w-[18px] shrink-0 ${
                            isActive
                              ? "text-[#540012]"
                              : "text-[#5C464A] group-hover:text-[#8F001A]"
                          }`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{item.label}</span>
                        {isActive ? (
                          <span
                            className="ml-auto h-2.5 w-2.5 shrink-0 rounded-full bg-[#540012]"
                            aria-hidden="true"
                          />
                        ) : (
                          <ArrowUpRight
                            size={16}
                            strokeWidth={1.7}
                            aria-hidden="true"
                            className="ml-auto shrink-0 -translate-x-1 text-[#8F001A] opacity-0 transition duration-200 group-hover:translate-x-0 group-hover:opacity-100"
                          />
                        )}
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </nav>

          {/* Bottom User Card + Sign Out */}
          <div className="relative z-10 space-y-3 border-t border-[#540012]/12 px-6 py-5">
            <Link
              to={profilePath}
              className="flex min-h-[44px] items-center gap-3 rounded-2xl border border-white/80 bg-white/75 px-3 py-2.5 backdrop-blur-md transition hover:bg-white"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#8F001A] to-[#2B010B] text-xs font-bold text-white shadow-sm">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[#2B010B]">
                  {fullName}
                </p>
                <div className="mt-0.5 flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full bg-[#D4193C]"
                    aria-hidden="true"
                  />
                  <span className="truncate text-xs font-medium capitalize text-[#5C464A]">
                    {user?.role ?? roleLabel}
                  </span>
                </div>
              </div>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="glacier-btn-primary inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-semibold"
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Full-Screen Circular-Reveal Menu (BBM style) */}
      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
          onAnimationEnd={(e) => {
            if (menuClosing && e.target === e.currentTarget) {
              setMobileOpen(false);
              setMenuClosing(false);
            }
          }}
          className={`fixed inset-0 z-50 overflow-hidden bg-[#FAF8F5] lg:hidden ${
            menuClosing ? "bbm-menu-close" : "bbm-menu-open"
          }`}
        >
          <div
            aria-hidden="true"
            className="bbm-colors-menu pointer-events-none absolute inset-0 overflow-hidden"
          >
            <span className="bbm-menu-blob bbm-menu-blob-rose" />
            <span className="bbm-menu-blob bbm-menu-blob-leaf" />
            <span className="bbm-menu-blob bbm-menu-blob-cola" />
          </div>

          <div className="relative flex h-full flex-col overflow-y-auto px-5 pb-6">
            <div className="flex h-[72px] shrink-0 items-center justify-between">
              <BrandLogo name={APP_BRAND.name} size="sm" />
              <button
                type="button"
                onClick={() => setMenuClosing(true)}
                aria-label="Close navigation menu"
                className="bbm-menu-x -mr-2 grid h-11 w-11 place-items-center rounded-full text-[#2B010B] hover:bg-white/60"
              >
                <X className="h-6 w-6" />
              </button>
            </div>

            <nav
              aria-label="Mobile menu links"
              className="mt-2 flex-1"
            >
              {navItems.map((item, idx) => {
                const isActive =
                  pathname === item.to ||
                  (!item.end && pathname.startsWith(`${item.to}/`));
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => {
                      if (isActive) setMenuClosing(true);
                      else setMobileOpen(false);
                    }}
                    style={{ "--i": idx } as CSSProperties}
                    className={`bbm-menu-row group relative flex min-h-[56px] items-center overflow-hidden text-[26px] font-semibold tracking-[-0.04em] sm:text-[28px] ${
                      isActive ? "text-[#540012]" : "text-[#2B010B]"
                    }`}
                  >
                    <span className="bbm-menu-word flex flex-1 items-center gap-3">
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#540012]"
                        />
                      )}
                      <span className="truncate">{item.label}</span>
                      <ArrowUpRight
                        size={20}
                        strokeWidth={1.7}
                        aria-hidden="true"
                        className="ml-auto shrink-0 opacity-60 transition-transform duration-200 group-active:-translate-y-0.5 group-active:translate-x-0.5"
                      />
                    </span>
                  </NavLink>
                );
              })}
            </nav>

            <div className="bbm-menu-foot mt-6 space-y-3">
              <Link
                to={profilePath}
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[50px] items-center gap-3 rounded-2xl border border-white/80 bg-white/70 px-3.5 py-2.5 backdrop-blur-md"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#8F001A] to-[#2B010B] text-xs font-bold text-white">
                  {initials}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[#2B010B]">
                    {fullName}
                  </p>
                  <p className="truncate text-xs capitalize text-[#5C464A]">
                    {user?.role ?? roleLabel} · Profile
                  </p>
                </div>
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                className="glacier-btn-primary inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold"
              >
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className={`sticky top-0 z-20 px-4 py-2.5 sm:px-8 sm:py-3 ${
            isDashboard
              ? "bg-[#FAF8F5]/80 backdrop-blur-lg lg:static lg:bg-transparent lg:pb-0 lg:pt-5 lg:backdrop-blur-none"
              : "border-b border-[#540012]/12 bg-[#FAF8F5]/85 backdrop-blur-xl lg:border-[#E5DDD8]"
          }`}
        >
          <div className="mx-auto flex h-[52px] max-w-[1160px] items-center justify-between gap-2 sm:h-auto sm:gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
              {!isDashboard && (backTo || onBack) && (
                backTo ? (
                  <Link
                    to={backTo}
                    aria-label="Back"
                    title="Back"
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#E5DDD8] bg-white/85 text-[#2B010B] shadow-sm hover:bg-[#FFE7EA]"
                  >
                    <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={onBack}
                    aria-label="Back"
                    title="Back"
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#E5DDD8] bg-white/85 text-[#2B010B] shadow-sm hover:bg-[#FFE7EA]"
                  >
                    <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </button>
                )
              )}

              {isDashboard ? (
                <div className="min-w-0 lg:hidden">
                  <BrandLogo name={APP_BRAND.name} subtitle={consoleName} size="sm" />
                </div>
              ) : (
                <div className="min-w-0">
                  <h1 className="crm-page-title truncate text-[#2B010B]">
                    {title}
                  </h1>
                  {subtitle && (
                    <p className="hidden truncate text-xs text-[#857074] sm:block">
                      {subtitle}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
              {actions && (
                <div className="hidden sm:flex sm:items-center">{actions}</div>
              )}
              {isDashboard && (
                <span className="hidden text-xs font-medium uppercase tracking-[0.12em] text-[#857074] lg:inline">
                  {consoleName}
                </span>
              )}
              <NotificationBell />
              <button
                type="button"
                onClick={() => {
                  setMenuClosing(false);
                  setMobileOpen(true);
                }}
                aria-label="Open navigation menu"
                aria-expanded={mobileOpen}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[#2B010B] transition hover:bg-white/70 lg:hidden"
              >
                <Menu className="h-6 w-6" strokeWidth={1.7} />
              </button>
            </div>
          </div>

          {actions && <div className="mt-2 sm:hidden">{actions}</div>}
        </header>

        <main
          className={`min-w-0 flex-1 px-4 pt-4 sm:px-8 sm:pt-6 ${
            isMarkRoute ? "pb-28 lg:pb-16" : "pb-24 lg:pb-14"
          }`}
        >
          <div className="crm-page-enter mx-auto min-w-0 max-w-[1160px]">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Floating Glass Bottom Dock (BBM style, hidden on attendance marking bar) */}
      {!isMarkRoute && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-center justify-between px-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:hidden">
          <nav
            aria-label="Quick navigation"
            className="pointer-events-auto flex gap-1 rounded-full bg-white/60 p-1.5 shadow-[0_6px_26px_rgba(84,0,18,0.16)] ring-1 ring-white/80 backdrop-blur-xl"
          >
            {dockItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.to ||
                (!item.end && pathname.startsWith(`${item.to}/`));
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-label={item.label}
                  aria-current={isActive ? "page" : undefined}
                  className={`grid h-11 w-11 place-items-center rounded-full transition-colors ${
                    isActive
                      ? "bg-[#540012] text-white shadow-sm"
                      : "text-[#2B010B] hover:bg-white/70"
                  }`}
                >
                  <Icon className="h-[19px] w-[19px]" strokeWidth={1.75} />
                </Link>
              );
            })}
          </nav>

          {pathname !== quickAction.to && (
            <Link
              to={quickAction.to}
              aria-label={quickAction.label}
              className="glacier-btn-primary pointer-events-auto grid h-14 w-14 place-items-center rounded-full shadow-lg"
            >
              <QuickActionIcon className="h-5 w-5" strokeWidth={1.9} />
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
