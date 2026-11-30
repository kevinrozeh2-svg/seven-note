import React from 'react';
import { registerSW } from 'virtual:pwa-register';
import { Sparkle } from '@phosphor-icons/react';
import { toast } from './toast';
import { isTauri } from './tauriUpdater';
import localReleaseNotes from '../release-notes.json';

const UPDATE_CHECK_INTERVAL_MS = 3 * 60 * 1000;
const UPDATE_TOAST_ID = 'seven-note-pwa-update';

export interface ReleaseManifest {
  version: string;
  buildId: string;
  title?: string;
  notes: string[];
}

const CURRENT_BUILD_ID = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : '';
const CURRENT_VERSION =
  typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__
    ? __APP_VERSION__
    : localReleaseNotes.version || '1.6.0';

let swRegistration: ServiceWorkerRegistration | undefined;
let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | undefined;
let updateAvailable = false;
let isApplyingUpdate = false;
let isReloading = false;
let latestReleaseInfo: ReleaseManifest = {
  version: CURRENT_VERSION,
  buildId: CURRENT_BUILD_ID,
  title: localReleaseNotes.title || 'Nueva actualización disponible',
  notes: Array.isArray(localReleaseNotes.notes) ? localReleaseNotes.notes : [],
};

const updateListeners = new Set<(available: boolean) => void>();

function triggerReloadOnce(): void {
  if (isReloading) return;
  isReloading = true;
  window.location.reload();
}

function notifyUpdateListeners(): void {
  updateListeners.forEach((listener) => listener(updateAvailable));
}

async function fetchRemoteReleaseManifest(): Promise<ReleaseManifest | null> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return null;
  try {
    const base = import.meta.env.BASE_URL || '/';
    const url = `${base.endsWith('/') ? base : `${base}/`}version.json?t=${Date.now()}`;
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<ReleaseManifest>;
    if (!data || typeof data.buildId !== 'string') return null;
    return {
      version: typeof data.version === 'string' && data.version ? data.version : latestReleaseInfo.version,
      buildId: data.buildId,
      title: typeof data.title === 'string' && data.title ? data.title : 'Nueva actualización disponible',
      notes: Array.isArray(data.notes) ? data.notes.filter((n): n is string => typeof n === 'string' && n.trim().length > 0) : [],
    };
  } catch {
    return null;
  }
}

async function markUpdateAvailable(remote?: ReleaseManifest | null): Promise<void> {
  if (isApplyingUpdate) return;
  if (remote) {
    latestReleaseInfo = remote;
  } else {
    const fetched = await fetchRemoteReleaseManifest();
    if (fetched) latestReleaseInfo = fetched;
  }

  if (!updateAvailable) {
    updateAvailable = true;
    notifyUpdateListeners();
  }
  showUpdateAvailableToast();
}

export function isWebUpdateAvailable(): boolean {
  return updateAvailable;
}

export function getLatestReleaseInfo(): ReleaseManifest {
  return latestReleaseInfo;
}

export function subscribeToWebUpdate(listener: (available: boolean) => void): () => void {
  updateListeners.add(listener);
  listener(updateAvailable);
  return () => {
    updateListeners.delete(listener);
  };
}

export async function applyWebUpdate(): Promise<void> {
  if (isApplyingUpdate) return;
  isApplyingUpdate = true;

  updateAvailable = false;
  notifyUpdateListeners();
  toast.dismiss(UPDATE_TOAST_ID);

  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const reg = swRegistration || (await navigator.serviceWorker.getRegistration());
      if (reg) {
        if (!reg.waiting) {
          await reg.update().catch(() => {});
        }
        const waitingWorker = reg.waiting;

        if (waitingWorker) {
          waitingWorker.postMessage({ type: 'SKIP_WAITING' });
          void updateSWFn?.(true);

          window.setTimeout(() => {
            triggerReloadOnce();
          }, 1500);
          return;
        }

        // If a new SW is currently installing, wait briefly for it to reach 'installed'
        const installingWorker = reg.installing;
        if (installingWorker) {
          await new Promise<void>((resolve) => {
            const timeout = window.setTimeout(resolve, 2500);
            installingWorker.addEventListener('statechange', () => {
              if (installingWorker.state === 'installed') {
                window.clearTimeout(timeout);
                installingWorker.postMessage({ type: 'SKIP_WAITING' });
                resolve();
              }
            });
          });
          window.setTimeout(() => {
            triggerReloadOnce();
          }, 800);
          return;
        }
      }
    }
  } catch {
    // Fall through to reload
  }

  triggerReloadOnce();
}

function buildWhatsNewDescription(release: ReleaseManifest): React.ReactNode {
  const notes = release.notes.slice(0, 4);
  if (notes.length === 0) {
    return 'Hay una nueva versión de Seven Note lista. Actualiza para ver los cambios.';
  }

  return React.createElement(
    'div',
    { className: 'space-y-1.5' },
    React.createElement(
      'div',
      { className: 'text-[10px] font-semibold uppercase tracking-[0.07em] text-[var(--app-text-muted)]' },
      'Novedades'
    ),
    React.createElement(
      'ul',
      { className: 'space-y-1.5 text-[11.5px] text-[var(--app-text-secondary)] leading-snug' },
      notes.map((note, idx) =>
        React.createElement(
          'li',
          { key: idx, className: 'flex items-start gap-2' },
          React.createElement('span', {
            className: 'mt-[5px] w-1.5 h-1.5 rounded-full bg-[var(--app-accent)] shrink-0 opacity-85',
          }),
          React.createElement('span', null, note)
        )
      )
    )
  );
}

export function showUpdateAvailableToast(): void {
  const release = latestReleaseInfo;
  const heading = release.version
    ? React.createElement(
        'span',
        { className: 'inline-flex items-center gap-2 flex-wrap' },
        React.createElement('span', null, 'Nueva actualización'),
        React.createElement(
          'span',
          {
            className:
              'px-1.5 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-[var(--app-accent-soft)] text-[var(--app-accent)] border border-[var(--app-accent)]/25',
          },
          `v${release.version}`
        )
      )
    : release.title || 'Nueva actualización disponible';

  toast.info(heading, {
    id: UPDATE_TOAST_ID,
    icon: React.createElement(Sparkle, {
      size: 15,
      weight: 'fill',
      className: 'text-[var(--app-accent)]',
    }),
    description: buildWhatsNewDescription(release),
    duration: Infinity,
    action: {
      label: 'Actualizar ahora',
      onClick: () => {
        void applyWebUpdate();
      },
    },
  });
}

async function checkRemoteVersionManifest(): Promise<boolean> {
  if (import.meta.env.DEV) return false;
  const remote = await fetchRemoteReleaseManifest();
  if (!remote || !CURRENT_BUILD_ID) return false;
  if (remote.buildId && remote.buildId !== CURRENT_BUILD_ID) {
    await markUpdateAvailable(remote);
    return true;
  }
  return false;
}

/**
 * Checks for a newer PWA Service Worker or live deployment manifest in web environments.
 */
export async function checkForWebUpdates(manual = false): Promise<void> {
  if (isTauri || typeof window === 'undefined') {
    return;
  }

  try {
    // 1. Check live version.json first (works even without active SW or before SW polls)
    const foundByManifest = await checkRemoteVersionManifest();
    if (foundByManifest) return;

    // 2. Also check Service Worker registration
    if ('serviceWorker' in navigator) {
      const reg = swRegistration || (await navigator.serviceWorker.getRegistration());
      if (reg) {
        await reg.update();

        if (reg.waiting) {
          await markUpdateAvailable();
          return;
        }

        if (manual && reg.installing) {
          toast.info('Descargando nueva versión en segundo plano...');
          return;
        }
      }
    }

    if (manual) {
      if (import.meta.env.DEV) {
        toast.info('Las actualizaciones automáticas se activan en la versión desplegada (producción).');
      } else {
        toast.success(`Ya estás en la versión más reciente (v${latestReleaseInfo.version}).`);
      }
    }
  } catch {
    if (manual) {
      toast.error('No se pudo verificar si hay actualizaciones disponibles.');
    }
  }
}

/**
 * Registers the PWA Service Worker and version manifest polling in web environments,
 * prompting the user with what's new whenever a new deployment is ready.
 */
export function initPwaAutoUpdate(): void {
  if (isTauri || typeof window === 'undefined') {
    return;
  }

  const runPeriodicCheck = () => {
    void checkRemoteVersionManifest();
    swRegistration?.update().catch(() => {
      // Ignore transient offline errors
    });
  };

  if ('serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController && !isApplyingUpdate) return;
      triggerReloadOnce();
    });

    updateSWFn = registerSW({
      immediate: true,
      onNeedRefresh() {
        void markUpdateAvailable();
      },
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;
        swRegistration = registration;

        if (registration.waiting) {
          void markUpdateAvailable();
        }
      },
    });
  }

  // Check on startup shortly after boot, periodically, and when returning to the tab
  window.setTimeout(runPeriodicCheck, 4000);
  window.setInterval(runPeriodicCheck, UPDATE_CHECK_INTERVAL_MS);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      runPeriodicCheck();
    }
  });
}
