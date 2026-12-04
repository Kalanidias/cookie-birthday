import { useEffect, useState } from 'react';

function decodeImage(src: string, priority: 'high' | 'low'): Promise<void> {
  return new Promise<void>((resolve) => {
    const img = new Image();
    if ('fetchPriority' in img) {
      (img as HTMLImageElement & { fetchPriority?: string }).fetchPriority = priority;
    }
    img.decoding = priority === 'high' ? 'sync' : 'async';
    img.src = src;

    if (typeof img.decode === 'function') {
      img
        .decode()
        .then(() => resolve())
        .catch(() => resolve());
    } else {
      img.onload = () => resolve();
      img.onerror = () => resolve();
    }
  });
}

export function usePreloadAssets(
  priorityUrls: readonly string[],
  deferredUrls: readonly string[] = [],
): boolean {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let idleId: number | null = null;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const preloadDeferred = () => {
      if (cancelled || deferredUrls.length === 0) return;
      void Promise.all(deferredUrls.map((url) => decodeImage(url, 'low')));
    };

    void Promise.all(priorityUrls.map((url) => decodeImage(url, 'high'))).then(() => {
      if (cancelled) return;
      setReady(true);

      if (deferredUrls.length > 0) {
        if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
          idleId = window.requestIdleCallback(preloadDeferred, { timeout: 900 });
        } else {
          timeoutId = globalThis.setTimeout(preloadDeferred, 120);
        }
      }
    });

    return () => {
      cancelled = true;
      if (idleId !== null && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleId);
      }
      if (timeoutId !== null) {
        globalThis.clearTimeout(timeoutId);
      }
    };
  }, [priorityUrls, deferredUrls]);

  return ready;
}
