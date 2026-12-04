// Development-only mock backend (Storefront SAD §9). Apps import this entry only behind
// `import.meta.env.DEV && import.meta.env.VITE_USE_MOCKS === 'true'`, as a dynamic import, so production
// builds never contain it. Each route module is a `*.mock.js` file; its header says which of its routes
// follow a built backend contract and which are still provisional.
import { createMockFetch } from '@mnd-market/api-client/mock-fetch';
import { authRoutes } from './auth.mock.js';
import { MOCK_CLUSTERS, clusterRoutes } from './clusters.mock.js';
import { listingRoutes } from './listings.mock.js';
import { stallRoutes } from './stalls.mock.js';
import { cartRoutes } from './carts.mock.js';
import { createOrderBook, orderRoutes } from './orders.mock.js';
import { chatRoutes } from './chat.mock.js';
import { inboxRoutes } from './inbox.mock.js';
import { notificationRoutes } from './notifications.mock.js';
import { createReviewLedger, feedbackRoutes } from './feedback.mock.js';
import { bookingRoutes } from './booking.mock.js';
import { bookingLifecycleRoutes, createBookingLedger } from './booking-lifecycle.mock.js';
import { surveyRoutes } from './surveys.mock.js';
import { returnRoutes } from './returns.mock.js';
import { contactPhoneRoutes } from './contact-phones.mock.js';
import { searchRoutes } from './search.mock.js';

export { MOCK_CLUSTERS, MOCK_ZALO_LOCATIONS, clusterRoutes } from './clusters.mock.js';
export { MOCK_LINKED_ZALO_PHONE_TOKEN, MOCK_LINK_CODE, MOCK_TAKEN_PHONE_TOKEN, authRoutes } from './auth.mock.js';
export { MOCK_CATEGORIES, MOCK_STALLS, MOCK_VARIANTS, listingRoutes, fold } from './listings.mock.js';
export { MOCK_PHOTO_ORIGIN, MOCK_STALL_PHOTOS, stallRoutes, toMockStallProfile } from './stalls.mock.js';
export { BOOKING_HOLD_MS, MOCK_PROMOTION_CODES, MOCK_WALLET_BALANCE, cartRoutes } from './carts.mock.js';
export { MOCK_REVIEWED_PRODUCT, MOCK_STORE_RATING_COUNTS, createReviewLedger, feedbackRoutes } from './feedback.mock.js';
export { MOCK_BOOKING_VARIANT, bookingRoutes } from './booking.mock.js';
export { WAITLIST_LIMIT, bookingLifecycleRoutes, createBookingLedger } from './booking-lifecycle.mock.js';
export { MOCK_RECEIPT_CODE, MOCK_REWARD_CODE, MOCK_SURVEYS, surveyRoutes } from './surveys.mock.js';
export { MOCK_CHAT_CLOSED_ORDER, MOCK_CHAT_PURGED_ORDER, MOCK_CHAT_RATE_LIMIT, MOCK_SELLER_REPLY, chatRoutes } from './chat.mock.js';
export { MOCK_RETURN_CLOSED_ORDER, MOCK_RETURN_INSPECTED_ORDER, MOCK_RETURN_PARTIAL_ORDER, returnRoutes } from './returns.mock.js';
export { MOCK_SEARCH_PAGING_QUERY, searchRoutes } from './search.mock.js';
export { inboxRoutes } from './inbox.mock.js';
export { MAX_MOCK_SUBSCRIPTIONS, MOCK_VAPID_PUBLIC_KEY, notificationRoutes } from './notifications.mock.js';
export { MOCK_CONTACT_CODE, MOCK_CONTACT_UNDELIVERABLE_PHONE, contactPhoneRoutes } from './contact-phones.mock.js';
export { MOCK_PAYEE, createOrderBook, crc16, orderRoutes, vietQrPayload } from './orders.mock.js';

/**
 * A fetch that answers the provisional routes, for createStorefrontApiClient({ fetchImpl }). `now` is the
 * mock server's clock (stall profiles' "operating now" and the cart's stall rule). Each call has its own carts
 * and orders; a completed checkout becomes an order there.
 */
export function createStorefrontMockFetch({ baseUrl = '/api', clusters = MOCK_CLUSTERS, categories, now, paymentMethods, webPush = true, bookingPolicy, search = true, searchCategoryIndex = true, searchRegionLinked = true, walletBalance } = {}) {
  const book = createOrderBook();
  const ledger = createReviewLedger();
  const bookingLedger = createBookingLedger({ policy: bookingPolicy ?? undefined });
  return createMockFetch({ baseUrl, routes: { ...clusterRoutes({ clusters }), ...listingRoutes({ clusters, categories, now }), ...stallRoutes({ now }), ...cartRoutes({ now, orders: book, paymentMethods, walletBalance }), ...orderRoutes({ book, now }), ...returnRoutes({ book, now }), ...contactPhoneRoutes(), ...searchRoutes({ enabled: search, clusters, categoryIndex: searchCategoryIndex, regionLinked: searchRegionLinked }), ...feedbackRoutes({ book, ledger }), ...surveyRoutes(), ...bookingRoutes({ now, decorate: bookingLedger.decorate }), ...bookingLifecycleRoutes({ ledger: bookingLedger, now, policy: bookingPolicy }), ...authRoutes(), ...notificationRoutes({ enabled: webPush }), ...inboxRoutes(), ...chatRoutes() } });
}
