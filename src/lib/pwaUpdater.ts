import React from 'react';
import { registerSW } from 'virtual:pwa-register';
import { toast } from './toast';
import { isTauri } from './tauriUpdater';
import localReleaseNotes from '../release-notes.json';

const UPDATE_CHECK_INTERVAL_MS = 3 * 60 * 1000;
const UPDATE_TOAST_ID = 'seven-note-pwa-update';

export interface ReleaseCommitEntry {
  sha: string;
  note: string;
}

export interface ReleaseManifest {
  version: string;
  buildId: string;
  commitSha?: string;
  title?: string;
  notes: string[];
  commits?: ReleaseCommitEntry[];
}

const CURRENT_BUILD_ID = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : '';
const CURRENT_COMMIT_SHA = CURRENT_BUILD_ID.includes('-')
  ? CURRENT_BUILD_ID.split('-')[0].trim().toLowerCase()
  : '';
const CURRENT_VERSION =
  typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__
    ? __APP_VERSION__
    : localReleaseNotes.version || '1.6.0';

let swRegistration: ServiceWorkerRegistration | undefined;
let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | undefined;
let updateAvailable = false;
let isApplyingUpdate = false;
let isReloading = false;
let lastNotifiedBuildId = '';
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
    const commits = Array.isArray(data.commits)
      ? data.commits
          .filter(
            (c): c is ReleaseCommitEntry =>
              Boolean(c) &&
              typeof c.sha === 'string' &&
              c.sha.trim().length > 0 &&
              typeof c.note === 'string' &&
              c.note.trim().length > 0
          )
          .map((c) => ({ sha: c.sha.trim(), note: c.note.trim() }))
      : [];

    return {
      version: typeof data.version === 'string' && data.version ? data.version : latestReleaseInfo.version,
      buildId: data.buildId,
      commitSha: typeof data.commitSha === 'string' ? data.commitSha.trim() : undefined,
      title: typeof data.title === 'string' && data.title ? data.title : 'Nueva actualización disponible',
      notes: Array.isArray(data.notes) ? data.notes.filter((n): n is string => typeof n === 'string' && n.trim().length > 0) : [],
      commits,
    };
  } catch {
    return null;
  }
}

async function markUpdateAvailable(remote?: ReleaseManifest | null, forceShowToast = false): Promise<void> {
  if (isApplyingUpdate) return;
  if (remote) {
    latestReleaseInfo = remote;
  } else {
    const fetched = await fetchRemoteReleaseManifest();
    if (fetched) latestReleaseInfo = fetched;
  }

  const isNewRemoteBuild =
    Boolean(latestReleaseInfo.buildId) && latestReleaseInfo.buildId !== lastNotifiedBuildId;

  if (!updateAvailable) {
    updateAvailable = true;
    notifyUpdateListeners();
  }

  if (forceShowToast || isNewRemoteBuild || !lastNotifiedBuildId) {
    lastNotifiedBuildId = latestReleaseInfo.buildId || 'unknown';
    showUpdateAvailableToast();
  }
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

const MAX_ACCUMULATED_NOTES = 6;

function getVersionPatchDiff(fromVersion: string, toVersion: string): number {
  const a = fromVersion.split('.').map((n) => Number.parseInt(n, 10));
  const b = toVersion.split('.').map((n) => Number.parseInt(n, 10));
  if (a.length < 3 || b.length < 3 || a.some(Number.isNaN) || b.some(Number.isNaN)) {
    return 0;
  }
  if (a[0] !== b[0] || a[1] !== b[1]) return 0;
  return Math.max(0, b[2] - a[2]);
}

function resolveAccumulatedNotes(release: ReleaseManifest): { notes: string[]; extraCount: number } {
  const commits = release.commits || [];
  let rawNotes: string[] = [];
  let overflowCount = 0;

  if (commits.length > 0) {
    const matchIdx = CURRENT_COMMIT_SHA
      ? commits.findIndex((c) => {
          const sha = c.sha.toLowerCase();
          return (
            sha === CURRENT_COMMIT_SHA ||
            sha.startsWith(CURRENT_COMMIT_SHA) ||
            CURRENT_COMMIT_SHA.startsWith(sha)
          );
        })
      : -1;

    if (matchIdx > 0) {
      // User missed `matchIdx` commits (includes all missed versions + current)
      rawNotes = commits.slice(0, matchIdx).map((c) => c.note);
    } else if (matchIdx === 0) {
      rawNotes = [commits[0].note];
    } else {
      const versionDiff = getVersionPatchDiff(CURRENT_VERSION, release.version);
      if (versionDiff > 1) {
        const takeCount = Math.min(versionDiff, commits.length);
        rawNotes = commits.slice(0, takeCount).map((c) => c.note);
        overflowCount = Math.max(0, versionDiff - takeCount);
      } else {
        rawNotes = [commits[0].note];
      }
    }
  } else {
    rawNotes = release.notes.map((n) => n.trim()).filter(Boolean);
  }

  // Deduplicate while preserving newest-first order
  const deduped: string[] = [];
  const seen = new Set<string>();
  for (const note of rawNotes) {
    const key = note.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(note);
    }
  }

  const visible = deduped.slice(0, MAX_ACCUMULATED_NOTES);
  const extraCount = Math.max(0, deduped.length - visible.length) + overflowCount;
  return { notes: visible, extraCount };
}

function buildWhatsNewDescription(release: ReleaseManifest): React.ReactNode {
  const { notes, extraCount } = resolveAccumulatedNotes(release);

  if (notes.length === 0) {
    return 'Hay una nueva versión de Seven Note lista.';
  }

  if (notes.length === 1 && extraCount === 0) {
    return notes[0];
  }

  return React.createElement(
    'div',
    { className: 'space-y-1' },
    React.createElement(
      'ul',
      { className: 'space-y-1 text-[12px] text-[var(--app-text-secondary)] leading-snug' },
      notes.map((note, idx) =>
        React.createElement(
          'li',
          { key: idx, className: 'flex items-start gap-1.5' },
          React.createElement('span', {
            className: 'mt-[6px] w-1 h-1 rounded-full bg-[var(--app-text-muted)] shrink-0',
          }),
          React.createElement('span', null, note)
        )
      )
    ),
    extraCount > 0
      ? React.createElement(
          'div',
          { className: 'text-[11px] text-[var(--app-text-muted)] pl-2.5' },
          `y ${extraCount} cambio${extraCount === 1 ? '' : 's'} más`
        )
      : null
  );
}

export function showUpdateAvailableToast(): void {
  const release = latestReleaseInfo;
  const meta = release.version
    ? React.createElement(
        React.Fragment,
        null,
        React.createElement('span', {
          className: 'w-1.5 h-1.5 rounded-full bg-[var(--app-accent)] shrink-0',
        }),
        `v${release.version}`
      )
    : undefined;

  toast.info('Nueva actualización', {
    id: UPDATE_TOAST_ID,
    icon: null,
    meta,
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

async function checkRemoteVersionManifest(forceShowToast = false): Promise<boolean> {
  if (import.meta.env.DEV) return false;
  const remote = await fetchRemoteReleaseManifest();
  if (!remote || !CURRENT_BUILD_ID) return false;
  if (remote.buildId && remote.buildId !== CURRENT_BUILD_ID) {
    await markUpdateAvailable(remote, forceShowToast);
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
    const foundByManifest = await checkRemoteVersionManifest(manual);
    if (foundByManifest) return;

    // 2. Also check Service Worker registration
    if ('serviceWorker' in navigator) {
      const reg = swRegistration || (await navigator.serviceWorker.getRegistration());
      if (reg) {
        await reg.update();

        if (reg.waiting) {
          await markUpdateAvailable(undefined, manual);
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
