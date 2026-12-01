"use client";

import Link from "next/link";
import { useState } from "react";
import { useOnlineStatus } from "@/features/fridge/model/use-online-status";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon";
import { normalizeIndicators } from "@/shared/lib/indicators";
import { useSettings } from "../../model/settings-context";
import {
  normalizeTime,
  settingsEqual,
  toApiTime,
  toTimeInput,
  type UserSettings,
} from "../../model/settings";
import { useDeviceTimezone } from "../../model/use-device-timezone";
import { ColorPaletteSheet } from "../color-palette-sheet/color-palette-sheet";
import styles from "../settings.module.css";

const INDICATOR_LABELS = ["Скоро испортится", "Подходит к концу", "Свежие"];

function validateDraft(draft: UserSettings): string | null {
  if (!normalizeTime(draft.notificationTime)) {
    return "Укажите время ежедневной сводки.";
  }

  const [expiring, ending, fresh] = draft.indicators;

  if (!expiring || !ending || !fresh) {
    return "Не хватает индикаторов. Попробуйте перезагрузить настройки.";
  }

  if (expiring.maxDays === null || ending.maxDays === null) {
    return "Укажите число дней для красного и жёлтого индикаторов.";
  }

  if (
    expiring.maxDays < 0 ||
    expiring.maxDays > 365 ||
    ending.maxDays < 0 ||
    ending.maxDays > 365
  ) {
    return "Число дней должно быть от 0 до 365.";
  }

  if (expiring.maxDays >= ending.maxDays) {
    return "Порог «Скоро испортится» должен быть меньше порога «Подходит к концу».";
  }

  const colors = new Set(draft.indicators.map((indicator) => indicator.color.toUpperCase()));

  if (colors.size !== draft.indicators.length) {
    return "Цвета индикаторов должны различаться.";
  }

  return null;
}

export function NotificationsScreen() {
  const { loaded } = useSettings();

  if (!loaded) {
    return (
      <main className={styles.screen}>
        <div className={styles.inner}>
          <nav className={styles.nav}>
            <Link href="/settings" className={styles.back}>
              <Icon name="arrowLeft" size={26} />
              <span>Профиль</span>
            </Link>
          </nav>
          <p className={styles.placeholder}>Загружаем настройки…</p>
        </div>
      </main>
    );
  }

  return <NotificationsForm />;
}

function NotificationsForm() {
  const { settings, save, saving, error } = useSettings();
  const online = useOnlineStatus();
  const [draft, setDraft] = useState<UserSettings>(settings);
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [colorPickerIndex, setColorPickerIndex] = useState<number | null>(null);

  const deviceTimezone = useDeviceTimezone(draft.timezone);
  const timezoneChanged = deviceTimezone !== settings.timezone;
  const dirty = !settingsEqual(draft, settings) || timezoneChanged;

  const update = (patch: Partial<UserSettings>) => {
    setDraft((previous) => ({ ...previous, ...patch }));
    setSaved(false);
    setFormError(null);
  };

  const updateIndicator = (index: number, patch: Partial<UserSettings["indicators"][number]>) => {
    setDraft((previous) => ({
      ...previous,
      indicators: previous.indicators.map((indicator, indicatorIndex) =>
        indicatorIndex === index ? { ...indicator, ...patch } : indicator,
      ),
    }));
    setSaved(false);
    setFormError(null);
  };

  const handleDaysChange = (index: number, raw: string) => {
    const parsed = raw === "" ? 0 : Number.parseInt(raw, 10);
    const value = Number.isFinite(parsed) ? Math.min(365, Math.max(0, parsed)) : 0;

    updateIndicator(index, { maxDays: value });
  };

  const handleSave = async () => {
    const validationError = validateDraft(draft);

    if (validationError) {
      setFormError(validationError);
      setSaved(false);
      return;
    }

    const next: UserSettings = {
      ...draft,
      notificationTime: toApiTime(draft.notificationTime),
      timezone: deviceTimezone,
      indicators: normalizeIndicators(draft.indicators),
    };

    try {
      const result = await save(next);

      setDraft(result);
      setFormError(null);
      setSaved(true);
    } catch {
      setSaved(false);
    }
  };

  const visibleError = formError ?? error;
  const canSave = dirty && !saving && online;

  return (
    <main className={styles.screen}>
      <div className={styles.inner}>
        <nav className={styles.nav}>
          <Link href="/settings" className={styles.back}>
            <Icon name="arrowLeft" size={26} />
            <span>Профиль</span>
          </Link>
        </nav>

        <h1 className={styles.title}>Уведомления</h1>

        {visibleError ? (
          <p className={styles.banner} role="alert">
            {visibleError}
          </p>
        ) : null}

        <div className={styles.group}>
          <div className={`${styles.row} ${styles.summaryRow}`}>
            <div className={styles.summaryText}>
              <p className={styles.summaryTitle}>Ежедневная сводка</p>
              <p className={styles.summaryHint}>Что скоро испортится и подходит к концу</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draft.hasNotifications}
              aria-label="Ежедневная сводка"
              className={`${styles.switch} ${draft.hasNotifications ? styles.switchOn : ""}`}
              onClick={() => update({ hasNotifications: !draft.hasNotifications })}
            >
              <span className={styles.switchKnob} />
            </button>
          </div>

          <label className={styles.row}>
            <span className={styles.rowLabel}>Время</span>
            <input
              type="time"
              className={styles.timeInput}
              value={toTimeInput(draft.notificationTime)}
              step={60}
              disabled={!draft.hasNotifications}
              onChange={(event) =>
                update({
                  notificationTime: event.target.value ? `${event.target.value}:00` : "",
                })
              }
              aria-label="Время ежедневной сводки"
            />
          </label>
        </div>

        <p className={styles.timezoneNote}>
          Время указано в часовом поясе устройства: <strong>{deviceTimezone}</strong>.
          {timezoneChanged
            ? ` Сейчас сохранён ${settings.timezone}; при сохранении заменим его на ${deviceTimezone}.`
            : ""}
        </p>

        <p className={styles.sectionLabel}>Индикаторы</p>

        <div className={styles.group}>
          {draft.indicators.map((indicator, index) => (
            <div className={styles.indicatorRow} key={INDICATOR_LABELS[index]}>
              <button
                type="button"
                className={styles.colorPicker}
                onClick={() => setColorPickerIndex(index)}
                aria-label={`Выбрать цвет для индикатора «${INDICATOR_LABELS[index]}»`}
                aria-haspopup="dialog"
              >
                <span
                  className={styles.colorSwatch}
                  style={{ backgroundColor: indicator.color }}
                />
              </button>

              <span className={styles.indicatorLabel}>{INDICATOR_LABELS[index]}</span>

              {indicator.maxDays === null ? (
                <span className={styles.limit}>Без ограничения</span>
              ) : (
                <label className={styles.daysField}>
                  <span>до</span>
                  <input
                    type="number"
                    className={styles.daysInput}
                    value={indicator.maxDays}
                    min={0}
                    max={365}
                    step={1}
                    onChange={(event) => handleDaysChange(index, event.target.value)}
                    aria-label={`Максимум дней для индикатора «${INDICATOR_LABELS[index]}»`}
                  />
                  <span>дн.</span>
                </label>
              )}
            </div>
          ))}
        </div>

        <p className={styles.hint}>
          Если до конца срока осталось не больше указанного числа дней, продукт получает этот
          цвет. «Свежие» — все остальные, просроченные продукты всегда серые.
        </p>

        <div className={styles.footer}>
          <Button type="button" onClick={handleSave} disabled={!canSave}>
            {saving ? "Сохраняем…" : "Сохранить"}
          </Button>

          {!online ? (
            <p className={styles.offlineNote}>Нет сети — сохранить изменения нельзя.</p>
          ) : saved ? (
            <p className={styles.saved} aria-live="polite">
              Сохранено
            </p>
          ) : null}
        </div>
      </div>

      <ColorPaletteSheet
        open={colorPickerIndex !== null}
        title={`Цвет: ${colorPickerIndex !== null ? INDICATOR_LABELS[colorPickerIndex] : ""}`}
        selected={
          colorPickerIndex !== null
            ? draft.indicators[colorPickerIndex]?.color ?? null
            : null
        }
        onSelect={(color) => {
          if (colorPickerIndex === null) {
            return;
          }

          updateIndicator(colorPickerIndex, { color });
          setColorPickerIndex(null);
        }}
        onClose={() => setColorPickerIndex(null)}
      />
    </main>
  );
}
