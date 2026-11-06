"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  COMMUNITY_IMAGE_MAX_BYTES,
  type CommunityEventView,
} from "@repo/contracts";
import {
  Banner,
  Button,
  ControlledInput,
  ControlledTextarea,
  FormActions,
  ImageField,
} from "@repo/ui/web";
import Link from "next/link";
import { useActionState, useTransition, type FormEvent } from "react";
import { useForm, type Resolver } from "react-hook-form";

import { DatePicker } from "@/components/date-picker";
import { formatLongDay } from "@/lib/calendar";
import { zoneLabel } from "@/lib/format";

import { updateCommunityEvent, type ActionState } from "../actions";
import { UpdateCommunityInputs } from "../schema";

type Inputs = {
  educationTopic: string;
  exerciseFocus: string;
  location: string;
  time: string;
  notes?: string;
};

const IMAGE_TYPES = ["image/jpeg", "image/png"] as const;

export function EditForm({
  event,
  timezone,
  day,
  time,
  weekStart,
  weekEnd,
  today,
}: {
  event: CommunityEventView;
  timezone: string;
  day: string;
  time: string;
  weekStart: string;
  weekEnd: string;
  today: string;
}) {
  const [state, formAction] = useActionState<ActionState, FormData>(
    updateCommunityEvent.bind(null, event.eventId),
    {},
  );
  const [submitting, startTransition] = useTransition();

  const { control, handleSubmit } = useForm<Inputs>({
    resolver: zodResolver(UpdateCommunityInputs) as Resolver<Inputs>,
    mode: "onTouched",
    defaultValues: {
      educationTopic: event.educationTopic,
      exerciseFocus: event.exerciseFocus,
      location: event.location,
      time,
      notes: event.notes ?? "",
    },
  });

  const submit = (e: FormEvent<HTMLFormElement>) => {
    const fields = e.currentTarget;
    void handleSubmit(() =>
      startTransition(() => formAction(new FormData(fields))),
    )(e);
  };

  return (
    <form
      action={formAction}
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-6"
    >
      <div className="grid gap-5 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label htmlFor="community-date" className="text-md font-medium">
            Tanggal
          </label>
          <DatePicker
            id="community-date"
            name="date"
            defaultValue={day}
            min={weekStart > today ? weekStart : today}
            today={today}
          />
          <p className="text-sm text-muted">
            Bisa dipindahkan sampai {formatLongDay(weekEnd)}. Untuk minggu lain,
            buat sesi baru.
          </p>
        </div>
        <ControlledInput
          control={control}
          name="time"
          type="time"
          label={`Jam (${zoneLabel(timezone)})`}
        />

        <div className="md:col-span-2">
          <ControlledInput
            control={control}
            name="educationTopic"
            label="Topik edukasi"
          />
        </div>
        <div className="md:col-span-2">
          <ControlledInput
            control={control}
            name="exerciseFocus"
            label="Fokus latihan bersama"
          />
        </div>
        <div className="md:col-span-2">
          <ControlledInput
            control={control}
            name="location"
            label="Lokasi"
          />
        </div>
        <div className="md:col-span-2">
          <ControlledTextarea
            control={control}
            name="notes"
            label="Catatan untuk member (opsional)"
            placeholder="Contoh: bawa matras dan botol minum"
          />
        </div>
        <div className="md:col-span-2">
          <ImageField
            name="image"
            label="Gambar sesi (opsional)"
            accept={IMAGE_TYPES}
            maxBytes={COMMUNITY_IMAGE_MAX_BYTES}
            currentUrl={event.imageUrl}
            hint="JPG atau PNG, maksimal 5 MB. Gambar ini tampil di aplikasi member."
            typeError="Gambar harus berformat JPG atau PNG."
            sizeError="Gambar maksimal 5 MB. Pilih berkas yang lebih kecil."
          />
        </div>
      </div>

      {state.error && <Banner kind="error">{state.error}</Banner>}
      {event.participantCount > 0 && (
        <Banner kind="info" className="bg-brand-tint/40 text-ink">
          {event.participantCount} member terdaftar akan menerima notifikasi
          perubahan.
        </Banner>
      )}
      <FormActions>
        <Button type="submit" disabled={submitting}>
          {submitting ? "Menyimpan…" : "Simpan perubahan"}
        </Button>
        <Link
          href="/community"
          className="inline-flex h-11 items-center rounded-full border border-field bg-white px-5 text-md font-semibold text-ink hover:bg-fill"
        >
          Batal
        </Link>
      </FormActions>
    </form>
  );
}
