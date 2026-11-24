import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { initSharedLogic } from '../index.js';
import { setStorageBackend } from '../storage.js';
import { CART_STORAGE_KEY, needsStallSwitchConfirmation, useCartStore } from './cart-store.js';
import { CLUSTER_STORAGE_KEY, CLUSTER_STORAGE_VERSION, useClusterStore } from './cluster-store.js';
import { SessionStatus, getAccessToken, useSessionStore } from './session-store.js';

const PK = 'pk_3f2c9a1e-0000-4000-8000-000000000000_cHVibGlzaGFibGU';
const EHOME = { id: 'cl_ehome3', name: 'Chợ Ehome3 (Bình Tân)', salesChannelId: 'sc_ehome3', regionId: 'reg_vn' };

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

const saved = (state, version = 1) => JSON.stringify({ state, version });
const savedCluster = (state, version = CLUSTER_STORAGE_VERSION) => saved(state, version);
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  useClusterStore.setState(useClusterStore.getInitialState(), true);
  useCartStore.setState(useCartStore.getInitialState(), true);
  useSessionStore.setState(useSessionStore.getInitialState(), true);
});

afterEach(() => setStorageBackend(null));

describe('useClusterStore', () => {
  it('selects a valid cluster, keeping only id, name, salesChannelId, and regionId (no key)', () => {
    useClusterStore.getState().selectCluster({ ...EHOME, publishableKey: PK, extra: 'dropped' });
    expect(useClusterStore.getState().cluster).toEqual(EHOME);
  });

  it('refuses a cluster without a salesChannelId or a regionId', () => {
    const { selectCluster } = useClusterStore.getState();
    const { salesChannelId, regionId, ...rest } = EHOME;
    expect(() => selectCluster({ ...rest, regionId })).toThrow(TypeError);
    expect(() => selectCluster({ ...rest, salesChannelId })).toThrow(TypeError);
    expect(() => selectCluster({ ...EHOME, salesChannelId: '  ' })).toThrow(TypeError);
    // The version 1 shape: a key instead of the channel and region.
    expect(() => selectCluster({ id: 'cl_1', name: 'Chợ', publishableKey: PK })).toThrow(TypeError);
    expect(useClusterStore.getState().cluster).toBeNull();
  });

  it('clears the selection', () => {
    useClusterStore.getState().selectCluster(EHOME);
    useClusterStore.getState().clearCluster();
    expect(useClusterStore.getState().cluster).toBeNull();
  });
});

describe('useCartStore', () => {
  it('records a cart per stall and makes that stall current', () => {
    const cart = useCartStore.getState();
    cart.setCart('stl_a', 'cart_1');
    cart.setCart('stl_b', 'cart_2');
    expect(useCartStore.getState()).toMatchObject({
      cartsByStall: { stl_a: { cartId: 'cart_1', guestToken: null }, stl_b: { cartId: 'cart_2', guestToken: null } },
      currentStallId: 'stl_b',
    });
    expect(useCartStore.getState().cartIdFor('stl_a')).toBe('cart_1');
    expect(useCartStore.getState().cartIdFor('stl_x')).toBeNull();
  });

  it('startNewCart drops the current stall pointer and keeps the target stall pointer', () => {
    const cart = useCartStore.getState();
    cart.setCart('stl_b', 'cart_2');
    cart.setCart('stl_a', 'cart_1');
    useCartStore.getState().startNewCart('stl_b');
    expect(useCartStore.getState()).toMatchObject({ cartsByStall: { stl_b: { cartId: 'cart_2', guestToken: null } }, currentStallId: 'stl_b' });
  });

  it('forgetCart removes the pointer and clears the current stall when it was current', () => {
    useCartStore.getState().setCart('stl_a', 'cart_1');
    useCartStore.getState().forgetCart('stl_a');
    expect(useCartStore.getState()).toMatchObject({ cartsByStall: {}, currentStallId: null });
  });

  it('keeps a guest cart token with its cart, drops it after a claim, and forgets it with "start a new cart" (ADR-005 D2)', () => {
    const cart = useCartStore.getState();
    cart.setCart('stl_a', 'cart_g', 'tok_guest_a');
    expect(useCartStore.getState().entryFor('stl_a')).toEqual({ cartId: 'cart_g', guestToken: 'tok_guest_a' });
    useCartStore.getState().markClaimed('stl_a', 'cart_merged');
    expect(useCartStore.getState().entryFor('stl_a')).toEqual({ cartId: 'cart_merged', guestToken: null });
    useCartStore.getState().markClaimed('stl_none', 'cart_x');
    expect(useCartStore.getState().entryFor('stl_none')).toBeNull();
    useCartStore.getState().setCart('stl_a', 'cart_g2', 'tok_guest_a2');
    useCartStore.getState().startNewCart('stl_b');
    expect(useCartStore.getState()).toMatchObject({ cartsByStall: {}, currentStallId: 'stl_b' });
    expect(() => useCartStore.getState().setCart('stl_a', 'cart_1', '')).toThrow(TypeError);
  });

  it('rejects empty IDs', () => {
    expect(() => useCartStore.getState().setCart('', 'cart_1')).toThrow(TypeError);
    expect(() => useCartStore.getState().setCart('stl_a', null)).toThrow(TypeError);
  });
});

describe('needsStallSwitchConfirmation (ADR-001 D6)', () => {
  it.each([
    [{ currentStallId: 'stl_a', targetStallId: 'stl_b', currentLineCount: 2 }, true],
    [{ currentStallId: 'stl_a', targetStallId: 'stl_b', currentLineCount: 0 }, false],
    [{ currentStallId: 'stl_a', targetStallId: 'stl_a', currentLineCount: 2 }, false],
    [{ currentStallId: null, targetStallId: 'stl_b', currentLineCount: 2 }, false],
  ])('%o → %s', (input, expected) => {
    expect(needsStallSwitchConfirmation(input)).toBe(expected);
  });
});

describe('useSessionStore', () => {
  it('signs in and out, in memory only', () => {
    useSessionStore.getState().signIn('jwt-1');
    expect(useSessionStore.getState()).toMatchObject({ accessToken: 'jwt-1', status: SessionStatus.SIGNED_IN });
    expect(getAccessToken()).toBe('jwt-1');
    useSessionStore.getState().signOut();
    expect(useSessionStore.getState()).toMatchObject({ accessToken: null, status: SessionStatus.ANONYMOUS });
    expect(useSessionStore.persist).toBeUndefined();
  });

  it('expires only when the 401 was for the current token', () => {
    useSessionStore.getState().signIn('jwt-2');
    useSessionStore.getState().expireSession('jwt-1');
    expect(getAccessToken()).toBe('jwt-2');
    useSessionStore.getState().expireSession('jwt-2');
    expect(useSessionStore.getState()).toMatchObject({ accessToken: null, status: SessionStatus.EXPIRED });
  });
});

describe('persistence', () => {
  it('loads the saved cluster and cart pointers on init', async () => {
    const storage = memoryStorage({
      [CLUSTER_STORAGE_KEY]: savedCluster({ cluster: EHOME }),
      [CART_STORAGE_KEY]: saved({ cartsByStall: { stl_a: { cartId: 'cart_1', guestToken: 'tok_1' } }, currentStallId: 'stl_a' }, 2),
    });
    await initSharedLogic({ storage });
    expect(useClusterStore.getState().cluster).toEqual(EHOME);
    expect(useCartStore.getState()).toMatchObject({ cartsByStall: { stl_a: { cartId: 'cart_1', guestToken: 'tok_1' } }, currentStallId: 'stl_a' });
  });

  it('writes only IDs, the cluster name, and the guest cart token (ADR-005 D2), never the session token', async () => {
    const storage = memoryStorage();
    await initSharedLogic({ storage });
    useClusterStore.getState().selectCluster(EHOME);
    useCartStore.getState().setCart('stl_a', 'cart_1', 'tok_guest_1');
    useSessionStore.getState().signIn('jwt-secret-session');
    await flush();

    expect(JSON.parse(storage.data.get(CLUSTER_STORAGE_KEY))).toEqual({ state: { cluster: EHOME }, version: 2 });
    expect(JSON.parse(storage.data.get(CART_STORAGE_KEY))).toEqual({
      state: { cartsByStall: { stl_a: { cartId: 'cart_1', guestToken: 'tok_guest_1' } }, currentStallId: 'stl_a' },
      version: 2,
    });
    expect([...storage.data.keys()].sort()).toEqual([CART_STORAGE_KEY, CLUSTER_STORAGE_KEY]);
    expect([...storage.data.values()].join()).not.toContain('jwt-secret-session');
  });

  it.each([
    ['corrupt JSON', { [CLUSTER_STORAGE_KEY]: '{not json', [CART_STORAGE_KEY]: 'nope' }],
    ['another version', { [CLUSTER_STORAGE_KEY]: savedCluster({ cluster: EHOME }, 99), [CART_STORAGE_KEY]: saved({ cartIdByStall: { a: 'b' }, currentStallId: 'a' }, 1) }],
    ['malformed state', {
      [CLUSTER_STORAGE_KEY]: savedCluster({ cluster: { ...EHOME, regionId: 7 } }),
      [CART_STORAGE_KEY]: saved({ cartsByStall: { a: { cartId: 7 }, b: 'x' }, currentStallId: 42 }, 2),
    }],
  ])('falls back to defaults on %s', async (_label, contents) => {
    await initSharedLogic({ storage: memoryStorage(contents) });
    expect(useClusterStore.getState().cluster).toBeNull();
    expect(useCartStore.getState()).toMatchObject({ cartsByStall: {}, currentStallId: null });
  });

  it('drops a version 1 cluster with its key and overwrites it, so the buyer picks again (ADR-003 D2)', async () => {
    const storage = memoryStorage({
      [CLUSTER_STORAGE_KEY]: saved({ cluster: { id: 'cl_ehome3', name: 'Chợ Ehome3', publishableKey: PK } }, 1),
    });
    await initSharedLogic({ storage });
    expect(useClusterStore.getState().cluster).toBeNull();
    // Even a v1 record that also carried the v2 fields is not migrated.
    const both = memoryStorage({ [CLUSTER_STORAGE_KEY]: saved({ cluster: { ...EHOME, publishableKey: PK } }, 1) });
    await initSharedLogic({ storage: both });
    expect(useClusterStore.getState().cluster).toBeNull();
    await flush();
    for (const store of [storage, both]) {
      const raw = store.data.get(CLUSTER_STORAGE_KEY);
      expect(raw).not.toContain(PK);
      expect(JSON.parse(raw)).toEqual({ state: { cluster: null }, version: 2 });
    }
  });

  it('keeps only well-formed cart entries', async () => {
    const storage = memoryStorage({
      [CART_STORAGE_KEY]: saved(
        { cartsByStall: { stl_a: { cartId: 'cart_1', guestToken: 'tok_a' }, stl_b: { cartId: 7 }, stl_c: { cartId: 'cart_3', guestToken: 9 }, '': { cartId: 'cart_x' } }, currentStallId: 'stl_a' },
        2,
      ),
    });
    await initSharedLogic({ storage });
    expect(useCartStore.getState().cartsByStall).toEqual({ stl_a: { cartId: 'cart_1', guestToken: 'tok_a' }, stl_c: { cartId: 'cart_3', guestToken: null } });
  });
});
