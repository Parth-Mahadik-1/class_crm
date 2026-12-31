import { zodResolver } from "@hookform/resolvers/zod";
import {
  History,
  Pencil,
  Plus,
  Power,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import {
  ConfirmDialog,
  DataTable,
  FormInput,
  HistoryModal,
  ReviewChangesModal,
  StatusBadge,
  type FieldChange,
  type TableColumn,
} from "../../components";
import { useToast } from "../../hooks/useToast";
import { AdminLayout } from "../../layouts/AdminLayout";
import {
  createStandardSchema,
  type CreateStandardFormValues,
} from "../../schemas/academicSchemas";
import {
  createStandard,
  deleteStandard,
  fetchStandardHistory,
  fetchStandards,
  undoStandard,
  updateStandard,
  updateStandardStatus,
  type StandardItem,
} from "../../services/academicService";
import type { HistoryEntry } from "../../services/accountService";
import { getApiErrorMessage } from "../../utils/errors";

export function StandardsPage() {
  const { showToast } = useToast();
  const [standards, setStandards] = useState<StandardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [editingStandard, setEditingStandard] = useState<StandardItem | null>(
    null
  );
  const [pendingEditValues, setPendingEditValues] =
    useState<CreateStandardFormValues | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const [statusTarget, setStatusTarget] = useState<StandardItem | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<StandardItem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const [historyTarget, setHistoryTarget] = useState<StandardItem | null>(null);
  const [historyEntries, setHistoryEntries] = useState<HistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [undoTarget, setUndoTarget] = useState<StandardItem | null>(null);
  const [undoBusy, setUndoBusy] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CreateStandardFormValues>({
    resolver: zodResolver(createStandardSchema),
    defaultValues: { name: "", is_active: true },
  });

  const editForm = useForm<CreateStandardFormValues>({
    resolver: zodResolver(createStandardSchema),
    defaultValues: { name: "", is_active: true },
  });

  const loadStandards = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const items = await fetchStandards();
      setStandards(items);
    } catch (err) {
      setLoadError(getApiErrorMessage(err, "Unable to load standards."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStandards();
  }, [loadStandards]);

  async function onCreateSubmit(values: CreateStandardFormValues) {
    const normalized = values.name.trim().replace(/\s+/g, " ");
    if (
      standards.some((s) => s.name.toLowerCase() === normalized.toLowerCase())
    ) {
      setError("name", {
        type: "manual",
        message: `Standard '${normalized}' already exists.`,
      });
      return;
    }

    try {
      const created = await createStandard({
        name: normalized,
        is_active: values.is_active,
      });
      setStandards((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name))
      );
      reset({ name: "", is_active: true });
      showToast({
        type: "success",
        title: "Standard created",
        message: `'${created.name}' is ready for batches and students.`,
      });
    } catch (err) {
      const message = getApiErrorMessage(err, "Unable to create standard.");
      setError("name", { type: "server", message });
      showToast({ type: "error", title: "Could not create standard", message });
    }
  }

  function openEditModal(item: StandardItem) {
    setEditingStandard(item);
    editForm.reset({ name: item.name, is_active: item.is_active });
  }

  function onEditFormSubmit(values: CreateStandardFormValues) {
    if (!editingStandard) return;
    const normalized = values.name.trim().replace(/\s+/g, " ");
    const duplicate = standards.some(
      (s) =>
        s.id !== editingStandard.id &&
        s.name.toLowerCase() === normalized.toLowerCase()
    );
    if (duplicate) {
      editForm.setError("name", {
        type: "manual",
        message: `Standard '${normalized}' already exists.`,
      });
      return;
    }
    setPendingEditValues({ ...values, name: normalized });
  }

  async function handleConfirmEdit() {
    if (!editingStandard || !pendingEditValues || savingEdit) return;
    setSavingEdit(true);
    try {
      const updated = await updateStandard(editingStandard.id, {
        name: pendingEditValues.name,
        is_active: pendingEditValues.is_active,
      });
      setStandards((prev) =>
        prev
          .map((row) => (row.id === updated.id ? updated : row))
          .sort((a, b) => a.name.localeCompare(b.name))
      );
      setPendingEditValues(null);
      setEditingStandard(null);
      showToast({
        type: "success",
        title: "Standard updated",
        message: `'${updated.name}' has been updated.`,
      });
    } catch (err) {
      const message = getApiErrorMessage(err, "Unable to update standard.");
      setPendingEditValues(null);
      editForm.setError("name", { type: "server", message });
      showToast({ type: "error", title: "Update failed", message });
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleConfirmStatus() {
    if (!statusTarget || statusBusy) return;
    const nextActive = !statusTarget.is_active;
    setStatusBusy(true);
    try {
      const updated = await updateStandardStatus(statusTarget.id, nextActive);
      setStandards((prev) =>
        prev.map((row) => (row.id === updated.id ? updated : row))
      );
      setStatusTarget(null);
      showToast({
        type: "success",
        title: nextActive ? "Standard activated" : "Standard deactivated",
        message: `'${updated.name}' is now ${nextActive ? "active" : "inactive"}.`,
      });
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

  async function handleConfirmDelete() {
    if (!deleteTarget || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await deleteStandard(deleteTarget.id);
      setStandards((prev) => prev.filter((row) => row.id !== deleteTarget.id));
      showToast({
        type: "success",
        title: "Standard deleted",
        message: `'${deleteTarget.name}' was deleted.`,
      });
      setDeleteTarget(null);
    } catch (err) {
      showToast({
        type: "error",
        title: "Delete failed",
        message: getApiErrorMessage(err),
      });
    } finally {
      setDeleteBusy(false);
    }
  }

  const openHistory = useCallback(async (item: StandardItem) => {
    setHistoryTarget(item);
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      setHistoryEntries(await fetchStandardHistory(item.id));
    } catch (err) {
      setHistoryError(getApiErrorMessage(err, "Unable to load history."));
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  async function handleConfirmUndo() {
    if (!undoTarget || undoBusy) return;
    setUndoBusy(true);
    try {
      const reverted = await undoStandard(undoTarget.id);
      setStandards((prev) =>
        prev
          .map((row) => (row.id === reverted.id ? reverted : row))
          .sort((a, b) => a.name.localeCompare(b.name))
      );
      setUndoTarget(null);
      if (historyTarget && historyTarget.id === reverted.id) {
        setHistoryEntries(await fetchStandardHistory(reverted.id));
      }
      showToast({
        type: "success",
        title: "Last edit undone",
        message: `'${reverted.name}' was reverted.`,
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

  const editChanges: FieldChange[] = useMemo(() => {
    if (!editingStandard || !pendingEditValues) return [];
    const pairs: FieldChange[] = [
      {
        label: "Standard Name",
        oldValue: editingStandard.name,
        newValue: pendingEditValues.name,
      },
      {
        label: "Status",
        oldValue: editingStandard.is_active ? "Active" : "Inactive",
        newValue: pendingEditValues.is_active ? "Active" : "Inactive",
      },
    ];
    return pairs.filter((p) => p.oldValue !== p.newValue);
  }, [editingStandard, pendingEditValues]);

  const columns = useMemo<TableColumn<StandardItem>[]>(
    () => [
      {
        key: "name",
        header: "Standard Name",
        render: (row) => (
          <span className="font-semibold text-[#2B010B]">{row.name}</span>
        ),
      },
      {
        key: "batches_count",
        header: "Batches",
        render: (row) => (
          <Link
            to={`/admin/batches?standard_id=${row.id}`}
            className="inline-flex items-center rounded-full border border-[#FF6B7A]/50 bg-[#FFE7EA] px-2.5 py-0.5 text-xs font-semibold text-[#540012] hover:bg-[#540012] hover:text-white"
          >
            {row.batches_count} {row.batches_count === 1 ? "batch" : "batches"}
          </Link>
        ),
      },
      {
        key: "students_count",
        header: "Students",
        render: (row) => (
          <span className="text-xs font-medium tabular-nums text-[#5C464A]">
            {row.students_count}
          </span>
        ),
      },
      {
        key: "status",
        header: "Status",
        render: (row) => <StatusBadge active={row.is_active} />,
      },
      {
        key: "actions",
        header: "Actions",
        render: (row) => {
          const unused = row.batches_count === 0 && row.students_count === 0;
          return (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => openEditModal(row)}
                title="Edit standard"
                aria-label={`Edit ${row.name}`}
                className="rounded-lg border border-[#E5DDD8] p-1.5 text-[#5C464A] hover:border-[#FF6B7A] hover:bg-[#FFE7EA] hover:text-[#2B010B]"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => openHistory(row)}
                title="History"
                aria-label={`History for ${row.name}`}
                className="rounded-lg border border-[#E5DDD8] p-1.5 text-[#5C464A] hover:border-[#FF6B7A] hover:bg-[#FFE7EA] hover:text-[#2B010B]"
              >
                <History className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setUndoTarget(row)}
                title="Undo last edit"
                aria-label={`Undo last edit for ${row.name}`}
                className="rounded-lg border border-[#FF6B7A]/60 p-1.5 text-[#8F001A] hover:bg-[#FFE7EA]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setStatusTarget(row)}
                title={row.is_active ? "Deactivate" : "Reactivate"}
                aria-label={
                  row.is_active
                    ? `Deactivate ${row.name}`
                    : `Reactivate ${row.name}`
                }
                className={`rounded-lg border p-1.5 ${
                  row.is_active
                    ? "border-[#FF6B7A]/70 text-[#D4193C] hover:bg-[#FFE7EA]"
                    : "border-[#2B010B]/30 text-[#2B010B] hover:bg-[#2B010B] hover:text-white"
                }`}
              >
                <Power className="h-3.5 w-3.5" />
              </button>
              {unused && (
                <button
                  type="button"
                  onClick={() => setDeleteTarget(row)}
                  title="Delete unused standard"
                  aria-label={`Delete ${row.name}`}
                  className="rounded-lg border border-[#FF6B7A]/70 p-1.5 text-[#D4193C] hover:bg-[#FFE7EA]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        },
      },
    ],
    [openHistory]
  );

  return (
    <AdminLayout
      title="Standards"
      subtitle="Class levels and courses."
      breadcrumbs={[
        { label: "Dashboard", to: "/admin/dashboard" },
        { label: "Standards" },
      ]}
    >
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="crm-surface min-w-0 rounded-2xl border border-[#E5DDD8] p-4 sm:p-5 lg:col-span-1">
          <h2 className="crm-section-title text-[#2B010B]">
            Add New Standard
          </h2>
          <p className="mt-1 text-xs text-[#857074]">
            Example: 10th, 12th Science, JEE Foundation.
          </p>

          <form
            onSubmit={handleSubmit(onCreateSubmit)}
            className="mt-4 space-y-4"
            noValidate
          >
            <FormInput
              id="standard-name"
              label="Standard Name"
              placeholder="e.g. 11th Science"
              required
              error={errors.name?.message}
              {...register("name")}
            />

            <label className="flex min-h-[44px] items-center gap-2 text-sm text-[#2B010B]">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-[#E5DDD8] accent-[#540012]"
                {...register("is_active")}
              />
              <span>Active standard</span>
            </label>

            <button
              type="submit"
              disabled={isSubmitting}
              className="glacier-btn-primary inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              {isSubmitting ? "Creating..." : "Create Standard"}
            </button>
          </form>
        </section>

        <section className="min-w-0 space-y-3 lg:col-span-2">
          {loadError && (
            <div
              role="alert"
              className="rounded-xl border border-[#FF6B7A] bg-[#FFE7EA] px-4 py-3 text-sm font-medium text-[#540012]"
            >
              {loadError}
            </div>
          )}

          <DataTable
            columns={columns}
            data={standards}
            keyExtractor={(row) => row.id}
            loading={loading}
            loadingMessage="Loading standards..."
            emptyTitle="No standards created yet"
            emptyDescription="Create your first academic standard using the form."
            renderMobileCard={(row) => {
              const unused = row.batches_count === 0 && row.students_count === 0;
              return (
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-base font-semibold text-[#2B010B]">
                        {row.name}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#5C464A]">
                        <Link
                          to={`/admin/batches?standard_id=${row.id}`}
                          className="font-semibold text-[#540012] hover:text-[#8F001A] hover:underline"
                        >
                          {row.batches_count}{" "}
                          {row.batches_count === 1 ? "batch" : "batches"}
                        </Link>
                        <span>·</span>
                        <span className="tabular-nums">
                          {row.students_count}{" "}
                          {row.students_count === 1 ? "student" : "students"}
                        </span>
                      </div>
                    </div>
                    <StatusBadge active={row.is_active} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 border-t border-[#E5DDD8]/80 pt-2.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(row)}
                      aria-label={`Edit ${row.name}`}
                      className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#E5DDD8] px-2.5 text-xs font-medium text-[#5C464A] hover:bg-[#FFE7EA] hover:text-[#2B010B]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openHistory(row)}
                      aria-label={`History for ${row.name}`}
                      className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#E5DDD8] px-2.5 text-xs font-medium text-[#5C464A] hover:bg-[#FFE7EA] hover:text-[#2B010B]"
                    >
                      <History className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setUndoTarget(row)}
                      aria-label={`Undo last edit for ${row.name}`}
                      className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#FF6B7A]/60 px-2.5 text-xs font-medium text-[#8F001A] hover:bg-[#FFE7EA]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusTarget(row)}
                      aria-label={
                        row.is_active
                          ? `Deactivate ${row.name}`
                          : `Reactivate ${row.name}`
                      }
                      className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border px-2.5 text-xs font-medium ${
                        row.is_active
                          ? "border-[#FF6B7A]/70 text-[#D4193C] hover:bg-[#FFE7EA]"
                          : "border-[#2B010B]/30 text-[#2B010B] hover:bg-[#2B010B] hover:text-white"
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                    </button>
                    {unused && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(row)}
                        aria-label={`Delete ${row.name}`}
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#FF6B7A]/70 px-2.5 text-xs font-medium text-[#D4193C] hover:bg-[#FFE7EA]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            }}
          />
        </section>
      </div>

      {editingStandard && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#2B010B]/45 p-3 backdrop-blur-[3px] sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-standard-title"
        >
          <div className="crm-panel-enter w-full max-w-md rounded-2xl border border-[#E5DDD8] bg-white p-4 shadow-[var(--shadow-glacier-lg)] sm:p-6">
            <div className="flex items-center justify-between">
              <h2
                id="edit-standard-title"
                className="text-lg font-bold text-[#2B010B]"
              >
                Edit Standard
              </h2>
              <button
                type="button"
                onClick={() => setEditingStandard(null)}
                aria-label="Close edit standard"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#857074] hover:bg-[#FFE7EA] hover:text-[#2B010B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={editForm.handleSubmit(onEditFormSubmit)}
              className="mt-4 space-y-4"
              noValidate
            >
              <FormInput
                id="edit-standard-name"
                label="Standard Name"
                required
                error={editForm.formState.errors.name?.message}
                {...editForm.register("name")}
              />
              <label className="flex min-h-[44px] items-center gap-2 text-sm text-[#2B010B]">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-[#E5DDD8] accent-[#540012]"
                  {...editForm.register("is_active")}
                />
                <span>Active standard (offered for new students)</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingStandard(null)}
                  className="min-h-[44px] rounded-xl border border-[#E5DDD8] bg-white px-4 py-2 text-sm font-medium text-[#2B010B] hover:bg-[#FFE7EA]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="glacier-btn-primary min-h-[44px] rounded-xl px-4 py-2 text-sm font-semibold"
                >
                  Review Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ReviewChangesModal
        open={Boolean(pendingEditValues)}
        title="Confirm Standard Changes"
        changes={editChanges}
        submitting={savingEdit}
        onCancel={() => setPendingEditValues(null)}
        onConfirm={handleConfirmEdit}
      />

      <HistoryModal
        open={Boolean(historyTarget)}
        title={`${historyTarget?.name ?? "Standard"} History`}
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
        open={Boolean(statusTarget)}
        title={
          statusTarget?.is_active
            ? "Deactivate Standard?"
            : "Reactivate Standard?"
        }
        message={
          statusTarget?.is_active
            ? `Deactivating '${statusTarget.name}' hides it from new students while existing students keep it.`
            : `Reactivate '${statusTarget?.name}' so it can be assigned to new students?`
        }
        confirmLabel={statusTarget?.is_active ? "Deactivate" : "Reactivate"}
        variant={statusTarget?.is_active ? "danger" : "primary"}
        loading={statusBusy}
        onConfirm={handleConfirmStatus}
        onCancel={() => setStatusTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Unused Standard?"
        message={`Permanently delete '${deleteTarget?.name}'? This is only allowed because it has no batches or students.`}
        confirmLabel="Delete"
        variant="danger"
        loading={deleteBusy}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(undoTarget)}
        title="Undo Last Edit?"
        message={`Revert the last edit or status change on '${undoTarget?.name}'?`}
        confirmLabel="Confirm Undo"
        variant="primary"
        loading={undoBusy}
        onConfirm={handleConfirmUndo}
        onCancel={() => setUndoTarget(null)}
      />
    </AdminLayout>
  );
}
