"use client";

import { useAuthGuard } from "@/features/auth/model/use-auth-guard";
import { SessionCheck } from "@/features/auth/ui/session-check";
import { NotificationsScreen } from "@/features/settings/ui/notifications-screen/notifications-screen";

export default function SettingsNotificationsPage() {
  const isAuthenticated = useAuthGuard();

  if (!isAuthenticated) {
    return <SessionCheck />;
  }

  return <NotificationsScreen />;
}
