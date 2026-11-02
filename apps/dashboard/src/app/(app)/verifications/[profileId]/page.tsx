import {
  AGREEMENT_DOCUMENTS,
  AgreementType,
  ScheduleType,
  type CoachView,
  type CommunityEventView,
  type HubView,
  type ProfileView,
  type RegistrationDocumentView,
  type ScheduleView,
} from "@repo/contracts";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Badge, Card, Field, PageTitle } from "@/components/ui";
import {
  ageFrom,
  formatBirthDate,
  formatDate,
  formatDateTime,
  formatDueDate,
  formatRupiah,
  formatScheduleTime,
} from "@/lib/format";
import { addDays, todayIn, wallToIso } from "@/lib/calendar";
import { gateway, GatewayError, staffApi } from "@/lib/gateway";
import {
  COMMUNICATION_PREFERENCE_LABEL,
  ELIGIBILITY_LABEL,
  HEALTH_STATUS_LABEL,
  HEALTH_STATUS_TONE,
  INVOICE_STATUS_LABEL,
  INVOICE_STATUS_TONE,
  PERIOD_LABEL,
  SCHEDULE_TYPE_LABEL,
  SEX_LABEL,
  STATUS_LABEL,
  STATUS_TONE,
} from "@/lib/labels";

import { requireRole, VERIFIER_ROLES } from "@/lib/me";
import { newScheduleHref } from "@/lib/schedules";

import { DecisionPanel } from "./decision-panel";
import { ImplementationDrawer } from "./implementation-drawer";
import { RegistrationTimeline } from "./registration-timeline";
import { ScheduleDrawer } from "./schedule-drawer";

export default async function VerificationDetail({
  params,
}: {
  params: Promise<{ profileId: string }>;
}) {
  await requireRole(...VERIFIER_ROLES);
  const { profileId } = await params;
  const profile = await staffApi<ProfileView>(
    `/v1/registrations/${profileId}`,
  ).catch((error: unknown) => {
    if (error instanceof GatewayError && error.status === 404) notFound();
    throw error;
  });
  const screening = profile.screening;
  const awaitingScreening = screening?.status === "MENUNGGU_SKRINING";
  const schedules =
    profile.membership || awaitingScreening
      ? (
          await staffApi<{ items: ScheduleView[] }>(
            `/v1/schedules?${new URLSearchParams({ profileId: profile.profileId, status: "TERJADWAL" })}`,
          )
        ).items
      : [];
  const coaches = profile.membership
    ? (
        await staffApi<{ items: CoachView[] }>(
          `/v1/coaches?hubId=${profile.hubId}`,
        )
      ).items
    : [];
  const verifying =
    profile.status === "MENUNGGU_VERIFIKASI" && profile.documentsComplete;
  const doctors =
    awaitingScreening || verifying
      ? (
          await staffApi<{ items: CoachView[] }>(
            `/v1/doctors?hubId=${profile.hubId}`,
          )
        ).items
      : [];
  const hub =
    profile.membership || awaitingScreening || verifying
      ? (await gateway<{ items: HubView[] }>("/v1/hubs")).items.find(
          (h) => h.id === profile.hubId,
        )
      : undefined;
  const timezone = hub?.timezone ?? "Asia/Jakarta";
  const today = todayIn(timezone);
  const screeningVisit = schedules.find((s) => s.type === "SKRINING");
  const readyToSchedule =
    profile.program?.status === "MENUNGGU_JADWAL" && !!profile.membership;
  const sessions = readyToSchedule
    ? (
        await staffApi<{ items: CommunityEventView[] }>(
          `/v1/community-events?${new URLSearchParams({ hubId: profile.hubId, from: wallToIso(today, timezone) })}`,
        )
      ).items.filter((e) => e.status === "TERJADWAL")
    : [];

  return (
    <>
      <Link
        href={`/verifications?status=${profile.status}`}
        className="mb-6 inline-block text-[15px] text-muted hover:text-ink"
      >
        ← Kembali ke daftar
      </Link>
      <PageTitle subtitle={profile.memberNumber ?? "Calon Member"}>
        {profile.fullName}
      </PageTitle>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="flex flex-col gap-6">
          <Card title="Data pendaftar">
            <dl>
              <Field
                label="Status"
                value={
                  <Badge tone={STATUS_TONE[profile.status]}>
                    {STATUS_LABEL[profile.status]}
                  </Badge>
                }
              />
              <Field label="Nama lengkap" value={profile.fullName} />
              <Field
                label="Tanggal lahir"
                value={`${formatBirthDate(profile.birthDate)} (${ageFrom(profile.birthDate)} tahun)`}
              />
              <Field label="Jenis kelamin" value={SEX_LABEL[profile.sex]} />
              <Field label="Nomor HP" value={profile.phone} />
              <Field label="Hub" value={profile.hubName} />
              <Field
                label="Tanggal daftar"
                value={formatDateTime(profile.createdAt)}
              />
              {profile.verifiedAt && (
                <Field
                  label="Diverifikasi"
                  value={formatDate(profile.verifiedAt)}
                />
              )}
              {profile.nik && <Field label="NIK" value={profile.nik} />}
            </dl>
          </Card>

          <DocumentsCard
            documents={profile.documents}
            motivationNote={profile.motivationNote}
          />

          {profile.status === "MENUNGGU_VERIFIKASI" && profile.reappliedAt && (
            <Card title="Pengajuan ulang">
              <dl>
                <Field
                  label="Diajukan ulang"
                  value={formatDateTime(profile.reappliedAt)}
                />
                {profile.rejectionReason && (
                  <Field
                    label="Alasan penolakan sebelumnya"
                    value={profile.rejectionReason}
                  />
                )}
              </dl>
            </Card>
          )}

          {profile.status === "DITOLAK" && (
            <Card title="Alasan penolakan">
              <p className="text-[15px] leading-relaxed">
                {profile.rejectionReason}
              </p>
            </Card>
          )}

          {screening && (
            <Card title="Skrining awal">
              <dl>
                <Field
                  label="Status"
                  value={
                    screening.healthStatus ? (
                      <Badge tone={HEALTH_STATUS_TONE[screening.healthStatus]}>
                        {HEALTH_STATUS_LABEL[screening.healthStatus]}
                      </Badge>
                    ) : (
                      <Badge tone={screening.overdue ? "warning" : "primary"}>
                        {screening.overdue
                          ? "Lewat tenggat"
                          : "Menunggu dokter"}
                      </Badge>
                    )
                  }
                />
                {screening.eligibility && (
                  <Field
                    label="Kelayakan"
                    value={ELIGIBILITY_LABEL[screening.eligibility]}
                  />
                )}
                {screening.status === "MENUNGGU_SKRINING" && (
                  <>
                    <Field
                      label="Tenggat"
                      value={formatDueDate(screening.dueAt)}
                    />
                    <Field
                      label="Dokter"
                      value={
                        screeningVisit?.officer.name ?? (
                          <span className="text-muted">
                            Dipilih saat menjadwalkan
                          </span>
                        )
                      }
                    />
                  </>
                )}
                <Field
                  label="Informasi kesehatan member"
                  value={
                    screening.healthInfoSubmitted
                      ? "Sudah diisi"
                      : "Belum diisi"
                  }
                />
              </dl>
            </Card>
          )}
          {profile.membership && (
            <Card title="Membership & Paspor Sehat">
              <dl>
                <Field
                  label="Paket"
                  value={`${profile.membership.packageName} · ${PERIOD_LABEL[profile.membership.period]}`}
                />
                <Field
                  label="Berlaku"
                  value={`${formatBirthDate(profile.membership.startDate)} – ${formatBirthDate(profile.membership.endDate)}`}
                />
                <Field
                  label="Status"
                  value={
                    <Badge
                      tone={
                        profile.membership.status === "AKTIF"
                          ? "success"
                          : "neutral"
                      }
                    >
                      {profile.membership.status === "AKTIF"
                        ? "Aktif"
                        : "Berakhir"}
                    </Badge>
                  }
                />
                <Field
                  label="Nomor paspor"
                  value={profile.membership.passportNumber}
                />
                <Field
                  label="Health Coach"
                  value={
                    profile.membership.coach?.name ?? "Belum dipilih member"
                  }
                />
                <Field
                  label="Onboarding"
                  value={
                    profile.membership.onboardingCompletedAt ? (
                      <Badge tone="success">
                        Selesai{" "}
                        {formatDate(profile.membership.onboardingCompletedAt)}
                      </Badge>
                    ) : (
                      <Badge>Belum</Badge>
                    )
                  }
                />
              </dl>
              <div className="mt-5 flex flex-col gap-4">
                <Link
                  href={`/passports/${profile.membership.passportId}`}
                  className="text-[15px] font-semibold text-brand hover:underline"
                >
                  Lihat & cetak Paspor Sehat
                </Link>
              </div>
            </Card>
          )}

          {(profile.membership || awaitingScreening) && (
            <Card
              title={profile.membership ? "Jadwal" : "Jadwal skrining di Hub"}
            >
              {schedules.length === 0 ? (
                <p className="text-[15px] text-muted">
                  {profile.membership
                    ? "Belum ada jadwal mendatang."
                    : "Belum ada jadwal kedatangan. Skrining awal dilakukan dokter di Hub."}
                </p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {schedules.map((s) => (
                    <li
                      key={s.scheduleId}
                      className="rounded-2xl bg-fill px-5 py-3 text-[15px]"
                    >
                      <p className="font-semibold">
                        {SCHEDULE_TYPE_LABEL[s.type]}
                      </p>
                      <p className="text-[13px] text-muted">
                        {formatScheduleTime(s.startsAt)} · {s.location} ·{" "}
                        {s.type === "SKRINING"
                          ? `Dokter: ${s.officer.name}`
                          : s.officer.name}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              {!profile.membership && screeningVisit ? (
                <Link
                  href="/schedules"
                  className="mt-4 inline-block text-[15px] font-semibold text-brand hover:underline"
                >
                  Ubah atau batalkan di halaman Jadwal
                </Link>
              ) : (
                <ScheduleDrawer
                  triggerLabel={
                    profile.membership
                      ? "Buat jadwal"
                      : "Jadwalkan skrining di Hub"
                  }
                  title={
                    profile.membership ? "Buat jadwal" : "Jadwal skrining awal"
                  }
                  memberName={`${profile.fullName}${profile.memberNumber ? ` · ${profile.memberNumber}` : ""}`}
                  calendarHref={newScheduleHref(
                    profile.profileId,
                    profile.fullName,
                    profile.membership ? "BASELINE" : "SKRINING",
                  )}
                  profileId={profile.profileId}
                  types={
                    profile.membership
                      ? ScheduleType.options.filter(
                          (t) => t !== "SKRINING" && t !== "SESI_COACHING",
                        )
                      : ["SKRINING"]
                  }
                  defaultType={profile.membership ? "BASELINE" : "SKRINING"}
                  defaultDate={addDays(today, 1)}
                  defaultTime="09:00"
                  minDate={today}
                  today={today}
                  timezone={timezone}
                  coaches={profile.membership ? coaches : null}
                  doctors={awaitingScreening ? doctors : null}
                  defaultLocation={hub?.name.replace(" (DRAF)", "") ?? ""}
                />
              )}
            </Card>
          )}

          {(profile.address || profile.emergencyContact) && (
            <Card title="Data diri & kontak darurat">
              <dl>
                <Field label="Alamat" value={profile.address} />
                <Field
                  label="Preferensi komunikasi"
                  value={
                    profile.communicationPreference
                      ? COMMUNICATION_PREFERENCE_LABEL[
                          profile.communicationPreference
                        ]
                      : null
                  }
                />
                {profile.emergencyContact && (
                  <Field
                    label="Kontak darurat"
                    value={`${profile.emergencyContact.name} (${profile.emergencyContact.relationship}) · ${profile.emergencyContact.phone}`}
                  />
                )}
              </dl>
            </Card>
          )}

          {profile.invoice && (
            <Card title="Tagihan">
              <dl>
                <Field
                  label="Status"
                  value={
                    <Badge tone={INVOICE_STATUS_TONE[profile.invoice.status]}>
                      {INVOICE_STATUS_LABEL[profile.invoice.status]}
                    </Badge>
                  }
                />
                <Field
                  label="Paket"
                  value={`${profile.invoice.packageName} · ${PERIOD_LABEL[profile.invoice.period]}`}
                />
                <Field
                  label="Total"
                  value={formatRupiah(profile.invoice.total)}
                />
              </dl>
              <Link
                href={`/payments/${profile.invoice.invoiceId}`}
                className="mt-4 inline-block text-[15px] font-semibold text-brand hover:underline"
              >
                Buka tagihan {profile.invoice.invoiceNumber}
              </Link>
            </Card>
          )}

          {screening?.eligibility && (
            <Card title="Ketentuan & persetujuan">
              <dl>
                {AgreementType.options.map((type) => {
                  const doc = AGREEMENT_DOCUMENTS[type];
                  const record = profile.agreements.find(
                    (a) => a.type === type,
                  );
                  const current = record?.version === doc.version;
                  return (
                    <Field
                      key={type}
                      label={
                        doc.required ? doc.title : `${doc.title} (opsional)`
                      }
                      value={
                        !record ? (
                          <Badge>Belum</Badge>
                        ) : record.accepted ? (
                          <span className="inline-flex items-center gap-2">
                            <Badge tone={current ? "success" : "warning"}>
                              {current ? "Disetujui" : "Versi lama"}
                            </Badge>
                            <span className="text-[13px] text-muted">
                              {formatDateTime(record.decidedAt)}
                            </span>
                          </span>
                        ) : (
                          <Badge tone={doc.required ? "danger" : "neutral"}>
                            Tidak disetujui
                          </Badge>
                        )
                      }
                    />
                  );
                })}
              </dl>
              {profile.agreements.find((a) => a.notes)?.notes && (
                <p className="mt-4 rounded-2xl bg-fill px-5 py-4 text-[15px] leading-relaxed">
                  <span className="mb-1 block text-[13px] font-semibold text-muted">
                    Pertanyaan dari member
                  </span>
                  {profile.agreements.find((a) => a.notes)?.notes}
                </p>
              )}
            </Card>
          )}
        </div>

        <aside className="flex flex-col gap-6">
          {profile.status === "MENUNGGU_VERIFIKASI" && (
            <DecisionPanel
              profileId={profile.profileId}
              fullName={profile.fullName}
              birthDate={formatBirthDate(profile.birthDate)}
              documentsComplete={profile.documentsComplete}
              doctors={doctors}
              today={today}
              timezone={timezone}
              defaultLocation={hub?.name.replace(" (DRAF)", "") ?? ""}
            />
          )}
          <RegistrationTimeline
            profile={profile}
            screeningVisit={screeningVisit}
            implementationAction={
              readyToSchedule &&
              profile.program && (
                <ImplementationDrawer
                  programId={profile.program.programId}
                  memberName={profile.fullName}
                  coachName={profile.program.coach?.name ?? null}
                  today={today}
                  timezone={timezone}
                  membershipEnd={profile.membership?.endDate ?? null}
                  sessions={sessions.map((e) => ({
                    seriesId: e.seriesId,
                    startsAt: e.startsAt,
                    educationTopic: e.educationTopic,
                    exerciseFocus: e.exerciseFocus,
                    location: e.location,
                  }))}
                />
              )
            }
          />
        </aside>
      </div>
    </>
  );
}

function DocumentsCard({
  documents,
  motivationNote,
}: {
  documents: RegistrationDocumentView[];
  motivationNote: string | null;
}) {
  const ktp = documents.find((d) => d.type === "KTP");
  const video = documents.find((d) => d.type === "VIDEO_MOTIVASI");
  const letter = documents.find((d) => d.type === "DOKUMEN_KESEHATAN");
  return (
    <Card title="KTP & video perkenalan">
      <div className="grid gap-6 md:grid-cols-2">
        <figure className="flex flex-col gap-2">
          <figcaption className="text-[13px] font-semibold text-muted">
            Foto KTP
          </figcaption>
          {ktp?.downloadUrl ? (
            <a href={ktp.downloadUrl} target="_blank" rel="noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL, not a static asset */}
              <img
                src={ktp.downloadUrl}
                alt="Foto KTP calon member"
                className="max-h-[320px] w-auto rounded-2xl border border-line"
              />
            </a>
          ) : (
            <p className="text-[15px] text-muted">Belum diunggah</p>
          )}
        </figure>
        <figure className="flex flex-col gap-2">
          <figcaption className="text-[13px] font-semibold text-muted">
            Video perkenalan: kenapa ingin bergabung
          </figcaption>
          {video?.downloadUrl ? (
            <video
              src={video.downloadUrl}
              controls
              preload="metadata"
              className="max-h-[320px] w-full rounded-2xl border border-line bg-ink"
            />
          ) : (
            <p className="text-[15px] text-muted">Belum diunggah</p>
          )}
        </figure>
        {letter?.downloadUrl && (
          <figure className="flex flex-col gap-2">
            <figcaption className="text-[13px] font-semibold text-muted">
              Surat dokter
            </figcaption>
            <a href={letter.downloadUrl} target="_blank" rel="noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL, not a static asset */}
              <img
                src={letter.downloadUrl}
                alt="Surat dokter calon member"
                className="max-h-[320px] w-auto rounded-2xl border border-line"
              />
            </a>
          </figure>
        )}
      </div>
      {motivationNote && (
        <p className="mt-5 rounded-2xl bg-fill px-5 py-4 text-[15px] leading-relaxed">
          <span className="mb-1 block text-[13px] font-semibold text-muted">
            Catatan motivasi dari Admin Hub
          </span>
          {motivationNote}
        </p>
      )}
    </Card>
  );
}
