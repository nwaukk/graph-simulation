import { createRoot } from 'react-dom/client';
import 'katex/dist/katex.min.css';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  clearCacheRecoveryFlag,
  isChunkLoadErrorMessage,
  recoverFromStaleCacheOnce,
} from './core/cacheRecovery';
import { recordAppError } from './core/errorLog';
import './index.css';

if (typeof window !== 'undefined') {
  window.addEventListener('error', (event) => {
    const message = event.message || event.error?.message || 'Unexpected runtime error';
    recordAppError({
      source: 'App',
      kind: 'runtime',
      message,
      stack: event.error instanceof Error ? event.error.stack : undefined,
    });
    if (isChunkLoadErrorMessage(message)) {
      void recoverFromStaleCacheOnce(message);
    }
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const message =
      reason instanceof Error ? reason.message : String(reason || 'Unhandled promise rejection');
    recordAppError({
      source: 'App',
      kind: 'rejection',
      message,
      stack: reason instanceof Error ? reason.stack : undefined,
    });
    if (isChunkLoadErrorMessage(message)) {
      void recoverFromStaleCacheOnce(message);
    }
  });

  window.addEventListener('vite:preloadError', (event) => {
    const detail = (event as Event & { payload?: unknown }).payload;
    const message =
      detail instanceof Error ? detail.message : 'Failed to load an updated application file.';
    recordAppError({
      source: 'Loader',
      kind: 'cache',
      message,
      stack: detail instanceof Error ? detail.stack : undefined,
    });
    void recoverFromStaleCacheOnce(message);
  });
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <ErrorBoundary panelName="GraphBook Pro" isAppLevel>
      <App />
    </ErrorBoundary>,
  );
  // Clear one-shot recovery guard once the initial bundle mounts cleanly
  window.setTimeout(() => {
    clearCacheRecoveryFlag();
  }, 4000);
}
