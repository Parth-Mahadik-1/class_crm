import { z } from "zod";

const PHONE_REGEX = /^[+\d\s().\-]{7,25}$/;
const CODE_REGEX = /^[A-Za-z0-9._\-]{3,30}$/;
const LOGIN_REGEX = /^[A-Za-z0-9._\-@]{3,100}$/;

const optionalDateField = z
  .string()
  .optional()
  .or(z.literal(""))
  .refine((val) => {
    if (!val) return true;
    return /^\d{4}-\d{2}-\d{2}$/.test(val);
  }, "Date of birth must be YYYY-MM-DD.");

const optionalGenderField = z.enum(["", "male", "female", "other"]).default("");

const optionalEmailField = z
  .string()
  .trim()
  .optional()
  .or(z.literal(""))
  .refine((val) => !val || z.string().email().safeParse(val).success, {
    message: "Enter a valid email address.",
  });

const basePersonalAndLoginFields = {
  full_name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(120, "Full name must be 120 characters or fewer."),
  date_of_birth: optionalDateField,
  gender: optionalGenderField,
  contact_number: z
    .string()
    .trim()
    .refine(
      (val) => PHONE_REGEX.test(val),
      "Enter a valid contact number (7 to 25 characters)."
    ),
  address: z
    .string()
    .trim()
    .max(500, "Address must be 500 characters or fewer.")
    .optional()
    .or(z.literal("")),
  login_id: z
    .string()
    .trim()
    .min(3, "Login ID must be at least 3 characters.")
    .max(100, "Login ID must be 100 characters or fewer.")
    .refine(
      (val) => LOGIN_REGEX.test(val),
      "Login ID cannot contain spaces or invalid symbols."
    ),
  generate_password: z.boolean().default(true),
  password: z.string().optional().default(""),
  confirm_password: z.string().optional().default(""),
  is_active: z.boolean().default(true),
};

function validateCreatePassword(
  data: {
    generate_password: boolean;
    password?: string;
    confirm_password?: string;
  },
  ctx: z.RefinementCtx,
  isEdit: boolean
) {
  if (isEdit || data.generate_password) return;
  const pw = data.password ?? "";
  if (pw.length < 8 || pw.length > 128) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["password"],
      message: "Password must be between 8 and 128 characters.",
    });
  } else {
    if (!/[A-Z]/.test(pw)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["password"],
        message: "Include at least one uppercase letter.",
      });
    }
    if (!/[a-z]/.test(pw)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["password"],
        message: "Include at least one lowercase letter.",
      });
    }
    if (!/[0-9]/.test(pw)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["password"],
        message: "Include at least one number.",
      });
    }
  }

  if (data.confirm_password !== pw) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["confirm_password"],
      message: "Passwords do not match.",
    });
  }
}

export function buildStudentSchema(isEdit: boolean) {
  return z
    .object({
      ...basePersonalAndLoginFields,
      email: optionalEmailField,
      student_code: z
        .string()
        .trim()
        .min(3, "Student ID must be at least 3 characters.")
        .max(30, "Student ID must be 30 characters or fewer.")
        .refine(
          (val) => CODE_REGEX.test(val),
          "Student ID must use letters, numbers, ., _, or - only."
        ),
      standard_id: z.string().min(1, "Please select a standard."),
      batch_id: z.string().min(1, "Please select a batch."),
    })
    .superRefine((data, ctx) => validateCreatePassword(data, ctx, isEdit));
}

export type StudentFormValues = z.infer<ReturnType<typeof buildStudentSchema>>;

export function buildStaffSchema(isEdit: boolean) {
  return z
    .object({
      ...basePersonalAndLoginFields,
      email: z
        .string()
        .trim()
        .min(1, "Email address is required.")
        .email("Enter a valid email address."),
      staff_code: z
        .string()
        .trim()
        .min(3, "Staff ID must be at least 3 characters.")
        .max(30, "Staff ID must be 30 characters or fewer.")
        .refine(
          (val) => CODE_REGEX.test(val),
          "Staff ID must use letters, numbers, ., _, or - only."
        ),
      designation: z
        .string()
        .trim()
        .max(100, "Designation must be 100 characters or fewer.")
        .optional()
        .or(z.literal("")),
    })
    .superRefine((data, ctx) => validateCreatePassword(data, ctx, isEdit));
}

export type StaffFormValues = z.infer<ReturnType<typeof buildStaffSchema>>;
