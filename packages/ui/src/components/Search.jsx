// Storefront search building blocks (Epic 10, ADR-030; Storefront SAD §4 J12). Presentational: the apps own the router and the
// URL state, and pass values and callbacks in. UI text is Vietnamese.
import { SEARCH_MIN_LENGTH, cleanSearchText } from '@mnd-market/shared-logic';
import { useState } from 'react';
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

/** The category filter of the results page (`filters` from useStoreSearch): the same chips as the home page; no row without categories. */
export function SearchFilters({ filters }) {
  const { categories } = filters;
  return <CategoryChips categories={categories.items} selectedId={categories.selectedId} onSelect={categories.onSelect} isLoading={categories.isLoading} />;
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
  const { status, q, page, pages, total, items, error, onRetry, onPage, filtered, onClearFilters } = results;
  if (status === 'short') return <EmptyState icon="magnify" title="Tìm món hoặc gian hàng trong chợ" description={`Nhập ít nhất ${SEARCH_MIN_LENGTH} ký tự để tìm kiếm.`} />;
  if (status === 'loading') return <LoadingState label="Đang tìm…" />;
  if (status === 'unavailable') return <EmptyState icon="information-outline" title="Tìm kiếm chưa khả dụng" description="Bạn có thể tìm món ở trang chủ." action={homeLink} />;
  if (status === 'invalid') return <EmptyState icon="magnify" title="Từ khoá không hợp lệ" description="Vui lòng thử từ khoá khác." />;
  if (status === 'error') return <ErrorState error={error} onRetry={onRetry} />;
  // A category with no hit: the category index may not be rebuilt yet (backend ADR-094), so the words stay neutral and offer the way out.
  if (status === 'empty' && filtered) {
    const clear = (
      <button type="button" className="button button--secondary" onClick={onClearFilters}>
        Xóa bộ lọc
      </button>
    );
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
