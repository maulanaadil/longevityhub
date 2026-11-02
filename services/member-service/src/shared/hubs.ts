import { hubRefs } from "../db/schema";
import { getHub, type MemberDeps } from "./data";

type IdentityHub = {
  id: string;
  code: string;
  name: string;
  timezone: string;
  status: string;
};

export const syncHubs = async (deps: MemberDeps) => {
  if (!deps.identity) return 0;
  const { items } = await deps.identity.client<{ items: IdentityHub[] }>(
    `${deps.identity.baseUrl}/internal/hubs`,
  );
  for (const h of items) {
    const row = {
      code: h.code,
      name: h.name,
      timezone: h.timezone,
      status: h.status,
    };
    await deps.db
      .insert(hubRefs)
      .values({ hubId: h.id, ...row })
      .onConflictDoUpdate({
        target: hubRefs.hubId,
        set: { ...row, updatedAt: new Date() },
      });
  }
  return items.length;
};

/** A hub created after startup is not copied yet, so a miss triggers one re-sync. */
export const findHub = async (deps: MemberDeps, hubId: string) => {
  const known = await getHub(deps.db, hubId);
  if (known) return known;
  await syncHubs(deps).catch((err) =>
    deps.logger.warn({ err }, "hub sync failed"),
  );
  return getHub(deps.db, hubId);
};
