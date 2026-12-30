import { z } from "zod";

export const loginSchema = z.object({
  login_id: z
    .string()
    .trim()
    .min(1, "Login ID is required.")
    .max(100, "Login ID is too long.")
    .refine((val) => !/\s/.test(val), "Login ID cannot contain spaces."),
  password: z
    .string()
    .min(1, "Password is required.")
    .max(128, "Password is too long."),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const changePasswordSchema = z
  .object({
    current_password: z
      .string()
      .min(1, "Current password is required.")
      .max(128, "Password is too long."),
    new_password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(128, "Password must be 128 characters or fewer.")
      .refine((val) => /[A-Z]/.test(val), "Include at least one uppercase letter.")
      .refine((val) => /[a-z]/.test(val), "Include at least one lowercase letter.")
      .refine((val) => /[0-9]/.test(val), "Include at least one number."),
    confirm_password: z.string().min(1, "Please confirm your new password."),
  })
  .refine((data) => data.new_password !== data.current_password, {
    message: "New password must be different from your current password.",
    path: ["new_password"],
  })
  .refine((data) => data.new_password === data.confirm_password, {
    message: "Passwords do not match.",
    path: ["confirm_password"],
  });

export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;

export const changeLoginIdSchema = z.object({
  login_id: z
    .string()
    .trim()
    .min(3, "Login ID must be at least 3 characters.")
    .max(100, "Login ID must be 100 characters or fewer.")
    .refine((val) => !/\s/.test(val), "Login ID cannot contain spaces."),
  current_password: z
    .string()
    .min(1, "Current password is required.")
    .max(128, "Password is too long."),
});

export type ChangeLoginIdFormValues = z.infer<typeof changeLoginIdSchema>;
