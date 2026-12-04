// Storefront search building blocks (Epic 10, ADR-030; Storefront SAD §4 J12). Presentational: the apps own the router and the
// URL state, and pass values and callbacks in. UI text is Vietnamese.
import { SEARCH_MIN_LENGTH, cleanSearchText, formatVnd, validatePriceRange } from '@mnd-market/shared-logic';
import { useId, useState } from 'react';
import { CategoryChips, SearchBox } from './Discovery.jsx';
import { Icon } from './Icon.jsx';
import { EmptyState, ErrorState, LoadingState } from './states.jsx';

const WHOLE_MARKET = 'Tìm trong toàn chợ';

/**
 * The entry point of the search (web header, Mini App home): a box that only navigates. It reads nothing from the backend while
 * the buyer types; `onSearch(text)` runs on Enter with the trimmed text, and an empty text does nothing.
 */
export function HeaderSearch({ onSearch }) {
  const [value, setValue] = useState('');
  return (
    <SearchBox
      value={value}
      onChange={setValue}
      onSubmit={() => {
        const q = cleanSearchText(value);
        if (q) onSearch(q);
      }}
      onClear={() => setValue('')}
      label={WHOLE_MARKET}
      formLabel="Tìm kiếm trong chợ"
    />
  );
}

/** The search box of the results page (`box` from useStoreSearch). */
export function SearchPageBox({ box }) {
  return <SearchBox {...box} label={WHOLE_MARKET} formLabel="Tìm kiếm trong chợ" />;
}

const PRICE_ERRORS = { invalid: 'Nhập số tiền là số nguyên, không âm.', order: 'Giá từ phải nhỏ hơn hoặc bằng giá đến.' };

/** The price range (whole VND, `filters.price`): checked with the store's rules before it is applied; an invalid range is never sent. */
function PriceFilter({ price }) {
  const id = useId();
  const [min, setMin] = useState(price.min ?? '');
  const [max, setMax] = useState(price.max ?? '');
  const [error, setError] = useState(null);
  const submit = (event) => {
    event.preventDefault();
    const checked = validatePriceRange(min, max);
    setError(checked.error);
    if (!checked.error) price.onApply(checked.min, checked.max);
  };
  const field = (name, label, value, set) => (
    <div className="field">
      <label htmlFor={`${id}-${name}`} className="field__label">
        {label}
      </label>
      <input id={`${id}-${name}`} className="field__input" type="text" inputMode="numeric" autoComplete="off" value={value} onChange={(e) => set(e.target.value)} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} />
    </div>
  );
  return (
    <form className="search-price" onSubmit={submit} aria-label="Lọc theo giá" noValidate>
      {field('min', 'Giá từ (₫)', min, setMin)}
      {field('max', 'Giá đến (₫)', max, setMax)}
      <button type="submit" className="button button--secondary">
        Áp dụng
      </button>
      {error && (
        <p id={`${id}-error`} className="field__error search-price__error" role="alert">
          {PRICE_ERRORS[error]}
        </p>
      )}
    </form>
  );
}

/** The filters of the results page (`filters` from useStoreSearch): the home category chips (no row without categories) and the price range. */
export function SearchFilters({ filters }) {
  const { categories, price } = filters;
  return (
    <div className="search-filters">
      <CategoryChips categories={categories.items} selectedId={categories.selectedId} onSelect={categories.onSelect} isLoading={categories.isLoading} />
      {price && <PriceFilter key={`${price.min ?? ''}-${price.max ?? ''}`} price={price} />}
      {filters.active && filters.showClear !== false && filters.onClear && (
        <button type="button" className="button button--secondary search-filters__clear" onClick={filters.onClear}>
          Xóa bộ lọc
        </button>
      )}
    </div>
  );
}

function SearchHit({ hit, renderStallLink }) {
  return (
    <article className="listing-card">
      {hit.imageUrl ? (
        <img className="listing-card__image" src={hit.imageUrl} alt="" loading="lazy" decoding="async" width="96" height="96" />
      ) : (
        <span className="listing-card__image listing-card__image--empty">
          <Icon name="silverware-fork-knife" />
        </span>
      )}
      <div className="listing-card__body">
        <h3 className="listing-card__title">{hit.title}</h3>
        {hit.subtitle && <p className="listing-card__stall">{hit.subtitle}</p>}
        {hit.price !== null && hit.price !== undefined && (
          <p className="listing-card__meta">
            <span className="listing-card__price">{formatVnd(hit.price)}</span>
          </p>
        )}
        {hit.stall && <p className="listing-card__stall">Gian hàng: {hit.stall.name}</p>}
        {hit.stall && renderStallLink?.(hit)}
      </div>
    </article>
  );
}

function Pager({ page, pages, onPage }) {
  if (pages <= 1) return null;
  return (
    <nav className="search-pager" aria-label="Phân trang kết quả">
      <button type="button" className="button button--secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        <Icon name="chevron-left" />
        Trang trước
      </button>
      <span className="search-pager__page">
        Trang {page} / {pages}
      </span>
      <button type="button" className="button button--secondary" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Trang sau
        <Icon name="chevron-right" />
      </button>
    </nav>
  );
}

/**
 * The results area for `results` of useStoreSearch: a hint under 2 characters, loading, empty, search unavailable (`404`, the
 * backend switch is off), a refused text (`400`), a retryable error, or the cards with the pager.
 * `renderStallLink(hit)` is the app's link to the hit's stall; `homeLink` is the app's link home for the unavailable state.
 */
export function SearchResults({ results, renderStallLink, homeLink }) {
  const { status, q, page, pages, total, items, error, onRetry, onPage, filtered, priceFiltered, onClearFilters } = results;
  if (status === 'short') return <EmptyState icon="magnify" title="Tìm món hoặc gian hàng trong chợ" description={`Nhập ít nhất ${SEARCH_MIN_LENGTH} ký tự để tìm kiếm.`} />;
  if (status === 'loading') return <LoadingState label="Đang tìm…" />;
  if (status === 'unavailable') return <EmptyState icon="information-outline" title="Tìm kiếm chưa khả dụng" description="Bạn có thể tìm món ở trang chủ." action={homeLink} />;
  if (status === 'invalid') return <EmptyState icon="magnify" title="Từ khoá không hợp lệ" description="Vui lòng thử từ khoá khác." />;
  if (status === 'error') return <ErrorState error={error} onRetry={onRetry} />;
  // A category with no hit: the category index may not be rebuilt yet (backend ADR-094), so the words stay neutral and offer the way out.
  // A price filter can match nothing for a channel without a region link or right after a new index, which the client cannot tell apart: same neutral words.
  if (status === 'empty' && filtered) {
    const clear = (
      <button type="button" className="button button--secondary" onClick={onClearFilters}>
        Xóa bộ lọc
      </button>
    );
    if (priceFiltered) return <EmptyState icon="magnify" title={`Chưa có kết quả cho “${q}” với bộ lọc này`} description="Kết quả có thể chưa được cập nhật xong. Bạn có thể xóa bộ lọc hoặc đổi khoảng giá." action={clear} />;
    return <EmptyState icon="magnify" title={`Chưa có kết quả cho “${q}” trong danh mục này`} description="Danh mục có thể chưa được cập nhật xong. Bạn có thể xóa bộ lọc hoặc chọn danh mục khác." action={clear} />;
  }
  if (status === 'empty') return <EmptyState icon="magnify" title={`Không tìm thấy kết quả cho “${q}”`} description="Thử một từ khoá khác." />;
  return (
    <div className="search-results">
      <p className="visually-hidden" role="status">
        {`${total} kết quả, trang ${page} trên ${pages}`}
      </p>
      <ul className="listing-grid" aria-label="Kết quả tìm kiếm">
        {items.map((hit) => (
          <li key={hit.id}>
            <SearchHit hit={hit} renderStallLink={renderStallLink} />
          </li>
        ))}
      </ul>
      <Pager page={page} pages={pages} onPage={onPage} />
    </div>
  );
}
