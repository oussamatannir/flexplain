// Connects the app to its offline worker. The interface decides when a new version may take over.
export interface Offline {
  /** Switches to a waiting new version and reloads. Call only when no workout is running. */
  update(): void;
}

/** Does nothing during development or where the browser has no support. `onWaiting` runs when a new version is ready. */
export async function startOffline(onWaiting: (offline: Offline) => void): Promise<void> {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const registration = await navigator.serviceWorker.register('./sw.js').catch(() => null);
  if (!registration) return;
  let switching = false;
  const offline: Offline = { update() { switching = true; registration.waiting?.postMessage('use-new-version'); } };
  const check = () => { if (registration.waiting && navigator.serviceWorker.controller) onWaiting(offline); };
  check();
  registration.addEventListener('updatefound', () => registration.installing?.addEventListener('statechange', check));
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (switching) location.reload(); });
  const { active } = await navigator.serviceWorker.ready;
  setTimeout(() => active?.postMessage('fetch-pictures'), 4000);
}
