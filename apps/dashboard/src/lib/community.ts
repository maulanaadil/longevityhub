import type { CommunityEventView, HubTimezone, HubView } from "@repo/contracts";

import { addDays, startOfWeek, todayIn, wallClock } from "@/lib/calendar";
import { api } from "@/services";

const DEFAULT_TIMEZONE: HubTimezone = "Asia/Jakarta";

export type HubDirectory = {
  all: HubView[];
  get: (hubId: string) => HubView | undefined;
  timezoneOf: (hubId: string) => HubTimezone;
};

/** Hubs are read once per render and shared, so a page never re-fetches them per row. */
export const hubDirectory = async (): Promise<HubDirectory> => {
  const { items } = await api.identity.v1.hubs.list();
  const byId = new Map(items.map((h) => [h.id, h]));
  return {
    all: items,
    get: (hubId) => byId.get(hubId),
    timezoneOf: (hubId) => byId.get(hubId)?.timezone ?? DEFAULT_TIMEZONE,
  };
};

export type SessionDetail = {
  event: CommunityEventView;
  hub: HubView | undefined;
  timezone: HubTimezone;
  day: string;
  minutes: number;
  weekStart: string;
  weekEnd: string;
  today: string;
};

/** Everything the session page renders: the event, its hub and its wall clock. */
export const sessionDetail = async (
  eventId: string,
): Promise<SessionDetail> => {
  const [event, hubs] = await Promise.all([
    api.member.v1.community.get(eventId),
    hubDirectory(),
  ]);
  const hub = hubs.get(event.hubId);
  const timezone = hub?.timezone ?? DEFAULT_TIMEZONE;
  const { day, minutes } = wallClock(event.startsAt, timezone);
  const weekStart = startOfWeek(day);
  return {
    event,
    hub,
    timezone,
    day,
    minutes,
    weekStart,
    weekEnd: addDays(weekStart, 6),
    today: todayIn(timezone),
  };
};

export type SessionRow = {
  event: CommunityEventView;
  hubName: string;
  timezone: HubTimezone;
};

/** Upcoming sessions of the hubs this staff member works in, newest hub data attached. */
export const upcomingSessions = async (): Promise<SessionRow[]> => {
  const [events, hubs] = await Promise.all([
    api.member.v1.community.list({ from: new Date().toISOString() }),
    hubDirectory(),
  ]);
  return events.items
    .filter((event) => event.status !== "DIBATALKAN")
    .map((event) => ({
      event,
      hubName: hubs.get(event.hubId)?.name ?? "Hub",
      timezone: hubs.timezoneOf(event.hubId),
    }));
};
