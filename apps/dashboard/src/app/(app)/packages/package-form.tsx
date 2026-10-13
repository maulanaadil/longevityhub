"use client";

import { BillingPeriod, type PackageView } from "@repo/contracts";
import Link from "next/link";
import { useActionState, useState, useTransition } from "react";

import { Button, Card, inputClass } from "@/components/ui";
import { PERIOD_LABEL } from "@/lib/labels";

import { deletePackage, savePackage, type PackageFormState } from "./actions";

const textareaClass =
  "w-full rounded-2xl border border-field bg-white px-5 py-4 text-[15px] leading-relaxed outline-none transition-colors focus:border-brand";

function Label({
  title,
  hint,
  error,
  children,
}: {
  title: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-2">
      <span className="text-[15px] font-medium text-ink">{title}</span>
      {children}
      {error ? (
        <span className="text-[14px] text-danger">{error}</span>
      ) : (
        hint && <span className="text-[14px] text-muted">{hint}</span>
      )}
    </label>
  );
}

export function PackageForm({ initial }: { initial?: PackageView }) {
  const [state, action, saving] = useActionState<PackageFormState, FormData>(
    savePackage.bind(null, initial?.packageId ?? null),
    {},
  );
  const [deleting, startDelete] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string>();
  const errors = state.fieldErrors ?? {};
  const priceOf = (period: BillingPeriod) =>
    initial?.prices.find((p) => p.period === period);

  return (
    <form action={action} className="flex flex-col gap-6">
      <Card title="Informasi paket">
        <div className="grid gap-5 md:grid-cols-[200px_1fr]">
          <Label title="Kode" hint="Contoh: PROG-12M" error={errors.code}>
            <input
              name="code"
              defaultValue={initial?.code}
              required
              className={`${inputClass} uppercase`}
            />
          </Label>
          <Label title="Nama paket" error={errors.name}>
            <input
              name="name"
              defaultValue={initial?.name}
              required
              className={inputClass}
            />
          </Label>
        </div>
        <div className="mt-5 flex flex-col gap-5">
          <Label title="Deskripsi" error={errors.description}>
            <textarea
              name="description"
              rows={3}
              defaultValue={initial?.description}
              className={textareaClass}
            />
          </Label>
          <div className="grid gap-5 md:grid-cols-2">
            <Label
              title="Durasi"
              hint="Contoh: 12 minggu, 1 bulan"
              error={errors.duration}
            >
              <input
                name="duration"
                defaultValue={initial?.duration}
                required
                className={inputClass}
              />
            </Label>
            <Label
              title="Urutan tampil"
              hint="Angka kecil tampil lebih dulu"
              error={errors.sortOrder}
            >
              <input
                name="sortOrder"
                type="number"
                min={0}
                defaultValue={initial?.sortOrder ?? 0}
                className={inputClass}
              />
            </Label>
          </div>
          <Label
            title="Jadwal"
            hint="Contoh: coaching tiap minggu; evaluasi minggu 4, 8, 12"
            error={errors.schedule}
          >
            <textarea
              name="schedule"
              rows={2}
              defaultValue={initial?.schedule}
              className={textareaClass}
            />
          </Label>
        </div>
      </Card>

      <Card title="Manfaat dan komponen">
        <div className="grid gap-5 md:grid-cols-3">
          <Label title="Manfaat" hint="Satu per baris" error={errors.benefits}>
            <textarea
              name="benefits"
              rows={6}
              defaultValue={initial?.benefits.join("\n")}
              className={textareaClass}
            />
          </Label>
          <Label title="Termasuk" hint="Satu per baris" error={errors.included}>
            <textarea
              name="included"
              rows={6}
              defaultValue={initial?.included.join("\n")}
              className={textareaClass}
            />
          </Label>
          <Label
            title="Tidak termasuk"
            hint="Satu per baris"
            error={errors.excluded}
          >
            <textarea
              name="excluded"
              rows={6}
              defaultValue={initial?.excluded.join("\n")}
              className={textareaClass}
            />
          </Label>
        </div>
      </Card>

      <Card title="Harga">
        <div className="grid gap-5 md:grid-cols-2">
          {BillingPeriod.options.map((period) => {
            const price = priceOf(period);
            return (
              <fieldset
                key={period}
                className="flex flex-col gap-4 rounded-2xl border border-line p-5"
              >
                <label className="flex items-center gap-3 text-[15px] font-semibold">
                  <input
                    type="checkbox"
                    name={`${period}.enabled`}
                    defaultChecked={initial ? !!price : period === "BULANAN"}
                    className="size-5 accent-brand"
                  />
                  {PERIOD_LABEL[period]}
                </label>
                <Label title="Harga (Rp)">
                  <input
                    name={`${period}.price`}
                    inputMode="numeric"
                    defaultValue={price?.price}
                    placeholder="0"
                    className={`${inputClass} tabular-nums`}
                  />
                </Label>
                <Label title="Diskon (%)">
                  <input
                    name={`${period}.discount`}
                    type="number"
                    min={0}
                    max={100}
                    defaultValue={price?.discountPercent ?? 0}
                    className={inputClass}
                  />
                </Label>
              </fieldset>
            );
          })}
        </div>
        {errors.prices && (
          <p className="mt-4 text-[14px] text-danger">{errors.prices}</p>
        )}
        <label className="mt-6 flex items-center gap-3 text-[15px]">
          <input
            type="checkbox"
            name="active"
            defaultChecked={initial?.active ?? true}
            className="size-5 accent-brand"
          />
          Aktif dan terlihat oleh member
        </label>
      </Card>

      {state.error && (
        <p
          role="alert"
          className="rounded-2xl bg-danger-tint px-5 py-4 text-[15px] text-danger"
        >
          {state.error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={saving}>
          {saving ? "Menyimpan…" : "Simpan paket"}
        </Button>
        <Link
          href="/packages"
          className="px-4 text-[15px] text-muted hover:text-ink"
        >
          Batal
        </Link>
        {initial && (
          <div className="ml-auto flex items-center gap-3">
            {deleteError && (
              <span className="text-[14px] text-danger">{deleteError}</span>
            )}
            {confirmDelete ? (
              <Button
                type="button"
                variant="danger"
                disabled={deleting}
                onClick={() =>
                  startDelete(async () => {
                    const result = await deletePackage(initial.packageId);
                    setDeleteError(result.error);
                  })
                }
              >
                {deleting ? "Menghapus…" : "Ya, hapus paket"}
              </Button>
            ) : (
              <Button
                type="button"
                variant="secondary"
                onClick={() => setConfirmDelete(true)}
              >
                Hapus
              </Button>
            )}
          </div>
        )}
      </div>
    </form>
  );
}
