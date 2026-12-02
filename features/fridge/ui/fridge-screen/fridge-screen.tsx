"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon } from "@/shared/ui/icon";
import { useAuth } from "@/features/auth/model/auth-context";
import { useProducts } from "@/features/fridge/model/use-products";
import { useSyncStatus } from "@/features/fridge/model/sync-provider";
import { getProductStatus } from "@/features/fridge/model/product-status";
import { describeSync } from "@/features/fridge/model/sync-status";
import { useOfflineState } from "@/shared/lib/use-offline-state";
import { useSettings } from "@/features/settings/model/settings-context";
import { AddProductButton } from "@/features/fridge/ui/add-product-button/add-product-button";
import { ConflictSheet } from "@/features/fridge/ui/conflict-sheet/conflict-sheet";
import { EmptyFridge } from "@/features/fridge/ui/empty-fridge";
import { FilterSheet } from "@/features/fridge/ui/filter-sheet/filter-sheet";
import { ProductCard } from "@/features/fridge/ui/product-card/product-card";
import { ChipId, ProductChips } from "@/features/fridge/ui/product-chips/product-chips";
import { ProductSearch } from "@/features/fridge/ui/product-search/product-search";
import {
  EMPTY_FILTERS,
  hasActiveFilters,
  matchesFilters,
  matchesSearch,
  type FridgeFilters,
} from "@/features/fridge/model/filters";
import styles from "./fridge-screen.module.css";
import {formatProducts} from "@/shared/lib/format/pluralize";

type FridgeScreenProps = {
  email: string | null;
};

export function FridgeScreen({ email }: FridgeScreenProps) {
  const { userId } = useAuth();
  const offline = useOfflineState();
  const { settings } = useSettings();
  const products = useProducts(userId);
  const sync = useSyncStatus();
  const [search, setSearch] = useState("");
  const [chip, setChip] = useState<ChipId>("all");
  const [filters, setFilters] = useState<FridgeFilters>(EMPTY_FILTERS);
  const [draftFilters, setDraftFilters] = useState<FridgeFilters>(EMPTY_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [conflictsOpen, setConflictsOpen] = useState(false);

  const avatarLetter = email?.trim().charAt(0).toUpperCase() || null;

  const openFilters = () => {
    setDraftFilters(filters);
    setFiltersOpen(true);
  };

  const applyFilters = () => {
    setFilters(draftFilters);
    setFiltersOpen(false);
  };

  const items = useMemo(
    () =>
      (products ?? []).map((product) => ({
        product,
        status: getProductStatus(product, settings.indicators),
      })),
    [products, settings.indicators],
  );

  const counts = useMemo(
    () => ({
      all: items.length,
      expiring: items.filter((item) => item.status.status === "expiring").length,
      ending: items.filter((item) => item.status.status === "ending").length,
    }),
    [items],
  );

  const visibleItems = useMemo(() => {
    return items
      .filter(({ product, status }) => {
        if (chip === "expiring" && status.status !== "expiring") {
          return false;
        }

        if (chip === "ending" && status.status !== "ending") {
          return false;
        }

        return matchesFilters(product, filters) && matchesSearch(product, search);
      })
      .sort((a, b) => a.status.daysLeft - b.status.daysLeft);
  }, [chip, filters, items, search]);

  const countForFilters = (draft: FridgeFilters) =>
    items.filter(
      ({ product, status }) =>
        (chip === "all" || status.status === chip) &&
        matchesFilters(product, draft) &&
        matchesSearch(product, search),
    ).length;

  const syncInfo = describeSync(sync, offline);
  const [expiringColor, endingColor] = settings.indicators;

  const isLoading = products === undefined;

  return (
    <main className={styles.screen}>
      <div className={styles.inner}>
        <header className={styles.header}>
          <p className={styles.status} data-state={syncInfo.state}>
            <Icon
              name={
                syncInfo.state === "offline" ||
                syncInfo.state === "error" ||
                syncInfo.state === "conflict"
                  ? "cloud-off"
                  : "check"
              }
              size={13}
              className={styles.statusIcon}
            />
            <span>{syncInfo.label}</span>
          </p>

          <div className={styles.headerActions}>
            <Link
              href="/settings"
              className={styles.avatar}
              aria-label={avatarLetter ? `Настройки, ${avatarLetter}` : "Настройки"}
            >
              {avatarLetter ?? <Icon name="settings" size={18} />}
            </Link>
          </div>
        </header>

        {sync.conflicts > 0 ? (
          <button type="button" className={styles.conflictBanner} onClick={() => setConflictsOpen(true)}>
            <span className={styles.conflictText}>
              <Icon name="cloud-off" size={16} />
              <span>
                {sync.conflicts === 1
                  ? "1 продукт изменён в другом месте"
                  : `${formatProducts(sync.conflicts)} изменены в другом месте`}
              </span>
            </span>
            <span className={styles.conflictAction}>Разобрать</span>
          </button>
        ) : null}

        <h1 className={styles.title}>Холодильник</h1>

        <div className={styles.controls}>
          <ProductSearch
            value={search}
            onChange={setSearch}
            onFilterClick={openFilters}
            filtersActive={hasActiveFilters(filters)}
          />
          <ProductChips
            active={chip}
            onChange={setChip}
            counts={counts}
            expiringColor={expiringColor?.color}
            endingColor={endingColor?.color}
          />
        </div>

        {isLoading ? (
          <p className={styles.placeholder}>Загружаем продукты…</p>
        ) : items.length === 0 ? (
          <EmptyFridge />
        ) : visibleItems.length === 0 ? (
          <section className={styles.empty} aria-labelledby="fridge-empty-title">
            <div className={styles.emptyIcon}>
              <Icon name="refrigerator" size={36} />
            </div>
            <h2 id="fridge-empty-title" className={styles.emptyTitle}>
              Ничего не найдено
            </h2>
            <p className={styles.emptyText}>Попробуйте изменить поиск или фильтр</p>
          </section>
        ) : (
          <section className={styles.list} aria-label="Продукты">
            {visibleItems.map(({ product, status }) => (
              <ProductCard key={product.id} product={product} status={status} />
            ))}
          </section>
        )}

        {items.length > 0 ? (
          <div className={styles.fabWrap}>
            <AddProductButton />
          </div>
        ) : null}
      </div>

      <FilterSheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        value={draftFilters}
        onChange={setDraftFilters}
        onReset={() => setDraftFilters(EMPTY_FILTERS)}
        onApply={applyFilters}
        count={countForFilters(draftFilters)}
      />

      <ConflictSheet open={conflictsOpen} onClose={() => setConflictsOpen(false)} />
    </main>
  );
}
