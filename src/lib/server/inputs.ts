import { z } from "zod";
export const Name = z.string().trim().min(2).max(80);
/** Indian mobile number; stored as 10 digits. */
export const Phone = z
  .string()
  .transform((s) => s.replace(/\D/g, "").replace(/^(?:91|0)(?=\d{10}$)/, ""))
  .refine((s) => /^[6-9]\d{9}$/.test(s));
export const Pin = z.string().regex(/^\d{6}$/);
export const Uuid = z.string().uuid();
