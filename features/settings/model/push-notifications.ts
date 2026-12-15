import { isApiError, isNetworkError } from "@/shared/api/api-error";
import type { AuthRequestHelpers } from "@/shared/api/http-client";
import {
  clearPushBinding,
  getPushSubscription,
  isPushSupported,
  readPushBinding,
  savePushBinding,
  subscribeToPush,
  subscriptionToInput,
  unsubscribeFromPush,
} from "@/shared/pwa/push";
import {
  fetchVapidPublicKey,
  registerPushSubscription,
  revokePushSubscription,
} from "../api/push-api";

export const PUSH_DENIED_ERROR =
  "Уведомления запрещены в настройках браузера. Разрешите их для этого сайта и попробуйте снова.";
export const PUSH_BINDING_EVENT = "sf:push-binding";

async function persistBinding(
  userId: string,
  subscription: PushSubscription,
  helpers: AuthRequestHelpers,
) {
  const { id } = await registerPushSubscription(helpers, subscriptionToInput(subscription));

  savePushBinding(userId, {
    subscriptionId: id,
    endpoint: subscription.endpoint,
    savedAt: Date.now(),
  });

  window.dispatchEvent(new Event(PUSH_BINDING_EVENT));

  return id;
}

export async function ensurePushBinding(
  userId: string,
  helpers: AuthRequestHelpers,
): Promise<boolean> {
  if (!isPushSupported() || Notification.permission !== "granted") {
    return false;
  }

  try {
    let subscription = await getPushSubscription();

    if (!subscription) {
      const { publicKey } = await fetchVapidPublicKey();

      subscription = await subscribeToPush(publicKey);
    }

    if (!subscription) {
      return false;
    }

    const binding = readPushBinding(userId);

    if (binding?.subscriptionId && binding.endpoint === subscription.endpoint) {
      return true;
    }

    await persistBinding(userId, subscription, helpers);

    return true;
  } catch {
    return false;
  }
}

export async function enablePushNotifications(
  userId: string,
  helpers: AuthRequestHelpers,
): Promise<boolean> {
  if (!isPushSupported() || Notification.permission !== "granted") {
    return false;
  }

  const { publicKey } = await fetchVapidPublicKey();
  const subscription = await subscribeToPush(publicKey);

  if (!subscription) {
    return false;
  }

  await persistBinding(userId, subscription, helpers);

  return true;
}

export async function disablePushNotifications(
  userId: string,
  helpers: AuthRequestHelpers,
): Promise<void> {
  const binding = readPushBinding(userId);

  if (binding?.subscriptionId) {
    try {
      await revokePushSubscription(helpers, binding.subscriptionId);
    } catch {
    }
  }

  await unsubscribeFromPush().catch(() => undefined);
  clearPushBinding(userId);
  window.dispatchEvent(new Event(PUSH_BINDING_EVENT));
}

export function describePushError(error: unknown): string {
  if (isNetworkError(error)) {
    return "Не удалось связаться с сервером. Проверьте соединение и попробуйте ещё раз.";
  }

  if (isApiError(error)) {
    if (error.status === 503) {
      return "Уведомления на сервере пока не настроены. Попробуйте позже.";
    }

    if (error.status === 409) {
      return "Этот браузер уже привязан к другому аккаунту. Войдите в него и выключите уведомления или очистите данные сайта.";
    }
  }

  return "Не удалось включить уведомления. Попробуйте ещё раз.";
}
