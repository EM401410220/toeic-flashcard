import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { resetFlashcardDbForTests } from '../lib/db/flashcardDb';

describe('Module 5 UI (LiteReader 1T Mining & AiPracticeModal Integration)', () => {
  beforeEach(async () => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    await resetFlashcardDbForTests();
  });

  it('opens LiteReader from Dashboard and routes 1-tap saves to toeic_context_pool_v1 (existing BASE_VOCAB) or toeic_custom_vocab_v1 (new word)', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    await user.click(screen.getByRole('tab', { name: /Sổ tay/i }));
    await user.click(screen.getByTestId('open-lite-reader-btn'));

    const modal = screen.getByTestId('lite-reader-modal');
    expect(modal).toBeInTheDocument();

    const textarea = within(modal).getByLabelText(
      /Nội dung văn bản hoặc phụ đề/i,
    );
    fireEvent.change(textarea, {
      target: {
        value: 'We stipulate clear rules. They adopt hyperledger.',
      },
    });

    // 1) Mine existing BASE_VOCAB word 'stipulate' -> toeic_context_pool_v1 without duplicating customVocab
    await user.click(within(modal).getByRole('button', { name: 'stipulate' }));
    await user.click(within(modal).getByTestId('reader-save-card-btn'));

    const contextPool = JSON.parse(
      localStorage.getItem('toeic_context_pool_v1') ?? '{}',
    ) as Record<string, string[]>;
    expect(contextPool.stipulate).toContain('We stipulate clear rules.');
    expect(localStorage.getItem('toeic_custom_vocab_v1')).toBeNull();

    // 2) Mine brand-new word 'hyperledger' -> toeic_custom_vocab_v1
    await user.click(
      within(modal).getByRole('button', { name: 'hyperledger' }),
    );
    const meaningInput = within(modal).getByLabelText(
      /Nghĩa tiếng Việt khi lưu/i,
    );
    await user.clear(meaningInput);
    await user.type(meaningInput, 'sổ cái phân tán');
    await user.click(within(modal).getByTestId('reader-save-card-btn'));

    const customVocab = JSON.parse(
      localStorage.getItem('toeic_custom_vocab_v1') ?? '[]',
    ) as Array<{ word: string; example_en: string }>;
    expect(customVocab).toHaveLength(1);
    expect(customVocab[0]?.word).toBe('hyperledger');
    expect(customVocab[0]?.example_en).toBe('They adopt hyperledger.');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('lite-reader-modal')).not.toBeInTheDocument();
  });

  it('opens AiPracticeModal from Dashboard in Mock mode and closes on Escape', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    await user.click(screen.getByRole('tab', { name: /Sổ tay/i }));
    await user.click(screen.getByTestId('open-ai-practice-btn'));

    const modal = screen.getByTestId('ai-practice-modal');
    expect(modal).toBeInTheDocument();
    expect(within(modal).getByText(/Mock ngoại tuyến/i)).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('ai-practice-modal')).not.toBeInTheDocument();
  });
});
