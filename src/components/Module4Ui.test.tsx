import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { resetFlashcardDbForTests } from '../lib/db/flashcardDb';

describe('Module 4 UI (Audio-First, Playback Speed, Commute Mode & DataSovereigntyModal)', () => {
  beforeEach(async () => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    await resetFlashcardDbForTests();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('toggles Audio-First mode to hide word behind Hiện chữ, cycles playback speed, and runs Commute Mode bar', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<App />);

    // Cycle playback speed 1.0x -> 1.25x -> 0.75x
    const rateBtn = screen.getByTestId('playback-rate-btn');
    expect(rateBtn).toHaveTextContent('1.0x');
    await user.click(rateBtn);
    expect(rateBtn).toHaveTextContent('1.25x');
    await user.click(rateBtn);
    expect(rateBtn).toHaveTextContent('0.75x');

    // Toggle Audio-First ON -> hides heading 'reimburse' behind Hiện chữ
    await user.click(screen.getByTestId('audio-first-toggle-btn'));
    expect(
      screen.queryByRole('heading', { name: 'reimburse' }),
    ).not.toBeInTheDocument();
    const revealBtn = screen.getByTestId('audio-first-reveal-btn');
    await user.click(revealBtn);
    expect(
      screen.getByRole('heading', { name: 'reimburse' }),
    ).toBeInTheDocument();

    // Start Commute Mode -> shows 4s countdown bar, supports Pause/Resume/Stop
    await user.click(screen.getByTestId('commute-toggle-btn'));
    const bar = screen.getByTestId('commute-mode-bar');
    expect(bar).toHaveTextContent(/4s/);

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(bar).toHaveTextContent(/2s/);

    await user.click(within(bar).getByRole('button', { name: 'Tạm dừng' }));
    expect(bar).toHaveTextContent(/Đã tạm dừng/i);

    await user.click(within(bar).getByRole('button', { name: 'Dừng' }));
    expect(screen.queryByTestId('commute-mode-bar')).not.toBeInTheDocument();
  });

  it('opens DataSovereigntyModal from Dashboard, imports CSV, and closes on Escape', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('tab', { name: /Sổ tay/i }));
    await user.click(screen.getByTestId('open-data-sovereignty-btn'));

    const modal = screen.getByTestId('data-sovereignty-modal');
    expect(modal).toBeInTheDocument();
    expect(within(modal).getByTestId('export-json-btn')).toBeInTheDocument();
    expect(within(modal).getByTestId('export-csv-btn')).toBeInTheDocument();
    expect(within(modal).getByTestId('export-md-btn')).toBeInTheDocument();

    const csvFile = new File(
      ['word,meaning_vi\nsyndicate,"tổ hợp, nghiệp đoàn"'],
      'deck.csv',
      { type: 'text/csv' },
    );
    await user.upload(
      within(modal).getByTestId('sovereignty-file-input'),
      csvFile,
    );
    expect(
      await within(modal).findByTestId('sovereignty-feedback'),
    ).toHaveTextContent(/\+1 từ mới/i);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(
      screen.queryByTestId('data-sovereignty-modal'),
    ).not.toBeInTheDocument();
  });
});
