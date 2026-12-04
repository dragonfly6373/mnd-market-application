// Public API of @mnd-market/ui (ADR-002): presentational React DOM components shared by both apps.
// No platform SDK, router, stores, or API calls here; components take data and callbacks as props.
// Styles: each app's style entry does `@use "@mnd-market/ui/styles" as ui-styles;` after
// `@use "@mnd-market/styles";` (both modules are named "styles", so one needs a namespace).
export { Icon, Spinner } from './components/Icon.jsx';
export { LoadingState, EmptyState, ErrorState, errorCopy } from './components/states.jsx';
export { ConfirmDialog, useConfirm } from './components/ConfirmDialog.jsx';
export { ConfigurationError } from './components/ConfigurationError.jsx';
export { ClusterPicker, ClusterList, LocationStatus } from './components/ClusterPicker.jsx';
export { TimeSlotHeading, SearchBox, CategoryChips, FulfillmentFilter, ListingCard, ListingResults } from './components/Discovery.jsx';
export { RatingSummary, Stars, formatAverage, ratingLabel } from './components/Rating.jsx';
export { LineReview } from './components/LineReview.jsx';
export { ProductReviews, ReviewsPanel } from './components/ProductReviews.jsx';
export { SurveyList } from './components/SurveyList.jsx';
export { AnsweredSurveys, OwnAnswers, ReceiptLookup, SurveyResults } from './components/SurveyHistory.jsx';
export { RewardCode } from './components/RewardCode.jsx';
export { SurveyForm, SurveyOrderCard, SurveyReceipt } from './components/SurveyForm.jsx';
export { RatingInput, SellerRating } from './components/SellerRating.jsx';
export { StallHeader } from './components/Stall.jsx';
export { StallPhotos, PhotoViewer } from './components/StallPhotos.jsx';
export { AddToCart, CartView, cartErrorCopy } from './components/Cart.jsx';
export { PromotionCode } from './components/PromotionCode.jsx';
export { WalletCredit } from './components/WalletCredit.jsx';
export { CheckoutForm } from './components/Checkout.jsx';
export { QrCode, qrModules, qrPngBlob, CopyValue, VietQrPayment, CashPayment, PaymentStatus } from './components/Payment.jsx';
export { OrderStatus, OrderList, OrderDetail } from './components/Orders.jsx';
export { BookingCancelDialog, BookingList, BookingStatusPill, ReminderPreferences, WaitlistSection, stampText } from './components/Bookings.jsx';
export { SlotPicker, slotLabel } from './components/SlotPicker.jsx';
export { ZALO_CONTACT_HINT, ZaloContactButton, ZaloContactHint } from './components/Contact.jsx';
export { PushSettings } from './components/PushSettings.jsx';
export { InboxList, PromotionsOptIn } from './components/Inbox.jsx';
export { OrderChat } from './components/Chat.jsx';
export { OrderReturns, OrderReturnBadges } from './components/Returns.jsx';
export { ContactPhones } from './components/ContactPhones.jsx';
export { WalletBalance, WalletEntry, WalletHistory } from './components/Account.jsx';
export { HeaderSearch, SearchFilters, SearchPageBox, SearchResults } from './components/Search.jsx';
export { IdentityLink } from './components/IdentityLink.jsx';
