import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import vocabData from './data/vocab.json';
import {
  persistReviewLogsToDb,
  resetFlashcardDbForTests,
} from './lib/db/flashcardDb';
import type { FsrsCardRecord, ReviewLogEntry, VocabItem } from './types/vocab';

const BASE_VOCAB = vocabData as VocabItem[];

describe('App Batch B Regression Tests', () => {
  beforeEach(async () => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    await resetFlashcardDbForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('Commute Mode hides TopBar on start, cancels speech on Stop/Pause, speaks next card on Thẻ tiếp, and stops on dashboard', async () => {
    const user = userEvent.setup({ delay: null });
    const spokenTexts: string[] = [];
    const cancelSpy = vi.fn();

    class FakeUtterance {
      text: string;
      lang = '';
      rate = 1;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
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
      value: {
        speak: (u: FakeUtterance) => {
          spokenTexts.push(u.text);
        },
        cancel: cancelSpy,
        getVoices: () => [],
      },
    });

    render(<App />);

    // Open TopBar, click Rảnh tay -> TopBar auto-hides so it never covers commute-mode-bar
    await user.click(screen.getByLabelText('Hiện thanh công cụ'));
    expect(screen.getByTestId('auto-hide-topbar')).toHaveAttribute(
      'data-visible',
      'true',
    );
    await user.click(screen.getByTestId('commute-toggle-btn'));
    expect(screen.getByTestId('auto-hide-topbar')).toHaveAttribute(
      'data-visible',
      'false',
    );
    expect(screen.getByTestId('commute-mode-bar')).toBeInTheDocument();
    expect(spokenTexts[spokenTexts.length - 1]).toBe('reimburse');

    // Pause immediately cancels active speech
    const cancelsBeforePause = cancelSpy.mock.calls.length;
    await user.click(
      within(screen.getByTestId('commute-mode-bar')).getByRole('button', {
        name: 'Tạm dừng',
      }),
    );
    expect(cancelSpy.mock.calls.length).toBeGreaterThan(cancelsBeforePause);
    await user.click(
      within(screen.getByTestId('commute-mode-bar')).getByRole('button', {
        name: 'Tiếp tục',
      }),
    );

    const countBeforeNext = spokenTexts.length;
    await user.click(
      within(screen.getByTestId('commute-mode-bar')).getByRole('button', {
        name: 'Thẻ tiếp',
      }),
    );

    expect(spokenTexts.length).toBeGreaterThan(countBeforeNext);
    expect(spokenTexts[spokenTexts.length - 1]).toBe('account');
    expect(
      screen.getByRole('heading', { name: 'account' }),
    ).toBeInTheDocument();

    // Switching to dashboard stops Commute Mode and cancels speech cleanly
    const cancelsBeforeDash = cancelSpy.mock.calls.length;
    await user.click(screen.getByRole('tab', { name: /Sổ tay/i }));
    expect(screen.queryByTestId('commute-mode-bar')).not.toBeInTheDocument();
    expect(cancelSpy.mock.calls.length).toBeGreaterThan(cancelsBeforeDash);

    await user.click(screen.getByRole('tab', { name: /Học thẻ/i }));
    expect(screen.queryByTestId('commute-mode-bar')).not.toBeInTheDocument();
    expect(screen.getByTestId('commute-toggle-btn')).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('exports all >5000 hydrated reviewLogs in JSON backup without 5000-entry truncation', async () => {
    const user = userEvent.setup({ delay: null });
    const totalLogs = 5050;
    const baseTime = 1_700_000_000_000;
    const largeLogs: ReviewLogEntry[] = Array.from(
      { length: totalLogs },
      (_, idx) => ({
        id: `hydrated-log-${idx}`,
        card_id: 'toeic-001',
        rating: 3,
        review_time: baseTime + idx,
        response_latency_ms: 950,
        elapsed_days: 1,
        scheduled_days: 3,
        state_before: 1,
        stability_after: 4,
        difficulty_after: 5,
      }),
    );
    await persistReviewLogsToDb(largeLogs);

    let capturedBlob: Blob | null = null;
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn((blob: Blob) => {
      capturedBlob = blob;
      return 'blob:test-export';
    });
    URL.revokeObjectURL = vi.fn();

    try {
      render(<App />);

      // Wait for Dexie hydration to populate >5000 reviewLogs into React state
      await user.click(screen.getByRole('tab', { name: /Sổ tay/i }));
      await waitFor(() => {
        expect(screen.getByTestId('micro-floor-status')).toBeInTheDocument();
      });
      // Give startup hydration promise microtasks a moment to settle
      await waitFor(
        async () => {
          capturedBlob = null;
          await user.click(
            screen.getByRole('button', { name: 'Xuất JSON sao lưu' }),
          );
          expect(capturedBlob).not.toBeNull();
          const text = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result ?? ''));
            reader.onerror = () => reject(new Error('read failed'));
            reader.readAsText(capturedBlob!, 'utf-8');
          });
          const parsed = JSON.parse(text) as { reviewLogs?: ReviewLogEntry[] };
          expect(parsed.reviewLogs).toHaveLength(totalLogs);
        },
        { timeout: 5000 },
      );
    } finally {
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
    }
  });

  it('captures recall latency at card flip time and resets timers on 1-card Again rating', () => {
    let fakeNow = 1_700_000_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => fakeNow);

    // Leave only toeic-001 active in the study queue
    const fsrsMap: Record<string, FsrsCardRecord> = {};
    for (const item of BASE_VOCAB) {
      if (item.id !== 'toeic-001') {
        fsrsMap[item.id] = {
          cardId: item.id,
          due: fakeNow + 86_400_000,
          stability: 5,
          difficulty: 5,
          elapsedDays: 1,
          scheduledDays: 5,
          learningSteps: 0,
          reps: 1,
          lapses: 0,
          state: 2,
          lastReview: fakeNow - 86_400_000,
          suspended: true,
        };
      }
    }
    localStorage.setItem('toeic_fsrs_v1', JSON.stringify(fsrsMap));

    render(<App />);
    expect(screen.getByTestId('card-counter').textContent).toBe('1 / 1');

    // Attempt 1: Flip after 1200ms, linger 5000ms reading back face, then rate 1 (Again)
    fakeNow += 1200;
    fireEvent.keyDown(window, { key: ' ' });
    fakeNow += 5000;
    fireEvent.keyDown(window, { key: '1' });

    // Attempt 2 on the same single card: Flip after 900ms, linger 2000ms, then rate 3 (Good)
    fakeNow += 900;
    fireEvent.keyDown(window, { key: ' ' });
    fakeNow += 2000;
    fireEvent.keyDown(window, { key: '3' });

    const logs = JSON.parse(
      localStorage.getItem('toeic_review_logs_v1') ?? '[]',
    ) as ReviewLogEntry[];
    expect(logs).toHaveLength(2);
    expect(logs[0]?.response_latency_ms).toBe(1200);
    expect(logs[1]?.response_latency_ms).toBe(900);
  });
});
