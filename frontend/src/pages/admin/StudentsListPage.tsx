import {
  BookOpen,
  ChevronRight,
  Eye,
  GraduationCap,
  History,
  KeyRound,
  Layers,
  Pencil,
  Plus,
  Power,
  RotateCcw,
  Search,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  CardGridSkeleton,
  ConfirmDialog,
  CredentialsModal,
  DataTable,
  EmptyState,
  FormSelect,
  HistoryModal,
  StatusBadge,
  TableSkeleton,
  type TableColumn,
} from "../../components";
import { isValidUuid, NotFoundCard } from "../../components/NotFoundCard";
import { useToast } from "../../hooks/useToast";
import { AdminLayout, type BreadcrumbItem } from "../../layouts/AdminLayout";
import { isRequestCanceled } from "../../utils/academicCache";
import {
  fetchBatches,
  fetchStandards,
  type BatchItem,
  type StandardItem,
} from "../../services/academicService";
import {
  fetchStudentHistory,
  fetchStudents,
  resetStudentPassword,
  undoStudent,
  updateStudentStatus,
  type GeneratedCredentials,
  type HistoryEntry,
  type PaginationMeta,
  type StudentRecord,
} from "../../services/accountService";
import { getApiErrorMessage } from "../../utils/errors";
import { formatDate } from "../../utils/formatters";

export function StudentsListPage() {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { standardId: routeStandardId, batchId: routeBatchId } = useParams<{
    standardId?: string;
    batchId?: string;
  }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const hasInvalidRouteId =
    (routeStandardId !== undefined && !isValidUuid(routeStandardId)) ||
    (routeBatchId !== undefined && !isValidUuid(routeBatchId));

  const levelParam = searchParams.get("level") ?? "";
  const standardId = routeStandardId ?? searchParams.get("standard_id") ?? "";
  const batchId = routeBatchId ?? searchParams.get("batch_id") ?? "";
  const appliedSearch = searchParams.get("search") ?? "";
  const status = searchParams.get("status") ?? "all";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);

  const [notFound, setNotFound] = useState(false);

  const [searchInput, setSearchInput] = useState(appliedSearch);
  useEffect(() => {
    setSearchInput(appliedSearch);
  }, [appliedSearch]);

  const [standards, setStandards] = useState<StandardItem[]>([]);
  const [filterBatches, setFilterBatches] = useState<BatchItem[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    per_page: 10,
    total: 0,
    pages: 1,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [confirmTarget, setConfirmTarget] = useState<StudentRecord | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);

  const [historyTarget, setHistoryTarget] = useState<StudentRecord | null>(null);
  const [historyEntries, setHistoryEntries] = useState<HistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [undoTarget, setUndoTarget] = useState<StudentRecord | null>(null);
  const [undoBusy, setUndoBusy] = useState(false);

  const [resetTarget, setResetTarget] = useState<StudentRecord | null>(null);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetCredentials, setResetCredentials] = useState<{
    name: string;
    credentials: GeneratedCredentials;
  } | null>(null);

  const viewMode: "standards" | "batches" | "students" = useMemo(() => {
    if (
      Boolean(appliedSearch) ||
      (status !== "" && status !== "all") ||
      Boolean(batchId) ||
      levelParam === "students"
    ) {
      return "students";
    }
    if (Boolean(routeStandardId) || (levelParam === "batches" && Boolean(standardId))) {
      return "batches";
    }
    if (Boolean(standardId)) {
      return "students";
    }
    return "standards";
  }, [appliedSearch, status, batchId, levelParam, standardId, routeStandardId]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [routeStandardId, routeBatchId, viewMode]);

  const loadView = useCallback(
    async (signal?: AbortSignal) => {
      if (hasInvalidRouteId) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      setNotFound(false);
      setLoading(true);
      setError(null);
      try {
        const stds = await fetchStandards(false, signal);
        if (signal?.aborted) return;
        setStandards(stds);

        if (routeStandardId && !stds.some((s) => s.id === routeStandardId)) {
          setNotFound(true);
          return;
        }

        if (viewMode === "standards") {
          setFilterBatches([]);
          return;
        }

        const batchesRes = await fetchBatches(standardId || undefined, false, signal);
        if (signal?.aborted) return;
        setFilterBatches(batchesRes);

        if (
          routeBatchId &&
          !batchesRes.some(
            (b) => b.id === routeBatchId && (!routeStandardId || b.standard_id === routeStandardId)
          )
        ) {
          setNotFound(true);
          return;
        }

        if (viewMode === "students") {
          const res = await fetchStudents(
            {
              search: appliedSearch || undefined,
              standard_id: standardId || undefined,
              batch_id: batchId || undefined,
              status: status === "all" ? undefined : status,
              page,
              per_page: 10,
            },
            signal
          );
          if (signal?.aborted) return;
          setStudents(res.students);
          setPagination(res.pagination);
        }
      } catch (err) {
        if (isRequestCanceled(err)) return;
        const msg = getApiErrorMessage(err, "Unable to load students view.");
        if (
          msg.toLowerCase().includes("not found") ||
          msg.toLowerCase().includes("does not belong")
        ) {
          setNotFound(true);
        } else {
          setError(msg);
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [
      hasInvalidRouteId,
      routeStandardId,
      routeBatchId,
      viewMode,
      appliedSearch,
      standardId,
      batchId,
      status,
      page,
    ]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadView(controller.signal);
    return () => controller.abort();
  }, [loadView]);

  function updateFilters(next: {
    level?: string;
    standard_id?: string;
    batch_id?: string;
    search?: string;
    status?: string;
    page?: number;
  }) {
    const params = new URLSearchParams();
    const nextStd = next.standard_id ?? standardId;
    const nextBatch = next.batch_id ?? batchId;
    const nextSearch = next.search ?? appliedSearch;
    const nextStatus = next.status ?? status;
    const nextPage = next.page ?? 1;
    const nextLevel = next.level ?? "students";

    if (nextLevel) params.set("level", nextLevel);
    if (nextStd) params.set("standard_id", nextStd);
    if (nextBatch) params.set("batch_id", nextBatch);
    if (nextSearch) params.set("search", nextSearch);
    if (nextStatus && nextStatus !== "all") params.set("status", nextStatus);
    if (nextPage > 1) params.set("page", String(nextPage));

    setSearchParams(params);
  }

  function clearToStandards() {
    setSearchInput("");
    navigate("/admin/students");
  }

  const openHistory = useCallback(async (row: StudentRecord) => {
    setHistoryTarget(row);
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      setHistoryEntries(await fetchStudentHistory(row.id));
    } catch (err) {
      setHistoryError(getApiErrorMessage(err, "Unable to load history."));
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  async function handleConfirmStatusChange() {
    if (!confirmTarget || statusBusy) return;
    const nextActive = !confirmTarget.is_active;
    setStatusBusy(true);
    try {
      const updated = await updateStudentStatus(confirmTarget.id, nextActive);
      setStudents((prev) =>
        prev.map((row) => (row.id === updated.id ? updated : row))
      );
      showToast({
        type: "success",
        title: nextActive ? "Student activated" : "Student deactivated",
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
      const reverted = await undoStudent(undoTarget.id);
      setStudents((prev) =>
        prev.map((row) => (row.id === reverted.id ? reverted : row))
      );
      setUndoTarget(null);
      if (historyTarget && historyTarget.id === reverted.id) {
        setHistoryEntries(await fetchStudentHistory(reverted.id));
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
      const { student: updated, credentials } = await resetStudentPassword(
        resetTarget.id
      );
      setStudents((prev) =>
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

  const activeStandard = standards.find((s) => s.id === standardId);
  const activeBatch = filterBatches.find((b) => b.id === batchId);

  const breadcrumbs: BreadcrumbItem[] = useMemo(() => {
    const items: BreadcrumbItem[] = [
      { label: "Dashboard", to: "/admin/dashboard" },
    ];
    if (viewMode === "standards") {
      items.push({ label: "Students" });
      return items;
    }
    items.push({ label: "Students", to: "/admin/students" });

    if (viewMode === "batches" && activeStandard) {
      items.push({ label: activeStandard.name });
      return items;
    }

    if (activeStandard && activeBatch) {
      items.push({
        label: activeStandard.name,
        to: `/admin/students/standards/${activeStandard.id}`,
      });
      items.push({ label: activeBatch.name });
    } else if (activeStandard) {
      items.push({ label: `${activeStandard.name} (Filtered)` });
    } else {
      items.push({ label: "Filtered Students" });
    }
    return items;
  }, [viewMode, activeStandard, activeBatch]);

  const backTo = useMemo(() => {
    if (viewMode === "batches") return "/admin/students";
    if (viewMode === "students") {
      if (routeBatchId && routeStandardId) {
        return `/admin/students/standards/${routeStandardId}`;
      }
      if (standardId) {
        return `/admin/students/standards/${standardId}`;
      }
      return "/admin/students";
    }
    return undefined;
  }, [viewMode, routeBatchId, routeStandardId, standardId]);

  const addStudentHref = useMemo(() => {
    const params = new URLSearchParams();
    if (standardId) params.set("standard_id", standardId);
    if (batchId) params.set("batch_id", batchId);
    const qs = params.toString();
    return qs ? `/admin/students/new?${qs}` : "/admin/students/new";
  }, [standardId, batchId]);

  const columns = useMemo<TableColumn<StudentRecord>[]>(
    () => [
      {
        key: "student_code",
        header: "Student ID",
        render: (row) => (
          <span className="font-mono text-xs font-semibold text-[#2B010B]">
            {row.student_code}
          </span>
        ),
      },
      {
        key: "full_name",
        header: "Full Name",
        render: (row) => (
          <Link
            to={`/admin/students/${row.id}`}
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
        key: "standard",
        header: "Standard",
        render: (row) => row.standard_name ?? "—",
      },
      {
        key: "batch",
        header: "Batch",
        render: (row) => row.batch_name ?? "—",
      },
      {
        key: "contact",
        header: "Contact Number",
        render: (row) => (
          <span className="tabular-nums">{row.contact_number}</span>
        ),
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
              to={`/admin/students/${row.id}`}
              title="View student"
              aria-label={`View ${row.full_name}`}
              className="rounded-lg border border-[#E5DDD8] p-1.5 text-[#5C464A] hover:border-[#FF6B7A] hover:bg-[#FFE7EA] hover:text-[#2B010B]"
            >
              <Eye className="h-3.5 w-3.5" />
            </Link>
            <Link
              to={`/admin/students/${row.id}/edit`}
              title="Edit student"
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
              title={row.is_active ? "Deactivate student" : "Activate student"}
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
      title={notFound ? "Not found" : "Students"}
      subtitle="Browse by standard and batch, or search all students."
      breadcrumbs={breadcrumbs}
      backTo={backTo}
    >
      {notFound ? (
        <NotFoundCard
          title="Not found"
          message="The selected standard or batch does not exist or does not match."
          backTo="/admin/students"
          backLabel="Back to Students"
        />
      ) : (
        <div className="space-y-4">
          <div className="crm-surface rounded-2xl border border-[#E5DDD8] p-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateFilters({
                  level: "students",
                  search: searchInput.trim(),
                  page: 1,
                });
              }}
              className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6"
            >
              <div className="lg:col-span-2">
                <label
                  htmlFor="student-search"
                  className="block text-sm font-medium text-[#2B010B]"
                >
                  Search
                </label>
                <div className="mt-1.5 flex gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[#857074]" />
                    <input
                      id="student-search"
                      type="text"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="Name or Student ID..."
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
                id="filter-student-standard"
                label="Standard"
                placeholder="All standards"
                value={standardId}
                options={standards.map((s) => ({
                  value: s.id,
                  label: s.is_active ? s.name : `${s.name} (Inactive)`,
                }))}
                onChange={(e) => {
                  const nextStd = e.target.value;
                  if (!nextStd && !appliedSearch && status === "all") {
                    clearToStandards();
                  } else {
                    updateFilters({
                      level: "students",
                      standard_id: nextStd,
                      batch_id: "",
                      page: 1,
                    });
                  }
                }}
              />

              <FormSelect
                id="filter-student-batch"
                label="Batch"
                placeholder="All batches"
                value={batchId}
                options={filterBatches.map((b) => ({
                  value: b.id,
                  label: standardId
                    ? b.is_active
                      ? b.name
                      : `${b.name} (Inactive)`
                    : `${b.standard_name ?? ""} · ${b.name}`,
                }))}
                onChange={(e) =>
                  updateFilters({
                    level: "students",
                    batch_id: e.target.value,
                    page: 1,
                  })
                }
              />

              <FormSelect
                id="filter-student-status"
                label="Status"
                value={status}
                options={[
                  { value: "all", label: "All statuses" },
                  { value: "active", label: "Active" },
                  { value: "inactive", label: "Inactive" },
                ]}
                onChange={(e) => {
                  const nextStatus = e.target.value;
                  if (
                    nextStatus === "all" &&
                    !appliedSearch &&
                    !standardId &&
                    !batchId
                  ) {
                    clearToStandards();
                  } else {
                    updateFilters({
                      level: "students",
                      status: nextStatus,
                      page: 1,
                    });
                  }
                }}
              />

              <div className="flex flex-col justify-end gap-1.5">
                <Link
                  to={addStudentHref}
                  className="glacier-btn-primary inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold"
                >
                  <Plus className="h-4 w-4" />
                  Add Student
                </Link>
                {viewMode !== "standards" && (
                  <button
                    type="button"
                    onClick={clearToStandards}
                    className="text-center text-xs font-semibold text-[#8F001A] hover:underline"
                  >
                    All Standards
                  </button>
                )}
              </div>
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

          {loading ? (
            viewMode === "students" ? (
              <TableSkeleton rows={6} cols={6} />
            ) : (
              <CardGridSkeleton count={6} />
            )
          ) : viewMode === "standards" ? (
            standards.length === 0 ? (
              <EmptyState
                icon={<BookOpen className="h-5 w-5" />}
                title="No standards created yet"
                description="Create a standard and batch first so you can browse and add students."
                action={
                  <Link
                    to="/admin/standards"
                    className="glacier-btn-primary inline-flex min-h-[44px] items-center rounded-xl px-4 py-2 text-sm font-semibold"
                  >
                    Go to Standards
                  </Link>
                }
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {standards.map((std) => {
                  const target = `/admin/students/standards/${std.id}`;
                  return (
                    <Link
                      key={std.id}
                      to={target}
                      onKeyDown={(e) => {
                        if (e.key === " ") {
                          e.preventDefault();
                          navigate(target);
                        }
                      }}
                      className="crm-card-lift crm-surface group block rounded-2xl border border-[#E5DDD8] p-5 text-left"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFE7EA] text-[#8F001A] transition-colors group-hover:bg-[#540012] group-hover:text-white">
                          <BookOpen className="h-5 w-5" />
                        </div>
                        <StatusBadge active={std.is_active} />
                      </div>
                      <h2 className="mt-4 flex items-center justify-between text-base font-bold text-[#2B010B]">
                        <span>{std.name}</span>
                        <ChevronRight className="h-4 w-4 text-[#857074] transition-transform group-hover:translate-x-0.5 group-hover:text-[#8F001A]" />
                      </h2>
                      <div className="mt-3 flex items-center gap-4 text-xs font-medium text-[#5C464A]">
                        <span>
                          {std.batches_count}{" "}
                          {std.batches_count === 1 ? "batch" : "batches"}
                        </span>
                        <span>·</span>
                        <span>
                          {std.students_count}{" "}
                          {std.students_count === 1 ? "student" : "students"}
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )
          ) : viewMode === "batches" ? (
            filterBatches.length === 0 ? (
              <EmptyState
                icon={<Layers className="h-5 w-5" />}
                title={`No batches under ${activeStandard?.name ?? "this standard"}`}
                description="Create a batch under this standard before adding students."
                action={
                  <Link
                    to={`/admin/batches?standard_id=${standardId}`}
                    className="glacier-btn-primary inline-flex min-h-[44px] items-center rounded-xl px-4 py-2 text-sm font-semibold"
                  >
                    Manage Batches
                  </Link>
                }
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filterBatches.map((batch) => {
                  const target = `/admin/students/standards/${batch.standard_id}/${batch.id}`;
                  return (
                    <Link
                      key={batch.id}
                      to={target}
                      onKeyDown={(e) => {
                        if (e.key === " ") {
                          e.preventDefault();
                          navigate(target);
                        }
                      }}
                      className="crm-card-lift crm-surface group block rounded-2xl border border-[#E5DDD8] p-5 text-left"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFE7EA] text-[#8F001A] transition-colors group-hover:bg-[#540012] group-hover:text-white">
                          <Layers className="h-5 w-5" />
                        </div>
                        <StatusBadge active={batch.is_active} />
                      </div>
                      <h2 className="mt-4 flex items-center justify-between text-base font-bold text-[#2B010B]">
                        <span>{batch.name}</span>
                        <ChevronRight className="h-4 w-4 text-[#857074] transition-transform group-hover:translate-x-0.5 group-hover:text-[#8F001A]" />
                      </h2>
                      <p className="mt-1 text-xs text-[#857074]">
                        {batch.standard_name}
                      </p>
                      <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-[#5C464A]">
                        <GraduationCap className="h-3.5 w-3.5 text-[#8F001A]" />
                        {batch.students_count}{" "}
                        {batch.students_count === 1 ? "student" : "students"}
                      </p>
                    </Link>
                  );
                })}
              </div>
            )
          ) : (
            <DataTable
              columns={columns}
              data={students}
              keyExtractor={(row) => row.id}
              loading={false}
              emptyTitle="No student accounts found"
              emptyDescription="Add a student to this batch or adjust your filters."
              emptyAction={
                <Link
                  to={addStudentHref}
                  className="glacier-btn-primary inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold"
                >
                  <Plus className="h-4 w-4" />
                  Add Student
                </Link>
              }
              renderMobileCard={(row) => (
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        to={`/admin/students/${row.id}`}
                        className="block truncate text-base font-semibold text-[#540012] hover:text-[#8F001A] hover:underline"
                      >
                        {row.full_name}
                      </Link>
                      <p className="mt-0.5 font-mono text-xs text-[#5C464A]">
                        {row.student_code} · {row.login_id}
                      </p>
                      <p className="mt-1 text-xs text-[#857074]">
                        {row.standard_name ?? "—"} · {row.batch_name ?? "—"} ·{" "}
                        <span className="tabular-nums">{row.contact_number}</span>
                      </p>
                    </div>
                    <StatusBadge active={row.is_active} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 border-t border-[#E5DDD8]/80 pt-2.5">
                    <Link
                      to={`/admin/students/${row.id}`}
                      aria-label={`View ${row.full_name}`}
                      className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#E5DDD8] px-2.5 text-[#5C464A] hover:bg-[#FFE7EA] hover:text-[#2B010B]"
                    >
                      <Eye className="h-4 w-4" />
                    </Link>
                    <Link
                      to={`/admin/students/${row.id}/edit`}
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
                onPageChange: (nextPage) =>
                  updateFilters({ level: "students", page: nextPage }),
              }}
            />
          )}
        </div>
      )}

      <HistoryModal
        open={Boolean(historyTarget)}
        title={`${historyTarget?.full_name ?? "Student"} History`}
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
            ? "Deactivate Student Account?"
            : "Activate Student Account?"
        }
        message={
          confirmTarget?.is_active
            ? `Deactivating ${confirmTarget.full_name} (${confirmTarget.student_code}) will immediately block sign-in and end any active session.`
            : `Activate ${confirmTarget?.full_name} (${confirmTarget?.student_code}) so they can sign in again?`
        }
        confirmLabel={confirmTarget?.is_active ? "Deactivate" : "Activate"}
        variant={confirmTarget?.is_active ? "danger" : "primary"}
        loading={statusBusy}
        onConfirm={handleConfirmStatusChange}
        onCancel={() => setConfirmTarget(null)}
      />
      <ConfirmDialog
        open={Boolean(resetTarget)}
        title="Reset Student Password?"
        message={`Generate a new temporary password for ${resetTarget?.full_name} (${resetTarget?.student_code})? Their old password and active sessions will stop working immediately.`}
        confirmLabel="Reset Password"
        variant="primary"
        loading={resetBusy}
        onConfirm={handleConfirmResetPassword}
        onCancel={() => setResetTarget(null)}
      />

      <CredentialsModal
        open={Boolean(resetCredentials)}
        accountName={resetCredentials?.name ?? ""}
        roleLabel="Student"
        title="Password reset"
        credentials={resetCredentials?.credentials ?? null}
        onClose={() => setResetCredentials(null)}
      />
    </AdminLayout>
  );
}
