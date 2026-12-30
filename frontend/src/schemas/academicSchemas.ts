import { z } from "zod";

export const createStandardSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Standard name is required.")
    .max(100, "Standard name must be 100 characters or fewer."),
  is_active: z.boolean().default(true),
});

export type CreateStandardFormValues = z.infer<typeof createStandardSchema>;

export const createBatchSchema = z.object({
  standard_id: z.string().min(1, "Please select a standard."),
  name: z
    .string()
    .trim()
    .min(1, "Batch name is required.")
    .max(100, "Batch name must be 100 characters or fewer."),
  is_active: z.boolean().default(true),
});

export type CreateBatchFormValues = z.infer<typeof createBatchSchema>;
