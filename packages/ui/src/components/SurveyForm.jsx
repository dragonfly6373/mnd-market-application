// Answering one survey (Storefront SAD §4 J10, ADR-016 D4–D7, D12, D13). Presentational: the apps pass the flow of
// shared-logic's `useSurveyAnswering()` in. One screen per survey page, then the collection notice and the profile
// fields. Answers stay in the flow's state; nothing here logs, stores or puts them in a URL.
import { SCALE_RANGES, SurveyProblem, SurveyQuestionType, askableProfileFields, rewardNoticeItem, surveyProblemText } from '@mnd-market/shared-logic';
import { useEffect, useId, useRef, useState } from 'react';
import { RewardCode } from './RewardCode.jsx';
import { ErrorState, LoadingState } from './states.jsx';
import { useOnline } from './use-online.js';

const GENDERS = [['female', 'Nữ'], ['male', 'Nam'], ['other', 'Khác'], ['prefer_not_to_say', 'Không muốn nói']];
const CONTACT_TYPES = [['email', 'Email'], ['phone', 'Số điện thoại']];

function Error({ id, children }) {
  return children ? <p id={id} className="field__error" role="alert">{children}</p> : null;
}

function Question({ question, value, error, onChange, disabled }) {
  const id = useId();
  const legend = (
    <>
      {question.label}
      {question.required ? <span className="survey-form__required"> (bắt buộc)</span> : <span className="rating-input__optional"> (không bắt buộc)</span>}
    </>
  );
  let control;
  if (Object.hasOwn(SCALE_RANGES, question.type)) {
    const [low, high] = SCALE_RANGES[question.type];
    const scale = Array.from({ length: high - low + 1 }, (_, i) => low + i);
    control = (
      <div className="survey-form__scale" role="radiogroup" aria-label={question.label}>
        {scale.map((n) => (
          <label key={n} className={value === n ? 'survey-form__point survey-form__point--on' : 'survey-form__point'}>
            <input type="radio" name={id} value={n} checked={value === n} onChange={() => onChange(n)} className="survey-form__radio" disabled={disabled} />
            <span>{n}</span>
          </label>
        ))}
      </div>
    );
  } else if (question.type === SurveyQuestionType.SINGLE) {
    control = (
      <div className="survey-form__options">
        {question.options.map((o) => (
          <label key={o.code} className="survey-form__option">
            <input type="radio" name={id} value={o.code} checked={value === o.code} onChange={() => onChange(o.code)} disabled={disabled} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    );
  } else if (question.type === SurveyQuestionType.MULTI) {
    const chosen = Array.isArray(value) ? value : [];
    control = (
      <div className="survey-form__options">
        {question.options.map((o) => (
          <label key={o.code} className="survey-form__option">
            <input type="checkbox" value={o.code} checked={chosen.includes(o.code)} onChange={(e) => onChange(e.target.checked ? [...chosen, o.code] : chosen.filter((c) => c !== o.code))} disabled={disabled} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    );
  } else {
    const text = typeof value === 'string' ? value : '';
    control = (
      <>
        <textarea className="field__input field__input--area" rows={4} value={text} maxLength={question.maxLength ?? undefined} onChange={(e) => onChange(e.target.value)} disabled={disabled} aria-label={question.label} aria-invalid={error ? 'true' : undefined} aria-describedby={`${id}-count`} />
        <p id={`${id}-count`} className="review-form__count">{text.length}{question.maxLength ? `/${question.maxLength}` : ''} ký tự</p>
      </>
    );
  }
  return (
    <fieldset className="survey-form__question" aria-invalid={error ? 'true' : undefined}>
      <legend className="survey-form__legend">{legend}</legend>
      {control}
      <Error>{error}</Error>
    </fieldset>
  );
}

function Select({ id, label, value, onChange, options, placeholder, error, disabled, required }) {
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
        {required ? <span className="survey-form__required"> (bắt buộc)</span> : <span className="rating-input__optional"> (không bắt buộc)</span>}
      </label>
      <select id={id} className="field__input" value={value ?? ''} onChange={(e) => onChange(e.target.value)} disabled={disabled} aria-invalid={error ? 'true' : undefined}>
        <option value="">{placeholder}</option>
        {options.map(([code, text]) => <option key={code} value={code}>{text}</option>)}
      </select>
      <Error>{error}</Error>
    </div>
  );
}

function ProfileFields({ flow, disabled }) {
  const ids = useId();
  const { survey, profile, errors, setProfileField: set } = flow;
  const has = (field) => askableProfileFields(survey).find((f) => f.field === field);
  const required = (field) => has(field)?.requirement === 'required';
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="survey-form__profile">
      {has('name') && (
        <div className="field">
          <label className="field__label" htmlFor={`${ids}-name`}>
            Tên của bạn{required('name') ? <span className="survey-form__required"> (bắt buộc)</span> : <span className="rating-input__optional"> (không bắt buộc)</span>}
          </label>
          <input id={`${ids}-name`} className="field__input" maxLength={100} value={profile.name ?? ''} onChange={(e) => set('name', e.target.value)} disabled={disabled} aria-invalid={errors.name ? 'true' : undefined} autoComplete="off" />
          <Error>{errors.name}</Error>
        </div>
      )}
      {has('contact') && (
        <div className="survey-form__contact">
          <Select id={`${ids}-ctype`} label="Cách liên hệ" value={profile.contactType} onChange={(v) => set('contactType', v)} options={CONTACT_TYPES} placeholder="Chọn" disabled={disabled} required={required('contact')} error={errors.contact} />
          <div className="field">
            <label className="field__label" htmlFor={`${ids}-cvalue`}>Thông tin liên hệ</label>
            <input id={`${ids}-cvalue`} className="field__input" value={profile.contactValue ?? ''} onChange={(e) => set('contactValue', e.target.value)} disabled={disabled} autoComplete="off" />
          </div>
        </div>
      )}
      {has('gender') && <Select id={`${ids}-gender`} label="Giới tính" value={profile.gender} onChange={(v) => set('gender', v)} options={GENDERS} placeholder="Chọn" disabled={disabled} required={required('gender')} error={errors.gender} />}
      {has('age') && (
        <div className="field">
          <label className="field__label" htmlFor={`${ids}-age`}>
            Ngày sinh{required('age') ? <span className="survey-form__required"> (bắt buộc)</span> : <span className="rating-input__optional"> (không bắt buộc)</span>}
          </label>
          <input id={`${ids}-age`} type="date" className="field__input" max={today} value={profile.birthdate ?? ''} onChange={(e) => set('birthdate', e.target.value)} disabled={disabled} aria-invalid={errors.age ? 'true' : undefined} aria-describedby={`${ids}-age-hint`} />
          <p id={`${ids}-age-hint`} className="review-form__count">Chỉ lưu độ tuổi, không lưu ngày sinh.</p>
          <Error>{errors.age}</Error>
        </div>
      )}
      {has('location') && <Select id={`${ids}-city`} label="Tỉnh, thành phố" value={profile.cityCode} onChange={(v) => set('cityCode', v)} options={survey.cities.map((c) => [c.code, c.label])} placeholder="Chọn" disabled={disabled} required={required('location')} error={errors.location} />}
      {has('religion') && (
        <>
          <Select id={`${ids}-religion`} label="Tôn giáo" value={profile.religionCode} onChange={(v) => set('religionCode', v)} options={survey.religions.map((c) => [c.code, c.label])} placeholder="Chọn" disabled={disabled} required={false} error={errors.religion} />
          {profile.religionCode && (
            <label className="survey-form__option">
              <input type="checkbox" checked={profile.religionConsent === true} onChange={(e) => set('religionConsent', e.target.checked)} disabled={disabled} />
              <span>Tôi đồng ý chia sẻ thông tin tôn giáo cho khảo sát này.</span>
            </label>
          )}
        </>
      )}
    </div>
  );
}

function Notice({ items }) {
  if (!items.length) return null;
  return (
    <section className="survey-form__notice" aria-label="Thông báo thu thập thông tin">
      <h2 className="survey-form__notice-title">Thông tin được thu thập</h2>
      <ul>
        {items.map((item) => <li key={item.code || item.text}>{item.text}</li>)}
      </ul>
    </section>
  );
}

/** Whether a problem asks the buyer to start over rather than fix an answer. */
const PROBLEM_FINAL = new Set([SurveyProblem.CLOSED, SurveyProblem.DUPLICATE, SurveyProblem.MINOR]);

/**
 * @param {object} props
 * @param {object} props.flow the shape of `useSurveyAnswering()`
 * @param {import('react').ReactNode} [props.done] shown after the submission, under the thanks and the receipt
 * @param {import('react').ReactNode} [props.leave] a link out, for the closed and finished states
 */
export function SurveyForm({ flow, done = null, leave = null }) {
  const online = useOnline();
  const heading = useRef(null);
  const [showProblemFor, setShowProblemFor] = useState(null);
  const { query, survey, step } = flow;
  useEffect(() => {
    heading.current?.focus();
  }, [flow.stepIndex, flow.receipt]);

  if (flow.receipt) return <SurveyReceipt receipt={flow.receipt} survey={survey} done={done} reward={flow.reward} rewardCheck={{ onCheck: flow.checkReward, checking: flow.checkingReward, problem: flow.rewardProblem }} />;
  if (query.isPending) return <LoadingState label="Đang tải khảo sát…" />;
  if (query.error) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  if (!survey) return <p className="order-detail__muted" role="status">{surveyProblemText(SurveyProblem.NOT_FOUND)}</p>;
  if (!survey.open || !step) {
    return (
      <div className="survey-form__closed" role="status">
        <p>Khảo sát đã kết thúc</p>
        {leave}
      </div>
    );
  }

  const last = flow.isLast;
  // The reward line of the notice is shown on the first screen, before any answer (ADR-020 D1).
  const rewardLine = rewardNoticeItem(survey);
  async function submit(event) {
    event.preventDefault();
    setShowProblemFor(flow.stepIndex);
    if (last) await flow.send();
    else flow.next();
  }

  return (
    <form className="survey-form" onSubmit={submit} noValidate aria-label={survey.name}>
      <p className="survey-form__progress" role="status">Bước {flow.stepIndex + 1}/{flow.steps.length}</p>
      <h2 className="survey-form__step" tabIndex={-1} ref={heading}>{step.kind === 'profile' ? 'Về bạn' : survey.name}</h2>
      {flow.reloaded && <p className="seller-rating__problem" role="status">Khảo sát vừa được cập nhật. Câu trả lời của bạn được giữ lại, vui lòng kiểm tra rồi gửi lại.</p>}
      {step.kind === 'questions' && step.questions.map((question) => (
        <Question key={question.key} question={question} value={flow.answers[question.key]} error={flow.errors[question.key]} onChange={(v) => flow.setAnswer(question.key, v)} disabled={flow.busy} />
      ))}
      {step.kind === 'profile' && <ProfileFields flow={flow} disabled={flow.busy} />}
      {flow.stepIndex === 0 && rewardLine && <p className="survey-reward survey-reward__text" role="note">{rewardLine.text}</p>}
      {step.notice && <Notice items={flow.stepIndex === 0 && rewardLine ? survey.notice.items.filter((item) => item !== rewardLine) : survey.notice.items} />}
      {last && survey.respondentMode === 'identified' && (
        <label className="survey-form__option">
          <input type="checkbox" checked={flow.contactRequested} onChange={(e) => flow.setContactRequested(e.target.checked)} disabled={flow.busy} />
          <span>Tôi muốn quán liên hệ lại với tôi.</span>
        </label>
      )}
      {flow.problem && showProblemFor !== null && (
        <p className="seller-rating__problem" role="alert">
          {surveyProblemText(flow.problem)}
          {PROBLEM_FINAL.has(flow.problem) && leave}
        </p>
      )}
      {!online && <p className="order-detail__muted" role="status">Bạn đang ngoại tuyến.</p>}
      <div className="seller-rating__actions">
        {flow.stepIndex > 0 && (
          <button type="button" className="button button--secondary" onClick={flow.back} disabled={flow.busy}>Quay lại</button>
        )}
        <button type="submit" className="button button--primary" disabled={flow.busy || (last && !online)}>
          {last ? (flow.busy ? 'Đang gửi…' : 'Gửi') : 'Tiếp'}
        </button>
      </div>
    </form>
  );
}

/**
 * The thanks after a submission and the one-time receipt code (ADR-016 D6): shown once, with a copy button. The code
 * is a credential: it is never stored or logged, and it is gone when the page closes.
 */
export function SurveyReceipt({ receipt, survey, done = null, reward = receipt?.reward ?? null, rewardCheck = {} }) {
  const [copied, setCopied] = useState(false);
  const heading = useRef(null);
  useEffect(() => heading.current?.focus(), []);
  async function copy() {
    try {
      await navigator.clipboard.writeText(receipt.receiptCode);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  const confidential = receipt.respondentMode === 'confidential' || survey?.respondentMode === 'confidential';
  return (
    <div className="survey-receipt">
      <h2 className="survey-form__step" tabIndex={-1} ref={heading}>Cảm ơn bạn đã trả lời khảo sát</h2>
      {receipt.receiptCode && (
        <>
          <p>
            Mã biên nhận của bạn chỉ hiện một lần.
            {confidential ? ' Đây là cách duy nhất để xem hoặc rút lại câu trả lời ẩn danh của bạn.' : ' Hãy lưu lại nếu bạn muốn xem hoặc rút lại câu trả lời sau này.'}
          </p>
          <p className="survey-receipt__code" aria-label="Mã biên nhận"><code>{receipt.receiptCode}</code></p>
          <button type="button" className="button button--secondary" onClick={copy}>{copied ? 'Đã sao chép' : 'Sao chép mã'}</button>
        </>
      )}
      <RewardCode reward={reward} {...rewardCheck} />
      {done}
    </div>
  );
}

/**
 * The card "Khảo sát về đơn này" on a delivered order's page (ADR-016 D2). `renderAnswerLink(item, label)` returns the
 * router link, as for `SurveyList`.
 */
export function SurveyOrderCard({ item, renderAnswerLink }) {
  if (!item) return null;
  return (
    <section className="survey-order-card" aria-labelledby="survey-order-card-title">
      <h2 id="survey-order-card-title" className="survey-order-card__title">Khảo sát về đơn này</h2>
      <p className="survey-item__meta">{item.name}</p>
      <div className="seller-rating__actions">{renderAnswerLink(item, 'Trả lời')}</div>
    </section>
  );
}
