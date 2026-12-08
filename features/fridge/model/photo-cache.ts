"use client";

import { getDb } from "./db";

const MAX_CACHED_BYTES = 3 * 1024 * 1024;

const ORPHAN_MIN_AGE_MS = 15 * 60_000;

const PHOTO_DOWNLOAD_TIMEOUT_MS = 15_000;

const MAX_PARALLEL_DOWNLOADS = 3;

const MAX_MEMORY_PHOTOS = 40;

const photoUrls = new Map<string, string>();

const photoRefs = new Map<string, number>();

let persistRequested = false;

let activeDownloads = 0;

const downloadQueue: Array<() => void> = [];

function requestPersistence() {
  if (persistRequested || typeof navigator === "undefined" || !navigator.storage?.persist) {
    return;
  }

  persistRequested = true;
  void navigator.storage.persist().catch(() => undefined);
}

export function acquirePhotoUrl(imageKey: string | null | undefined): string | null {
  if (!imageKey) {
    return null;
  }

  const url = photoUrls.get(imageKey);

  if (!url) {
    return null;
  }

  photoUrls.delete(imageKey);
  photoUrls.set(imageKey, url);
  photoRefs.set(imageKey, (photoRefs.get(imageKey) ?? 0) + 1);

  return url;
}

export function releasePhotoUrl(imageKey: string | null | undefined) {
  if (!imageKey) {
    return;
  }

  const count = (photoRefs.get(imageKey) ?? 0) - 1;

  if (count > 0) {
    photoRefs.set(imageKey, count);
    return;
  }

  photoRefs.delete(imageKey);
  trimPhotoUrls();
}

function trimPhotoUrls() {
  while (photoUrls.size > MAX_MEMORY_PHOTOS) {
    let trimmed = false;

    for (const key of photoUrls.keys()) {
      if (photoRefs.has(key)) {
        continue;
      }

      const staleUrl = photoUrls.get(key);

      photoUrls.delete(key);

      if (staleUrl) {
        URL.revokeObjectURL(staleUrl);
      }

      trimmed = true;
      break;
    }

    if (!trimmed) {
      return;
    }
  }
}

export function rememberPhotoUrl(imageKey: string, blob: Blob): string {
  const existing = photoUrls.get(imageKey);

  if (existing) {
    return existing;
  }

  const url = URL.createObjectURL(blob);

  photoUrls.set(imageKey, url);
  trimPhotoUrls();

  return url;
}

function forgetPhotoUrl(imageKey: string) {
  const url = photoUrls.get(imageKey);

  photoRefs.delete(imageKey);

  if (!url) {
    return;
  }

  photoUrls.delete(imageKey);
  URL.revokeObjectURL(url);
}

async function acquireDownloadSlot() {
  if (activeDownloads < MAX_PARALLEL_DOWNLOADS) {
    activeDownloads += 1;
    return;
  }

  await new Promise<void>((resolve) => downloadQueue.push(resolve));
  activeDownloads += 1;
}

function releaseDownloadSlot() {
  activeDownloads = Math.max(0, activeDownloads - 1);

  const next = downloadQueue.shift();

  if (next) {
    next();
  }
}

export async function getCachedPhoto(imageKey: string | null | undefined): Promise<Blob | null> {
  if (!imageKey) {
    return null;
  }

  try {
    const row = await getDb().photos.get(imageKey);
    return row?.blob ?? null;
  } catch (error) {
    console.warn("Не удалось прочитать фото из кеша", error);
    return null;
  }
}

export async function cachePhoto(
  userId: string,
  imageKey: string,
  blob: Blob,
): Promise<void> {
  if (!userId || !imageKey || blob.size === 0 || blob.size > MAX_CACHED_BYTES) {
    return;
  }

  try {
    requestPersistence();
    await getDb().photos.put({
      imageKey,
      userId,
      blob,
      cachedAt: Date.now(),
      size: blob.size,
    });
  } catch (error) {
    console.warn("Не удалось закешировать фото продукта", error);
  }
}

export async function downloadPhoto(
  url: string,
  imageKey: string,
  userId: string,
): Promise<Blob | null> {
  await acquireDownloadSlot();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PHOTO_DOWNLOAD_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      mode: "cors",
      credentials: "omit",
      signal: controller.signal,
    });

    if (!response.ok) {
      return null;
    }

    const blob = await response.blob();

    if (!blob.type.startsWith("image/")) {
      return null;
    }

    await cachePhoto(userId, imageKey, blob);

    return blob;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    releaseDownloadSlot();
  }
}

export async function dropPhotoIfUnused(imageKey: string | null | undefined): Promise<void> {
  if (!imageKey) {
    return;
  }

  try {
    const db = getDb();

    await db.transaction("rw", db.products, db.photos, async () => {
      const used = await db.products.where("imageKey").equals(imageKey).count();

      if (used === 0) {
        await db.photos.delete(imageKey);
      }
    });

    forgetPhotoUrl(imageKey);
  } catch (error) {
    console.warn("Не удалось удалить фото из кеша", error);
  }
}

export async function collectOrphanPhotos(userId: string): Promise<number> {
  if (!userId) {
    return 0;
  }

  try {
    const db = getDb();

    return await db.transaction("rw", db.products, db.photos, async () => {
      const cachedKeys = (await db.photos
        .where("userId")
        .equals(userId)
        .primaryKeys()) as string[];

      if (cachedKeys.length === 0) {
        return 0;
      }

      const referenced = new Set(
        (await db.products.where("userId").equals(userId).toArray())
          .map((product) => product.imageKey)
          .filter((key): key is string => Boolean(key)),
      );
      const staleThreshold = Date.now() - ORPHAN_MIN_AGE_MS;
      const staleKeys = new Set<string>(
        (await db.photos.where("cachedAt").below(staleThreshold).primaryKeys()) as string[],
      );
      const orphans = cachedKeys.filter(
        (key) => !referenced.has(key) && staleKeys.has(key),
      );

      if (orphans.length > 0) {
        await db.photos.bulkDelete(orphans);
        orphans.forEach(forgetPhotoUrl);
      }

      return orphans.length;
    });
  } catch (error) {
    console.warn("Не удалось собрать осиротевшие фото", error);
    return 0;
  }
}
