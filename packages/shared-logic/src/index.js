// Public API of @mnd-market/shared-logic. No DOM or platform SDK code lives here (Storefront SAD §2).
import { useCartStore } from './stores/cart-store.js';
import { useClusterStore } from './stores/cluster-store.js';
import { setStorageBackend } from './storage.js';

export { setStorageBackend } from './storage.js';
export { useClusterStore, isValidCluster } from './stores/cluster-store.js';
export { resolveStorefrontConfig, resolveSignInConfig, isPublishableKey, ConfigProblem } from './config/storefront-config.js';
export { completeSignIn, loadCustomer, safeReturnPath, signInPath, SignInProblem } from './auth/sign-in.js';
export { ZALO_DEVICE_KEY, ZALO_RENEW_AFTER_MS, forgetZaloDevice, renewZaloSession, signInWithZalo, useZaloSessionRenewal } from './auth/zalo-sign-in.js';
export { IdentityLinkProblem, completeIdentityLink, requestIdentityLink, signInAfterLink } from './auth/identity-link.js';
export { useCartStore, needsStallSwitchConfirmation } from './stores/cart-store.js';
export { useSessionStore, SessionStatus, getAccessToken } from './stores/session-store.js';
export { createQueryClient, shouldRetryQuery, MAX_QUERY_RETRIES } from './query/query-client.js';
export { createQueryKeys } from './query/query-keys.js';
export {
  clusterKeys,
  useClusters,
  useCluster,
  useSelectedClusterCheck,
  applySelectedClusterCheck,
  fetchClusters,
  fetchCluster,
  toClusterSummary,
  toLocationQuery,
  fetchNearbyClusters,
  locateNearbyClusters,
  useNearbyClusters,
  NearbyFailure,
  NearbyClustersError,
  NEARBY_TIMEOUT_MS,
} from './clusters/clusters.js';
export {
  listingKeys,
  categoryKeys,
  Fulfillment,
  LISTING_PAGE_SIZE,
  SEARCH_MAX_LENGTH,
  useListings,
  useCategories,
  fetchListingsPage,
  fetchCategories,
  toListingCard,
  toCategory,
  toListingFilters,
  hasNextPage,
} from './listings/listings.js';
export { SLOT_CATEGORY_HANDLES, defaultCategoryFor } from './listings/slot-categories.js';
export { stallKeys, stallPath, stallByStoreKey, toStallProfile, fetchStall, fetchStallByStore, useStall, useStallDetail, zaloContactMessage } from './stalls/stalls.js';
export {
  cartKeys,
  CART_TOKEN_HEADER,
  toCart,
  fetchCart,
  openCart,
  addToStallCart,
  setLineQuantity,
  removeLine,
  claimGuestCarts,
  useCart,
  useAddToCart,
  useCartLineActions,
  useGuestCartClaim,
  isStallNotOperating,
} from './carts/carts.js';
export {
  PaymentMethod,
  ADDRESS_MAX_LENGTH,
  NOTE_MAX_LENGTH,
  CheckoutProblem,
  offeredPaymentMethods,
  toCheckoutDetails,
  toCheckoutProblem,
  placeOrder,
  useCheckout,
} from './checkout/checkout.js';
export {
  orderKeys,
  paymentInstructionsKey,
  PaymentState,
  toOrder,
  toOrderSummary,
  fetchOrder,
  fetchOrdersPage,
  ORDER_PAGE_SIZE,
  useOrder,
  useOrders,
  useOrderList,
  useOrderDetail,
  useOrderCacheReset,
  BuyerStatus,
  UNKNOWN_BUYER_STATUS_LABEL,
  isKnownBuyerStatus,
  buyerStatusLabel,
  toPaymentInstructions,
  fetchPaymentInstructions,
  usePaymentInstructions,
  PaymentView,
  needsPaymentInstructions,
  paymentViewFor,
} from './orders/orders.js';
export {
  feedbackKeys,
  storeRatingKey,
  productRatingKey,
  sellerRatingKey,
  RatingStatus,
  toRatingSummary,
  toSellerRating,
  toSellerRatingInput,
  fetchStoreRatingSummary,
  fetchProductRatingSummary,
  fetchSellerRating,
  submitSellerRating,
  editSellerRating,
  withdrawSellerRating,
  useStoreRating,
  useProductRating,
  useSellerRating,
  useSellerRatingMutations,
  useSellerRatingFlow,
} from './feedback/ratings.js';
export {
  BODY_MIN,
  BODY_MAX,
  TITLE_MAX,
  NOTE_MAX,
  REVIEWS_PAGE_SIZE,
  REVIEW_SORTS,
  REPORT_REASONS,
  productReviewsKey,
  myReviewsKey,
  toMyReview,
  fetchMyReviews,
  useMyReviews,
  useLineReviewFlow,
  toPublicReview,
  toReview,
  validateReview,
  fetchProductReviewsPage,
  submitReview,
  editReview,
  withdrawReview,
  setHelpfulVote,
  reportReview,
  useProductReviews,
  useReviewMutations,
  useReviewActions,
  useProductReviewsPanel,
} from './feedback/reviews.js';
export { FeedbackProblem, feedbackProblem, feedbackProblemText } from './feedback/refusals.js';
export {
  pushKeys,
  WEB_PUSH_CHANNEL,
  vapidKeyBytes,
  toVapidKey,
  toSubscriptionBody,
  toPushOptedOut,
  fetchVapidKey,
  saveSubscription,
  removeSubscription,
  fetchPushOptedOut,
  savePushOptedOut,
  usePushPreference,
  usePushActions,
  turnOffPush,
  PushChannelOffError,
} from './notifications/web-push.js';
export { useHomeDiscovery, readDiscoveryParams, writeDiscoveryParams, ALL_CATEGORIES } from './listings/use-home-discovery.js';
export { formatVnd, formatDistance, formatMarketDateTime, variantOption } from './utils/format.js';
export { getTimeSlot, toMarketTime, TimeSlotCode, MARKET_TIME_ZONE } from './utils/time-slot.js';
export {
  createStorefrontApiClient,
  StorefrontProvider,
  ApiClientProvider,
  useApiClient,
  ApiRequestError,
  ErrorKind,
} from './api/storefront-api.js';

/**
 * Call once at app start, before rendering. Sets the storage backend (default: the browser's
 * localStorage) and loads the persisted cluster and cart pointers. Never rejects.
 * @param {object} [options]
 * @param {{getItem: Function, setItem: Function, removeItem: Function}} [options.storage]
 */
export async function initSharedLogic({ storage } = {}) {
  setStorageBackend(storage ?? null);
  await Promise.all([useClusterStore.persist.rehydrate(), useCartStore.persist.rehydrate()]);
}
export {
  ANSWERED_PAGE_SIZE,
  SCALE_RANGES,
  SurveyProblem,
  SurveyQuestionType,
  answeredSurveysKey,
  buildSubmission,
  conditionHolds,
  dismissInvitation,
  fetchAnsweredSurveys,
  fetchPendingSurveys,
  fetchOwnResponse,
  fetchResponseByReceipt,
  fetchSurvey,
  fetchSurveyResults,
  invalidFields,
  isAnswered,
  pendingSurveysKey,
  submitSurvey,
  surveyDefinitionKey,
  surveyKeys,
  surveyPages,
  surveyProblem,
  surveyProblemText,
  surveyResultsKey,
  toAnsweredSurveys,
  toPendingSurveys,
  toRespondentSurvey,
  toReward,
  rewardNoticeItem,
  toSharedResults,
  toSubmissionReceipt,
  toWireAnswers,
  useAnsweredSurveys,
  usePendingSurveyList,
  usePendingSurveys,
  useSurvey,
  useSurveyMutations,
  useSurveyResults,
  validateAnswers,
  visibleQuestions,
  toStoredResponse,
  withdrawOwnResponse,
  withdrawResponseByReceipt,
} from './surveys/surveys.js';
export {
  askableProfileFields,
  pendingForOrder,
  surveyPath,
  surveySteps,
  useOrderSurvey,
  useSurveyAnswering,
  validateProfile,
} from './surveys/answering.js';
export {
  AVAILABILITY_STALE_MS,
  DEFAULT_WINDOW_DAYS,
  MAX_WINDOW_DAYS,
  ResourceKind,
  VARIANT_LOOKUP_LIMIT,
  VARIANT_RESOURCES_STALE_MS,
  BookingProblem,
  BookingStatus,
  MY_BOOKINGS_PAGE_SIZE,
  availabilityKey,
  availabilityWindow,
  bookingKeys,
  bookingProblem,
  bookingReasonProblem,
  bookingProblemText,
  bookingStatusLabel,
  fetchAvailability,
  fetchMyBookingsPage,
  fetchVariantResources,
  groupSlotsByDay,
  isKnownBookingStatus,
  isHoldLapsed,
  isUpcomingBooking,
  marketDay,
  maxSlotQuantity,
  myBookingsKey,
  toAvailableSlots,
  toLineBooking,
  toMyBooking,
  toResourceKind,
  toVariantBooking,
  toVariantResources,
  useAvailability,
  useMyBookings,
  useSlotAvailability,
  useSlotPicking,
  useVariantResources,
  variantResourcesKey,
} from './booking/booking.js';
export { describeAnswers, historyProblemText, useAnsweredHistory, useOwnResponse, useReceiptLookup, useSurveyResultsView } from './surveys/history.js';
