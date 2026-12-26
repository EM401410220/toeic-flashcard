import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type {
  FsrsCardRecord,
  RecognitionLexiconItem,
  VocabItem,
} from '../types/vocab';
import { LiteReader } from './LiteReader';

function makeVocab(id: string, word: string, meaningVi: string): VocabItem {
  return {
    id,
    word,
    ipa: `/${word}/`,
    pos: 'v',
    meaning_vi: meaningVi,
    topic: 'Contracts & Legal',
    level: 600,
    collocations: [word],
    example_en: `We ${word} it.`,
    example_vi: meaningVi,
    visual_query: word,
    image_path: '',
    image_fallback_text: word,
    source: 'Test',
  };
}

describe('LiteReader (1T / i+1 Sentence Mining)', () => {
  const baseVocab: VocabItem[] = [
    makeVocab('toeic-001', 'contract', 'hợp đồng'),
    makeVocab('toeic-002', 'stipulate', 'quy định rõ'),
  ];
  const fsrsMap: Record<string, FsrsCardRecord> = {
    'toeic-001': {
      cardId: 'toeic-001',
      due: Date.now() + 86_400_000,
      stability: 5,
      difficulty: 5,
      elapsedDays: 1,
      scheduledDays: 5,
      learningSteps: 0,
      reps: 2,
      lapses: 0,
      state: 2,
      lastReview: Date.now() - 86_400_000,
    },
  };
  const recLexicon: RecognitionLexiconItem[] = [];

  it('analyzes pasted text, shows coverage % and 1T filter, and opens click-to-save popover for unknown words', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const onClose = vi.fn();

    render(
      <LiteReader
        isOpen={true}
        allVocab={baseVocab}
        fsrsMap={fsrsMap}
        recognitionLexicon={recLexicon}
        onClose={onClose}
        onSaveMinedWord={onSave}
      />,
    );

    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');

    const textarea = screen.getByLabelText(/Nội dung văn bản hoặc phụ đề/i);
    await user.type(
      textarea,
      'The contract stipulates the terms. We have stipulate and arbitration issues.',
    );

    expect(screen.getByTestId('reader-coverage-badge')).toBeInTheDocument();
    expect(screen.getAllByTestId('reader-1t-badge')).toHaveLength(1);

    // Filter to only 1T sentences
    await user.click(screen.getByTestId('reader-filter-1t-btn'));
    expect(
      screen.queryByRole('button', { name: 'arbitration' }),
    ).not.toBeInTheDocument();

    // Click unknown word 'stipulates' -> popover shows matched meaning from BASE_VOCAB
    await user.click(screen.getByRole('button', { name: 'stipulates' }));
    const popover = screen.getByTestId('reader-word-popover');
    expect(popover).toBeInTheDocument();
    expect(screen.getByLabelText(/Nghĩa tiếng Việt khi lưu/i)).toHaveValue(
      'quy định rõ',
    );

    await user.click(screen.getByTestId('reader-save-card-btn'));
    expect(onSave).toHaveBeenCalledWith({
      word: 'stipulate',
      meaningVi: 'quy định rõ',
      sourceSentence: 'The contract stipulates the terms.',
      existingVocabItem: baseVocab[1],
    });

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('supports uploading .srt subtitle file and mining brand-new custom word', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();

    render(
      <LiteReader
        isOpen={true}
        allVocab={baseVocab}
        fsrsMap={fsrsMap}
        recognitionLexicon={recLexicon}
        onClose={vi.fn()}
        onSaveMinedWord={onSave}
      />,
    );

    const srtContent = [
      '1',
      '00:00:01,000 --> 00:00:03,000',
      '<i>We will procure the supplies today.</i>',
    ].join('\n');
    const file = new File([srtContent], 'meeting.srt', { type: 'text/plain' });
    await user.upload(screen.getByTestId('reader-file-input'), file);

    await user.click(await screen.findByRole('button', { name: 'procure' }));
    const meaningInput = screen.getByLabelText(/Nghĩa tiếng Việt khi lưu/i);
    await user.clear(meaningInput);
    await user.type(meaningInput, 'thu mua');
    await user.click(screen.getByTestId('reader-save-card-btn'));

    expect(onSave).toHaveBeenCalledWith({
      word: 'procure',
      meaningVi: 'thu mua',
      sourceSentence: 'We will procure the supplies today.',
      existingVocabItem: undefined,
    });
  });
});
