import { COMMUNITY_SESSION } from "@repo/contracts";
import { PageTitle } from "@repo/ui/web";
import Link from "next/link";

import { upcomingSessions } from "@/lib/community";
import { requireRole, SCHEDULER_ROLES } from "@/lib/me";

import { SessionList } from "./session-list";

export default async function CommunityPage() {
  await requireRole(...SCHEDULER_ROLES);
  const sessions = await upcomingSessions();

  return (
    <>
      <PageTitle
        subtitle={`${COMMUNITY_SESSION.durationMinutes / 60} jam di Hub: 1 jam edukasi, lalu 1 jam latihan bersama. Setiap member dengan program berjalan otomatis terdaftar.`}
      >
        Sesi komunitas
      </PageTitle>

      <div className="mb-8 flex justify-end">
        <Link
          href="/community/new"
          className="inline-flex h-11 items-center rounded-full bg-brand px-5 text-md font-semibold text-white hover:bg-brand-dark"
        >
          Buat sesi komunitas
        </Link>
      </div>

      <SessionList initialData={sessions} />
    </>
  );
}
