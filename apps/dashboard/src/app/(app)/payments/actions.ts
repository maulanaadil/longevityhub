"use server";

import type { StaffInvoiceView } from "@repo/contracts";
import { revalidatePath } from "next/cache";

import { GatewayError, staffApi } from "@/lib/gateway";
import { requireRole, VERIFIER_ROLES } from "@/lib/me";

export type ActionState = { error?: string };

const failure = (error: unknown): ActionState => ({
  error:
    error instanceof GatewayError
      ? error.message
      : "Terjadi kesalahan, coba lagi.",
});

export async function verifyPayment(invoiceId: string): Promise<ActionState> {
  await requireRole(...VERIFIER_ROLES);
  try {
    await staffApi<StaffInvoiceView>(`/v1/invoices/${invoiceId}/verify`, {
      method: "POST",
      body: {},
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/payments", "layout");
  return {};
}

export async function rejectProof(
  invoiceId: string,
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireRole(...VERIFIER_ROLES);
  const reason = String(form.get("reason") ?? "").trim();
  if (reason.length < 5)
    return { error: "Alasan penolakan minimal 5 karakter." };
  try {
    await staffApi<StaffInvoiceView>(`/v1/invoices/${invoiceId}/reject-proof`, {
      body: { reason },
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/payments", "layout");
  return {};
}
