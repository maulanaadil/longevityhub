import { ScheduleType } from "@repo/contracts";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CalendarToolbar, TimeGrid } from "@/components/calendar";
import { PageTitle } from "@repo/ui/web";
import {
  addDays,
  formatRange,
  fromTimeInput,
  isDay,
  shift,
  startOfWeek,
  todayIn,
  toTimeInput,
  visibleDays,
  wallClock,
} from "@/lib/calendar";
import { zoneLabel } from "@/lib/format";
import {
  getMe,
  hasRole,
  requireRole,
  SCHEDULER_ROLES,
  VERIFIER_ROLES,
} from "@/lib/me";
import { schedulesForDays, toCalendarEvent } from "@/lib/schedules";
import { api } from "@/services";

import { SlotDrawer } from "./slot-drawer";

type Search = Promise<{
  profileId?: string;
  name?: string;
  type?: string;
  week?: string;
  date?: string;
  time?: string;
}>;

const DEFAULT_DURATION = 60;

export default async function NewSchedulePage({
  searchParams,
}: {
  searchParams: Search;
}) {
  await requireRole(...SCHEDULER_ROLES);
  const params = await searchParams;
  if (!params.profileId) notFound();
  const me = await getMe();
  const isHubAdmin = hasRole(me, ...VERIFIER_ROLES);
  const profile = isHubAdmin
    ? await api.member.v1.verification.get(params.profileId)
    : null;
  const ownHub = profile
    ? undefined
    : (await api.identity.v1.hubs.list()).items.find(
        (h) => h.id === me.hubIds[0],
      );
  const timezone = profile?.hubTimezone ?? ownHub?.timezone ?? "Asia/Jakarta";
  const hubName = profile?.hubName ?? ownHub?.name ?? "";
  const [coaches, doctors] = profile
    ? await Promise.all(
        [
          api.member.v1.membership.coaches,
          api.member.v1.membership.doctors,
        ].map(async (list) => (await list(profile.hubId)).items),
      )
    : [null, null];

  const today = todayIn(timezone);
  const date = isDay(params.date) ? params.date : null;
  const time = fromTimeInput(params.time);
  const week = startOfWeek(isDay(params.week) ? params.week : (date ?? today));
  const days = visibleDays("week", week);
  const schedules = await schedulesForDays(days, timezone);

  const href = (next: {
    week?: string;
    date?: string;
    time?: number;
    clear?: boolean;
  }) => {
    const nextDate = next.clear ? null : (next.date ?? date);
    const nextTime = next.clear ? null : (next.time ?? time);
    return `/schedules/new?${new URLSearchParams({
      profileId: params.profileId!,
      ...(params.name ? { name: params.name } : {}),
      ...(params.type ? { type: params.type } : {}),
      week: next.week ?? week,
      ...(nextDate ? { date: nextDate } : {}),
      ...(nextTime !== null ? { time: toTimeInput(nextTime) } : {}),
    })}`;
  };

  return (
    <>
      <Link
        href="/schedules"
        className="mb-6 inline-block text-md text-muted hover:text-ink"
      >
        ← Kembali ke jadwal
      </Link>
      <PageTitle
        subtitle={profile?.memberNumber ?? undefined}
      >{`Jadwal untuk ${profile?.fullName ?? params.name ?? "member"}`}</PageTitle>

      <section className="mb-8">
        <div className="mb-4 flex justify-end">
          <Link
            href={href({ date: addDays(today, 1), time: 9 * 60 })}
            scroll={false}
            className="inline-flex h-11 items-center rounded-full border border-field bg-white px-5 text-md font-semibold text-ink hover:bg-fill"
          >
            Isi tanggal sendiri
          </Link>
        </div>
        <CalendarToolbar
          today={today}
          title={formatRange("week", week)}
          subtitle={`Klik slot kosong untuk memilih waktu · ${zoneLabel(timezone)}`}
          prevHref={href({ week: shift("week", week, -1) })}
          todayHref={href({ week: startOfWeek(today) })}
          nextHref={href({ week: shift("week", week, 1) })}
        />
        <TimeGrid
          days={days}
          events={schedules.map((s) => toCalendarEvent(s))}
          today={today}
          nowMinutes={wallClock(new Date().toISOString(), timezone).minutes}
          slotHref={(day, minutes) => href({ date: day, time: minutes })}
          selection={
            date && time !== null
              ? { day: date, start: time, end: time + DEFAULT_DURATION }
              : undefined
          }
        />
      </section>

      <SlotDrawer
        key={`${date}-${time}`}
        open={!!date && time !== null}
        closeHref={href({ clear: true })}
        title="Buat jadwal"
        memberName={`${profile?.fullName ?? params.name ?? "Member"}${profile?.memberNumber ? ` · ${profile.memberNumber}` : ""}`}
        profileId={params.profileId}
        types={ScheduleType.options.filter((t) => t !== "SESI_COACHING")}
        defaultType={ScheduleType.catch("BASELINE").parse(params.type)}
        defaultDate={date ?? ""}
        defaultTime={time !== null ? toTimeInput(time) : "09:00"}
        minDate={today}
        today={today}
        timezone={timezone}
        coaches={coaches ?? null}
        doctors={doctors ?? null}
        defaultLocation={hubName.replace(" (DRAF)", "")}
      />
    </>
  );
}
