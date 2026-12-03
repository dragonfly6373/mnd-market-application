// Mock of cluster listings (backend Local Market SAD §8, §9 phase 1; built by E19-T04, approved
// 2026-11-26) and of the built catalog route `GET /categories?channelId=` (Product SAD §3.3), for
// development without a backend. Items have the built shape (E19-T04, ADR-051 D4, ADR-057 D1); see
// listings/listings.js toListingCard(). Fictional stalls and dishes. The `stallId` filter and the operating
// rule follow backend ADR-051: the cluster-wide list shows only stalls operating at `at` (D3); with
// `stallId`, the stall's whole menu is shown even when it is closed (D2); each item's stall carries
// `operatingNow` (the current moment) and `operatingAt` (the requested `at`) (D4). Like the backend, a `q`
// over 100 characters, an `at` that is not `HH:mm`, or a `limit` outside 1–50 is `400`.
import { toMarketTime } from '../utils/time-slot.js';

/** Categories as the catalog returns them; handles match listings/slot-categories.js. */
export const MOCK_CATEGORIES = Object.freeze([
  { id: 'cat_mock_breakfast', name: 'Ăn sáng', description: '', handle: 'an-sang', parentCategoryId: null, rank: 0 },
  { id: 'cat_mock_coffee', name: 'Cà phê', description: '', handle: 'ca-phe', parentCategoryId: null, rank: 1 },
  { id: 'cat_mock_rice', name: 'Cơm', description: '', handle: 'com', parentCategoryId: null, rank: 2 },
  { id: 'cat_mock_noodles', name: 'Bún, phở', description: '', handle: 'bun-pho', parentCategoryId: null, rank: 3 },
  { id: 'cat_mock_snacks', name: 'Ăn vặt', description: '', handle: 'an-vat', parentCategoryId: null, rank: 4 },
  { id: 'cat_mock_late_night', name: 'Ăn khuya', description: '', handle: 'an-dem', parentCategoryId: null, rank: 5 },
]);

/** Fictional stalls, shared with stalls.mock.js. `block` and `unit` are the public location label. */
export const MOCK_STALLS = Object.freeze([
  { id: 'stl_mock_morning', storeId: 'st_mock_morning', clusterId: 'cl_mock_ehome3', name: 'Bếp Cô Ba', block: 'Block A', unit: 'Kiot 01', opens: '05:30', closes: '10:30', modes: ['PICKUP', 'SELF_DELIVERY'], dineIn: { available: true, seats: 12 }, deliveryNote: 'Giao tận cửa căn hộ trong 20 phút.' },
  { id: 'stl_mock_lunch', storeId: 'st_mock_lunch', clusterId: 'cl_mock_ehome3', name: 'Cơm Nhà Lan', block: 'Block B', unit: 'Kiot 03', opens: '10:00', closes: '14:00', modes: ['SELF_DELIVERY'], dineIn: { available: false, seats: null }, deliveryNote: 'Giao đến sảnh block, nhận đơn từ 2 phần.' },
  { id: 'stl_mock_evening', storeId: 'st_mock_evening', clusterId: 'cl_mock_ehome3', name: 'Ăn Vặt Bé Na', block: 'Block A', unit: 'Kiot 07', opens: '14:00', closes: '23:30', modes: ['PICKUP'], zaloUserId: 'zl_mock_8841027', dineIn: { available: true, seats: null }, deliveryNote: 'Ghi chú đã lưu khi còn tự giao.' },
  { id: 'stl_mock_dessert', storeId: 'st_mock_dessert', clusterId: 'cl_mock_ehome3', name: 'Chè Cô Tư', block: 'Block C', unit: 'Kiot 02', opens: '15:00', closes: '22:00', modes: ['PICKUP', 'SELF_DELIVERY'] },
  { id: 'stl_mock_sunview', storeId: 'st_mock_sunview', clusterId: 'cl_mock_sunview', name: 'Phở Đêm Tâm', block: 'Tháp S2', unit: 'Kiot 12', opens: '17:00', closes: '23:30', modes: ['PICKUP', 'SELF_DELIVERY'] },
]);
const STALLS = MOCK_STALLS;

const PRODUCTS = [
  ['p_mock_01', 'stl_mock_morning', 'Bánh mì ốp la', 25000, 'cat_mock_breakfast'],
  ['p_mock_02', 'stl_mock_morning', 'Xôi gà xé', 30000, 'cat_mock_breakfast'],
  ['p_mock_03', 'stl_mock_morning', 'Cà phê sữa đá', 20000, 'cat_mock_coffee'],
  ['p_mock_04', 'stl_mock_morning', 'Bạc xỉu', 22000, 'cat_mock_coffee'],
  ['p_mock_05', 'stl_mock_morning', 'Bún riêu cua', 40000, 'cat_mock_noodles'],
  ['p_mock_06', 'stl_mock_lunch', 'Cơm tấm sườn bì chả', 45000, 'cat_mock_rice'],
  ['p_mock_07', 'stl_mock_lunch', 'Cơm gà xối mỡ', 45000, 'cat_mock_rice'],
  ['p_mock_08', 'stl_mock_lunch', 'Cơm chiên dương châu', 40000, 'cat_mock_rice'],
  ['p_mock_09', 'stl_mock_lunch', 'Canh chua cá lóc', 50000, 'cat_mock_rice'],
  ['p_mock_10', 'stl_mock_lunch', 'Phở bò tái', 50000, 'cat_mock_noodles'],
  ['p_mock_11', 'stl_mock_evening', 'Bánh tráng trộn', 20000, 'cat_mock_snacks'],
  ['p_mock_12', 'stl_mock_evening', 'Gỏi cuốn tôm thịt', 30000, 'cat_mock_snacks'],
  ['p_mock_13', 'stl_mock_evening', 'Bột chiên trứng', 30000, 'cat_mock_snacks'],
  ['p_mock_14', 'stl_mock_evening', 'Chè khúc bạch', 25000, 'cat_mock_snacks'],
  ['p_mock_15', 'stl_mock_evening', 'Trà tắc', 15000, 'cat_mock_snacks'],
  ['p_mock_16', 'stl_mock_evening', 'Ốc len xào dừa', 60000, 'cat_mock_late_night'],
  ['p_mock_17', 'stl_mock_evening', 'Cháo lòng', 35000, 'cat_mock_late_night'],
  ['p_mock_18', 'stl_mock_evening', 'Mì xào bò', 45000, 'cat_mock_late_night'],
  ['p_mock_19', 'stl_mock_evening', 'Hủ tiếu gõ', 30000, 'cat_mock_late_night'],
  ['p_mock_20', 'stl_mock_evening', 'Bánh flan', 12000, 'cat_mock_snacks'],
  ['p_mock_21', 'stl_mock_evening', 'Sữa chua nếp cẩm', 18000, 'cat_mock_snacks'],
  ['p_mock_22', 'stl_mock_evening', 'Khoai lang kén', 20000, 'cat_mock_snacks'],
  ['p_mock_23', 'stl_mock_sunview', 'Phở gà', 45000, 'cat_mock_noodles'],
  ['p_mock_24', 'stl_mock_sunview', 'Bún bò Huế', 50000, 'cat_mock_noodles'],
  // A second afternoon and evening stall, so a cluster-wide list can pass one page (20) while only open
  // stalls are listed (ADR-051 D3).
  ['p_mock_25', 'stl_mock_dessert', 'Chè thái', 25000, 'cat_mock_snacks'],
  ['p_mock_26', 'stl_mock_dessert', 'Chè bưởi', 25000, 'cat_mock_snacks'],
  ['p_mock_27', 'stl_mock_dessert', 'Sương sáo hạt é', 15000, 'cat_mock_snacks'],
  ['p_mock_28', 'stl_mock_dessert', 'Tàu hũ nước đường', 15000, 'cat_mock_snacks'],
  ['p_mock_29', 'stl_mock_dessert', 'Chè đậu xanh', 20000, 'cat_mock_snacks'],
  ['p_mock_30', 'stl_mock_dessert', 'Rau câu dừa', 20000, 'cat_mock_snacks'],
  ['p_mock_31', 'stl_mock_dessert', 'Sữa đậu nành', 12000, 'cat_mock_snacks'],
  ['p_mock_32', 'stl_mock_dessert', 'Chè khoai môn', 22000, 'cat_mock_snacks'],
  ['p_mock_33', 'stl_mock_dessert', 'Chè sầu riêng', 30000, 'cat_mock_snacks'],
  ['p_mock_34', 'stl_mock_dessert', 'Sữa chua trái cây', 25000, 'cat_mock_snacks'],
].map(([productId, stallId, title, amount, categoryId], index) => ({ productId, stallId, title, amount, categoryId, createdOrder: index }));

// Backend ADR-057 (R11, ADR-005 D4): each product's orderable variants. Most have one; two offer a choice. Every
// variant title is non-blank (backend ADR-067 D4): a product's only variant repeats the product title here, as a
// merchant may type it.
const EXTRA_VARIANTS = {
  p_mock_03: [['Ly nhỏ', 20000], ['Ly lớn', 25000]],
  p_mock_06: [['Phần thường', 45000], ['Phần đặc biệt', 55000]],
};
for (const product of PRODUCTS) {
  const choices = EXTRA_VARIANTS[product.productId] ?? [[product.title, product.amount]];
  product.variants = choices.map(([title, amount], i) => ({ id: `var_${product.productId.slice(2)}_${i + 1}`, title, price: { amount, currencyCode: 'VND' } }));
}

// The one bookable product (ADR-019): sold by `stl_mock_lunch` and listed ONLY when a stall page asks (`stallId`), so the
// cluster-wide discovery counts of the other tests stay as they were. Its variant ID is MOCK_BOOKING_VARIANT's; the
// storefront learns that it is bookable from the R35 lookup (booking.mock.js), never from this item.
/** The catalog products of the mock, read by the search mock (ADR-030). */
export const MOCK_PRODUCTS = PRODUCTS;
const BOOKABLE_PRODUCT = { productId: 'p_mock_court', stallId: 'stl_mock_lunch', title: 'Sân cầu lông', amount: 150000, categoryId: 'cat_mock_rice', createdOrder: -1, variants: [{ id: 'var_mock_court_hour', title: '1 giờ', price: { amount: 150000, currencyCode: 'VND' } }] };

/** Every mock variant by ID, for the provisional cart mock: `{ variantId, productId, stallId, title, variantTitle, amount }`. */
export const MOCK_VARIANTS = new Map(
  PRODUCTS.flatMap((p) => p.variants.map((v) => [v.id, { variantId: v.id, productId: p.productId, stallId: p.stallId, title: p.title, variantTitle: v.title, amount: v.price.amount }])),
);

const envelope = (data, meta = null) => ({ data, meta, errors: [] });
const failure = (status, code, message) => ({ status, body: { data: null, meta: null, errors: [{ code, message }] } });
const withKey = (handler) => (request) =>
  /^pk_\S+$/.test(request.headers.get('X-API-Key') ?? '') ? handler(request) : failure(401, 'UNAUTHORIZED', 'A publishable key is required');

/** Case- and accent-folded text, `đ` → `d` (Local Market SAD §9 phase 1). */
export const fold = (value) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

const minutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
export function isOpen(stall, at) {
  const now = minutes(at);
  const [open, close] = [minutes(stall.opens), minutes(stall.closes)];
  return open <= close ? now >= open && now < close : now >= open || now < close;
}

const AT = /^([01]\d|2[0-3]):[0-5]\d$/;
const FULFILLMENT = ['ALL', 'SELF_DELIVERY', 'PICKUP'];

/**
 * @param {{ clusters?: readonly object[], categories?: readonly object[] }} [options] clusters give each
 *   cluster's channel, for `/categories?channelId=`
 */
export function listingRoutes({ clusters = [], categories = MOCK_CATEGORIES, now = () => new Date() } = {}) {
  return {
    'GET /local-market/clusters/:clusterId/listings': withKey(({ params, query }) => {
      const at = query.get('at') ?? '12:00';
      const fulfillment = query.get('fulfillment') ?? 'ALL';
      const page = Number(query.get('page') ?? 0);
      const limit = Number(query.get('limit') ?? 20);
      const rawQ = query.get('q') ?? '';
      if (!AT.test(at) || !FULFILLMENT.includes(fulfillment) || !Number.isInteger(page) || page < 0 || !Number.isInteger(limit) || limit < 1 || limit > 50 || rawQ.length > 100) {
        return failure(400, 'VALIDATION', 'Invalid listing query');
      }
      if (clusters.length && !clusters.some((c) => c.id === params.clusterId)) return failure(404, 'NOT_FOUND', 'Cluster not found');
      const q = fold(rawQ.trim());
      const categoryId = query.get('categoryId');
      const stallId = query.get('stallId');
      const stalls = new Map(STALLS.filter((s) => s.clusterId === params.clusterId && (!stallId || s.id === stallId)).map((s) => [s.id, s]));
      const matching = (stallId ? [...PRODUCTS, BOOKABLE_PRODUCT] : PRODUCTS).filter((p) => stalls.has(p.stallId))
        .filter((p) => !categoryId || p.categoryId === categoryId)
        .filter((p) => fulfillment === 'ALL' || stalls.get(p.stallId).modes.includes(fulfillment))
        .filter((p) => !q || fold(p.title).includes(q) || fold(stalls.get(p.stallId).name).includes(q))
        .map((p) => ({ product: p, stall: stalls.get(p.stallId), openAt: isOpen(stalls.get(p.stallId), at), open: isOpen(stalls.get(p.stallId), toMarketTime(now())) }))
        // ADR-051 D3: without `stallId`, only stalls operating at `at`.
        .filter((m) => stallId || m.openAt)
        // Operating now first, then the newest product (no text score in the mock).
        .sort((a, b) => Number(b.open) - Number(a.open) || b.product.createdOrder - a.product.createdOrder);
      const items = matching.slice(page * limit, page * limit + limit).map(({ product, stall, open, openAt }) => ({
        productId: product.productId,
        title: product.title,
        thumbnail: null,
        price: { amount: product.amount, currencyCode: 'VND' },
        variants: product.variants,
        stall: { id: stall.id, name: stall.name, operatingNow: open, operatingAt: openAt },
        fulfillmentModes: stall.modes,
      }));
      return { body: envelope(items, { total: matching.length, page, limit }) };
    }),
    'GET /categories': withKey(({ query }) => {
      const channelId = query.get('channelId');
      if (!channelId) return failure(400, 'VALIDATION', 'channelId is required');
      const clusterIds = clusters.filter((c) => c.salesChannelId === channelId).map((c) => c.id);
      const used = new Set(PRODUCTS.filter((p) => clusterIds.includes(STALLS.find((s) => s.id === p.stallId)?.clusterId)).map((p) => p.categoryId));
      const visible = categories.filter((c) => used.has(c.id));
      return { body: envelope(visible, { total: visible.length, page: 0, limit: 100 }) };
    }),
  };
}
