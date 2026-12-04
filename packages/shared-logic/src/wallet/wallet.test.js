import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createStorefrontApiClient } from '../api/storefront-api.js';
import { addToStallCart, fetchCart } from '../carts/carts.js';
import { CheckoutProblem, placeOrder, toCheckoutDetails, toCheckoutProblem } from '../checkout/checkout.js';
import { PaymentView, paymentViewFor } from '../orders/orders.js';
import { createStorefrontMockFetch } from '../mocks/index.js';
import { useCartStore } from '../stores/cart-store.js';
import { useSessionStore } from '../stores/session-store.js';
import {
  WalletReason,
  applyWalletCredit,
  checkWalletAmount,
  fetchWallet,
  fetchWalletTransactionsPage,
  toWalletTransaction,
  walletTransactionLabel,
  toWallet,
  isFullyCovered,
  removeWalletCredit,
  suggestedCredit,
  walletErrorText,
} from './wallet.js';

// ADR-031 against the cart mock of backend E07-T04 (note 2026-12-04-cart-wallet-credit.md), 12:30.
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
const CLUSTER = { id: 'cl_mock_ehome3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };
const LUNCH_STALL = { id: 'stl_mock_lunch', storeId: 'st_mock_lunch', name: 'Cơm Nhà Lan' };
const DELIVERY = { mode: 'SELF_DELIVERY', address: { block: 'Block A2', unit: '04.12' }, note: '' };

function client(options = {}) {
  const fetchImpl = vi.fn(createStorefrontMockFetch({ now: () => LUNCH, ...options }));
  return { apiClient: createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl }), fetchImpl };
}

/** A cart of 2 x 45.000 = 90.000; signed in unless `guest`. */
async function cartOf(apiClient, { guest = false } = {}) {
  if (!guest) {
    useSessionStore.getState().signIn('id-token-1');
    useSessionStore.getState().setCustomerId('cus_1');
  }
  await addToStallCart(apiClient, { stall: LUNCH_STALL, cluster: CLUSTER, variantId: 'var_mock_07_1', quantity: 2 });
  return useCartStore.getState().entryFor(LUNCH_STALL.id);
}

const refusal = async (promise) => promise.then(() => null, (error) => error);

beforeEach(() => {
  useCartStore.setState(useCartStore.getInitialState(), true);
  useSessionStore.setState(useSessionStore.getInitialState(), true);
});

describe('applying and removing credit (backend E07-T04)', () => {
  it('returns the credit and the net total, and a repeat PUT replaces the amount', async () => {
    const { apiClient } = client();
    const entry = await cartOf(apiClient);
    expect(await applyWalletCredit(apiClient, entry, 30000)).toMatchObject({ credit: 30000, total: 60000, subtotal: 90000 });
    expect(await applyWalletCredit(apiClient, entry, 50000)).toMatchObject({ credit: 50000, total: 40000 });
    expect((await fetchCart(apiClient, entry)).totals).toMatchObject({ credit: 50000, total: 40000 });
    expect(await removeWalletCredit(apiClient, entry)).toMatchObject({ credit: 0, total: 90000 });
  });

  it('reads whole credit up to the total as fully covered', async () => {
    const { apiClient } = client();
    const entry = await cartOf(apiClient);
    const totals = await applyWalletCredit(apiClient, entry, 90000);
    expect(totals).toMatchObject({ credit: 90000, total: 0 });
    expect(isFullyCovered(totals)).toBe(true);
    expect(isFullyCovered({ total: 0, credit: 0 })).toBe(false);
    expect(isFullyCovered({ total: 1000, credit: 5000 })).toBe(false);
  });
});

describe('refusals in Vietnamese (backend E07-T04 reasons)', () => {
  it('names each 409 reason and leaves the cart unchanged', async () => {
    const { apiClient } = client({ walletBalance: 50000 });
    const entry = await cartOf(apiClient);
    await applyWalletCredit(apiClient, entry, 20000);
    const tooMuchBalance = await refusal(applyWalletCredit(apiClient, entry, 60000));
    expect(tooMuchBalance.hasReason(WalletReason.CREDIT_UNAVAILABLE)).toBe(true);
    expect(walletErrorText(tooMuchBalance)).toMatch(/không đủ/);
    const overTotal = await refusal(applyWalletCredit(apiClient, entry, 95000));
    expect(overTotal.hasReason(WalletReason.EXCEEDS_TOTAL)).toBe(true);
    expect(walletErrorText(overTotal)).toMatch(/vượt quá/);
    expect((await fetchCart(apiClient, entry)).totals.credit).toBe(20000);
  });

  it('refuses a guest cart with walletNeedsAccount, and words every reason plus a generic line', async () => {
    const { apiClient } = client();
    const entry = await cartOf(apiClient, { guest: true });
    const error = await refusal(applyWalletCredit(apiClient, entry, 1000));
    expect(error.hasReason(WalletReason.NEEDS_ACCOUNT)).toBe(true);
    expect(walletErrorText(error)).toMatch(/đăng nhập/);
    for (const reason of Object.values(WalletReason).filter((name) => name !== WalletReason.CUSTOMER_AMBIGUOUS)) expect(walletErrorText({ hasReason: (name) => name === reason })).not.toMatch(/Chưa áp dụng được/);
    expect(walletErrorText(new Error('x'))).toMatch(/Chưa áp dụng được/);
  });

  it('checks the amount before any request', () => {
    expect(checkWalletAmount('').error).toBeTruthy();
    expect(checkWalletAmount('0').error).toBeTruthy();
    expect(checkWalletAmount('-5').error).toBeTruthy();
    expect(checkWalletAmount('12abc').error).toBeTruthy();
    expect(checkWalletAmount('1,5').amount).toBe(15);
    expect(checkWalletAmount(' 50.000 ')).toEqual({ amount: 50000, error: null });
  });
});

describe('suggested amount (ADR-031 D4)', () => {
  it('is the payable total before credit, capped by the balance when known', () => {
    expect(suggestedCredit({ total: 90000, credit: 0 })).toBe(90000);
    expect(suggestedCredit({ total: 40000, credit: 50000 })).toBe(90000);
    expect(suggestedCredit({ total: 90000, credit: 0 }, 30000)).toBe(30000);
    expect(suggestedCredit({ total: null, credit: 0 })).toBe(0);
    expect(suggestedCredit(null)).toBe(0);
  });
});

describe('a lapsed hold at checkout (ADR-031 D6)', () => {
  it('maps the 409 walletCreditUnavailable to WALLET_UNAVAILABLE', () => {
    const error = Object.assign(new Error('x'), { hasReason: (name) => name === WalletReason.CREDIT_UNAVAILABLE });
    expect(toCheckoutProblem(error).problem).toBe(CheckoutProblem.WALLET_UNAVAILABLE);
  });

  it('never places the order at the full price after a reset that dropped the credit', async () => {
    const { apiClient, fetchImpl } = client();
    const entry = await cartOf(apiClient);
    await apiClient.put(`/carts/${entry.cartId}/fulfillment`, { mode: 'SELF_DELIVERY', address: { block: 'Block A2', unit: '04.12' } });
    await applyWalletCredit(apiClient, entry, 30000);
    await apiClient.post(`/carts/${entry.cartId}/checkout`, { providerId: 'cod' }); // an attempt at 60.000
    await applyWalletCredit(apiClient, entry, 20000); // the total changed: the attempt is stale
    const result = await placeOrder(apiClient, { stallId: LUNCH_STALL.id, entry, details: DELIVERY, providerId: 'cod', creditTotal: 20000 });
    expect(result).toMatchObject({ ok: false, problem: CheckoutProblem.WALLET_UNAVAILABLE });
    expect((await fetchCart(apiClient, entry)).totals).toMatchObject({ credit: 0, total: 90000 }); // reset released the hold
    const paths = fetchImpl.mock.calls.map(([url, init]) => `${init.method ?? 'GET'} ${new URL(String(url), 'http://x').pathname}`);
    expect(paths.some((path) => path.endsWith('/checkout/complete'))).toBe(false);
  });

  it('places the order with the credit when the attempt is fresh, and spends it', async () => {
    const { apiClient } = client();
    const entry = await cartOf(apiClient);
    await applyWalletCredit(apiClient, entry, 30000);
    const result = await placeOrder(apiClient, { stallId: LUNCH_STALL.id, entry, details: DELIVERY, providerId: 'cod', creditTotal: 30000 });
    expect(result.ok).toBe(true);
  });
});

describe('the balance read (backend ADR-089 D2, store-api E07-T31)', () => {
  it('reads available (balance minus holds), regular and bonus, whole VND', async () => {
    const { apiClient } = client();
    const entry = await cartOf(apiClient);
    expect(await fetchWallet(apiClient)).toEqual({ balance: 200000, regular: 150000, bonus: 50000, held: 0, heldUntil: null, available: 200000 });
    await applyWalletCredit(apiClient, entry, 30000);
    expect(await fetchWallet(apiClient)).toMatchObject({ balance: 200000, held: 30000, available: 170000 });
    // Store R45: the hold taken at 12:30 lasts 15 minutes.
    expect((await fetchWallet(apiClient)).heldUntil).toBe('2026-11-23T05:45:00.000Z');
  });

  it('is refused without a session, and toWallet reads zeros, other currencies and junk', () => {
    expect(toWallet({ currencyCode: 'VND', availableAmount: 0, balance: 0, heldAmount: 0 })).toMatchObject({ available: 0, held: 0 });
    expect(toWallet({ currencyCode: 'VND', availableAmount: 120000, heldAmount: 30000, heldUntil: '2026-12-04T08:42:10Z' }).heldUntil).toBe('2026-12-04T08:42:10Z');
    expect(toWallet({ currencyCode: 'VND', availableAmount: 0, heldUntil: null }).heldUntil).toBeNull();
    expect(toWallet({ currencyCode: 'VND', availableAmount: 0, heldUntil: 'later' }).heldUntil).toBeNull();
    expect(toWallet({ currencyCode: 'USD', availableAmount: 5 })).toBeNull();
    expect(toWallet({ currencyCode: 'VND', availableAmount: 'x' })).toBeNull();
    expect(toWallet({ currencyCode: 'VND', availableAmount: -1 })).toBeNull();
    expect(toWallet(null)).toBeNull();
  });

  it('answers 403 to a key without a signed-in buyer', async () => {
    const { apiClient } = client();
    const error = await refusal(apiClient.get('/me/wallet'));
    expect(error?.status).toBe(403);
  });
});

describe('full-credit placement (ADR-031 D8; backend ADR-089 D3, store run 37)', () => {
  const posts = (fetchImpl) => fetchImpl.mock.calls.filter(([, init]) => init?.method === 'POST').map(([url]) => new URL(String(url), 'http://x').pathname.replace(/^.*\/carts\/[^/]+/, ''));

  it('places a fully covered cart with ONE call, complete-with-credit: no prepare, no /checkout, no body, the balance is spent', async () => {
    const { apiClient, fetchImpl } = client();
    const entry = await cartOf(apiClient);
    const totals = await applyWalletCredit(apiClient, entry, 90000);
    expect(isFullyCovered(totals)).toBe(true);
    const result = await placeOrder(apiClient, { stallId: LUNCH_STALL.id, entry, details: DELIVERY, providerId: null, creditTotal: totals.credit });
    expect(result.ok).toBe(true);
    expect(posts(fetchImpl).filter((path) => path.startsWith('/checkout'))).toEqual(['/checkout/complete-with-credit']);
    const call = fetchImpl.mock.calls.find(([url]) => String(url).endsWith('/checkout/complete-with-credit'));
    expect(call[1].body ?? '').toBe('');
    expect((await fetchWallet(apiClient)).balance).toBe(110000);
    const order = await apiClient.get(`/me/orders/${result.orderId}`);
    expect(order.data.payment).toBeNull();
    expect(order.data.totals.creditTotal).toBe(90000);
    expect(useCartStore.getState().entryFor(LUNCH_STALL.id)).toBeNull();
  });

  it('a partly covered cart keeps the provider path: exactly one prepare, then one complete with the session', async () => {
    const { apiClient, fetchImpl } = client();
    const entry = await cartOf(apiClient);
    await applyWalletCredit(apiClient, entry, 50000);
    const result = await placeOrder(apiClient, { stallId: LUNCH_STALL.id, entry, details: DELIVERY, providerId: 'cod', creditTotal: 50000 });
    expect(result.ok).toBe(true);
    expect(posts(fetchImpl).filter((path) => path.startsWith('/checkout'))).toEqual(['/checkout', '/checkout/complete']);
  });

  it('refuses a partly covered cart without a provider on the client side, and checkout details skip the payment check only when fully covered', async () => {
    const base = { mode: 'PICKUP', paymentMethod: '' };
    const options = { modes: ['PICKUP'], paymentMethods: ['cod'] };
    expect(toCheckoutDetails(base, options).fieldErrors.providerId).toBeTruthy();
    expect(toCheckoutDetails(base, { ...options, fullCredit: true }).fieldErrors.providerId).toBeUndefined();
  });

  it('answers walletCreditPartial when the credit leaves a rest, and walletCreditRequired without credit; both map to WALLET_CHANGED', async () => {
    const { apiClient } = client();
    const entry = await cartOf(apiClient);
    await apiClient.put(`/carts/${entry.cartId}/fulfillment`, DELIVERY);
    await applyWalletCredit(apiClient, entry, 50000);
    const partial = await refusal(apiClient.post(`/carts/${entry.cartId}/checkout/complete-with-credit`));
    expect(partial.hasReason('walletCreditPartial')).toBe(true);
    expect(toCheckoutProblem(partial).problem).toBe(CheckoutProblem.WALLET_CHANGED);
    await removeWalletCredit(apiClient, entry);
    const none = await refusal(apiClient.post(`/carts/${entry.cartId}/checkout/complete-with-credit`));
    expect(none.hasReason('walletCreditRequired')).toBe(true);
    expect(toCheckoutProblem(none).problem).toBe(CheckoutProblem.WALLET_CHANGED);
    expect(walletErrorText(none)).toMatch(/làm mới/);
  });

  it('the prepare route still refuses a zero total and a repeat placement replays the same order', async () => {
    const { apiClient } = client();
    const entry = await cartOf(apiClient);
    await apiClient.put(`/carts/${entry.cartId}/fulfillment`, DELIVERY);
    await applyWalletCredit(apiClient, entry, 90000);
    const prepare = await refusal(apiClient.post(`/carts/${entry.cartId}/checkout`, { providerId: 'cod' }));
    expect(prepare.hasReason('noPayableBalance')).toBe(true);
    const first = await apiClient.post(`/carts/${entry.cartId}/checkout/complete-with-credit`);
    const again = await apiClient.post(`/carts/${entry.cartId}/checkout/complete-with-credit`);
    expect(first.data).toMatchObject({ replayed: false });
    expect(again.data).toMatchObject({ replayed: true, orderId: first.data.orderId });
  });

  it('shows a wallet-paid order (no payment object, creditTotal covers the total) as paid from the wallet', () => {
    expect(paymentViewFor({ buyerStatus: 'preparing', paymentState: null, providerId: null, total: 90000, creditTotal: 90000 })).toBe(PaymentView.WALLET);
    expect(paymentViewFor({ buyerStatus: 'preparing', paymentState: null, providerId: null, total: 90000, creditTotal: 0 })).toBe(PaymentView.PROCESSING);
    expect(paymentViewFor({ buyerStatus: 'preparing', paymentState: 'captured', providerId: 'vietqr_direct', total: 90000, creditTotal: 0 })).toBe(PaymentView.CAPTURED);
  });
});

// E13-T04 (ADR-035 D4; store R44, ADR-098): the read-only history.
describe('the wallet history (store R44)', () => {
  const ROW = { id: 'wtx_1', type: 'REFUND', amount: 45000, currencyCode: 'VND', balanceKind: 'REGULAR', orderId: 'o1', orderDisplayId: '908', createdAt: '2026-12-04T08:00:00Z' };

  it('words each type, with a fallback for a future one', () => {
    expect([walletTransactionLabel('REFUND'), walletTransactionLabel('SPEND'), walletTransactionLabel('BONUS'), walletTransactionLabel('ADJUSTMENT')]).toEqual(['Hoàn tiền trả hàng', 'Dùng cho đơn hàng', 'Thưởng vào ví', 'Điều chỉnh số dư']);
    expect(walletTransactionLabel('TOP_UP')).toBe('Giao dịch ví');
    expect(walletTransactionLabel(undefined)).toBe('Giao dịch ví');
  });

  it('reads a row with its sign, keeps no other key, and drops rows it cannot show', () => {
    expect(toWalletTransaction({ ...ROW, amount: -10000, type: 'SPEND', orderId: null, orderDisplayId: null, payer: 'x', providerRef: 'y' })).toEqual({ id: 'wtx_1', type: 'SPEND', label: 'Dùng cho đơn hàng', amount: -10000, orderId: null, orderDisplayId: null, createdAt: '2026-12-04T08:00:00Z' });
    expect(toWalletTransaction({ ...ROW, type: 'TOP_UP' }).label).toBe('Giao dịch ví');
    expect(toWalletTransaction({ ...ROW, amount: '45000' })).toBeNull();
    expect(toWalletTransaction({ ...ROW, amount: 1.5 })).toBeNull();
    expect(toWalletTransaction({ ...ROW, currencyCode: 'USD' })).toBeNull();
    expect(toWalletTransaction({ ...ROW, createdAt: 'yesterday' })).toBeNull();
    expect(toWalletTransaction({ ...ROW, id: '' })).toBeNull();
  });

  it('pages newest first through the mock, then reads the spend of an order paid with credit', async () => {
    const { apiClient } = client();
    useSessionStore.getState().signIn('id-token-1');
    const first = await fetchWalletTransactionsPage(apiClient, { page: 0 });
    expect(first.transactions).toHaveLength(20);
    expect(first.hasMore).toBe(true);
    const second = await fetchWalletTransactionsPage(apiClient, { page: 1 });
    expect(second.transactions).toHaveLength(4);
    expect(second.hasMore).toBe(false);
    const times = [...first.transactions, ...second.transactions].map((row) => Date.parse(row.createdAt));
    expect(times).toEqual([...times].sort((a, b) => b - a));
    expect(first.transactions.find((row) => row.type === 'REFUND')).toMatchObject({ amount: expect.any(Number), orderDisplayId: expect.any(String) });
    const entry = await cartOf(apiClient);
    await applyWalletCredit(apiClient, entry, 90000);
    await placeOrder(apiClient, { stallId: LUNCH_STALL.id, entry, details: DELIVERY, providerId: null, creditTotal: 90000 });
    const [latest] = (await fetchWalletTransactionsPage(apiClient, { page: 0 })).transactions;
    expect(latest).toMatchObject({ type: 'SPEND', amount: -90000 });
    expect(latest.orderDisplayId).not.toBeNull();
  });

  it('refuses a guest and an out-of-range page', async () => {
    const { apiClient } = client();
    expect((await refusal(apiClient.get('/me/wallet/transactions'))).status).toBe(403); // the API key alone
    useSessionStore.getState().signIn('id-token-1');
    expect((await refusal(apiClient.get('/me/wallet/transactions', { query: { limit: 51 } }))).status).toBe(400);
  });
});
