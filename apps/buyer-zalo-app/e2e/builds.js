import { fileURLToPath } from 'node:url';

// The Mini App builds the browser checks use (global-setup.js builds them all). Each pins the storefront
// key and API base, so local.env never changes what the checks see:
// - the storefront in www/, the directory `zmp deploy` uploads, with a placeholder key (the checks never
//   reach a backend);
// - no key, and a key that is not pk_: both must show only the configuration error (ADR-003 D2);
// - the storefront with the Zalo SDK stand-in, for sign-in (it never goes to www/).
// All but the first go to node_modules/.cache, which git, ESLint, and the dependency check all skip.
const dir = (path) => fileURLToPath(new URL(`../${path}/`, import.meta.url));

export const BUILDS = {
  storefront: { www: dir('www'), key: 'pk_e2e_placeholder' },
  missingKey: { www: dir('node_modules/.cache/e2e-www-missing-key'), key: '', problem: 'missing-key' },
  invalidKey: { www: dir('node_modules/.cache/e2e-www-invalid-key'), key: 'sk_e2e_wrong_variable', problem: 'invalid-key' },
  // Sign-in (ADR-012): zmp-sdk/apis replaced by e2e/zmp-sdk-stand-in.js, which hands out the tokens a test sets.
  zaloStandIn: { www: dir('node_modules/.cache/e2e-www-zalo-stand-in'), key: 'pk_e2e_placeholder', env: { ZMP_SDK_STAND_IN: 'true' } },
};
