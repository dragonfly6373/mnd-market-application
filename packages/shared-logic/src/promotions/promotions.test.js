import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createStorefrontApiClient } from '../api/storefront-api.js';
import { addToStallCart, fetchCart, setLineQuantity } from '../carts/carts.js';
import { CheckoutProblem, placeOrder } from '../checkout/checkout.js';
import { MOCK_PROMOTION_CODES, createStorefrontMockFetch } from '../mocks/index.js';
import { MOCK_REWARD_CODE } from '../mocks/surveys.mock.js';
import { useCartStore } from '../stores/cart-store.js';
import { useSessionStore } from '../stores/session-store.js';
import {
  PROMOTION_CODE_MAX_LENGTH,
  PromotionReason,
  SURVEY_REWARD_BOUND_COPY,
  SURVEY_REWARD_NEEDS_ACCOUNT_COPY,
  applyPromotionCode,
  checkPromotionCode,
  promotionErrorText,
  promotionState,
  promotionReasonText,
  removePromotionCode,
  usePromotionStore,
} from './promotions.js';

// ADR-021 against the cart mock of backend ADR-081 (promotion-code routes) and ADR-079 (counting), 12:30.
const LUNCH = new Date('2026-11-23T12:30:00+07:00');
const CLUSTER = { id: 'cl_mock_ehome3', salesChannelId: 'sc_mock_ehome3', regionId: 'reg_mock_vn' };
const LUNCH_STALL = { id: 'stl_mock_lunch', storeId: 'st_mock_lunch', name: 'Cơm Nhà Lan' };
const DELIVERY = { mode: 'SELF_DELIVERY', address: { block: 'Block A2', unit: '04.12' }, note: '' };

function client() {
  const fetchImpl = vi.fn(createStorefrontMockFetch({ now: () => LUNCH }));
  const calls = () => fetchImpl.mock.calls.map(([url, init]) => `${init.method ?? 'GET'} ${new URL(String(url), 'http://x').pathname}`);
  const headers = (index) => fetchImpl.mock.calls[index][1].headers;
  return { apiClient: createStorefrontApiClient({ publishableKey: 'pk_test_storefront', fetchImpl }), calls, headers };
}

/** A guest cart of 2 x 45.000 = 90.000 (var_mock_07_1). */
async function guestCart(apiClient, quantity = 2) {
  await addToStallCart(apiClient, { stall: LUNCH_STALL, cluster: CLUSTER, variantId: 'var_mock_07_1', quantity });
  return useCartStore.getState().entryFor(LUNCH_STALL.id);
}

async function signedInCart(apiClient) {
  useSessionStore.getState().signIn('id-token-1');
  useSessionStore.getState().setCustomerId('cus_1');
  return guestCart(apiClient);
}

const refusal = async (promise) => promise.then(() => null, (error) => error);

beforeEach(() => {
  useCartStore.setState(useCartStore.getInitialState(), true);
  useSessionStore.setState(useSessionStore.getInitialState(), true);
  usePromotionStore.getState().reset();
});

describe('applying and removing a code (backend ADR-081 D1)', () => {
  it('sends the code with the guest token, and returns the discount and the new totals from the answer', async () => {
    const { apiClient, calls, headers } = client();
    const entry = await guestCart(apiClient);
    const answer = await applyPromotionCode(apiClient, entry, 'GIAM10');
    expect(answer).toEqual({ code: 'GIAM10', applied: true, totals: expect.objectContaining({ subtotal: 90000, discount: 9000, total: 81000 }) });
    expect(calls().at(-1)).toBe('PUT /api/carts/cart_mock_1/promotion-code');
    expect(headers(calls().length - 1).get('X-Cart-Token')).toBe(entry.guestToken);
    // The cart read carries the stored code (backend ADR-081 D6).
    const read = await fetchCart(apiClient, entry);
    expect(read.totals).toMatchObject({ discount: 9000, total: 81000 });
    expect(read.promotion).toEqual({ code: 'GIAM10', applied: true, reason: null });
  });

  it('replaces the earlier code, and removing it brings the totals back', async () => {
    const { apiClient } = client();
    const entry = await guestCart(apiClient);
    await applyPromotionCode(apiClient, entry, 'GIAM10');
    expect((await applyPromotionCode(apiClient, entry, MOCK_REWARD_CODE)).code).toBe(MOCK_REWARD_CODE);
    expect(await removePromotionCode(apiClient, entry)).toEqual({ code: null, applied: false, totals: expect.objectContaining({ discount: 0, total: 90000 }) });
  });

  it('keeps the earlier code when a new one is refused', async () => {
    const { apiClient } = client();
    const entry = await guestCart(apiClient);
    await applyPromotionCode(apiClient, entry, 'GIAM10');
    expect(await refusal(applyPromotionCode(apiClient, entry, 'HETLUOT'))).toBeTruthy();
    expect((await fetchCart(apiClient, entry)).totals.discount).toBe(9000);
  });
});

describe('refusals in Vietnamese (backend ADR-081 refusal table)', () => {
  const CASES = [
    ['KHONGCO', PromotionReason.NOT_FOUND, 'Mã giảm giá không đúng'],
    ['HETLUOT', PromotionReason.USAGE_LIMIT_REACHED, 'đã được dùng hết lượt'],
    ['HETHAN', PromotionReason.NOT_ACTIVE, 'hết hạn'],
    ['HETNGANSACH', PromotionReason.BUDGET_REACHED, 'hết ngân sách'],
    ['KHONGAPDUNG', PromotionReason.NOT_APPLICABLE, 'không áp dụng cho giỏ hàng'],
    ['UUDAI', PromotionReason.BETTER_DISCOUNT, 'ưu đãi tốt hơn'],
  ];
  it.each(CASES)('%s → %s', async (code, reason, copy) => {
    const { apiClient } = client();
    const entry = await guestCart(apiClient);
    const error = await refusal(applyPromotionCode(apiClient, entry, code));
    expect(error.hasReason(reason)).toBe(true);
    expect(promotionErrorText(error)).toContain(copy);
  });

  it('checks a blank or over-long code before any request, and keeps a generic line for a 400 without a reason or an unknown reason', async () => {
    expect(checkPromotionCode('   ')).toEqual({ code: null, error: 'Nhập mã giảm giá.' });
    expect(checkPromotionCode('x'.repeat(PROMOTION_CODE_MAX_LENGTH + 1)).error).toBe('Mã giảm giá tối đa 64 ký tự.');
    expect(checkPromotionCode('  GIAM10 ')).toEqual({ code: 'GIAM10', error: null });
    const { apiClient } = client();
    const entry = await guestCart(apiClient);
    const plain = await refusal(applyPromotionCode(apiClient, entry, 'x'.repeat(65)));
    expect(plain.errors[0].reason).toBeUndefined();
    const generic = 'Chưa áp dụng được mã giảm giá. Vui lòng thử lại.';
    expect(promotionErrorText(plain)).toBe(generic);
    expect(promotionErrorText({ hasReason: () => false })).toBe(generic);
    expect(promotionErrorText(null)).toBe(generic);
  });

  it('has Vietnamese copy for the survey reward binding refusals (placement only, backend E05-T13)', () => {
    const refused = (reason) => ({ hasReason: (name) => name === reason });
    expect(promotionErrorText(refused(PromotionReason.SURVEY_REWARD_BOUND))).toBe(SURVEY_REWARD_BOUND_COPY);
    expect(promotionErrorText(refused(PromotionReason.SURVEY_REWARD_NEEDS_ACCOUNT))).toBe(SURVEY_REWARD_NEEDS_ACCOUNT_COPY);
    expect(promotionReasonText('surveyRewardNeedsAccount')).toContain('đăng nhập');
  });

  it('knows every refusal the mock offers', () => {
    expect(Object.values(MOCK_PROMOTION_CODES).map((c) => c.refusal).filter(Boolean).sort()).toEqual(
      [PromotionReason.USAGE_LIMIT_REACHED, PromotionReason.NOT_ACTIVE, PromotionReason.BUDGET_REACHED, PromotionReason.NOT_APPLICABLE, PromotionReason.BETTER_DISCOUNT].sort(),
    );
  });
});

describe('a code that stops applying (backend: re-checked at every recalculation)', () => {
  it('shows the state as dropped once the read has no discount, and PUT again gives the reason', async () => {
    const { apiClient } = client();
    const entry = await guestCart(apiClient);
    await applyPromotionCode(apiClient, entry, 'GIAM10');
    expect(promotionState(await fetchCart(apiClient, entry))).toBe('applied');
    const [line] = (await fetchCart(apiClient, entry)).items;
    await setLineQuantity(apiClient, entry, line.id, 1);
    const read = await fetchCart(apiClient, entry);
    expect(read.totals).toMatchObject({ discount: 0, total: 45000 });
    // The code stays on the cart with its reason (backend ADR-081 D6), until it is removed.
    expect(read.promotion).toEqual({ code: 'GIAM10', applied: false, reason: PromotionReason.NOT_APPLICABLE });
    expect(promotionState(read)).toBe('dropped');
    expect(promotionReasonText(read.promotion.reason)).toContain('không áp dụng cho giỏ hàng');
    await removePromotionCode(apiClient, entry);
    const removed = await fetchCart(apiClient, entry);
    expect(removed.promotion).toBeNull();
    expect(promotionState(removed)).toBe('none');
  });
});

describe('counting at checkout (backend ADR-079)', () => {
  it('a code taken first refuses completion with promotionUsageLimitReached, keeps the cart open, and the next read has no discount', async () => {
    const { apiClient, calls } = client();
    const entry = await signedInCart(apiClient);
    await applyPromotionCode(apiClient, entry, 'DUALUOT');
    expect((await fetchCart(apiClient, entry)).totals.discount).toBe(9000);
    const result = await placeOrder(apiClient, { stallId: LUNCH_STALL.id, entry, details: DELIVERY, providerId: 'cod' });
    expect(result).toMatchObject({ ok: false, problem: CheckoutProblem.PROMOTION_USAGE_LIMIT });
    expect(calls().at(-1)).toBe('POST /api/carts/cart_mock_1/recalculate');
    // The cart stays open and is still ours; the spent code is forgotten.
    expect(useCartStore.getState().entryFor(LUNCH_STALL.id)).toEqual(entry);
    expect((await fetchCart(apiClient, entry)).totals).toMatchObject({ discount: 0, total: 90000 });
    // Placing the order again without the discount works.
    expect(await placeOrder(apiClient, { stallId: LUNCH_STALL.id, entry, details: DELIVERY, providerId: 'cod' })).toMatchObject({ ok: true });
  });

  it('a reward code is single-use: after one order, another cart gets promotionUsageLimitReached', async () => {
    const { apiClient } = client();
    const entry = await signedInCart(apiClient);
    await applyPromotionCode(apiClient, entry, MOCK_REWARD_CODE);
    expect(await placeOrder(apiClient, { stallId: LUNCH_STALL.id, entry, details: DELIVERY, providerId: 'cod' })).toMatchObject({ ok: true });
    const next = await guestCart(apiClient);
    const error = await refusal(applyPromotionCode(apiClient, next, MOCK_REWARD_CODE));
    expect(error.hasReason(PromotionReason.USAGE_LIMIT_REACHED)).toBe(true);
  });
});
