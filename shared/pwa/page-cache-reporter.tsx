"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export function PageCacheReporter() {
  const pathname = usePathname();

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !navigator.onLine) {
      return;
    }

    let cancelled = false;

    const cacheCurrentPage = async () => {
      try {
        const registration = await navigator.serviceWorker.ready;

        if (cancelled) return;

        const worker =
          navigator.serviceWorker.controller ?? registration.active;

        worker?.postMessage({ type: "CACHE_PAGE", url: window.location.href });
      } catch {
      }
    };

    void cacheCurrentPage();

    return () => {
      cancelled = true;
    };
  }, [pathname]);

  return null;
}
