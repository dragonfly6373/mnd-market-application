import { ConfigProblem } from '@mnd-market/shared-logic';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axeViolations } from '../testing/a11y.js';
import { ConfigurationError } from './ConfigurationError.jsx';

describe('ConfigurationError', () => {
  it.each(Object.values(ConfigProblem))('explains the %s problem as the page, with its code and no retry', async (problem) => {
    const { container } = render(<ConfigurationError problem={problem} />);
    expect(screen.getByRole('main')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Ứng dụng chưa được cấu hình đúng' })).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain(`Mã lỗi: ${problem}`);
    expect(screen.queryByRole('button')).toBeNull();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('never prints a value that is not a known problem code', () => {
    const { container } = render(<ConfigurationError problem="sk_3f2c9a1e_secret" />);
    expect(container.textContent).not.toContain('sk_3f2c9a1e_secret');
    expect(container.textContent).not.toContain('Mã lỗi');
  });
});
