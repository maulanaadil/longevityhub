import {
  ScheduleType,
  type CoachView,
  type HubView,
  type ProfileView,
} from "@repo/contracts";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PageTitle } from "@/components/ui";
import { gateway, staffApi } from "@/lib/gateway";
import {
  getMe,
  hasRole,
  requireRole,
  SCHEDULER_ROLES,
  VERIFIER_ROLES,
} from "@/lib/me";

import { ScheduleForm } from "./schedule-form";

type Search = Promise<{ profileId?: string; name?: string; type?: string }>;

export default async function NewSchedulePage({
  searchParams,
}: {
  searchParams: Search;
}) {
  await requireRole(...SCHEDULER_ROLES);
  const params = await searchParams;
  if (!params.profileId) notFound();
  const me = await getMe();
  const isHubAdmin = hasRole(me, ...VERIFIER_ROLES);
  const profile = isHubAdmin
    ? await staffApi<ProfileView>(`/v1/registrations/${params.profileId}`)
    : null;
  const hubs = (await gateway<{ items: HubView[] }>("/v1/hubs")).items;
  const hub = hubs.find((h) => h.id === (profile?.hubId ?? me.hubIds[0]));
  const coaches = profile
    ? (
        await staffApi<{ items: CoachView[] }>(
          `/v1/coaches?hubId=${profile.hubId}`,
        )
      ).items
    : null;

  return (
    <>
      <Link
        href="/schedules"
        className="mb-6 inline-block text-[15px] text-muted hover:text-ink"
      >
        ← Kembali ke jadwal
      </Link>
      <PageTitle
        subtitle={profile?.memberNumber ?? undefined}
      >{`Jadwal untuk ${profile?.fullName ?? params.name ?? "member"}`}</PageTitle>
      <ScheduleForm
        profileId={params.profileId}
        defaultType={ScheduleType.catch("BASELINE").parse(params.type)}
        timezone={hub?.timezone ?? "Asia/Jakarta"}
        coaches={coaches}
        defaultLocation={hub?.name.replace(" (DRAF)", "") ?? ""}
      />
    </>
  );
}
