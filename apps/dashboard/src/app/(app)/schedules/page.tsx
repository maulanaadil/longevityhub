import type { PendingBaselineItem, ScheduleView } from "@repo/contracts";
import Link from "next/link";

import {
  CalendarLegend,
  CalendarToolbar,
  MonthGrid,
  TimeGrid,
} from "@/components/calendar";
import { Badge, Button, Card, Field, PageTitle } from "@repo/ui/web";
import {
  CALENDAR_VIEWS,
  formatClock,
  formatLongDay,
  formatRange,
  isDay,
  shift,
  todayIn,
  visibleDays,
  wallClock,
  type CalendarView,
} from "@/lib/calendar";
import { formatDayTime, zoneLabel } from "@/lib/format";
import {
  SCHEDULE_STATUS_LABEL,
  SCHEDULE_STATUS_TONE,
  SCHEDULE_TYPE_LABEL,
} from "@/lib/labels";
import { getMe, requireRole, SCHEDULER_ROLES } from "@/lib/me";
import { api } from "@/services";
import {
  calendarTimezone,
  newScheduleHref,
  schedulesForDays,
  toCalendarEvent,
} from "@/lib/schedules";

import { setScheduleStatus } from "./actions";

type Search = Promise<{ view?: string; date?: string; selected?: string }>;

const LEGEND = [
  { label: "Skrining di Hub", color: "rose" },
  { label: "Baseline", color: "brand" },
  { label: "Monitoring minggu 6/12", color: "blue" },
  { label: "Onboarding", color: "green" },
  { label: "Konsultasi", color: "orange" },
] as const;

export default async function SchedulesPage({
  searchParams,
}: {
  searchParams: Search;
}) {
  await requireRole(...SCHEDULER_ROLES);
  const [me, params] = await Promise.all([getMe(), searchParams]);
  const timezone = await calendarTimezone(me);
  const now = wallClock(new Date().toISOString(), timezone);
  const today = todayIn(timezone);
  const view: CalendarView =
    CALENDAR_VIEWS.find((v) => v.value === params.view)?.value ?? "week";
  const date = isDay(params.date) ? params.date : today;
  const days = visibleDays(view, date);

  const [pending, schedules] = await Promise.all([
    api.member.v1.schedules.pendingBaseline(),
    schedulesForDays(days, timezone),
  ]);

  const href = (next: {
    view?: CalendarView;
    date?: string;
    selected?: string;
  }) =>
    `/schedules?${new URLSearchParams({
      view: next.view ?? view,
      date: next.date ?? date,
      ...(next.selected ? { selected: next.selected } : {}),
    })}`;
  const events = schedules
    .map((s) => toCalendarEvent(s, href({ selected: s.scheduleId })))
    .filter((e) => days.includes(e.day));
  const zoneNote = schedules.every((s) => s.hubTimezone === timezone)
    ? `waktu ${zoneLabel(timezone)}`
    : "jam setempat tiap hub";
  const selected = schedules.find((s) => s.scheduleId === params.selected);

  return (
    <>
      <PageTitle subtitle="Baseline dijadwalkan maks. 3 hari kerja setelah aktivasi; untuk Program 12 Minggu juga monitoring minggu 6 dan 12.">
        Jadwal
      </PageTitle>

      {pending.items.length > 0 && <PendingBaselines items={pending.items} />}

      <CalendarToolbar
        today={today}
        title={formatRange(view, date)}
        subtitle={`${events.length} jadwal · ${zoneNote}`}
        prevHref={href({ date: shift(view, date, -1) })}
        todayHref={href({ date: today })}
        nextHref={href({ date: shift(view, date, 1) })}
        views={CALENDAR_VIEWS.map((v) => ({
          label: v.label,
          href: href({ view: v.value }),
          active: v.value === view,
        }))}
      />

      {view === "month" ? (
        <MonthGrid
          days={days}
          month={date.slice(0, 7)}
          events={events}
          today={today}
          dayHref={(day) => href({ view: "day", date: day })}
        />
      ) : (
        <TimeGrid
          days={days}
          events={events}
          today={today}
          nowMinutes={now.minutes}
        />
      )}
      <CalendarLegend items={[...LEGEND]} />

      {selected && <ScheduleDetail schedule={selected} closeHref={href({})} />}
    </>
  );
}

function PendingBaselines({ items }: { items: PendingBaselineItem[] }) {
  return (
    <Card
      title={`Perlu dijadwalkan baseline (${items.length})`}
      className="mb-8"
    >
      <ul className="flex flex-col divide-y divide-line">
        {items.map((item) => (
          <li
            key={item.profileId}
            className="flex flex-wrap items-center justify-between gap-4 py-3"
          >
            <div>
              <p className="text-md font-semibold">{item.fullName}</p>
              <p className="text-sm text-muted">
                {item.memberNumber} · {item.packageName} · Coach:{" "}
                {item.coach?.name ?? "belum ditentukan"}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm text-muted">
                Tenggat {formatDayTime(item.dueAt, item.hubTimezone)}
              </span>
              {item.overdue && <Badge tone="warning">Lewat tenggat</Badge>}
              <Link
                href={newScheduleHref(item.profileId, item.fullName)}
                className="inline-flex h-10 items-center rounded-full bg-brand px-5 text-base font-semibold text-white hover:bg-brand-dark"
              >
                Jadwalkan
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function ScheduleDetail({
  schedule,
  closeHref,
}: {
  schedule: ScheduleView;
  closeHref: string;
}) {
  const timezone = schedule.hubTimezone;
  const { day, minutes } = wallClock(schedule.startsAt, timezone);
  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <Link
        href={closeHref}
        scroll={false}
        aria-label="Tutup detail jadwal"
        className="absolute inset-0 bg-ink/20"
      />
      <aside
        aria-label="Detail jadwal"
        className="relative flex h-full w-full max-w-md flex-col gap-6 overflow-y-auto bg-white p-8 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-muted">
              {SCHEDULE_TYPE_LABEL[schedule.type]}
            </p>
            <h2 className="mt-1 text-4xl font-semibold text-ink">
              {schedule.fullName}
            </h2>
            {schedule.memberNumber && (
              <p className="text-md text-muted tabular-nums">
                {schedule.memberNumber}
              </p>
            )}
          </div>
          <Link
            href={closeHref}
            scroll={false}
            aria-label="Tutup"
            className="flex size-10 shrink-0 items-center justify-center rounded-full text-2xl text-muted hover:bg-fill hover:text-ink"
          >
            ×
          </Link>
        </div>
        <dl>
          <Field label="Tanggal" value={formatLongDay(day)} />
          <Field
            label="Waktu"
            value={`${formatClock(minutes)} – ${formatClock(minutes + schedule.durationMinutes)} ${zoneLabel(timezone)}`}
          />
          <Field label="Lokasi" value={schedule.location} />
          <Field label="Petugas" value={schedule.officer.name} />
          <Field
            label="Status"
            value={
              <Badge tone={SCHEDULE_STATUS_TONE[schedule.status]}>
                {SCHEDULE_STATUS_LABEL[schedule.status]}
              </Badge>
            }
          />
          {schedule.notes && <Field label="Catatan" value={schedule.notes} />}
          {schedule.motivationNote && (
            <Field label="Catatan motivasi" value={schedule.motivationNote} />
          )}
        </dl>
        {schedule.status === "TERJADWAL" && (
          <div className="flex gap-3">
            <form
              action={setScheduleStatus.bind(
                null,
                schedule.scheduleId,
                "SELESAI",
              )}
              className="flex-1"
            >
              <Button type="submit" className="w-full">
                Tandai selesai
              </Button>
            </form>
            <form
              action={setScheduleStatus.bind(
                null,
                schedule.scheduleId,
                "DIBATALKAN",
              )}
              className="flex-1"
            >
              <Button type="submit" variant="danger" className="w-full">
                Batalkan
              </Button>
            </form>
          </div>
        )}
        <Link
          href={newScheduleHref(
            schedule.profileId,
            schedule.fullName,
            "KONSULTASI",
          )}
          className="text-md font-semibold text-brand hover:underline"
        >
          Buat jadwal lain untuk member ini
        </Link>
      </aside>
    </div>
  );
}
