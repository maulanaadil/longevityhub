"use client";

import { PROGRAM_WEEKS, type HubTimezone } from "@repo/contracts";
import Link from "next/link";
import { useActionState, useState, type ReactNode } from "react";

import { Button, Drawer } from "@repo/ui/web";
import { addDays, wallClock } from "@/lib/calendar";
import { formatBirthDate, formatDayTime } from "@/lib/format";

import { startProgram, type ActionState } from "../actions";

const START_CHOICES = 14;
const weekday = new Intl.DateTimeFormat("id-ID", {
  weekday: "short",
  timeZone: "UTC",
});
const dayMonth = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const longDay = new Intl.DateTimeFormat("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
const asDate = (day: string) => new Date(`${day}T00:00:00Z`);

export type CommunitySession = { startsAt: string; educationTopic: string };

const firstSessionIn = (
  sessions: CommunitySession[],
  timezone: HubTimezone,
  start: string,
  end: string,
) =>
  sessions
    .filter((s) => {
      const day = wallClock(s.startsAt, timezone).day;
      return day >= start && day <= end;
    })
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];

const sectionTitle = "text-md font-semibold text-ink";

export function ImplementationDrawer({
  programId,
  profileId,
  memberName,
  coachName,
  today,
  timezone,
  membershipEnd,
  sessions,
}: {
  programId: string;
  profileId: string;
  memberName: string;
  coachName: string | null;
  today: string;
  timezone: HubTimezone;
  membershipEnd: string | null;
  sessions: CommunitySession[];
}) {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState(0);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setSession((n) => n + 1);
          setOpen(true);
        }}
        aria-haspopup="dialog"
        className="mt-3 inline-flex h-10 cursor-pointer items-center rounded-full bg-brand px-4 text-base font-semibold text-white transition-colors hover:bg-brand-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        Buat jadwal pelaksanaan
      </button>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="Jadwal pelaksanaan program"
        subtitle={`${memberName}${coachName ? ` · bersama ${coachName}` : ""}`}
      >
        <ImplementationForm
          key={session}
          programId={programId}
          profileId={profileId}
          today={today}
          timezone={timezone}
          coachName={coachName}
          membershipEnd={membershipEnd}
          sessions={sessions}
          onCancel={() => setOpen(false)}
        />
      </Drawer>
    </>
  );
}

function ImplementationForm({
  programId,
  profileId,
  today,
  timezone,
  coachName,
  membershipEnd,
  sessions,
  onCancel,
}: {
  programId: string;
  profileId: string;
  today: string;
  timezone: HubTimezone;
  coachName: string | null;
  membershipEnd: string | null;
  sessions: CommunitySession[];
  onCancel: () => void;
}) {
  const [state, action, saving] = useActionState<ActionState, FormData>(
    startProgram.bind(null, programId),
    {},
  );
  const [startDate, setStartDate] = useState(today);
  const endDate = addDays(startDate, PROGRAM_WEEKS * 7 - 1);
  const firstSession = firstSessionIn(sessions, timezone, startDate, endDate);
  const days = Array.from({ length: START_CHOICES }, (_, i) =>
    addDays(today, i),
  );
  const shortMembership = !!membershipEnd && membershipEnd < endDate;

  return (
    <form action={action} className="flex min-h-0 flex-1 flex-col">
      <input type="hidden" name="startDate" value={startDate} />
      <div className="flex flex-1 flex-col gap-7 overflow-y-auto px-6 py-6">
        <fieldset className="flex flex-col gap-3">
          <legend className={`${sectionTitle} mb-1`}>
            1. Pilih tanggal mulai
          </legend>
          <p className="text-base leading-snug text-muted">
            Minggu pertama dimulai pada tanggal ini. Program berjalan{" "}
            {PROGRAM_WEEKS} minggu.
          </p>
          <div className="grid grid-cols-7 gap-1.5">
            {days.map((day) => {
              const selected = day === startDate;
              return (
                <label
                  key={day}
                  className={`flex cursor-pointer flex-col items-center rounded-xl border py-2 text-center transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand ${
                    selected
                      ? "border-brand bg-brand text-white"
                      : "border-field bg-white text-ink hover:border-brand/50 hover:bg-brand-tint/40"
                  }`}
                >
                  <input
                    type="radio"
                    name="startDay"
                    value={day}
                    checked={selected}
                    onChange={() => setStartDate(day)}
                    aria-label={longDay.format(asDate(day))}
                    className="sr-only"
                  />
                  <span
                    className={`text-2xs font-semibold uppercase ${selected ? "text-white/80" : "text-muted"}`}
                  >
                    {day === today ? "Hari ini" : weekday.format(asDate(day))}
                  </span>
                  <span className="text-base font-semibold tabular-nums">
                    {dayMonth.format(asDate(day))}
                  </span>
                </label>
              );
            })}
          </div>
          <dl className="grid grid-cols-2 gap-3 rounded-2xl bg-fill px-4 py-3 text-base">
            <div>
              <dt className="text-muted">Mulai</dt>
              <dd className="font-semibold text-ink">
                {formatBirthDate(startDate)}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Berakhir</dt>
              <dd className="font-semibold text-ink">
                {formatBirthDate(endDate)}
              </dd>
            </div>
          </dl>
          {shortMembership && (
            <p
              role="note"
              className="rounded-2xl bg-warning-tint px-4 py-3 text-base leading-snug text-warning"
            >
              <span className="font-semibold">
                Membership berakhir {formatBirthDate(membershipEnd)}
              </span>
              , sebelum program selesai. Coaching setelah tanggal itu baru bisa
              dipesan bila member memperpanjang membership.
            </p>
          )}
        </fieldset>

        <section className="flex flex-col gap-3">
          <h3 className={sectionTitle}>2. Sesi komunitas mingguan</h3>
          <p className="text-base leading-snug text-muted">
            2 jam di Hub: 1 jam edukasi, lalu 1 jam latihan bersama. Member
            otomatis terdaftar di setiap sesi selama periode program, termasuk
            sesi yang dibuat Health Coach nanti.
          </p>
          {firstSession ? (
            <dl className="grid grid-cols-2 gap-3 rounded-2xl bg-fill px-4 py-3 text-base">
              <div>
                <dt className="text-muted">Sesi pertama</dt>
                <dd className="font-semibold text-ink">
                  {formatDayTime(firstSession.startsAt, timezone)}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Topik</dt>
                <dd className="font-semibold text-ink">
                  {firstSession.educationTopic}
                </dd>
              </div>
            </dl>
          ) : (
            <div className="rounded-2xl border border-dashed border-field px-4 py-3 text-base leading-snug text-muted">
              <p>
                Belum ada sesi komunitas dalam periode ini. Member otomatis
                terdaftar begitu sesi mingguan dibuat.
              </p>
              <Link
                href={`/community/new?profileId=${profileId}`}
                className="mt-2 inline-block font-semibold text-brand hover:underline"
              >
                Buat sesi komunitas
              </Link>
            </div>
          )}
        </section>

        <section className="flex flex-col gap-2">
          <h3 className={sectionTitle}>Setelah disimpan</h3>
          <ul className="flex flex-col gap-2 text-base leading-snug text-ink">
            <Outcome>
              Status program menjadi <strong>Berjalan</strong> mulai{" "}
              {formatBirthDate(startDate)}.
            </Outcome>
            <Outcome>
              Member memilih sendiri jam coaching 1:1 (15 menit, 1× per minggu)
              {coachName ? ` bersama ${coachName}` : ""} di aplikasi.
            </Outcome>
            <Outcome>
              Member terdaftar di sesi komunitas mingguan di Hub selama periode
              program.
            </Outcome>
            <Outcome>Member dan Health Coach mendapat notifikasi.</Outcome>
          </ul>
        </section>
      </div>

      <footer className="flex flex-col gap-3 border-t border-line px-6 py-4">
        {state.error && (
          <p role="alert" className="text-base text-danger">
            {state.error}
          </p>
        )}
        <div className="flex gap-3">
          <Button type="submit" disabled={saving} className="flex-1">
            {saving ? "Menyimpan…" : "Mulai program"}
          </Button>
          <Button type="button" variant="secondary" onClick={onCancel}>
            Batal
          </Button>
        </div>
      </footer>
    </form>
  );
}

function Outcome({ children }: { children: ReactNode }) {
  return (
    <li className="flex gap-2">
      <svg
        viewBox="0 0 16 16"
        aria-hidden
        className="mt-0.5 size-4 shrink-0 text-success"
      >
        <path
          d="M3.5 8.5l3 3 6-7"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span>{children}</span>
    </li>
  );
}
