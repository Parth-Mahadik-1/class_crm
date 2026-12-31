import {
  forwardRef,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";

interface BaseFieldProps {
  label: string;
  id: string;
  error?: string;
  hint?: string;
  required?: boolean;
}

export interface FormInputProps
  extends BaseFieldProps,
    Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {}

export const FormInput = forwardRef<HTMLInputElement, FormInputProps>(
  function FormInput(
    { label, id, error, hint, required, className = "", ...props },
    ref
  ) {
    return (
      <div>
        <label
          htmlFor={id}
          className="block text-sm font-medium text-[#2B010B]"
        >
          {label}
          {required && <span className="ml-0.5 text-[#D4193C]">*</span>}
        </label>
        <input
          ref={ref}
          id={id}
          aria-invalid={Boolean(error)}
          className={`mt-1.5 block min-h-[44px] w-full rounded-xl border bg-white px-3.5 py-2 text-sm text-[#2B010B] placeholder-[#857074] focus:outline-none focus:ring-2 ${
            error
              ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
              : "border-[#E5DDD8] focus:border-[#8F001A] focus:ring-[#FF6B7A]/25"
          } disabled:cursor-not-allowed disabled:bg-[#FAF8F5] ${className}`}
          {...props}
        />
        {hint && !error && (
          <p className="mt-1 text-xs text-[#857074]">{hint}</p>
        )}
        {error && <p className="mt-1 text-xs text-rose-700">{error}</p>}
      </div>
    );
  }
);

export interface SelectOption {
  value: string;
  label: string;
}

export interface FormSelectProps
  extends BaseFieldProps,
    Omit<SelectHTMLAttributes<HTMLSelectElement>, "id"> {
  options: SelectOption[];
  placeholder?: string;
}

export const FormSelect = forwardRef<HTMLSelectElement, FormSelectProps>(
  function FormSelect(
    {
      label,
      id,
      options,
      placeholder,
      error,
      hint,
      required,
      className = "",
      ...props
    },
    ref
  ) {
    return (
      <div>
        <label
          htmlFor={id}
          className="block text-sm font-medium text-[#2B010B]"
        >
          {label}
          {required && <span className="ml-0.5 text-[#D4193C]">*</span>}
        </label>
        <select
          ref={ref}
          id={id}
          aria-invalid={Boolean(error)}
          className={`mt-1.5 block min-h-[44px] w-full rounded-xl border bg-white px-3.5 py-2 text-sm text-[#2B010B] focus:outline-none focus:ring-2 ${
            error
              ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
              : "border-[#E5DDD8] focus:border-[#8F001A] focus:ring-[#FF6B7A]/25"
          } disabled:cursor-not-allowed disabled:bg-[#FAF8F5] ${className}`}
          {...props}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        {hint && !error && (
          <p className="mt-1 text-xs text-[#857074]">{hint}</p>
        )}
        {error && <p className="mt-1 text-xs text-rose-700">{error}</p>}
      </div>
    );
  }
);

export interface FormTextareaProps
  extends BaseFieldProps,
    Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id"> {}

export const FormTextarea = forwardRef<HTMLTextAreaElement, FormTextareaProps>(
  function FormTextarea(
    { label, id, error, hint, required, className = "", rows = 3, ...props },
    ref
  ) {
    return (
      <div>
        <label
          htmlFor={id}
          className="block text-sm font-medium text-[#2B010B]"
        >
          {label}
          {required && <span className="ml-0.5 text-[#D4193C]">*</span>}
        </label>
        <textarea
          ref={ref}
          id={id}
          rows={rows}
          aria-invalid={Boolean(error)}
          className={`mt-1.5 block min-h-[44px] w-full rounded-xl border bg-white px-3.5 py-2 text-sm text-[#2B010B] placeholder-[#857074] focus:outline-none focus:ring-2 ${
            error
              ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
              : "border-[#E5DDD8] focus:border-[#8F001A] focus:ring-[#FF6B7A]/25"
          } disabled:cursor-not-allowed disabled:bg-[#FAF8F5] ${className}`}
          {...props}
        />
        {hint && !error && (
          <p className="mt-1 text-xs text-[#857074]">{hint}</p>
        )}
        {error && <p className="mt-1 text-xs text-rose-700">{error}</p>}
      </div>
    );
  }
);
