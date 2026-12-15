"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@/features/auth/model/auth-context";
import { useOfflineState } from "@/shared/lib/use-offline-state";
import {
  acquirePhotoUrl,
  downloadPhoto,
  getCachedPhoto,
  releasePhotoUrl,
  rememberPhotoUrl,
} from "@/features/fridge/model/photo-cache";
import styles from "./product-photo.module.css";

interface ProductPhotoProps {
  imageKey?: string | null;
  url: string | null;
  alt: string;
  className: string;
  fallback: ReactNode;
}

export function ProductPhoto({ imageKey, url, alt, className, fallback }: ProductPhotoProps) {
  const { userId } = useAuth();
  const online = !(useOfflineState());
  const [cached, setCached] = useState<{ key: string; url: string } | null>(null);
  const [resolvedKey, setResolvedKey] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const loadedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!imageKey) {
      return;
    }

    let cancelled = false;
    let held = false;

    const show = (url: string) => {
      if (loadedKeyRef.current !== imageKey) {
        loadedKeyRef.current = imageKey;
        setCached({ key: imageKey, url });
      }
    };

    void (async () => {
      const remembered = acquirePhotoUrl(imageKey);

      if (remembered) {
        held = true;
        show(remembered);
        setResolvedKey(imageKey);
        return;
      }

      const blob = await getCachedPhoto(imageKey);

      if (cancelled) {
        return;
      }

      if (blob) {
        const url = rememberPhotoUrl(imageKey, blob);

        held = acquirePhotoUrl(imageKey) !== null;
        show(url);
        setResolvedKey(imageKey);
        return;
      }

      if (url && userId && online) {
        const downloaded = await downloadPhoto(url, imageKey, userId);

        if (cancelled) {
          return;
        }

        if (downloaded) {
          const objectUrl = rememberPhotoUrl(imageKey, downloaded);

          held = acquirePhotoUrl(imageKey) !== null;
          show(objectUrl);
          setFailedSrc(null);
        }
      }

      setResolvedKey(imageKey);
    })();

    return () => {
      cancelled = true;

      if (held) {
        releasePhotoUrl(imageKey);
      }
    };
  }, [imageKey, online, url, userId]);

  const resolved = imageKey ? resolvedKey === imageKey : true;
  const cachedUrl = cached !== null && cached.key === imageKey ? cached.url : null;
  const src = cachedUrl ?? (resolved ? url : null);
  const showImage = Boolean(src) && src !== failedSrc;

  return (
    <div className={className}>
      {showImage && src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} className={styles.image} onError={() => setFailedSrc(src)} />
      ) : (
        fallback
      )}
    </div>
  );
}
