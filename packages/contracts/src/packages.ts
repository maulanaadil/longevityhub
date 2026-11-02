import { z } from "zod";
import { BillingPeriod } from "./enums";

const Lines = z.array(z.string().trim().min(1).max(300)).max(30);

export const PackagePriceInput = z.object({
  period: BillingPeriod,
  price: z.number().int().min(0).max(1_000_000_000),
  discountPercent: z.number().int().min(0).max(100).default(0),
});
export type PackagePriceInput = z.input<typeof PackagePriceInput>;

/** SOP Registrasi langkah 6: manfaat, durasi, jadwal, biaya, komponen termasuk/tidak termasuk. */
export const PackageInput = z.object({
  code: z
    .string()
    .trim()
    .regex(
      /^[A-Z0-9-]{2,30}$/,
      "Kode 2–30 karakter: huruf besar, angka, atau tanda hubung",
    ),
  name: z.string().trim().min(3).max(120),
  description: z.string().trim().max(2000).default(""),
  duration: z.string().trim().min(1).max(120),
  schedule: z.string().trim().max(500).default(""),
  benefits: Lines.min(1),
  included: Lines.default([]),
  excluded: Lines.default([]),
  active: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(999).default(0),
  prices: z
    .array(PackagePriceInput)
    .min(1, "Isi minimal satu harga (bulanan atau tahunan)")
    .max(BillingPeriod.options.length)
    .refine(
      (p) => new Set(p.map((x) => x.period)).size === p.length,
      "Periode harga tidak boleh ganda",
    ),
});
export type PackageInput = z.input<typeof PackageInput>;

export const PackagePriceView = z.object({
  period: BillingPeriod,
  price: z.number().int(),
  discountPercent: z.number().int(),
  finalPrice: z.number().int(),
});
export type PackagePriceView = z.infer<typeof PackagePriceView>;

export const PackageView = z.object({
  packageId: z.uuid(),
  code: z.string(),
  name: z.string(),
  description: z.string(),
  duration: z.string(),
  schedule: z.string(),
  benefits: z.array(z.string()),
  included: z.array(z.string()),
  excluded: z.array(z.string()),
  active: z.boolean(),
  sortOrder: z.number().int(),
  prices: z.array(PackagePriceView),
  updatedAt: z.string(),
});
export type PackageView = z.infer<typeof PackageView>;

export const PackageListQuery = z.object({
  includeInactive: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
});
export type PackageListQuery = z.input<typeof PackageListQuery>;

export const PackageListResponse = z.object({ items: z.array(PackageView) });
export type PackageListResponse = z.infer<typeof PackageListResponse>;

export const finalPrice = (price: number, discountPercent: number) =>
  Math.round((price * (100 - discountPercent)) / 100);
