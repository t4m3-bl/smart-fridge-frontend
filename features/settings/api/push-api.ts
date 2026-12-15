import { requestJson, requestJsonWithAuthRetry, type AuthRequestHelpers } from "@/shared/api/http-client";
import type { PushSubscriptionInput } from "@/shared/pwa/push";

const PUSH_TIMEOUT_MS = 10_000;

export interface VapidPublicKeyDto {
  publicKey: string;
}

export interface PushSubscriptionRegisteredDto {
  id: string;
}

export function fetchVapidPublicKey(): Promise<VapidPublicKeyDto> {
  return requestJson<VapidPublicKeyDto>("/push/vapid", { timeoutMs: PUSH_TIMEOUT_MS });
}

export function registerPushSubscription(
  helpers: AuthRequestHelpers,
  input: PushSubscriptionInput,
): Promise<PushSubscriptionRegisteredDto> {
  return requestJsonWithAuthRetry<PushSubscriptionRegisteredDto>(
    "/push/subscriptions",
    { method: "PUT", body: input, timeoutMs: PUSH_TIMEOUT_MS },
    helpers,
  );
}

export function revokePushSubscription(
  helpers: AuthRequestHelpers,
  subscriptionId: string,
): Promise<void> {
  return requestJsonWithAuthRetry<void>(
    `/push/subscriptions/${encodeURIComponent(subscriptionId)}`,
    { method: "DELETE", timeoutMs: PUSH_TIMEOUT_MS },
    helpers,
  );
}
