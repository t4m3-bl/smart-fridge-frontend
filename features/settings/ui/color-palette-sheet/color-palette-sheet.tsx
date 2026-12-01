"use client";

import { BottomSheet } from "@/shared/ui/bottom-sheet";
import styles from "./color-palette-sheet.module.css";

interface PaletteColor {
  value: string;
  name: string;
}

const PALETTE: readonly PaletteColor[] = [
  { value: "#1C1D1A", name: "Чёрный" },
  { value: "#6B6D66", name: "Серый" },
  { value: "#8F1D22", name: "Тёмно-красный" },
  { value: "#C4282D", name: "Красный" },
  { value: "#F2771A", name: "Оранжевый" },
  { value: "#F2B01E", name: "Жёлтый" },
  { value: "#2FA36B", name: "Зелёный" },
  { value: "#3A6FD8", name: "Синий" },
  { value: "#4F46E5", name: "Индиго" },
  { value: "#9333EA", name: "Фиолетовый" },
  { value: "#FFFFFF", name: "Белый" },
  { value: "#DCDCD6", name: "Светло-серый" },
  { value: "#A1662F", name: "Коричневый" },
  { value: "#E84A8A", name: "Розовый" },
  { value: "#F5C542", name: "Янтарный" },
  { value: "#F0E2B6", name: "Кремовый" },
  { value: "#9BCF3A", name: "Лаймовый" },
  { value: "#7CC4E8", name: "Голубой" },
  { value: "#6B87B8", name: "Стальной" },
  { value: "#B9A7E8", name: "Лавандовый" },
];

const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;

interface ColorPaletteSheetProps {
  open: boolean;
  title: string;
  selected: string | null;
  onSelect: (color: string) => void;
  onClose: () => void;
}

export function ColorPaletteSheet({
  open,
  title,
  selected,
  onSelect,
  onClose,
}: ColorPaletteSheetProps) {
  const current = selected && HEX_COLOR.test(selected) ? selected.toUpperCase() : null;
  const hasCurrent = current !== null && PALETTE.some((color) => color.value === current);
  const colors: readonly PaletteColor[] =
    current && !hasCurrent ? [{ value: current, name: "Текущий цвет" }, ...PALETTE] : PALETTE;

  return (
    <BottomSheet open={open} onClose={onClose} title={title}>
      <div className={styles.grid}>
        {colors.map((color) => {
          const active = color.value === current;

          return (
            <button
              key={color.value}
              type="button"
              className={`${styles.option} ${active ? styles.optionActive : ""}`}
              onClick={() => onSelect(color.value)}
              aria-label={color.name}
              aria-pressed={active}
            >
              <span className={styles.swatch} style={{ backgroundColor: color.value }} />
            </button>
          );
        })}
      </div>
      <p className={styles.hint}>Цвет применится сразу после выбора.</p>
    </BottomSheet>
  );
}
