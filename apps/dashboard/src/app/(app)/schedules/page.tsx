import {
  ScheduleStatus,
  type PendingBaselineItem,
  type ScheduleView,
} from "@repo/contracts";
import Link from "next/link";

import { Badge, Card, PageTitle } from "@/components/ui";
import { formatDueDate, formatScheduleTime } from "@/lib/format";
import { staffApi } from "@/lib/gateway";
import {
  SCHEDULE_FILTERS,
  SCHEDULE_STATUS_LABEL,
  SCHEDULE_STATUS_TONE,
  SCHEDULE_TYPE_LABEL,
} from "@/lib/labels";
import { requireRole, SCHEDULER_ROLES } from "@/lib/me";

import { setScheduleStatus } from "./actions";

type Search = Promise<{ status?: string; cursor?: string }>;

const PENDING_TAB = "PERLU";

const newScheduleHref = (
  profileId: string,
  fullName: string,
  type = "BASELINE",
) =>
  `/schedules/new?${new URLSearchParams({ profileId, name: fullName, type })}`;

export default async function SchedulesPage({
  searchParams,
}: {
  searchParams: Search;
}) {
  await requireRole(...SCHEDULER_ROLES);
  const params = await searchParams;
  const tab =
    !params.status || params.status === PENDING_TAB
      ? PENDING_TAB
      : ScheduleStatus.catch("TERJADWAL").parse(params.status);
  const status = tab === PENDING_TAB ? "TERJADWAL" : tab;
  const query = new URLSearchParams({
    status,
    limit: "30",
    ...(params.cursor ? { cursor: params.cursor } : {}),
  });
  const [pending, page] = await Promise.all([
    staffApi<{ items: PendingBaselineItem[] }>(
      "/v1/schedules/pending-baseline",
    ),
    staffApi<{ items: ScheduleView[]; nextCursor: string | null }>(
      `/v1/schedules?${query}`,
    ),
  ]);

  return (
    <>
      <PageTitle subtitle="Baseline dijadwalkan maks. 3 hari kerja setelah aktivasi; untuk Program 12 Minggu juga monitoring minggu 6 dan 12.">
        Jadwal
      </PageTitle>

      <div role="tablist" className="mb-6 inline-flex rounded-full bg-fill p-1">
        {[
          {
            value: PENDING_TAB,
            label: `Perlu dijadwalkan (${pending.items.length})`,
          },
          ...SCHEDULE_FILTERS,
        ].map((f) => (
          <Link
            key={f.value}
            role="tab"
            aria-selected={f.value === tab}
            href={`/schedules?status=${f.value}`}
            className={`rounded-full px-5 py-2 text-[15px] transition-colors ${
              f.value === tab
                ? "bg-white font-semibold text-ink shadow-sm"
                : "text-muted hover:text-ink"
            }`}
          >
            {f.label}
          </Link>
        ))}
      </div>

      {tab === PENDING_TAB ? (
        pending.items.length === 0 ? (
          <div className="rounded-[20px] border border-line px-6 py-12 text-center">
            <p className="text-[17px] text-muted">
              Belum ada member yang perlu dijadwalkan baseline.
            </p>
            <p className="mx-auto mt-2 max-w-xl text-[15px] text-muted">
              Member muncul di sini setelah pembayarannya diverifikasi lunas dan
              membership aktif. Untuk jadwal lain, buka member di{" "}
              <Link
                href="/verifications?status=TERVERIFIKASI"
                className="font-semibold text-brand hover:underline"
              >
                Verifikasi member → Terverifikasi
              </Link>{" "}
              lalu pilih Buat jadwal.
            </p>
          </div>
        ) : (
          <Card title="Perlu dijadwalkan baseline">
            <ul className="flex flex-col divide-y divide-line">
              {pending.items.map((item) => (
                <li
                  key={item.profileId}
                  className="flex flex-wrap items-center justify-between gap-4 py-3"
                >
                  <div>
                    <p className="text-[15px] font-semibold">{item.fullName}</p>
                    <p className="text-[13px] text-muted">
                      {item.memberNumber} · {item.packageName} · Coach:{" "}
                      {item.coach?.name ?? "belum ditentukan"}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[13px] text-muted">
                      Tenggat {formatDueDate(item.dueAt)}
                    </span>
                    {item.overdue && (
                      <Badge tone="warning">Lewat tenggat</Badge>
                    )}
                    <Link
                      href={newScheduleHref(item.profileId, item.fullName)}
                      className="inline-flex h-10 items-center rounded-full bg-brand px-5 text-[14px] font-semibold text-white hover:bg-brand-dark"
                    >
                      Jadwalkan
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )
      ) : page.items.length === 0 ? (
        <p className="rounded-[20px] border border-line px-6 py-12 text-center text-[17px] text-muted">
          Tidak ada jadwal {SCHEDULE_STATUS_LABEL[status].toLowerCase()}.
        </p>
      ) : (
        <div className="overflow-hidden rounded-[20px] border border-line">
          <table className="w-full text-left text-[15px]">
            <thead className="bg-fill text-[13px] uppercase tracking-wide text-muted">
              <tr>
                <th className="px-6 py-3 font-semibold">Waktu</th>
                <th className="px-6 py-3 font-semibold">Member</th>
                <th className="px-6 py-3 font-semibold">Jenis</th>
                <th className="px-6 py-3 font-semibold">Lokasi · Petugas</th>
                <th className="px-6 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((s) => (
                <tr
                  key={s.scheduleId}
                  className="border-t border-line align-top"
                >
                  <td className="px-6 py-4">
                    {formatScheduleTime(s.startsAt)}
                    <p className="text-[13px] text-muted">
                      {s.durationMinutes} menit
                    </p>
                  </td>
                  <td className="px-6 py-4">
                    <p className="font-semibold">{s.fullName}</p>
                    <p className="text-[13px] text-muted">{s.memberNumber}</p>
                  </td>
                  <td className="px-6 py-4">{SCHEDULE_TYPE_LABEL[s.type]}</td>
                  <td className="px-6 py-4 text-muted">
                    {s.location}
                    <p className="text-[13px]">{s.officer.name}</p>
                  </td>
                  <td className="px-6 py-4">
                    <Badge tone={SCHEDULE_STATUS_TONE[s.status]}>
                      {SCHEDULE_STATUS_LABEL[s.status]}
                    </Badge>
                    {s.status === "TERJADWAL" && (
                      <div className="mt-3 flex gap-3 text-[13px] font-semibold">
                        <form
                          action={setScheduleStatus.bind(
                            null,
                            s.scheduleId,
                            "SELESAI",
                          )}
                        >
                          <button
                            type="submit"
                            className="text-success hover:underline"
                          >
                            Tandai selesai
                          </button>
                        </form>
                        <form
                          action={setScheduleStatus.bind(
                            null,
                            s.scheduleId,
                            "DIBATALKAN",
                          )}
                        >
                          <button
                            type="submit"
                            className="text-danger hover:underline"
                          >
                            Batalkan
                          </button>
                        </form>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {page.nextCursor && (
        <div className="mt-6 text-center">
          <Link
            href={`/schedules?status=${status}&cursor=${page.nextCursor}`}
            className="text-[15px] font-semibold text-brand hover:underline"
          >
            Halaman berikutnya
          </Link>
        </div>
      )}
    </>
  );
}
