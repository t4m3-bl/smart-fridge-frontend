"use client";

import { useState, type CSSProperties } from "react";
import { BottomSheet } from "@/shared/ui/bottom-sheet";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon";
import { useSettings } from "@/features/settings/model/settings-context";
import {
  addDays,
  formatDayMonth,
  fromDateInputValue,
  parseDateValue,
} from "@/features/fridge/model/dates";
import { getProductStatus } from "@/features/fridge/model/product-status";
import { updateProduct } from "@/features/fridge/model/products-repository";
import type { Product } from "@/features/fridge/model/types";
import { pluralize } from "@/shared/lib/format/pluralize";
import styles from "./open-package-sheet.module.css";

const SHELF_LIFE_PRESETS = [1, 3, 5, 7] as const;
const CUSTOM_DAYS = "custom";
const DEFAULT_SHELF_LIFE = 3;

type DateMode = "today" | "yesterday" | "custom";
type DaysMode = number | typeof CUSTOM_DAYS;

interface OpenPackageSheetProps {
  open: boolean;
  session: number;
  todayValue: string;
  yesterdayValue: string;
  product: Product;
  userId: string;
  onClose: () => void;
  onOpened: (message: string) => void;
}

export function OpenPackageSheet({
  open,
  session,
  todayValue,
  yesterdayValue,
  product,
  userId,
  onClose,
  onOpened,
}: OpenPackageSheetProps) {
  return (
    <BottomSheet open={open} onClose={onClose} title="Открыть упаковку">
      {session > 0 ? (
        <OpenPackageSheetContent
          key={session}
          todayValue={todayValue}
          yesterdayValue={yesterdayValue}
          product={product}
          userId={userId}
          onOpened={onOpened}
        />
      ) : null}
    </BottomSheet>
  );
}

interface OpenPackageSheetContentProps {
  todayValue: string;
  yesterdayValue: string;
  product: Product;
  userId: string;
  onOpened: (message: string) => void;
}

function isPresetDays(value: number): boolean {
  return SHELF_LIFE_PRESETS.some((preset) => preset === value);
}

function OpenPackageSheetContent({
  todayValue,
  yesterdayValue,
  product,
  userId,
  onOpened,
}: OpenPackageSheetContentProps) {
  const { settings } = useSettings();
  const existingDays = product.shelfLifeAfterOpening;
  const hasCustomInitial =
    existingDays !== null && !isPresetDays(existingDays);

  const [dateMode, setDateMode] = useState<DateMode>("today");
  const [customDate, setCustomDate] = useState(todayValue);
  const [daysMode, setDaysMode] = useState<DaysMode>(
    hasCustomInitial ? CUSTOM_DAYS : (existingDays ?? DEFAULT_SHELF_LIFE),
  );
  const [customDays, setCustomDays] = useState(
    hasCustomInitial ? String(existingDays) : "",
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openedValue =
    dateMode === "today"
      ? todayValue
      : dateMode === "yesterday"
        ? yesterdayValue
        : customDate;
  const openedDate = fromDateInputValue(openedValue);
  const parsedCustomDays = Number(customDays);
  const customDaysValid =
    customDays.trim() !== "" &&
    Number.isInteger(parsedCustomDays) &&
    parsedCustomDays >= 1 &&
    parsedCustomDays <= 365;
  const shelfDays =
    daysMode === CUSTOM_DAYS ? (customDaysValid ? parsedCustomDays : null) : daysMode;

  const packageExpiry = parseDateValue(product.expiresAt);
  const openedExpiry = openedDate && shelfDays !== null ? addDays(openedDate, shelfDays) : null;
  const recalculated = Boolean(
    openedExpiry && packageExpiry && openedExpiry.getTime() < packageExpiry.getTime(),
  );
  const packageWins = Boolean(
    openedExpiry && packageExpiry && openedExpiry.getTime() >= packageExpiry.getTime(),
  );
  const nextExpiry =
    openedExpiry && packageExpiry
      ? openedExpiry.getTime() < packageExpiry.getTime()
        ? openedExpiry
        : packageExpiry
      : packageExpiry;
  const previewStatus =
    openedDate && shelfDays !== null && packageExpiry
      ? getProductStatus(
          {
            ...product,
            openedAt: openedValue,
            shelfLifeAfterOpening: shelfDays,
          },
          settings.indicators,
        )
      : null;
  const previewStyle = previewStatus?.color
    ? ({ "--status-color": previewStatus.color } as CSSProperties)
    : undefined;

  const unit = pluralize(shelfDays ?? 0, ["день", "дня", "дней"]);
  const dateError = dateMode === "custom" && !openedDate ? "Укажите дату вскрытия" : null;
  const daysError =
    daysMode === CUSTOM_DAYS && shelfDays === null ? "Укажите срок от 1 до 365 дней" : null;
  const canSubmit = Boolean(openedDate && shelfDays !== null && nextExpiry && !saving);

  const handleCustomDate = () => {
    if (!customDate) {
      setCustomDate(todayValue);
    }

    setDateMode("custom");
  };

  const handleCustomDays = () => {
    if (customDays === "") {
      setCustomDays(String(typeof daysMode === "number" ? daysMode : DEFAULT_SHELF_LIFE));
    }

    setDaysMode(CUSTOM_DAYS);
  };

  const handleConfirm = async () => {
    if (!openedDate || !openedValue || shelfDays === null || !nextExpiry) {
      return;
    }

    setSaving(true);
    setError(null);

    try {
      await updateProduct(userId, product.id, {
        openedAt: openedValue,
        shelfLifeAfterOpening: shelfDays,
      });

      const message = recalculated
        ? `Срок пересчитан: до ${formatDayMonth(nextExpiry)}`
        : `Упаковка открыта · срок до ${formatDayMonth(nextExpiry)}`;

      onOpened(message);
    } catch (confirmError) {
      console.error("Не удалось открыть упаковку", confirmError);
      setError("Не удалось открыть упаковку. Попробуйте ещё раз.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.body}>
      <div className={styles.section}>
        <span className={styles.label}>Когда открыли</span>
        <div className={styles.chips}>
          <button
            type="button"
            className={[styles.chip, dateMode === "today" ? styles.chipActive : ""]
              .filter(Boolean)
              .join(" ")}
            onClick={() => setDateMode("today")}
            aria-pressed={dateMode === "today"}
          >
            Сегодня
          </button>
          <button
            type="button"
            className={[styles.chip, dateMode === "yesterday" ? styles.chipActive : ""]
              .filter(Boolean)
              .join(" ")}
            onClick={() => setDateMode("yesterday")}
            aria-pressed={dateMode === "yesterday"}
          >
            Вчера
          </button>
          <button
            type="button"
            className={[styles.chip, dateMode === "custom" ? styles.chipActive : ""]
              .filter(Boolean)
              .join(" ")}
            onClick={handleCustomDate}
            aria-pressed={dateMode === "custom"}
          >
            <Icon name="calendar" size={16} />
            Другая дата
          </button>
        </div>
        {dateMode === "custom" ? (
          <div className={styles.customField}>
            <input
              type="date"
              className={[styles.input, styles.dateInput].join(" ")}
              value={customDate}
              max={todayValue || undefined}
              onChange={(event) => setCustomDate(event.target.value)}
              aria-label="Дата вскрытия"
              aria-invalid={!openedDate}
            />
            <Icon name="calendar" size={18} className={styles.dateIcon} />
          </div>
        ) : null}
        {dateError ? <p className={styles.error}>{dateError}</p> : null}
      </div>

      <div className={styles.section}>
        <span className={styles.label}>Хранить после вскрытия</span>
        <div className={styles.chips}>
          {SHELF_LIFE_PRESETS.map((days) => (
            <button
              key={days}
              type="button"
              className={[styles.chip, daysMode === days ? styles.chipActive : ""]
                .filter(Boolean)
                .join(" ")}
              onClick={() => setDaysMode(days)}
              aria-pressed={daysMode === days}
            >
              {days}
            </button>
          ))}
          <button
            type="button"
            className={[styles.chip, daysMode === CUSTOM_DAYS ? styles.chipActive : ""]
              .filter(Boolean)
              .join(" ")}
            onClick={handleCustomDays}
            aria-pressed={daysMode === CUSTOM_DAYS}
          >
            Другое
          </button>
          {daysMode !== CUSTOM_DAYS ? <span className={styles.unit}>{unit}</span> : null}
        </div>
        {daysMode === CUSTOM_DAYS ? (
          <div className={styles.customDaysRow}>
            <input
              type="number"
              min={1}
              max={365}
              inputMode="numeric"
              className={[styles.input, styles.daysInput].join(" ")}
              value={customDays}
              onChange={(event) => setCustomDays(event.target.value)}
              aria-label="Срок хранения после вскрытия, дней"
              aria-invalid={shelfDays === null}
            />
            <span className={styles.unit}>{unit}</span>
          </div>
        ) : null}
        {daysError ? <p className={styles.error}>{daysError}</p> : null}
      </div>

      {nextExpiry && previewStatus ? (
        <div className={styles.preview}>
          <div className={styles.previewLeft}>
            <span className={styles.previewLabel}>
              {recalculated ? "Новый срок" : "Срок на упаковке"}
            </span>
            {recalculated && packageExpiry ? (
              <span className={styles.previewOld}>{formatDayMonth(packageExpiry)}</span>
            ) : null}
          </div>
          <div className={styles.previewRight}>
            <span className={styles.previewDate}>{formatDayMonth(nextExpiry)}</span>
            <span
              className={styles.badge}
              data-status={previewStatus.status}
              style={previewStyle}
            >
              <span className={styles.dot} />
              <span className={styles.badgeLabel}>{previewStatus.label}</span>
            </span>
          </div>
        </div>
      ) : null}

      <div className={styles.footer}>
        {packageWins ? (
          <p className={styles.hint}>Срок на упаковке наступит раньше — оставили его</p>
        ) : null}
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        <Button type="button" variant="primary" onClick={handleConfirm} disabled={!canSubmit}>
          {saving ? "Отмечаем…" : "Отметить открытым"}
        </Button>
      </div>
    </div>
  );
}
