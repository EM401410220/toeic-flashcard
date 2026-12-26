import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { FlashcardDeck } from './FlashcardDeck';
import type { AppSettings, VocabItem } from '../types/vocab';

const SAMPLE_DECK: VocabItem[] = [
  {
    id: 'toeic-001',
    word: 'reimburse',
    ipa: '/ˌriːɪmˈbɜːrs/',
    pos: 'v',
    meaning_vi: 'hoàn tiền, bồi hoàn chi phí',
    topic: 'Finance, Banking & Accounting',
    level: 750,
    collocations: ['reimburse expenses', 'reimburse employees'],
    example_en:
      'The company will reimburse employees for all approved business travel expenses.',
    example_vi:
      'Công ty sẽ hoàn trả cho nhân viên toàn bộ chi phí công tác đã được phê duyệt.',
    visual_query: 'business expense receipt cash refund',
    image_path: '/assets/images/toeic-001.webp',
    image_fallback_text: 'reimburse',
    source: 'test',
  },
  {
    id: 'toeic-002',
    word: 'account',
    ipa: '/əˈkaʊnt/',
    pos: 'n',
    meaning_vi: 'tài khoản ngân hàng',
    topic: 'Finance, Banking & Accounting',
    level: 450,
    collocations: ['open a bank account', 'checking account'],
    example_en: 'Please transfer the fee to our corporate bank account.',
    example_vi: 'Vui lòng chuyển phí vào tài khoản ngân hàng doanh nghiệp.',
    visual_query: 'bank account smartphone card',
    image_path: '/assets/images/toeic-002.webp',
    image_fallback_text: 'account',
    source: 'test',
  },
  {
    id: 'toeic-003',
    word: 'budget',
    ipa: '/ˈbʌdʒɪt/',
    pos: 'n',
    meaning_vi: 'ngân sách, kinh phí dự kiến',
    topic: 'Finance, Banking & Accounting',
    level: 450,
    collocations: ['annual budget', 'within budget'],
    example_en: 'The team finished the campaign well within budget.',
    example_vi: 'Nhóm đã hoàn thành chiến dịch nằm gọn trong ngân sách.',
    visual_query: 'budget coin stacks calculator',
    image_path: '/assets/images/toeic-003.webp',
    image_fallback_text: 'budget',
    source: 'test',
  },
];

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  accent: 'en-US',
  autoSpeak: false,
  showImage: true,
};

describe('FlashcardDeck & 3D Flashcard (Framer Motion)', () => {
  it('renders 3D flip card with Front/Back content, stack cards behind, and minimalist clean layout', () => {
    render(
      <FlashcardDeck
        cards={SAMPLE_DECK}
        currentIndex={0}
        isFlipped={false}
        settings={DEFAULT_SETTINGS}
        sentences={{}}
        onFlip={vi.fn()}
        onSwipeResult={vi.fn()}
        onSpeakText={vi.fn()}
        onToggleAccent={vi.fn()}
        onToggleAutoSpeak={vi.fn()}
      />,
    );

    expect(
      screen.getByRole('heading', { name: 'reimburse' }),
    ).toBeInTheDocument();
    expect(screen.getByText('/ˌriːɪmˈbɜːrs/')).toBeInTheDocument();
    expect(screen.queryByText(/Chạm để lật thẻ/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Nghĩa tiếng Việt/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Câu ví dụ TOEIC/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/TOEIC 750/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.queryByText(/Ẩn ảnh|Hiện ảnh/i)).not.toBeInTheDocument();
    expect(screen.getByTestId('flashcard-3d-scene')).toHaveStyle({
      perspective: '1000px',
    });
    expect(screen.getAllByTestId('stacked-card-behind')).toHaveLength(2);
  });

  it('flips on tap (< 8px move) but does NOT flip when pointer drags >= 8px', () => {
    const onFlip = vi.fn();
    const onSpeakText = vi.fn();

    render(
      <FlashcardDeck
        cards={SAMPLE_DECK}
        currentIndex={0}
        isFlipped={false}
        settings={DEFAULT_SETTINGS}
        sentences={{}}
        onFlip={onFlip}
        onSwipeResult={vi.fn()}
        onSpeakText={onSpeakText}
        onToggleAccent={vi.fn()}
        onToggleAutoSpeak={vi.fn()}
      />,
    );

    // 1. Dragging >= 8px must NOT flip
    const cardSurface = screen.getByTestId('flashcard-tap-surface');
    fireEvent.pointerDown(cardSurface, { clientX: 100, clientY: 100 });
    fireEvent.pointerMove(cardSurface, { clientX: 118, clientY: 102 });
    fireEvent.pointerUp(cardSurface, { clientX: 118, clientY: 102 });
    fireEvent.click(cardSurface);
    expect(onFlip).not.toHaveBeenCalled();

    // 2. Clean tap (< 8px movement) flips card
    fireEvent.pointerDown(cardSurface, { clientX: 100, clientY: 100 });
    fireEvent.pointerMove(cardSurface, { clientX: 103, clientY: 101 });
    fireEvent.pointerUp(cardSurface, { clientX: 103, clientY: 101 });
    fireEvent.click(cardSurface);
    expect(onFlip).toHaveBeenCalledTimes(1);
  });

  it('triggers forgot / remembered via quick action buttons and speaks full example sentence on Back', async () => {
    const user = userEvent.setup();
    const onSwipeResult = vi.fn();
    const onSpeakText = vi.fn();
    const onFlip = vi.fn();

    render(
      <FlashcardDeck
        cards={SAMPLE_DECK}
        currentIndex={0}
        isFlipped={true}
        settings={DEFAULT_SETTINGS}
        sentences={{ 'toeic-001': 'We reimburse travel costs.' }}
        onFlip={onFlip}
        onSwipeResult={onSwipeResult}
        onSpeakText={onSpeakText}
        onToggleAccent={vi.fn()}
        onToggleAutoSpeak={vi.fn()}
      />,
    );

    // Speak full example sentence on Back without flipping
    await user.click(screen.getByLabelText('Phát âm câu ví dụ'));
    expect(onSpeakText).toHaveBeenCalledWith(SAMPLE_DECK[0]!.example_en);
    expect(onFlip).not.toHaveBeenCalled();

    // Quick action buttons below deck
    await user.click(screen.getByRole('button', { name: /Chưa thuộc/i }));
    expect(onSwipeResult).toHaveBeenCalledWith(SAMPLE_DECK[0], 'forgot');

    await user.click(screen.getByRole('button', { name: /Đã thuộc/i }));
    expect(onSwipeResult).toHaveBeenCalledWith(SAMPLE_DECK[0], 'remembered');
  });

  it('omits extended metadata section on back face for ultra-minimalist layout', () => {
    const extendedCard: VocabItem = {
      ...SAMPLE_DECK[0]!,
      id: 'toeic-145',
      word: 'breach of contract',
      tier: 'extended_900',
      entry_type: 'collocation',
      word_forms: ['breach (v/n)'],
      synonyms: ['contract violation'],
      confusing_pairs: ['branch (chi nhánh)'],
      register_note: 'Formal / Legal',
    };

    render(
      <FlashcardDeck
        cards={[extendedCard]}
        currentIndex={0}
        isFlipped={true}
        settings={DEFAULT_SETTINGS}
        sentences={{}}
        onFlip={vi.fn()}
        onSwipeResult={vi.fn()}
        onSpeakText={vi.fn()}
        onToggleAccent={vi.fn()}
        onToggleAutoSpeak={vi.fn()}
      />,
    );

    expect(screen.queryByTestId('card-extended-meta')).not.toBeInTheDocument();
  });
});
