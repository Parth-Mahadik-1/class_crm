import {
  Controller,
  type Control,
  type FieldErrors,
  type FieldValues,
  type Path,
  type UseFormRegister,
} from "react-hook-form";
import { DateOfBirthPicker } from "./DateOfBirthPicker";
import { FormInput, FormSelect, FormTextarea } from "./FormFields";

interface PersonalInfoFieldsProps<T extends FieldValues> {
  register: UseFormRegister<T>;
  control: Control<T>;
  errors: FieldErrors<T>;
  emailRequired?: boolean;
}

export function PersonalInfoSection<T extends FieldValues>({
  register,
  control,
  errors,
  emailRequired = false,
}: PersonalInfoFieldsProps<T>) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-base font-semibold text-slate-900">
        Personal Information
      </h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <FormInput
            id="full_name"
            label="Full Name"
            placeholder="Enter full name"
            required
            error={errors.full_name?.message as string | undefined}
            {...register("full_name" as Path<T>)}
          />
        </div>

        <Controller
          name={"date_of_birth" as Path<T>}
          control={control}
          render={({ field }) => (
            <DateOfBirthPicker
              id="date_of_birth"
              label="Date of Birth"
              value={(field.value as string) ?? ""}
              onChange={field.onChange}
              error={errors.date_of_birth?.message as string | undefined}
            />
          )}
        />

        <FormSelect
          id="gender"
          label="Gender"
          placeholder="Select gender (optional)"
          options={[
            { value: "male", label: "Male" },
            { value: "female", label: "Female" },
            { value: "other", label: "Other" },
          ]}
          error={errors.gender?.message as string | undefined}
          {...register("gender" as Path<T>)}
        />

        <FormInput
          id="contact_number"
          label="Contact Number"
          placeholder="e.g. 9876543210"
          required
          error={errors.contact_number?.message as string | undefined}
          {...register("contact_number" as Path<T>)}
        />

        <FormInput
          id="email"
          label="Email"
          type="email"
          placeholder="name@example.com"
          required={emailRequired}
          error={errors.email?.message as string | undefined}
          {...register("email" as Path<T>)}
        />

        <div className="sm:col-span-2">
          <FormTextarea
            id="address"
            label="Address"
            placeholder="Street, city, pin code (optional)"
            rows={2}
            error={errors.address?.message as string | undefined}
            {...register("address" as Path<T>)}
          />
        </div>
      </div>
    </section>
  );
}

interface LoginSettingsSectionProps<T extends FieldValues> {
  register: UseFormRegister<T>;
  errors: FieldErrors<T>;
  roleLabel: "Student" | "Staff";
  isEdit: boolean;
  generatePassword: boolean;
}

export function LoginSettingsSection<T extends FieldValues>({
  register,
  errors,
  roleLabel,
  isEdit,
  generatePassword,
}: LoginSettingsSectionProps<T>) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-base font-semibold text-slate-900">
        Login & Account Settings
      </h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <FormInput
          id="login_id"
          label="Login ID"
          placeholder="Auto-generated (editable)"
          required
          hint="Case-insensitive unique ID used to sign in."
          error={errors.login_id?.message as string | undefined}
          {...register("login_id" as Path<T>)}
        />

        <div className="flex flex-col justify-center rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
          <span className="text-xs font-medium text-slate-500">Role</span>
          <span className="mt-0.5 text-sm font-semibold text-slate-900">
            {roleLabel} (fixed)
          </span>
        </div>

        {!isEdit ? (
          <div className="space-y-4 sm:col-span-2">
            <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                {...register("generate_password" as Path<T>)}
              />
              <span>
                Auto-generate secure temporary password (recommended)
              </span>
            </label>

            {!generatePassword && (
              <div className="grid gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
                <FormInput
                  id="password"
                  label="Temporary Password"
                  type="password"
                  required
                  hint="Minimum 8 characters with uppercase, lowercase, and a number."
                  error={errors.password?.message as string | undefined}
                  {...register("password" as Path<T>)}
                />
                <FormInput
                  id="confirm_password"
                  label="Confirm Password"
                  type="password"
                  required
                  error={errors.confirm_password?.message as string | undefined}
                  {...register("confirm_password" as Path<T>)}
                />
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 sm:col-span-2">
            Editing profile details does not create a new account or modify the
            existing password.
          </div>
        )}

        <div className="sm:col-span-2">
          <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              {...register("is_active" as Path<T>)}
            />
            <span>Active account (can sign in)</span>
          </label>
        </div>
      </div>
    </section>
  );
}
