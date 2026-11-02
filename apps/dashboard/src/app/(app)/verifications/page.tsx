import {
  RegistrationQueueSort,
  RegistrationStatus,
  type HubView,
  type RegistrationQueueResponse,
} from "@repo/contracts";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { Badge, PageTitle } from "@/components/ui";
import { addDays, todayIn } from "@/lib/calendar";
import { formatDate } from "@/lib/format";
import { gateway, staffApi } from "@/lib/gateway";
import { STATUS_FILTERS, STATUS_LABEL, STATUS_TONE } from "@/lib/labels";
import { hasRole, requireRole, VERIFIER_ROLES } from "@/lib/me";

import { QueueFilters } from "./queue-filters";
import { periodDays } from "./queue-params";

const ALL = "SEMUA";
const PAGE_SIZE = 30;

type Params = {
  status?: string;
  q?: string;
  hubId?: string;
  periode?: string;
  sort?: string;
  cursor?: string;
};

const hrefWith = (params: Params, changes: Partial<Params>) => {
  const next = Object.fromEntries(
    Object.entries({ ...params, cursor: undefined, ...changes }).filter(
      (entry): entry is [string, string] => !!entry[1],
    ),
  );
  const search = new URLSearchParams(next).toString();
  return search ? `/verifications?${search}` : "/verifications";
};

export default async function VerificationQueue({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const me = await requireRole(...VERIFIER_ROLES);
  const params = await searchParams;
  const status = RegistrationStatus.optional()
    .catch(undefined)
    .parse(params.status);
  const sort = RegistrationQueueSort.optional()
    .catch(undefined)
    .parse(params.sort);
  const q = params.q?.trim().slice(0, 100) || undefined;
  const tab = status ?? ALL;

  const allHubs = (await gateway<{ items: HubView[] }>("/v1/hubs")).items;
  const hubs = hasRole(me, "SUPER_ADMIN_IT")
    ? allHubs
    : allHubs.filter((h) => me.hubIds.includes(h.id));
  const hub = hubs.find((h) => h.id === params.hubId);
  const days = periodDays(params.periode);
  const today = todayIn(hub?.timezone ?? "Asia/Jakarta");
  const offset = Math.max(0, Number.parseInt(params.cursor ?? "0", 10) || 0);

  const query = new URLSearchParams({
    ...(status ? { status } : {}),
    ...(q ? { q } : {}),
    ...(hub ? { hubId: hub.id } : {}),
    ...(days ? { from: addDays(today, 1 - days), to: today } : {}),
    ...(sort ? { sort } : {}),
    limit: String(PAGE_SIZE),
    ...(offset ? { cursor: String(offset) } : {}),
  });
  const page = await staffApi<RegistrationQueueResponse>(
    `/v1/registrations?${query}`,
  );
  const total = page.counts[tab];
  const filtered = !!(q || hub || days);
  const showHub = hubs.length > 1;

  return (
    <>
      <PageTitle subtitle="Cocokkan identitas dan kontak Calon Member, lalu verifikasi untuk menerbitkan Member ID.">
        Verifikasi member
      </PageTitle>

      <Suspense>
        <QueueFilters hubs={hubs.map((h) => ({ id: h.id, name: h.name }))} />
      </Suspense>

      <nav
        aria-label="Status pendaftaran"
        className="mb-4 inline-flex flex-wrap rounded-full bg-fill p-1"
      >
        {[{ value: ALL, label: "Semua" }, ...STATUS_FILTERS].map((f) => {
          const active = f.value === tab;
          return (
            <Link
              key={f.value}
              aria-current={active ? "page" : undefined}
              href={hrefWith(params, {
                status: f.value === ALL ? undefined : f.value,
              })}
              className={`inline-flex items-center gap-2 rounded-full px-5 py-2 text-[15px] transition-colors ${
                active
                  ? "bg-white font-semibold text-ink shadow-sm"
                  : "text-muted hover:text-ink"
              }`}
            >
              {f.label}
              <span
                className={`min-w-6 rounded-full px-1.5 text-center text-[12px] font-semibold tabular-nums ${
                  active ? "bg-brand-tint text-brand" : "bg-white/70 text-muted"
                }`}
              >
                {page.counts[f.value as keyof typeof page.counts]}
              </span>
            </Link>
          );
        })}
      </nav>

      {page.items.length === 0 ? (
        <div className="rounded-[20px] border border-line px-6 py-12 text-center">
          <p className="text-[17px] font-semibold text-ink">
            {filtered
              ? "Tidak ada pendaftar yang cocok"
              : status
                ? `Tidak ada data ${STATUS_LABEL[status].toLowerCase()}`
                : "Belum ada pendaftar"}
          </p>
          <p className="mt-1 text-[15px] text-muted">
            {filtered
              ? q
                ? `Coba ejaan lain, Member ID lengkap, atau nomor HP tanpa spasi untuk “${q}”.`
                : "Coba Hub atau rentang tanggal lain."
              : "Pendaftar baru akan muncul di sini setelah membuat akun di aplikasi."}
          </p>
          {filtered && (
            <Link
              href={hrefWith({ status: params.status }, {})}
              className="mt-4 inline-block text-[15px] font-semibold text-brand hover:underline"
            >
              Hapus filter
            </Link>
          )}
        </div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-[20px] border border-line">
            <table className="w-full text-left text-[15px]">
              <caption className="sr-only">
                Daftar pendaftar, {total} hasil
              </caption>
              <thead className="bg-fill text-[13px] uppercase tracking-wide text-muted">
                <tr>
                  <SortHeader
                    label="Nama"
                    href={hrefWith(params, {
                      sort: sort === "NAMA" ? undefined : "NAMA",
                    })}
                    direction={sort === "NAMA" ? "ascending" : undefined}
                  />
                  <th scope="col" className="px-6 py-3 font-semibold">
                    Member ID
                  </th>
                  {showHub && (
                    <th scope="col" className="px-6 py-3 font-semibold">
                      Hub
                    </th>
                  )}
                  <SortHeader
                    label="Tanggal daftar"
                    href={hrefWith(params, {
                      sort: sort === "TERBARU" ? "TERLAMA" : "TERBARU",
                    })}
                    direction={
                      sort === "TERBARU"
                        ? "descending"
                        : sort === "TERLAMA"
                          ? "ascending"
                          : undefined
                    }
                  />
                  <th scope="col" className="px-6 py-3 font-semibold">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {page.items.map((item) => (
                  <tr
                    key={item.profileId}
                    className="relative border-t border-line transition-colors hover:bg-fill/60 has-[a:focus-visible]:bg-brand-tint/40"
                  >
                    <td className="px-6 py-4">
                      <Link
                        href={`/verifications/${item.profileId}`}
                        className="font-semibold text-ink outline-none after:absolute after:inset-0 after:content-[''] hover:text-brand focus-visible:text-brand"
                      >
                        <Highlight text={item.fullName} query={q} />
                      </Link>
                      {item.phone && (
                        <p className="text-[13px] text-muted tabular-nums">
                          <Highlight text={item.phone} query={q} phone />
                        </p>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap tabular-nums">
                      {item.memberNumber ? (
                        <Highlight text={item.memberNumber} query={q} />
                      ) : (
                        <span className="text-muted">–</span>
                      )}
                    </td>
                    {showHub && (
                      <td className="px-6 py-4 text-muted">
                        {item.hubName ?? "–"}
                      </td>
                    )}
                    <td className="px-6 py-4 whitespace-nowrap text-muted tabular-nums">
                      {formatDate(item.createdAt)}
                    </td>
                    <td className="px-6 py-4">
                      <span className="inline-flex flex-wrap gap-2">
                        <Badge tone={STATUS_TONE[item.status]}>
                          {STATUS_LABEL[item.status]}
                        </Badge>
                        {item.status === "MENUNGGU_VERIFIKASI" &&
                          !item.documentsComplete && (
                            <Badge tone="warning">
                              KTP/video belum lengkap
                            </Badge>
                          )}
                        {item.status === "MENUNGGU_VERIFIKASI" &&
                          item.reappliedAt && (
                            <Badge tone="primary">Pengajuan ulang</Badge>
                          )}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[15px]">
            <p className="text-muted tabular-nums">
              Menampilkan {offset + 1}–{offset + page.items.length} dari {total}{" "}
              pendaftar
            </p>
            <div className="flex gap-2">
              {offset > 0 && (
                <PageLink
                  href={hrefWith(params, {
                    cursor:
                      offset > PAGE_SIZE
                        ? String(offset - PAGE_SIZE)
                        : undefined,
                  })}
                >
                  ← Sebelumnya
                </PageLink>
              )}
              {page.nextCursor && (
                <PageLink href={hrefWith(params, { cursor: page.nextCursor })}>
                  Berikutnya →
                </PageLink>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}

function SortHeader({
  label,
  href,
  direction,
}: {
  label: string;
  href: string;
  direction?: "ascending" | "descending";
}) {
  return (
    <th scope="col" aria-sort={direction} className="px-6 py-3 font-semibold">
      <Link
        href={href}
        scroll={false}
        className={`group inline-flex items-center gap-1.5 uppercase transition-colors hover:text-ink ${direction ? "text-ink" : ""}`}
      >
        {label}
        <svg
          viewBox="0 0 12 12"
          aria-hidden
          className={`size-3 transition-opacity ${direction ? "opacity-100" : "opacity-0 group-hover:opacity-60"}`}
        >
          <path
            d={
              direction === "ascending" ? "M3 7.5L6 4.5l3 3" : "M3 4.5l3 3 3-3"
            }
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="sr-only">
          {direction === "ascending"
            ? ", diurutkan naik"
            : direction === "descending"
              ? ", diurutkan turun"
              : ", klik untuk mengurutkan"}
        </span>
      </Link>
    </th>
  );
}

function PageLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex h-10 items-center rounded-full border border-field bg-white px-4 font-semibold text-ink transition-colors hover:bg-fill"
    >
      {children}
    </Link>
  );
}

const digitsOf = (value: string) => value.replace(/\D/g, "");

/** Marks the searched part; phone numbers match on digits, with 0812… found in +62812…. */
function Highlight({
  text,
  query,
  phone,
}: {
  text: string;
  query?: string;
  phone?: boolean;
}) {
  if (!query) return text;
  let needle = query;
  if (phone) {
    const digits = digitsOf(query);
    if (digits.length < 4) return text;
    needle = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  }
  const start = text.toLowerCase().indexOf(needle.toLowerCase());
  if (start < 0) return text;
  const end = start + needle.length;
  return (
    <>
      {text.slice(0, start)}
      <mark className="rounded-sm bg-warning-tint px-0.5 text-inherit">
        {text.slice(start, end)}
      </mark>
      {text.slice(end)}
    </>
  );
}
