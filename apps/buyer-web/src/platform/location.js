// Browser geolocation for the cluster picker (E02-T01). Asked only after the buyer taps "Dùng vị trí của
// tôi", never on load. The position is personal data: it is returned to the caller, which keeps it in
// component state and the in-memory query cache only, and it is never logged or stored.

export const LocationError = Object.freeze({ DENIED: 'denied', UNAVAILABLE: 'unavailable' });

/**
 * @param {object} [options]
 * @param {Geolocation} [options.geolocation] defaults to navigator.geolocation
 * @param {number} [options.timeoutMs]
 * @returns {Promise<{ lat: number, lng: number }>} rejects with `{ reason: LocationError }`
 */
export function requestBrowserLocation({ geolocation = globalThis.navigator?.geolocation, timeoutMs = 10000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!geolocation?.getCurrentPosition) {
      reject({ reason: LocationError.UNAVAILABLE });
      return;
    }
    geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
      (error) => reject({ reason: error?.code === 1 ? LocationError.DENIED : LocationError.UNAVAILABLE }),
      // A coarse, recent position is enough to choose a cluster with a ~2 km coverage radius.
      { enableHighAccuracy: false, maximumAge: 5 * 60 * 1000, timeout: timeoutMs },
    );
  });
}
