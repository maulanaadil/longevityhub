"use client";

import type { CoachView, ScheduleType } from "@repo/contracts";
import { useActionState, useEffect, useState } from "react";

import { DatePicker } from "@/components/date-picker";
import { Button, Input, Select, Textarea } from "@repo/ui/web";
import { zoneLabel } from "@/lib/format";
import { SCHEDULE_TYPE_LABEL } from "@/lib/labels";

import { createSchedule, type ActionState } from "../actions";

const labelClass = "text-md font-medium";

export function ScheduleForm({
  profileId,
  types,
  defaultType,
  defaultDate,
  defaultTime,
  minDate,
  today,
  timezone,
  coaches,
  doctors,
  defaultLocation,
  stay = false,
  onCancel,
  onDone,
}: {
  profileId: string;
  types: readonly ScheduleType[];
  defaultType: ScheduleType;
  defaultDate: string;
  defaultTime: string;
  minDate?: string;
  today: string;
  timezone: string;
  coaches: CoachView[] | null;
  doctors: CoachView[] | null;
  defaultLocation: string;
  stay?: boolean;
  onCancel: () => void;
  onDone?: () => void;
}) {
  const [state, action, saving] = useActionState<ActionState, FormData>(
    createSchedule,
    {},
  );
  const [type, setType] = useState<ScheduleType>(defaultType);
  const screening = type === "SKRINING";
  const noDoctor = screening && !doctors?.length;

  useEffect(() => {
    if (state.done) onDone?.();
  }, [state, onDone]);

  const fields = (
    <div className="grid gap-5 md:grid-cols-2">
      {types.length > 1 ? (
        <div className="md:col-span-2">
          <Select
            name="type"
            label="Jenis"
            value={type}
            onChange={(e) => setType(e.target.value as ScheduleType)}
            options={types.map((t) => ({
              value: t,
              label: SCHEDULE_TYPE_LABEL[t],
            }))}
          />
        </div>
      ) : (
        <input type="hidden" name="type" value={type} />
      )}

      {screening ? (
        <div className="md:col-span-2">
          {noDoctor ? (
            <>
              <p className={labelClass}>Dokter pemeriksa</p>
              <p className="mt-2 rounded-2xl bg-warning-tint px-5 py-4 text-md text-warning">
                Belum ada akun dokter di Hub ini. Minta Super Admin IT
                menambahkan dokter sebelum menjadwalkan skrining.
              </p>
            </>
          ) : (
            <Select
              name="officerUserId"
              label="Dokter pemeriksa"
              required
              defaultValue={doctors!.length === 1 ? doctors![0]!.userId : ""}
              placeholder="Pilih dokter"
              options={doctors!.map((d) => ({
                value: d.userId,
                label: d.name,
              }))}
              hint="Skrining awal dilakukan oleh dokter Hub. Nama dokter tampil di aplikasi member."
            />
          )}
        </div>
      ) : (
        coaches && (
          <div className="md:col-span-2">
            <Select
              name="officerUserId"
              label="Petugas"
              defaultValue=""
              placeholder="Saya sendiri"
              options={coaches.map((c) => ({
                value: c.userId,
                label: c.name,
              }))}
            />
          </div>
        )
      )}

      <div className="flex flex-col gap-2 md:col-span-2">
        <label htmlFor="schedule-date" className={labelClass}>
          Tanggal
        </label>
        <DatePicker
          id="schedule-date"
          name="date"
          defaultValue={defaultDate}
          min={minDate}
          today={today}
        />
      </div>
      <Input
        type="time"
        name="time"
        label={`Jam (${zoneLabel(timezone)})`}
        required
        defaultValue={defaultTime}
      />
      <Select
        name="durationMinutes"
        label="Durasi"
        defaultValue="60"
        options={[30, 60, 90, 120].map((m) => ({
          value: String(m),
          label: `${m} menit`,
        }))}
      />
      <div className="md:col-span-2">
        <Input
          name="location"
          label="Lokasi"
          required
          defaultValue={defaultLocation}
        />
      </div>
      <div className="md:col-span-2">
        <Textarea
          name="notes"
          label="Catatan untuk member (opsional)"
          maxLength={1000}
          placeholder={
            screening ? "Contoh: bawa hasil lab terakhir bila ada" : undefined
          }
        />
      </div>
    </div>
  );

  return (
    <form action={action} className="flex min-h-0 flex-1 flex-col">
      <input type="hidden" name="profileId" value={profileId} />
      <input type="hidden" name="timezone" value={timezone} />
      {stay && <input type="hidden" name="stay" value="1" />}
      <div className="flex-1 overflow-y-auto px-6 py-6">{fields}</div>
      <div className="flex flex-col gap-3 border-t border-line px-6 py-4">
        {state.error && (
          <p
            role="alert"
            className="rounded-2xl bg-danger-tint px-5 py-4 text-md text-danger"
          >
            {state.error}
          </p>
        )}
        <div className="flex flex-row-reverse items-center gap-3">
          <Button type="submit" disabled={saving || noDoctor}>
            {saving
              ? "Menyimpan…"
              : screening
                ? "Jadwalkan skrining"
                : "Simpan jadwal"}
          </Button>
          <Button type="button" variant="secondary" onClick={onCancel}>
            Batal
          </Button>
        </div>
      </div>
    </form>
  );
}
