export interface PushSubscriptionInput {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface StoredPushBinding {
  subscriptionId: string;
  endpoint: string;
  savedAt: number;
}

const BINDING_PREFIX = "sf.push.v1:";

function isBrowser() {
  return typeof window !== "undefined" && typeof navigator !== "undefined";
}

export function isPushSupported(): boolean {
  return (
    isBrowser() &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export function readPushPermission(): NotificationPermission | "unsupported" {
  return isPushSupported() ? Notification.permission : "unsupported";
}

export function isIosPushUnavailable(): boolean {
  if (!isBrowser()) {
    return false;
  }

  const isIos =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && "ontouchend" in document);

  if (!isIos) {
    return false;
  }

  const standalone =
    window.matchMedia?.("(display-mode: standalone)")?.matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;

  return !standalone;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const output = new Uint8Array(rawData.length);

  for (let index = 0; index < rawData.length; index += 1) {
    output[index] = rawData.charCodeAt(index);
  }

  return output;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(null), ms);

    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      () => {
        window.clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

async function getRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!isPushSupported()) {
    return null;
  }

  try {
    const registration = await navigator.serviceWorker.getRegistration();

    if (registration && !registration.active) {
      return (await withTimeout(navigator.serviceWorker.ready, 5000)) ?? registration;
    }

    return registration ?? null;
  } catch {
    return null;
  }
}

export async function getPushSubscription(): Promise<PushSubscription | null> {
  const registration = await getRegistration();

  if (!registration) {
    return null;
  }

  try {
    return await registration.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export function subscriptionToInput(subscription: PushSubscription): PushSubscriptionInput {
  const json = subscription.toJSON();
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;

  if (!json.endpoint || !p256dh || !auth) {
    throw new Error("Неполная push-подписка");
  }

  return { endpoint: json.endpoint, keys: { p256dh, auth } };
}

function isSameServerKey(subscription: PushSubscription, publicKey: string): boolean {
  const current = subscription.options?.applicationServerKey;

  if (!current) {
    return true;
  }

  const expected = urlBase64ToUint8Array(publicKey);
  const actual = new Uint8Array(current);

  return (
    actual.length === expected.length &&
    actual.every((value, index) => value === expected[index])
  );
}

export async function subscribeToPush(publicKey: string): Promise<PushSubscription | null> {
  const registration = await getRegistration();

  if (!registration) {
    return null;
  }

  const existing = await registration.pushManager.getSubscription();

  if (existing && isSameServerKey(existing, publicKey)) {
    return existing;
  }

  if (existing) {
    await existing.unsubscribe().catch(() => undefined);
  }

  return registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(publicKey),
  });
}

export async function unsubscribeFromPush(): Promise<void> {
  const subscription = await getPushSubscription();

  if (subscription) {
    await subscription.unsubscribe();
  }
}

export function readPushBinding(userId: string): StoredPushBinding | null {
  if (!isBrowser()) {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(`${BINDING_PREFIX}${userId}`);

    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw) as Partial<StoredPushBinding>;

    if (typeof parsed.subscriptionId !== "string" || typeof parsed.endpoint !== "string") {
      return null;
    }

    return {
      subscriptionId: parsed.subscriptionId,
      endpoint: parsed.endpoint,
      savedAt: typeof parsed.savedAt === "number" ? parsed.savedAt : 0,
    };
  } catch {
    return null;
  }
}

export function savePushBinding(userId: string, binding: StoredPushBinding) {
  if (!isBrowser()) {
    return;
  }

  try {
    window.localStorage.setItem(`${BINDING_PREFIX}${userId}`, JSON.stringify(binding));
  } catch {
  }
}

export function clearPushBinding(userId: string) {
  if (!isBrowser()) {
    return;
  }

  try {
    window.localStorage.removeItem(`${BINDING_PREFIX}${userId}`);
  } catch {
  }
}

function clearAllPushBindings() {
  if (!isBrowser()) {
    return;
  }

  try {
    const keys: string[] = [];

    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);

      if (key?.startsWith(BINDING_PREFIX)) {
        keys.push(key);
      }
    }

    keys.forEach((key) => window.localStorage.removeItem(key));
  } catch {
  }
}

export async function discardAllPushBindings(): Promise<void> {
  clearAllPushBindings();
  await unsubscribeFromPush().catch(() => undefined);
}
