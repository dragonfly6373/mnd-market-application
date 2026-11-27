import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { axeViolations } from '../testing/a11y.js';
import { StallPhotos } from './StallPhotos.jsx';

const BASE = 'https://media.example.vn/local-market/stall-photos';
const photo = (n, caption, width = 800, height = 600) => ({
  id: `ph_${n}`,
  caption,
  url: `${BASE}/ph_${n}/800`,
  width,
  height,
  sizes: [
    { width, height, url: `${BASE}/ph_${n}/800` },
    { width: width * 2, height: height * 2, url: `${BASE}/ph_${n}/1600` },
  ],
});
const PHOTOS = [photo(1, 'Quầy bánh mì'), photo(2, null, 600, 800), photo(3, 'Bàn ghế')];

const thumbnails = () => within(screen.getByRole('region', { name: 'Ảnh gian hàng' })).getAllByRole('button');
const viewer = () => screen.getByRole('dialog', { name: 'Ảnh gian hàng Bếp Cô Ba' });

describe('StallPhotos (ADR-008 D4, E02-T18)', () => {
  it('shows nothing without photos', () => {
    const { container, rerender } = render(<StallPhotos photos={[]} stallName="Bếp Cô Ba" />);
    expect(container.innerHTML).toBe('');
    rerender(<StallPhotos photos={undefined} stallName="Bếp Cô Ba" />);
    expect(container.innerHTML).toBe('');
  });

  it('lists each photo as a button around a lazy image with its size and renditions', async () => {
    const { container } = render(<StallPhotos photos={PHOTOS} stallName="Bếp Cô Ba" />);
    expect(thumbnails().map((b) => b.getAttribute('aria-label'))).toEqual([
      'Xem ảnh lớn: Quầy bánh mì',
      'Xem ảnh lớn: Ảnh gian hàng Bếp Cô Ba 2',
      'Xem ảnh lớn: Bàn ghế',
    ]);
    const image = container.querySelectorAll('img')[1];
    expect(Object.fromEntries(['src', 'width', 'height', 'loading', 'decoding', 'alt'].map((name) => [name, image.getAttribute(name)]))).toEqual({
      src: `${BASE}/ph_2/800`,
      width: '600',
      height: '800',
      loading: 'lazy',
      decoding: 'async',
      alt: '',
    });
    expect(image.getAttribute('srcset')).toBe(`${BASE}/ph_2/800 600w, ${BASE}/ph_2/1600 1200w`);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('opens the viewer on the tapped photo; previous and next wrap, by button and arrow key', async () => {
    const user = userEvent.setup();
    const { container } = render(<StallPhotos photos={PHOTOS} stallName="Bếp Cô Ba" />);
    await user.click(thumbnails()[1]);

    const dialog = viewer();
    const shown = () => within(dialog).getByRole('img');
    expect(within(dialog).getByText('Ảnh 2 / 3')).toBeTruthy();
    expect(shown().getAttribute('alt')).toBe('Ảnh gian hàng Bếp Cô Ba 2');
    expect(shown().getAttribute('src')).toBe(`${BASE}/ph_2/1600`);
    expect(shown().getAttribute('width')).toBe('1200');
    expect(dialog.querySelector('figcaption')).toBeNull();
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Đóng' }));
    expect(await axeViolations(container)).toEqual([]);

    await user.click(within(dialog).getByRole('button', { name: 'Ảnh sau' }));
    expect(within(dialog).getByText('Ảnh 3 / 3')).toBeTruthy();
    expect(shown().getAttribute('alt')).toBe('Bàn ghế');
    expect(within(dialog).getByText('Bàn ghế', { selector: 'figcaption' })).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Ảnh sau' }));
    expect(within(dialog).getByText('Ảnh 1 / 3')).toBeTruthy();
    await user.keyboard('{ArrowLeft}');
    expect(within(dialog).getByText('Ảnh 3 / 3')).toBeTruthy();
    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(within(dialog).getByText('Ảnh 2 / 3')).toBeTruthy();
  });

  it('keeps focus inside, and on Escape or "Đóng" returns it to the photo on screen', async () => {
    const user = userEvent.setup();
    render(<StallPhotos photos={PHOTOS} stallName="Bếp Cô Ba" />);
    await user.click(thumbnails()[0]);
    const buttons = within(viewer()).getAllByRole('button');
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(['Đóng', 'Ảnh trước', 'Ảnh sau']);
    await user.tab();
    await user.tab();
    expect(document.activeElement).toBe(buttons[2]);
    await user.tab();
    expect(document.activeElement).toBe(buttons[0]);
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(buttons[2]);

    await user.keyboard('{ArrowRight}{ArrowRight}');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(thumbnails()[2]);

    await user.click(thumbnails()[1]);
    await user.click(within(viewer()).getByRole('button', { name: 'Đóng' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(thumbnails()[1]);
  });

  it('a single photo: no number in its name, and no previous or next', async () => {
    const user = userEvent.setup();
    render(<StallPhotos photos={[photo(1, null)]} stallName="Cơm Nhà Lan" />);
    expect(thumbnails()[0].getAttribute('aria-label')).toBe('Xem ảnh lớn: Ảnh gian hàng Cơm Nhà Lan');
    await user.click(thumbnails()[0]);
    const dialog = screen.getByRole('dialog', { name: 'Ảnh gian hàng Cơm Nhà Lan' });
    expect(within(dialog).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Đóng']);
    expect(within(dialog).getByText('Ảnh 1 / 1')).toBeTruthy();
    await user.keyboard('{ArrowRight}');
    expect(within(dialog).getByText('Ảnh 1 / 1')).toBeTruthy();
  });
});
