import { ArrowLeft, SearchX } from "lucide-react";
import { Link } from "react-router-dom";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isValidUuid(value: string | undefined): value is string {
  return Boolean(value && UUID_REGEX.test(value.trim()));
}

export function isValidIsoDate(value: string | undefined): value is string {
  if (!value || !ISO_DATE_REGEX.test(value.trim())) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return (
    dt.getFullYear() === y &&
    dt.getMonth() === m - 1 &&
    dt.getDate() === d
  );
}

interface NotFoundCardProps {
  title?: string;
  message?: string;
  backTo: string;
  backLabel?: string;
}

export function NotFoundCard({
  title = "Not found",
  message = "The requested record does not exist or could not be opened.",
  backTo,
  backLabel = "Go back",
}: NotFoundCardProps) {
  return (
    <div
      role="alert"
      className="crm-panel-enter crm-surface mx-auto max-w-md rounded-2xl border p-6 text-center sm:p-8"
    >
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FFE7EA] text-[#8F001A]">
        <SearchX className="h-6 w-6" aria-hidden="true" />
      </div>
      <h2 className="mt-4 text-lg font-bold text-[#2B010B]">{title}</h2>
      <p className="mt-1.5 text-sm text-[#5C464A]">{message}</p>
      <Link
        to={backTo}
        className="glacier-btn-primary mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-5 py-2 text-sm font-semibold"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {backLabel}
      </Link>
    </div>
  );
}
