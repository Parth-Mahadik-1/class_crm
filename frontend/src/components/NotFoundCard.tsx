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
      className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-8"
    >
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
        <SearchX className="h-6 w-6" aria-hidden="true" />
      </div>
      <h2 className="mt-4 text-lg font-bold text-slate-900">{title}</h2>
      <p className="mt-1.5 text-sm text-slate-600">{message}</p>
      <Link
        to={backTo}
        className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {backLabel}
      </Link>
    </div>
  );
}
