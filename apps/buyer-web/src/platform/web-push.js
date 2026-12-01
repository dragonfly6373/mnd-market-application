// The browser half of Web Push (ADR-003 D7; E02-T12): the service worker, the permission and the push
// subscription. shared-logic holds the backend half. The permission prompt appears only from `subscribe`,
// which runs on a buyer's click, never on load. Nothing here is logged: a subscription's endpoint is a secret URL.

const WORKER_URL = '/sw.js';

export class PermissionNotGrantedError extends Error {
  constructor() {
    super('Notification permission was not granted');
    this.name = 'PermissionNotGrantedError';
  }
}

/** 'supported' only when the browser has service workers, push, and notifications (and a secure context). */
export function pushSupport() {
  const ok = typeof window !== 'undefined' && window.isSecureContext !== false && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  return ok ? 'supported' : 'unsupported';
}

export const pushPermission = () => (typeof Notification === 'undefined' ? 'denied' : Notification.permission);

/** The browser's push subscription for this site, or null. Does not register the worker. */
export async function currentSubscription() {
  const registration = await navigator.serviceWorker.getRegistration(WORKER_URL);
  return registration ? registration.pushManager.getSubscription() : null;
}

/** Asks for permission (a click handler must call this), registers the worker, and subscribes. */
export async function subscribeToPush(applicationServerKey) {
  if ((await Notification.requestPermission()) !== 'granted') throw new PermissionNotGrantedError();
  const registration = await navigator.serviceWorker.register(WORKER_URL);
  await navigator.serviceWorker.ready;
  return registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
}

export async function unsubscribeFromPush() {
  const subscription = await currentSubscription();
  if (subscription) await subscription.unsubscribe();
}
