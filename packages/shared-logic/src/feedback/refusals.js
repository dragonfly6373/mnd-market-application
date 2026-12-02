// What a refused feedback write means for the buyer (ADR-015 D9, R27). The built feedback services refuse with a
// status and an English message only, so the client maps the status; when the backend adds the `reason` of R27 it is
// read first. The message text is never matched.
import { ErrorKind } from '@mnd-market/api-client';

export const FeedbackProblem = Object.freeze({
  SIGN_IN: 'sign-in',
  NOT_FOUND: 'not-found',
  NOT_DELIVERED: 'not-delivered',
  ALREADY_DONE: 'already-done',
  CHANGED: 'changed',
  HIDDEN: 'hidden',
  OWN_REVIEW: 'own-review',
  INVALID: 'invalid',
  RATE_LIMITED: 'rate-limited',
  OFFLINE: 'offline',
  FAILED: 'failed',
});

// The reasons of R27 (the names the backend's own logs already use) and the problem each means.
const BY_REASON = new Map([
  ['unverified', FeedbackProblem.NOT_DELIVERED],
  ['duplicate', FeedbackProblem.ALREADY_DONE],
  ['alreadyReported', FeedbackProblem.ALREADY_DONE],
  ['staleVersion', FeedbackProblem.CHANGED],
  ['hidden', FeedbackProblem.HIDDEN],
  ['ownReview', FeedbackProblem.OWN_REVIEW],
  ['notIdentity', FeedbackProblem.SIGN_IN],
  ['notFound', FeedbackProblem.NOT_FOUND],
  ['notOwner', FeedbackProblem.NOT_FOUND],
  ['invalid', FeedbackProblem.INVALID],
]);

/** The problem a failed feedback call is, for the screen to word. */
export function feedbackProblem(error, { operation = 'write' } = {}) {
  for (const entry of error?.errors ?? []) {
    if (entry.reason && BY_REASON.has(entry.reason)) return BY_REASON.get(entry.reason);
  }
  switch (error?.kind) {
    case ErrorKind.NETWORK: return FeedbackProblem.OFFLINE;
    case ErrorKind.UNAUTHORIZED: return FeedbackProblem.SIGN_IN;
    // `403` is "not yours" on a write, and "your own review" on a helpful vote (backend `HelpfulVoteService`).
    case ErrorKind.FORBIDDEN: return operation === 'vote' ? FeedbackProblem.OWN_REVIEW : FeedbackProblem.SIGN_IN;
    case ErrorKind.NOT_FOUND: return FeedbackProblem.NOT_FOUND;
    case ErrorKind.UNPROCESSABLE: return FeedbackProblem.NOT_DELIVERED;
    // `409` is a duplicate on create and report, and a stale or hidden rating on edit.
    case ErrorKind.CONFLICT: return operation === 'edit' ? FeedbackProblem.CHANGED : FeedbackProblem.ALREADY_DONE;
    case ErrorKind.VALIDATION: return FeedbackProblem.INVALID;
    case ErrorKind.RATE_LIMITED: return FeedbackProblem.RATE_LIMITED;
    default: return FeedbackProblem.FAILED;
  }
}

/** The Vietnamese line for a problem (ADR-015 D6, D9). */
export function feedbackProblemText(problem) {
  switch (problem) {
    case FeedbackProblem.SIGN_IN: return 'Vui lòng đăng nhập lại để tiếp tục.';
    case FeedbackProblem.NOT_FOUND: return 'Không tìm thấy nội dung này. Vui lòng tải lại trang.';
    case FeedbackProblem.NOT_DELIVERED: return 'Chỉ món đã giao mới đánh giá được.';
    case FeedbackProblem.ALREADY_DONE: return 'Bạn đã gửi nội dung này rồi.';
    case FeedbackProblem.CHANGED: return 'Nội dung đã thay đổi. Vui lòng tải lại và thử lại.';
    case FeedbackProblem.HIDDEN: return 'Đánh giá của bạn đang được xem xét nên chưa sửa được.';
    case FeedbackProblem.OWN_REVIEW: return 'Bạn không thể chọn hữu ích cho đánh giá của chính mình.';
    case FeedbackProblem.INVALID: return 'Nội dung chưa hợp lệ. Vui lòng kiểm tra lại.';
    case FeedbackProblem.RATE_LIMITED: return 'Bạn thao tác quá nhanh. Vui lòng đợi một lát.';
    case FeedbackProblem.OFFLINE: return 'Bạn đang ngoại tuyến. Vui lòng thử lại khi có mạng.';
    default: return 'Chưa gửi được. Vui lòng thử lại.';
  }
}
