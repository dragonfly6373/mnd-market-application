// Star ratings (Storefront SAD §4 J9, ADR-015 D3, D10). Presentational: the app reads the summary through
// `useStoreRating()` and passes `{count, average}` in. The backend computes every number; nothing is derived here.
import { Icon } from './Icon.jsx';

/** `4,5` for 4.46: one decimal, comma separator (Vietnamese). */
export const formatAverage = (average) => average.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** The spoken form: "4,5 trên 5, 37 đánh giá". */
export const ratingLabel = ({ count, average }) => (count > 0 && average !== null ? `${formatAverage(average)} trên 5, ${count} đánh giá` : 'Chưa có đánh giá');

/** Five decorative stars filled to the nearest half; the text next to them carries the meaning. */
export function Stars({ value }) {
  const halves = Math.round(Math.min(5, Math.max(0, value)) * 2);
  return (
    <span className="stars" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((star) => {
        const name = halves >= star * 2 ? 'star' : halves === star * 2 - 1 ? 'star-half-full' : 'star-outline';
        return <Icon key={star} name={name} className="stars__star" />;
      })}
    </span>
  );
}

/**
 * The stall's rating block: stars, the average and the count, or "Chưa có đánh giá" without stars when there is
 * none. The whole block has one accessible name (`ratingLabel`). Render nothing while the summary is unknown.
 */
export function RatingSummary({ summary }) {
  if (!summary) return null;
  const rated = summary.count > 0 && summary.average !== null;
  return (
    <p className="rating-summary" role="img" aria-label={ratingLabel(summary)}>
      {rated ? (
        <>
          <Stars value={summary.average} />
          <span className="rating-summary__average" aria-hidden="true">{formatAverage(summary.average)}</span>
          <span className="rating-summary__count" aria-hidden="true">({summary.count} đánh giá)</span>
        </>
      ) : (
        <span aria-hidden="true">Chưa có đánh giá</span>
      )}
    </p>
  );
}
