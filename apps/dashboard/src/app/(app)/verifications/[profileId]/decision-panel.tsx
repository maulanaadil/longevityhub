"use client";

import { useActionState } from "react";

import { Button, Card, inputClass } from "@/components/ui";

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
}: {
  profileId: string;
  fullName: string;
  birthDate: string;
  documentsComplete: boolean;
}) {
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
            {verifyState.error && (
              <p className="text-[15px] text-danger">{verifyState.error}</p>
            )}
            <div>
              <Button type="submit" disabled={verifying}>
                {verifying ? "Memverifikasi…" : "Verifikasi"}
              </Button>
              <p className="mt-3 text-[14px] leading-relaxed text-muted">
                Menerbitkan Member ID dan membuka skrining awal di Hub (maks. 2
                hari kerja).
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
