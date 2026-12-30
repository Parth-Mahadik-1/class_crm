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
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
              {code}
            </span>
            <StatusBadge active={isActive} />
            {mustChangePassword && (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                Temp Password Pending
              </span>
            )}
          </div>
          <h2 className="mt-2 text-xl font-bold text-slate-900">{fullName}</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            {roleLabel} · Login ID:{" "}
            <span className="font-mono font-medium text-slate-700">
              {loginId}
            </span>
          </p>
        </div>

        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
          Account Details
        </h3>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {fields.map((item) => (
            <div key={item.label}>
              <dt className="text-xs font-medium text-slate-500">
                {item.label}
              </dt>
              <dd className="mt-1 text-sm font-medium text-slate-900">
                {item.value || "—"}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
