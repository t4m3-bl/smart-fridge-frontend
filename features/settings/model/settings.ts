import {
  DEFAULT_INDICATORS,
  normalizeIndicators,
  type Indicator,
} from "@/shared/lib/indicators";
import type { SettingsDto, SettingsPatchDto } from "../api/settings-api";

export interface UserSettings {
  hasNotifications: boolean;
  notificationTime: string;
  timezone: string;
  indicators: Indicator[];
}

export const DEFAULT_SETTINGS: UserSettings = {
  hasNotifications: true,
  notificationTime: "09:00:00",
  timezone: "Europe/Moscow",
  indicators: normalizeIndicators(DEFAULT_INDICATORS),
};

const TIME_PATTERN = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/;

function pad(value: number): string {
  return value.toString().padStart(2, "0");
}

export function normalizeTime(value: string | null | undefined, fallback = ""): string {
  if (!value) {
    return fallback;
  }

  const match = TIME_PATTERN.exec(value.trim());

  if (!match) {
    return fallback;
  }

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3] ?? 0);

  if (hours > 23 || minutes > 59 || seconds > 59) {
    return fallback;
  }

  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

export function toTimeInput(value: string): string {
  const normalized = normalizeTime(value);

  return normalized ? normalized.slice(0, 5) : "";
}

export function toApiTime(value: string): string {
  return normalizeTime(value, DEFAULT_SETTINGS.notificationTime);
}

export function getDeviceTimezone(fallback: string): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || fallback;
  } catch {
    return fallback;
  }
}

export function normalizeSettings(
  input: (Partial<SettingsDto> & Partial<UserSettings>) | null | undefined,
  fallback: UserSettings = DEFAULT_SETTINGS,
): UserSettings {
  return {
    hasNotifications:
      typeof input?.hasNotifications === "boolean"
        ? input.hasNotifications
        : fallback.hasNotifications,
    notificationTime: normalizeTime(
      input?.notificationTime,
      fallback.notificationTime,
    ),
    timezone: input?.timezone?.trim() || fallback.timezone,
    indicators: normalizeIndicators(input?.indicators ?? fallback.indicators),
  };
}

export function settingsToPatch(settings: UserSettings): SettingsPatchDto {
  return {
    hasNotifications: settings.hasNotifications,
    notificationTime: settings.notificationTime,
    timezone: settings.timezone,
    indicators: settings.indicators.map((indicator) => ({
      color: indicator.color,
      maxDays: indicator.maxDays,
    })),
  };
}

export function settingsEqual(a: UserSettings, b: UserSettings): boolean {
  return (
    a.hasNotifications === b.hasNotifications &&
    a.notificationTime === b.notificationTime &&
    a.timezone === b.timezone &&
    a.indicators.length === b.indicators.length &&
    a.indicators.every(
      (indicator, index) =>
        indicator.color === b.indicators[index]?.color &&
        indicator.maxDays === b.indicators[index]?.maxDays,
    )
  );
}
