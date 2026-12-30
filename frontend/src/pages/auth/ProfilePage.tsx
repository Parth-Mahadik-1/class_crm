import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  GraduationCap,
  KeyRound,
  Mail,
  MapPin,
  Phone,
  Shield,
  UserCheck,
  UserCog,
} from "lucide-react";
import { FormInput, LoadingState, StatusBadge } from "../../components";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";
import { AdminLayout } from "../../layouts/AdminLayout";
import { PortalLayout } from "../../layouts/PortalLayout";
import {
  changeLoginIdSchema,
  changePasswordSchema,
  type ChangeLoginIdFormValues,
  type ChangePasswordFormValues,
} from "../../schemas/authSchemas";
import { fetchProfileRequest, type UserProfile } from "../../services/authService";
import { getDashboardPath } from "../../routes/ProtectedRoute";
import { getApiErrorMessage } from "../../utils/errors";
import { formatDate } from "../../utils/formatters";
import { getInitials } from "../../utils/theme";

function ProfileField({
  label,
  value,
}: {
  label: string;
  value: string | null | undefined;
}) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5">
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        {label}
      </dt>
      <dd className="mt-1 break-words text-sm font-medium text-slate-900">
        {value && value.trim() ? value : "—"}
      </dd>
    </div>
  );
}

function AdminCredentialsForms({
  currentLoginId,
  onLoginIdUpdated,
}: {
  currentLoginId: string;
  onLoginIdUpdated: (nextProfile: UserProfile) => void;
}) {
  const { changePassword, changeAdminLoginId } = useAuth();
  const { showToast } = useToast();
  const [loginIdError, setLoginIdError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const loginIdForm = useForm<ChangeLoginIdFormValues>({
    resolver: zodResolver(changeLoginIdSchema),
    defaultValues: {
      login_id: "",
      current_password: "",
    },
  });

  const passwordForm = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      current_password: "",
      new_password: "",
      confirm_password: "",
    },
  });

  const watchedNewPassword = passwordForm.watch("new_password") || "";
  const passwordChecks = [
    { label: "At least 8 characters", ok: watchedNewPassword.length >= 8 },
    { label: "One uppercase letter (A-Z)", ok: /[A-Z]/.test(watchedNewPassword) },
    { label: "One lowercase letter (a-z)", ok: /[a-z]/.test(watchedNewPassword) },
    { label: "One number (0-9)", ok: /[0-9]/.test(watchedNewPassword) },
  ];

  async function onSubmitLoginId(values: ChangeLoginIdFormValues) {
    setLoginIdError(null);
    try {
      const { profile: updatedProfile } = await changeAdminLoginId({
        login_id: values.login_id.trim().toLowerCase(),
        current_password: values.current_password,
      });
      onLoginIdUpdated(updatedProfile);
      loginIdForm.reset({ login_id: "", current_password: "" });
      showToast({
        type: "success",
        title: "Login ID updated",
        message: `Your Login ID is now '${updatedProfile.login_id}'. Other active sessions were signed out.`,
      });
    } catch (err) {
      const msg = getApiErrorMessage(err, "Unable to update Login ID.");
      setLoginIdError(msg);
    }
  }

  async function onSubmitPassword(values: ChangePasswordFormValues) {
    setPasswordError(null);
    try {
      await changePassword(values);
      passwordForm.reset({
        current_password: "",
        new_password: "",
        confirm_password: "",
      });
      showToast({
        type: "success",
        title: "Password updated",
        message: "Password changed successfully. Other active sessions were signed out.",
      });
    } catch (err) {
      const msg = getApiErrorMessage(err, "Unable to change password.");
      setPasswordError(msg);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Change Admin Login ID */}
      <section className="min-w-0 rounded-2xl border border-[var(--crm-surface-border)] bg-[var(--crm-surface-bg)] p-5 shadow-sm sm:p-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <UserCog className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Change Login ID
            </h3>
            <p className="text-xs text-slate-500">
              Current Login ID:{" "}
              <strong className="font-mono text-slate-700">{currentLoginId}</strong>
            </p>
          </div>
        </div>

        {loginIdError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{loginIdError}</span>
          </div>
        )}

        <form
          onSubmit={loginIdForm.handleSubmit(onSubmitLoginId)}
          className="mt-4 space-y-4"
          noValidate
        >
          <FormInput
            id="admin-new-login-id"
            label="New Login ID"
            placeholder="e.g. classadmin"
            required
            hint="3-100 characters, case-insensitive, no spaces."
            error={loginIdForm.formState.errors.login_id?.message}
            {...loginIdForm.register("login_id")}
          />

          <FormInput
            id="admin-login-id-current-password"
            label="Current Password"
            type="password"
            autoComplete="current-password"
            placeholder="Confirm with your current password"
            required
            error={loginIdForm.formState.errors.current_password?.message}
            {...loginIdForm.register("current_password")}
          />

          <button
            type="submit"
            disabled={loginIdForm.formState.isSubmitting}
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loginIdForm.formState.isSubmitting
              ? "Updating Login ID..."
              : "Update Login ID"}
          </button>
        </form>
      </section>

      {/* Change Admin Password */}
      <section className="min-w-0 rounded-2xl border border-[var(--crm-surface-border)] bg-[var(--crm-surface-bg)] p-5 shadow-sm sm:p-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <KeyRound className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Change Password
            </h3>
            <p className="text-xs text-slate-500">
              Updating your password ends all other active sessions.
            </p>
          </div>
        </div>

        {passwordError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{passwordError}</span>
          </div>
        )}

        <form
          onSubmit={passwordForm.handleSubmit(onSubmitPassword)}
          className="mt-4 space-y-4"
          noValidate
        >
          <FormInput
            id="admin-current-password"
            label="Current Password"
            type="password"
            autoComplete="current-password"
            required
            error={passwordForm.formState.errors.current_password?.message}
            {...passwordForm.register("current_password")}
          />

          <div>
            <FormInput
              id="admin-new-password"
              label="New Password"
              type="password"
              autoComplete="new-password"
              required
              error={passwordForm.formState.errors.new_password?.message}
              {...passwordForm.register("new_password")}
            />
            <ul className="mt-2 space-y-1">
              {passwordChecks.map((check) => (
                <li
                  key={check.label}
                  className={`flex items-center gap-1.5 text-xs ${
                    check.ok ? "text-emerald-700" : "text-slate-500"
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{check.label}</span>
                </li>
              ))}
            </ul>
          </div>

          <FormInput
            id="admin-confirm-password"
            label="Confirm New Password"
            type="password"
            autoComplete="new-password"
            required
            error={passwordForm.formState.errors.confirm_password?.message}
            {...passwordForm.register("confirm_password")}
          />

          <button
            type="submit"
            disabled={passwordForm.formState.isSubmitting}
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {passwordForm.formState.isSubmitting
              ? "Updating Password..."
              : "Update Password"}
          </button>
        </form>
      </section>
    </div>
  );
}

export function ProfilePage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchProfileRequest()
      .then((res) => {
        if (active) setProfile(res);
      })
      .catch((err) => {
        if (active) {
          setError(getApiErrorMessage(err, "Unable to load your profile."));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const role = user?.role ?? "student";
  const dashboardPath = getDashboardPath(role);
  const Layout = role === "admin" ? AdminLayout : PortalLayout;

  const content = loading ? (
    <LoadingState message="Loading your profile..." />
  ) : error ? (
    <div
      role="alert"
      className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
    >
      {error}
    </div>
  ) : profile ? (
    <div className="space-y-6">
      {/* Identity Card */}
      <section className="rounded-2xl border border-[var(--crm-surface-border)] bg-[var(--crm-surface-bg)] p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[var(--crm-accent-soft)] text-lg font-bold text-[var(--crm-accent)]">
              {getInitials(profile.full_name)}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-lg font-bold text-slate-900 sm:text-xl">
                  {profile.full_name}
                </h2>
                <StatusBadge active={profile.is_active} />
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium capitalize text-slate-700">
                  <Shield className="h-3.5 w-3.5 text-indigo-600" />
                  {profile.role}
                </span>
                {profile.code && (
                  <span className="font-mono font-semibold text-slate-700">
                    {profile.code}
                  </span>
                )}
                <span>·</span>
                <span>
                  Login ID:{" "}
                  <strong className="font-mono text-slate-800">
                    {profile.login_id}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          <Link
            to="/change-password"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <KeyRound className="h-3.5 w-3.5 text-indigo-600" />
            Change Password
          </Link>
        </div>
      </section>

      {/* Role-Specific Read-Only Details */}
      <section className="rounded-2xl border border-[var(--crm-surface-border)] bg-[var(--crm-surface-bg)] p-5 shadow-sm sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Account Details
            </h3>
            <p className="text-xs text-slate-500">
              Read-only view of your registered profile. Contact an
              administrator to update personal or batch details.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
            Read-only
          </span>
        </div>

        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <ProfileField label="Full Name" value={profile.full_name} />
          <ProfileField label="Login ID" value={profile.login_id} />
          <ProfileField label="Role" value={profile.role.toUpperCase()} />

          {profile.role === "student" && (
            <>
              <ProfileField label="Student ID" value={profile.code} />
              <ProfileField
                label="Standard"
                value={profile.standard_name}
              />
              <ProfileField label="Batch" value={profile.batch_name} />
            </>
          )}

          {profile.role === "staff" && (
            <>
              <ProfileField label="Staff ID" value={profile.code} />
              <ProfileField label="Designation" value={profile.designation} />
            </>
          )}

          {(profile.role === "student" || profile.role === "staff") && (
            <>
              <ProfileField
                label="Date of Birth"
                value={profile.date_of_birth ? formatDate(profile.date_of_birth) : null}
              />
              <ProfileField
                label="Gender"
                value={
                  profile.gender
                    ? profile.gender.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
                    : null
                }
              />
              <ProfileField
                label="Contact Number"
                value={profile.contact_number}
              />
            </>
          )}

          <ProfileField label="Email" value={profile.email} />

          {(profile.role === "student" || profile.role === "staff") && (
            <div className="sm:col-span-2 lg:col-span-3">
              <ProfileField label="Address" value={profile.address} />
            </div>
          )}

          <ProfileField
            label="Created On"
            value={profile.created_at ? formatDate(profile.created_at) : null}
          />
        </dl>

        <div className="mt-5 flex flex-wrap gap-3 border-t border-slate-100 pt-4 text-xs text-slate-500">
          {profile.email && (
            <span className="inline-flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 text-slate-400" />
              {profile.email}
            </span>
          )}
          {profile.contact_number && (
            <span className="inline-flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 text-slate-400" />
              {profile.contact_number}
            </span>
          )}
          {profile.address && (
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-slate-400" />
              {profile.address}
            </span>
          )}
          {profile.role === "student" && (
            <span className="inline-flex items-center gap-1.5">
              <GraduationCap className="h-3.5 w-3.5 text-slate-400" />
              {profile.standard_name} · {profile.batch_name}
            </span>
          )}
          {profile.role === "staff" && profile.designation && (
            <span className="inline-flex items-center gap-1.5">
              <Briefcase className="h-3.5 w-3.5 text-slate-400" />
              {profile.designation}
            </span>
          )}
          {profile.role === "admin" && (
            <span className="inline-flex items-center gap-1.5">
              <UserCheck className="h-3.5 w-3.5 text-slate-400" />
              System Administrator
            </span>
          )}
        </div>
      </section>

      {profile.role === "admin" && (
        <AdminCredentialsForms
          currentLoginId={profile.login_id}
          onLoginIdUpdated={(nextProfile) => setProfile(nextProfile)}
        />
      )}
    </div>
  ) : null;

  return (
    <Layout
      title="My Profile"
      subtitle="View your account and profile details"
      breadcrumbs={[{ label: "Dashboard", to: dashboardPath }, { label: "Profile" }]}
    >
      {content}
    </Layout>
  );
}
