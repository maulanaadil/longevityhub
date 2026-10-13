import { Storage } from "@google-cloud/storage";

export const ALLOWED_CONTENT_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
] as const;
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export interface SignedUrl {
  url: string;
  /** PUT for GCS signed URLs; POST for the local fake-gcs emulator. */
  method: "PUT" | "POST" | "GET";
  headers: Record<string, string>;
  expiresAt: Date;
}

export interface ObjectInfo {
  sizeBytes: number;
  contentType: string | null;
}

export interface StorageDriver {
  createUploadUrl(input: {
    key: string;
    contentType: string;
    expiresInSec?: number;
  }): Promise<SignedUrl>;
  createDownloadUrl(input: {
    key: string;
    fileName?: string;
    expiresInSec?: number;
  }): Promise<SignedUrl>;
  stat(key: string): Promise<ObjectInfo | null>;
}

/** Object key convention: `{service}/{hubId}/{profileId}/{uuid}`. */
export const objectKey = (parts: {
  service: string;
  hubId: string | null;
  ownerId: string;
  objectId: string;
}) =>
  `${parts.service}/${parts.hubId ?? "tanpa-hub"}/${parts.ownerId}/${parts.objectId}`;

/**
 * Google Cloud Storage with V4 signed URLs (private bucket, uniform access).
 * With `emulatorEndpoint` (fake-gcs-server) URLs are unsigned direct URLs.
 */
export const gcsDriver = (opts: {
  bucket: string;
  emulatorEndpoint?: string;
  publicEmulatorEndpoint?: string;
}): StorageDriver => {
  const storage = new Storage(
    opts.emulatorEndpoint
      ? { apiEndpoint: opts.emulatorEndpoint, projectId: "local" }
      : {},
  );
  const bucket = storage.bucket(opts.bucket);
  const publicBase = opts.publicEmulatorEndpoint ?? opts.emulatorEndpoint;

  return {
    async createUploadUrl({ key, contentType, expiresInSec = 600 }) {
      const expiresAt = new Date(Date.now() + expiresInSec * 1000);
      if (publicBase) {
        return {
          url: `${publicBase}/upload/storage/v1/b/${opts.bucket}/o?uploadType=media&name=${encodeURIComponent(key)}`,
          method: "POST",
          headers: { "content-type": contentType },
          expiresAt,
        };
      }
      const [url] = await bucket.file(key).getSignedUrl({
        version: "v4",
        action: "write",
        expires: expiresAt,
        contentType,
      });
      return {
        url,
        method: "PUT",
        headers: { "content-type": contentType },
        expiresAt,
      };
    },

    async createDownloadUrl({ key, fileName, expiresInSec = 300 }) {
      const expiresAt = new Date(Date.now() + expiresInSec * 1000);
      if (publicBase) {
        return {
          url: `${publicBase}/storage/v1/b/${opts.bucket}/o/${encodeURIComponent(key)}?alt=media`,
          method: "GET",
          headers: {},
          expiresAt,
        };
      }
      const [url] = await bucket.file(key).getSignedUrl({
        version: "v4",
        action: "read",
        expires: expiresAt,
        ...(fileName
          ? {
              responseDisposition: `attachment; filename="${fileName.replaceAll('"', "")}"`,
            }
          : {}),
      });
      return { url, method: "GET", headers: {}, expiresAt };
    },

    async stat(key) {
      if (opts.emulatorEndpoint) {
        const res = await fetch(
          `${opts.emulatorEndpoint}/storage/v1/b/${opts.bucket}/o/${encodeURIComponent(key)}`,
        );
        if (res.status === 404) return null;
        if (!res.ok) throw new Error(`emulator stat failed: ${res.status}`);
        const meta = (await res.json()) as {
          size?: string;
          contentType?: string;
        };
        return {
          sizeBytes: Number(meta.size ?? 0),
          contentType: meta.contentType ?? null,
        };
      }
      try {
        const [meta] = await bucket.file(key).getMetadata();
        return {
          sizeBytes: Number(meta.size ?? 0),
          contentType: meta.contentType ?? null,
        };
      } catch (err) {
        if ((err as { code?: number }).code === 404) return null;
        throw err;
      }
    },
  };
};

/** In-memory driver for tests: `put()` simulates the client upload. */
export const memoryDriver = () => {
  const objects = new Map<string, ObjectInfo>();
  const driver: StorageDriver = {
    async createUploadUrl({ key, contentType, expiresInSec = 600 }) {
      return {
        url: `memory://upload/${key}`,
        method: "PUT",
        headers: { "content-type": contentType },
        expiresAt: new Date(Date.now() + expiresInSec * 1000),
      };
    },
    async createDownloadUrl({ key, expiresInSec = 300 }) {
      return {
        url: `memory://download/${key}`,
        method: "GET",
        headers: {},
        expiresAt: new Date(Date.now() + expiresInSec * 1000),
      };
    },
    async stat(key) {
      return objects.get(key) ?? null;
    },
  };
  return {
    driver,
    put: (key: string, info: ObjectInfo) => objects.set(key, info),
  };
};
