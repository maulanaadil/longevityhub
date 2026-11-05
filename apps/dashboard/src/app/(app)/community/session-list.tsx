"use client";

import { Badge, Card, EmptyState } from "@repo/ui/web";
import Link from "next/link";

import { useUpcomingSessions } from "@/hooks/community/use-community";
import { formatClock, formatLongDay, wallClock } from "@/lib/calendar";
import type { SessionRow } from "@/lib/community";
import { zoneLabel } from "@/lib/format";
import { SCHEDULE_STATUS_LABEL, SCHEDULE_STATUS_TONE } from "@/lib/labels";

export function SessionList({ initialData }: { initialData: SessionRow[] }) {
  const { data: rows, isFetching } = useUpcomingSessions(initialData);

  return (
    <Card title={`Sesi mendatang (${rows.length})`}>
      <span role="status" className="sr-only">
        {isFetching ? "Memuat sesi komunitas…" : ""}
      </span>
      {rows.length === 0 ? (
        <EmptyState>
          Belum ada sesi komunitas mendatang. Buat sesi mingguan agar member
          dengan program berjalan langsung terdaftar.
        </EmptyState>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {rows.map((row) => (
            <SessionItem key={row.event.eventId} {...row} />
          ))}
        </ul>
      )}
    </Card>
  );
}

function SessionItem({ event, hubName, timezone }: SessionRow) {
  const { day, minutes } = wallClock(event.startsAt, timezone);
  return (
    <li>
      <Link
        href={`/community/${event.eventId}`}
        className="flex flex-wrap items-start justify-between gap-4 rounded-2xl py-4 transition-colors hover:bg-fill focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        <div className="flex min-w-0 gap-4">
          <div className="aspect-[4/3] w-24 shrink-0 overflow-hidden rounded-xl border border-field bg-fill">
            {event.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL, not a static asset
              <img
                src={event.imageUrl}
                alt=""
                loading="lazy"
                className="size-full object-cover"
              />
            ) : (
              <span className="flex size-full items-center justify-center text-2xs text-muted">
                Tanpa gambar
              </span>
            )}
          </div>
          <div className="min-w-0">
            <p className="text-md font-semibold">{formatLongDay(day)}</p>
            <p className="text-sm text-muted tabular-nums">
              {formatClock(minutes)} –{" "}
              {formatClock(minutes + event.durationMinutes)}{" "}
              {zoneLabel(timezone)} · {hubName}
            </p>
            <p className="mt-1 text-base text-ink">
              {event.educationTopic} · {event.exerciseFocus}
            </p>
            <p className="text-sm text-muted">{event.location}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <span className="text-sm text-muted">
            {event.participantCount} member
          </span>
          <Badge tone={SCHEDULE_STATUS_TONE[event.status]}>
            {SCHEDULE_STATUS_LABEL[event.status]}
          </Badge>
          {event.editable && <Badge tone="primary">Bisa diubah</Badge>}
        </div>
      </Link>
    </li>
  );
}
