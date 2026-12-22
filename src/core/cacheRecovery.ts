import { isDesktopBuild } from './desktop';
import { recordAppError } from './errorLog';

const RECOVERY_FLAG_KEY = 'graphbook-cache-recovery-attempted';

export function isChunkLoadErrorMessage(message: string): boolean {
  const lower = (message || '').toLowerCase();
  return (
    lower.includes('failed to fetch dynamically imported module') ||
    lower.includes('importing a module script failed') ||
    lower.includes('error loading dynamically imported module') ||
    lower.includes('chunkloaderror') ||
    lower.includes('loading chunk') ||
    lower.includes('failed to load module script') ||
    lower.includes('unexpected token') && lower.includes('<')
  );
}

/**
 * Clears ONLY Cache Storage entries and unregisters Service Workers so stale
 * deployed bundles cannot trap the app on a blank screen.
 * NEVER touches IndexedDB (all saved notebooks remain intact).
 */
export async function clearAppCachesOnly(): Promise<void> {
  if (isDesktopBuild()) return;
  try {
    if (typeof window !== 'undefined' && 'caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key)));
    }
  } catch {
    // Ignore Cache API errors on restricted browsers
  }

  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((reg) => reg.unregister()));
    }
  } catch {
    // Ignore SW errors
  }
}

/**
 * Clears stale offline caches and reloads the page AT MOST ONCE per session
 * when a startup or dynamic-chunk failure happens. Never deletes notebooks.
 */
export async function recoverFromStaleCacheOnce(reason: string): Promise<boolean> {
  if (isDesktopBuild() || typeof window === 'undefined') return false;
  try {
    if (window.sessionStorage.getItem(RECOVERY_FLAG_KEY) === '1') {
      recordAppError({
        source: 'Offline cache recovery',
        message: `Skipped repeated reload after error: ${reason}`,
        kind: 'cache',
      });
      return false;
    }
    window.sessionStorage.setItem(RECOVERY_FLAG_KEY, '1');
  } catch {
    return false;
  }

  recordAppError({
    source: 'Offline cache recovery',
    message: `Clearing stale offline cache and reloading once: ${reason}`,
    kind: 'cache',
  });

  await clearAppCachesOnly();
  window.location.reload();
  return true;
}

export function clearCacheRecoveryFlag(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(RECOVERY_FLAG_KEY);
  } catch {
    // Ignore
  }
}
