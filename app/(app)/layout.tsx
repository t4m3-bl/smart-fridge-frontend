import type { ReactNode } from "react";
import { FridgeSyncProvider } from "@/features/fridge/model/sync-provider";
import { SettingsProvider } from "@/features/settings/model/settings-context";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <SettingsProvider>
      <FridgeSyncProvider>{children}</FridgeSyncProvider>
    </SettingsProvider>
  );
}
