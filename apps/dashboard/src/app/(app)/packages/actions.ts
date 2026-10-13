"use server";

import { BillingPeriod, PackageInput, type PackageView } from "@repo/contracts";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { GatewayError, staffApi } from "@/lib/gateway";
import { PACKAGE_ADMIN_ROLES, requireRole } from "@/lib/me";

export type PackageFormState = {
  error?: string;
  fieldErrors?: Record<string, string>;
};

const lines = (value: FormDataEntryValue | null) =>
  String(value ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

const rupiahNumber = (value: FormDataEntryValue | null) =>
  Number(String(value ?? "").replace(/\D/g, ""));

const readForm = (form: FormData) => ({
  code: String(form.get("code") ?? "")
    .trim()
    .toUpperCase(),
  name: String(form.get("name") ?? ""),
  description: String(form.get("description") ?? ""),
  duration: String(form.get("duration") ?? ""),
  schedule: String(form.get("schedule") ?? ""),
  benefits: lines(form.get("benefits")),
  included: lines(form.get("included")),
  excluded: lines(form.get("excluded")),
  active: form.get("active") === "on",
  sortOrder: Number(form.get("sortOrder") ?? 0) || 0,
  prices: BillingPeriod.options
    .filter((period) => form.get(`${period}.enabled`) === "on")
    .map((period) => ({
      period,
      price: rupiahNumber(form.get(`${period}.price`)),
      discountPercent: Number(form.get(`${period}.discount`) || 0),
    })),
});

export async function savePackage(
  packageId: string | null,
  _prev: PackageFormState,
  form: FormData,
): Promise<PackageFormState> {
  await requireRole(...PACKAGE_ADMIN_ROLES);
  const parsed = PackageInput.safeParse(readForm(form));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues)
      fieldErrors[String(issue.path[0] ?? "form")] ??= issue.message;
    return { error: "Periksa kembali isian yang ditandai.", fieldErrors };
  }
  try {
    await staffApi<PackageView>(
      packageId ? `/v1/packages/${packageId}` : "/v1/packages",
      {
        method: packageId ? "PUT" : "POST",
        body: parsed.data,
      },
    );
  } catch (error) {
    if (error instanceof GatewayError) {
      const fieldErrors: Record<string, string> = {};
      for (const e of error.problem?.errors ?? [])
        fieldErrors[e.path.split(".").at(1) ?? "form"] ??= e.message;
      if (error.code === "PACKAGE_CODE_TAKEN") fieldErrors.code = error.message;
      return { error: error.message, fieldErrors };
    }
    return { error: "Terjadi kesalahan, coba lagi." };
  }
  revalidatePath("/packages", "layout");
  redirect("/packages");
}

export async function deletePackage(
  packageId: string,
): Promise<PackageFormState> {
  await requireRole(...PACKAGE_ADMIN_ROLES);
  try {
    await staffApi(`/v1/packages/${packageId}`, { method: "DELETE" });
  } catch (error) {
    return {
      error:
        error instanceof GatewayError
          ? error.message
          : "Terjadi kesalahan, coba lagi.",
    };
  }
  revalidatePath("/packages", "layout");
  redirect("/packages");
}
