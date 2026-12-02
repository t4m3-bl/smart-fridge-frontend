"use client";

import { useEffect, useState } from "react";
import { getDeviceTimezone } from "./settings";

export function useDeviceTimezone(fallback: string): string {
  const [timezone, setTimezone] = useState(() => getDeviceTimezone(fallback));

  useEffect(() => {
    const update = () => setTimezone(getDeviceTimezone(fallback));

    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);

    return () => {
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [fallback]);

  return timezone;
}
