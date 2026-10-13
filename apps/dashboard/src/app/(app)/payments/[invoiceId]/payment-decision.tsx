"use client";

import { useActionState, useState, useTransition } from "react";

import { Button, Card } from "@/components/ui";

import { rejectProof, verifyPayment, type ActionState } from "../actions";

export function PaymentDecision({
  invoiceId,
  total,
}: {
  invoiceId: string;
  total: string;
}) {
  const [confirming, setConfirming] = useState(false);
  const [verifyError, setVerifyError] = useState<string>();
  const [verifying, startVerify] = useTransition();
  const [rejectState, rejectAction, rejecting] = useActionState<
    ActionState,
    FormData
  >(rejectProof.bind(null, invoiceId), {});

  return (
    <div className="flex flex-col gap-6">
      <Card title="Verifikasi pembayaran">
        <p className="mb-5 text-[15px] leading-relaxed text-muted">
          Pastikan nominal {total}, rekening tujuan, dan nama pengirim sesuai
          dengan bukti. Jangan menandai lunas tanpa bukti pembayaran yang
          sesuai.
        </p>
        {confirming ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button
              disabled={verifying}
              onClick={() =>
                startVerify(async () => {
                  const result = await verifyPayment(invoiceId);
                  setVerifyError(result.error);
                  setConfirming(false);
                })
              }
            >
              {verifying ? "Menyimpan…" : "Ya, tandai lunas"}
            </Button>
            <Button
              variant="secondary"
              disabled={verifying}
              onClick={() => setConfirming(false)}
            >
              Batal
            </Button>
          </div>
        ) : (
          <Button onClick={() => setConfirming(true)}>Verifikasi lunas</Button>
        )}
        {verifyError && (
          <p className="mt-4 text-[15px] text-danger">{verifyError}</p>
        )}
      </Card>

      <Card title="Tolak bukti">
        <form action={rejectAction} className="flex flex-col gap-4">
          <textarea
            name="reason"
            required
            minLength={5}
            maxLength={500}
            rows={3}
            placeholder="Contoh: nominal transfer tidak sesuai. Member akan mengunggah ulang."
            className="w-full rounded-2xl border border-field px-5 py-4 text-[15px] outline-none transition-colors focus:border-brand"
          />
          {rejectState.error && (
            <p className="text-[15px] text-danger">{rejectState.error}</p>
          )}
          <div>
            <Button type="submit" variant="danger" disabled={rejecting}>
              {rejecting ? "Menolak…" : "Tolak bukti"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
