"use server";

import type { ProfileView, ScheduleView } from "@repo/contracts";
import { revalidatePath } from "next/cache";

import { hubDateTimeToIso } from "@/lib/format";
import { GatewayError, staffApi } from "@/lib/gateway";

export type ActionState = { error?: string };

const failure = (error: unknown): ActionState => ({
  error:
    error instanceof GatewayError
      ? error.message
      : "Terjadi kesalahan, coba lagi.",
});

export async function verifyMember(
  profileId: string,
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const schedule = form.get("scheduleLater") !== "on";
  const doctor = String(form.get("officerUserId") ?? "");
  const date = String(form.get("date") ?? "");
  const time = String(form.get("time") ?? "");
  const location = String(form.get("location") ?? "").trim();
  if (schedule && !doctor)
    return { error: "Pilih dokter untuk skrining awal." };
  if (schedule && (!date || !time))
    return { error: "Isi tanggal dan jam skrining." };
  if (schedule && location.length < 2) return { error: "Isi lokasi skrining." };
  try {
    await staffApi<ProfileView>(`/v1/registrations/${profileId}/verify`, {
      method: "POST",
      body: {
        motivationNote: String(form.get("motivationNote") ?? "").trim(),
        nik: String(form.get("nik") ?? "").trim(),
        identityMatches: form.get("identityMatches") === "on",
      },
    });
  } catch (error) {
    return failure(error);
  }
  if (schedule) {
    try {
      await staffApi<ScheduleView>("/v1/schedules", {
        body: {
          profileId,
          type: "SKRINING",
          startsAt: hubDateTimeToIso(
            date,
            time,
            String(form.get("timezone") ?? "Asia/Jakarta"),
          ),
          durationMinutes: 60,
          location,
          officerUserId: doctor,
        },
      });
    } catch (error) {
      // Verify is idempotent, so the form stays open and a resend only retries the schedule.
      return {
        error: `Member sudah terverifikasi, tetapi jadwal skrining belum tersimpan: ${failure(error).error} Perbaiki jadwal lalu kirim lagi, atau centang "Atur jadwal nanti".`,
      };
    }
    revalidatePath("/schedules", "layout");
  }
  revalidatePath("/verifications", "layout");
  return {};
}

export async function rejectMember(
  profileId: string,
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const reason = String(form.get("reason") ?? "").trim();
  if (reason.length < 5)
    return { error: "Alasan penolakan minimal 5 karakter." };
  try {
    await staffApi<ProfileView>(`/v1/registrations/${profileId}/reject`, {
      body: { reason },
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/verifications", "layout");
  return {};
}

export async function startProgram(
  programId: string,
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const startDate = String(form.get("startDate") ?? "");
  const seriesId = String(form.get("seriesId") ?? "");
  if (!startDate) return { error: "Pilih tanggal mulai program." };
  try {
    await staffApi(`/v1/programs/${programId}/implementation`, {
      body: { startDate, ...(seriesId ? { seriesId } : {}) },
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/verifications", "layout");
  return {};
}
