import { z } from "zod";
import Link from "next/link";

import { PageTitle } from "@repo/ui/web";
import { addDays, todayIn } from "@/lib/calendar";
import { getMe, requireRole, SCHEDULER_ROLES } from "@/lib/me";
import { api } from "@/services";

import { CommunityForm } from "./community-form";

const FIRST_SESSION_DAYS = 7;

type Search = Promise<{ profileId?: string }>;

export default async function NewCommunityEventPage({
  searchParams,
}: {
  searchParams: Search;
}) {
  await requireRole(...SCHEDULER_ROLES);
  const [me, hubs, params] = await Promise.all([
    getMe(),
    api.identity.v1.hubs.list(),
    searchParams,
  ]);
  const member = z.uuid().safeParse(params.profileId);
  const [onlyHubId] = me.hubIds.length === 1 ? me.hubIds : [];
  const backHref = member.success
    ? `/verifications/${member.data}`
    : "/community";
  const [firstHub, ...otherHubs] = hubs.items
    .filter((h) => h.status === "AKTIF")
    .filter((h) => !me.hubIds.length || me.hubIds.includes(h.id))
    .map((h) => ({
      id: h.id,
      name: h.name,
      timezone: h.timezone,
      today: todayIn(h.timezone),
      defaultDate: addDays(todayIn(h.timezone), FIRST_SESSION_DAYS),
    }));

  return (
    <>
      <Link
        href={backHref}
        className="mb-6 inline-block text-md text-muted hover:text-ink"
      >
        {member.success ? "← Kembali ke member" : "← Kembali ke sesi komunitas"}
      </Link>
      <PageTitle subtitle="2 jam di Hub: 1 jam edukasi, lalu 1 jam latihan bersama. Setiap member dengan program berjalan otomatis terdaftar dan mendapat notifikasi.">
        Buat sesi komunitas
      </PageTitle>

      {!firstHub ? (
        <p className="rounded-2xl bg-warning-tint px-5 py-4 text-md text-warning">
          Belum ada Hub aktif untuk akun ini. Minta Super Admin IT menugaskan
          Hub sebelum membuat sesi komunitas.
        </p>
      ) : (
        <CommunityForm
          hubs={[firstHub, ...otherHubs]}
          fixedHubId={onlyHubId ?? null}
          profileId={member.success ? member.data : null}
        />
      )}
    </>
  );
}
