"use client";

import { ScheduleType, type CoachView } from "@repo/contracts";
import Link from "next/link";
import { useActionState } from "react";

import { Button, Card, inputClass } from "@/components/ui";
import { zoneLabel } from "@/lib/format";
import { SCHEDULE_TYPE_LABEL } from "@/lib/labels";

import { createSchedule, type ActionState } from "../actions";

export function ScheduleForm({
  profileId,
  defaultType,
  defaultDate,
  defaultTime,
  timezone,
  coaches,
  defaultLocation,
}: {
  profileId: string;
  defaultType: ScheduleType;
  defaultDate: string;
  defaultTime: string;
  timezone: string;
  coaches: CoachView[] | null;
  defaultLocation: string;
}) {
  const [state, action, saving] = useActionState<ActionState, FormData>(
    createSchedule,
    {},
  );
  return (
    <form action={action} className="flex flex-col gap-6">
      <input type="hidden" name="profileId" value={profileId} />
      <input type="hidden" name="timezone" value={timezone} />
      <Card title="Jadwal">
        <div className="grid gap-5 md:grid-cols-2">
          <label className="flex flex-col gap-2 md:col-span-2">
            <span className="text-[15px] font-medium">Jenis</span>
            <select
              name="type"
              defaultValue={defaultType}
              className={inputClass}
            >
              {ScheduleType.options.map((t) => (
                <option key={t} value={t}>
                  {SCHEDULE_TYPE_LABEL[t]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-2">
            <span className="text-[15px] font-medium">Tanggal</span>
            <input
              type="date"
              name="date"
              required
              defaultValue={defaultDate}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-2">
            <span className="text-[15px] font-medium">
              Jam ({zoneLabel(timezone)})
            </span>
            <input
              type="time"
              name="time"
              required
              defaultValue={defaultTime}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-2">
            <span className="text-[15px] font-medium">Durasi</span>
            <select
              name="durationMinutes"
              defaultValue="60"
              className={inputClass}
            >
              {[30, 60, 90, 120].map((m) => (
                <option key={m} value={m}>
                  {m} menit
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-2">
            <span className="text-[15px] font-medium">Lokasi</span>
            <input
              name="location"
              required
              defaultValue={defaultLocation}
              className={inputClass}
            />
          </label>
          {coaches && (
            <label className="flex flex-col gap-2 md:col-span-2">
              <span className="text-[15px] font-medium">Petugas</span>
              <select
                name="officerUserId"
                defaultValue=""
                className={inputClass}
              >
                <option value="">Saya sendiri</option>
                {coaches.map((c) => (
                  <option key={c.userId} value={c.userId}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="flex flex-col gap-2 md:col-span-2">
            <span className="text-[15px] font-medium">Catatan (opsional)</span>
            <textarea
              name="notes"
              rows={3}
              maxLength={1000}
              className="w-full rounded-2xl border border-field px-5 py-4 text-[15px] outline-none focus:border-brand"
            />
          </label>
        </div>
      </Card>
      {state.error && (
        <p
          role="alert"
          className="rounded-2xl bg-danger-tint px-5 py-4 text-[15px] text-danger"
        >
          {state.error}
        </p>
      )}
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={saving}>
          {saving ? "Menyimpan…" : "Simpan jadwal"}
        </Button>
        <Link
          href="/schedules"
          className="px-4 text-[15px] text-muted hover:text-ink"
        >
          Batal
        </Link>
      </div>
    </form>
  );
}
