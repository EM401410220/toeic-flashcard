import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import vocabData from './data/vocab.json';

describe('TOEIC Flashcard Minimalist App (Phase 4)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('renders top filter bar, pure numeric counter, and front visual recall card', () => {
    render(<App />);

    expect(screen.getByLabelText('Lọc chủ đề')).toBeInTheDocument();
    expect(screen.getByLabelText('Lọc mốc điểm')).toBeInTheDocument();
    expect(screen.getByTestId('card-counter').textContent).toBe(
      `1 / ${vocabData.length}`,
    );
    expect(
      screen.getByRole('heading', { name: 'reimburse' }),
    ).toBeInTheDocument();
    expect(screen.getByText('/ˌriːɪmˈbɜːrs/')).toBeInTheDocument();
  });

  it('switches between Due SRS and Shuffle mode and imports JSON backup via file input', async () => {
    const user = userEvent.setup();
    render(<App />);

    const shuffleBtn = screen.getByRole('button', { name: /Lộn xộn/i });
    await user.click(shuffleBtn);
    expect(shuffleBtn).toHaveAttribute('aria-pressed', 'true');

    const backupPayload = JSON.stringify({
      version: 1,
      exportedAt: '2026-12-21T00:00:00.000Z',
      srs: {},
      sentences: { 'toeic-001': 'Imported backup sentence with reimburse.' },
      settings: {
        theme: 'dark',
        accent: 'en-US',
        autoSpeak: false,
        showImage: true,
      },
    });
    const file = new File([backupPayload], 'backup.json', {
      type: 'application/json',
    });
    const fileInput = screen.getByTestId('import-file-input');
    await user.upload(fileInput, file);

    expect(await screen.findByRole('status')).toHaveTextContent(
      /Đã nhập JSON/i,
    );
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('displays Cambridge-style English definition on front face and omits removed sentence-writing section', () => {
    render(<App />);

    expect(screen.getByTestId('card-meaning-en')).toHaveTextContent(
      /to pay back money to someone/i,
    );
    expect(
      screen.getByRole('link', {
        name: /Tra từ reimburse trên Cambridge Dictionary/i,
      }),
    ).toHaveAttribute(
      'href',
      'https://dictionary.cambridge.org/dictionary/english/reimburse',
    );
    expect(
      screen.queryByLabelText('Ô đặt câu chủ động'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText('Đặt câu theo Collocation'),
    ).not.toBeInTheDocument();
  });

  it('flips on Space and rates SRS on ArrowRight', () => {
    render(<App />);

    // Press Space to flip card
    fireEvent.keyDown(window, { key: ' ' });
    expect(screen.getByTestId('card-back')).toHaveAttribute(
      'aria-hidden',
      'false',
    );
    expect(
      screen.getByText(/hoàn tiền, bồi hoàn chi phí/i),
    ).toBeInTheDocument();

    // Press ArrowRight (Đã thuộc) to rate via SRS and advance to next card
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(
      screen.getByRole('heading', { name: 'account' }),
    ).toBeInTheDocument();

    const srs = JSON.parse(
      localStorage.getItem('toeic_srs_v1') ?? '{}',
    ) as Record<string, { level: number; nextReview: number }>;
    expect(srs['toeic-001']?.level).toBe(1);
    expect(srs['toeic-001']?.nextReview).toBeGreaterThan(Date.now());
  });

  it('filters by topic and score level, toggles Dark Mode, switches US/UK voice, and handles image fallback', async () => {
    const user = userEvent.setup();
    const speakSpy = vi.fn();
    const cancelSpy = vi.fn();
    class FakeUtterance {
      text: string;
      lang = '';
      rate = 1;
      constructor(t: string) {
        this.text = t;
      }
    }
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      configurable: true,
      value: FakeUtterance,
    });
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: { speak: speakSpy, cancel: cancelSpy, getVoices: () => [] },
    });

    render(<App />);

    // Filter topic = Contracts & Legal (12 cards) and level = 900 (3 cards)
    await user.selectOptions(
      screen.getByLabelText('Lọc chủ đề'),
      'Contracts & Legal',
    );
    const contractsCount = vocabData.filter(
      (item) => item.topic === 'Contracts & Legal',
    ).length;
    expect(screen.getByTestId('card-counter').textContent).toBe(
      `1 / ${contractsCount}`,
    );

    const contracts900Count = vocabData.filter(
      (item) => item.topic === 'Contracts & Legal' && item.level === 900,
    ).length;
    await user.selectOptions(screen.getByLabelText('Lọc mốc điểm'), '900');
    expect(screen.getByTestId('card-counter').textContent).toBe(
      `1 / ${contracts900Count}`,
    );
    expect(
      screen.getByRole('heading', { name: 'stipulate' }),
    ).toBeInTheDocument();

    // Toggle Dark Mode
    await user.click(screen.getByLabelText('Chuyển chế độ Sáng/Tối'));
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    // Switch accent US -> UK and press R shortcut
    const accentBtn = screen.getByLabelText('Chuyển giọng đọc US/UK');
    expect(accentBtn).toHaveTextContent('US');
    await user.click(accentBtn);
    expect(accentBtn).toHaveTextContent('UK');

    fireEvent.keyDown(window, { key: 'r' });
    expect(speakSpy).toHaveBeenCalled();

    // Verify no images or image toggles exist on cards
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.queryByText(/Ẩn ảnh|Hiện ảnh/i)).not.toBeInTheDocument();
  });

  it('closes auto-hide TopBar when tapping outside or switching tabs', async () => {
    const user = userEvent.setup();
    render(<App />);

    const topBar = screen.getByTestId('auto-hide-topbar');
    expect(topBar).toHaveAttribute('data-visible', 'false');

    // Reveal TopBar via top handle
    await user.click(screen.getByLabelText('Hiện thanh công cụ'));
    expect(topBar).toHaveAttribute('data-visible', 'true');

    // Pointer down outside TopBar closes it immediately (essential for mobile touch)
    fireEvent.pointerDown(screen.getByRole('heading', { name: 'reimburse' }));
    expect(topBar).toHaveAttribute('data-visible', 'false');

    // Reveal again and switch tab -> auto-closes so TopBar doesn't overlap Dashboard
    await user.click(screen.getByLabelText('Hiện thanh công cụ'));
    expect(topBar).toHaveAttribute('data-visible', 'true');
    await user.click(screen.getByRole('tab', { name: /Sổ tay/i }));
    expect(topBar).toHaveAttribute('data-visible', 'false');
  });
});
