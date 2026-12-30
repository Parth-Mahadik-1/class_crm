import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  CredentialsModal,
  FormInput,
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
  buildStaffSchema,
  type StaffFormValues,
} from "../../schemas/accountSchemas";
import {
  createStaff,
  fetchNextStaffCode,
  fetchStaffMember,
  updateStaff,
  type GeneratedCredentials,
  type StaffRecord,
} from "../../services/accountService";
import { getApiErrorMessage } from "../../utils/errors";
import { formatGender } from "../../utils/formatters";

export function StaffFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { showToast } = useToast();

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
    useState<StaffFormValues | null>(null);
  const [confirmCreating, setConfirmCreating] = useState(false);
  const [originalStaff, setOriginalStaff] = useState<StaffRecord | null>(null);
  const [pendingEditValues, setPendingEditValues] =
    useState<StaffFormValues | null>(null);
  const [confirmSavingEdit, setConfirmSavingEdit] = useState(false);

  const schema = useMemo(() => buildStaffSchema(isEdit), [isEdit]);

  const {
    register,
    control,
    watch,
    reset,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<StaffFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      full_name: "",
      date_of_birth: "",
      gender: "",
      contact_number: "",
      email: "",
      address: "",
      staff_code: "",
      designation: "",
      login_id: "",
      generate_password: true,
      password: "",
      confirm_password: "",
      is_active: true,
    },
  });

  const watchedGeneratePassword = watch("generate_password");

  useEffect(() => {
    let active = true;
    async function loadInitial() {
      setInitialLoading(true);
      setLoadError(null);
      try {
        if (isEdit && id) {
          const staff = await fetchStaffMember(id);
          if (!active) return;
          setOriginalStaff(staff);
          reset({
            full_name: staff.full_name,
            date_of_birth: staff.date_of_birth ?? "",
            gender: staff.gender ?? "",
            contact_number: staff.contact_number,
            email: staff.email,
            address: staff.address ?? "",
            staff_code: staff.staff_code,
            designation: staff.designation ?? "",
            login_id: staff.login_id,
            generate_password: true,
            password: "",
            confirm_password: "",
            is_active: staff.is_active,
          });
        } else {
          const preview = await fetchNextStaffCode();
          if (!active) return;
          setDefaultCodePreview(preview);
          reset({
            full_name: "",
            date_of_birth: "",
            gender: "",
            contact_number: "",
            email: "",
            address: "",
            staff_code: preview.code,
            designation: "",
            login_id: preview.login_id,
            generate_password: true,
            password: "",
            confirm_password: "",
            is_active: true,
          });
        }
      } catch (err) {
        if (active) {
          setLoadError(getApiErrorMessage(err, "Unable to load staff form."));
        }
      } finally {
        if (active) setInitialLoading(false);
      }
    }
    loadInitial();
    return () => {
      active = false;
    };
  }, [id, isEdit, reset]);

  function handleResetForm() {
    setServerError(null);
    reset({
      full_name: "",
      date_of_birth: "",
      gender: "",
      contact_number: "",
      email: "",
      address: "",
      staff_code: defaultCodePreview.code,
      designation: "",
      login_id: defaultCodePreview.login_id,
      generate_password: true,
      password: "",
      confirm_password: "",
      is_active: true,
    });
  }

  function buildStaffPayload(values: StaffFormValues) {
    return {
      full_name: values.full_name.trim(),
      date_of_birth: values.date_of_birth || null,
      gender: values.gender || null,
      contact_number: values.contact_number.trim(),
      email: values.email.trim(),
      address: values.address?.trim() || null,
      staff_code: values.staff_code.trim(),
      designation: values.designation?.trim() || null,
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

  async function onSubmit(values: StaffFormValues) {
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
      const updated = await updateStaff(id, buildStaffPayload(pendingEditValues));
      setPendingEditValues(null);
      showToast({
        type: "success",
        title: "Staff updated",
        message: `${updated.full_name}'s profile has been saved.`,
      });
      navigate(`/admin/staff/${updated.id}`);
    } catch (err) {
      const msg = getApiErrorMessage(err, "Unable to save staff account.");
      setPendingEditValues(null);
      setServerError(msg);
      showToast({ type: "error", title: "Save failed", message: msg });
    } finally {
      setConfirmSavingEdit(false);
    }
  }

  const editChanges: FieldChange[] = useMemo(() => {
    if (!pendingEditValues || !originalStaff) return [];
    const pairs: FieldChange[] = [
      {
        label: "Full Name",
        oldValue: originalStaff.full_name,
        newValue: pendingEditValues.full_name.trim(),
      },
      {
        label: "Date of Birth",
        oldValue: originalStaff.date_of_birth ?? "",
        newValue: pendingEditValues.date_of_birth || "",
      },
      {
        label: "Gender",
        oldValue: originalStaff.gender ?? "",
        newValue: pendingEditValues.gender || "",
      },
      {
        label: "Contact Number",
        oldValue: originalStaff.contact_number,
        newValue: pendingEditValues.contact_number.trim(),
      },
      {
        label: "Email",
        oldValue: originalStaff.email,
        newValue: pendingEditValues.email.trim().toLowerCase(),
      },
      {
        label: "Address",
        oldValue: originalStaff.address ?? "",
        newValue: pendingEditValues.address?.trim() ?? "",
      },
      {
        label: "Staff ID",
        oldValue: originalStaff.staff_code,
        newValue: pendingEditValues.staff_code.trim().toUpperCase(),
      },
      {
        label: "Designation",
        oldValue: originalStaff.designation ?? "",
        newValue: pendingEditValues.designation?.trim() ?? "",
      },
      {
        label: "Login ID",
        oldValue: originalStaff.login_id,
        newValue: pendingEditValues.login_id.trim().toLowerCase(),
      },
      {
        label: "Status",
        oldValue: originalStaff.is_active ? "Active" : "Inactive",
        newValue: pendingEditValues.is_active ? "Active" : "Inactive",
      },
    ];
    return pairs.filter((p) => p.oldValue !== p.newValue);
  }, [pendingEditValues, originalStaff]);

  async function handleConfirmCreate() {
    if (!pendingCreateValues || confirmCreating) return;
    setConfirmCreating(true);
    setServerError(null);
    try {
      const { staff, credentials } = await createStaff(
        buildStaffPayload(pendingCreateValues)
      );
      setPendingCreateValues(null);
      showToast({
        type: "success",
        title: "Staff created",
        message: `${staff.full_name} (${staff.staff_code}) was created.`,
      });
      setCreatedCredentials({
        name: staff.full_name,
        credentials,
      });
    } catch (err) {
      const msg = getApiErrorMessage(err, "Unable to create staff account.");
      setPendingCreateValues(null);
      setServerError(msg);
      showToast({ type: "error", title: "Create failed", message: msg });
    } finally {
      setConfirmCreating(false);
    }
  }

  const reviewSections: ReviewSection[] = useMemo(() => {
    if (!pendingCreateValues) return [];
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
          { label: "Email", value: pendingCreateValues.email.trim() },
          {
            label: "Address",
            value: pendingCreateValues.address?.trim() || "—",
          },
        ],
      },
      {
        title: "Staff Details",
        fields: [
          { label: "Staff ID", value: pendingCreateValues.staff_code.trim() },
          {
            label: "Designation",
            value: pendingCreateValues.designation?.trim() || "—",
          },
        ],
      },
      {
        title: "Login & Account Settings",
        fields: [
          { label: "Login ID", value: pendingCreateValues.login_id.trim() },
          { label: "Role", value: "Staff" },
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
  }, [pendingCreateValues]);

  return (
    <AdminLayout
      title={isEdit ? "Edit Staff" : "Create Staff"}
      backTo="/admin/staff"
      subtitle={
        isEdit
          ? "Update staff profile and designation."
          : "Create a staff profile and login account."
      }
      breadcrumbs={[
        { label: "Dashboard", to: "/admin/dashboard" },
        { label: "Staff", to: "/admin/staff" },
        { label: isEdit ? "Edit" : "Create" },
      ]}
    >
      {initialLoading ? (
        <LoadingState message="Loading staff form..." />
      ) : loadError ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">
          <p>{loadError}</p>
          <Link
            to="/admin/staff"
            className="mt-3 inline-block font-semibold underline"
          >
            Back to Staff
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
            emailRequired
          />

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">
              Staff Details
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <FormInput
                id="staff_code"
                label="Staff ID"
                placeholder="STF-0001"
                required
                error={errors.staff_code?.message}
                {...register("staff_code")}
              />

              <FormInput
                id="designation"
                label="Designation"
                placeholder="e.g. Senior Mathematics Faculty (optional)"
                error={errors.designation?.message}
                {...register("designation")}
              />
            </div>
          </section>

          <LoginSettingsSection
            register={register}
            errors={errors}
            roleLabel="Staff"
            isEdit={isEdit}
            generatePassword={watchedGeneratePassword}
          />

          <div className="flex flex-wrap items-center justify-end gap-3">
            <Link
              to={isEdit && id ? `/admin/staff/${id}` : "/admin/staff"}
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
              disabled={isSubmitting}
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
        roleLabel="Staff"
        sections={reviewSections}
        submitting={confirmCreating}
        onBack={() => setPendingCreateValues(null)}
        onConfirm={handleConfirmCreate}
      />

      <ReviewChangesModal
        open={Boolean(pendingEditValues)}
        title="Confirm Staff Changes"
        changes={editChanges}
        loginIdChanged={Boolean(
          pendingEditValues &&
            originalStaff &&
            pendingEditValues.login_id.trim().toLowerCase() !==
              originalStaff.login_id.toLowerCase()
        )}
        submitting={confirmSavingEdit}
        onCancel={() => setPendingEditValues(null)}
        onConfirm={handleConfirmEdit}
      />

      <CredentialsModal
        open={Boolean(createdCredentials)}
        accountName={createdCredentials?.name ?? ""}
        roleLabel="Staff"
        credentials={createdCredentials?.credentials ?? null}
        onClose={() => {
          setCreatedCredentials(null);
          navigate("/admin/staff");
        }}
      />
    </AdminLayout>
  );
}
