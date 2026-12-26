import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import vocabData from '../data/vocab.json';
import { ShortcutFooter } from './ShortcutFooter';

describe('Module 3 UI (Progressive Disclosure, Consistency Summary, Shortcuts & CardTable Integration)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('renders updated ShortcutFooter labels without stale SM-2 or W hints', () => {
    render(<ShortcutFooter />);
    expect(screen.getByText(/1–4/)).toBeInTheDocument();
    expect(screen.getByText(/FSRS/)).toBeInTheDocument();
    expect(screen.getByText(/Ghi chú/)).toBeInTheDocument();
    expect(screen.queryByText(/SM-2/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Viết câu/)).not.toBeInTheDocument();
  });

  it('opens quick-note modal on E key (guarded inside modal), saves note, and rates 1/3 in 2-button study mode', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    // Press E -> opens quick note modal for reimburse
    fireEvent.keyDown(window, { key: 'e' });
    const modal = screen.getByTestId('quick-note-modal');
    expect(modal).toHaveTextContent('reimburse');

    const textarea = within(modal).getByLabelText('Nội dung ghi chú thẻ');
    // Typing 'e' inside textarea must NOT re-trigger global E shortcut
    await user.type(textarea, 're- + imburse');
    await user.click(
      within(modal).getByRole('button', { name: 'Lưu ghi chú' }),
    );

    expect(screen.queryByTestId('quick-note-modal')).not.toBeInTheDocument();
    const prefs = JSON.parse(
      localStorage.getItem('toeic_study_prefs_v1') ?? '{}',
    ) as { customNotes?: Record<string, string> };
    expect(prefs.customNotes?.['toeic-001']).toBe('re- + imburse');

    // Press 3 (Good) in 2-button mode -> rates toeic-001 and advances to account
    fireEvent.keyDown(window, { key: '3' });
    expect(
      screen.getByRole('heading', { name: 'account' }),
    ).toBeInTheDocument();

    // Press 1 (Again) -> logs rating 1 on toeic-002 and advances to budget
    fireEvent.keyDown(window, { key: '1' });
    expect(screen.getByRole('heading', { name: 'budget' })).toBeInTheDocument();
    const logs = JSON.parse(
      localStorage.getItem('toeic_review_logs_v1') ?? '[]',
    ) as Array<{ card_id: string; rating: number }>;
    expect(logs.some((l) => l.card_id === 'toeic-001' && l.rating === 3)).toBe(
      true,
    );
    expect(logs.some((l) => l.card_id === 'toeic-002' && l.rating === 1)).toBe(
      true,
    );
  });

  it('persists Tier 2 toggle, supports Quick Capture, and excludes suspended cards from study queue', async () => {
    const user = userEvent.setup({ delay: null });
    const { unmount } = render(<App />);

    await user.click(screen.getByRole('tab', { name: /Sổ tay/i }));

    // Tier 1 is visible; Tier 2 is collapsed by default
    expect(screen.getByTestId('tier1-daily-launch')).toBeInTheDocument();
    expect(screen.getByTestId('consistency-summary')).toBeInTheDocument();
    expect(
      screen.queryByTestId('card-table-workspace'),
    ).not.toBeInTheDocument();

    // Quick Capture adds custom word
    await user.type(
      screen.getByLabelText('Thu nạp nhanh từ tiếng Anh'),
      'microlearning',
    );
    await user.type(screen.getByLabelText('Nghĩa tiếng Việt'), 'học tập vi mô');
    await user.click(screen.getByRole('button', { name: /Lưu thẻ/i }));
    const customVocab = JSON.parse(
      localStorage.getItem('toeic_custom_vocab_v1') ?? '[]',
    ) as Array<{ word: string }>;
    expect(customVocab.some((c) => c.word === 'microlearning')).toBe(true);

    // Toggle Tier 2 open -> reveals CardTable & persists tier2Open
    await user.click(screen.getByTestId('toggle-tier2-btn'));
    expect(screen.getByTestId('card-table-workspace')).toBeInTheDocument();

    // Suspend 'reimburse' via CardTable
    await user.click(screen.getByLabelText('Chọn reimburse'));
    await user.click(screen.getByRole('button', { name: 'Tạm ẩn' }));

    // Switch back to Study tab -> reimburse is excluded (total = 2880 + 1 custom - 1 suspended = 2880)
    await user.click(screen.getByRole('tab', { name: /Học thẻ/i }));
    expect(
      screen.queryByRole('heading', { name: 'reimburse' }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('card-counter').textContent).toBe(
      `1 / ${vocabData.length}`,
    );

    // Unmount and remount -> tier2Open stays persisted as true
    unmount();
    render(<App />);
    await user.click(screen.getByRole('tab', { name: /Sổ tay/i }));
    expect(screen.getByTestId('card-table-workspace')).toBeInTheDocument();
  });
});
