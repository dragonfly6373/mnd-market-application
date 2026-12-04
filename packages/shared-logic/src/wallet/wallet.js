// Wallet credit on a stall cart (ADR-031; user decision 2026-12-03 (Q10)). Built backend (store-api run 33, E07-T04, note
// `2026-12-04-cart-wallet-credit.md`): `PUT /carts/{cartId}/wallet-credit` `{ amount }` (whole VND, > 0) takes a 15-minute
// hold on the signed-in customer's wallet and `DELETE …/wallet-credit` releases it; both answer the recalculated
// `CartTotalsResponse` (`creditTotal`, and `total` net of credit). A repeat `PUT` replaces the amount. `409` reasons:
// `walletNeedsAccount`, `walletCurrencyUnsupported`, `walletCreditUnavailable`, `walletCreditExceedsTotal` (nothing changes).
// `prepare` renews the hold, `complete` spends it; a hold that lapsed makes both `409 walletCreditUnavailable`: the buyer
// applies the credit again (ADR-031 D6). The client sends only the amount, never a price (ADR-001 D5).
// A cart the credit covers in full is placed by `POST /carts/{id}/checkout/complete-with-credit` (backend ADR-089 D3): no body,
// no prepare, no provider; its extra refusals are `walletCreditRequired` and `walletCreditPartial` (ADR-089 D6).
import { useCallback, useState } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApiClient } from '../api/storefront-api.js';
import { CART_TOKEN_HEADER, cartKeys, toTotals } from '../carts/carts.js';
import { createQueryKeys } from '../query/query-keys.js';
import { SessionStatus, useSessionStore } from '../stores/session-store.js';

export const walletKeys = createQueryKeys('wallet');

/**
 * `GET /me/wallet` (built, store-api E07-T31, backend ADR-089 D2; signed-in buyers only): `{ customerId, currencyCode,
 * balance, regularBalance, bonusBalance, heldAmount, availableAmount }`, whole VND; `availableAmount` = balance minus live
 * holds; a customer without a wallet reads zeros. → `{ balance, regular, bonus, held, heldUntil, available }`, or null when the
 * currency is not VND or an amount is unreadable (phase 1 is VND). The balance is personal data: query cache only.
 * Built (store R45, ADR-097): `heldUntil`, the earliest expiry of the live holds as an ISO instant, null without a live hold (`held` is then 0);
 * the client counts down to it and reads the wallet again when it passes.
 */
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const instantOf = (value) => (typeof value === 'string' && ISO_INSTANT.test(value) && Number.isFinite(Date.parse(value)) ? value : null);

export function toWallet(raw) {
  if (!raw || typeof raw !== 'object' || (raw.currencyCode ?? 'VND') !== 'VND') return null;
  const whole = (value) => (Number.isSafeInteger(Number(value)) && value !== null && value !== '' && Number(value) >= 0 ? Number(value) : null);
  const available = whole(raw.availableAmount);
  if (available === null) return null;
  return { balance: whole(raw.balance) ?? available, regular: whole(raw.regularBalance), bonus: whole(raw.bonusBalance), held: whole(raw.heldAmount) ?? 0, heldUntil: instantOf(raw.heldUntil), available };
}

export async function fetchWallet(apiClient, { signal } = {}) {
  const { data } = await apiClient.get('/me/wallet', { signal });
  return toWallet(data);
}

/** The signed-in buyer's wallet (null while unknown). A failed read hides the balance; the control stays usable (ADR-031 D7). */
export function useWalletBalance({ enabled = true } = {}) {
  const apiClient = useApiClient();
  const status = useSessionStore((state) => state.status);
  return useQuery({
    queryKey: [...walletKeys.all, 'me'],
    queryFn: ({ signal }) => fetchWallet(apiClient, { signal }),
    enabled: enabled && status === SessionStatus.SIGNED_IN,
    // An ambiguous or guest read will not change by retrying: the balance simply stays hidden (ADR-031 D7).
    retry: (count, error) => count < 1 && !error?.hasReason?.(WalletReason.CUSTOMER_AMBIGUOUS) && !error?.hasReason?.(WalletReason.NEEDS_ACCOUNT),
  });
}

/** The refusals the backend names (`errors[0].reason`). */
export const WalletReason = Object.freeze({
  NEEDS_ACCOUNT: 'walletNeedsAccount',
  CURRENCY_UNSUPPORTED: 'walletCurrencyUnsupported',
  CREDIT_UNAVAILABLE: 'walletCreditUnavailable',
  EXCEEDS_TOTAL: 'walletCreditExceedsTotal',
  /** `complete-with-credit` on a cart without credit (backend ADR-089 D6). */
  CREDIT_REQUIRED: 'walletCreditRequired',
  /** `complete-with-credit` on a cart whose credit leaves a payable rest (backend ADR-089 D6). */
  CREDIT_PARTIAL: 'walletCreditPartial',
  /** `GET /me/wallet` with several linked customers and none named (backend ADR-089 D5): the balance stays hidden. */
  CUSTOMER_AMBIGUOUS: 'walletCustomerAmbiguous',
});

/** Shown when the cart's credit no longer matches its total at placement (`walletCreditRequired`, `walletCreditPartial`). */
export const WALLET_CHANGED_COPY = 'Số dư ví đã áp dụng không còn khớp với giỏ hàng. Hãy làm mới trang rồi chọn lại cách thanh toán.';

/** Shown when prepare or complete finds the hold lapsed or the balance gone (ADR-031 D6). */
export const WALLET_LAPSED_COPY = 'Số dư ví không còn đủ hoặc đã hết hạn giữ. Hãy áp dụng lại số dư rồi đặt hàng.';

const REASON_COPY = Object.freeze({
  [WalletReason.NEEDS_ACCOUNT]: 'Hãy đăng nhập để dùng số dư ví.',
  [WalletReason.CURRENCY_UNSUPPORTED]: 'Số dư ví chỉ dùng được cho giỏ hàng tính bằng đồng.',
  [WalletReason.CREDIT_UNAVAILABLE]: 'Số dư ví khả dụng không đủ cho số tiền này. Hãy nhập số nhỏ hơn.',
  [WalletReason.EXCEEDS_TOTAL]: 'Số tiền vượt quá số cần thanh toán. Hãy nhập số nhỏ hơn.',
  [WalletReason.CREDIT_REQUIRED]: WALLET_CHANGED_COPY,
  [WalletReason.CREDIT_PARTIAL]: WALLET_CHANGED_COPY,
});
const BLANK_COPY = 'Nhập số tiền muốn dùng từ ví.';
const INVALID_COPY = 'Số tiền phải là số nguyên lớn hơn 0.';
const GENERIC_COPY = 'Chưa áp dụng được số dư ví. Vui lòng thử lại.';

/** The reason the refusal names, when it is one of ours; else null. */
export const walletReasonOf = (error) => Object.values(WalletReason).find((name) => error?.hasReason?.(name)) ?? null;

/** A refusal of the wallet-credit route → Vietnamese buyer text; an unknown reason gets the generic line. */
export function walletErrorText(error) {
  const reason = walletReasonOf(error);
  return (reason && REASON_COPY[reason]) || GENERIC_COPY;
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
        queryClient.invalidateQueries({ queryKey: walletKeys.all }); // a hold changes the available balance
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

// --- Wallet history (ADR-035 D4; store R44, ADR-098) ---------------------------------------------------------------------
// Built: `GET /me/wallet/transactions?customerId=&page=&limit=` (read-only; same identity and `409` rules as `GET /me/wallet`), newest first,
// `page` from 0, `limit` 1-50 (default 20), `meta {total, page, limit}`. Row: `{ id, type, amount, currencyCode, balanceKind, orderId,
// orderDisplayId, createdAt }`; `type` is REFUND, SPEND, BONUS or ADJUSTMENT (others may come); `amount` is signed whole VND (credit above 0,
// spent below 0). No payer, staff or provider reference is served. The rows are personal data: query cache only, never stored or logged.

/** Rows per page of the history. */
export const WALLET_HISTORY_PAGE_SIZE = 20;

const TRANSACTION_LABELS = Object.freeze({
  REFUND: 'Hoàn tiền trả hàng',
  SPEND: 'Dùng cho đơn hàng',
  BONUS: 'Thưởng vào ví',
  ADJUSTMENT: 'Điều chỉnh số dư',
});

/** The buyer-facing name of a movement type; an unknown (future) type reads "Giao dịch ví". */
export const walletTransactionLabel = (type) => (Object.hasOwn(TRANSACTION_LABELS, type ?? '') ? TRANSACTION_LABELS[type] : 'Giao dịch ví');

const text = (value) => (typeof value === 'string' ? value.trim() : '');

/**
 * One movement → `{ id, type, label, amount, orderId, orderDisplayId, createdAt }`, or null without an ID, a whole signed VND amount in VND, or a
 * usable time. `amount` keeps its sign. Nothing else on the row is read.
 */
export function toWalletTransaction(raw) {
  if (!raw || typeof raw !== 'object' || !text(raw.id)) return null;
  if ((raw.currencyCode ?? 'VND') !== 'VND' || !Number.isSafeInteger(raw.amount)) return null;
  const createdAt = instantOf(raw.createdAt);
  if (!createdAt) return null;
  const type = text(raw.type);
  return { id: raw.id, type, label: walletTransactionLabel(type), amount: raw.amount, orderId: text(raw.orderId) || null, orderDisplayId: text(raw.orderDisplayId) || null, createdAt };
}

/** One page of the history. More pages exist while `(page + 1) * limit < total`; without usable `meta`, a full page means there may be more. */
export async function fetchWalletTransactionsPage(apiClient, { page = 0, limit = WALLET_HISTORY_PAGE_SIZE, signal } = {}) {
  const { data, meta } = await apiClient.get('/me/wallet/transactions', { query: { page, limit }, signal });
  const raw = Array.isArray(data) ? data : [];
  const hasMore = meta && Number.isFinite(meta.total) && Number.isFinite(meta.limit) ? (page + 1) * meta.limit < meta.total : raw.length >= limit;
  return { transactions: raw.map(toWalletTransaction).filter(Boolean), page, hasMore };
}

/**
 * The wallet history of the signed-in buyer, paged (props for `WalletHistory` from `@mnd-market/ui`). A movement repeated on a later page (a new one
 * shifted the pages) is shown once. An ambiguous or guest account (`409`) is not retried.
 */
export function useWalletHistory({ enabled = true } = {}) {
  const apiClient = useApiClient();
  const status = useSessionStore((state) => state.status);
  const query = useInfiniteQuery({
    queryKey: [...walletKeys.all, 'transactions'],
    queryFn: ({ pageParam, signal }) => fetchWalletTransactionsPage(apiClient, { page: pageParam, signal }),
    initialPageParam: 0,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    enabled: enabled && status === SessionStatus.SIGNED_IN,
    retry: (count, error) => count < 1 && !error?.hasReason?.(WalletReason.CUSTOMER_AMBIGUOUS) && !error?.hasReason?.(WalletReason.NEEDS_ACCOUNT),
  });
  const seen = new Set();
  const transactions = (query.data?.pages ?? []).flatMap((page) => page.transactions).filter((row) => !seen.has(row.id) && seen.add(row.id));
  return {
    transactions: query.data ? transactions : undefined,
    isLoading: query.isPending,
    error: query.error,
    onRetry: () => query.refetch(),
    hasMore: Boolean(query.hasNextPage),
    isLoadingMore: query.isFetchingNextPage,
    onLoadMore: () => query.fetchNextPage(),
  };
}
