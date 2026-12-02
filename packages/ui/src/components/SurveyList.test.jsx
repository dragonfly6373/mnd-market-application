import { SurveyProblem } from '@mnd-market/shared-logic';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../testing/a11y.js';
import { SurveyList } from './SurveyList.jsx';

const ITEM = { invitationId: 'inv_1', surveyId: 'sv_1', name: 'Khảo sát sau giao hàng', stallName: 'Cơm Nhà Lan', expiresAt: '2026-11-30T05:30:00Z' };
const renderAnswerLink = (item, label) => <a className="button button--primary" href={`/surveys/${item.surveyId}`}>{label}</a>;
const props = (overrides = {}) => ({ items: [ITEM], complete: true, isLoading: false, error: null, onRetry: vi.fn(), dismissingId: null, dismiss: vi.fn(async () => ({ ok: true, problem: null })), renderAnswerLink, ...overrides });

describe('SurveyList', () => {
  it('lists the survey with its stall and expiry, and passes axe', async () => {
    const { container } = render(<SurveyList {...props()} />);
    const item = within(screen.getByRole('list', { name: 'Khảo sát' })).getByRole('listitem');
    expect(item.textContent).toContain('Khảo sát sau giao hàng');
    expect(item.textContent).toContain('Cơm Nhà Lan');
    expect(item.textContent).toContain('Hạn trả lời: 30/11/2026');
    expect(screen.getByRole('link', { name: 'Trả lời' }).getAttribute('href')).toBe('/surveys/sv_1');
    expect(await axeViolations(container)).toEqual([]);
  });

  it('asks before skipping, and Giữ lại leaves the survey', async () => {
    const user = userEvent.setup();
    const dismiss = vi.fn(async () => ({ ok: true, problem: null }));
    render(<SurveyList {...props({ dismiss })} />);
    await user.click(screen.getByRole('button', { name: 'Bỏ qua khảo sát Khảo sát sau giao hàng' }));
    const dialog = screen.getByRole('dialog', { name: 'Bỏ qua khảo sát?' });
    await user.click(within(dialog).getByRole('button', { name: 'Giữ lại' }));
    expect(dismiss).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Bỏ qua khảo sát Khảo sát sau giao hàng' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Bỏ qua' }));
    await waitFor(() => expect(dismiss).toHaveBeenCalledWith(expect.objectContaining({ invitationId: 'inv_1' })));
  });

  it('says so when the survey was already answered or expired', async () => {
    const user = userEvent.setup();
    render(<SurveyList {...props({ dismiss: vi.fn(async () => ({ ok: false, problem: SurveyProblem.CHANGED })) })} />);
    await user.click(screen.getByRole('button', { name: /^Bỏ qua khảo sát/ }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Bỏ qua' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Khảo sát này đã trả lời hoặc đã hết hạn. Danh sách đã được cập nhật.');
  });

  it('shows the loading, empty, failed and incomplete states', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<SurveyList {...props({ isLoading: true, items: undefined })} />);
    expect(screen.getByRole('status').textContent).toBe('Đang tải khảo sát…');
    rerender(<SurveyList {...props({ items: [] })} />);
    expect(screen.getByText('Bạn chưa có khảo sát nào')).toBeTruthy();
    const onRetry = vi.fn();
    rerender(<SurveyList {...props({ complete: false, onRetry })} />);
    expect(screen.getByRole('status').textContent).toContain('Chưa tải đủ danh sách khảo sát.');
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(onRetry).toHaveBeenCalled();
  });

  it('offers no skip for an always-on survey (no invitation)', () => {
    render(<SurveyList {...props({ items: [{ ...ITEM, invitationId: null }] })} />);
    expect(screen.queryByRole('button', { name: /Bỏ qua/ })).toBeNull();
  });
});
