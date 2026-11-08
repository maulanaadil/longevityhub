import type { CommunityEventView, HubTimezone } from "@repo/contracts";
import Link from "next/link";

import { Badge, Card, Field, PageTitle } from "@repo/ui/web";
import {
  formatClock,
  formatLongDay,
  toTimeInput,
  wallClock,
} from "@/lib/calendar";
import { sessionDetail } from "@/lib/community";
import { zoneLabel } from "@/lib/format";
import { SCHEDULE_STATUS_LABEL, SCHEDULE_STATUS_TONE } from "@/lib/labels";
import { requireRole, SCHEDULER_ROLES } from "@/lib/me";

import { EditForm } from "./edit-form";

type Params = Promise<{ eventId: string }>;
type Search = Promise<{ saved?: string; unchanged?: string }>;

const LOCKED_REASON: Record<string, string> = {
  DIBATALKAN: "Sesi ini sudah dibatalkan, jadi tidak bisa diubah.",
  SELESAI: "Sesi ini sudah selesai, jadi tidak bisa diubah.",
  TERJADWAL: "Sesi ini sudah berlangsung, jadi tidak bisa diubah.",
};

export default async function CommunityEventPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Search;
}) {
  await requireRole(...SCHEDULER_ROLES);
  const { eventId } = await params;
  const search = await searchParams;
  const { event, hub, timezone, day, minutes, weekStart, weekEnd, today } =
    await sessionDetail(eventId);

  return (
    <>
      <Link
        href="/community"
        className="mb-6 inline-block text-md text-muted hover:text-ink"
      >
        ← Kembali ke sesi komunitas
      </Link>
      <PageTitle subtitle={`${formatLongDay(day)} · ${hub?.name ?? "Hub"}`}>
        {event.educationTopic}
      </PageTitle>

      {search.saved && (
        <p
          role="status"
          className="mb-8 rounded-2xl bg-success-tint px-5 py-4 text-md text-success"
        >
          Perubahan tersimpan.
          {event.participantCount > 0 &&
            ` ${event.participantCount} member terdaftar sudah diberi notifikasi.`}
        </p>
      )}
      {search.unchanged && (
        <p
          role="status"
          className="mb-8 rounded-2xl bg-fill px-5 py-4 text-md text-muted"
        >
          Tidak ada perubahan.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card title={event.editable ? "Ubah sesi" : "Detail sesi"}>
          {event.editable ? (
            <EditForm
              event={event}
              timezone={timezone}
              day={day}
              time={toTimeInput(minutes)}
              weekStart={weekStart}
              weekEnd={weekEnd}
              today={today}
            />
          ) : (
            <>
              <p className="mb-6 rounded-2xl bg-fill px-5 py-4 text-md text-muted">
                {LOCKED_REASON[event.status]}
              </p>
              <ReadOnly event={event} timezone={timezone} />
            </>
          )}
        </Card>

        <div className="flex flex-col gap-6">
          <Card title="Ringkasan">
            <dl>
              <Field
                label="Status"
                value={
                  <Badge tone={SCHEDULE_STATUS_TONE[event.status]}>
                    {SCHEDULE_STATUS_LABEL[event.status]}
                  </Badge>
                }
              />
              <Field
                label="Waktu"
                value={`${formatClock(minutes)} – ${formatClock(minutes + event.durationMinutes)} ${zoneLabel(timezone)}`}
              />
              <Field
                label="Susunan"
                value={`${event.educationMinutes} menit edukasi, ${event.exerciseMinutes} menit latihan`}
              />
              <Field
                label="Member terdaftar"
                value={`${event.participantCount} member`}
              />
            </dl>
          </Card>

          {event.participants.length > 0 && (
            <Card title={`Peserta (${event.participants.length})`}>
              <ul className="flex flex-col divide-y divide-line">
                {event.participants.map((p) => (
                  <li key={p.profileId} className="py-3">
                    <p className="text-md font-medium">{p.fullName}</p>
                    <p className="text-sm text-muted tabular-nums">
                      {p.memberNumber ?? "–"}
                    </p>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function ReadOnly({
  event,
  timezone,
}: {
  event: CommunityEventView;
  timezone: HubTimezone;
}) {
  const { day, minutes } = wallClock(event.startsAt, timezone);
  return (
    <>
      {event.imageUrl && (
        <div className="mb-6 aspect-[4/3] w-full max-w-sm overflow-hidden rounded-2xl border border-field">
          {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL, not a static asset */}
          <img
            src={event.imageUrl}
            alt={`Gambar sesi komunitas: ${event.educationTopic}`}
            className="size-full object-cover"
          />
        </div>
      )}
      <dl>
        <Field label="Tanggal" value={formatLongDay(day)} />
        <Field
          label="Jam"
          value={`${formatClock(minutes)} ${zoneLabel(timezone)}`}
        />
        <Field label="Lokasi" value={event.location} />
        <Field label="Topik edukasi" value={event.educationTopic} />
        <Field label="Fokus latihan" value={event.exerciseFocus} />
        {event.notes && <Field label="Catatan" value={event.notes} />}
      </dl>
    </>
  );
}
