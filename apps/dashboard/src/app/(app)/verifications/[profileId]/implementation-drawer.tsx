"use client";

import { PROGRAM_WEEKS } from "@repo/contracts";
import { useActionState, useState, type ReactNode } from "react";

import { Drawer } from "@/components/drawer";
import { Button } from "@/components/ui";
import { addDays, wallClock } from "@/lib/calendar";
import { formatBirthDate, formatScheduleTime } from "@/lib/format";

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

export type CommunitySession = {
  seriesId: string;
  startsAt: string;
  educationTopic: string;
  exerciseFocus: string;
  location: string;
};

type Series = { seriesId: string; first: CommunitySession; inPeriod: number };

const seriesIn = (
  sessions: CommunitySession[],
  timezone: string,
  start: string,
  end: string,
): Series[] => {
  const groups = new Map<string, CommunitySession[]>();
  for (const s of sessions)
    groups.set(s.seriesId, [...(groups.get(s.seriesId) ?? []), s]);
  return [...groups.entries()].map(([seriesId, list]) => {
    const sorted = [...list].sort((a, b) =>
      a.startsAt.localeCompare(b.startsAt),
    );
    const inPeriod = sorted.filter((s) => {
      const day = wallClock(s.startsAt, timezone).day;
      return day >= start && day <= end;
    }).length;
    return { seriesId, first: sorted[0]!, inPeriod };
  });
};

const sectionTitle = "text-[15px] font-semibold text-ink";

export function ImplementationDrawer({
  programId,
  memberName,
  coachName,
  today,
  timezone,
  membershipEnd,
  sessions,
}: {
  programId: string;
  memberName: string;
  coachName: string | null;
  today: string;
  timezone: string;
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
        className="mt-3 inline-flex h-10 cursor-pointer items-center rounded-full bg-brand px-4 text-[14px] font-semibold text-white transition-colors hover:bg-brand-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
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
  today,
  timezone,
  coachName,
  membershipEnd,
  sessions,
  onCancel,
}: {
  programId: string;
  today: string;
  timezone: string;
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
  const [seriesId, setSeriesId] = useState("");
  const endDate = addDays(startDate, PROGRAM_WEEKS * 7 - 1);
  const series = seriesIn(sessions, timezone, startDate, endDate);
  const chosen = series.find((s) => s.seriesId === seriesId);
  const days = Array.from({ length: START_CHOICES }, (_, i) =>
    addDays(today, i),
  );
  const shortMembership = !!membershipEnd && membershipEnd < endDate;

  return (
    <form action={action} className="flex min-h-0 flex-1 flex-col">
      <input type="hidden" name="startDate" value={startDate} />
      <input type="hidden" name="seriesId" value={chosen ? seriesId : ""} />
      <div className="flex flex-1 flex-col gap-7 overflow-y-auto px-6 py-6">
        <fieldset className="flex flex-col gap-3">
          <legend className={`${sectionTitle} mb-1`}>
            1. Pilih tanggal mulai
          </legend>
          <p className="text-[14px] leading-snug text-muted">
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
                    className={`text-[11px] font-semibold uppercase ${selected ? "text-white/80" : "text-muted"}`}
                  >
                    {day === today ? "Hari ini" : weekday.format(asDate(day))}
                  </span>
                  <span className="text-[14px] font-semibold tabular-nums">
                    {dayMonth.format(asDate(day))}
                  </span>
                </label>
              );
            })}
          </div>
          <dl className="grid grid-cols-2 gap-3 rounded-2xl bg-fill px-4 py-3 text-[14px]">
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
              className="rounded-2xl bg-warning-tint px-4 py-3 text-[14px] leading-snug text-warning"
            >
              <span className="font-semibold">
                Membership berakhir {formatBirthDate(membershipEnd)}
              </span>
              , sebelum program selesai. Coaching setelah tanggal itu baru bisa
              dipesan bila member memperpanjang membership.
            </p>
          )}
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className={`${sectionTitle} mb-1`}>
            2. Sesi komunitas mingguan (opsional)
          </legend>
          <p className="text-[14px] leading-snug text-muted">
            2 jam di Hub: 1 jam edukasi, lalu 1 jam latihan bersama. Member
            langsung terdaftar di setiap sesi seri ini selama periode program.
          </p>
          <SeriesOption
            label="Tanpa sesi komunitas"
            description="Tambahkan member ke sesi komunitas nanti dari aplikasi, tab Jadwal."
            checked={!chosen}
            onSelect={() => setSeriesId("")}
          />
          {series.map((s) => (
            <SeriesOption
              key={s.seriesId}
              label={s.first.educationTopic}
              description={
                s.inPeriod > 0
                  ? `${formatScheduleTime(s.first.startsAt)} · ${s.first.location} · ${s.inPeriod} sesi dalam periode program`
                  : "Tidak ada sesi dalam periode program ini"
              }
              detail={`Latihan: ${s.first.exerciseFocus}`}
              disabled={s.inPeriod === 0}
              checked={seriesId === s.seriesId}
              onSelect={() => setSeriesId(s.seriesId)}
            />
          ))}
          {series.length === 0 && (
            <p className="rounded-2xl border border-dashed border-field px-4 py-3 text-[14px] leading-snug text-muted">
              Belum ada sesi komunitas mendatang di Hub ini. Buat seri mingguan
              di aplikasi (tab Jadwal → Sesi komunitas), atau lanjutkan tanpa
              sesi komunitas.
            </p>
          )}
        </fieldset>

        <section className="flex flex-col gap-2">
          <h3 className={sectionTitle}>Setelah disimpan</h3>
          <ul className="flex flex-col gap-2 text-[14px] leading-snug text-ink">
            <Outcome>
              Status program menjadi <strong>Berjalan</strong> mulai{" "}
              {formatBirthDate(startDate)}.
            </Outcome>
            <Outcome>
              Member memilih sendiri jam coaching 1:1 (15 menit, 1× per minggu)
              {coachName ? ` bersama ${coachName}` : ""} di aplikasi.
            </Outcome>
            <Outcome>
              {chosen
                ? `Member terdaftar di ${chosen.inPeriod} sesi komunitas "${chosen.first.educationTopic}".`
                : "Member belum terdaftar di sesi komunitas."}
            </Outcome>
            <Outcome>Member dan Health Coach mendapat notifikasi.</Outcome>
          </ul>
        </section>
      </div>

      <footer className="flex flex-col gap-3 border-t border-line px-6 py-4">
        {state.error && (
          <p role="alert" className="text-[14px] text-danger">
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

function SeriesOption({
  label,
  description,
  detail,
  checked,
  disabled,
  onSelect,
}: {
  label: string;
  description: string;
  detail?: string;
  checked: boolean;
  disabled?: boolean;
  onSelect: () => void;
}) {
  return (
    <label
      className={`flex gap-3 rounded-2xl border px-4 py-3 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand ${
        disabled
          ? "cursor-not-allowed border-line opacity-50"
          : checked
            ? "cursor-pointer border-brand bg-brand-tint/50"
            : "cursor-pointer border-field hover:border-brand/50"
      }`}
    >
      <input
        type="radio"
        name="series"
        checked={checked}
        disabled={disabled}
        onChange={onSelect}
        className="mt-1 size-4 accent-[var(--color-brand)]"
      />
      <span className="flex flex-col gap-0.5">
        <span className="text-[15px] font-semibold text-ink">{label}</span>
        <span className="text-[13px] text-muted">{description}</span>
        {detail && <span className="text-[13px] text-muted">{detail}</span>}
      </span>
    </label>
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
