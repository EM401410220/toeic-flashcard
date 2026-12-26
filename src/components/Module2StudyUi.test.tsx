import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { FlashcardDeck } from './FlashcardDeck';
import { FluencySprintBar } from './FluencySprintBar';
import { LeechClinicModal } from './LeechClinicModal';
import type {
  AppSettings,
  FsrsCardRecord,
  StudyPreferences,
  VocabItem,
} from '../types/vocab';

const SAMPLE_CARD: VocabItem = {
  id: 'toeic-001',
  word: 'reimburse',
  ipa: '/ˌriːɪmˈbɜːrs/',
  pos: 'v',
  meaning_en: 'to pay back money to someone',
  meaning_vi: 'hoàn tiền, bồi hoàn chi phí',
  topic: 'Finance, Banking & Accounting',
  level: 750,
  collocations: ['reimburse expenses'],
  example_en: 'The company will reimburse employees for travel costs.',
  example_vi: 'Công ty sẽ hoàn trả chi phí đi lại cho nhân viên.',
  visual_query: 'receipt',
  image_path: '',
  image_fallback_text: 'reimburse',
  source: 'test',
  word_forms: ['reimbursement (n)'],
  synonyms: ['refund'],
  confusing_pairs: ['disburse'],
  register_note: 'Formal / Business',
};

const LOOKALIKE_CARD: VocabItem = {
  ...SAMPLE_CARD,
  id: 'toeic-099',
  word: 'disburse',
  meaning_vi: 'chi trả, giải ngân',
};

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  accent: 'en-US',
  autoSpeak: false,
  showImage: false,
};

function makeFsrs(
  cardId: string,
  overrides: Partial<FsrsCardRecord> = {},
): FsrsCardRecord {
  return {
    cardId,
    due: 1_700_000_000_000,
    stability: 4,
    difficulty: 5,
    elapsedDays: 1,
    scheduledDays: 3,
    learningSteps: 0,
    reps: 3,
    lapses: 0,
    state: 2,
    lastReview: 1_699_900_000_000,
    ...overrides,
  };
}

describe('Module 2 UI Components (Productive Stages, Lexical Drawer, Leech Clinic, Fluency Sprint)', () => {
  it('hides target word in Productive Stage 2 Cloze & Stage 3 Typing until submitted and supports collapsed Hồ sơ từ điển', async () => {
    const user = userEvent.setup();
    const prefs: StudyPreferences = {
      deckGoal: 'productive',
      stageOverrides: {},
      customNotes: { 'toeic-001': 're- (lại) + imburse (ví tiền)' },
    };

    const { rerender } = render(
      <FlashcardDeck
        cards={[SAMPLE_CARD]}
        currentIndex={0}
        isFlipped={false}
        settings={DEFAULT_SETTINGS}
        studyPrefs={prefs}
        fsrsMap={{ 'toeic-001': makeFsrs('toeic-001', { stability: 4 }) }}
        onFlip={vi.fn()}
        onSwipeResult={vi.fn()}
        onSpeakText={vi.fn()}
        onToggleAccent={vi.fn()}
        onToggleAutoSpeak={vi.fn()}
      />,
    );

    // Stage 2 Cloze hides front heading & IPA until submitted
    expect(screen.getByTestId('stage-2-cloze')).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'reimburse' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('/ˌriːɪmˈbɜːrs/')).not.toBeInTheDocument();

    await user.type(
      screen.getByLabelText('Điền từ vào chỗ trống'),
      'reimburse',
    );
    await user.click(screen.getByRole('button', { name: 'Kiểm tra' }));
    expect(
      screen.getByRole('heading', { name: 'reimburse' }),
    ).toBeInTheDocument();
    expect(screen.getByText('/ˌriːɪmˈbɜːrs/')).toBeInTheDocument();
    expect(screen.getByTestId('typing-eval-result')).toHaveTextContent(
      /Chính xác/i,
    );

    // Stage 3 Typing accepts Levenshtein distance = 1 with diff highlight
    rerender(
      <FlashcardDeck
        cards={[SAMPLE_CARD]}
        currentIndex={0}
        isFlipped={false}
        settings={DEFAULT_SETTINGS}
        studyPrefs={prefs}
        fsrsMap={{ 'toeic-001': makeFsrs('toeic-001', { stability: 12 }) }}
        onFlip={vi.fn()}
        onSwipeResult={vi.fn()}
        onSpeakText={vi.fn()}
        onToggleAccent={vi.fn()}
        onToggleAutoSpeak={vi.fn()}
      />,
    );

    expect(screen.getByTestId('stage-3-typing')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Gõ chính tả từ vựng'), 'reimburs');
    await user.click(screen.getByRole('button', { name: 'Kiểm tra' }));
    expect(screen.getByTestId('typing-eval-result')).toHaveTextContent(
      /Gần đúng/i,
    );

    // Back face has collapsed-by-default Hồ sơ từ điển
    rerender(
      <FlashcardDeck
        cards={[SAMPLE_CARD]}
        currentIndex={0}
        isFlipped={true}
        settings={DEFAULT_SETTINGS}
        studyPrefs={prefs}
        fsrsMap={{ 'toeic-001': makeFsrs('toeic-001', { stability: 12 }) }}
        onFlip={vi.fn()}
        onSwipeResult={vi.fn()}
        onSpeakText={vi.fn()}
        onToggleAccent={vi.fn()}
        onToggleAutoSpeak={vi.fn()}
      />,
    );

    expect(screen.queryByTestId('card-extended-meta')).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('lexical-profile-drawer'),
    ).not.toBeInTheDocument();
    await user.click(screen.getByTestId('toggle-lexical-profile-btn'));
    const drawer = screen.getByTestId('lexical-profile-drawer');
    expect(drawer).toHaveTextContent('reimbursement (n)');
    expect(drawer).toHaveTextContent('disburse');
    expect(drawer).toHaveTextContent('re- (lại) + imburse (ví tiền)');
  });

  it('renders LeechClinicModal with 4 one-tap tools and closes on Escape', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onSplitCard = vi.fn();
    const onSetStageOverride = vi.fn();
    const onSaveMnemonicNote = vi.fn();

    render(
      <LeechClinicModal
        isOpen={true}
        leechCards={[SAMPLE_CARD]}
        allVocab={[SAMPLE_CARD, LOOKALIKE_CARD]}
        fsrsMap={{
          'toeic-001': makeFsrs('toeic-001', { lapses: 5, isLeech: true }),
        }}
        studyPrefs={{
          deckGoal: 'receptive',
          stageOverrides: {},
          customNotes: {},
        }}
        onClose={onClose}
        onSplitCard={onSplitCard}
        onSetStageOverride={onSetStageOverride}
        onSaveMnemonicNote={onSaveMnemonicNote}
      />,
    );

    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');

    await user.click(screen.getByRole('button', { name: /Xem từ dễ nhầm/i }));
    expect(screen.getByTestId('leech-similar-toeic-001')).toHaveTextContent(
      'disburse',
    );

    await user.click(screen.getByRole('button', { name: /Tách thẻ nhỏ/i }));
    expect(onSplitCard).toHaveBeenCalledWith(SAMPLE_CARD);

    await user.click(
      screen.getByRole('button', { name: /Chuyển sang Cloze/i }),
    );
    expect(onSetStageOverride).toHaveBeenCalledWith('toeic-001', 2);

    await user.type(
      screen.getByLabelText('Mẹo nhớ cho từ reimburse'),
      'Nhớ cặp reimburse - refund',
    );
    await user.click(screen.getByRole('button', { name: 'Lưu mẹo nhớ' }));
    expect(onSaveMnemonicNote).toHaveBeenCalledWith(
      'toeic-001',
      'Nhớ cặp reimburse - refund',
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders FluencySprintBar timer and fast-recall counter', async () => {
    const user = userEvent.setup();
    const onStop = vi.fn();
    render(
      <FluencySprintBar
        secondsRemaining={75}
        fastRecallCount={4}
        reviewedCount={6}
        totalCards={12}
        onStop={onStop}
      />,
    );

    expect(screen.getByTestId('fluency-sprint-bar')).toHaveTextContent('01:15');
    expect(screen.getByTestId('fluency-fast-count')).toHaveTextContent(
      '< 2s: 4',
    );
    await user.click(screen.getByRole('button', { name: /Kết thúc/i }));
    expect(onStop).toHaveBeenCalledTimes(1);
  });
});
