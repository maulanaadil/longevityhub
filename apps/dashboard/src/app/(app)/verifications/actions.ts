"use server";

import type { ProfileView } from "@repo/contracts";
import { revalidatePath } from "next/cache";

import { GatewayError, staffApi } from "@/lib/gateway";

export type ActionState = { error?: string };

const failure = (error: unknown): ActionState => ({
  error: error instanceof GatewayError ? error.message : "Terjadi kesalahan, coba lagi.",
});

export async function verifyMember(profileId: string): Promise<ActionState> {
  try {
    await staffApi<ProfileView>(`/v1/registrations/${profileId}/verify`, { method: "POST", body: {} });
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/verifications", "layout");
  return {};
}

export async function rejectMember(profileId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  const reason = String(form.get("reason") ?? "").trim();
  if (reason.length < 5) return { error: "Alasan penolakan minimal 5 karakter." };
  try {
    await staffApi<ProfileView>(`/v1/registrations/${profileId}/reject`, { body: { reason } });
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/verifications", "layout");
  return {};
}
