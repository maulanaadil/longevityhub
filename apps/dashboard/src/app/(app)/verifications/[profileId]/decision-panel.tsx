"use client";

import type { CoachView } from "@repo/contracts";
import { useActionState, useState } from "react";

import { DatePicker } from "@/components/date-picker";
import { Button, Card, inputClass } from "@/components/ui";
import { addDays } from "@/lib/calendar";
import { zoneLabel } from "@/lib/format";

import { rejectMember, verifyMember, type ActionState } from "../actions";

function Step({
  number,
  title,
  hint,
  children,
}: {
  number: number;
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="text-[15px] font-semibold text-ink">
          {number}. {title}
        </p>
        <p className="text-[14px] leading-relaxed text-muted">{hint}</p>
      </div>
      {children}
    </div>
  );
}

export function DecisionPanel({
  profileId,
  fullName,
  birthDate,
  documentsComplete,
  doctors,
  today,
  timezone,
  defaultLocation,
}: {
  profileId: string;
  fullName: string;
  birthDate: string;
  documentsComplete: boolean;
  doctors: CoachView[];
  today: string;
  timezone: string;
  defaultLocation: string;
}) {
  const [scheduleLater, setScheduleLater] = useState(doctors.length === 0);
  const [verifyState, verifyAction, verifying] = useActionState<
    ActionState,
    FormData
  >(verifyMember.bind(null, profileId), {});
  const [rejectState, rejectAction, rejecting] = useActionState<
    ActionState,
    FormData
  >(rejectMember.bind(null, profileId), {});

  return (
    <div className="flex flex-col gap-6">
      <Card title="Tinjau & verifikasi">
        {documentsComplete ? (
          <form action={verifyAction} className="flex flex-col gap-6">
            <Step
              number={1}
              title="Tinjau video motivasi"
              hint="Tonton video perkenalan, lalu tulis ringkasan alasan calon member ingin bergabung."
            >
              <textarea
                name="motivationNote"
                required
                minLength={10}
                maxLength={1000}
                rows={4}
                placeholder="Contoh: ingin menurunkan tekanan darah dan lebih aktif bersama komunitas"
                className="w-full rounded-2xl border border-field px-5 py-4 text-[15px] outline-none transition-colors focus:border-brand"
              />
            </Step>
            <Step
              number={2}
              title="Identifikasi KTP"
              hint="Salin NIK dari foto KTP dan cocokkan identitasnya."
            >
              <input
                name="nik"
                required
                inputMode="numeric"
                pattern="\d{16}"
                maxLength={16}
                placeholder="16 digit NIK"
                title="NIK terdiri dari 16 angka"
                className={`${inputClass} tabular-nums`}
              />
              <label className="flex items-start gap-3 text-[15px] leading-relaxed">
                <input
                  type="checkbox"
                  name="identityMatches"
                  required
                  className="mt-1 size-5 accent-brand"
                />
                <span>
                  Nama <strong>{fullName}</strong> dan tanggal lahir{" "}
                  <strong>{birthDate}</strong> sesuai dengan KTP
                </span>
              </label>
            </Step>
            <Step
              number={3}
              title="Jadwalkan skrining awal di Hub"
              hint="Pilih dokter dan waktu kedatangan, maks. 2 hari kerja setelah verifikasi. Member melihat jadwal dan nama dokter di aplikasi."
            >
              <input type="hidden" name="timezone" value={timezone} />
              {doctors.length === 0 && (
                <p className="rounded-2xl bg-warning-tint px-4 py-3 text-[14px] leading-relaxed text-warning">
                  Belum ada akun dokter di Hub ini. Verifikasi dulu, lalu
                  jadwalkan skrining setelah dokter ditambahkan.
                </p>
              )}
              {!scheduleLater && (
                <div className="flex flex-col gap-4">
                  <label className="flex flex-col gap-2">
                    <span className="text-[14px] font-medium">
                      Dokter pemeriksa
                    </span>
                    <select
                      name="officerUserId"
                      required
                      defaultValue={
                        doctors.length === 1 ? doctors[0]!.userId : ""
                      }
                      className={inputClass}
                    >
                      <option value="" disabled>
                        Pilih dokter
                      </option>
                      {doctors.map((d) => (
                        <option key={d.userId} value={d.userId}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="flex flex-col gap-2">
                    <label
                      htmlFor="verify-screening-date"
                      className="text-[14px] font-medium"
                    >
                      Tanggal
                    </label>
                    <DatePicker
                      id="verify-screening-date"
                      name="date"
                      defaultValue={addDays(today, 1)}
                      min={today}
                      today={today}
                    />
                  </div>
                  <label className="flex flex-col gap-2">
                    <span className="text-[14px] font-medium">
                      Jam ({zoneLabel(timezone)})
                    </span>
                    <input
                      type="time"
                      name="time"
                      required
                      defaultValue="09:00"
                      className={inputClass}
                    />
                  </label>
                  <label className="flex flex-col gap-2">
                    <span className="text-[14px] font-medium">Lokasi</span>
                    <input
                      name="location"
                      required
                      defaultValue={defaultLocation}
                      className={inputClass}
                    />
                  </label>
                </div>
              )}
              <label className="flex items-center gap-3 text-[15px]">
                <input
                  type="checkbox"
                  name="scheduleLater"
                  checked={scheduleLater}
                  disabled={doctors.length === 0}
                  onChange={(e) => setScheduleLater(e.target.checked)}
                  className="size-5 accent-brand"
                />
                Atur jadwal nanti
              </label>
              {doctors.length === 0 && (
                <input type="hidden" name="scheduleLater" value="on" />
              )}
            </Step>
            {verifyState.error && (
              <p role="alert" className="text-[15px] text-danger">
                {verifyState.error}
              </p>
            )}
            <div>
              <Button type="submit" disabled={verifying}>
                {verifying
                  ? "Menyimpan…"
                  : scheduleLater
                    ? "Verifikasi"
                    : "Verifikasi & jadwalkan skrining"}
              </Button>
              <p className="mt-3 text-[14px] leading-relaxed text-muted">
                {scheduleLater
                  ? "Menerbitkan Member ID dan membuka skrining awal di Hub (maks. 2 hari kerja). Jadwal kedatangan bisa dibuat dari kartu Jadwal skrining."
                  : "Menerbitkan Member ID dan langsung membuat jadwal kedatangan skrining dengan dokter."}
              </p>
            </div>
          </form>
        ) : (
          <p className="text-[15px] leading-relaxed text-muted">
            Verifikasi dapat dilakukan setelah calon member mengunggah foto KTP
            dan video perkenalan.
          </p>
        )}
      </Card>

      <Card title="Tolak pendaftaran">
        <form action={rejectAction} className="flex flex-col gap-4">
          <textarea
            name="reason"
            required
            minLength={5}
            maxLength={500}
            rows={3}
            placeholder="Alasan penolakan, akan terlihat oleh calon member"
            className="w-full rounded-2xl border border-field px-5 py-4 text-[15px] outline-none transition-colors focus:border-brand"
          />
          {rejectState.error && (
            <p className="text-[15px] text-danger">{rejectState.error}</p>
          )}
          <div>
            <Button type="submit" variant="danger" disabled={rejecting}>
              {rejecting ? "Menolak…" : "Tolak"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
