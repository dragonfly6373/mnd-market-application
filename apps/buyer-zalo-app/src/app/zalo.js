// The Zalo binding for pages and the shell (sign-in, ADR-012; the QR save, ADR-007 D4). main.jsx uses the real zmp-sdk binding; tests
// pass a fake through <App zalo={…}>. Read it with useZalo().
import { createContext, createElement, useContext } from 'react';
import { zaloBinding } from '../platform/zalo.js';

const ZaloContext = createContext(zaloBinding);

export function ZaloProvider({ binding = zaloBinding, children }) {
  return createElement(ZaloContext.Provider, { value: binding }, children);
}

/** `{ getAccessToken, getPhoneToken, saveImage }`: the first two for signInWithZalo() and useZaloSessionRenewal(). */
export const useZalo = () => useContext(ZaloContext);
