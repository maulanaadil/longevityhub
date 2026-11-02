"use server";

import type { ScheduleView } from "@repo/contracts";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { hubDateTimeToIso } from "@/lib/format";
import { GatewayError, staffApi } from "@/lib/gateway";
import { requireRole, SCHEDULER_ROLES } from "@/lib/me";

export type ActionState = { error?: string; done?: boolean };

const failure = (error: unknown): ActionState => ({
  error:
    error instanceof GatewayError
      ? error.message
      : "Terjadi kesalahan, coba lagi.",
});

export async function createSchedule(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireRole(...SCHEDULER_ROLES);
  const date = String(form.get("date") ?? "");
  const time = String(form.get("time") ?? "");
  const location = String(form.get("location") ?? "").trim();
  if (!date || !time) return { error: "Isi tanggal dan jam." };
  if (location.length < 2) return { error: "Isi lokasi." };
  const officerUserId = String(form.get("officerUserId") ?? "");
  const notes = String(form.get("notes") ?? "").trim();
  try {
    await staffApi<ScheduleView>("/v1/schedules", {
      body: {
        profileId: String(form.get("profileId")),
        type: String(form.get("type")),
        startsAt: hubDateTimeToIso(
          date,
          time,
          String(form.get("timezone") ?? "Asia/Jakarta"),
        ),
        durationMinutes: Number(form.get("durationMinutes") ?? 60),
        location,
        ...(officerUserId ? { officerUserId } : {}),
        ...(notes ? { notes } : {}),
      },
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/schedules", "layout");
  revalidatePath("/verifications", "layout");
  if (form.get("stay")) return { done: true };
  redirect("/schedules");
}

export async function setScheduleStatus(
  scheduleId: string,
  status: "SELESAI" | "DIBATALKAN",
): Promise<void> {
  await requireRole(...SCHEDULER_ROLES);
  await staffApi<ScheduleView>(`/v1/schedules/${scheduleId}`, {
    method: "PATCH",
    body: { status },
  });
  revalidatePath("/schedules", "layout");
}
