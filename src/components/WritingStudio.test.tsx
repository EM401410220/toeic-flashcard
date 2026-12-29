import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VocabItem } from '../types/vocab';
import { WritingStudio } from './WritingStudio';

const LEARNED_CARDS: VocabItem[] = [
  {
    id: 'toeic-001',
    word: 'reimburse',
    ipa: '/ˌriːɪmˈbɜːrs/',
    pos: 'v',
    meaning_en: 'to pay back money spent',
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
    word: 'invoice',
    ipa: '/ˈɪnvɔɪs/',
    pos: 'n',
    meaning_en: 'a bill for goods or services',
    meaning_vi: 'hóa đơn thanh toán',
    topic: 'Finance, Banking & Accounting',
    level: 450,
    collocations: ['submit an invoice'],
    example_en: 'Please submit an invoice before Friday.',
    example_vi: 'Vui lòng gửi hóa đơn trước thứ Sáu.',
    visual_query: '',
    image_path: '',
    image_fallback_text: 'invoice',
    source: 'test',
  },
  {
    id: 'toeic-003',
    word: 'budget',
    ipa: '/ˈbʌdʒɪt/',
    pos: 'n',
    meaning_en: 'a financial plan',
    meaning_vi: 'ngân sách',
    topic: 'Finance, Banking & Accounting',
    level: 450,
    collocations: ['annual budget'],
    example_en: 'The department reviewed its annual budget carefully.',
    example_vi: 'Phòng ban đã xem xét kỹ ngân sách hằng năm.',
    visual_query: '',
    image_path: '',
    image_fallback_text: 'budget',
    source: 'test',
  },
];

describe('WritingStudio component', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('auto-generates a prompt from learned words, switches levels in 1 tap, highlights used target words live, and shows scored error corrections', async () => {
    const user = userEvent.setup({ delay: null });
    const onReinforceWords = vi.fn();

    render(
      <WritingStudio
        learnedCards={LEARNED_CARDS}
        allVocab={LEARNED_CARDS}
        onSpeakText={vi.fn()}
        onReinforceWords={onReinforceWords}
        evaluateOptions={{ useLanguageTool: false }}
      />,
    );

    expect(screen.getByTestId('writing-studio')).toBeInTheDocument();

    // Switch to Basic (2 target words) in 1 tap
    await user.click(screen.getByTestId('writing-level-basic'));
    expect(screen.getByTestId('writing-level-basic')).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    const textarea = screen.getByTestId('writing-textarea');
    await user.type(
      textarea,
      'i want to discuss about the invoice and reimburse the travel budget soon',
    );

    // Target word chips light up live when matched in draft
    const usedChips = screen
      .getAllByTestId(/^writing-target-word-/)
      .filter((el) => el.getAttribute('data-used') === 'true');
    expect(usedChips.length).toBe(2);

    await user.click(screen.getByTestId('writing-grade-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('writing-result-panel')).toBeInTheDocument();
    });
    expect(screen.getByTestId('writing-total-score')).toHaveTextContent(
      /\/ 100/,
    );
    expect(screen.getByTestId('writing-issues-list')).toHaveTextContent(
      /discuss about/i,
    );
    expect(screen.getByTestId('writing-suggested-revision')).toHaveTextContent(
      /I want to discuss the invoice/i,
    );
  });
});
