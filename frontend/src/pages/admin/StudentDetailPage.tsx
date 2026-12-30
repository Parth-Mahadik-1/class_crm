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
  fetchStudent,
  fetchStudentHistory,
  resetStudentPassword,
  undoStudent,
  updateStudentStatus,
  type GeneratedCredentials,
  type HistoryEntry,
  type StudentRecord,
} from "../../services/accountService";
import { getApiErrorMessage } from "../../utils/errors";
import { formatDate, formatGender } from "../../utils/formatters";

export function StudentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { showToast } = useToast();
  const [student, setStudent] = useState<StudentRecord | null>(null);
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

  const loadStudent = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchStudent(id);
      setStudent(res);
    } catch (err) {
      setError(getApiErrorMessage(err, "Student not found."));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadStudent();
  }, [loadStudent]);

  async function handleOpenHistory() {
    if (!student) return;
    setHistoryOpen(true);
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const entries = await fetchStudentHistory(student.id);
      setHistoryEntries(entries);
    } catch (err) {
      setHistoryError(getApiErrorMessage(err, "Unable to load history."));
    } finally {
      setHistoryLoading(false);
    }
  }

  async function handleToggleStatus() {
    if (!student) return;
    const nextActive = !student.is_active;
    setStatusBusy(true);
    try {
      const updated = await updateStudentStatus(student.id, nextActive);
      setStudent(updated);
      showToast({
        type: "success",
        title: nextActive ? "Student activated" : "Student deactivated",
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
    if (!student || undoBusy) return;
    setUndoBusy(true);
    try {
      const reverted = await undoStudent(student.id);
      setStudent(reverted);
      setUndoConfirmOpen(false);
      if (historyOpen) {
        setHistoryEntries(await fetchStudentHistory(student.id));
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
    if (!student || resetBusy) return;
    setResetBusy(true);
    try {
      const { student: updated, credentials } = await resetStudentPassword(
        student.id
      );
      setStudent(updated);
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
      title={student?.full_name ?? "Student Profile"}
      backTo="/admin/students"
      subtitle="View student account details, change history, and status"
      breadcrumbs={[
        { label: "Dashboard", to: "/admin/dashboard" },
        { label: "Students", to: "/admin/students" },
        { label: student?.student_code ?? "Profile" },
      ]}
    >
      {loading ? (
        <LoadingState message="Loading student profile..." />
      ) : error || !student ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800"
        >
          {error ?? "Student not found."}
        </div>
      ) : (
        <AccountProfileCard
          code={student.student_code}
          fullName={student.full_name}
          loginId={student.login_id}
          roleLabel="Student"
          isActive={student.is_active}
          mustChangePassword={student.must_change_password}
          fields={[
            { label: "Standard", value: student.standard_name },
            { label: "Batch", value: student.batch_name },
            { label: "Contact Number", value: student.contact_number },
            { label: "Email", value: student.email },
            { label: "Date of Birth", value: student.date_of_birth },
            { label: "Gender", value: formatGender(student.gender) },
            { label: "Address", value: student.address },
            { label: "Created Date", value: formatDate(student.created_at) },
            { label: "Last Updated", value: formatDate(student.updated_at) },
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
                to={`/admin/students/${student.id}/edit`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Pencil className="h-4 w-4" />
                Edit
              </Link>
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold text-white ${
                  student.is_active
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-emerald-600 hover:bg-emerald-700"
                }`}
              >
                <Power className="h-4 w-4" />
                {student.is_active ? "Deactivate" : "Activate"}
              </button>
            </>
          }
        />
      )}

      <HistoryModal
        open={historyOpen}
        title={`${student?.full_name ?? "Student"} — Change History`}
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
        message={`Revert ${student?.full_name}'s last edit or status change? This will re-validate all rules and record an 'undo' entry in change history.`}
        confirmLabel="Confirm Undo"
        variant="primary"
        loading={undoBusy}
        onConfirm={handleConfirmUndo}
        onCancel={() => setUndoConfirmOpen(false)}
      />

      <ConfirmDialog
        open={confirmOpen}
        title={
          student?.is_active
            ? "Deactivate Student Account?"
            : "Activate Student Account?"
        }
        message={
          student?.is_active
            ? `Deactivating ${student.full_name} will immediately block sign-in and end any active session.`
            : `Activate ${student?.full_name} so they can sign in again?`
        }
        confirmLabel={student?.is_active ? "Deactivate" : "Activate"}
        variant={student?.is_active ? "danger" : "primary"}
        loading={statusBusy}
        onConfirm={handleToggleStatus}
        onCancel={() => setConfirmOpen(false)}
      />
      <ConfirmDialog
        open={resetConfirmOpen}
        title="Reset Student Password?"
        message={`Generate a new temporary password for ${student?.full_name}? Their old password and any active sessions will stop working immediately.`}
        confirmLabel="Reset Password"
        variant="primary"
        loading={resetBusy}
        onConfirm={handleConfirmResetPassword}
        onCancel={() => setResetConfirmOpen(false)}
      />

      <CredentialsModal
        open={Boolean(resetCredentials)}
        accountName={student?.full_name ?? ""}
        roleLabel="Student"
        title="Password Reset — Hand Over New Credentials"
        credentials={resetCredentials}
        onClose={() => setResetCredentials(null)}
      />
    </AdminLayout>
  );
}
