// The sign-in binding for pages (ADR-004 D1, D6). main.jsx passes the OIDC binding and the callback URL it
// took from the address bar; tests pass a fake. Pages read it with useSignIn().
import { createContext, createElement, useContext } from 'react';
import { UNAVAILABLE_SIGN_IN } from '../platform/oidc.js';

const SignInContext = createContext({ binding: UNAVAILABLE_SIGN_IN, callbackUrl: null });

export function SignInProvider({ binding = UNAVAILABLE_SIGN_IN, callbackUrl = null, children }) {
  return createElement(SignInContext.Provider, { value: { binding, callbackUrl } }, children);
}

/**
 * `available`: whether this environment has an issuer. `start(returnTo)` leaves for the provider.
 * `completeCallback()` finishes the redirect that brought the buyer to /auth/callback (once per load).
 */
export function useSignIn() {
  const { binding, callbackUrl } = useContext(SignInContext);
  return {
    available: binding.available,
    iamAccessToken: binding.iamAccessToken === true,
    renewal: binding.renewal ?? null,
    start: (returnTo) => binding.start(returnTo),
    completeCallback: () => (callbackUrl ? binding.complete(callbackUrl) : Promise.reject(new Error('No sign-in response on this page'))),
  };
}
