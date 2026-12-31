import {
  Eye,
  History,
  KeyRound,
  Pencil,
  Plus,
  Power,
  RotateCcw,
  Search,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ConfirmDialog,
  CredentialsModal,
  DataTable,
  FormSelect,
  HistoryModal,
  StatusBadge,
  type TableColumn,
} from "../../components";
import { useToast } from "../../hooks/useToast";
import { AdminLayout } from "../../layouts/AdminLayout";
import {
  fetchStaffHistory,
  fetchStaffList,
  resetStaffPassword,
  undoStaff,
  updateStaffStatus,
  type GeneratedCredentials,
  type HistoryEntry,
  type PaginationMeta,
  type StaffRecord,
} from "../../services/accountService";
import { getApiErrorMessage } from "../../utils/errors";
import { formatDate } from "../../utils/formatters";

export function StaffListPage() {
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const initialStatus = searchParams.get("status");
  const [staffMembers, setStaffMembers] = useState<StaffRecord[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    per_page: 10,
    total: 0,
    pages: 1,
  });

  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [status, setStatus] = useState(
    initialStatus === "active" || initialStatus === "inactive"
      ? initialStatus
      : "all"
  );
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<StaffRecord | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);

  const [historyTarget, setHistoryTarget] = useState<StaffRecord | null>(null);
  const [historyEntries, setHistoryEntries] = useState<HistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [undoTarget, setUndoTarget] = useState<StaffRecord | null>(null);
  const [undoBusy, setUndoBusy] = useState(false);

  const [resetTarget, setResetTarget] = useState<StaffRecord | null>(null);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetCredentials, setResetCredentials] = useState<{
    name: string;
    credentials: GeneratedCredentials;
  } | null>(null);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchStaffList({
        search: appliedSearch || undefined,
        status: status === "all" ? undefined : status,
        page,
        per_page: 10,
      });
      setStaffMembers(res.staff);
      setPagination(res.pagination);
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to load staff accounts."));
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, status, page]);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  const openHistory = useCallback(async (row: StaffRecord) => {
    setHistoryTarget(row);
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      setHistoryEntries(await fetchStaffHistory(row.id));
    } catch (err) {
      setHistoryError(getApiErrorMessage(err, "Unable to load history."));
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  async function handleConfirmStatusChange() {
    if (!confirmTarget) return;
    const nextActive = !confirmTarget.is_active;
    setStatusBusy(true);
    try {
      const updated = await updateStaffStatus(confirmTarget.id, nextActive);
      setStaffMembers((prev) =>
        prev.map((row) => (row.id === updated.id ? updated : row))
      );
      showToast({
        type: "success",
        title: nextActive ? "Staff activated" : "Staff deactivated",
        message: `${updated.full_name} is now ${nextActive ? "active" : "inactive"}.`,
      });
      setConfirmTarget(null);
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
    if (!undoTarget || undoBusy) return;
    setUndoBusy(true);
    try {
      const reverted = await undoStaff(undoTarget.id);
      setStaffMembers((prev) =>
        prev.map((row) => (row.id === reverted.id ? reverted : row))
      );
      setUndoTarget(null);
      if (historyTarget && historyTarget.id === reverted.id) {
        setHistoryEntries(await fetchStaffHistory(reverted.id));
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
    if (!resetTarget || resetBusy) return;
    setResetBusy(true);
    try {
      const { staff: updated, credentials } = await resetStaffPassword(
        resetTarget.id
      );
      setStaffMembers((prev) =>
        prev.map((row) => (row.id === updated.id ? updated : row))
      );
      setResetTarget(null);
      setResetCredentials({ name: updated.full_name, credentials });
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

  const columns = useMemo<TableColumn<StaffRecord>[]>(
    () => [
      {
        key: "staff_code",
        header: "Staff ID",
        render: (row) => (
          <span className="font-mono text-xs font-semibold text-[#2B010B]">
            {row.staff_code}
          </span>
        ),
      },
      {
        key: "full_name",
        header: "Full Name",
        render: (row) => (
          <Link
            to={`/admin/staff/${row.id}`}
            className="font-semibold text-[#540012] hover:text-[#8F001A] hover:underline"
          >
            {row.full_name}
          </Link>
        ),
      },
      {
        key: "login_id",
        header: "Login ID",
        render: (row) => (
          <span className="font-mono text-xs text-[#5C464A]">
            {row.login_id}
          </span>
        ),
      },
      {
        key: "contact_number",
        header: "Contact Number",
        render: (row) => (
          <span className="tabular-nums">{row.contact_number}</span>
        ),
      },
      {
        key: "email",
        header: "Email",
        render: (row) => row.email,
      },
      {
        key: "status",
        header: "Status",
        render: (row) => <StatusBadge active={row.is_active} />,
      },
      {
        key: "created_at",
        header: "Created Date",
        render: (row) => (
          <span className="whitespace-nowrap text-xs text-[#857074]">
            {formatDate(row.created_at)}
          </span>
        ),
      },
      {
        key: "actions",
        header: "Actions",
        render: (row) => (
          <div className="flex items-center gap-1">
            <Link
              to={`/admin/staff/${row.id}`}
              title="View staff"
              aria-label={`View ${row.full_name}`}
              className="rounded-lg border border-[#E5DDD8] p-1.5 text-[#5C464A] hover:border-[#FF6B7A] hover:bg-[#FFE7EA] hover:text-[#2B010B]"
            >
              <Eye className="h-3.5 w-3.5" />
            </Link>
            <Link
              to={`/admin/staff/${row.id}/edit`}
              title="Edit staff"
              aria-label={`Edit ${row.full_name}`}
              className="rounded-lg border border-[#E5DDD8] p-1.5 text-[#5C464A] hover:border-[#FF6B7A] hover:bg-[#FFE7EA] hover:text-[#2B010B]"
            >
              <Pencil className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={() => openHistory(row)}
              title="History"
              aria-label={`History for ${row.full_name}`}
              className="rounded-lg border border-[#E5DDD8] p-1.5 text-[#5C464A] hover:border-[#FF6B7A] hover:bg-[#FFE7EA] hover:text-[#2B010B]"
            >
              <History className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setUndoTarget(row)}
              title="Undo last edit"
              aria-label={`Undo last edit for ${row.full_name}`}
              className="rounded-lg border border-[#FF6B7A]/60 p-1.5 text-[#8F001A] hover:bg-[#FFE7EA]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setResetTarget(row)}
              title="Reset password"
              aria-label={`Reset password for ${row.full_name}`}
              className="rounded-lg border border-[#E5DDD8] p-1.5 text-[#540012] hover:border-[#FF6B7A] hover:bg-[#FFE7EA]"
            >
              <KeyRound className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setConfirmTarget(row)}
              title={row.is_active ? "Deactivate staff" : "Activate staff"}
              aria-label={
                row.is_active
                  ? `Deactivate ${row.full_name}`
                  : `Activate ${row.full_name}`
              }
              className={`rounded-lg border p-1.5 ${
                row.is_active
                  ? "border-[#FF6B7A]/70 text-[#D4193C] hover:bg-[#FFE7EA]"
                  : "border-[#2B010B]/30 text-[#2B010B] hover:bg-[#2B010B] hover:text-white"
              }`}
            >
              <Power className="h-3.5 w-3.5" />
            </button>
          </div>
        ),
      },
    ],
    [openHistory]
  );

  return (
    <AdminLayout
      title="Staff"
      subtitle="Staff accounts and access status."
      breadcrumbs={[
        { label: "Dashboard", to: "/admin/dashboard" },
        { label: "Staff" },
      ]}
      actions={
        <Link
          to="/admin/staff/new"
          className="glacier-btn-primary inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold"
        >
          <Plus className="h-4 w-4" />
          Create Staff
        </Link>
      }
    >
      <div className="space-y-4">
        <div className="crm-surface rounded-2xl border border-[#E5DDD8] p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              setAppliedSearch(searchInput.trim());
            }}
            className="grid gap-3 sm:grid-cols-3"
          >
            <div className="sm:col-span-2">
              <label
                htmlFor="staff-search"
                className="block text-sm font-medium text-[#2B010B]"
              >
                Search
              </label>
              <div className="mt-1.5 flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[#857074]" />
                  <input
                    id="staff-search"
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Name or Staff ID..."
                    className="block min-h-[44px] w-full rounded-xl border border-[#E5DDD8] bg-white py-2 pl-9 pr-3 text-sm text-[#2B010B] placeholder-[#857074] focus:border-[#8F001A] focus:outline-none focus:ring-2 focus:ring-[#FF6B7A]/25"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-xl border border-[#E5DDD8] bg-[#FAF8F5] px-3.5 py-2 text-sm font-semibold text-[#2B010B] hover:border-[#FF6B7A] hover:bg-[#FFE7EA] hover:text-[#540012]"
                >
                  Search
                </button>
              </div>
            </div>

            <FormSelect
              id="filter-staff-status"
              label="Status"
              value={status}
              options={[
                { value: "all", label: "All statuses" },
                { value: "active", label: "Active" },
                { value: "inactive", label: "Inactive" },
              ]}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            />
          </form>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-[#FF6B7A] bg-[#FFE7EA] px-4 py-3 text-sm font-medium text-[#540012]"
          >
            {error}
          </div>
        )}

        <DataTable
          columns={columns}
          data={staffMembers}
          keyExtractor={(row) => row.id}
          loading={loading}
          loadingMessage="Loading staff accounts..."
          emptyTitle="No staff accounts found"
          emptyDescription="Create a staff account or adjust your search and filter."
          emptyAction={
            <Link
              to="/admin/staff/new"
              className="glacier-btn-primary inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold"
            >
              <Plus className="h-4 w-4" />
              Create Staff
            </Link>
          }
          renderMobileCard={(row) => (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link
                    to={`/admin/staff/${row.id}`}
                    className="block truncate text-base font-semibold text-[#540012] hover:text-[#8F001A] hover:underline"
                  >
                    {row.full_name}
                  </Link>
                  <p className="mt-0.5 font-mono text-xs text-[#5C464A]">
                    {row.staff_code} · {row.login_id}
                  </p>
                  <p className="mt-1 break-words text-xs text-[#857074]">
                    <span className="tabular-nums">{row.contact_number}</span> · {row.email}
                  </p>
                </div>
                <StatusBadge active={row.is_active} />
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t border-[#E5DDD8]/80 pt-2.5">
                <Link
                  to={`/admin/staff/${row.id}`}
                  aria-label={`View ${row.full_name}`}
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#E5DDD8] px-2.5 text-[#5C464A] hover:bg-[#FFE7EA] hover:text-[#2B010B]"
                >
                  <Eye className="h-4 w-4" />
                </Link>
                <Link
                  to={`/admin/staff/${row.id}/edit`}
                  aria-label={`Edit ${row.full_name}`}
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#E5DDD8] px-2.5 text-[#5C464A] hover:bg-[#FFE7EA] hover:text-[#2B010B]"
                >
                  <Pencil className="h-4 w-4" />
                </Link>
                <button
                  type="button"
                  onClick={() => openHistory(row)}
                  aria-label={`History for ${row.full_name}`}
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#E5DDD8] px-2.5 text-[#5C464A] hover:bg-[#FFE7EA] hover:text-[#2B010B]"
                >
                  <History className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setUndoTarget(row)}
                  aria-label={`Undo last edit for ${row.full_name}`}
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#FF6B7A]/60 px-2.5 text-[#8F001A] hover:bg-[#FFE7EA]"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setResetTarget(row)}
                  aria-label={`Reset password for ${row.full_name}`}
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#E5DDD8] px-2.5 text-[#540012] hover:bg-[#FFE7EA]"
                >
                  <KeyRound className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmTarget(row)}
                  aria-label={
                    row.is_active
                      ? `Deactivate ${row.full_name}`
                      : `Activate ${row.full_name}`
                  }
                  className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border px-2.5 ${
                    row.is_active
                      ? "border-[#FF6B7A]/70 text-[#D4193C] hover:bg-[#FFE7EA]"
                      : "border-[#2B010B]/30 text-[#2B010B] hover:bg-[#2B010B] hover:text-white"
                  }`}
                >
                  <Power className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
          pagination={{
            page: pagination.page,
            totalPages: pagination.pages,
            totalItems: pagination.total,
            onPageChange: setPage,
          }}
        />
      </div>

      <HistoryModal
        open={Boolean(historyTarget)}
        title={`${historyTarget?.full_name ?? "Staff"} History`}
        entries={historyEntries}
        loading={historyLoading}
        error={historyError}
        canUndo
        onRequestUndo={() => {
          if (historyTarget) setUndoTarget(historyTarget);
        }}
        onClose={() => setHistoryTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(undoTarget)}
        title="Undo Last Edit?"
        message={`Revert ${undoTarget?.full_name}'s last edit or status change and record an 'undo' entry in change history?`}
        confirmLabel="Confirm Undo"
        variant="primary"
        loading={undoBusy}
        onConfirm={handleConfirmUndo}
        onCancel={() => setUndoTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        title={
          confirmTarget?.is_active
            ? "Deactivate Staff Account?"
            : "Activate Staff Account?"
        }
        message={
          confirmTarget?.is_active
            ? `Deactivating ${confirmTarget.full_name} (${confirmTarget.staff_code}) will immediately block sign-in and end any active session.`
            : `Activate ${confirmTarget?.full_name} (${confirmTarget?.staff_code}) so they can sign in again?`
        }
        confirmLabel={confirmTarget?.is_active ? "Deactivate" : "Activate"}
        variant={confirmTarget?.is_active ? "danger" : "primary"}
        loading={statusBusy}
        onConfirm={handleConfirmStatusChange}
        onCancel={() => setConfirmTarget(null)}
      />
      <ConfirmDialog
        open={Boolean(resetTarget)}
        title="Reset Staff Password?"
        message={`Generate a new temporary password for ${resetTarget?.full_name} (${resetTarget?.staff_code})? Their old password and active sessions will stop working immediately.`}
        confirmLabel="Reset Password"
        variant="primary"
        loading={resetBusy}
        onConfirm={handleConfirmResetPassword}
        onCancel={() => setResetTarget(null)}
      />

      <CredentialsModal
        open={Boolean(resetCredentials)}
        accountName={resetCredentials?.name ?? ""}
        roleLabel="Staff"
        title="Password reset"
        credentials={resetCredentials?.credentials ?? null}
        onClose={() => setResetCredentials(null)}
      />
    </AdminLayout>
  );
}
