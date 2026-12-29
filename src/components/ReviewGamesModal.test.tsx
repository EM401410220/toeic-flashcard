import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { VocabItem } from '../types/vocab';
import { AUTO_ADVANCE_MS, ReviewGamesModal } from './ReviewGamesModal';

const CARDS: VocabItem[] = [
  {
    id: 'toeic-001',
    word: 'reimburse',
    ipa: '/ˌriːɪmˈbɜːrs/',
    pos: 'v',
    meaning_en: 'to pay back money to someone who has spent it.',
    meaning_vi: 'hoàn tiền, bồi hoàn chi phí',
    topic: 'Finance, Banking & Accounting',
    level: 750,
    collocations: ['reimburse expenses'],
    example_en: 'The company will reimburse employees for travel expenses.',
    example_vi: 'Công ty sẽ hoàn trả chi phí đi lại cho nhân viên.',
    visual_query: '',
    image_path: '',
    image_fallback_text: 'reimburse',
    source: 'test',
  },
  {
    id: 'toeic-002',
    word: 'deposit',
    ipa: '/dɪˈpɒzɪt/',
    pos: 'v',
    meaning_en: 'to put money into a bank account.',
    meaning_vi: 'gửi tiền vào tài khoản',
    topic: 'Finance, Banking & Accounting',
    level: 450,
    collocations: ['deposit cash'],
    example_en: 'Branches must deposit daily cash earnings before five.',
    example_vi: 'Các chi nhánh phải nộp tiền mặt trước năm giờ.',
    visual_query: '',
    image_path: '',
    image_fallback_text: 'deposit',
    source: 'test',
  },
  {
    id: 'toeic-003',
    word: 'deduct',
    ipa: '/dɪˈdʌkt/',
    pos: 'v',
    meaning_en: 'to take away an amount from a total.',
    meaning_vi: 'khấu trừ',
    topic: 'Finance, Banking & Accounting',
    level: 600,
    collocations: ['deduct tax'],
    example_en: 'Payroll will deduct taxes automatically.',
    example_vi: 'Bộ phận lương sẽ tự động khấu trừ thuế.',
    visual_query: '',
    image_path: '',
    image_fallback_text: 'deduct',
    source: 'test',
  },
  {
    id: 'toeic-004',
    word: 'withdraw',
    ipa: '/wɪðˈdrɔː/',
    pos: 'v',
    meaning_en: 'to take money out of a bank account.',
    meaning_vi: 'rút tiền',
    topic: 'Finance, Banking & Accounting',
    level: 450,
    collocations: ['withdraw cash'],
    example_en: 'Customers can withdraw cash at any partner ATM.',
    example_vi: 'Khách hàng có thể rút tiền mặt tại cây ATM đối tác.',
    visual_query: '',
    image_path: '',
    image_fallback_text: 'withdraw',
    source: 'test',
  },
];

describe('ReviewGamesModal (Zero-Config Instant Play & Auto-Advance)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('launches directly into gameplay without a setup screen and auto-advances after a correct answer', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const onRecordResult = vi.fn();
    const onSpeakText = vi.fn();

    render(
      <ReviewGamesModal
        isOpen={true}
        learnedCards={[CARDS[0]!]}
        dueCards={[CARDS[0]!]}
        allVocab={CARDS}
        onClose={vi.fn()}
        onSpeakText={onSpeakText}
        onRecordResult={onRecordResult}
      />,
    );

    // Zero setup clicks: question is already rendered immediately on open
    expect(screen.getByTestId('review-game-question')).toBeInTheDocument();
    expect(screen.getByTestId('review-game-scope-chip')).toHaveTextContent(
      /Thời điểm vàng/i,
    );

    // 1-tap mode switch directly into Missing Letters
    await user.click(screen.getByTestId('game-mode-missing_letters'));
    expect(screen.getByTestId('missing-letters-display')).toBeInTheDocument();

    const input = screen.getByTestId('game-text-input');
    await user.type(input, 'reimburse');
    await user.click(screen.getByTestId('game-submit-text-btn'));

    expect(screen.getByTestId('game-answer-feedback')).toHaveTextContent(
      /Chính xác!/i,
    );
    expect(screen.getByTestId('auto-advance-bar')).toBeInTheDocument();
    expect(onRecordResult).toHaveBeenCalledWith(CARDS[0], true);
    expect(onSpeakText).toHaveBeenCalledWith('reimburse');

    // Auto-advances straight to summary without needing a manual "Next" click
    act(() => {
      vi.advanceTimersByTime(AUTO_ADVANCE_MS + 50);
    });
    expect(screen.getByTestId('review-game-summary')).toHaveTextContent(
      /Hoàn thành 1 \/ 1 câu/i,
    );
  });

  it('switches to Multiple Choice in 1 tap, pauses on wrong answers, and closes cleanly on Escape', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(
      <ReviewGamesModal
        isOpen={true}
        learnedCards={[CARDS[0]!]}
        dueCards={[]}
        allVocab={CARDS}
        onClose={onClose}
        onSpeakText={vi.fn()}
      />,
    );

    await user.click(screen.getByTestId('game-mode-multiple_choice'));

    expect(screen.getByTestId('game-option-0')).toBeInTheDocument();
    expect(screen.getByTestId('game-option-3')).toBeInTheDocument();

    await user.click(screen.getByTestId('game-option-0'));
    expect(screen.getByTestId('game-answer-feedback')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
