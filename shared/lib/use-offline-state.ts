"use client";

import { useAuth } from "@/features/auth/model/auth-context";
import { useOnlineStatus } from "./use-online-status";

export function useOfflineState(): boolean {
  const { isOffline } = useAuth();
  const online = useOnlineStatus();

  return isOffline || !online;
}
