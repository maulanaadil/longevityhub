import { PROGRAM_WEEKS } from "@repo/contracts";
import { z } from "zod";

const topic = z
  .string()
  .trim()
  .min(3, "Tulis topik edukasi, minimal 3 karakter.")
  .max(200);
const focus = z
  .string()
  .trim()
  .min(3, "Tulis fokus latihan, minimal 3 karakter.")
  .max(200);
const notes = z.string().trim().max(1000).optional();
const day = z.string().min(1, "Isi tanggal sesi.");
const clock = z.string().min(1, "Isi jam sesi.");

/** One definition for the browser and for the server action, which is a public endpoint. */
export const CommunityFormFields = {
  educationTopic: topic,
  exerciseFocus: focus,
  date: day,
  time: clock,
  notes,
};

export const CreateCommunityForm = z.object({
  ...CommunityFormFields,
  hubId: z.uuid("Pilih Hub tempat sesi berlangsung."),
  location: z
    .string()
    .trim()
    .max(200)
    .refine((v) => v === "" || v.length >= 2, "Lokasi minimal 2 karakter.")
    .optional(),
  repeatWeeks: z.coerce.number().int().min(1).max(PROGRAM_WEEKS),
  profileId: z.uuid().optional().catch(undefined),
});
export type CreateCommunityForm = z.infer<typeof CreateCommunityForm>;

export const UpdateCommunityForm = z.object({
  ...CommunityFormFields,
  location: z.string().trim().min(2, "Isi lokasi sesi.").max(200),
});
export type UpdateCommunityForm = z.infer<typeof UpdateCommunityForm>;

/** RHF only registers the text controls; the date, hub and image travel with the FormData. */
export const CreateCommunityInputs = CreateCommunityForm.pick({
  educationTopic: true,
  exerciseFocus: true,
  time: true,
  notes: true,
});
export const UpdateCommunityInputs = UpdateCommunityForm.pick({
  educationTopic: true,
  exerciseFocus: true,
  location: true,
  time: true,
  notes: true,
});
