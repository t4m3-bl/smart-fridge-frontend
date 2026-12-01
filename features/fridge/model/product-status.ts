import type { Product } from "./types";
import { addDays, daysBetween, parseDateValue, startOfLocalDay } from "./dates";
import {formatDays} from "@/shared/lib/format/pluralize";
import { DEFAULT_INDICATORS, findIndicator, type Indicator } from "@/shared/lib/indicators";

export type ProductStatus = "fresh" | "expiring" | "ending" | "expired";

export interface ProductStatusInfo {
  status: ProductStatus;
  label: string;
  detail: string;
  daysLeft: number;
  color: string | null;
}

export function getExpiryDate(product: Product): Date {
  const expiresAt = parseDateValue(product.expiresAt) ?? startOfLocalDay(new Date());
  const openedAt = parseDateValue(product.openedAt);

  if (openedAt && product.shelfLifeAfterOpening !== null) {
    const afterOpening = addDays(openedAt, product.shelfLifeAfterOpening);

    return afterOpening < expiresAt ? afterOpening : expiresAt;
  }

  return expiresAt;
}

export function getProductStatus(
  product: Product,
  indicators: readonly Indicator[] = DEFAULT_INDICATORS,
  now: Date = new Date(),
): ProductStatusInfo {
  const daysLeft = daysBetween(startOfLocalDay(now), getExpiryDate(product));

  if (daysLeft < 0) {
    const daysAgo = Math.abs(daysLeft);

    return {
      status: "expired",
      label: "Испорчено",
      detail:
        daysAgo === 1
          ? "· истёк вчера"
          : `· истёк ${formatDays(daysAgo)} назад`,
      daysLeft,
      color: null,
    };
  }

  const { indicator, index } = findIndicator(daysLeft, indicators);

  if (index === 0) {
    const detail =
      daysLeft === 0 ? "· сегодня" : daysLeft === 1 ? "· завтра" : `· ${formatDays(daysLeft)}`;

    return {
      status: "expiring",
      label: "Скоро испортится",
      detail,
      daysLeft,
      color: indicator.color,
    };
  }

  if (index === 1) {
    return {
      status: "ending",
      label: "Подходит к концу",
      detail: `· ${formatDays(daysLeft)}`,
      daysLeft,
      color: indicator.color,
    };
  }

  return {
    status: "fresh",
    label: "Свежий",
    detail: `· ${formatDays(daysLeft)}`,
    daysLeft,
    color: indicator.color,
  };
}
