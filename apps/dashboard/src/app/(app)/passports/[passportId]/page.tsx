import type { HealthStatus, PassportPrintView } from "@repo/contracts";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { formatBirthDate, formatDate } from "@/lib/format";
import { GatewayError, staffApi } from "@/lib/gateway";
import { COMMUNICATION_PREFERENCE_LABEL, DIRECTIVE_LABEL } from "@/lib/labels";
import { requireRole, VERIFIER_ROLES } from "@/lib/me";

import { PrintButton } from "./print-button";

const GREEN = "#2f6b2a";
const PURPLE = "#5e1a86";

const STATUSES: { value: HealthStatus; label: string; color: string }[] = [
  { value: "HIJAU", label: "HIJAU — SEHAT", color: "#3e9a45" },
  { value: "KUNING", label: "KUNING — SEHAT DENGAN RISIKO", color: "#d9a520" },
  { value: "MERAH", label: "MERAH — SAKIT", color: "#c6283a" },
];

function Sheet({ children, number }: { children: ReactNode; number?: number }) {
  return (
    <section className="passport-page relative mx-auto flex h-[210mm] w-[148mm] flex-col overflow-hidden bg-white shadow-[0_8px_30px_rgba(0,0,0,0.08)] print:shadow-none">
      {number !== undefined && (
        <>
          <div
            className="h-[6mm] w-full"
            style={{
              background: `linear-gradient(90deg, ${GREEN}, #9bc23c 55%, ${PURPLE})`,
            }}
          />
          <Image
            src="/logo.png"
            alt=""
            width={44}
            height={44}
            className="absolute right-[10mm] top-[10mm]"
          />
        </>
      )}
      <div className="flex flex-1 flex-col px-[12mm] py-[10mm]">{children}</div>
      {number !== undefined && (
        <p className="absolute bottom-[6mm] right-[10mm] text-[11px] text-[#9b9ba1]">
          {number}
        </p>
      )}
    </section>
  );
}

function Eyebrow({ children }: { children: string }) {
  return (
    <p
      className="text-[11px] font-bold tracking-[0.18em]"
      style={{ color: GREEN }}
    >
      {children}
    </p>
  );
}

function Heading({ children }: { children: string }) {
  return (
    <h2
      className="mb-6 mt-1 font-serif text-[30px] font-bold leading-tight"
      style={{ color: GREEN, fontFamily: "Georgia, serif" }}
    >
      {children}
    </h2>
  );
}

function Line({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex items-end gap-3 py-[2.2mm]">
      <span className="shrink-0 text-[13px] font-semibold text-ink">
        {label}
      </span>
      <span className="min-h-[18px] flex-1 border-b border-[#9cc7a1] pb-[1px] text-[13px] text-ink">
        {value ?? ""}
      </span>
    </div>
  );
}

function Note({ title, children }: { title: string; children: string }) {
  return (
    <div className="mt-6 rounded-xl bg-[#edf4ea] px-5 py-4">
      <p className="text-[13px] font-bold" style={{ color: GREEN }}>
        {title}
      </p>
      <p className="mt-1 text-[12px] leading-relaxed text-ink">{children}</p>
    </div>
  );
}

export default async function PassportPrintPage({
  params,
}: {
  params: Promise<{ passportId: string }>;
}) {
  await requireRole(...VERIFIER_ROLES);
  const { passportId } = await params;
  const p = await staffApi<PassportPrintView>(
    `/v1/passports/${passportId}`,
  ).catch((error: unknown) => {
    if (error instanceof GatewayError && error.status === 404) notFound();
    throw error;
  });
  const period = `${formatBirthDate(p.startDate)} – ${formatBirthDate(p.endDate)}`;

  return (
    <>
      <style>{`@page { size: A5; margin: 0 } @media print { .passport-page { break-after: page } }`}</style>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div>
          <Link
            href="/verifications?status=TERVERIFIKASI"
            className="text-[15px] text-muted hover:text-ink"
          >
            ← Kembali
          </Link>
          <h1 className="mt-2 text-[30px] font-medium tracking-[-0.5px]">
            Paspor Sehat {p.passportNumber}
          </h1>
          <p className="text-[15px] text-muted">
            Ukuran A5. Tempel pas foto 3×4 setelah dicetak; pembatasan dan tanda
            tangan diisi dokter/petugas.
          </p>
        </div>
        <PrintButton />
      </div>

      <div className="flex flex-col gap-8 print:gap-0">
        <Sheet>
          <div
            className="-mx-[12mm] -my-[10mm] flex flex-1 flex-col items-center px-[12mm] pt-[18mm] text-center text-white"
            style={{
              background: `linear-gradient(165deg, #1d4a1f 0%, #2f5f2b 45%, #3a2a5e 75%, ${PURPLE} 100%)`,
            }}
          >
            <div className="rounded-3xl bg-white p-4">
              <Image
                src="/logo.png"
                alt="LongevityHub"
                width={110}
                height={110}
              />
            </div>
            <p className="mt-8 text-[12px] font-bold uppercase tracking-[0.2em]">
              {p.packageName.replace(" (DRAF)", "")}
            </p>
            <h2
              className="mt-8 text-[52px] font-bold leading-[1.02]"
              style={{ fontFamily: "Georgia, serif" }}
            >
              PASPOR
              <br />
              <span className="text-[#b5d94a]">SEHAT</span>
              <br />
              MEMBER
            </h2>
            <div className="mt-8 h-px w-40 bg-white/60" />
            <p className="mt-5 text-[15px] font-semibold tracking-[0.15em]">
              Sehat • Aktif • Mandiri
            </p>
            <p className="mt-12 text-[13px] text-white/80">Nama Member</p>
            <p className="mt-2 w-[85%] border-b border-white/70 pb-2 text-[18px] font-semibold">
              {p.fullName}
            </p>
          </div>
        </Sheet>

        <Sheet number={2}>
          <Eyebrow>MILIK MEMBER</Eyebrow>
          <Heading>Paspor Sehat Ini Milik</Heading>
          <div className="flex gap-6">
            <div className="flex-1">
              <Line label="Nama Lengkap" value={p.fullName} />
              <Line label="Nomor Paspor" value={p.passportNumber} />
              <Line label="Member ID" value={p.memberNumber} />
              <Line label="Periode Program" value={period} />
              <Line label="Health Coach" value={p.coachName} />
            </div>
            <div
              className="flex h-[40mm] w-[30mm] shrink-0 flex-col items-center justify-center rounded-lg border-2 border-dashed text-center text-[12px] font-bold"
              style={{ borderColor: PURPLE, color: PURPLE }}
            >
              PAS FOTO
              <br />3 × 4
            </div>
          </div>
          <Note title="PRIBADI & RAHASIA">
            Paspor ini berisi catatan kesehatan pribadi. Simpan dengan baik dan
            bawa saat evaluasi.
          </Note>
        </Sheet>

        <Sheet number={3}>
          <Eyebrow>IDENTITAS MEMBER</Eyebrow>
          <Heading>Data Diri & Kontak</Heading>
          <Line label="Tanggal Lahir" value={formatBirthDate(p.birthDate)} />
          <Line label="Nomor HP" value={p.phone} />
          <Line label="Alamat" value={p.address} />
          <Line
            label="Preferensi Komunikasi"
            value={
              p.communicationPreference
                ? COMMUNICATION_PREFERENCE_LABEL[p.communicationPreference]
                : null
            }
          />
          <p className="mt-4 text-[15px] font-bold" style={{ color: PURPLE }}>
            Kontak Darurat
          </p>
          <Line label="Nama" value={p.emergencyContact?.name} />
          <Line label="Hubungan" value={p.emergencyContact?.relationship} />
          <Line label="Nomor HP" value={p.emergencyContact?.phone} />
          <Note title="Jika paspor ditemukan:">
            Hubungi kontak di atas atau petugas program. Jangan membaca atau
            menyebarkan isinya.
          </Note>
        </Sheet>

        <Sheet number={6}>
          <Eyebrow>DIISI PETUGAS</Eyebrow>
          <Heading>Status Keselamatan</Heading>
          <p className="-mt-4 mb-4 text-[13px] text-muted">
            Status ditetapkan dari hasil skrining dan asesmen yang telah
            diverifikasi.
          </p>
          <div className="flex flex-col gap-3">
            {STATUSES.map((s) => {
              const chosen = p.healthStatus === s.value;
              return (
                <div
                  key={s.value}
                  className="flex items-center gap-4 rounded-xl border border-[#e3e3e6] px-4 py-3"
                >
                  <span
                    className="size-8 shrink-0 rounded-full"
                    style={{ background: s.color }}
                  />
                  <div>
                    <p className="text-[12px] font-bold">{s.label}</p>
                    <p className="mt-1 flex items-center gap-2 text-[12px]">
                      <span className="inline-flex size-4 items-center justify-center rounded border border-ink text-[11px] font-bold">
                        {chosen ? "✓" : ""}
                      </span>
                      Dipilih
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-6 text-[15px] font-bold" style={{ color: PURPLE }}>
            Pembatasan / Monitoring / Arahan
          </p>
          <p className="mt-2 min-h-[18px] border-b border-[#9cc7a1] text-[13px]">
            {p.directive ? `Arahan: ${DIRECTIVE_LABEL[p.directive]}` : ""}
          </p>
          <p className="min-h-[24px] border-b border-[#9cc7a1]" />
          <div className="mt-auto grid grid-cols-2 gap-8 pt-6 text-center text-[13px] font-bold">
            <div>
              Dokter/Petugas
              <p className="mt-10 border-b-2" style={{ borderColor: GREEN }} />
            </div>
            <div>
              Tanggal
              <p
                className="mt-6 border-b-2 pb-1 font-normal"
                style={{ borderColor: GREEN }}
              >
                {p.screenedAt ? formatDate(p.screenedAt) : ""}
              </p>
            </div>
          </div>
        </Sheet>
      </div>
    </>
  );
}
