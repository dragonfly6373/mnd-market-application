// Home discovery building blocks (Storefront SAD §4 J2, E02-T02). Presentational: each app's home page
// owns the URL state and the queries, and passes values and callbacks in.
import { Fulfillment, SEARCH_MAX_LENGTH, formatVnd } from '@mnd-market/shared-logic';
import { useId } from 'react';
import { Icon } from './Icon.jsx';
import { EmptyState, ErrorState, LoadingState } from './states.jsx';

/** The time-slot heading (ADR-001 D11): `slot` is getTimeSlot()'s `{ label, icon }`. */
export function TimeSlotHeading({ slot }) {
  return (
    <h2 className="slot-heading">
      <Icon name={slot.icon} className="slot-heading__icon" />
      {slot.label}
    </h2>
  );
}

/**
 * Search for dishes and stalls. `value` is the text in the box; `onSubmit` commits it at once (Enter or
 * the button), and the page may also commit it after a pause.
 */
export function SearchBox({ value, onChange, onSubmit, onClear, label = 'Tìm món hoặc gian hàng', formLabel = 'Tìm món' }) {
  const id = useId();
  return (
    <form
      className="search-box"
      role="search"
      aria-label={formLabel}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <label htmlFor={id} className="visually-hidden">
        {label}
      </label>
      <Icon name="magnify" className="search-box__icon" />
      <input
        id={id}
        className="search-box__input"
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        placeholder={label}
        maxLength={SEARCH_MAX_LENGTH}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {value && (
        <button type="button" className="search-box__clear" aria-label="Xoá từ khoá" onClick={onClear}>
          <Icon name="close" />
        </button>
      )}
    </form>
  );
}

/** Toggle buttons for one choice; `selected` is the pressed value. */
function ChipGroup({ label, options, selected, onSelect, className = '' }) {
  return (
    <div className={`chip-group ${className}`.trim()} role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value ?? 'all'} type="button" className="chip" aria-pressed={option.value === selected} onClick={() => onSelect(option.value)}>
          {option.icon && <Icon name={option.icon} />}
          {option.label}
        </button>
      ))}
    </div>
  );
}

const PLACEHOLDER_CHIPS = 3;

/**
 * Category chips, "Tất cả" first; `selectedId` null means all. Scrolls sideways inside itself. While
 * `isLoading`, empty chip outlines keep the row's height so nothing below moves when the chips arrive
 * (E02-T20, ADR-010 D4); they are hidden from assistive technology and offer no control. Without
 * categories there is no row.
 */
export function CategoryChips({ categories, selectedId, onSelect, isLoading = false }) {
  if (isLoading) {
    return (
      <div className="chip-group chip-group--scroll" aria-hidden="true">
        {Array.from({ length: PLACEHOLDER_CHIPS }, (_, index) => (
          <span key={index} className="chip chip--placeholder" />
        ))}
      </div>
    );
  }
  if (!categories.length) return null;
  const options = [{ value: null, label: 'Tất cả' }, ...categories.map((c) => ({ value: c.id, label: c.name }))];
  return <ChipGroup className="chip-group--scroll" label="Danh mục món" options={options} selected={selectedId ?? null} onSelect={onSelect} />;
}

const FULFILLMENT_OPTIONS = [
  { value: Fulfillment.ALL, label: 'Tất cả' },
  { value: Fulfillment.SELF_DELIVERY, label: 'Giao tận nơi', icon: 'truck-delivery-outline' },
  { value: Fulfillment.PICKUP, label: 'Tự đến lấy', icon: 'walk' },
];

export function FulfillmentFilter({ value, onChange }) {
  return <ChipGroup label="Cách nhận món" options={FULFILLMENT_OPTIONS} selected={value} onSelect={onChange} />;
}

/**
 * One listing. The image is decorative: the title next to it names the dish. `renderStallName(listing)`
 * lets the app turn the stall name into its router link (E02-T03). On a stall's own page (`inStall`) the
 * stall name and its open badge are left out: the page header shows them once. `renderAction(listing)`
 * adds the app's control at the end of the card, such as add to cart (E02-T04).
 */
export function ListingCard({ listing, renderStallName, renderAction, inStall = false }) {
  const price = listing.price === null ? '' : formatVnd(listing.price);
  return (
    <article className="listing-card">
      {listing.imageUrl ? (
        <img className="listing-card__image" src={listing.imageUrl} alt="" loading="lazy" decoding="async" width="96" height="96" />
      ) : (
        <span className="listing-card__image listing-card__image--empty">
          <Icon name="silverware-fork-knife" />
        </span>
      )}
      <div className="listing-card__body">
        <h3 className="listing-card__title">{listing.title}</h3>
        {!inStall && <p className="listing-card__stall">{renderStallName ? renderStallName(listing) : listing.stallName}</p>}
        <p className="listing-card__meta">
          {price && <span className="listing-card__price">{price}</span>}
          {!inStall && <span className={listing.operatingNow ? 'badge badge--open' : 'badge'}>{listing.operatingNow ? 'Đang bán' : 'Chưa mở bán'}</span>}
        </p>
        {renderAction?.(listing)}
      </div>
    </article>
  );
}

/**
 * The listing area: loading, error (offline included, by error kind), empty, or the cards with "Xem
 * thêm". A polite status line announces the result count after each change. `renderStallName` and
 * `inStall` go to each ListingCard; `inStall` also words the empty state for one stall.
 */
export function ListingResults({ listings, isLoading, error, onRetry, hasMore, isLoadingMore, onLoadMore, filtered, onClearFilters, renderStallName, renderAction, inStall = false }) {
  if (isLoading) return <LoadingState label="Đang tải món…" />;
  if (error && !listings?.length) return <ErrorState error={error} onRetry={onRetry} />;
  if (!listings?.length) {
    if (inStall) return <EmptyState icon="silverware-fork-knife" title="Gian hàng chưa có món nào" description="Vui lòng quay lại sau." />;
    return filtered ? (
      <EmptyState
        icon="magnify"
        title="Không tìm thấy món phù hợp"
        description="Thử từ khoá khác hoặc bỏ bớt bộ lọc."
        action={
          <button type="button" className="button button--secondary" onClick={onClearFilters}>
            Xoá bộ lọc
          </button>
        }
      />
    ) : (
      <EmptyState icon="storefront-outline" title="Chưa có món nào trong chợ" description="Các gian hàng sẽ sớm mở bán. Vui lòng quay lại sau." />
    );
  }
  return (
    <div className="listing-results">
      <p className="visually-hidden" role="status">
        {hasMore ? `Đang hiện ${listings.length} món, còn thêm` : `${listings.length} món`}
      </p>
      <ul className="listing-grid" aria-label="Món ăn">
        {listings.map((listing) => (
          <li key={listing.id}>
            <ListingCard listing={listing} renderStallName={renderStallName} renderAction={renderAction} inStall={inStall} />
          </li>
        ))}
      </ul>
      {error && <ErrorState error={error} onRetry={onRetry} />}
      {hasMore && !error && (
        <div className="listing-results__more">
          <button type="button" className="button button--secondary" onClick={onLoadMore} disabled={isLoadingMore}>
            {isLoadingMore && <Icon name="loading" className="mdi-spin" />}
            {isLoadingMore ? 'Đang tải…' : 'Xem thêm'}
          </button>
        </div>
      )}
    </div>
  );
}
