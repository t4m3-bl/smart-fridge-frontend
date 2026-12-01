import type { SyncSnapshot } from "./sync-engine";

export type SyncVisualState =
  | "synced"
  | "syncing"
  | "pending"
  | "offline"
  | "error"
  | "conflict";

export interface SyncPresentation {
  state: SyncVisualState;
  label: string;
}

export function describeSync(
  sync: SyncSnapshot,
  isOffline: boolean,
  idleLabel = "Синхронизировано",
): SyncPresentation {
  if (sync.conflicts > 0) {
    return { state: "conflict", label: `Конфликты · ${sync.conflicts}` };
  }

  if (isOffline) {
    return { state: "offline", label: "Офлайн" };
  }

  if (sync.status === "error") {
    return {
      state: "error",
      label: `Ошибка${sync.pending > 0 ? ` · ${sync.pending}` : ""}`,
    };
  }

  if (sync.status === "syncing") {
    return { state: "syncing", label: "Синхронизируем…" };
  }

  if (sync.pending > 0) {
    return { state: "pending", label: `Ждут отправки · ${sync.pending}` };
  }

  return { state: "synced", label: idleLabel };
}
