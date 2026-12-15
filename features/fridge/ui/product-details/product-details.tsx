"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import { Icon } from "@/shared/ui/icon";
import { useAuth } from "@/features/auth/model/auth-context";
import { useSettings } from "@/features/settings/model/settings-context";
import { useProducts } from "@/features/fridge/model/use-products";
import { getExpiryDate, getProductStatus } from "@/features/fridge/model/product-status";
import {
  addDays,
  formatDayMonth,
  formatShortDate,
  parseDateValue,
  toDateInputValue,
} from "@/features/fridge/model/dates";
import { getCategoryLabel } from "@/features/fridge/model/categories";
import { removeProduct, updateProduct } from "@/features/fridge/model/products-repository";
import { ConfirmDialog } from "@/features/fridge/ui/confirm-dialog/confirm-dialog";
import { FullScreenSheet } from "@/features/fridge/ui/full-screen-sheet/full-screen-sheet";
import { OpenPackageSheet } from "@/features/fridge/ui/open-package-sheet/open-package-sheet";
import { ProductForm } from "@/features/fridge/ui/product-form/product-form";
import { ProductPhoto } from "@/features/fridge/ui/product-photo/product-photo";
import styles from "./product-details.module.css";
import {formatDays} from "@/shared/lib/format/pluralize";

interface ProductDetailsProps {
  id: string;
}

export function ProductDetails({ id }: ProductDetailsProps) {
  const { userId } = useAuth();
  const { settings } = useSettings();
  const products = useProducts(userId);
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [openSheet, setOpenSheet] = useState(false);
  const [openSheetSession, setOpenSheetSession] = useState(0);
  const [openSheetDay, setOpenSheetDay] = useState<{
    today: string;
    yesterday: string;
  } | null>(null);
  const [cancelingOpen, setCancelingOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string } | null>(null);

  useEffect(() => {
    if (!toast) {
      return;
    }

    const timer = window.setTimeout(() => setToast(null), 3200);

    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = (text: string) => setToast({ text });

  const product = products?.find((item) => item.id === id);

  const back = (
    <Link href="/fridge" className={styles.back}>
      <Icon name="arrowLeft" size={24} />
      <span>Холодильник</span>
    </Link>
  );

  if (products === undefined) {
    return (
      <main className={styles.screen}>
        <div className={styles.inner}>
          <header className={styles.header}>{back}</header>
          <p className={styles.placeholder}>Загружаем продукт…</p>
        </div>
      </main>
    );
  }

  if (!product) {
    return (
      <main className={styles.screen}>
        <div className={styles.inner}>
          <header className={styles.header}>{back}</header>
          <p className={styles.placeholder}>Продукт не найден</p>
        </div>
      </main>
    );
  }

  const status = getProductStatus(product, settings.indicators);
  const expiry = getExpiryDate(product);
  const packageExpiry = parseDateValue(product.expiresAt) ?? expiry;
  const openedAt = parseDateValue(product.openedAt);
  const recalculated =
    product.openedAt !== null && expiry.getTime() < packageExpiry.getTime();
  const subtitle = [product.quantity, getCategoryLabel(product.category)]
    .filter(Boolean)
    .join(" · ");
  const manufacturedAt = parseDateValue(product.manufacturedAt);
  const shelfLifeLabel =
    product.shelfLifeAfterOpening === null
      ? "Не указано"
      : formatDays(product.shelfLifeAfterOpening);

  const statusDetail =
    status.daysLeft < 0
      ? `истёк ${formatDays(Math.abs(status.daysLeft))} назад · ${formatShortDate(expiry)}`
      : status.daysLeft === 0
        ? `сегодня · до ${formatShortDate(expiry)}`
        : `осталось ${formatDays(status.daysLeft)} · до ${formatShortDate(expiry)}`;

  const handleDelete = async () => {
    if (!userId) {
      return;
    }

    await removeProduct(userId, product.id);
    router.replace("/fridge");
  };

  const handleCancelOpen = async () => {
    if (!userId || !product.openedAt) {
      return;
    }

    setCancelingOpen(true);

    try {
      await updateProduct(userId, product.id, { openedAt: null });
      showToast("Упаковка снова закрыта");
    } catch (cancelError) {
      console.error("Не удалось отменить вскрытие", cancelError);
      showToast("Не удалось отменить вскрытие");
    } finally {
      setCancelingOpen(false);
    }
  };

  const handleOpened = (message: string) => {
    setOpenSheet(false);
    showToast(message);
  };

  const handleOpenSheet = () => {
    const today = new Date();

    setOpenSheetDay({
      today: toDateInputValue(today),
      yesterday: toDateInputValue(addDays(today, -1)),
    });
    setOpenSheetSession((value) => value + 1);
    setOpenSheet(true);
  };

  const statusStyle = status.color
    ? ({ "--status-color": status.color } as CSSProperties)
    : undefined;

  return (
    <main className={styles.screen}>
      <div className={styles.inner}>
        <header className={styles.header}>
          {back}
          <button type="button" className={styles.edit} onClick={() => setEditing(true)}>
            Изменить
          </button>
        </header>

        <ProductPhoto
          imageKey={product.imageKey}
          url={product.imageUrl ?? null}
          alt={product.name}
          className={styles.photo}
          fallback={<span className={styles.photoLabel}>фото продукта</span>}
        />

        <div className={styles.nameRow}>
          <h1 className={styles.name}>{product.name}</h1>
          {product.openedAt ? (
            <span className={styles.openedFlag}>
              <Icon name="package-open" size={14} />
              Открыто
            </span>
          ) : null}
        </div>
        {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}

        <div className={styles.statusRow}>
          <span className={styles.badge} data-status={status.status} style={statusStyle}>
            <span className={styles.dot} />
            <span className={styles.badgeLabel}>{status.label}</span>
          </span>
          <span className={styles.statusDetail}>{statusDetail}</span>
        </div>

        {!product.openedAt ? (
          <button
            type="button"
            className={styles.openButton}
            onClick={handleOpenSheet}
          >
            <Icon name="package-open" size={18} />
            <span>Открыть упаковку</span>
          </button>
        ) : null}

        <div className={styles.group}>
          {product.openedAt ? (
            <>
              {recalculated ? (
                <div className={styles.row}>
                  <span className={styles.rowLabel}>На упаковке</span>
                  <span className={[styles.rowValue, styles.strike].join(" ")}>
                    до {formatShortDate(packageExpiry)}
                  </span>
                </div>
              ) : null}
              <div className={styles.row}>
                <span className={styles.rowLabel}>Открыто</span>
                <span className={styles.rowValue}>
                  {openedAt ? formatDayMonth(openedAt) : "—"}
                </span>
              </div>
              <div className={styles.row}>
                <span className={styles.rowLabel}>После вскрытия</span>
                <span className={styles.rowValue}>{shelfLifeLabel}</span>
              </div>
              <div className={styles.row}>
                <span className={styles.rowLabel}>Годен до</span>
                <span className={[styles.rowValue, styles.strongValue].join(" ")}>
                  {formatDayMonth(expiry)}
                </span>
              </div>
            </>
          ) : (
            <>
              <div className={styles.row}>
                <span className={styles.rowLabel}>Упаковка</span>
                <span className={styles.rowValue}>Закрыта</span>
              </div>
              <div className={styles.row}>
                <span className={styles.rowLabel}>После вскрытия</span>
                <span className={styles.rowValue}>{shelfLifeLabel}</span>
              </div>
            </>
          )}
          <div className={styles.row}>
            <span className={styles.rowLabel}>Дата производства</span>
            <span className={styles.rowValue}>
              {manufacturedAt ? formatDayMonth(manufacturedAt) : "Не указана"}
            </span>
          </div>
          <div className={styles.row}>
            <span className={styles.rowLabel}>Категория</span>
            <span className={styles.rowValue}>
              {getCategoryLabel(product.category) ?? "Не выбрана"}
            </span>
          </div>
        </div>

        {product.openedAt ? (
          <button
            type="button"
            className={styles.cancelOpen}
            onClick={handleCancelOpen}
            disabled={cancelingOpen}
          >
            {cancelingOpen ? "Отменяем…" : "Отменить вскрытие"}
          </button>
        ) : null}

        <button
          type="button"
          className={styles.delete}
          onClick={() => setConfirming(true)}
        >
          Удалить продукт
        </button>
      </div>

      {userId ? (
        <OpenPackageSheet
          open={openSheet}
          session={openSheetSession}
          todayValue={openSheetDay?.today ?? ""}
          yesterdayValue={openSheetDay?.yesterday ?? ""}
          product={product}
          userId={userId}
          onClose={() => setOpenSheet(false)}
          onOpened={handleOpened}
        />
      ) : null}

      <FullScreenSheet open={editing} onClose={() => setEditing(false)} title="Изменить данные">
        {userId ? (
          <ProductForm
            userId={userId}
            product={product}
            submitLabel="Сохранить"
            onDone={() => {
              setEditing(false);
              router.push("/fridge");
            }}
          />
        ) : null}
      </FullScreenSheet>

      <ConfirmDialog
        open={confirming}
        title={`Удалить «${product.name}»?`}
        text="Продукт исчезнет из холодильника на всех устройствах"
        confirmLabel="Удалить"
        danger
        onCancel={() => setConfirming(false)}
        onConfirm={handleDelete}
      />

      {toast ? (
        <div className={styles.toast} role="status" aria-live="polite">
          <Icon name="check" size={16} className={styles.toastIcon} />
          <span>{toast.text}</span>
        </div>
      ) : null}
    </main>
  );
}
