// A promotion code on the cart (ADR-021; Storefront SAD §4 J5). Built backend (backend ADR-081, E07-T27; counting by
// backend ADR-079, E05-T12): `PUT /carts/{cartId}/promotion-code` `{ code }` and `DELETE …/promotion-code`, both
// answering `{ code, applied, totals }` with the same `CartTotalsResponse` as `POST …/recalculate`; access as the
// other cart routes (owner session or the guest `X-Cart-Token`). One code per cart: a new `PUT` replaces the old one.
// Refusals carry `reason` (cart and earlier code stay unchanged): `400 promotionCodeNotFound`; `409`
// `promotionUsageLimitReached`, `promotionNotActive`, `promotionBudgetReached`, `promotionNotApplicable`,
// `betterDiscountApplied`; `400` without a reason for a blank or over-long (> 64) code.
// Backend limits designed around: the cart read does NOT return the stored code, so the client keeps it from the `PUT`
// answer, per cart ID, in memory only (never persisted, logged or put in a URL; ADR-020 D4); the backend checks the code at
// every recalculation and may silently drop its discount, so a kept code whose read shows no discount is "dropped" and
// "Kiểm tra lại" sends the `PUT` again to get the reason. A reward code is single-use but not bound to a customer.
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
});

// ASSUMPTION (needs user confirmation): buyer-facing wording of each refusal (the backend gives only the reason).
const REASON_COPY = Object.freeze({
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

/** The codes kept per cart ID, in memory only (the cart read does not return the stored code). */
export const usePromotionStore = create((set) => ({
  codeByCart: {},
  /** A code the buyer chose to use at checkout (the survey reward shortcut, ADR-021 D6): pre-fills the field, memory only. */
  prefill: null,
  setPrefill: (code) => set({ prefill: typeof code === 'string' && code.trim() ? code.trim() : null }),
  keep: (cartId, code) => set((state) => ({ codeByCart: { ...state.codeByCart, [cartId]: code } })),
  forget: (cartId) =>
    set((state) => ({ codeByCart: Object.fromEntries(Object.entries(state.codeByCart).filter(([id]) => id !== cartId)) })),
  reset: () => set({ codeByCart: {}, prefill: null }),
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
 * The state of the code for the cart read `cart`: `none` (no code), `applied` (kept, and the read shows a discount) or
 * `dropped` (kept, but the read shows none: the backend stopped applying it).
 */
export function promotionState(code, cart) {
  if (!code) return 'none';
  return cart && cart.totals.discount > 0 ? 'applied' : 'dropped';
}

/**
 * The promotion-code control's logic for one stall cart. After every answer the cart read in the query cache takes the
 * answer's totals, so the discount line and the total change without waiting for a re-read.
 * @param {{ cartId: string, guestToken: string|null }} entry
 * @param {object|null} cart the latest cart read (toCart)
 * @returns {{ code: string|null, prefill: string|null, state: 'none'|'applied'|'dropped', pending: boolean, error: string|null,
 *   apply: (value: string) => Promise<boolean>, remove: () => Promise<boolean>, recheck: () => Promise<boolean> }}
 */
export function usePromotionCode(entry, cart) {
  const apiClient = useApiClient();
  const queryClient = useQueryClient();
  const code = usePromotionStore((state) => state.codeByCart[entry.cartId] ?? null);
  const prefill = usePromotionStore((state) => state.prefill);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);

  const writeTotals = useCallback(
    (totals) => queryClient.setQueryData(cartKeys.detail(entry.cartId), (current) => (current ? { ...current, totals } : current)),
    [queryClient, entry.cartId],
  );

  const run = useCallback(
    async (action) => {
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
    },
    [],
  );

  const apply = useCallback(
    (value) => {
      const checked = checkPromotionCode(value);
      if (checked.error) {
        setError(checked.error);
        return Promise.resolve(false);
      }
      return run(async () => {
        const answer = await applyPromotionCode(apiClient, entry, checked.code);
        if (answer.applied) {
          usePromotionStore.getState().keep(entry.cartId, answer.code);
          usePromotionStore.getState().setPrefill(null);
        }
        else usePromotionStore.getState().forget(entry.cartId);
        writeTotals(answer.totals);
      });
    },
    [apiClient, entry, run, writeTotals],
  );

  const remove = useCallback(
    () =>
      run(async () => {
        const answer = await removePromotionCode(apiClient, entry);
        usePromotionStore.getState().forget(entry.cartId);
        writeTotals(answer.totals);
      }),
    [apiClient, entry, run, writeTotals],
  );

  /** "Kiểm tra lại": sends the kept code again, to get the reason it no longer applies (or to apply it again). */
  const recheck = useCallback(() => (code ? apply(code) : Promise.resolve(false)), [apply, code]);

  return { code, prefill, state: promotionState(code, cart), pending, error, apply, remove, recheck };
}
