"use server";

import { ScheduleType } from "@repo/contracts";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError } from "@/config/http";
import { hubDateTimeToIso } from "@/lib/format";
import { getMe, requireRole, SCHEDULER_ROLES } from "@/lib/me";
import { memberScheduleTimezone } from "@/lib/schedules";
import { api } from "@/services";

export type ActionState = { error?: string; done?: boolean };

const failure = (error: unknown): ActionState => ({
  error:
    error instanceof ApiError ? error.message : "Terjadi kesalahan, coba lagi.",
});

export async function createSchedule(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireRole(...SCHEDULER_ROLES);
  const date = String(form.get("date") ?? "");
  const time = String(form.get("time") ?? "");
  const location = String(form.get("location") ?? "").trim();
  const type = ScheduleType.safeParse(form.get("type"));
  if (!type.success) return { error: "Pilih jenis jadwal." };
  if (!date || !time) return { error: "Isi tanggal dan jam." };
  if (location.length < 2) return { error: "Isi lokasi." };
  const profileId = String(form.get("profileId"));
  const officerUserId = String(form.get("officerUserId") ?? "");
  const notes = String(form.get("notes") ?? "").trim();
  try {
    const timezone = await memberScheduleTimezone(await getMe(), profileId);
    if (!timezone)
      return { error: "Zona waktu hub tidak ditemukan. Hubungi Admin Hub." };
    await api.member.v1.schedules.create({
      profileId,
      type: type.data,
      startsAt: hubDateTimeToIso(date, time, timezone),
      durationMinutes: Number(form.get("durationMinutes") ?? 60),
      location,
      ...(officerUserId ? { officerUserId } : {}),
      ...(notes ? { notes } : {}),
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
  await api.member.v1.schedules.update(scheduleId, { status });
  revalidatePath("/schedules", "layout");
}
