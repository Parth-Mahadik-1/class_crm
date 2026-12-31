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
import { Link, useSearchParams } from "react-router-dom";
import {
  ConfirmDialog,
  DataTable,
  FormInput,
  FormSelect,
  HistoryModal,
  ReviewChangesModal,
  StatusBadge,
  type FieldChange,
  type TableColumn,
} from "../../components";
import { useToast } from "../../hooks/useToast";
import { AdminLayout } from "../../layouts/AdminLayout";
import {
  createBatchSchema,
  type CreateBatchFormValues,
} from "../../schemas/academicSchemas";
import {
  createBatch,
  deleteBatch,
  fetchBatches,
  fetchBatchHistory,
  fetchStandards,
  undoBatch,
  updateBatch,
  updateBatchStatus,
  type BatchItem,
  type StandardItem,
} from "../../services/academicService";
import type { HistoryEntry } from "../../services/accountService";
import { getApiErrorMessage } from "../../utils/errors";

export function BatchesPage() {
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialFilter = searchParams.get("standard_id") ?? "";

  const [standards, setStandards] = useState<StandardItem[]>([]);
  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [selectedStandardFilter, setSelectedStandardFilter] =
    useState<string>(initialFilter);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [editingBatch, setEditingBatch] = useState<BatchItem | null>(null);
  const [pendingEditValues, setPendingEditValues] =
    useState<CreateBatchFormValues | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const [statusTarget, setStatusTarget] = useState<BatchItem | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<BatchItem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const [historyTarget, setHistoryTarget] = useState<BatchItem | null>(null);
  const [historyEntries, setHistoryEntries] = useState<HistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [undoTarget, setUndoTarget] = useState<BatchItem | null>(null);
  const [undoBusy, setUndoBusy] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CreateBatchFormValues>({
    resolver: zodResolver(createBatchSchema),
    defaultValues: {
      standard_id: initialFilter,
      name: "",
      is_active: true,
    },
  });

  const editForm = useForm<CreateBatchFormValues>({
    resolver: zodResolver(createBatchSchema),
    defaultValues: {
      standard_id: "",
      name: "",
      is_active: true,
    },
  });

  const loadData = useCallback(async (standardIdFilter: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const [stds, batchList] = await Promise.all([
        fetchStandards(),
        fetchBatches(standardIdFilter || undefined),
      ]);
      setStandards(stds);
      setBatches(batchList);
    } catch (err) {
      setLoadError(getApiErrorMessage(err, "Unable to load batches."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(selectedStandardFilter);
  }, [loadData, selectedStandardFilter]);

  function handleFilterChange(nextStandardId: string) {
    setSelectedStandardFilter(nextStandardId);
    if (nextStandardId) {
      setSearchParams({ standard_id: nextStandardId });
      setValue("standard_id", nextStandardId);
    } else {
      setSearchParams({});
    }
  }

  async function onCreateSubmit(values: CreateBatchFormValues) {
    const normalizedName = values.name.trim().replace(/\s+/g, " ");
    if (
      batches.some(
        (b) =>
          b.standard_id === values.standard_id &&
          b.name.toLowerCase() === normalizedName.toLowerCase()
      )
    ) {
      setError("name", {
        type: "manual",
        message: `Batch '${normalizedName}' already exists in this standard.`,
      });
      return;
    }

    try {
      const created = await createBatch({
        standard_id: values.standard_id,
        name: normalizedName,
        is_active: values.is_active,
      });

      if (
        !selectedStandardFilter ||
        selectedStandardFilter === created.standard_id
      ) {
        setBatches((prev) =>
          [...prev, created].sort((a, b) =>
            `${a.standard_name ?? ""}-${a.name}`.localeCompare(
              `${b.standard_name ?? ""}-${b.name}`
            )
          )
        );
      }

      reset({
        standard_id: values.standard_id,
        name: "",
        is_active: true,
      });
      showToast({
        type: "success",
        title: "Batch created",
        message: `'${created.name}' added under ${created.standard_name ?? "selected standard"}.`,
      });
    } catch (err) {
      const message = getApiErrorMessage(err, "Unable to create batch.");
      setError("name", { type: "server", message });
      showToast({ type: "error", title: "Could not create batch", message });
    }
  }

  function openEditModal(item: BatchItem) {
    setEditingBatch(item);
    editForm.reset({
      standard_id: item.standard_id,
      name: item.name,
      is_active: item.is_active,
    });
  }

  function onEditFormSubmit(values: CreateBatchFormValues) {
    if (!editingBatch) return;
    const normalized = values.name.trim().replace(/\s+/g, " ");
    setPendingEditValues({ ...values, name: normalized });
  }

  async function handleConfirmEdit() {
    if (!editingBatch || !pendingEditValues || savingEdit) return;
    setSavingEdit(true);
    try {
      const updated = await updateBatch(editingBatch.id, {
        standard_id: pendingEditValues.standard_id,
        name: pendingEditValues.name,
        is_active: pendingEditValues.is_active,
      });
      setBatches((prev) =>
        prev
          .map((row) => (row.id === updated.id ? updated : row))
          .filter(
            (row) =>
              !selectedStandardFilter ||
              row.standard_id === selectedStandardFilter
          )
      );
      setPendingEditValues(null);
      setEditingBatch(null);
      showToast({
        type: "success",
        title: "Batch updated",
        message: `'${updated.name}' has been updated.`,
      });
    } catch (err) {
      const message = getApiErrorMessage(err, "Unable to update batch.");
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
      const updated = await updateBatchStatus(statusTarget.id, nextActive);
      setBatches((prev) =>
        prev.map((row) => (row.id === updated.id ? updated : row))
      );
      setStatusTarget(null);
      showToast({
        type: "success",
        title: nextActive ? "Batch activated" : "Batch deactivated",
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
      await deleteBatch(deleteTarget.id);
      setBatches((prev) => prev.filter((row) => row.id !== deleteTarget.id));
      showToast({
        type: "success",
        title: "Batch deleted",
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

  const openHistory = useCallback(async (item: BatchItem) => {
    setHistoryTarget(item);
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      setHistoryEntries(await fetchBatchHistory(item.id));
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
      const reverted = await undoBatch(undoTarget.id);
      setBatches((prev) =>
        prev
          .map((row) => (row.id === reverted.id ? reverted : row))
          .filter(
            (row) =>
              !selectedStandardFilter ||
              row.standard_id === selectedStandardFilter
          )
      );
      setUndoTarget(null);
      if (historyTarget && historyTarget.id === reverted.id) {
        setHistoryEntries(await fetchBatchHistory(reverted.id));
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

  const standardOptions = useMemo(
    () => standards.map((s) => ({ value: s.id, label: s.name })),
    [standards]
  );

  const editChanges: FieldChange[] = useMemo(() => {
    if (!editingBatch || !pendingEditValues) return [];
    const oldStdName = editingBatch.standard_name ?? "—";
    const newStdName =
      standards.find((s) => s.id === pendingEditValues.standard_id)?.name ??
      "—";
    const pairs: FieldChange[] = [
      {
        label: "Batch Name",
        oldValue: editingBatch.name,
        newValue: pendingEditValues.name,
      },
      { label: "Standard", oldValue: oldStdName, newValue: newStdName },
      {
        label: "Status",
        oldValue: editingBatch.is_active ? "Active" : "Inactive",
        newValue: pendingEditValues.is_active ? "Active" : "Inactive",
      },
    ];
    return pairs.filter((p) => p.oldValue !== p.newValue);
  }, [editingBatch, pendingEditValues, standards]);

  const columns = useMemo<TableColumn<BatchItem>[]>(
    () => [
      {
        key: "name",
        header: "Batch Name",
        render: (row) => (
          <span className="font-medium text-slate-900">{row.name}</span>
        ),
      },
      {
        key: "standard_name",
        header: "Standard",
        render: (row) => row.standard_name ?? "—",
      },
      {
        key: "students_count",
        header: "Students",
        render: (row) => (
          <span className="text-xs font-medium text-slate-600">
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
          const unused = row.students_count === 0;
          return (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => openEditModal(row)}
                title="Edit batch"
                aria-label={`Edit ${row.name}`}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => openHistory(row)}
                title="History"
                aria-label={`History for ${row.name}`}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                <History className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setUndoTarget(row)}
                title="Undo last edit"
                aria-label={`Undo last edit for ${row.name}`}
                className="rounded-lg border border-amber-200 p-1.5 text-amber-700 hover:bg-amber-50"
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
                    ? "border-rose-200 text-rose-600 hover:bg-rose-50"
                    : "border-emerald-200 text-emerald-600 hover:bg-emerald-50"
                }`}
              >
                <Power className="h-3.5 w-3.5" />
              </button>
              {unused && (
                <button
                  type="button"
                  onClick={() => setDeleteTarget(row)}
                  title="Delete unused batch"
                  aria-label={`Delete ${row.name}`}
                  className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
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
      title="Batches"
      subtitle="Batches grouped by standard."
      breadcrumbs={[
        { label: "Dashboard", to: "/admin/dashboard" },
        { label: "Batches" },
      ]}
    >
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="crm-surface min-w-0 rounded-2xl border p-4 sm:p-5 lg:col-span-1">
          <h2 className="crm-section-title text-glacier-950">
            Add New Batch
          </h2>
          <p className="mt-1 text-xs text-[var(--crm-text-muted)]">
            Batch names must be unique within the same standard.
          </p>

          {standards.length === 0 && !loading ? (
            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
              Create at least one{" "}
              <Link
                to="/admin/standards"
                className="font-semibold underline hover:text-amber-700"
              >
                Standard
              </Link>{" "}
              before adding batches.
            </div>
          ) : (
            <form
              onSubmit={handleSubmit(onCreateSubmit)}
              className="mt-4 space-y-4"
              noValidate
            >
              <FormSelect
                id="batch-standard-id"
                label="Standard"
                placeholder="Select a standard"
                options={standardOptions}
                required
                error={errors.standard_id?.message}
                {...register("standard_id")}
              />

              <FormInput
                id="batch-name"
                label="Batch Name"
                placeholder="e.g. Morning A"
                required
                error={errors.name?.message}
                {...register("name")}
              />

              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-glacier-200 text-glacier-600 focus:ring-glacier-400"
                  {...register("is_active")}
                />
                <span>Active batch</span>
              </label>

              <button
                type="submit"
                disabled={isSubmitting || standards.length === 0}
                className="glacier-btn-primary inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                {isSubmitting ? "Creating..." : "Create Batch"}
              </button>
            </form>
          )}
        </section>

        <section className="min-w-0 space-y-4 lg:col-span-2">
          <div className="crm-surface rounded-2xl border p-4">
            <div className="max-w-xs">
              <FormSelect
                id="filter-standard"
                label="Filter by Standard"
                placeholder="All standards"
                options={standardOptions}
                value={selectedStandardFilter}
                onChange={(e) => handleFilterChange(e.target.value)}
              />
            </div>
          </div>

          {loadError && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            >
              {loadError}
            </div>
          )}

          <DataTable
            columns={columns}
            data={batches}
            keyExtractor={(row) => row.id}
            loading={loading}
            loadingMessage="Loading batches..."
            emptyTitle="No batches found"
            emptyDescription={
              selectedStandardFilter
                ? "No batches exist under this standard yet."
                : "Create your first batch using the form."
            }
            renderMobileCard={(row) => {
              const unused = row.students_count === 0;
              return (
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-base font-semibold text-slate-900">
                        {row.name}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {row.standard_name ?? "—"} ·{" "}
                        <span className="tabular-nums">
                          {row.students_count} {row.students_count === 1 ? "student" : "students"}
                        </span>
                      </p>
                    </div>
                    <StatusBadge active={row.is_active} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(row)}
                      aria-label={`Edit ${row.name}`}
                      className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openHistory(row)}
                      aria-label={`History for ${row.name}`}
                      className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <History className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setUndoTarget(row)}
                      aria-label={`Undo last edit for ${row.name}`}
                      className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-amber-200 px-2.5 text-xs font-medium text-amber-700 hover:bg-amber-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusTarget(row)}
                      aria-label={row.is_active ? `Deactivate ${row.name}` : `Reactivate ${row.name}`}
                      className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border px-2.5 text-xs font-medium ${
                        row.is_active
                          ? "border-rose-200 text-rose-600 hover:bg-rose-50"
                          : "border-emerald-200 text-emerald-600 hover:bg-emerald-50"
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                    </button>
                    {unused && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(row)}
                        aria-label={`Delete ${row.name}`}
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-rose-200 px-2.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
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

      {editingBatch && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-batch-title"
        >
          <div className="crm-panel-enter w-full max-w-md rounded-2xl border border-slate-200 bg-white p-4 shadow-xl sm:p-6">
            <div className="flex items-center justify-between">
              <h2
                id="edit-batch-title"
                className="text-lg font-bold text-slate-900"
              >
                Edit Batch
              </h2>
              <button
                type="button"
                onClick={() => setEditingBatch(null)}
                aria-label="Close edit batch"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={editForm.handleSubmit(onEditFormSubmit)}
              className="mt-4 space-y-4"
              noValidate
            >
              <FormSelect
                id="edit-batch-standard-id"
                label="Standard"
                options={standardOptions}
                disabled={editingBatch.students_count > 0}
                hint={
                  editingBatch.students_count > 0
                    ? "Batches with assigned students cannot move to another standard."
                    : undefined
                }
                required
                error={editForm.formState.errors.standard_id?.message}
                {...editForm.register("standard_id")}
              />
              <FormInput
                id="edit-batch-name"
                label="Batch Name"
                required
                error={editForm.formState.errors.name?.message}
                {...editForm.register("name")}
              />
              <label className="flex min-h-[44px] items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-glacier-200 text-glacier-600 focus:ring-glacier-400"
                  {...editForm.register("is_active")}
                />
                <span>Active batch (offered for new students)</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingBatch(null)}
                  className="min-h-[44px] rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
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
        title="Confirm Batch Changes"
        changes={editChanges}
        submitting={savingEdit}
        onCancel={() => setPendingEditValues(null)}
        onConfirm={handleConfirmEdit}
      />

      <HistoryModal
        open={Boolean(historyTarget)}
        title={`${historyTarget?.name ?? "Batch"} History`}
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
          statusTarget?.is_active ? "Deactivate Batch?" : "Reactivate Batch?"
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
        title="Delete Unused Batch?"
        message={`Permanently delete '${deleteTarget?.name}'? This is only allowed because it has no assigned students.`}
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
