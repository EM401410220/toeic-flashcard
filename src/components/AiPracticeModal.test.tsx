import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { VocabItem } from '../types/vocab';
import { AiPracticeModal } from './AiPracticeModal';

function makeVocab(id: string, word: string, meaningVi: string): VocabItem {
  return {
    id,
    word,
    ipa: `/${word}/`,
    pos: 'v',
    meaning_vi: meaningVi,
    topic: 'Contracts & Legal',
    level: 600,
    collocations: [`${word} cost`],
    example_en: `We ${word} the cost.`,
    example_vi: meaningVi,
    visual_query: word,
    image_path: '',
    image_fallback_text: word,
    source: 'Test',
  };
}

describe('AiPracticeModal (30s Sentence Check & 5-Turn Roleplay)', () => {
  const targetWords: VocabItem[] = [
    makeVocab('toeic-001', 'reimburse', 'hoàn tiền'),
    makeVocab('toeic-002', 'stipulate', 'quy định'),
    makeVocab('toeic-003', 'allocate', 'phân bổ'),
  ];

  it('checks a sentence in 30s Mock mode and displays strict JSON feedback', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(
      <AiPracticeModal
        isOpen={true}
        targetWords={targetWords}
        contextPool={{ reimburse: ['Please reimburse my flight ticket.'] }}
        onClose={onClose}
      />,
    );

    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText(/Mock ngoại tuyến/i)).toBeInTheDocument();

    const input = screen.getByLabelText(/Nhập câu thực hành của bạn/i);
    await user.type(
      input,
      'Our department will reimburse your hotel expenses.',
    );
    await user.click(screen.getByRole('button', { name: /Chấm câu ngay/i }));

    const result = await screen.findByTestId('sentence-check-result');
    expect(result).toHaveTextContent(/Tự nhiên/i);
    expect(result).toHaveTextContent(/reimburse/i);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('runs 5-turn workplace roleplay and auto-checks off target words via containsTargetWord', async () => {
    const user = userEvent.setup();

    render(
      <AiPracticeModal
        isOpen={true}
        targetWords={targetWords}
        contextPool={{}}
        onClose={vi.fn()}
      />,
    );

    await user.click(
      screen.getByRole('tab', { name: /Hội thoại Nhập vai 5 lượt/i }),
    );

    expect(screen.getByTestId('roleplay-turn-counter')).toHaveTextContent(
      'Lượt 0 / 5',
    );
    const checklist = screen.getByTestId('roleplay-word-checklist');
    expect(checklist).toHaveTextContent('reimburse');
    expect(checklist).toHaveTextContent('stipulate');
    expect(checklist).toHaveTextContent('allocate');

    const msgInput = screen.getByLabelText(/Nhập lời thoại tiếng Anh/i);
    await user.type(
      msgInput,
      'The contract stipulates that we reimburse travel expenses.',
    );
    await user.click(screen.getByRole('button', { name: /Gửi lượt/i }));

    expect(
      await screen.findByTestId('roleplay-turn-counter'),
    ).toHaveTextContent('Lượt 1 / 5');
    expect(screen.getByTestId('roleplay-word-reimburse')).toHaveAttribute(
      'data-used',
      'true',
    );
    expect(screen.getByTestId('roleplay-word-stipulate')).toHaveAttribute(
      'data-used',
      'true',
    );
    expect(screen.getByTestId('roleplay-word-allocate')).toHaveAttribute(
      'data-used',
      'false',
    );
  });
});
