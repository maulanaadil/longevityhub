import { eq, inArray } from "drizzle-orm";
import type { CommunityImageUploadRequest } from "@repo/contracts";
import { COMMUNITY_IMAGE_MAX_BYTES } from "@repo/contracts";
import {
  AppError,
  uuidv7,
  type DbOrTx,
  type Principal,
} from "@repo/service-kit";
import { objectKey } from "@repo/storage";
import { communityImages } from "./schema";
import { SERVICE, type MemberDeps } from "../../shared/data";

export const createImageUpload = async (
  deps: MemberDeps,
  actor: Principal,
  hubId: string,
  input: CommunityImageUploadRequest,
) => {
  const imageId = uuidv7();
  const key = objectKey({
    service: SERVICE,
    hubId,
    ownerId: "komunitas",
    objectId: imageId,
  });
  await deps.db.insert(communityImages).values({
    id: imageId,
    hubId,
    objectKey: key,
    contentType: input.contentType,
    sizeBytes: input.sizeBytes,
    createdBy: actor.userId,
  });
  const signed = await deps.storage.createUploadUrl({
    key,
    contentType: input.contentType,
  });
  return {
    imageId,
    uploadUrl: signed.url,
    method: signed.method as "PUT" | "POST",
    headers: signed.headers,
    expiresAt: signed.expiresAt.toISOString(),
  };
};

/**
 * Members see this image, so an event may only point at an image of its own hub
 * that really reached storage; otherwise any stored object could be exposed (UU PDP).
 */
export const assertImageUsable = async (
  deps: MemberDeps,
  tx: DbOrTx,
  hubId: string,
  imageId: string,
) => {
  const [image] = await tx
    .select()
    .from(communityImages)
    .where(eq(communityImages.id, imageId));
  if (!image || image.hubId !== hubId)
    throw new AppError("COMMUNITY_IMAGE_NOT_FOUND");
  const stored = await deps.storage.stat(image.objectKey);
  if (!stored || stored.sizeBytes === 0)
    throw new AppError("COMMUNITY_IMAGE_NOT_FOUND");
  if (stored.sizeBytes > COMMUNITY_IMAGE_MAX_BYTES)
    throw new AppError("VALIDATION_FAILED", {
      fieldErrors: [{ path: "imageId", message: "Gambar maksimal 5 MB" }],
    });
  if (!image.uploadedAt)
    await tx
      .update(communityImages)
      .set({ uploadedAt: new Date(), sizeBytes: stored.sizeBytes })
      .where(eq(communityImages.id, image.id));
};

export const imageUrls = async (
  deps: MemberDeps,
  db: DbOrTx,
  imageIds: (string | null)[],
) => {
  const ids = [...new Set(imageIds.filter((i): i is string => !!i))];
  if (!ids.length) return new Map<string, string>();
  const rows = await db
    .select({ id: communityImages.id, objectKey: communityImages.objectKey })
    .from(communityImages)
    .where(inArray(communityImages.id, ids));
  const signed = await Promise.all(
    rows.map(
      async (r) =>
        [
          r.id,
          (await deps.storage.createDownloadUrl({ key: r.objectKey })).url,
        ] as const,
    ),
  );
  return new Map(signed);
};
