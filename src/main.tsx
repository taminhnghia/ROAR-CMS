import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { triggerGuardedChunkReload } from './utils/lazyWithRetry';

function isBrowserExtensionNoise(message?: unknown, stack?: unknown, filename?: unknown): boolean {
  const combined = `${String(message ?? '')}\n${String(stack ?? '')}\n${String(filename ?? '')}`;
  return (
    combined.includes('chrome-extension://') ||
    combined.includes('moz-extension://') ||
    combined.includes('safari-extension://') ||
    combined.includes('Failed to connect to MetaMask')
  );
}

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  triggerGuardedChunkReload();
});

window.addEventListener(
  'error',
  (event) => {
    if (isBrowserExtensionNoise(event.message, event.error?.stack, event.filename)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  },
  true
);

window.addEventListener(
  'unhandledrejection',
  (event) => {
    const reason = event.reason as { message?: unknown; stack?: unknown } | string | undefined;
    const msg = typeof reason === 'string' ? reason : reason?.message;
    const stack = typeof reason === 'object' && reason ? reason.stack : '';
    if (isBrowserExtensionNoise(msg, stack)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  },
  true
);

createRoot(document.getElementById('root')!).render(<App />);


