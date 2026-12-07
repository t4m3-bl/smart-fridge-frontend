import { requestJsonWithAuthRetry, type AuthRequestHelpers } from "@/shared/api/http-client";
import type { Indicator } from "@/shared/lib/indicators";

export interface SettingsDto {
  hasNotifications?: boolean;
  notificationTime?: string;
  timezone?: string;
  indicators?: Indicator[];
}

export type SettingsPatchDto = SettingsDto;

const SETTINGS_TIMEOUT_MS = 8_000;

export async function fetchSettings(helpers: AuthRequestHelpers): Promise<SettingsDto> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SETTINGS_TIMEOUT_MS);

  try {
    return await requestJsonWithAuthRetry<SettingsDto>(
      "/settings",
      { method: "GET", signal: controller.signal },
      helpers,
    );
  } finally {
    clearTimeout(timer);
  }
}

export function patchSettings(
  helpers: AuthRequestHelpers,
  patch: SettingsPatchDto,
): Promise<SettingsDto> {
  return requestJsonWithAuthRetry<SettingsDto>(
    "/settings",
    { method: "PATCH", body: patch },
    helpers,
  );
}
