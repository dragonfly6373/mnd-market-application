import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axeViolations } from '../testing/a11y.js';
import { RatingSummary, Stars, formatAverage, ratingLabel } from './Rating.jsx';

describe('formatAverage and ratingLabel', () => {
  it('uses a comma and one decimal', () => {
    expect(formatAverage(4.46)).toBe('4,5');
    expect(formatAverage(5)).toBe('5,0');
    expect(ratingLabel({ count: 37, average: 4.46 })).toBe('4,5 trên 5, 37 đánh giá');
    expect(ratingLabel({ count: 0, average: null })).toBe('Chưa có đánh giá');
  });
});

describe('Stars', () => {
  const names = (container) => [...container.querySelectorAll('.stars__star')].map((el) => [...el.classList].find((c) => c.startsWith('mdi-') && c !== 'mdi'));
  it('fills to the nearest half', () => {
    expect(names(render(<Stars value={4.46} />).container)).toEqual(['mdi-star', 'mdi-star', 'mdi-star', 'mdi-star', 'mdi-star-half-full']);
    expect(names(render(<Stars value={1.2} />).container)).toEqual(['mdi-star', 'mdi-star-outline', 'mdi-star-outline', 'mdi-star-outline', 'mdi-star-outline']);
  });
  it('is hidden from assistive technology', () => {
    expect(render(<Stars value={3} />).container.querySelector('.stars').getAttribute('aria-hidden')).toBe('true');
  });
});

describe('RatingSummary', () => {
  it('has one accessible name with the average and the count', async () => {
    const { container } = render(<RatingSummary summary={{ count: 37, average: 4.46 }} />);
    expect(screen.getByRole('img', { name: '4,5 trên 5, 37 đánh giá' })).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);
  });
  it('says there is none, without stars', async () => {
    const { container } = render(<RatingSummary summary={{ count: 0, average: null }} />);
    expect(screen.getByRole('img', { name: 'Chưa có đánh giá' })).toBeTruthy();
    expect(container.querySelector('.stars')).toBeNull();
    expect(await axeViolations(container)).toEqual([]);
  });
  it('renders nothing while the summary is unknown', () => {
    expect(render(<RatingSummary summary={undefined} />).container.firstChild).toBeNull();
    expect(render(<RatingSummary summary={null} />).container.firstChild).toBeNull();
  });
});
