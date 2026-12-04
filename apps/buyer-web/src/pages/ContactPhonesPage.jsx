// The buyer's contact phones (Storefront SAD §4 J12; ADR-034 D3): emergency and notification numbers, with the store's limit of two per
// type, one primary, and a verification by the code Zalo sends. Needs the buyer's session; the numbers stay in the query cache only.
import { SessionStatus, useContactPhones, useSessionStore } from '@mnd-market/shared-logic';
import { ContactPhones } from '@mnd-market/ui';
import { Link } from 'react-router';
import { usePageTitle } from '../app/use-page-title.js';
import { SignInRequired } from './order-states.jsx';

export function ContactPhonesPage() {
  usePageTitle('Số điện thoại liên hệ');
  const status = useSessionStore((s) => s.status);
  return (
    <section className="page contact-phones-page" aria-labelledby="contact-phones-title">
      <h1 id="contact-phones-title" className="page__title">
        Số điện thoại liên hệ
      </h1>
      {status === SessionStatus.SIGNED_IN ? <Phones /> : <SignInRequired returnTo="/account/contact-phones" title="Đăng nhập để quản lý số liên hệ" description="Số liên hệ được lưu trong tài khoản của bạn." />}
      <Link to="/account" className="button button--secondary">
        Về tài khoản
      </Link>
    </section>
  );
}

function Phones() {
  const flow = useContactPhones();
  return <ContactPhones flow={flow} />;
}
