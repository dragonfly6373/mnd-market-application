// The buyer's contact phones (Storefront SAD §4 J12; ADR-034 D3; store E06-T09). Presentational: the apps call shared-logic
// `useContactPhones` and pass its result in. Two lists (emergency, notification), each with at most two numbers and one primary, an
// "unverified" badge, add, edit, set primary, delete, and a verification by the code Zalo sends. The store decides the limit and the
// primary; the screen words its refusals. A number, a name and a code live only in the form until sent; nothing is stored or logged.
import { CONTACT_NAME_MAX, CONTACT_RELATIONSHIP_MAX, CONTACT_TYPE_LABELS, ContactType, MAX_CONTACT_PHONES_PER_TYPE, contactPhoneProblem, contactPhonesOfType, formatVnMobile, toContactPhoneBody } from '@mnd-market/shared-logic';
import { useEffect, useId, useRef, useState } from 'react';
import { ConfirmDialog } from './ConfirmDialog.jsx';
import { Icon, Spinner } from './Icon.jsx';
import { CODE_LENGTH, MAX_WRONG_CODES, RESEND_AFTER_MS } from './IdentityLink.jsx';
import { ErrorState, LoadingState } from './states.jsx';

const PROBLEMS = {
  limit: `Mỗi loại liên hệ chỉ lưu được tối đa ${MAX_CONTACT_PHONES_PER_TYPE} số. Hãy xóa một số trước khi thêm số mới.`,
  invalid: 'Vui lòng kiểm tra lại tên và số điện thoại di động Việt Nam.',
  gone: 'Số liên hệ này không còn trong tài khoản của bạn.',
  signIn: 'Vui lòng đăng nhập lại để quản lý số liên hệ.',
  tooMany: 'Bạn đã yêu cầu mã quá nhiều lần. Vui lòng đợi vài phút rồi thử lại.',
  unavailable: 'Chưa gửi được mã xác nhận. Vui lòng thử lại sau ít phút.',
  codeExpired: 'Mã đã hết hạn. Vui lòng gửi mã mới.',
  codeUsed: 'Mã này đã được dùng. Vui lòng gửi mã mới.',
  notVerified: 'Số này chưa được xác minh. Vui lòng gửi mã và nhập lại.',
  conflict: 'Chưa thực hiện được vì thông tin đã thay đổi. Danh sách đã được tải lại.',
  failed: 'Chưa thực hiện được. Vui lòng thử lại.',
};
const FIELD_PROBLEMS = {
  name: 'Vui lòng nhập tên người liên hệ.',
  phone: 'Vui lòng nhập số điện thoại di động Việt Nam, ví dụ 0912 345 678.',
  relationship: `Mối quan hệ tối đa ${CONTACT_RELATIONSHIP_MAX} ký tự.`,
};
const TYPES = [ContactType.EMERGENCY, ContactType.NOTIFICATION];
const TYPE_HINTS = {
  EMERGENCY: 'Người chúng tôi có thể liên hệ khi có sự cố với đơn hàng của bạn.',
  NOTIFICATION: 'Số nhận thông báo quan trọng về đơn hàng của bạn.',
};

function ContactForm({ initial, type, hasOthers, saving, problem, onSubmit, onClose }) {
  const ids = useId();
  const editing = Boolean(initial);
  const [values, setValues] = useState({ name: initial?.name ?? '', relationship: initial?.relationship ?? '', phone: initial?.phone ?? '', primary: false });
  const [fieldError, setFieldError] = useState(null);
  const set = (key) => (event) => {
    setValues((v) => ({ ...v, [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value }));
    setFieldError(null);
  };
  const submit = (event) => {
    event.preventDefault();
    const built = toContactPhoneBody({ contactType: type, ...values });
    if (!built.ok) {
      setFieldError(built.problem);
      return;
    }
    setFieldError(null);
    onSubmit(built.body);
  };
  const message = fieldError ? FIELD_PROBLEMS[fieldError] : problem ? (PROBLEMS[problem] ?? PROBLEMS.failed) : null;
  return (
    <form className="contact-phones__form" onSubmit={submit} noValidate aria-label={editing ? 'Sửa số liên hệ' : `Thêm số liên hệ: ${CONTACT_TYPE_LABELS[type]}`}>
      <fieldset disabled={saving} className="contact-phones__fields">
        <legend className="order-detail__heading">{editing ? 'Sửa số liên hệ' : `Thêm số: ${CONTACT_TYPE_LABELS[type]}`}</legend>
        <div className="field">
          <label htmlFor={`${ids}-name`} className="field__label">Tên người liên hệ</label>
          <input id={`${ids}-name`} className="field__input" maxLength={CONTACT_NAME_MAX} autoComplete="off" value={values.name} onChange={set('name')} aria-invalid={fieldError === 'name'} />
        </div>
        <div className="field">
          <label htmlFor={`${ids}-relationship`} className="field__label">
            Mối quan hệ <span className="rating-input__optional">(không bắt buộc)</span>
          </label>
          <input id={`${ids}-relationship`} className="field__input" maxLength={CONTACT_RELATIONSHIP_MAX} autoComplete="off" value={values.relationship} onChange={set('relationship')} />
        </div>
        <div className="field">
          <label htmlFor={`${ids}-phone`} className="field__label">Số điện thoại</label>
          <input id={`${ids}-phone`} className="field__input" type="tel" inputMode="tel" autoComplete="off" placeholder="0912 345 678" value={values.phone} onChange={set('phone')} aria-invalid={fieldError === 'phone'} />
        </div>
        {hasOthers && (!editing || !initial.primary) && (
          <label className="contact-phones__check">
            <input type="checkbox" checked={values.primary} onChange={set('primary')} /> Đặt làm số chính
          </label>
        )}
      </fieldset>
      {message && (
        <p className="rating-input__error" role="alert">
          {message}
        </p>
      )}
      <div className="order-returns__actions">
        <button type="button" className="button button--secondary" onClick={onClose} disabled={saving}>
          Đóng
        </button>
        <button type="submit" className="button button--primary" disabled={saving}>
          {saving ? <Spinner /> : null}
          {editing ? 'Lưu thay đổi' : 'Lưu số liên hệ'}
        </button>
      </div>
    </form>
  );
}

/** The code step for one number: send the code, enter it, resend after a minute (the store's 60 s), stop after three wrong ones. */
function VerifyPanel({ contact, onRequestCode, onVerify, onClose, now = Date.now }) {
  const codeId = useId();
  const [challenge, setChallenge] = useState(null); // { challengeId, expiresAt, requestedAt }
  const [code, setCode] = useState('');
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState(null);
  const [wrong, setWrong] = useState(0);
  const [tick, setTick] = useState(now());
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);
  useEffect(() => {
    if (!challenge) return undefined;
    const timer = setInterval(() => setTick(now()), 1000);
    return () => clearInterval(timer);
  }, [challenge, now]);

  const send = async () => {
    setPending(true);
    setProblem(null);
    try {
      const result = await onRequestCode(contact.phone);
      if (!mounted.current) return;
      const at = now();
      setChallenge({ challengeId: result.challengeId, expiresAt: result.expiresAt, requestedAt: at });
      setTick(at);
      setCode('');
      setWrong(0);
    } catch (error) {
      if (mounted.current) setProblem(contactPhoneProblem(error, 'code-request'));
    } finally {
      if (mounted.current) setPending(false);
    }
  };
  const submit = async (event) => {
    event.preventDefault();
    if (!new RegExp(`^\\d{${CODE_LENGTH}}$`).test(code)) {
      setProblem('format');
      return;
    }
    setPending(true);
    setProblem(null);
    try {
      await onVerify({ challengeId: challenge.challengeId, code });
      if (mounted.current) onClose();
    } catch (error) {
      if (!mounted.current) return;
      const next = contactPhoneProblem(error, 'code');
      setCode('');
      if (next === 'codeWrong') setWrong((n) => n + 1);
      setProblem(next);
    } finally {
      if (mounted.current) setPending(false);
    }
  };
  const expired = challenge && (tick >= challenge.expiresAt || wrong >= MAX_WRONG_CODES || problem === 'codeExpired' || problem === 'codeUsed');
  const waitSeconds = challenge ? Math.max(0, Math.ceil((challenge.requestedAt + RESEND_AFTER_MS - tick) / 1000)) : 0;
  let message = null;
  if (problem === 'format') message = `Nhập mã gồm ${CODE_LENGTH} chữ số.`;
  else if (problem === 'codeWrong') message = wrong >= MAX_WRONG_CODES ? `Bạn đã nhập sai ${MAX_WRONG_CODES} lần. Vui lòng gửi mã mới.` : `Mã chưa đúng. Bạn còn ${MAX_WRONG_CODES - wrong} lần thử.`;
  else if (problem) message = PROBLEMS[problem] ?? PROBLEMS.failed;
  else if (expired) message = PROBLEMS.codeExpired;
  return (
    <form className="contact-phones__verify" onSubmit={submit} noValidate aria-label={`Xác minh số ${formatVnMobile(contact.phone)}`}>
      {!challenge ? (
        <>
          <p>
            Chúng tôi sẽ gửi mã gồm {CODE_LENGTH} chữ số qua Zalo đến số <strong>{formatVnMobile(contact.phone)}</strong>.
          </p>
          {message && (
            <p className="rating-input__error" role="alert">
              {message}
            </p>
          )}
          <div className="order-returns__actions">
            <button type="button" className="button button--secondary" onClick={onClose} disabled={pending}>
              Đóng
            </button>
            <button type="button" className="button button--primary" onClick={send} disabled={pending}>
              {pending ? <Spinner /> : null}
              Gửi mã
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="field">
            <label htmlFor={codeId} className="field__label">
              Mã xác nhận gửi đến {formatVnMobile(contact.phone)}
            </label>
            <input id={codeId} className="field__input identity-link__code" inputMode="numeric" autoComplete="one-time-code" maxLength={CODE_LENGTH} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} disabled={pending || expired} aria-invalid={problem === 'format' || problem === 'codeWrong'} />
          </div>
          {message && (
            <p className="rating-input__error" role="alert">
              {message}
            </p>
          )}
          <div className="order-returns__actions">
            <button type="button" className="button button--secondary" onClick={onClose} disabled={pending}>
              Đóng
            </button>
            <button type="button" className="button button--secondary" onClick={send} disabled={pending || (waitSeconds > 0 && !expired)}>
              {waitSeconds > 0 && !expired ? `Gửi lại mã sau ${waitSeconds}s` : 'Gửi lại mã'}
            </button>
            <button type="submit" className="button button--primary" disabled={pending || expired}>
              {pending ? <Spinner /> : null}
              Xác minh
            </button>
          </div>
        </>
      )}
    </form>
  );
}

function ContactRow({ contact, busy, onEdit, onPrimary, onDelete, onVerify }) {
  return (
    <li className="contact-phones__item" data-contact-id={contact.id}>
      <p className="contact-phones__head">
        <strong>{contact.name}</strong>
        {contact.relationship && <span className="order-detail__muted">{contact.relationship}</span>}
      </p>
      <p className="contact-phones__number">{formatVnMobile(contact.phone)}</p>
      <p className="contact-phones__badges">
        {contact.primary && <span className="order-returns__status">Số chính</span>}
        {!contact.verified && <span className="order-returns__status order-returns__status--canceled">Chưa xác minh</span>}
        {contact.verified && <span className="order-returns__status order-returns__status--received">Đã xác minh</span>}
      </p>
      <div className="contact-phones__actions">
        {!contact.verified && (
          <button type="button" className="button button--secondary" onClick={() => onVerify(contact)} disabled={busy} aria-label={`Xác minh ${contact.name}`}>
            Xác minh
          </button>
        )}
        <button type="button" className="button button--secondary" onClick={() => onEdit(contact)} disabled={busy} aria-label={`Sửa ${contact.name}`}>
          <Icon name="pencil-outline" />
          Sửa
        </button>
        {!contact.primary && (
          <button type="button" className="button button--secondary" onClick={() => onPrimary(contact)} disabled={busy} aria-label={`Đặt làm số chính: ${contact.name}`}>
            Đặt làm số chính
          </button>
        )}
        <button type="button" className="button button--secondary" onClick={() => onDelete(contact)} disabled={busy} aria-label={`Xóa ${contact.name}`}>
          <Icon name="delete-outline" />
          Xóa
        </button>
      </div>
    </li>
  );
}

/**
 * @param {object} props
 * @param {ReturnType<import('@mnd-market/shared-logic').useContactPhones>} props.flow
 * @param {() => number} [props.now] the clock, for tests
 */
export function ContactPhones({ flow, now }) {
  const [form, setForm] = useState(null); // { type, contact? }
  const [verifying, setVerifying] = useState(null); // contact ID
  const [deleting, setDeleting] = useState(null);
  const [actionProblem, setActionProblem] = useState(null);
  if (flow.isLoading) return <LoadingState label="Đang tải số liên hệ…" />;
  if (flow.error) return <ErrorState error={flow.error} onRetry={flow.onRetry} />;
  const closeForm = () => { setForm(null); flow.resetSave(); };
  const run = async (action) => {
    setActionProblem(null);
    try {
      await action();
    } catch (error) {
      setActionProblem(contactPhoneProblem(error, 'primary'));
    }
  };
  const submit = async (body) => {
    try {
      await (form.contact ? flow.update(form.contact.id, body) : flow.create(body));
      closeForm();
    } catch {
      // The problem is shown from `flow.saveProblem`; the form stays.
    }
  };
  return (
    <div className="contact-phones">
      {actionProblem && (
        <p className="rating-input__error" role="alert">
          {PROBLEMS[actionProblem] ?? PROBLEMS.failed}
        </p>
      )}
      {TYPES.map((type) => {
        const phones = contactPhonesOfType(flow.phones, type);
        const full = phones.length >= MAX_CONTACT_PHONES_PER_TYPE;
        const headingId = `contact-phones-${type}`;
        return (
          <section key={type} className="order-detail__section contact-phones__section" aria-labelledby={headingId}>
            <h2 id={headingId} className="order-detail__heading">
              {CONTACT_TYPE_LABELS[type]}
            </h2>
            <p className="order-detail__muted">{TYPE_HINTS[type]}</p>
            {phones.length === 0 ? (
              <p className="order-detail__muted">Chưa có số nào.</p>
            ) : (
              <ul className="contact-phones__list">
                {phones.map((contact) => (
                  <ContactRow key={contact.id} contact={contact} busy={flow.busy} onEdit={(c) => { flow.resetSave(); setVerifying(null); setForm({ type, contact: c }); }} onPrimary={(c) => run(() => flow.setPrimary(c.id))} onDelete={(c) => { setActionProblem(null); setDeleting(c); }} onVerify={(c) => { setForm(null); setVerifying(c.id); }} />
                ))}
              </ul>
            )}
            {phones.map((contact) => verifying === contact.id && <VerifyPanel key={`verify-${contact.id}`} contact={contact} now={now} onRequestCode={flow.requestCode} onVerify={(input) => flow.verify(contact.id, input)} onClose={() => setVerifying(null)} />)}
            {form?.type === type ? (
              <ContactForm key={form.contact?.id ?? 'new'} initial={form.contact} type={type} hasOthers={phones.length > (form.contact ? 1 : 0)} saving={flow.saving} problem={flow.saveProblem} onSubmit={submit} onClose={closeForm} />
            ) : full ? (
              <p className="order-detail__muted">Đã đủ {MAX_CONTACT_PHONES_PER_TYPE} số. Xóa một số để thêm số khác.</p>
            ) : (
              <button type="button" className="button button--secondary" onClick={() => { flow.resetSave(); setVerifying(null); setForm({ type }); }}>
                <Icon name="plus" />
                Thêm số
              </button>
            )}
          </section>
        );
      })}
      <ConfirmDialog
        open={deleting !== null}
        title="Xóa số liên hệ?"
        description={deleting ? `Số ${formatVnMobile(deleting.phone)} của ${deleting.name} sẽ bị xóa khỏi tài khoản của bạn.` : ''}
        confirmLabel="Xóa số"
        cancelLabel="Giữ lại"
        destructive
        onConfirm={() => { const target = deleting; setDeleting(null); run(() => flow.remove(target.id)); }}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
