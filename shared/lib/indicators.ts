export interface Indicator {
  color: string;
  maxDays: number | null;
}

const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;

export const DEFAULT_INDICATORS: Indicator[] = [
  { color: "#C4282D", maxDays: 1 },
  { color: "#F2B01E", maxDays: 2 },
  { color: "#2FA36B", maxDays: null },
];

function normalizeColor(color: string): string {
  return color.toUpperCase();
}

export function normalizeIndicators(input?: readonly Indicator[] | null): Indicator[] {
  const list = Array.isArray(input)
    ? input.filter((indicator) => indicator && HEX_COLOR.test(indicator.color))
    : [];
  const seenDays = new Set<number>();
  const finite: Indicator[] = [];

  for (const indicator of list) {
    if (indicator.maxDays === null || indicator.maxDays === undefined) {
      continue;
    }

    const days = Math.trunc(indicator.maxDays);

    if (!Number.isFinite(days) || days < 0 || seenDays.has(days)) {
      continue;
    }

    seenDays.add(days);
    finite.push({ color: normalizeColor(indicator.color), maxDays: days });
  }

  finite.sort((a, b) => (a.maxDays ?? 0) - (b.maxDays ?? 0));

  const unlimited = list.find(
    (indicator) => indicator.maxDays === null || indicator.maxDays === undefined,
  );

  return [
    finite[0] ?? { ...DEFAULT_INDICATORS[0] },
    finite[1] ?? { ...DEFAULT_INDICATORS[1] },
    unlimited
      ? { color: normalizeColor(unlimited.color), maxDays: null }
      : { ...DEFAULT_INDICATORS[2] },
  ];
}

export interface IndicatorMatch {
  indicator: Indicator;
  index: number;
}

export function findIndicator(
  daysLeft: number,
  input?: readonly Indicator[] | null,
): IndicatorMatch {
  const indicators = normalizeIndicators(input);

  for (let index = 0; index < indicators.length; index += 1) {
    const indicator = indicators[index];

    if (indicator.maxDays === null || daysLeft <= indicator.maxDays) {
      return { indicator, index };
    }
  }

  return { indicator: indicators[indicators.length - 1], index: indicators.length - 1 };
}
