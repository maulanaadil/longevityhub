"use client";

import { useActionState, useState, useTransition } from "react";

import { Button, Card } from "@/components/ui";

import { rejectMember, verifyMember, type ActionState } from "../actions";

export function DecisionPanel({
  profileId,
  fullName,
}: {
  profileId: string;
  fullName: string;
}) {
  const [confirming, setConfirming] = useState(false);
  const [verifyError, setVerifyError] = useState<string>();
  const [verifying, startVerify] = useTransition();
  const [rejectState, rejectAction, rejecting] = useActionState<
    ActionState,
    FormData
  >(rejectMember.bind(null, profileId), {});

  const verify = () =>
    startVerify(async () => {
      const result = await verifyMember(profileId);
      setVerifyError(result.error);
      setConfirming(false);
    });

  return (
    <div className="flex flex-col gap-6">
      <Card title="Verifikasi">
        <p className="mb-5 text-[15px] leading-relaxed text-muted">
          Pastikan identitas, nomor kontak, dan tanggal lahir sudah dicocokkan.
          Verifikasi menerbitkan Member ID dan membuka skrining awal untuk
          dokter (maks. 2 hari kerja).
        </p>
        {confirming ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={verify} disabled={verifying}>
              {verifying ? "Memverifikasi…" : `Ya, verifikasi ${fullName}`}
            </Button>
            <Button
              variant="secondary"
              onClick={() => setConfirming(false)}
              disabled={verifying}
            >
              Batal
            </Button>
          </div>
        ) : (
          <Button onClick={() => setConfirming(true)}>Verifikasi</Button>
        )}
        {verifyError && (
          <p className="mt-4 text-[15px] text-danger">{verifyError}</p>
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
