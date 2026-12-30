export const CRM_THEME = {
  sidebarBg: "var(--crm-sidebar-bg)",
  sidebarBorder: "var(--crm-sidebar-border)",
  sidebarHover: "var(--crm-sidebar-hover)",
  sidebarText: "var(--crm-sidebar-text)",
  sidebarMuted: "var(--crm-sidebar-muted)",
  sidebarActiveBg: "var(--crm-sidebar-active-bg)",
  sidebarActiveText: "var(--crm-sidebar-active-text)",
  contentBg: "var(--crm-content-bg)",
  surfaceBg: "var(--crm-surface-bg)",
  surfaceBorder: "var(--crm-surface-border)",
  textPrimary: "var(--crm-text-primary)",
  textSecondary: "var(--crm-text-secondary)",
  textMuted: "var(--crm-text-muted)",
  accent: "var(--crm-accent)",
  accentHover: "var(--crm-accent-hover)",
  accentSoft: "var(--crm-accent-soft)",
  statusOnline: "var(--crm-status-online)",
} as const;

export function getTimeOfDayGreeting(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
}

export function formatHeaderDateTime(now: Date = new Date()): string {
  const day = now.toLocaleDateString("en-GB", { weekday: "short" });
  const datePart = now.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const timePart = now.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return `${day}, ${datePart}, ${timePart}`;
}

export function formatNotificationTimestamp(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const day = d.toLocaleDateString(undefined, { weekday: "short" });
  const time = d.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return `${day}, ${time}`;
}

export function getInitials(name: string | null | undefined, fallback = "U"): string {
  const cleaned = (name ?? "").trim();
  if (!cleaned) return fallback;
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
