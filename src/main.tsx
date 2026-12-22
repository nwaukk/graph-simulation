import { createRoot } from 'react-dom/client';
import 'katex/dist/katex.min.css';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  clearCacheRecoveryFlag,
  isChunkLoadErrorMessage,
  recoverFromStaleCacheOnce,
} from './core/cacheRecovery';
import { getDesktopApi, shouldResetLayoutOnDesktopBoot } from './core/desktop';
import { recordAppError } from './core/errorLog';
import { resetStoredLayoutToDefault } from './core/storage';
import './index.css';

if (typeof window !== 'undefined') {
  window.addEventListener('error', (event) => {
    const message = event.message || event.error?.message || 'Unexpected runtime error';
    const stack = event.error instanceof Error ? event.error.stack : undefined;
    recordAppError({
      source: 'App',
      kind: 'runtime',
      message,
      stack,
    });
    getDesktopApi()?.logError({ source: 'App', message, stack });
    if (isChunkLoadErrorMessage(message)) {
      void recoverFromStaleCacheOnce(message);
    }
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const message =
      reason instanceof Error ? reason.message : String(reason || 'Unhandled promise rejection');
    const stack = reason instanceof Error ? reason.stack : undefined;
    recordAppError({
      source: 'App',
      kind: 'rejection',
      message,
      stack,
    });
    getDesktopApi()?.logError({ source: 'App', message, stack });
    if (isChunkLoadErrorMessage(message)) {
      void recoverFromStaleCacheOnce(message);
    }
  });

  window.addEventListener('vite:preloadError', (event) => {
    const detail = (event as Event & { payload?: unknown }).payload;
    const message =
      detail instanceof Error ? detail.message : 'Failed to load an updated application file.';
    const stack = detail instanceof Error ? detail.stack : undefined;
    recordAppError({
      source: 'Loader',
      kind: 'cache',
      message,
      stack,
    });
    getDesktopApi()?.logError({ source: 'Loader', message, stack });
    void recoverFromStaleCacheOnce(message);
  });
}

const mountApp = () => {
  const rootEl = document.getElementById('root');
  if (!rootEl) return;
  createRoot(rootEl).render(
    <ErrorBoundary panelName="GraphBook Pro" isAppLevel>
      <App />
    </ErrorBoundary>,
  );
  // Clear one-shot recovery guard once the initial bundle mounts cleanly
  window.setTimeout(() => {
    clearCacheRecoveryFlag();
  }, 4000);
};

if (typeof window !== 'undefined' && shouldResetLayoutOnDesktopBoot()) {
  void resetStoredLayoutToDefault()
    .catch(() => {})
    .finally(() => {
      try {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('gb_reset_layout');
        window.history.replaceState({}, '', cleanUrl.toString());
      } catch {
        // Ignore URL cleanup error
      }
      mountApp();
    });
} else {
  mountApp();
}
