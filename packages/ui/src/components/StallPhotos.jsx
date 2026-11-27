// Stall photos (Storefront SAD §4 J3; ADR-008 D3, D4, D6; E02-T18). Presentational: the stall page passes
// the profile's approved photos from shared-logic toStallProfile(). No carousel or lightbox library
// (ADR-001 D12): a row that scrolls sideways with snapping, and a native modal <dialog> viewer.
//
// No layout shift (ADR-010 D4): the row has a fixed height, and each <img> carries the photo's width and
// height, so its box is known before the image arrives. Images are only ever rendered from the profile's
// URLs; the client never stores or logs them.
import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from './Icon.jsx';
import { trapTab, useModalDialog } from './modal-dialog.js';

const srcSet = (photo) => photo.sizes.map((size) => `${size.url} ${size.width}w`).join(', ');
const largest = (photo) => photo.sizes.at(-1) ?? photo;

/** The caption, or "Ảnh gian hàng <name>", numbered when the stall has several photos. */
export const photoAlt = (photo, index, count, stallName) =>
  photo.caption ?? (count > 1 ? `Ảnh gian hàng ${stallName} ${index + 1}` : `Ảnh gian hàng ${stallName}`);

/**
 * The gallery under the stall header: nothing without photos. Each photo is a button that opens the
 * viewer on it; closing the viewer returns focus to the photo it was showing.
 * @param {{ photos: Array<{ id: string, caption: string|null, url: string, width: number, height: number,
 *   sizes: Array<{ url: string, width: number, height: number }> }>, stallName: string }} props
 */
export function StallPhotos({ photos, stallName }) {
  const [openIndex, setOpenIndex] = useState(null);
  const buttons = useRef([]);
  if (!photos?.length) return null;
  const count = photos.length;
  return (
    <section className="stall-photos" aria-label="Ảnh gian hàng">
      <ul className="stall-photos__list">
        {photos.map((photo, index) => (
          <li key={photo.id} className="stall-photos__item">
            <button
              ref={(node) => {
                buttons.current[index] = node;
              }}
              type="button"
              className="stall-photos__button"
              aria-label={`Xem ảnh lớn: ${photoAlt(photo, index, count, stallName)}`}
              onClick={() => setOpenIndex(index)}
            >
              <img
                className="stall-photos__image"
                src={photo.url}
                srcSet={srcSet(photo)}
                sizes="(min-width: 768px) 16rem, 60vw"
                width={photo.width}
                height={photo.height}
                alt=""
                loading="lazy"
                decoding="async"
              />
            </button>
          </li>
        ))}
      </ul>
      {openIndex !== null && (
        <PhotoViewer
          photos={photos}
          index={openIndex}
          stallName={stallName}
          onIndexChange={setOpenIndex}
          onClose={() => setOpenIndex(null)}
          returnFocusTo={(index) => buttons.current[index]}
        />
      )}
    </section>
  );
}

/**
 * Full-screen viewer in a native modal <dialog>. Previous and next wrap around (the position is always
 * shown, "Ảnh 2 / 4"), by button or the arrow keys; Escape, the close button, or a click on the backdrop
 * close it. Focus starts on the close button, stays inside, and goes back to the thumbnail of the photo on
 * screen when it closes.
 */
export function PhotoViewer({ photos, index, stallName, onIndexChange, onClose, returnFocusTo }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const titleId = useId();
  const current = useRef(index);
  useEffect(() => {
    current.current = index;
  }, [index]);
  const returnFocusRef = useRef(() => returnFocusTo?.(current.current));
  useModalDialog(dialogRef, closeRef, returnFocusRef);

  const count = photos.length;
  const photo = photos[index];
  const large = largest(photo);
  const go = (step) => onIndexChange((index + step + count) % count);

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    } else if (count > 1 && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      go(event.key === 'ArrowLeft' ? -1 : 1);
    } else {
      trapTab(event, dialogRef.current);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="photo-viewer"
      aria-modal="true"
      aria-labelledby={titleId}
      onKeyDown={handleKeyDown}
      onCancel={(event) => {
        // Native Escape: React closes it, so the state and the dialog never disagree.
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
    >
      <div className="photo-viewer__panel">
        <div className="photo-viewer__bar">
          <h2 id={titleId} className="photo-viewer__title">
            Ảnh gian hàng {stallName}
          </h2>
          <p className="photo-viewer__position" aria-live="polite">
            Ảnh {index + 1} / {count}
          </p>
          <button ref={closeRef} type="button" className="photo-viewer__close" aria-label="Đóng" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <figure className="photo-viewer__figure">
          <img
            key={photo.id}
            className="photo-viewer__image"
            src={large.url}
            srcSet={srcSet(photo)}
            sizes="100vw"
            width={large.width}
            height={large.height}
            alt={photoAlt(photo, index, count, stallName)}
            decoding="async"
          />
          {photo.caption && <figcaption className="photo-viewer__caption">{photo.caption}</figcaption>}
        </figure>
        {count > 1 && (
          <div className="photo-viewer__nav">
            <button type="button" className="photo-viewer__step" aria-label="Ảnh trước" onClick={() => go(-1)}>
              <Icon name="chevron-left" />
            </button>
            <button type="button" className="photo-viewer__step" aria-label="Ảnh sau" onClick={() => go(1)}>
              <Icon name="chevron-right" />
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
