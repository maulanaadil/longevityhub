"use server";

import type { ProfileView } from "@repo/contracts";
import { revalidatePath } from "next/cache";

import { ApiError } from "@/config/http";
import { hubDateTimeToIso } from "@/lib/format";
import { api } from "@/services";

export type ActionState = { error?: string };

const failure = (error: unknown): ActionState => ({
  error:
    error instanceof ApiError ? error.message : "Terjadi kesalahan, coba lagi.",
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
  const identityMatches = form.get("identityMatches") === "on";
  if (!identityMatches)
    return { error: "Pastikan nama dan tanggal lahir sesuai KTP." };
  if (schedule && !doctor)
    return { error: "Pilih dokter untuk skrining awal." };
  if (schedule && (!date || !time))
    return { error: "Isi tanggal dan jam skrining." };
  if (schedule && location.length < 2) return { error: "Isi lokasi skrining." };
  let profile: ProfileView;
  try {
    profile = await api.member.v1.verification.verify(profileId, {
      motivationNote: String(form.get("motivationNote") ?? "").trim(),
      nik: String(form.get("nik") ?? "").trim(),
      identityMatches,
    });
  } catch (error) {
    return failure(error);
  }
  if (schedule) {
    try {
      await api.member.v1.schedules.create({
        profileId,
        type: "SKRINING",
        startsAt: hubDateTimeToIso(date, time, profile.hubTimezone),
        durationMinutes: 60,
        location,
        officerUserId: doctor,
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
    await api.member.v1.verification.reject(profileId, { reason });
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
  if (!startDate) return { error: "Pilih tanggal mulai program." };
  try {
    await api.member.v1.program.scheduleImplementation(programId, {
      startDate,
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/verifications", "layout");
  return {};
}
