// The survey reward code (ADR-020 D2, D3): the single-use code with a copy button, or a pending line with one button that
// re-reads the answered list (the backend retries the issue on that read). Nothing is stored or logged here: the code is a
// credential-like value that lives in the caller's state. No reward (`reward` null) renders nothing.
import { queuePromotionCode } from '@mnd-market/shared-logic';
import { useState } from 'react';

/**
 * @param {object} props
 * @param {{ code: string | null } | null} props.reward the reward of a response or answered survey
 * @param {() => void} [props.onCheck] re-reads the answered list; without it, a pending reward shows no button
 * @param {boolean} [props.checking] a re-read is running
 * @param {boolean} [props.problem] the last re-read failed or did not find the code yet
 * @param {string} [props.name] the survey's name, to tell the buttons of a list apart
 */
export function RewardCode({ reward, onCheck, checking = false, problem = false, name = '' }) {
  const [copied, setCopied] = useState(false);
  const [queued, setQueued] = useState(false);
  if (!reward) return null;
  async function copy() {
    try {
      await navigator.clipboard.writeText(reward.code);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  // ADR-021 D6: the code goes to the checkout field through memory only (never a URL or storage, ADR-020 D4).
  function useAtCheckout() {
    queuePromotionCode(reward.code);
    setQueued(true);
  }
  const suffix = name ? ` ${name}` : '';
  if (!reward.code) {
    return (
      <div className="survey-reward" role="group" aria-label={`Mã thưởng${suffix}`}>
        <p className="survey-reward__text">Mã thưởng của bạn đang được cấp. Mã sẽ hiện ở đây và trong mục Khảo sát đã trả lời khi sẵn sàng.</p>
        {problem && <p className="order-detail__muted" role="status">Mã thưởng chưa sẵn sàng. Vui lòng thử lại sau ít phút.</p>}
        {onCheck && (
          <button type="button" className="button button--secondary" onClick={onCheck} disabled={checking} aria-label={`Kiểm tra lại mã thưởng${suffix}`}>
            {checking ? 'Đang kiểm tra…' : 'Kiểm tra lại'}
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="survey-reward" role="group" aria-label={`Mã thưởng${suffix}`}>
      <p className="survey-reward__text">Mã thưởng dùng một lần của bạn: sau khi có đơn hàng dùng mã, mã hết hiệu lực. Mã không phụ thuộc vào câu trả lời của bạn.</p>
      <p className="survey-receipt__code" aria-label={`Mã thưởng${suffix}: ${reward.code}`}><code>{reward.code}</code></p>
      <button type="button" className="button button--secondary" onClick={copy} aria-label={`Sao chép mã thưởng${suffix}`}>{copied ? 'Đã sao chép' : 'Sao chép mã thưởng'}</button>
      <button type="button" className="button button--secondary" onClick={useAtCheckout} aria-label={`Dùng mã thưởng khi đặt hàng${suffix}`}>Dùng mã thưởng khi đặt hàng</button>
      {queued && <p className="order-detail__muted" role="status">Mã đã được điền sẵn ở ô Mã giảm giá trong giỏ hàng và trang đặt hàng.</p>}
    </div>
  );
}
