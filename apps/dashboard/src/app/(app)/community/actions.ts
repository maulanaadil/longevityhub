"use server";

import {
  COMMUNITY_IMAGE_MAX_BYTES,
  type UpdateCommunityEventRequest,
} from "@repo/contracts";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { ApiError } from "@/config/http";
import { hubDateTimeToIso } from "@/lib/format";
import { requireRole, SCHEDULER_ROLES } from "@/lib/me";
import { sendToStorage } from "@/lib/upload";
import { api } from "@/services";

import { CreateCommunityForm, UpdateCommunityForm } from "./schema";

export type ActionState = { error?: string };

const IMAGE_TYPES = ["image/jpeg", "image/png"] as const;

const failure = (error: unknown): ActionState => ({
  error:
    error instanceof ApiError ? error.message : "Terjadi kesalahan, coba lagi.",
});

/** The first zod message is enough here: the browser already shows errors field by field. */
const invalid = (error: z.ZodError): ActionState => ({
  error: error.issues[0]?.message ?? "Periksa kembali isian sesi.",
});

type ImageOutcome = { imageId?: string | null; error?: string };

const imageFrom = async (
  form: FormData,
  hubId: string,
  removable: boolean,
): Promise<ImageOutcome> => {
  if (removable && form.get("removeImage") === "on") return { imageId: null };
  const file = form.get("image");
  if (!(file instanceof File) || file.size === 0) return {};
  if (!IMAGE_TYPES.includes(file.type as (typeof IMAGE_TYPES)[number]))
    return { error: "Gambar harus berformat JPG atau PNG." };
  if (file.size > COMMUNITY_IMAGE_MAX_BYTES)
    return { error: "Gambar maksimal 5 MB. Pilih berkas yang lebih kecil." };
  const target = await sendToStorage(file, (sizeBytes) =>
    api.member.v1.community.imageUploadUrl({
      hubId,
      contentType: file.type as (typeof IMAGE_TYPES)[number],
      sizeBytes,
    }),
  );
  return { imageId: target.imageId };
};

export async function createCommunityEvent(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireRole(...SCHEDULER_ROLES);
  const parsed = CreateCommunityForm.safeParse(Object.fromEntries(form));
  if (!parsed.success) return invalid(parsed.error);
  const { hubId, date, time, location, notes, profileId, ...session } =
    parsed.data;

  try {
    const hub = (await api.identity.v1.hubs.list()).items.find(
      (h) => h.id === hubId,
    );
    if (!hub) return { error: "Hub tidak ditemukan." };
    const image = await imageFrom(form, hubId, false);
    if (image.error) return { error: image.error };
    await api.member.v1.community.create({
      ...session,
      hubId,
      startsAt: hubDateTimeToIso(date, time, hub.timezone),
      ...(location ? { location } : {}),
      ...(notes ? { notes } : {}),
      ...(image.imageId ? { imageId: image.imageId } : {}),
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/community", "layout");
  revalidatePath("/verifications", "layout");
  redirect(profileId ? `/verifications/${profileId}` : "/community");
}

export async function updateCommunityEvent(
  eventId: string,
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireRole(...SCHEDULER_ROLES);
  const parsed = UpdateCommunityForm.safeParse(Object.fromEntries(form));
  if (!parsed.success) return invalid(parsed.error);
  const { date, time, location, educationTopic, exerciseFocus } = parsed.data;
  const notes = parsed.data.notes || null;

  let changed = false;
  try {
    const event = await api.member.v1.community.get(eventId);
    const hub = (await api.identity.v1.hubs.list()).items.find(
      (h) => h.id === event.hubId,
    );
    if (!hub) return { error: "Hub tidak ditemukan." };
    const startsAt = hubDateTimeToIso(date, time, hub.timezone);
    const image = await imageFrom(form, event.hubId, true);
    if (image.error) return { error: image.error };
    const removing = image.imageId === null && !!event.imageUrl;
    changed =
      new Date(startsAt).getTime() !== new Date(event.startsAt).getTime() ||
      educationTopic !== event.educationTopic ||
      exerciseFocus !== event.exerciseFocus ||
      location !== event.location ||
      notes !== event.notes ||
      typeof image.imageId === "string" ||
      removing;
    if (changed) {
      const body: UpdateCommunityEventRequest = {
        startsAt,
        educationTopic,
        exerciseFocus,
        location,
        notes,
        ...(typeof image.imageId === "string"
          ? { imageId: image.imageId }
          : removing
            ? { imageId: null }
            : {}),
      };
      await api.member.v1.community.update(eventId, body);
    }
  } catch (error) {
    return failure(error);
  }
  if (!changed) redirect(`/community/${eventId}?unchanged=1`);
  revalidatePath("/community", "layout");
  revalidatePath("/verifications", "layout");
  redirect(`/community/${eventId}?saved=1`);
}
