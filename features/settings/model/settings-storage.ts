import { normalizeSettings, type UserSettings } from "./settings";

const STORAGE_PREFIX = "sf.settings.v1";

function storageKey(userId: string): string {
  return `${STORAGE_PREFIX}:${userId}`;
}

export function readCachedSettings(userId: string): UserSettings | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(storageKey(userId));

    if (!raw) {
      return null;
    }

    const parsed: unknown = JSON.parse(raw);

    if (!parsed || typeof parsed !== "object") {
      return null;
    }

    return normalizeSettings(parsed as Partial<UserSettings>);
  } catch {
    return null;
  }
}

export function writeCachedSettings(userId: string, settings: UserSettings): void {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(settings));
  } catch {
  }
}
