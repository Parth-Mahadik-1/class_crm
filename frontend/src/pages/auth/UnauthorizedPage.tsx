import { ShieldX } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { getDashboardPath } from "../../routes/ProtectedRoute";

export function UnauthorizedPage() {
  const { user } = useAuth();
  const target = user ? getDashboardPath(user.role) : "/login";

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-[#FAF8F5] px-4 py-8">
      <div aria-hidden="true" className="glacier-login-bg pointer-events-none absolute inset-0 overflow-hidden">
        <div className="glacier-blob glacier-login-blob-sky" />
        <div className="glacier-blob glacier-login-blob-mint" />
      </div>
      <div className="crm-panel-enter relative z-10 w-full max-w-md overflow-hidden rounded-3xl border border-[#E5DDD8] bg-white/95 text-center shadow-[var(--shadow-glacier-lg)] backdrop-blur-2xl">
        <div className="cd-accent-rule h-1.5 w-full" aria-hidden="true" />
        <div className="p-6 sm:p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#FF6B7A]/60 bg-[#FFE7EA] text-[#8F001A]">
            <ShieldX className="h-6 w-6" />
          </div>
          <h1 className="crm-page-title mt-4 text-[#2B010B]">Access Denied</h1>
          <p className="mt-2 text-sm text-[#5C464A]">
            Your account does not have access to this page.
          </p>
          <Link
            to={target}
            className="glacier-btn-primary mt-6 inline-flex min-h-[44px] items-center justify-center rounded-full px-6 py-2.5 text-sm font-semibold"
          >
            Go to My Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
