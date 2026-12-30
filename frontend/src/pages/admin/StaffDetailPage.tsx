import { History, KeyRound, Pencil, Power, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AccountProfileCard,
  ConfirmDialog,
  CredentialsModal,
  HistoryModal,
  LoadingState,
} from "../../components";
import { useToast } from "../../hooks/useToast";
import { AdminLayout } from "../../layouts/AdminLayout";
import {
  fetchStaffHistory,
  fetchStaffMember,
  resetStaffPassword,
  undoStaff,
  updateStaffStatus,
  type GeneratedCredentials,
  type HistoryEntry,
  type StaffRecord,
} from "../../services/accountService";
import { getApiErrorMessage } from "../../utils/errors";
import { formatDate, formatGender } from "../../utils/formatters";

export function StaffDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { showToast } = useToast();
  const [staff, setStaff] = useState<StaffRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyEntries, setHistoryEntries] = useState<HistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [undoConfirmOpen, setUndoConfirmOpen] = useState(false);
  const [undoBusy, setUndoBusy] = useState(false);

  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetCredentials, setResetCredentials] =
    useState<GeneratedCredentials | null>(null);

  const loadStaff = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchStaffMember(id);
      setStaff(res);
    } catch (err) {
      setError(getApiErrorMessage(err, "Staff member not found."));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  async function handleOpenHistory() {
    if (!staff) return;
    setHistoryOpen(true);
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const entries = await fetchStaffHistory(staff.id);
      setHistoryEntries(entries);
    } catch (err) {
      setHistoryError(getApiErrorMessage(err, "Unable to load history."));
    } finally {
      setHistoryLoading(false);
    }
  }

  async function handleToggleStatus() {
    if (!staff) return;
    const nextActive = !staff.is_active;
    setStatusBusy(true);
    try {
      const updated = await updateStaffStatus(staff.id, nextActive);
      setStaff(updated);
      showToast({
        type: "success",
        title: nextActive ? "Staff activated" : "Staff deactivated",
        message: `${updated.full_name} is now ${nextActive ? "active" : "inactive"}.`,
      });
      setConfirmOpen(false);
    } catch (err) {
      showToast({
        type: "error",
        title: "Status update failed",
        message: getApiErrorMessage(err),
      });
    } finally {
      setStatusBusy(false);
    }
  }

  async function handleConfirmUndo() {
    if (!staff || undoBusy) return;
    setUndoBusy(true);
    try {
      const reverted = await undoStaff(staff.id);
      setStaff(reverted);
      setUndoConfirmOpen(false);
      if (historyOpen) {
        setHistoryEntries(await fetchStaffHistory(staff.id));
      }
      showToast({
        type: "success",
        title: "Last edit undone",
        message: `${reverted.full_name} was reverted and recorded in history.`,
      });
    } catch (err) {
      showToast({
        type: "error",
        title: "Undo failed",
        message: getApiErrorMessage(err),
      });
    } finally {
      setUndoBusy(false);
    }
  }

  async function handleConfirmResetPassword() {
    if (!staff || resetBusy) return;
    setResetBusy(true);
    try {
      const { staff: updated, credentials } = await resetStaffPassword(
        staff.id
      );
      setStaff(updated);
      setResetConfirmOpen(false);
      setResetCredentials(credentials);
      showToast({
        type: "success",
        title: "Password reset",
        message: `New temporary password generated for ${updated.full_name}.`,
      });
    } catch (err) {
      showToast({
        type: "error",
        title: "Password reset failed",
        message: getApiErrorMessage(err),
      });
    } finally {
      setResetBusy(false);
    }
  }

  return (
    <AdminLayout
      title={staff?.full_name ?? "Staff Profile"}
      backTo="/admin/staff"
      subtitle="View staff account details, change history, and status"
      breadcrumbs={[
        { label: "Dashboard", to: "/admin/dashboard" },
        { label: "Staff", to: "/admin/staff" },
        { label: staff?.staff_code ?? "Profile" },
      ]}
    >
      {loading ? (
        <LoadingState message="Loading staff profile..." />
      ) : error || !staff ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800"
        >
          {error ?? "Staff member not found."}
        </div>
      ) : (
        <AccountProfileCard
          code={staff.staff_code}
          fullName={staff.full_name}
          loginId={staff.login_id}
          roleLabel="Staff"
          isActive={staff.is_active}
          mustChangePassword={staff.must_change_password}
          fields={[
            { label: "Designation", value: staff.designation },
            { label: "Contact Number", value: staff.contact_number },
            { label: "Email", value: staff.email },
            { label: "Date of Birth", value: staff.date_of_birth },
            { label: "Gender", value: formatGender(staff.gender) },
            { label: "Address", value: staff.address },
            { label: "Created Date", value: formatDate(staff.created_at) },
            { label: "Last Updated", value: formatDate(staff.updated_at) },
          ]}
          actions={
            <>
              <button
                type="button"
                onClick={handleOpenHistory}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <History className="h-4 w-4" />
                History
              </button>
              <button
                type="button"
                onClick={() => setUndoConfirmOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-sm font-medium text-amber-900 hover:bg-amber-100"
              >
                <RotateCcw className="h-4 w-4" />
                Undo last edit
              </button>
              <button
                type="button"
                onClick={() => setResetConfirmOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-100"
              >
                <KeyRound className="h-4 w-4" />
                Reset Password
              </button>
              <Link
                to={`/admin/staff/${staff.id}/edit`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Pencil className="h-4 w-4" />
                Edit
              </Link>
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold text-white ${
                  staff.is_active
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-emerald-600 hover:bg-emerald-700"
                }`}
              >
                <Power className="h-4 w-4" />
                {staff.is_active ? "Deactivate" : "Activate"}
              </button>
            </>
          }
        />
      )}

      <HistoryModal
        open={historyOpen}
        title={`${staff?.full_name ?? "Staff"} — Change History`}
        entries={historyEntries}
        loading={historyLoading}
        error={historyError}
        canUndo
        onRequestUndo={() => setUndoConfirmOpen(true)}
        onClose={() => setHistoryOpen(false)}
      />

      <ConfirmDialog
        open={undoConfirmOpen}
        title="Undo Last Edit?"
        message={`Revert ${staff?.full_name}'s last edit or status change? This will re-validate all rules and record an 'undo' entry in change history.`}
        confirmLabel="Confirm Undo"
        variant="primary"
        loading={undoBusy}
        onConfirm={handleConfirmUndo}
        onCancel={() => setUndoConfirmOpen(false)}
      />

      <ConfirmDialog
        open={confirmOpen}
        title={
          staff?.is_active
            ? "Deactivate Staff Account?"
            : "Activate Staff Account?"
        }
        message={
          staff?.is_active
            ? `Deactivating ${staff.full_name} will immediately block sign-in and end any active session.`
            : `Activate ${staff?.full_name} so they can sign in again?`
        }
        confirmLabel={staff?.is_active ? "Deactivate" : "Activate"}
        variant={staff?.is_active ? "danger" : "primary"}
        loading={statusBusy}
        onConfirm={handleToggleStatus}
        onCancel={() => setConfirmOpen(false)}
      />
      <ConfirmDialog
        open={resetConfirmOpen}
        title="Reset Staff Password?"
        message={`Generate a new temporary password for ${staff?.full_name}? Their old password and any active sessions will stop working immediately.`}
        confirmLabel="Reset Password"
        variant="primary"
        loading={resetBusy}
        onConfirm={handleConfirmResetPassword}
        onCancel={() => setResetConfirmOpen(false)}
      />

      <CredentialsModal
        open={Boolean(resetCredentials)}
        accountName={staff?.full_name ?? ""}
        roleLabel="Staff"
        title="Password Reset — Hand Over New Credentials"
        credentials={resetCredentials}
        onClose={() => setResetCredentials(null)}
      />
    </AdminLayout>
  );
}
