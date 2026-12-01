"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/features/auth/model/auth-context";
import { describeSync } from "@/features/fridge/model/sync-status";
import { requestFullSync } from "@/features/fridge/model/sync-engine";
import { useSyncStatus } from "@/features/fridge/model/sync-provider";
import { useOnlineStatus } from "@/features/fridge/model/use-online-status";
import { Icon } from "@/shared/ui/icon";
import styles from "../settings.module.css";

export interface SettingsPageProps {
  isLoggingOut: boolean;
  handleLogout: () => void;
}

export default function SettingsScreen({ isLoggingOut, handleLogout }: SettingsPageProps) {
  const { email } = useAuth();
  const router = useRouter();
  const online = useOnlineStatus();
  const sync = useSyncStatus();
  const syncInfo = describeSync(sync, !online, "Всё сохранено");
  const avatarLetter = email?.trim().charAt(0).toUpperCase() || null;

  const syncIcon =
    syncInfo.state === "synced"
      ? "check"
      : syncInfo.state === "syncing" || syncInfo.state === "pending"
        ? "refresh-cw"
        : "cloud-off";

  const handleSync = () => {
    if (!online) {
      return;
    }

    if (sync.conflicts > 0) {
      router.push("/fridge");
      return;
    }

    requestFullSync();
  };

  return (
    <main className={styles.screen}>
      <div className={styles.inner}>
        <nav className={styles.nav}>
          <Link href="/fridge" className={styles.back}>
            <Icon name="arrowLeft" size={26} />
            <span>Холодильник</span>
          </Link>
        </nav>

        <header className={styles.profile}>
          <div className={styles.avatar}>
            {avatarLetter ?? <Icon name="settings" size={24} />}
          </div>
          <div className={styles.identity}>
            <p className={styles.name}>Мой профиль</p>
            <p className={styles.email}>{email ?? "Аккаунт"}</p>
          </div>
        </header>

        <div className={styles.group}>
          <Link href="/settings/notifications" className={styles.row}>
            <Icon name="bell" size={20} className={styles.rowIcon} />
            <span className={styles.rowLabel}>Уведомления</span>
            <Icon name="chevron-right" size={18} className={styles.rowChevron} />
          </Link>

          <button
            type="button"
            className={styles.row}
            onClick={handleSync}
            disabled={!online}
            aria-label={`Синхронизация: ${syncInfo.label}. Нажмите, чтобы синхронизировать сейчас`}
          >
            <Icon name="refresh-cw" size={20} className={styles.rowIcon} />
            <span className={styles.rowLabel}>Синхронизация</span>
            <span className={styles.syncValue} data-state={syncInfo.state} aria-live="polite">
              <Icon name={syncIcon} size={17} className={styles.syncIcon} />
              <span>{syncInfo.label}</span>
            </span>
          </button>
        </div>

        <p className={styles.sectionLabel}>Аккаунт</p>

        <div className={styles.group}>
          <div className={styles.row} aria-disabled="true">
            <span className={styles.rowLabel}>Изменить пароль</span>
            <Icon name="chevron-right" size={18} className={styles.rowChevron} />
          </div>
          <div className={styles.row} aria-disabled="true">
            <span className={styles.rowLabel}>Яндекс ID</span>
            <span className={styles.rowValue}>Не привязан</span>
            <Icon name="chevron-right" size={18} className={styles.rowChevron} />
          </div>
        </div>

        <div className={styles.logoutWrap}>
          <button
            type="button"
            className={styles.logout}
            onClick={handleLogout}
            disabled={isLoggingOut}
          >
            {isLoggingOut ? "Выходим…" : "Выйти из аккаунта"}
          </button>
        </div>
      </div>
    </main>
  );
}
