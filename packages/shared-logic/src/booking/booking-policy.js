// The booking lifecycle policy values (ADR-023 D3; backend ADR-082 §3). ONE place for every policy value: the storefront words
// its confirmation texts from it and the mock enforces it; the backend holds the same values in `store.booking.lifecycle.*`. The real rules are the
// backend's (`cancel.allowed`, `cutoffAt`, `refund` on a my-bookings row): when a policy changes, change this file and the
// backend configuration together. Every value below was approved by the user (user decision 2026-12-03, 16a), and equals the backend configuration `store.booking.lifecycle.*` (backend ADR-082).
//
// Decided by user decision 2026-12-03 (16a): every value in BOOKING_POLICY (P1–P5 of ADR-023 §2, all approved as the defaults).

export const RefundMode = Object.freeze({ AUTOMATIC: 'automatic', STAFF: 'staff', NONE: 'none' });
export const WaitlistMode = Object.freeze({ NOTIFY: 'notify', HOLD: 'hold' });

export const BOOKING_POLICY = Object.freeze({
  // P1 Decided by user decision 2026-12-03: a buyer may cancel until this many minutes before the slot starts (2 hours).
  cancelCutoffMinutes: 120,
  // P2 Decided by user decision 2026-12-03: a self-cancel before the cutoff is refunded in full by the store's staff
  // (VietQR money is in the seller's account); COD does not exist for a booking.
  refundMode: RefundMode.STAFF,
  // P3 Decided by user decision 2026-12-03: same resource, same price (no payment change), once, same cutoff as P1.
  reschedule: Object.freeze({ sameResourceOnly: true, samePriceOnly: true, maxChanges: 1, cutoffMinutes: 120 }),
  // P4 Decided by user decision 2026-12-03: notify only, the first to book wins.
  waitlistMode: WaitlistMode.NOTIFY,
  // P5 Decided by user decision 2026-12-03: opt-in, one reminder 2 hours before, Web Push only (Zalo ZNS is not live).
  reminders: Object.freeze({ defaultEnabled: false, defaultLeadMinutes: Object.freeze([120]), allowedLeadMinutes: Object.freeze([30, 120, 1440]), channels: Object.freeze(['WEB_PUSH']) }),
});

/** "2 giờ", "30 phút", "1 ngày": a lead time in words. */
export function leadTimeText(minutes) {
  if (minutes % 1440 === 0) return `${minutes / 1440} ngày`;
  if (minutes % 60 === 0) return `${minutes / 60} giờ`;
  return `${minutes} phút`;
}

/** What the confirmation says happens to the money (P2), in Vietnamese. */
export function refundPromiseText(policy = BOOKING_POLICY) {
  switch (policy.refundMode) {
    case RefundMode.AUTOMATIC: return 'Bạn sẽ được hoàn lại toàn bộ số tiền đã thanh toán.';
    case RefundMode.STAFF: return 'Gian hàng sẽ hoàn tiền cho bạn, không hoàn tự động. Bạn sẽ thấy trạng thái hoàn tiền ở lịch này.';
    default: return 'Lịch bị hủy sẽ không được hoàn tiền.';
  }
}

/** The policy line of the cancel confirmation (P1, P2): the cutoff as a time when the backend sent it, else as a lead. */
export function cancelPolicyText({ cutoffText = null } = {}, policy = BOOKING_POLICY) {
  const cutoff = cutoffText ? `Bạn có thể hủy đến ${cutoffText}.` : `Bạn có thể hủy đến ${leadTimeText(policy.cancelCutoffMinutes)} trước giờ bắt đầu.`;
  return `${cutoff} ${refundPromiseText(policy)}`;
}

/** The refund line of a canceled booking from `refund.state` (R36 A); null shows no line. */
export function refundStateText(refund) {
  switch (refund?.state) {
    case 'pending': return 'Chờ gian hàng hoàn tiền';
    case 'refunded': return 'Đã hoàn tiền';
    case 'none': return 'Không hoàn tiền';
    default: return null;
  }
}

/**
 * The note after a refund amount (backend ADR-082 D5). ASSUMPTION (backend, needs user confirmation): the amount is the order line's
 * unit price times quantity, before order-level discounts, so the store confirms the final sum.
 */
export const REFUND_AMOUNT_NOTE = 'Số tiền theo giá đặt, chưa trừ ưu đãi của đơn; gian hàng xác nhận số hoàn.';

/** The line of a not-allowed `cancel` or `reschedule` offer, from its `reason` (R36 A). */
export function offerReasonText(reason, { cutoffText = null, action = 'hủy' } = {}) {
  switch (reason) {
    case 'cutoffPassed': return `Đã quá hạn ${action}${cutoffText ? ` lúc ${cutoffText}` : ''}.`;
    case 'limitReached': return 'Đã hết lượt đổi giờ.';
    case 'alreadyStarted': return 'Lịch đã bắt đầu.';
    default: return null;
  }
}
