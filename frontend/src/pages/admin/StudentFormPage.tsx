import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  CredentialsModal,
  FormInput,
  FormSelect,
  LoadingState,
  LoginSettingsSection,
  PersonalInfoSection,
  ReviewAccountModal,
  ReviewChangesModal,
  type FieldChange,
  type ReviewSection,
} from "../../components";
import { useToast } from "../../hooks/useToast";
import { AdminLayout } from "../../layouts/AdminLayout";
import {
  buildStudentSchema,
  type StudentFormValues,
} from "../../schemas/accountSchemas";
import {
  fetchBatches,
  fetchStandards,
  type BatchItem,
  type StandardItem,
} from "../../services/academicService";
import {
  createStudent,
  fetchNextStudentCode,
  fetchStudent,
  updateStudent,
  type GeneratedCredentials,
  type StudentRecord,
} from "../../services/accountService";
import { getApiErrorMessage } from "../../utils/errors";
import { formatGender } from "../../utils/formatters";

export function StudentFormPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const prefillStandardId = searchParams.get("standard_id") ?? "";
  const prefillBatchId = searchParams.get("batch_id") ?? "";
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [standards, setStandards] = useState<StandardItem[]>([]);
  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [defaultCodePreview, setDefaultCodePreview] = useState({
    code: "",
    login_id: "",
  });
  const [createdCredentials, setCreatedCredentials] = useState<{
    name: string;
    credentials: GeneratedCredentials;
  } | null>(null);
  const [pendingCreateValues, setPendingCreateValues] =
    useState<StudentFormValues | null>(null);
  const [confirmCreating, setConfirmCreating] = useState(false);
  const [originalStudent, setOriginalStudent] = useState<StudentRecord | null>(
    null
  );
  const [pendingEditValues, setPendingEditValues] =
    useState<StudentFormValues | null>(null);
  const [confirmSavingEdit, setConfirmSavingEdit] = useState(false);

  const schema = useMemo(() => buildStudentSchema(isEdit), [isEdit]);

  const {
    register,
    control,
    watch,
    reset,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<StudentFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      full_name: "",
      date_of_birth: "",
      gender: "",
      contact_number: "",
      email: "",
      address: "",
      student_code: "",
      standard_id: "",
      batch_id: "",
      login_id: "",
      generate_password: true,
      password: "",
      confirm_password: "",
      is_active: true,
    },
  });

  const watchedStandardId = watch("standard_id");
  const watchedGeneratePassword = watch("generate_password");

  useEffect(() => {
    let active = true;
    async function loadInitial() {
      setInitialLoading(true);
      setLoadError(null);
      try {
        const stds = await fetchStandards(!isEdit);
        if (!active) return;

        if (isEdit && id) {
          const student = await fetchStudent(id);
          if (!active) return;
          setOriginalStudent(student);
          setStandards(
            stds.filter((s) => s.is_active || s.id === student.standard_id)
          );
          const stdBatches = await fetchBatches(student.standard_id);
          if (!active) return;
          setBatches(
            stdBatches.filter((b) => b.is_active || b.id === student.batch_id)
          );

          reset({
            full_name: student.full_name,
            date_of_birth: student.date_of_birth ?? "",
            gender: student.gender ?? "",
            contact_number: student.contact_number,
            email: student.email ?? "",
            address: student.address ?? "",
            student_code: student.student_code,
            standard_id: student.standard_id,
            batch_id: student.batch_id,
            login_id: student.login_id,
            generate_password: true,
            password: "",
            confirm_password: "",
            is_active: student.is_active,
          });
        } else {
          setStandards(stds);
          const preview = await fetchNextStudentCode();
          if (!active) return;
          setDefaultCodePreview(preview);
          const validPrefillStd = stds.some((s) => s.id === prefillStandardId)
            ? prefillStandardId
            : "";
          let validPrefillBatch = "";
          if (validPrefillStd) {
            const preBatches = await fetchBatches(validPrefillStd, true);
            if (!active) return;
            setBatches(preBatches);
            if (preBatches.some((b) => b.id === prefillBatchId)) {
              validPrefillBatch = prefillBatchId;
            }
          }
          reset({
            full_name: "",
            date_of_birth: "",
            gender: "",
            contact_number: "",
            email: "",
            address: "",
            student_code: preview.code,
            standard_id: validPrefillStd,
            batch_id: validPrefillBatch,
            login_id: preview.login_id,
            generate_password: true,
            password: "",
            confirm_password: "",
            is_active: true,
          });
        }
      } catch (err) {
        if (active) {
          setLoadError(getApiErrorMessage(err, "Unable to load student form."));
        }
      } finally {
        if (active) setInitialLoading(false);
      }
    }
    loadInitial();
    return () => {
      active = false;
    };
  }, [id, isEdit, prefillBatchId, prefillStandardId, reset]);

  useEffect(() => {
    if (!watchedStandardId) {
      setBatches([]);
      return;
    }
    let active = true;
    fetchBatches(watchedStandardId, !isEdit)
      .then((list) => {
        if (!active) return;
        const filtered = isEdit
          ? list.filter(
              (b) => b.is_active || b.id === originalStudent?.batch_id
            )
          : list;
        setBatches(filtered);
        const currentBatch = watch("batch_id");
        if (currentBatch && !filtered.some((b) => b.id === currentBatch)) {
          setValue("batch_id", "");
        }
      })
      .catch(() => {
        if (active) setBatches([]);
      });
    return () => {
      active = false;
    };
  }, [watchedStandardId, isEdit, originalStudent?.batch_id, setValue, watch]);

  function handleResetForm() {
    setServerError(null);
    reset({
      full_name: "",
      date_of_birth: "",
      gender: "",
      contact_number: "",
      email: "",
      address: "",
      student_code: defaultCodePreview.code,
      standard_id: "",
      batch_id: "",
      login_id: defaultCodePreview.login_id,
      generate_password: true,
      password: "",
      confirm_password: "",
      is_active: true,
    });
  }

  function buildStudentPayload(values: StudentFormValues) {
    return {
      full_name: values.full_name.trim(),
      date_of_birth: values.date_of_birth || null,
      gender: values.gender || null,
      contact_number: values.contact_number.trim(),
      email: values.email?.trim() || null,
      address: values.address?.trim() || null,
      student_code: values.student_code.trim(),
      standard_id: values.standard_id,
      batch_id: values.batch_id,
      login_id: values.login_id.trim(),
      is_active: values.is_active,
      ...(isEdit
        ? {}
        : {
            generate_password: values.generate_password,
            ...(values.generate_password
              ? {}
              : {
                  password: values.password,
                  confirm_password: values.confirm_password,
                }),
          }),
    };
  }

  async function onSubmit(values: StudentFormValues) {
    setServerError(null);
    if (!isEdit) {
      setPendingCreateValues(values);
      return;
    }

    setPendingEditValues(values);
  }

  async function handleConfirmEdit() {
    if (!pendingEditValues || !id || confirmSavingEdit) return;
    setConfirmSavingEdit(true);
    setServerError(null);
    try {
      const updated = await updateStudent(
        id,
        buildStudentPayload(pendingEditValues)
      );
      setPendingEditValues(null);
      showToast({
        type: "success",
        title: "Student updated",
        message: `${updated.full_name}'s profile has been saved.`,
      });
      navigate(`/admin/students/${updated.id}`);
    } catch (err) {
      const msg = getApiErrorMessage(err, "Unable to save student account.");
      setPendingEditValues(null);
      setServerError(msg);
      showToast({ type: "error", title: "Save failed", message: msg });
    } finally {
      setConfirmSavingEdit(false);
    }
  }

  const editChanges: FieldChange[] = useMemo(() => {
    if (!pendingEditValues || !originalStudent) return [];
    const oldStd = originalStudent.standard_name ?? "—";
    const newStd =
      standards.find((s) => s.id === pendingEditValues.standard_id)?.name ??
      "—";
    const oldBatch = originalStudent.batch_name ?? "—";
    const newBatch =
      batches.find((b) => b.id === pendingEditValues.batch_id)?.name ?? "—";

    const pairs: FieldChange[] = [
      {
        label: "Full Name",
        oldValue: originalStudent.full_name,
        newValue: pendingEditValues.full_name.trim(),
      },
      {
        label: "Date of Birth",
        oldValue: originalStudent.date_of_birth ?? "",
        newValue: pendingEditValues.date_of_birth || "",
      },
      {
        label: "Gender",
        oldValue: originalStudent.gender ?? "",
        newValue: pendingEditValues.gender || "",
      },
      {
        label: "Contact Number",
        oldValue: originalStudent.contact_number,
        newValue: pendingEditValues.contact_number.trim(),
      },
      {
        label: "Email",
        oldValue: originalStudent.email ?? "",
        newValue: pendingEditValues.email?.trim() ?? "",
      },
      {
        label: "Address",
        oldValue: originalStudent.address ?? "",
        newValue: pendingEditValues.address?.trim() ?? "",
      },
      {
        label: "Student ID",
        oldValue: originalStudent.student_code,
        newValue: pendingEditValues.student_code.trim().toUpperCase(),
      },
      { label: "Standard", oldValue: oldStd, newValue: newStd },
      { label: "Batch", oldValue: oldBatch, newValue: newBatch },
      {
        label: "Login ID",
        oldValue: originalStudent.login_id,
        newValue: pendingEditValues.login_id.trim().toLowerCase(),
      },
      {
        label: "Status",
        oldValue: originalStudent.is_active ? "Active" : "Inactive",
        newValue: pendingEditValues.is_active ? "Active" : "Inactive",
      },
    ];
    return pairs.filter((p) => p.oldValue !== p.newValue);
  }, [pendingEditValues, originalStudent, standards, batches]);

  async function handleConfirmCreate() {
    if (!pendingCreateValues || confirmCreating) return;
    setConfirmCreating(true);
    setServerError(null);
    try {
      const { student, credentials } = await createStudent(
        buildStudentPayload(pendingCreateValues)
      );
      setPendingCreateValues(null);
      showToast({
        type: "success",
        title: "Student created",
        message: `${student.full_name} (${student.student_code}) was created.`,
      });
      setCreatedCredentials({
        name: student.full_name,
        credentials,
      });
    } catch (err) {
      const msg = getApiErrorMessage(err, "Unable to create student account.");
      setPendingCreateValues(null);
      setServerError(msg);
      showToast({ type: "error", title: "Create failed", message: msg });
    } finally {
      setConfirmCreating(false);
    }
  }

  const reviewSections: ReviewSection[] = useMemo(() => {
    if (!pendingCreateValues) return [];
    const stdName =
      standards.find((s) => s.id === pendingCreateValues.standard_id)?.name ??
      "—";
    const batchName =
      batches.find((b) => b.id === pendingCreateValues.batch_id)?.name ?? "—";
    return [
      {
        title: "Personal Information",
        fields: [
          { label: "Full Name", value: pendingCreateValues.full_name.trim() },
          {
            label: "Date of Birth",
            value: pendingCreateValues.date_of_birth || "—",
          },
          {
            label: "Gender",
            value: formatGender(pendingCreateValues.gender || null),
          },
          {
            label: "Contact Number",
            value: pendingCreateValues.contact_number.trim(),
          },
          { label: "Email", value: pendingCreateValues.email?.trim() || "—" },
          {
            label: "Address",
            value: pendingCreateValues.address?.trim() || "—",
          },
        ],
      },
      {
        title: "Academic Assignment",
        fields: [
          {
            label: "Student ID",
            value: pendingCreateValues.student_code.trim(),
          },
          { label: "Standard", value: stdName },
          { label: "Batch", value: batchName },
        ],
      },
      {
        title: "Login & Account Settings",
        fields: [
          { label: "Login ID", value: pendingCreateValues.login_id.trim() },
          { label: "Role", value: "Student" },
          {
            label: "Password",
            value: pendingCreateValues.generate_password
              ? "Auto-generated temporary password"
              : "Custom password entered (hidden)",
          },
          {
            label: "Status",
            value: pendingCreateValues.is_active ? "Active" : "Inactive",
          },
        ],
      },
    ];
  }, [pendingCreateValues, standards, batches]);

  return (
    <AdminLayout
      title={isEdit ? "Edit Student" : "Create Student"}
      backTo="/admin/students"
      subtitle={
        isEdit
          ? "Update student profile and academic assignment."
          : "Create a student profile and login account."
      }
      breadcrumbs={[
        { label: "Dashboard", to: "/admin/dashboard" },
        { label: "Students", to: "/admin/students" },
        { label: isEdit ? "Edit" : "Create" },
      ]}
    >
      {initialLoading ? (
        <LoadingState message="Loading student form..." />
      ) : loadError ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">
          <p>{loadError}</p>
          <Link
            to="/admin/students"
            className="mt-3 inline-block font-semibold underline"
          >
            Back to Students
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
          {serverError && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            >
              {serverError}
            </div>
          )}

          <PersonalInfoSection
            register={register}
            control={control}
            errors={errors}
            emailRequired={false}
          />

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">
              Academic Assignment
            </h2>
            {standards.length === 0 ? (
              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
                Create a{" "}
                <Link to="/admin/standards" className="font-semibold underline">
                  Standard
                </Link>{" "}
                and{" "}
                <Link to="/admin/batches" className="font-semibold underline">
                  Batch
                </Link>{" "}
                before creating a student.
              </div>
            ) : (
              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <FormInput
                  id="student_code"
                  label="Student ID"
                  placeholder="STU-0001"
                  required
                  error={errors.student_code?.message}
                  {...register("student_code")}
                />

                <FormSelect
                  id="standard_id"
                  label="Standard"
                  placeholder="Select standard"
                  required
                  options={standards.map((s) => ({
                    value: s.id,
                    label: s.is_active ? s.name : `${s.name} (Inactive)`,
                  }))}
                  error={errors.standard_id?.message}
                  {...register("standard_id")}
                />

                <FormSelect
                  id="batch_id"
                  label="Batch"
                  placeholder={
                    watchedStandardId
                      ? batches.length === 0
                        ? "No active batches in standard"
                        : "Select batch"
                      : "Select standard first"
                  }
                  disabled={!watchedStandardId}
                  required
                  options={batches.map((b) => ({
                    value: b.id,
                    label: b.is_active ? b.name : `${b.name} (Inactive)`,
                  }))}
                  error={errors.batch_id?.message}
                  {...register("batch_id")}
                />
              </div>
            )}
          </section>

          <LoginSettingsSection
            register={register}
            errors={errors}
            roleLabel="Student"
            isEdit={isEdit}
            generatePassword={watchedGeneratePassword}
          />

          <div className="flex flex-wrap items-center justify-end gap-3">
            <Link
              to={isEdit && id ? `/admin/students/${id}` : "/admin/students"}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </Link>

            {!isEdit && (
              <button
                type="button"
                onClick={handleResetForm}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Reset Form
              </button>
            )}

            <button
              type="submit"
              disabled={isSubmitting || standards.length === 0}
              className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting
                ? "Saving..."
                : isEdit
                ? "Save Changes"
                : "Review details"}
            </button>
          </div>
        </form>
      )}

      <ReviewAccountModal
        open={Boolean(pendingCreateValues)}
        roleLabel="Student"
        sections={reviewSections}
        submitting={confirmCreating}
        onBack={() => setPendingCreateValues(null)}
        onConfirm={handleConfirmCreate}
      />

      <ReviewChangesModal
        open={Boolean(pendingEditValues)}
        title="Confirm Student Changes"
        changes={editChanges}
        loginIdChanged={Boolean(
          pendingEditValues &&
            originalStudent &&
            pendingEditValues.login_id.trim().toLowerCase() !==
              originalStudent.login_id.toLowerCase()
        )}
        submitting={confirmSavingEdit}
        onCancel={() => setPendingEditValues(null)}
        onConfirm={handleConfirmEdit}
      />

      <CredentialsModal
        open={Boolean(createdCredentials)}
        accountName={createdCredentials?.name ?? ""}
        roleLabel="Student"
        credentials={createdCredentials?.credentials ?? null}
        onClose={() => {
          setCreatedCredentials(null);
          navigate("/admin/students");
        }}
      />
    </AdminLayout>
  );
}
