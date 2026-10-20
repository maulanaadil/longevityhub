import Link from "next/link";
import type { ReactNode } from "react";

import {
  dayOfMonth,
  formatClock,
  formatLongDay,
  formatMonthShort,
  formatWeekday,
} from "@/lib/calendar";

export type EventColor = "brand" | "blue" | "green" | "orange" | "rose";

export type CalendarEvent = {
  id: string;
  title: string;
  detail: string;
  day: string;
  start: number;
  end: number;
  color: EventColor;
  done: boolean;
  href?: string;
};

const COLORS: Record<EventColor, { chip: string; dot: string }> = {
  brand: {
    chip: "border-brand/20 bg-brand-tint text-brand-dark",
    dot: "bg-brand",
  },
  blue: {
    chip: "border-blue-200 bg-blue-50 text-blue-800",
    dot: "bg-blue-500",
  },
  green: {
    chip: "border-success/25 bg-success-tint text-[#2c6a21]",
    dot: "bg-success",
  },
  orange: {
    chip: "border-orange-200 bg-orange-50 text-orange-800",
    dot: "bg-orange-500",
  },
  rose: {
    chip: "border-rose-200 bg-rose-50 text-rose-800",
    dot: "bg-rose-500",
  },
};

const START_HOUR = 7;
const END_HOUR = 21;
const HOUR_PX = 56;
const SLOT_MINUTES = 30;

const top = (minutes: number) =>
  ((Math.max(minutes, START_HOUR * 60) - START_HOUR * 60) / 60) * HOUR_PX;

function DayNumber({
  day,
  today,
  muted,
}: {
  day: string;
  today: string;
  muted?: boolean;
}) {
  return (
    <span
      className={`inline-flex size-8 items-center justify-center rounded-full text-[15px] font-semibold tabular-nums ${
        day === today
          ? "bg-brand text-white"
          : muted
            ? "text-muted"
            : "text-ink"
      }`}
    >
      {dayOfMonth(day)}
    </span>
  );
}

export function CalendarToolbar({
  today,
  title,
  subtitle,
  prevHref,
  todayHref,
  nextHref,
  views,
  action,
}: {
  today: string;
  title: string;
  subtitle?: string;
  prevHref: string;
  todayHref: string;
  nextHref: string;
  views?: { label: string; href: string; active: boolean }[];
  action?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-4">
        <div className="flex w-14 flex-col overflow-hidden rounded-xl border border-line text-center">
          <span className="bg-fill py-0.5 text-[11px] font-semibold uppercase text-muted">
            {formatMonthShort(today)}
          </span>
          <span className="py-1 text-[20px] font-semibold text-brand tabular-nums">
            {dayOfMonth(today)}
          </span>
        </div>
        <div>
          <h2 className="text-[20px] font-semibold capitalize text-ink">
            {title}
          </h2>
          {subtitle && <p className="text-[14px] text-muted">{subtitle}</p>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <nav
          aria-label="Navigasi kalender"
          className="inline-flex h-10 overflow-hidden rounded-full border border-field text-[14px] font-semibold"
        >
          <Link
            href={prevHref}
            aria-label="Sebelumnya"
            className="flex w-10 items-center justify-center text-[18px] hover:bg-fill"
          >
            ‹
          </Link>
          <Link
            href={todayHref}
            className="flex items-center border-x border-field px-4 hover:bg-fill"
          >
            Hari ini
          </Link>
          <Link
            href={nextHref}
            aria-label="Berikutnya"
            className="flex w-10 items-center justify-center text-[18px] hover:bg-fill"
          >
            ›
          </Link>
        </nav>
        {views && (
          <div role="tablist" className="inline-flex rounded-full bg-fill p-1">
            {views.map((v) => (
              <Link
                key={v.label}
                role="tab"
                aria-selected={v.active}
                href={v.href}
                className={`rounded-full px-4 py-1.5 text-[14px] transition-colors ${
                  v.active
                    ? "bg-white font-semibold text-ink shadow-sm"
                    : "text-muted hover:text-ink"
                }`}
              >
                {v.label}
              </Link>
            ))}
          </div>
        )}
        {action}
      </div>
    </div>
  );
}

type Placed = CalendarEvent & { lane: number; lanes: number };

/** Overlapping events share the column side by side, like Google Calendar. */
const placeInLanes = (events: CalendarEvent[]): Placed[] => {
  const sorted = [...events].sort((a, b) => a.start - b.start || b.end - a.end);
  const placed: Placed[] = [];
  let cluster: CalendarEvent[] = [];
  let clusterEnd = -1;
  const flush = () => {
    const laneEnds: number[] = [];
    const inCluster = cluster.map((e) => {
      let lane = laneEnds.findIndex((end) => end <= e.start);
      if (lane < 0) lane = laneEnds.push(e.end) - 1;
      else laneEnds[lane] = e.end;
      return { ...e, lane };
    });
    placed.push(...inCluster.map((e) => ({ ...e, lanes: laneEnds.length })));
    cluster = [];
    clusterEnd = -1;
  };
  for (const e of sorted) {
    if (cluster.length && e.start >= clusterEnd) flush();
    cluster.push(e);
    clusterEnd = Math.max(clusterEnd, e.end);
  }
  flush();
  return placed;
};

function EventBlock({ event }: { event: Placed }) {
  const height = Math.max(((event.end - event.start) / 60) * HOUR_PX, 24);
  const compact = height < 44;
  const body = (
    <div
      className={`flex h-full flex-col overflow-hidden rounded-lg border px-2 text-[12px] leading-tight transition-shadow hover:shadow-md ${
        compact ? "justify-center" : "py-1"
      } ${COLORS[event.color].chip} ${event.done ? "opacity-60" : ""}`}
    >
      {compact ? (
        <p className="truncate">
          <span className="tabular-nums">{formatClock(event.start)}</span>{" "}
          <span className={`font-semibold ${event.done ? "line-through" : ""}`}>
            {event.title}
          </span>
        </p>
      ) : (
        <>
          <p
            className={`truncate font-semibold ${event.done ? "line-through" : ""}`}
          >
            {event.title}
          </p>
          <p className="truncate tabular-nums">
            {`${formatClock(event.start)} – ${formatClock(event.end)}`}
          </p>
          <p className="truncate opacity-80">{event.detail}</p>
        </>
      )}
    </div>
  );
  return (
    <div
      className="absolute z-10 p-0.5"
      style={{
        top: top(event.start),
        height,
        left: `${(event.lane / event.lanes) * 100}%`,
        width: `${100 / event.lanes}%`,
      }}
    >
      {event.href ? (
        <Link
          href={event.href}
          scroll={false}
          aria-label={`${event.title}, ${event.detail}, ${formatClock(event.start)}`}
          className="block h-full"
        >
          {body}
        </Link>
      ) : (
        body
      )}
    </div>
  );
}

export function TimeGrid({
  days,
  events,
  today,
  nowMinutes,
  slotHref,
  selection,
}: {
  days: string[];
  events: CalendarEvent[];
  today: string;
  nowMinutes: number;
  slotHref?: (day: string, minutes: number) => string;
  selection?: { day: string; start: number; end: number };
}) {
  const hours = Array.from(
    { length: END_HOUR - START_HOUR },
    (_, i) => START_HOUR + i,
  );
  const slots = Array.from(
    { length: ((END_HOUR - START_HOUR) * 60) / SLOT_MINUTES },
    (_, i) => START_HOUR * 60 + i * SLOT_MINUTES,
  );
  const columns = `64px repeat(${days.length}, minmax(0, 1fr))`;
  return (
    <div className="overflow-hidden rounded-[20px] border border-line bg-white">
      <div
        className="grid border-b border-line"
        style={{ gridTemplateColumns: columns }}
      >
        <div />
        {days.map((day) => (
          <div
            key={day}
            className="flex flex-col items-center gap-0.5 border-l border-line py-3"
          >
            <span className="text-[12px] font-medium uppercase text-muted">
              {formatWeekday(day)}
            </span>
            <DayNumber day={day} today={today} />
          </div>
        ))}
      </div>
      <div className="max-h-[640px] overflow-y-auto">
        <div
          className="relative grid"
          style={{
            gridTemplateColumns: columns,
            height: hours.length * HOUR_PX,
          }}
        >
          <div className="relative">
            {hours.slice(1).map((h) => (
              <span
                key={h}
                className="absolute right-3 -translate-y-1/2 text-[12px] text-muted tabular-nums"
                style={{ top: (h - START_HOUR) * HOUR_PX }}
              >
                {formatClock(h * 60)}
              </span>
            ))}
          </div>
          {days.map((day) => (
            <div
              key={day}
              className={`relative border-l border-line ${day === today ? "bg-brand-tint/30" : ""}`}
              style={{
                backgroundImage:
                  "linear-gradient(to bottom, var(--color-line) 1px, transparent 1px)",
                backgroundSize: `100% ${HOUR_PX}px`,
              }}
            >
              {slotHref &&
                slots.map((minutes) => (
                  <Link
                    key={minutes}
                    href={slotHref(day, minutes)}
                    scroll={false}
                    aria-label={`Pilih ${formatLongDay(day)} pukul ${formatClock(minutes)}`}
                    className="absolute inset-x-0 hover:bg-brand-tint/70"
                    style={{
                      top: top(minutes),
                      height: (HOUR_PX * SLOT_MINUTES) / 60,
                    }}
                  />
                ))}
              {selection?.day === day && (
                <div
                  className="pointer-events-none absolute inset-x-0.5 z-20 rounded-lg border-2 border-dashed border-brand bg-brand-tint/80 px-2 py-1 text-[12px] font-semibold text-brand"
                  style={{
                    top: top(selection.start),
                    height: Math.max(
                      ((selection.end - selection.start) / 60) * HOUR_PX,
                      24,
                    ),
                  }}
                >
                  {`Jadwal baru · ${formatClock(selection.start)}`}
                </div>
              )}
              {placeInLanes(events.filter((e) => e.day === day)).map((e) => (
                <EventBlock key={e.id} event={e} />
              ))}
              {day === today &&
                nowMinutes >= START_HOUR * 60 &&
                nowMinutes < END_HOUR * 60 && (
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-x-0 z-30 border-t-2 border-danger"
                    style={{ top: top(nowMinutes) }}
                  >
                    <span className="absolute -left-1 -top-[5px] size-2 rounded-full bg-danger" />
                  </div>
                )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const MONTH_CHIPS = 3;

export function MonthGrid({
  days,
  month,
  events,
  today,
  dayHref,
}: {
  days: string[];
  month: string;
  events: CalendarEvent[];
  today: string;
  dayHref: (day: string) => string;
}) {
  return (
    <div className="overflow-hidden rounded-[20px] border border-line bg-white">
      <div className="grid grid-cols-7 border-b border-line">
        {days.slice(0, 7).map((day) => (
          <span
            key={day}
            className="py-2 text-center text-[12px] font-medium uppercase text-muted"
          >
            {formatWeekday(day)}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((day, i) => {
          const dayEvents = events
            .filter((e) => e.day === day)
            .sort((a, b) => a.start - b.start);
          const more = dayEvents.length - MONTH_CHIPS;
          return (
            <div
              key={day}
              className={`flex min-h-[124px] flex-col gap-1 border-line p-1.5 ${
                i % 7 ? "border-l" : ""
              } ${i >= 7 ? "border-t" : ""} ${
                day.slice(0, 7) === month ? "" : "bg-fill/50"
              }`}
            >
              <Link
                href={dayHref(day)}
                aria-label={formatLongDay(day)}
                className="self-start rounded-full hover:bg-fill"
              >
                <DayNumber
                  day={day}
                  today={today}
                  muted={day.slice(0, 7) !== month}
                />
              </Link>
              {dayEvents.slice(0, MONTH_CHIPS).map((e) => (
                <Link
                  key={e.id}
                  href={e.href ?? dayHref(day)}
                  scroll={false}
                  className={`flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[12px] hover:bg-fill ${
                    e.done ? "opacity-60" : ""
                  }`}
                >
                  <span
                    className={`size-1.5 shrink-0 rounded-full ${COLORS[e.color].dot}`}
                  />
                  <span className="text-muted tabular-nums">
                    {formatClock(e.start)}
                  </span>
                  <span
                    className={`truncate font-medium text-ink ${e.done ? "line-through" : ""}`}
                  >
                    {e.title}
                  </span>
                </Link>
              ))}
              {more > 0 && (
                <Link
                  href={dayHref(day)}
                  className="px-1.5 text-[12px] font-semibold text-muted hover:text-ink"
                >
                  {`+${more} lainnya`}
                </Link>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CalendarLegend({
  items,
}: {
  items: { label: string; color: EventColor }[];
}) {
  return (
    <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-muted">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-2">
          <span className={`size-2 rounded-full ${COLORS[item.color].dot}`} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}
