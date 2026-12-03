// Wallet credit on a stall cart (ADR-031; user decision 2026-12-03 (Q10)). Built backend (store-api run 33, E07-T04, note
// `2026-12-04-cart-wallet-credit.md`): `PUT /carts/{cartId}/wallet-credit` `{ amount }` (whole VND, > 0) takes a 15-minute
// hold on the signed-in customer's wallet and `DELETE …/wallet-credit` releases it; both answer the recalculated
// `CartTotalsResponse` (`creditTotal`, and `total` net of credit). A repeat `PUT` replaces the amount. `409` reasons:
// `walletNeedsAccount`, `walletCurrencyUnsupported`, `walletCreditUnavailable`, `walletCreditExceedsTotal` (nothing changes).
// `prepare` renews the hold, `complete` spends it; a hold that lapsed makes both `409 walletCreditUnavailable`: the buyer
// applies the credit again (ADR-031 D6). The client sends only the amount, never a price (ADR-001 D5).
import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useApiClient } from '../api/storefront-api.js';
import { CART_TOKEN_HEADER, cartKeys, toTotals } from '../carts/carts.js';
import { SessionStatus, useSessionStore } from '../stores/session-store.js';

/** The refusals the backend names (`errors[0].reason`). */
export const WalletReason = Object.freeze({
  NEEDS_ACCOUNT: 'walletNeedsAccount',
  CURRENCY_UNSUPPORTED: 'walletCurrencyUnsupported',
  CREDIT_UNAVAILABLE: 'walletCreditUnavailable',
  EXCEEDS_TOTAL: 'walletCreditExceedsTotal',
});

/** Shown when prepare or complete finds the hold lapsed or the balance gone (ADR-031 D6). */
export const WALLET_LAPSED_COPY = 'Số dư ví không còn đủ hoặc đã hết hạn giữ. Hãy áp dụng lại số dư rồi đặt hàng.';

const REASON_COPY = Object.freeze({
  [WalletReason.NEEDS_ACCOUNT]: 'Hãy đăng nhập để dùng số dư ví.',
  [WalletReason.CURRENCY_UNSUPPORTED]: 'Số dư ví chỉ dùng được cho giỏ hàng tính bằng đồng.',
  [WalletReason.CREDIT_UNAVAILABLE]: 'Số dư ví khả dụng không đủ cho số tiền này. Hãy nhập số nhỏ hơn.',
  [WalletReason.EXCEEDS_TOTAL]: 'Số tiền vượt quá số cần thanh toán. Hãy nhập số nhỏ hơn.',
});
const BLANK_COPY = 'Nhập số tiền muốn dùng từ ví.';
const INVALID_COPY = 'Số tiền phải là số nguyên lớn hơn 0.';
const GENERIC_COPY = 'Chưa áp dụng được số dư ví. Vui lòng thử lại.';

/** The reason the refusal names, when it is one of ours; else null. */
export const walletReasonOf = (error) => Object.values(WalletReason).find((name) => error?.hasReason?.(name)) ?? null;

/** A refusal of the wallet-credit route → Vietnamese buyer text; an unknown reason gets the generic line. */
export function walletErrorText(error) {
  const reason = walletReasonOf(error);
  return reason ? REASON_COPY[reason] : GENERIC_COPY;
}

/** Client-side check of the typed amount (digits, spaces and dots allowed as separators) → `{ amount, error }`. */
export function checkWalletAmount(value) {
  const raw = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : '';
  if (!raw) return { amount: null, error: BLANK_COPY };
  const digits = raw.replace(/[\s.,]/g, '');
  if (!/^\d+$/.test(digits)) return { amount: null, error: INVALID_COPY };
  const amount = Number(digits);
  if (!Number.isSafeInteger(amount) || amount <= 0) return { amount: null, error: INVALID_COPY };
  return { amount, error: null };
}

/**
 * The most credit the buyer can ask for: the payable total before credit (`total + credit`), capped by the available
 * balance when it is known (ADR-031 D4; ASSUMPTION needs user confirmation). 0 when nothing can be applied.
 */
export function suggestedCredit(totals, available = null) {
  if (!totals || totals.total === null) return 0;
  const payable = totals.total + (totals.credit ?? 0);
  const cap = Number.isFinite(available) ? Math.min(payable, available) : payable;
  return Math.max(0, cap);
}

/** True when credit covers the whole total (ADR-031 D8): nothing is left for a provider. */
export const isFullyCovered = (totals) => Boolean(totals) && totals.total === 0 && (totals.credit ?? 0) > 0;

const headersFor = (entry) => (entry.guestToken ? { [CART_TOKEN_HEADER]: entry.guestToken } : undefined);
const routeFor = (entry) => `/carts/${encodeURIComponent(entry.cartId)}/wallet-credit`;

/** `PUT` the amount → the recalculated totals (toTotals). */
export async function applyWalletCredit(apiClient, entry, amount) {
  const { data } = await apiClient.put(routeFor(entry), { amount }, { headers: headersFor(entry) });
  return toTotals(data);
}

/** `DELETE` → the totals without credit. */
export async function removeWalletCredit(apiClient, entry) {
  const { data } = await apiClient.delete(routeFor(entry), { headers: headersFor(entry) });
  return toTotals(data);
}

/**
 * The wallet control's logic for one stall cart. Only a signed-in buyer has it (ADR-031 D1); the credit comes from the
 * cart read (`cart.totals.credit`) and, after a `PUT` or `DELETE`, the answer's totals are written into the cached cart.
 * @param {{ cartId: string, guestToken: string|null }} entry
 * @param {object|null} cart the latest cart read (toCart)
 */
export function useWalletCredit(entry, cart) {
  const apiClient = useApiClient();
  const queryClient = useQueryClient();
  const signedIn = useSessionStore((state) => state.status === SessionStatus.SIGNED_IN);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);

  const run = useCallback(
    async (action) => {
      setError(null);
      setPending(true);
      try {
        const totals = await action();
        queryClient.setQueryData(cartKeys.detail(entry.cartId), (current) => (current ? { ...current, totals } : current));
        return true;
      } catch (reason) {
        setError(walletErrorText(reason));
        return false;
      } finally {
        setPending(false);
      }
    },
    [queryClient, entry.cartId],
  );

  const apply = useCallback(
    (value) => {
      const checked = checkWalletAmount(value);
      if (checked.error) {
        setError(checked.error);
        return Promise.resolve(false);
      }
      return run(() => applyWalletCredit(apiClient, entry, checked.amount));
    },
    [apiClient, entry, run],
  );
  const remove = useCallback(() => run(() => removeWalletCredit(apiClient, entry)), [apiClient, entry, run]);

  const totals = cart?.totals ?? null;
  return {
    /** The control shows only for a signed-in buyer with a priced cart. */
    available: signedIn && !entry.guestToken && totals?.total !== null && totals !== null,
    credit: totals?.credit ?? 0,
    pending,
    error,
    apply,
    remove,
  };
}
