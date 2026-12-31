import { Inbox, Loader2 } from "lucide-react";
import type { ReactNode } from "react";

export function LoadingState({
  message = "Loading...",
}: {
  message?: string;
}) {
  return (
    <div className="crm-surface flex flex-col items-center justify-center rounded-2xl border border-[#E5DDD8] px-6 py-12 text-center">
      <Loader2 className="h-6 w-6 animate-spin text-[#8F001A]" />
      <p className="mt-3 text-sm font-medium text-[#5C464A]">{message}</p>
    </div>
  );
}

export function TableSkeleton({
  rows = 6,
  cols = 5,
  label = "Loading table",
}: {
  rows?: number;
  cols?: number;
  label?: string;
}) {
  return (
    <div
      className="crm-surface overflow-hidden rounded-2xl border border-[#E5DDD8]"
      aria-busy="true"
      aria-label={label}
    >
      <div className="border-b border-[#E5DDD8] bg-[#FAF8F5] px-4 py-3">
        <div className="grid grid-cols-3 gap-4 sm:grid-cols-5">
          {Array.from({ length: cols }).map((_, idx) => (
            <div
              key={idx}
              className="h-3.5 animate-pulse rounded bg-[#E5DDD8]"
            />
          ))}
        </div>
      </div>
      <div className="divide-y divide-[#E5DDD8]/70">
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div
            key={rIdx}
            className="grid grid-cols-3 gap-4 px-4 py-3.5 sm:grid-cols-5"
          >
            {Array.from({ length: cols }).map((__, cIdx) => (
              <div
                key={cIdx}
                className="h-4 animate-pulse rounded bg-[#FFE7EA]/60"
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function CardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="crm-surface rounded-2xl border border-[#E5DDD8] p-5"
        >
          <div className="flex items-center justify-between">
            <div className="h-10 w-10 animate-pulse rounded-lg bg-[#FFE7EA]" />
            <div className="h-5 w-16 animate-pulse rounded-full bg-[#FAF8F5]" />
          </div>
          <div className="mt-4 h-5 w-2/3 animate-pulse rounded bg-[#E5DDD8]" />
          <div className="mt-3 h-3.5 w-1/2 animate-pulse rounded bg-[#FFE7EA]/60" />
        </div>
      ))}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6" aria-busy="true">
      <div className="h-7 w-48 animate-pulse rounded bg-[#E5DDD8]" />
      <CardGridSkeleton count={3} />
      <TableSkeleton rows={5} cols={5} />
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#E5DDD8] bg-white/85 px-6 py-12 text-center backdrop-blur-sm">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FFE7EA] text-[#8F001A]">
        {icon ?? <Inbox className="h-5 w-5" />}
      </div>
      <h3 className="mt-3 text-base font-semibold text-[#2B010B]">{title}</h3>
      <p className="crm-prose mt-1 max-w-md text-sm text-[#5C464A]">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function StatusBadge({
  active,
  activeLabel = "Active",
  inactiveLabel = "Inactive",
}: {
  active: boolean;
  activeLabel?: string;
  inactiveLabel?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        active
          ? "bg-[#2B010B] text-white"
          : "border border-[#E5DDD8] bg-[#FAF8F5] text-[#5C464A]"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          active ? "bg-[#FF6B7A]" : "bg-[#857074]"
        }`}
        aria-hidden="true"
      />
      {active ? activeLabel : inactiveLabel}
    </span>
  );
}
