import { StrictMode, startTransition } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { HydratedRouter } from 'react-router/dom';
import { initErrorReporting } from './lib/error-reporting';
import { workerScope } from './lib/worker-scope';

async function registerServiceWorker() {
  const scope = workerScope(window.location.pathname);
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !scope) return;
  try {
    const { Workbox } = await import('workbox-window');
    const worker = new Workbox('/sw-push.js', { scope });
    // The worker takes over as soon as it is installed: a page still running
    // the previous build reloads onto the new one.
    worker.addEventListener('activated', (event) => {
      if (event.isUpdate || event.isExternal) window.location.reload();
    });
    await worker.register();
  } catch (error) {
    console.error('[MARIAM] Service worker registration failed:', error);
  }
}

function bootstrap() {
  initErrorReporting();

  const { UMAMI_SCRIPT_URL, UMAMI_WEBSITE_ID } = window.__RUNTIME_CONFIG__ ?? {};
  if (UMAMI_SCRIPT_URL && UMAMI_WEBSITE_ID) {
    const script = document.createElement('script');
    script.defer = true;
    script.src = UMAMI_SCRIPT_URL;
    script.dataset.websiteId = UMAMI_WEBSITE_ID;
    // The hash may hold the token of an emailed link.
    script.dataset.excludeHash = 'true';
    document.head.appendChild(script);
  }

  void registerServiceWorker();

  startTransition(() => {
    hydrateRoot(
      document,
      <StrictMode>
        <HydratedRouter />
      </StrictMode>
    );
  });
}

bootstrap();
