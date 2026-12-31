import type { ReactNode } from "react";
import { StatusBadge } from "./FeedbackStates";

export interface ProfileField {
  label: string;
  value: string | null | undefined;
}

interface AccountProfileCardProps {
  code: string;
  fullName: string;
  loginId: string;
  roleLabel: "Student" | "Staff";
  isActive: boolean;
  mustChangePassword: boolean;
  fields: ProfileField[];
  actions?: ReactNode;
}

export function AccountProfileCard({
  code,
  fullName,
  loginId,
  roleLabel,
  isActive,
  mustChangePassword,
  fields,
  actions,
}: AccountProfileCardProps) {
  return (
    <div className="crm-stagger space-y-6">
      <div className="crm-surface flex flex-wrap items-start justify-between gap-4 rounded-2xl border p-4 sm:p-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-[#FFE7EA] px-2.5 py-0.5 font-mono text-xs font-semibold text-[#540012]">
              {code}
            </span>
            <StatusBadge active={isActive} />
            {mustChangePassword && (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                Temp Password Pending
              </span>
            )}
          </div>
          <h2 className="crm-page-title mt-2 break-words text-[#2B010B]">{fullName}</h2>
          <p className="mt-0.5 text-sm text-[#5C464A]">
            {roleLabel} · Login ID:{" "}
            <span className="font-mono font-medium text-[#540012]">
              {loginId}
            </span>
          </p>
        </div>

        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>

      <div className="crm-surface rounded-2xl border p-4 sm:p-6">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[#540012]">
          Account Details
        </h3>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {fields.map((item) => (
            <div key={item.label} className="min-w-0 rounded-xl border border-[#E5DDD8] bg-[#FAF8F5]/75 px-3.5 py-2.5">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#857074]">
                {item.label}
              </dt>
              <dd className="mt-1 break-words text-sm font-medium text-[#2B010B]">
                {item.value || "—"}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
