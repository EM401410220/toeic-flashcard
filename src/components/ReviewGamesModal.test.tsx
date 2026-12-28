import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { VocabItem } from '../types/vocab';
import { ReviewGamesModal } from './ReviewGamesModal';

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

describe('ReviewGamesModal', () => {
  it('runs a complete Missing Letters round on learned cards, records FSRS feedback, and shows summary', async () => {
    const user = userEvent.setup();
    const onRecordResult = vi.fn();

    render(
      <ReviewGamesModal
        isOpen={true}
        learnedCards={[CARDS[0]!]}
        dueCards={[CARDS[0]!]}
        allVocab={CARDS}
        onClose={vi.fn()}
        onSpeakText={vi.fn()}
        onRecordResult={onRecordResult}
      />,
    );

    await user.click(screen.getByTestId('game-mode-missing_letters'));
    await user.click(screen.getByTestId('start-review-game-btn'));

    expect(screen.getByTestId('missing-letters-display')).toBeInTheDocument();
    const input = screen.getByTestId('game-text-input');
    await user.type(input, 'reimburse');
    await user.click(screen.getByTestId('game-submit-text-btn'));

    expect(screen.getByTestId('game-answer-feedback')).toHaveTextContent(
      /Chính xác!/i,
    );
    expect(onRecordResult).toHaveBeenCalledWith(CARDS[0], true);

    await user.click(screen.getByTestId('game-next-btn'));
    expect(screen.getByTestId('review-game-summary')).toHaveTextContent(
      /Hoàn thành 1 \/ 1 câu/i,
    );
  });

  it('supports Multiple Choice mode and closes cleanly on Escape', async () => {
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
    await user.click(screen.getByTestId('start-review-game-btn'));

    expect(screen.getByTestId('game-option-0')).toBeInTheDocument();
    expect(screen.getByTestId('game-option-3')).toBeInTheDocument();

    await user.click(screen.getByTestId('game-option-0'));
    expect(screen.getByTestId('game-answer-feedback')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
