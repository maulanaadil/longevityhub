import { and, eq } from "drizzle-orm";
import type {
  DocumentUploadRequest,
  ProfileView,
  RegistrationDocumentType,
} from "@repo/contracts";
import {
  AppError,
  uuidv7,
  withTransaction,
  type ActionContext,
  type DbOrTx,
} from "@repo/service-kit";
import { objectKey } from "@repo/storage";
import { profiles, registrationDocuments } from "./schema";
import {
  profileView,
  recordAudit,
  SERVICE,
  type MemberDeps,
} from "../../shared/data";

const ownProfile = async (db: DbOrTx, userId: string) => {
  const [p] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .for("update");
  if (!p) throw new AppError("REGISTRATION_NOT_FOUND");
  return p;
};

/** Documents change only while Admin Hub has not decided, except the health document a rejected member attaches to re-apply. */
const assertDocumentsOpen = (
  p: { status: string },
  type: RegistrationDocumentType,
) => {
  const open =
    p.status === "MENUNGGU_VERIFIKASI" ||
    (p.status === "DITOLAK" && type === "DOKUMEN_KESEHATAN");
  if (!open)
    throw new AppError("INVALID_STATUS_TRANSITION", {
      extra: { status: p.status },
    });
};

export const createDocumentUpload = async (
  deps: MemberDeps,
  userId: string,
  input: DocumentUploadRequest,
) => {
  const documentId = uuidv7();
  const key = await withTransaction(deps.db, async (tx) => {
    const p = await ownProfile(tx, userId);
    assertDocumentsOpen(p, input.type);
    const key = objectKey({
      service: SERVICE,
      hubId: p.hubId,
      ownerId: p.id,
      objectId: documentId,
    });
    await tx.insert(registrationDocuments).values({
      id: documentId,
      profileId: p.id,
      type: input.type,
      objectKey: key,
      fileName: input.fileName,
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
    });
    return key;
  });
  const signed = await deps.storage.createUploadUrl({
    key,
    contentType: input.contentType,
  });
  return {
    documentId,
    uploadUrl: signed.url,
    method: signed.method as "PUT" | "POST",
    headers: signed.headers,
    expiresAt: signed.expiresAt.toISOString(),
  };
};

export const confirmDocument = async (
  deps: MemberDeps,
  ctx: ActionContext,
  userId: string,
  documentId: string,
) =>
  withTransaction(deps.db, async (tx) => {
    const p = await ownProfile(tx, userId);
    const [doc] = await tx
      .select()
      .from(registrationDocuments)
      .where(
        and(
          eq(registrationDocuments.id, documentId),
          eq(registrationDocuments.profileId, p.id),
        ),
      );
    if (!doc || doc.uploadedAt) throw new AppError("DOCUMENT_NOT_FOUND");
    assertDocumentsOpen(p, doc.type);
    const stored = await deps.storage.stat(doc.objectKey);
    if (!stored || stored.sizeBytes === 0)
      throw new AppError("DOCUMENT_NOT_UPLOADED");
    await tx
      .update(registrationDocuments)
      .set({ uploadedAt: new Date(), sizeBytes: stored.sizeBytes })
      .where(eq(registrationDocuments.id, doc.id));
    await recordAudit(tx, ctx, {
      action: "registration.document_uploaded",
      entity: "profil_member",
      entityId: p.id,
      hubId: p.hubId,
      after: { type: doc.type, documentId: doc.id },
    });
    return profileView(tx, p);
  });

/** KTP and video stay private; Admin Hub gets short-lived links to check them. */
export const withDocumentUrls = async (
  deps: MemberDeps,
  db: DbOrTx,
  view: ProfileView,
): Promise<ProfileView> => {
  if (!view.documents.length) return view;
  const rows = await db
    .select({
      id: registrationDocuments.id,
      objectKey: registrationDocuments.objectKey,
    })
    .from(registrationDocuments)
    .where(eq(registrationDocuments.profileId, view.profileId));
  const keyOf = new Map(rows.map((r) => [r.id, r.objectKey]));
  return {
    ...view,
    documents: await Promise.all(
      view.documents.map(async (d) => ({
        ...d,
        downloadUrl: (
          await deps.storage.createDownloadUrl({
            key: keyOf.get(d.documentId)!,
          })
        ).url,
      })),
    ),
  };
};
