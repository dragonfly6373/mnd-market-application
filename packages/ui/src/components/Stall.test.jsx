import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axeViolations } from '../testing/a11y.js';
import { ListingCard, ListingResults } from './Discovery.jsx';
import { StallHeader } from './Stall.jsx';

const OPEN = {
  id: 'stl_1',
  storeId: 'st_1',
  clusterId: 'cl_1',
  name: 'Cơm Nhà Lan',
  locationLabel: 'Block B, Kiot 03',
  fulfillmentModes: ['SELF_DELIVERY', 'PICKUP'],
  todayHours: { opening: '10:00', closing: '14:00' },
  operatingNow: true,
};
const LISTING = { id: 'p1', title: 'Cơm gà xối mỡ', imageUrl: null, price: 45000, stallId: 'stl_1', stallName: 'Cơm Nhà Lan', operatingNow: true, fulfillmentModes: [] };

describe('StallHeader', () => {
  it('shows the name as the page heading, the location label, today’s hours, selling now, and the fulfillment modes', async () => {
    const { container } = render(
      <section aria-labelledby="t">
        <StallHeader stall={OPEN} titleId="t" />
      </section>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Cơm Nhà Lan' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Cơm Nhà Lan' })).toBeTruthy();
    expect(screen.getByText('Block B, Kiot 03')).toBeTruthy();
    expect(screen.getByText('Hôm nay mở cửa 10:00 – 14:00')).toBeTruthy();
    expect(screen.getByText('Đang bán')).toBeTruthy();
    expect(within(screen.getByRole('list', { name: 'Cách nhận món' })).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Giao tận nơi', 'Tự đến lấy']);
    expect(screen.queryByText(/chưa mở bán lúc này/)).toBeNull();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('names the cluster a self-delivering stall delivers in, once it is known (ADR-008 D1)', async () => {
    const { container, rerender } = render(<StallHeader stall={OPEN} titleId="t" clusterName="Ehome 3" />);
    const modes = () => within(screen.getByRole('list', { name: 'Cách nhận món' })).getAllByRole('listitem');
    expect(modes().map((li) => li.textContent)).toEqual(['Giao trong Ehome 3', 'Tự đến lấy']);
    expect(modes()[0].querySelector('.mdi-map-marker-radius')).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);
    rerender(<StallHeader stall={{ ...OPEN, fulfillmentModes: ['PICKUP'] }} titleId="t" clusterName="Ehome 3" />);
    expect(modes().map((li) => li.textContent)).toEqual(['Tự đến lấy']);
    rerender(<StallHeader stall={OPEN} titleId="t" clusterName={null} />);
    expect(modes().map((li) => li.textContent)).toEqual(['Giao tận nơi', 'Tự đến lấy']);
  });

  it('says why a closed stall is not selling and when to come back', async () => {
    const { container, rerender } = render(<StallHeader stall={{ ...OPEN, operatingNow: false }} titleId="t" />);
    expect(screen.getByText('Chưa mở bán')).toBeTruthy();
    expect(screen.getByText('Gian hàng chưa mở bán lúc này. Bạn có thể đặt món trong giờ mở cửa 10:00 – 14:00.')).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);

    rerender(<StallHeader stall={{ ...OPEN, operatingNow: false, todayHours: null, locationLabel: '', fulfillmentModes: [] }} titleId="t" />);
    expect(screen.getByText('Hôm nay không mở cửa')).toBeTruthy();
    expect(screen.getByText('Hôm nay gian hàng không mở bán. Vui lòng quay lại sau.')).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Cách nhận món' })).toBeNull();
  });
});

describe('listing cards with a stall link and on the stall page', () => {
  it('renders the stall name through the app’s link', () => {
    render(<ListingCard listing={LISTING} renderStallName={(l) => <a href={`/stalls/${l.stallId}`}>{l.stallName}</a>} />);
    expect(screen.getByRole('link', { name: 'Cơm Nhà Lan' }).getAttribute('href')).toBe('/stalls/stl_1');
  });

  it('leaves out the stall name and badge inside the stall, and words its empty state', () => {
    const { rerender } = render(<ListingResults listings={[LISTING]} inStall />);
    const card = within(screen.getByRole('list', { name: 'Món ăn' })).getByRole('article');
    expect(within(card).queryByText('Cơm Nhà Lan')).toBeNull();
    expect(within(card).queryByText('Đang bán')).toBeNull();
    rerender(<ListingResults listings={[]} inStall />);
    expect(screen.getByText('Gian hàng chưa có món nào')).toBeTruthy();
  });
});
