// Contact via Zalo (Storefront SAD §8; ADR-003 D6; ADR-001 D9). Presentational: the app decides which piece
// to show and passes the action in. Neither piece receives the stall's Zalo user ID, so it never reaches the DOM.
import { useState } from 'react';
import { Icon } from './Icon.jsx';

/** The web's hint (ADR-003 D6): text only, no button or link. */
export const ZALO_CONTACT_HINT = 'Liên hệ gian hàng qua Zalo trong ứng dụng MND Market trên Zalo';
const OPEN_FAILED = 'Không mở được Zalo. Vui lòng thử lại.';

/** `buyer-web`: the hint that the stall can be reached from the Mini App. */
export function ZaloContactHint() {
  return (
    <p className="zalo-contact__hint">
      <Icon name="message-text-outline" />
      <span>{ZALO_CONTACT_HINT}</span>
    </p>
  );
}

/**
 * `buyer-zalo-app`: "Liên hệ qua Zalo". `onOpen` opens the chat and may reject; a failure is shown, never logged
 * (the error could carry the ID).
 * @param {{ onOpen: () => Promise<void> }} props
 */
export function ZaloContactButton({ onOpen }) {
  const [state, setState] = useState('idle');
  const open = async () => {
    setState('opening');
    try {
      await onOpen();
      setState('idle');
    } catch {
      setState('failed');
    }
  };
  return (
    <div className="zalo-contact">
      <button type="button" className="button button--secondary" onClick={open} disabled={state === 'opening'}>
        <Icon name="message-text-outline" />
        Liên hệ qua Zalo
      </button>
      {state === 'failed' && (
        <p className="zalo-contact__error" role="alert">
          {OPEN_FAILED}
        </p>
      )}
    </div>
  );
}
