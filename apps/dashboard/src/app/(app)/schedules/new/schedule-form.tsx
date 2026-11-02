"use client";

import type { CoachView, ScheduleType } from "@repo/contracts";
import { useActionState, useEffect, useState } from "react";

import { DatePicker } from "@/components/date-picker";
import { Button, inputClass } from "@/components/ui";
import { zoneLabel } from "@/lib/format";
import { SCHEDULE_TYPE_LABEL } from "@/lib/labels";

import { createSchedule, type ActionState } from "../actions";

const labelClass = "text-[15px] font-medium";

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
        <label className="flex flex-col gap-2 md:col-span-2">
          <span className={labelClass}>Jenis</span>
          <select
            name="type"
            value={type}
            onChange={(e) => setType(e.target.value as ScheduleType)}
            className={inputClass}
          >
            {types.map((t) => (
              <option key={t} value={t}>
                {SCHEDULE_TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <input type="hidden" name="type" value={type} />
      )}

      {screening ? (
        <div className="flex flex-col gap-2 md:col-span-2">
          <label htmlFor="schedule-doctor" className={labelClass}>
            Dokter pemeriksa
          </label>
          {noDoctor ? (
            <p className="rounded-2xl bg-warning-tint px-5 py-4 text-[15px] text-warning">
              Belum ada akun dokter di Hub ini. Minta Super Admin IT menambahkan
              dokter sebelum menjadwalkan skrining.
            </p>
          ) : (
            <>
              <select
                id="schedule-doctor"
                name="officerUserId"
                required
                defaultValue={doctors!.length === 1 ? doctors![0]!.userId : ""}
                aria-describedby="schedule-doctor-hint"
                className={inputClass}
              >
                <option value="" disabled>
                  Pilih dokter
                </option>
                {doctors!.map((d) => (
                  <option key={d.userId} value={d.userId}>
                    {d.name}
                  </option>
                ))}
              </select>
              <p id="schedule-doctor-hint" className="text-[13px] text-muted">
                Skrining awal dilakukan oleh dokter Hub. Nama dokter tampil di
                aplikasi member.
              </p>
            </>
          )}
        </div>
      ) : (
        coaches && (
          <label className="flex flex-col gap-2 md:col-span-2">
            <span className={labelClass}>Petugas</span>
            <select name="officerUserId" defaultValue="" className={inputClass}>
              <option value="">Saya sendiri</option>
              {coaches.map((c) => (
                <option key={c.userId} value={c.userId}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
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
      <label className="flex flex-col gap-2">
        <span className={labelClass}>Jam ({zoneLabel(timezone)})</span>
        <input
          type="time"
          name="time"
          required
          defaultValue={defaultTime}
          className={inputClass}
        />
      </label>
      <label className="flex flex-col gap-2">
        <span className={labelClass}>Durasi</span>
        <select name="durationMinutes" defaultValue="60" className={inputClass}>
          {[30, 60, 90, 120].map((m) => (
            <option key={m} value={m}>
              {m} menit
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-2 md:col-span-2">
        <span className={labelClass}>Lokasi</span>
        <input
          name="location"
          required
          defaultValue={defaultLocation}
          className={inputClass}
        />
      </label>
      <label className="flex flex-col gap-2 md:col-span-2">
        <span className={labelClass}>Catatan untuk member (opsional)</span>
        <textarea
          name="notes"
          rows={3}
          maxLength={1000}
          placeholder={
            screening ? "Contoh: bawa hasil lab terakhir bila ada" : undefined
          }
          className="w-full rounded-2xl border border-field px-5 py-4 text-[15px] outline-none placeholder:text-[#9b9ba1] focus:border-brand"
        />
      </label>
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
            className="rounded-2xl bg-danger-tint px-5 py-4 text-[15px] text-danger"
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
