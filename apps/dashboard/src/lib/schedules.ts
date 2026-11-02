import type { MeResponse, ScheduleStatus, ScheduleView } from "@repo/contracts";

import type { CalendarEvent } from "@/components/calendar";
import { addDays, wallClock, wallToIso } from "@/lib/calendar";
import { SCHEDULE_TYPE_COLOR, SCHEDULE_TYPE_LABEL } from "@/lib/labels";
import { api } from "@/services";

const MAX_SCHEDULES = 1000;

/** The calendar shows the wall clock of the staff member's first hub. */
export const calendarTimezone = async (me: MeResponse) => {
  const hubs = (await api.identity.v1.hubs.list()).items;
  return hubs.find((h) => h.id === me.hubIds[0])?.timezone ?? "Asia/Jakarta";
};

const listByStatus = async (
  status: ScheduleStatus,
  from: string,
  to: string,
) => {
  const items: ScheduleView[] = [];
  let cursor: string | null = null;
  do {
    const page = await api.member.v1.schedules.list({
      status,
      from,
      to,
      limit: 100,
      cursor: cursor ?? undefined,
    });
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor && items.length < MAX_SCHEDULES);
  return items;
};

/** Upcoming and finished schedules of the given days; cancelled ones stay off the calendar. */
export const schedulesForDays = async (days: string[], timezone: string) => {
  const from = wallToIso(days[0]!, timezone);
  const to = wallToIso(addDays(days.at(-1)!, 1), timezone);
  const [upcoming, done] = await Promise.all([
    listByStatus("TERJADWAL", from, to),
    listByStatus("SELESAI", from, to),
  ]);
  return [...upcoming, ...done];
};

export const toCalendarEvent = (
  schedule: ScheduleView,
  timezone: string,
  href?: string,
): CalendarEvent => {
  const { day, minutes } = wallClock(schedule.startsAt, timezone);
  return {
    id: schedule.scheduleId,
    title: schedule.fullName,
    detail: SCHEDULE_TYPE_LABEL[schedule.type],
    day,
    start: minutes,
    end: minutes + schedule.durationMinutes,
    color: SCHEDULE_TYPE_COLOR[schedule.type],
    done: schedule.status === "SELESAI",
    href,
  };
};

export const newScheduleHref = (
  profileId: string,
  fullName: string,
  type = "BASELINE",
) =>
  `/schedules/new?${new URLSearchParams({ profileId, name: fullName, type })}`;
