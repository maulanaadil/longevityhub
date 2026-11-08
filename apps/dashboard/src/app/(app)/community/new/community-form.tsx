"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  COMMUNITY_IMAGE_MAX_BYTES,
  PROGRAM_WEEKS,
  type HubTimezone,
} from "@repo/contracts";
import {
  Banner,
  Button,
  ControlledInput,
  ControlledTextarea,
  FormActions,
  ImageField,
  Input,
  Select,
} from "@repo/ui/web";
import { useActionState, useState, useTransition, type FormEvent } from "react";
import { useForm, type Resolver } from "react-hook-form";

import { DatePicker } from "@/components/date-picker";
import { zoneLabel } from "@/lib/format";

import { createCommunityEvent, type ActionState } from "../actions";
import { CreateCommunityInputs } from "../schema";

type Inputs = {
  educationTopic: string;
  exerciseFocus: string;
  time: string;
  notes?: string;
};

export type HubOption = {
  id: string;
  name: string;
  timezone: HubTimezone;
  today: string;
  defaultDate: string;
};

const IMAGE_TYPES = ["image/jpeg", "image/png"] as const;

export function CommunityForm({
  hubs,
  fixedHubId,
  profileId,
}: {
  hubs: readonly [HubOption, ...HubOption[]];
  fixedHubId: string | null;
  profileId: string | null;
}) {
  const [state, formAction] = useActionState<ActionState, FormData>(
    createCommunityEvent,
    {},
  );
  const [submitting, startTransition] = useTransition();
  const [firstHub] = hubs;
  const [hubId, setHubId] = useState(fixedHubId ?? firstHub?.id ?? "");
  const [weeks, setWeeks] = useState(PROGRAM_WEEKS);
  const hub = hubs.find((h) => h.id === hubId) ?? firstHub;

  const { control, handleSubmit } = useForm<Inputs>({
    resolver: zodResolver(CreateCommunityInputs) as Resolver<Inputs>,
    mode: "onTouched",
    defaultValues: {
      educationTopic: "",
      exerciseFocus: "",
      time: "09:00",
      notes: "",
    },
  });

  /** The server action stays the form's action, so the page still works without JavaScript. */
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
      {profileId && <input type="hidden" name="profileId" value={profileId} />}
      <div className="grid gap-5 md:grid-cols-2">
        {fixedHubId ? (
          <input type="hidden" name="hubId" value={fixedHubId} />
        ) : (
          <div className="md:col-span-2">
            <Select
              name="hubId"
              label="Hub"
              value={hubId}
              onChange={(e) => setHubId(e.target.value)}
              options={hubs.map((h) => ({ value: h.id, label: h.name }))}
            />
          </div>
        )}

        <div className="flex flex-col gap-2">
          <label htmlFor="community-date" className="text-md font-medium">
            Tanggal sesi pertama
          </label>
          <DatePicker
            key={hub.id}
            id="community-date"
            name="date"
            defaultValue={hub.defaultDate}
            min={hub.today}
            today={hub.today}
          />
        </div>
        <ControlledInput
          control={control}
          name="time"
          type="time"
          label={`Jam (${zoneLabel(hub.timezone)})`}
        />

        <div className="md:col-span-2">
          <Select
            name="repeatWeeks"
            label="Ulangi tiap minggu"
            value={weeks}
            onChange={(e) => setWeeks(Number(e.target.value))}
            hint={
              weeks === 1
                ? "Hanya satu sesi."
                : `Satu sesi per minggu pada hari dan jam yang sama, ${weeks} sesi total.`
            }
            options={Array.from({ length: PROGRAM_WEEKS }, (_, i) => i + 1).map(
              (n) => ({ value: String(n), label: `${n} minggu` }),
            )}
          />
        </div>

        <div className="md:col-span-2">
          <ControlledInput
            control={control}
            name="educationTopic"
            label="Topik edukasi"
            placeholder="Contoh: Pola makan seimbang"
          />
        </div>
        <div className="md:col-span-2">
          <ControlledInput
            control={control}
            name="exerciseFocus"
            label="Fokus latihan bersama"
            placeholder="Contoh: Senam kelompok dan peregangan"
          />
        </div>
        <div className="md:col-span-2">
          <Input
            name="location"
            label="Lokasi (opsional)"
            maxLength={200}
            placeholder={hub.name}
            hint="Kosongkan bila sesi berlangsung di Hub."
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
            hint="JPG atau PNG, maksimal 5 MB. Gambar ini tampil di aplikasi member."
            typeError="Gambar harus berformat JPG atau PNG."
            sizeError="Gambar maksimal 5 MB. Pilih berkas yang lebih kecil."
          />
        </div>
      </div>

      {state.error && <Banner kind="error">{state.error}</Banner>}
      <FormActions>
        <Button type="submit" disabled={submitting}>
          {submitting
            ? "Menyimpan…"
            : weeks === 1
              ? "Buat sesi"
              : `Buat ${weeks} sesi`}
        </Button>
      </FormActions>
    </form>
  );
}
