import {
  AGREEMENT_DOCUMENTS,
  type HubTimezone,
  type ProfileView,
  type ProgramStatus,
  type ScheduleView,
} from "@repo/contracts";

import type { ReactNode } from "react";

import { Card } from "@repo/ui/web";
import {
  formatBirthDate,
  formatDateTime,
  formatDayTime,
  formatRupiah,
} from "@/lib/format";
import {
  ELIGIBILITY_LABEL,
  HEALTH_STATUS_LABEL,
  PERIOD_LABEL,
} from "@/lib/labels";

type State = "done" | "active" | "attention" | "upcoming";
type Owner = "member" | "Admin Hub" | "dokter";

type Event = { label: string; at?: string | null; problem?: boolean };

type Step = {
  title: string;
  blocked?: string | null;
  action?: ReactNode;
  state: State;
  at?: string | null;
  detail?: string | null;
  waiting?: { owner: Owner; note?: string | null };
  events?: Event[];
};

const APPROVED: ProgramStatus[] = [
  "PILIH_COACH",
  "MENUNGGU_JADWAL",
  "BERJALAN",
];
const COACH_CHOSEN: ProgramStatus[] = ["MENUNGGU_JADWAL", "BERJALAN"];

const PROGRAM_WAITING: Partial<Record<ProgramStatus, Step["waiting"]>> = {
  MENUNGGU_PROGRAM: { owner: "dokter", note: "Menyusun program" },
  MENUNGGU_PERSETUJUAN: { owner: "member", note: "Meninjau program" },
  PERLU_REVISI: { owner: "dokter", note: "Merevisi program" },
};

const latest = (dates: (string | null | undefined)[]) =>
  dates
    .filter((d): d is string => !!d)
    .sort()
    .at(-1) ?? null;

const stateOf = (done: boolean, ready: boolean, attention = false): State =>
  done ? "done" : !ready ? "upcoming" : attention ? "attention" : "active";

const implementationBlocked = (p: ProfileView) => {
  const program = p.program;
  if (!program) return null;
  if (!APPROVED.includes(program.status))
    return "Bisa dibuat setelah member menyetujui program dan memilih Health Coach.";
  if (program.status === "PILIH_COACH")
    return "Bisa dibuat setelah member memilih Health Coach.";
  if (!p.membership)
    return "Bisa dibuat setelah pembayaran lunas dan membership aktif.";
  return null;
};

function buildSteps(
  p: ProfileView,
  timezone: HubTimezone,
  screeningVisit?: ScheduleView,
  implementationAction?: ReactNode,
): Step[] {
  const s = p.screening;
  const program = p.program;
  const invoice = p.invoice;
  const membership = p.membership;
  const eligible =
    s?.eligibility === "LAYAK" || s?.eligibility === "LAYAK_BERSYARAT";

  const documentsDone =
    p.documentsComplete || p.status !== "MENUNGGU_VERIFIKASI";
  const verified = p.status === "TERVERIFIKASI";
  const screened = s?.status === "SELESAI";
  const programApproved = !!program && APPROVED.includes(program.status);
  const paid = invoice?.status === "LUNAS";
  const proofPending = invoice?.status === "MENUNGGU_VERIFIKASI";

  const rounds = [...(program?.history ?? [])].reverse();
  const approval = rounds.find((r) => r.decision === "DISETUJUI");

  return [
    {
      title: "Akun dibuat",
      state: "done",
      at: p.createdAt,
      detail: p.hubName,
    },
    {
      title: "Foto KTP & video perkenalan",
      state: stateOf(documentsDone, true),
      at: latest(
        p.documents
          .filter((d) => d.type !== "DOKUMEN_KESEHATAN")
          .map((d) => d.uploadedAt),
      ),
      waiting: { owner: "member", note: "Mengunggah dokumen" },
    },
    {
      title: "Verifikasi data",
      state: stateOf(verified, documentsDone, p.status === "DITOLAK"),
      at: p.verifiedAt,
      detail: p.memberNumber && `Member ID ${p.memberNumber}`,
      waiting:
        p.status === "DITOLAK"
          ? {
              owner: "member",
              note: `Ditolak: ${p.rejectionReason ?? "tanpa alasan"}`,
            }
          : { owner: "Admin Hub", note: "Memeriksa KTP & video" },
      events: p.reappliedAt
        ? [
            ...(p.rejectionReason
              ? [{ label: `Ditolak: ${p.rejectionReason}`, problem: true }]
              : []),
            { label: "Diajukan ulang", at: p.reappliedAt },
          ]
        : undefined,
    },
    {
      title: "Skrining awal di Hub",
      state: stateOf(screened, verified && !!s, !!s?.overdue),
      at: s?.decidedAt,
      detail:
        s?.healthStatus && s.eligibility
          ? `${HEALTH_STATUS_LABEL[s.healthStatus]} · ${ELIGIBILITY_LABEL[s.eligibility]}`
          : null,
      waiting: {
        owner: "dokter",
        note: s?.overdue
          ? `Lewat tenggat ${formatDayTime(s.dueAt, timezone)}`
          : s && `Tenggat ${formatDayTime(s.dueAt, timezone)}`,
      },
      events: s
        ? [
            {
              label: s.healthInfoSubmitted
                ? "Informasi kesehatan diisi member"
                : "Informasi kesehatan belum diisi member",
              at: s.healthInfo?.submittedAt,
            },
            ...(screeningVisit && !screened
              ? [
                  {
                    label: `Dijadwalkan ${formatDayTime(screeningVisit.startsAt, timezone)}`,
                  },
                ]
              : []),
          ]
        : undefined,
    },
    {
      title: "Ketentuan & persetujuan",
      state: stateOf(p.agreementsComplete, screened, screened && !eligible),
      at: p.agreementsComplete
        ? latest(
            p.agreements
              .filter((a) => AGREEMENT_DOCUMENTS[a.type].required)
              .map((a) => a.decidedAt),
          )
        : null,
      waiting:
        screened && !eligible && s?.eligibility
          ? {
              owner: "dokter",
              note: `Belum bisa lanjut: ${ELIGIBILITY_LABEL[s.eligibility]}`,
            }
          : { owner: "member", note: "Membaca dan menyetujui dokumen" },
    },
    {
      title: "Program dari dokter",
      state: stateOf(
        programApproved,
        !!program,
        program?.status === "PERLU_REVISI",
      ),
      at: approval?.decidedAt,
      detail: rounds.length > 1 ? `${rounds.length} versi` : null,
      waiting: program ? PROGRAM_WAITING[program.status] : undefined,
      events: program
        ? [
            { label: "Order program dibuat", at: program.orderedAt },
            ...rounds.flatMap((r) => [
              { label: `Versi ${r.version} dikirim dokter`, at: r.sentAt },
              ...(r.decision
                ? [
                    {
                      label:
                        r.decision === "DITOLAK"
                          ? "Ditolak member"
                          : "Disetujui member",
                      at: r.decidedAt,
                      problem: r.decision === "DITOLAK",
                    },
                  ]
                : []),
            ]),
          ]
        : undefined,
    },
    {
      title: "Pilih Health Coach",
      state: stateOf(
        !!program && COACH_CHOSEN.includes(program.status),
        programApproved,
      ),
      at: program?.coachChosenAt,
      detail: program?.coach?.name,
      waiting: { owner: "member", note: "Memilih Health Coach di Hub" },
    },
    {
      title: "Data diri & kontak darurat",
      state: stateOf(p.passportDataComplete, p.agreementsComplete),
      waiting: { owner: "member", note: "Melengkapi alamat & kontak darurat" },
    },
    {
      title: "Pembayaran",
      state: stateOf(
        paid,
        p.agreementsComplete && p.passportDataComplete,
        proofPending && !!invoice?.overdue,
      ),
      at: invoice?.paidAt,
      detail:
        invoice && `${invoice.invoiceNumber} · ${formatRupiah(invoice.total)}`,
      waiting: proofPending
        ? {
            owner: "Admin Hub",
            note: `Memeriksa bukti bayar${invoice?.verificationDueAt ? ` · tenggat ${formatDayTime(invoice.verificationDueAt, timezone)}` : ""}`,
          }
        : {
            owner: "member",
            note: invoice ? "Membayar tagihan" : "Memilih paket",
          },
      events: invoice
        ? [
            { label: "Tagihan dibuat", at: invoice.createdAt },
            ...[...invoice.proofs]
              .sort((a, b) => a.uploadedAt.localeCompare(b.uploadedAt))
              .flatMap((proof) => [
                { label: "Bukti bayar diunggah", at: proof.uploadedAt },
                ...(proof.status === "DITOLAK"
                  ? [
                      {
                        label: `Bukti ditolak${proof.rejectionReason ? `: ${proof.rejectionReason}` : ""}`,
                        at: proof.reviewedAt,
                        problem: true,
                      },
                    ]
                  : []),
              ]),
          ]
        : undefined,
    },
    {
      title: "Membership & Paspor Sehat",
      state: stateOf(!!membership, paid),
      at: membership?.issuedAt,
      detail:
        membership &&
        `${membership.packageName} · ${PERIOD_LABEL[membership.period]}\n${formatBirthDate(membership.startDate)} – ${formatBirthDate(membership.endDate)}`,
    },
    {
      title: "Onboarding member",
      state: stateOf(!!membership?.onboardingCompletedAt, !!membership),
      at: membership?.onboardingCompletedAt,
      waiting: { owner: "member", note: "Membaca panduan member" },
    },
    {
      title: "Jadwal pelaksanaan program",
      state: stateOf(
        program?.status === "BERJALAN",
        program?.status === "MENUNGGU_JADWAL" && !!membership,
      ),
      at: program?.scheduledAt,
      detail:
        program?.startDate && program.endDate
          ? `${formatBirthDate(program.startDate)} – ${formatBirthDate(program.endDate)} · 12 minggu${program.coach ? `\nCoaching 1× per minggu bersama ${program.coach.name}` : ""}`
          : null,
      waiting: {
        owner: "Admin Hub",
        note: `Tetapkan tanggal mulai program 12 minggu${program?.coach ? ` bersama ${program.coach.name}` : ""}. Member lalu memilih jam coaching mingguan sendiri.`,
      },
      blocked: implementationBlocked(p),
      action: implementationAction,
    },
  ];
}

/** Each step's start is the latest earlier step that finished, so the gap shows where a member waited. */
const withStart = (steps: Step[]) =>
  steps.map((step, i) => ({
    ...step,
    since: latest(
      steps.slice(0, i).map((s) => (s.state === "done" ? s.at : null)),
    ),
  }));

const HOUR_MS = 3_600_000;

const elapsed = (from: string, to = Date.now()) => {
  const hours = Math.floor((to - Date.parse(from)) / HOUR_MS);
  if (hours < 1) return "< 1 jam";
  if (hours < 24) return `${hours} jam`;
  return `${Math.floor(hours / 24)} hari`;
};

const gap = (from: string, to: string) =>
  Date.parse(to) - Date.parse(from) >= HOUR_MS
    ? elapsed(from, Date.parse(to))
    : null;

const STATE_TEXT: Record<State, string> = {
  done: "Selesai",
  active: "Sedang berjalan",
  attention: "Perlu perhatian",
  upcoming: "Belum dimulai",
};

function Marker({ state }: { state: State }) {
  const base =
    "relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full";
  if (state === "done")
    return (
      <span className={`${base} bg-success text-white`}>
        <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden>
          <path
            d="M3.5 8.5l3 3 6-7"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  if (state === "attention")
    return (
      <span className={`${base} bg-danger text-white`}>
        <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden>
          <path
            d="M8 4v5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="8" cy="12" r="1.1" fill="currentColor" />
        </svg>
      </span>
    );
  if (state === "active")
    return (
      <span className={`${base} border-2 border-brand bg-white`}>
        <span className="size-2.5 rounded-full bg-brand" />
      </span>
    );
  return <span className={`${base} border-2 border-field bg-white`} />;
}

export function RegistrationTimeline({
  profile,
  timezone,
  screeningVisit,
  implementationAction,
}: {
  profile: ProfileView;
  timezone: HubTimezone;
  screeningVisit?: ScheduleView;
  implementationAction?: ReactNode;
}) {
  const steps = withStart(
    buildSteps(profile, timezone, screeningVisit, implementationAction),
  );
  const doneCount = steps.filter((s) => s.state === "done").length;

  return (
    <Card title="Riwayat pendaftaran">
      <div className="mb-5">
        <p className="text-md font-semibold text-ink tabular-nums">
          {doneCount} dari {steps.length} langkah selesai
        </p>
        <div
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-fill"
          role="progressbar"
          aria-label="Kemajuan pendaftaran"
          aria-valuemin={0}
          aria-valuemax={steps.length}
          aria-valuenow={doneCount}
        >
          <div
            className="h-full rounded-full bg-success"
            style={{ width: `${(doneCount / steps.length) * 100}%` }}
          />
        </div>
        <p className="mt-2 text-sm text-muted">
          Terdaftar {elapsed(profile.createdAt)} lalu
        </p>
      </div>

      <ol>
        {steps.map((step, i) => {
          const since = step.since;
          const open = step.state === "active" || step.state === "attention";
          const last = i === steps.length - 1;
          return (
            <li
              key={step.title}
              aria-current={open ? "step" : undefined}
              className="relative flex gap-3 pb-5 last:pb-0"
            >
              {!last && (
                <span
                  aria-hidden
                  className={`absolute top-6 bottom-0 left-2.75 w-0.5 ${step.state === "done" ? "bg-success/40" : "bg-line"}`}
                />
              )}
              <Marker state={step.state} />
              <div className="min-w-0 flex-1 pt-0.5">
                <div className="flex items-baseline justify-between gap-3">
                  <p
                    className={`text-md font-semibold ${step.state === "upcoming" ? "text-muted" : "text-ink"}`}
                  >
                    <span className="sr-only">{STATE_TEXT[step.state]}: </span>
                    {step.title}
                  </p>
                  {step.state === "done" &&
                    step.at &&
                    since &&
                    gap(since, step.at) && (
                      <span className="shrink-0 text-xs text-muted tabular-nums">
                        +{gap(since, step.at)}
                        <span className="sr-only">
                          {" "}
                          setelah langkah sebelumnya
                        </span>
                      </span>
                    )}
                </div>
                {step.state === "done" && step.at && (
                  <p className="text-sm text-muted tabular-nums">
                    {formatDateTime(step.at, timezone)}
                  </p>
                )}
                {step.detail && step.state !== "upcoming" && (
                  <p className="text-sm whitespace-pre-line text-ink [overflow-wrap:anywhere]">
                    {step.detail}
                  </p>
                )}
                {open && step.waiting && (
                  <div
                    className={`mt-1.5 rounded-xl px-3 py-2 text-sm leading-snug ${step.state === "attention" ? "bg-danger-tint text-danger" : "bg-brand-tint text-brand"}`}
                  >
                    <p className="font-semibold">
                      Menunggu {step.waiting.owner}
                      {since ? ` · ${elapsed(since)}` : ""}
                    </p>
                    {step.waiting.note && (
                      <p className="[overflow-wrap:anywhere]">
                        {step.waiting.note}
                      </p>
                    )}
                    {step.action}
                  </div>
                )}
                {step.state === "upcoming" && step.blocked && (
                  <p className="text-sm leading-snug text-muted">
                    {step.blocked}
                  </p>
                )}
                {step.events && step.events.length > 0 && (
                  <ul className="mt-2 flex flex-col gap-1 border-l-2 border-line pl-3">
                    {step.events.map((e, j) => (
                      <li
                        key={j}
                        className={`text-sm leading-snug [overflow-wrap:anywhere] ${e.problem ? "text-danger" : "text-muted"}`}
                      >
                        {e.label}
                        {e.at && (
                          <span className="tabular-nums">
                            {" "}
                            · {formatDateTime(e.at, timezone)}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
