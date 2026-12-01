// A stand-in for `zmp-sdk/apis` in the sign-in, orders, contact and nearby-cluster browser checks only (builds.js
// `zaloStandIn`; vite.config.js aliases it when ZMP_SDK_STAND_IN=true). The real SDK gives no tokens outside Zalo,
// so each test sets `window.__zaloStandIn = { accessToken, phoneToken, locationToken }` before the app loads;
// `phoneToken: null` declines the phone consent, `locationToken: null` the location prompt. Native storage is absent, as on any page outside Zalo, so the app uses localStorage.
const standIn = () => window.__zaloStandIn ?? {};

export const nativeStorage = {
  getStorageInfo() {
    throw new Error('nativeStorage is not available outside Zalo');
  },
};

export async function getAccessToken() {
  return standIn().accessToken ?? '';
}

export async function getPhoneNumber() {
  const { phoneToken } = standIn();
  if (phoneToken === null) throw new Error('User denied');
  return phoneToken ? { token: phoneToken } : { number: '' };
}

/** Records the start of each saved image's data URL, so a test can see that the QR went to the gallery. */
export async function saveImageToGallery({ imageBase64Data } = {}) {
  const standIn = (window.__zaloStandIn ??= {});
  (standIn.savedImages ??= []).push(String(imageBase64Data).slice(0, 22));
}

/** Records each chat the app asks Zalo to open (E02-T11); `chatFails: true` makes it reject, as outside Zalo. */
export async function openChat(params = {}) {
  const standIn = (window.__zaloStandIn ??= {});
  if (standIn.chatFails) throw new Error('openChat is only available inside Zalo');
  (standIn.chats ??= []).push({ ...params });
}

/**
 * The location prompt (E02-T15): `locationToken` as Zalo's token (none gives "", as in Zalo's development
 * environment), or null for a declined prompt, rejected with zmp-sdk's USER_DENIED code. Counts the calls.
 */
export async function getLocation() {
  const standIn = (window.__zaloStandIn ??= {});
  standIn.locationCalls = (standIn.locationCalls ?? 0) + 1;
  if (standIn.locationToken === null) throw Object.assign(new Error('User denied'), { code: -2002 });
  return { token: standIn.locationToken ?? '' };
}
