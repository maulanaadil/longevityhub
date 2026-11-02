"use server";

import { revalidatePath } from "next/cache";

import { ApiError } from "@/config/http";
import { requireRole, VERIFIER_ROLES } from "@/lib/me";
import { api } from "@/services";

export type ActionState = { error?: string };

const failure = (error: unknown): ActionState => ({
  error:
    error instanceof ApiError ? error.message : "Terjadi kesalahan, coba lagi.",
});

export async function verifyPayment(invoiceId: string): Promise<ActionState> {
  await requireRole(...VERIFIER_ROLES);
  try {
    await api.member.v1.invoices.verify(invoiceId);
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
    await api.member.v1.invoices.rejectProof(invoiceId, { reason });
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/payments", "layout");
  return {};
}
