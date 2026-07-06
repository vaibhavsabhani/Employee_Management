import { z } from "zod";

export const holidaySchema = z.object({
  name: z.string().min(1, "Holiday name is required").max(100),
  date: z.string().min(1, "Date is required"),
  description: z
    .string()
    .max(300, "Description cannot exceed 300 characters")
    .optional(),
});

export type HolidayFormValues = z.infer<typeof holidaySchema>;
