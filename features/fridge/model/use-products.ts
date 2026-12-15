"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useEffect, useRef, useState } from "react";
import { getDb, reopenDb } from "./db";
import type { OutboxEntry, Product } from "./types";

const STALL_RECOVERY_MS = 10_000;

const MAX_RECOVERY_ATTEMPTS = 3;

const REOPEN_TIMEOUT_MS = 2_000;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function useStalledQueryRecovery(pending: boolean, retry: () => void) {
  const attemptsRef = useRef(0);
  const retryRef = useRef(retry);

  useEffect(() => {
    retryRef.current = retry;
  }, [retry]);

  useEffect(() => {
    if (!pending) {
      attemptsRef.current = 0;
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    const schedule = () => {
      timer = setTimeout(() => {
        void recover();
      }, STALL_RECOVERY_MS);
    };

    const recover = async () => {
      if (cancelled || attemptsRef.current >= MAX_RECOVERY_ATTEMPTS) {
        return;
      }

      attemptsRef.current += 1;

      await Promise.race([reopenDb(), delay(REOPEN_TIMEOUT_MS)]);

      if (cancelled) {
        return;
      }

      retryRef.current();
      schedule();
    };

    schedule();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [pending]);
}

export function useProducts(userId: string | null): Product[] | undefined {
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  const products = useLiveQuery(
    () =>
      userId
        ? getDb()
            .products.where("userId")
            .equals(userId)
            .filter((product) => product.deletedAt === null)
            .toArray()
        : Promise.resolve<Product[]>([]),
    [userId, attempt],
  );

  useStalledQueryRecovery(products === undefined && userId !== null, retry);

  return products;
}

export function useConflicts(userId: string | null): OutboxEntry[] | undefined {
  return useLiveQuery(
    () =>
      userId
        ? getDb()
            .outbox.where("userId")
            .equals(userId)
            .filter((entry) => entry.status === "conflict")
            .toArray()
        : Promise.resolve<OutboxEntry[]>([]),
    [userId],
  );
}
