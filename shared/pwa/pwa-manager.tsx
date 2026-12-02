"use client";

import { useEffect, useRef, useState, type TouchEvent } from "react";
import { useOffline } from "next/offline";
import { Icon } from "@/shared/ui/icon";
import { useOfflineState } from "@/shared/lib/use-offline-state";
import styles from "./pwa-manager.module.css";

const UPDATE_CHECK_INTERVAL = 60 * 60 * 1000;
const OFFLINE_DISMISS_SWIPE_PX = 24;

export function PwaManager() {
  const navigationOffline = useOffline();
  const appOffline = useOfflineState();
  const offline = navigationOffline || appOffline;
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [offlineDismissed, setOfflineDismissed] = useState(false);
  const applyingUpdate = useRef(false);
  const offlineTouchStartY = useRef<number | null>(null);

  useEffect(() => {
    const handleOnline = () => setOfflineDismissed(false);

    window.addEventListener("online", handleOnline);

    return () => window.removeEventListener("online", handleOnline);
  }, []);

  const handleOfflineTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    offlineTouchStartY.current = event.touches[0]?.clientY ?? null;
  };

  const handleOfflineTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const startY = offlineTouchStartY.current;
    const endY = event.changedTouches[0]?.clientY;

    offlineTouchStartY.current = null;

    if (startY === null || endY === undefined) {
      return;
    }

    if (Math.abs(endY - startY) >= OFFLINE_DISMISS_SWIPE_PX) {
      setOfflineDismissed(true);
    }
  };

  useEffect(() => {
    if (!("serviceWorker" in navigator)) {
      return;
    }

    let disposed = false;
    const cleanups: Array<() => void> = [];
    const isDev = process.env.NODE_ENV !== "production";
    const scriptUrl = isDev ? "/sw.js?dev=1" : "/sw.js";
    const hadController = Boolean(navigator.serviceWorker.controller);

    const handleControllerChange = () => {
      if (isDev) {
        if (hadController) {
          window.location.reload();
        }
        return;
      }

      if (!applyingUpdate.current) return;

      window.location.reload();
    };

    const watchWorker = (worker: ServiceWorker | null) => {
      if (!worker || disposed) return;

      const notifyIfReady = () => {
        if (disposed || worker.state !== "installed") return;
        if (!navigator.serviceWorker.controller) return;

        if (isDev) {
          worker.postMessage({ type: "SKIP_WAITING" });
          return;
        }

        setWaitingWorker(worker);
        setDismissed(false);
      };

      if (worker.state === "installed") {
        notifyIfReady();
        return;
      }

      worker.addEventListener("statechange", notifyIfReady);
      cleanups.push(() => worker.removeEventListener("statechange", notifyIfReady));
    };

    navigator.serviceWorker.addEventListener(
      "controllerchange",
      handleControllerChange,
    );
    cleanups.push(() =>
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        handleControllerChange,
      ),
    );

    navigator.serviceWorker
      .register(scriptUrl, { scope: "/", updateViaCache: "none" })
      .then((registration) => {
        if (disposed) return;

        watchWorker(registration.waiting);

        const handleUpdateFound = () => watchWorker(registration.installing);
        registration.addEventListener("updatefound", handleUpdateFound);
        cleanups.push(() =>
          registration.removeEventListener("updatefound", handleUpdateFound),
        );

        const checkForUpdate = () => {
          if (document.visibilityState === "visible" && navigator.onLine) {
            void registration.update().catch(() => undefined);
          }
        };

        window.addEventListener("online", checkForUpdate);
        document.addEventListener("visibilitychange", checkForUpdate);
        const interval = window.setInterval(
          checkForUpdate,
          UPDATE_CHECK_INTERVAL,
        );

        cleanups.push(() => {
          window.removeEventListener("online", checkForUpdate);
          document.removeEventListener("visibilitychange", checkForUpdate);
          window.clearInterval(interval);
        });
      })
      .catch((error) => {
        console.error("Не удалось зарегистрировать service worker", error);
      });

    return () => {
      disposed = true;
      cleanups.forEach((cleanup) => cleanup());
    };
  }, []);

  const handleUpdate = () => {
    if (!waitingWorker) return;

    applyingUpdate.current = true;
    waitingWorker.postMessage({ type: "SKIP_WAITING" });
  };

  const showUpdate = waitingWorker !== null && !dismissed;
  const showOffline = offline && !offlineDismissed;

  if (!showOffline && !showUpdate) {
    return null;
  }

  return (
    <div className={styles.stack}>
      {showOffline ? (
        <div
          className={styles.offline}
          role="status"
          onTouchStart={handleOfflineTouchStart}
          onTouchEnd={handleOfflineTouchEnd}
        >
          <Icon name="cloud-off" size={16} />
          <span>Нет сети — изменения сохранятся на устройстве</span>
          <button
            type="button"
            className={styles.offlineClose}
            onClick={() => setOfflineDismissed(true)}
            aria-label="Скрыть уведомление об офлайне"
          >
            <Icon name="x" size={14} />
          </button>
        </div>
      ) : null}

      {showUpdate ? (
        <div className={styles.update} role="status">
          <span className={styles.updateText}>Доступна новая версия</span>
          <button
            type="button"
            className={styles.updateAction}
            onClick={handleUpdate}
          >
            Обновить
          </button>
          <button
            type="button"
            className={styles.updateClose}
            onClick={() => setDismissed(true)}
            aria-label="Скрыть уведомление об обновлении"
          >
            <Icon name="x" size={16} />
          </button>
        </div>
      ) : null}
    </div>
  );
}
