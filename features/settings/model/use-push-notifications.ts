"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/features/auth/model/auth-context";
import type { AuthRequestHelpers } from "@/shared/api/http-client";
import {
  getPushSubscription,
  isIosPushUnavailable,
  isPushSupported,
  readPushBinding,
  readPushPermission,
} from "@/shared/pwa/push";
import {
  describePushError,
  disablePushNotifications,
  enablePushNotifications,
  PUSH_BINDING_EVENT,
  PUSH_DENIED_ERROR,
} from "./push-notifications";

export type PushPermission = NotificationPermission | "unsupported";

export interface PushNotificationsController {
  supported: boolean;
  needsIosInstall: boolean;
  permission: PushPermission;
  linked: boolean;
  busy: boolean;
  error: string | null;
  enable: () => Promise<boolean>;
  disable: () => Promise<void>;
  refresh: () => Promise<void>;
}

export function usePushNotifications(): PushNotificationsController {
  const { userId, accessToken, refreshSession } = useAuth();
  const [supported, setSupported] = useState(false);
  const [needsIosInstall, setNeedsIosInstall] = useState(false);
  const [permission, setPermission] = useState<PushPermission>("unsupported");
  const [linked, setLinked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tokenRef = useRef<string | null>(accessToken);
  const helpersRef = useRef<AuthRequestHelpers>({
    getAccessToken: () => tokenRef.current,
    refreshSession,
  });

  useEffect(() => {
    tokenRef.current = accessToken;
  }, [accessToken]);

  useEffect(() => {
    helpersRef.current = {
      getAccessToken: () => tokenRef.current,
      refreshSession,
    };
  }, [refreshSession]);

  const refresh = useCallback(async () => {
    const isSupported = isPushSupported();

    setSupported(isSupported);
    setNeedsIosInstall(isIosPushUnavailable());
    setPermission(readPushPermission());

    if (!isSupported || !userId) {
      setLinked(false);
      return;
    }

    const subscription = await getPushSubscription();
    const binding = readPushBinding(userId);

    setLinked(
      Boolean(
        subscription &&
          binding?.subscriptionId &&
          binding.endpoint === subscription.endpoint,
      ),
    );
  }, [userId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refresh();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [refresh]);

  useEffect(() => {
    const handleVisible = () => {
      if (document.visibilityState === "visible") {
        void refresh();
      }
    };

    document.addEventListener("visibilitychange", handleVisible);

    return () => document.removeEventListener("visibilitychange", handleVisible);
  }, [refresh]);

  useEffect(() => {
    const handleBinding = () => {
      void refresh();
    };

    window.addEventListener(PUSH_BINDING_EVENT, handleBinding);

    return () => window.removeEventListener(PUSH_BINDING_EVENT, handleBinding);
  }, [refresh]);

  const enable = useCallback(async () => {
    if (!userId || !isPushSupported()) {
      return false;
    }

    setBusy(true);
    setError(null);

    try {
      const nextPermission = await Notification.requestPermission();

      setPermission(nextPermission);

      if (nextPermission !== "granted") {
        setLinked(false);
        setError(
          nextPermission === "denied"
            ? PUSH_DENIED_ERROR
            : "Разрешите уведомления в браузере, чтобы получать ежедневную сводку.",
        );
        return false;
      }

      const ok = await enablePushNotifications(userId, helpersRef.current);

      setLinked(ok);

      if (!ok) {
        setError("Не удалось подключить это устройство к сводке. Попробуйте ещё раз.");
      }

      return ok;
    } catch (enableError) {
      setError(describePushError(enableError));
      setLinked(false);
      return false;
    } finally {
      setBusy(false);
    }
  }, [userId]);

  const disable = useCallback(async () => {
    if (!userId) {
      return;
    }

    setBusy(true);
    setError(null);

    try {
      await disablePushNotifications(userId, helpersRef.current);
    } catch (disableError) {
      setError(describePushError(disableError));
    } finally {
      setLinked(false);
      setBusy(false);
    }
  }, [userId]);

  return {
    supported,
    needsIosInstall,
    permission,
    linked,
    busy,
    error,
    enable,
    disable,
    refresh,
  };
}
