"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { useAuth } from "@/features/auth/model/auth-context";
import type { AuthRequestHelpers } from "@/shared/api/http-client";
import { fetchSettings, patchSettings } from "../api/settings-api";
import {
  DEFAULT_SETTINGS,
  normalizeSettings,
  settingsEqual,
  settingsToPatch,
  type UserSettings,
} from "./settings";
import { ensurePushBinding } from "./push-notifications";
import { readCachedSettings, writeCachedSettings } from "./settings-storage";

interface SettingsContextValue {
  settings: UserSettings;
  loaded: boolean;
  saving: boolean;
  error: string | null;
  remoteVersion: number;
  save: (next: UserSettings) => Promise<UserSettings>;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

const LOAD_ERROR = "Не удалось загрузить настройки. Показаны сохранённые значения.";
const SAVE_ERROR = "Не удалось сохранить настройки. Проверьте соединение и попробуйте ещё раз.";

const REFRESH_MIN_INTERVAL_MS = 60_000;

export function SettingsProvider({ children }: PropsWithChildren) {
  const { status, userId, accessToken, refreshSession } = useAuth();
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remoteVersion, setRemoteVersion] = useState(0);
  const settingsRef = useRef<UserSettings>(DEFAULT_SETTINGS);
  const userIdRef = useRef<string | null>(userId);
  const tokenRef = useRef<string | null>(accessToken);
  const loadFailedRef = useRef(false);
  const pushSyncRef = useRef<string | null>(null);
  const lastFetchRef = useRef(0);
  const refreshInFlightRef = useRef(false);
  const savingRef = useRef(false);
  const helpersRef = useRef<AuthRequestHelpers>({
    getAccessToken: () => tokenRef.current,
    refreshSession,
  });

  useEffect(() => {
    tokenRef.current = accessToken;
  }, [accessToken]);

  useEffect(() => {
    userIdRef.current = userId;
  }, [userId]);

  useEffect(() => {
    helpersRef.current = {
      getAccessToken: () => tokenRef.current,
      refreshSession,
    };
  }, [refreshSession]);

  const commit = useCallback((next: UserSettings, forUserId: string | null) => {
    const normalized = normalizeSettings(next);

    if (!settingsEqual(settingsRef.current, normalized)) {
      settingsRef.current = normalized;
      setSettings(normalized);
    }

    if (forUserId) {
      writeCachedSettings(forUserId, normalized);
    }
  }, []);

  const load = useCallback(
    async (
      forUserId: string,
      options: { isCancelled?: () => boolean; quiet?: boolean } = {},
    ): Promise<boolean> => {
      const isCancelled = options.isCancelled ?? (() => false);
      const quiet = options.quiet ?? false;
      const cached = readCachedSettings(forUserId);
      const fallback = cached ?? DEFAULT_SETTINGS;

      if (isCancelled()) {
        return false;
      }

      commit(fallback, forUserId);

      if (!quiet) {
        setError(null);
      }

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        loadFailedRef.current = true;
        setLoadedFor(forUserId);
        return false;
      }

      lastFetchRef.current = Date.now();

      try {
        const dto = await fetchSettings(helpersRef.current);

        if (isCancelled()) {
          return false;
        }

        const next = normalizeSettings(dto, fallback);
        const changed = !settingsEqual(settingsRef.current, next);

        commit(next, forUserId);
        loadFailedRef.current = false;
        setError(null);

        return changed;
      } catch {
        if (isCancelled()) {
          return false;
        }

        loadFailedRef.current = true;

        if (!quiet) {
          setError(LOAD_ERROR);
        }

        return false;
      } finally {
        if (!isCancelled()) {
          setLoadedFor(forUserId);
        }
      }
    },
    [commit],
  );

  const refresh = useCallback(
    (forUserId: string) => {
      if (refreshInFlightRef.current || savingRef.current) {
        return;
      }

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return;
      }

      if (Date.now() - lastFetchRef.current < REFRESH_MIN_INTERVAL_MS) {
        return;
      }

      lastFetchRef.current = Date.now();
      refreshInFlightRef.current = true;

      void (async () => {
        try {
          const changed = await load(forUserId, { quiet: true });

          if (changed && userIdRef.current === forUserId) {
            setRemoteVersion((version) => version + 1);
          }
        } finally {
          refreshInFlightRef.current = false;
        }
      })();
    },
    [load],
  );

  useEffect(() => {
    if (status !== "authenticated" || !userId) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      void load(userId, { isCancelled: () => cancelled });
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [load, status, userId]);

  useEffect(() => {
    if (status !== "authenticated" || !userId) {
      return;
    }

    const handleWake = () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }

      refresh(userId);
    };

    document.addEventListener("visibilitychange", handleWake);
    window.addEventListener("focus", handleWake);

    return () => {
      document.removeEventListener("visibilitychange", handleWake);
      window.removeEventListener("focus", handleWake);
    };
  }, [refresh, status, userId]);

  useEffect(() => {
    if (status !== "authenticated" || !userId) {
      return;
    }

    const handleOnline = () => {
      if (loadFailedRef.current) {
        void load(userId);
      }

      if (settingsRef.current.hasNotifications) {
        pushSyncRef.current = null;
        void ensurePushBinding(userId, helpersRef.current);
      }
    };

    window.addEventListener("online", handleOnline);

    return () => window.removeEventListener("online", handleOnline);
  }, [load, status, userId]);

  useEffect(() => {
    if (status !== "authenticated" || !userId || loadedFor !== userId) {
      return;
    }

    const syncKey = `${userId}:${settingsRef.current.hasNotifications}`;

    if (pushSyncRef.current === syncKey) {
      return;
    }

    pushSyncRef.current = syncKey;

    if (settingsRef.current.hasNotifications) {
      void ensurePushBinding(userId, helpersRef.current);
    }
  }, [loadedFor, status, userId]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type !== "PUSH_SUBSCRIPTION_CHANGED") {
        return;
      }

      if (userId && settingsRef.current.hasNotifications) {
        void ensurePushBinding(userId, helpersRef.current);
      }
    };

    navigator.serviceWorker.addEventListener("message", handleMessage);

    return () => navigator.serviceWorker.removeEventListener("message", handleMessage);
  }, [userId]);

  const save = useCallback(
    async (next: UserSettings) => {
      const forUserId = userIdRef.current;

      if (!forUserId) {
        throw new Error("Нет активной сессии");
      }

      const previous = settingsRef.current;
      const normalized = normalizeSettings(next);

      savingRef.current = true;
      commit(normalized, forUserId);
      setSaving(true);
      setError(null);

      try {
        const dto = await patchSettings(helpersRef.current, settingsToPatch(normalized));
        const saved = normalizeSettings(dto, normalized);

        commit(saved, forUserId);
        loadFailedRef.current = false;

        return saved;
      } catch (saveError) {
        commit(previous, forUserId);
        setError(SAVE_ERROR);
        throw saveError;
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
    },
    [commit],
  );

  const value = useMemo<SettingsContextValue>(() => {
    const isCurrentUser = userId !== null && loadedFor === userId;

    return {
      settings: isCurrentUser ? settings : DEFAULT_SETTINGS,
      loaded: isCurrentUser,
      saving,
      error,
      remoteVersion,
      save,
    };
  }, [error, loadedFor, remoteVersion, save, saving, settings, userId]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const context = useContext(SettingsContext);

  if (!context) {
    throw new Error("useSettings must be used within SettingsProvider");
  }

  return context;
}
