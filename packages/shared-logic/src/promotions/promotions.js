// A promotion code on the cart (ADR-021; Storefront SAD §4 J5). Built backend (backend ADR-081, E07-T27; counting by
// backend ADR-079, E05-T12): `PUT /carts/{cartId}/promotion-code` `{ code }` and `DELETE …/promotion-code`, both
// answering `{ code, applied, totals }` with the same `CartTotalsResponse` as `POST …/recalculate`; access as the
// other cart routes (owner session or the guest `X-Cart-Token`). One code per cart: a new `PUT` replaces the old one.
// Refusals carry `reason` (cart and earlier code stay unchanged): `400 promotionCodeNotFound`; `409`
// `promotionUsageLimitReached`, `promotionNotActive`, `promotionBudgetReached`, `promotionNotApplicable`,
// `betterDiscountApplied`; `400` without a reason for a blank or over-long (> 64) code.
// The cart read carries the stored code (backend ADR-081 D6, E07-T30; ADR-021 note 2026-12-03): `promotionCode`,
// `promotionCodeApplied`, `promotionCodeReason` (toCartPromotion), so the applied code, "Bỏ mã" and the "no longer applies"
// state with its reason come from the read and survive a reload. The `PUT`/`DELETE` answers only give immediate totals.
// A code that stops applying stays on the cart with its reason until the buyer removes it (backend rule, confirmed by user decision 2026-12-03 (E)).
// A reward code is single-use; since backend E05-T13 (user decision 26f) it is bound to the first customer who orders with it.
import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { create } from 'zustand';
import { useApiClient } from '../api/storefront-api.js';
import { CART_TOKEN_HEADER, cartKeys, toTotals } from '../carts/carts.js';

/** Backend ADR-081 D2: at most 64 characters, exact match after trimming. */
export const PROMOTION_CODE_MAX_LENGTH = 64;

/** The refusals the backend names (`errors[0].reason`). */
export const PromotionReason = Object.freeze({
  NOT_FOUND: 'promotionCodeNotFound',
  USAGE_LIMIT_REACHED: 'promotionUsageLimitReached',
  NOT_ACTIVE: 'promotionNotActive',
  BUDGET_REACHED: 'promotionBudgetReached',
  NOT_APPLICABLE: 'promotionNotApplicable',
  BETTER_DISCOUNT: 'betterDiscountApplied',
  /** Refused at placement only (backend E05-T13, user decision 26f): a survey reward code belongs to the first customer who orders with it. */
  SURVEY_REWARD_BOUND: 'surveyRewardBoundToAnotherCustomer',
  SURVEY_REWARD_NEEDS_ACCOUNT: 'surveyRewardNeedsAccount',
});

// ASSUMPTION (needs user confirmation): the cart does not refuse a survey reward code earlier, only placement does, and a cancelled first order keeps the binding.
export const SURVEY_REWARD_BOUND_COPY = 'Mã quà tặng này đã gắn với một tài khoản khác nên không dùng được cho tài khoản của bạn. Hãy bỏ mã khỏi giỏ hàng để tiếp tục đặt hàng.';
export const SURVEY_REWARD_NEEDS_ACCOUNT_COPY = 'Mã quà tặng khảo sát chỉ dùng được khi đã đăng nhập. Hãy đăng nhập rồi đặt hàng lại.';

// confirmed by user decision 2026-12-03 (E): buyer-facing wording of each refusal (the backend gives only the reason).
const REASON_COPY = Object.freeze({
  [PromotionReason.SURVEY_REWARD_BOUND]: SURVEY_REWARD_BOUND_COPY,
  [PromotionReason.SURVEY_REWARD_NEEDS_ACCOUNT]: SURVEY_REWARD_NEEDS_ACCOUNT_COPY,
  [PromotionReason.NOT_FOUND]: 'Mã giảm giá không đúng. Kiểm tra lại cách viết rồi thử lại.',
  [PromotionReason.USAGE_LIMIT_REACHED]: 'Mã này đã được dùng hết lượt.',
  [PromotionReason.NOT_ACTIVE]: 'Mã này chưa đến hạn hoặc đã hết hạn sử dụng.',
  [PromotionReason.BUDGET_REACHED]: 'Chương trình khuyến mãi của mã này đã hết ngân sách.',
  [PromotionReason.NOT_APPLICABLE]: 'Mã này không áp dụng cho giỏ hàng hiện tại.',
  [PromotionReason.BETTER_DISCOUNT]: 'Giỏ hàng đã có ưu đãi tốt hơn nên mã này không giảm thêm.',
});
const BLANK_COPY = 'Nhập mã giảm giá.';
const TOO_LONG_COPY = `Mã giảm giá tối đa ${PROMOTION_CODE_MAX_LENGTH} ký tự.`;
const GENERIC_COPY = 'Chưa áp dụng được mã giảm giá. Vui lòng thử lại.';
/** Shown when a completed checkout finds the last use of the code taken (backend ADR-079 D6). */
export const USAGE_LIMIT_AT_CHECKOUT_COPY = 'Mã giảm giá vừa được dùng hết lượt nên chưa áp dụng cho đơn này. Giỏ hàng đã được cập nhật, vui lòng kiểm tra lại tổng tiền.';
/** The kept code stopped giving a discount after a recalculation. */
export const DROPPED_COPY = 'Mã giảm giá không còn áp dụng cho giỏ hàng này.';

const text = (value) => (typeof value === 'string' ? value.trim() : '');

/** The reason the refusal names, when it is one of ours; else null. */
export const promotionReasonOf = (error) => Object.values(PromotionReason).find((name) => error?.hasReason?.(name)) ?? null;

/** Client-side check of the typed code → the trimmed code, or an error text (never a request for these). */
export function checkPromotionCode(value) {
  const code = text(value);
  if (!code) return { code: null, error: BLANK_COPY };
  if (code.length > PROMOTION_CODE_MAX_LENGTH) return { code: null, error: TOO_LONG_COPY };
  return { code, error: null };
}

/** A refusal of the promotion-code route → Vietnamese buyer text; an unknown reason or none gets the generic line. */
export function promotionErrorText(error) {
  const reason = promotionReasonOf(error);
  return reason ? REASON_COPY[reason] : GENERIC_COPY;
}

/** A code the buyer chose to use at checkout (the survey reward shortcut, ADR-021 D6): pre-fills the field, memory only. */
export const usePromotionStore = create((set) => ({
  prefill: null,
  setPrefill: (code) => set({ prefill: typeof code === 'string' && code.trim() ? code.trim() : null }),
  reset: () => set({ prefill: null }),
}));

const headersFor = (entry) => (entry.guestToken ? { [CART_TOKEN_HEADER]: entry.guestToken } : undefined);
const routeFor = (entry) => `/carts/${encodeURIComponent(entry.cartId)}/promotion-code`;

/** `PUT` the code → `{ code, applied, totals }` (totals read by toTotals). */
export async function applyPromotionCode(apiClient, entry, code) {
  const { data } = await apiClient.put(routeFor(entry), { code }, { headers: headersFor(entry) });
  return { code: text(data?.code) || code, applied: data?.applied === true, totals: toTotals(data?.totals) };
}

/** `DELETE` the code → `{ code: null, applied: false, totals }`. */
export async function removePromotionCode(apiClient, entry) {
  const { data } = await apiClient.delete(routeFor(entry), { headers: headersFor(entry) });
  return { code: null, applied: false, totals: toTotals(data?.totals) };
}

/** `POST …/recalculate`: the stored totals after the backend checks the code again (used after a completion refusal). */
export async function recalculateCart(apiClient, entry) {
  const { data } = await apiClient.post(`/carts/${encodeURIComponent(entry.cartId)}/recalculate`, {}, { headers: headersFor(entry) });
  return toTotals(data);
}

/** The survey reward shortcut (ADR-021 D6): the code pre-fills the field on the cart and checkout, in memory only. A helper, so ui can call it. */
export const queuePromotionCode = (code) => usePromotionStore.getState().setPrefill(code);

/**
 * The state of the code on the cart read `cart` (`cart.promotion`): `none` (no code), `applied` (the read says it gave a
 * discount) or `dropped` (stored but not applied: the backend keeps it with its reason until the buyer removes it).
 */
export function promotionState(cart) {
  const promotion = cart?.promotion ?? null;
  if (!promotion) return 'none';
  return promotion.applied ? 'applied' : 'dropped';
}

/** The buyer text of a stored code's refusal reason; null without a known reason (the control then shows only the dropped line). */
export function promotionReasonText(reason) {
  return typeof reason === 'string' && Object.hasOwn(REASON_COPY, reason) ? REASON_COPY[reason] : null;
}

/**
 * The promotion-code control's logic for one stall cart. The code, its state and its reason come from the cart read
 * (`cart.promotion`); after a `PUT` or `DELETE` the cart in the query cache takes the answer's totals and code, so the
 * discount line and the total change without waiting for a re-read.
 * @param {{ cartId: string, guestToken: string|null }} entry
 * @param {object|null} cart the latest cart read (toCart)
 * @returns {{ code: string|null, prefill: string|null, state: 'none'|'applied'|'dropped', reason: string|null, pending: boolean,
 *   error: string|null, apply: (value: string) => Promise<boolean>, remove: () => Promise<boolean> }}
 */
export function usePromotionCode(entry, cart) {
  const apiClient = useApiClient();
  const queryClient = useQueryClient();
  const prefill = usePromotionStore((state) => state.prefill);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);

  const writeAnswer = useCallback(
    (totals, promotion) =>
      queryClient.setQueryData(cartKeys.detail(entry.cartId), (current) => (current ? { ...current, totals, promotion } : current)),
    [queryClient, entry.cartId],
  );

  const run = useCallback(async (action) => {
    setError(null);
    setPending(true);
    try {
      await action();
      return true;
    } catch (reason) {
      setError(promotionErrorText(reason));
      return false;
    } finally {
      setPending(false);
    }
  }, []);

  const apply = useCallback(
    (value) => {
      const checked = checkPromotionCode(value);
      if (checked.error) {
        setError(checked.error);
        return Promise.resolve(false);
      }
      return run(async () => {
        const answer = await applyPromotionCode(apiClient, entry, checked.code);
        usePromotionStore.getState().setPrefill(null);
        writeAnswer(answer.totals, { code: answer.code, applied: answer.applied, reason: null });
      });
    },
    [apiClient, entry, run, writeAnswer],
  );

  const remove = useCallback(
    () =>
      run(async () => {
        const answer = await removePromotionCode(apiClient, entry);
        writeAnswer(answer.totals, null);
      }),
    [apiClient, entry, run, writeAnswer],
  );

  return {
    code: cart?.promotion?.code ?? null,
    prefill,
    state: promotionState(cart),
    reason: promotionReasonText(cart?.promotion?.reason),
    pending,
    error,
    apply,
    remove,
  };
}
