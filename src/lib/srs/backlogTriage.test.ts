import { createElement } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BacklogTriageBanner } from '../../components/BacklogTriageBanner';
import type { FsrsCardRecord, VocabItem } from '../../types/vocab';
import {
  buildBacklogTriageQueue,
  buildDailySessionQueue,
  detectBacklog,
} from './backlogTriage';

const NOW = 1_735_000_000_000;
const DAY_MS = 24 * 60 * 60 * 1000;

function makeCard(id: string): VocabItem {
  return {
    id,
    word: `word-${id}`,
    ipa: '/w/',
    pos: 'n',
    meaning_vi: 'nghĩa',
    topic: 'Office & Administration',
    level: 600,
    collocations: ['word'],
    example_en: `Example ${id}.`,
    example_vi: `Ví dụ ${id}.`,
    visual_query: 'office',
    image_path: '',
    image_fallback_text: id,
    source: 'test',
  };
}

describe('backlogTriage (Backlog detection & Descending Retrievability sort)', () => {
  it('detects backlog only when overdue learned cards > 50', () => {
    const fsrsMap: Record<string, FsrsCardRecord> = {};
    for (let i = 1; i <= 50; i += 1) {
      fsrsMap[`c-${i}`] = {
        cardId: `c-${i}`,
        due: NOW - 1000,
        stability: 5,
        difficulty: 5,
        elapsedDays: 5,
        scheduledDays: 5,
        learningSteps: 0,
        reps: 2,
        lapses: 0,
        state: 2,
        lastReview: NOW - 5 * DAY_MS,
      };
    }

    expect(detectBacklog(fsrsMap, NOW).isBacklog).toBe(false);

    fsrsMap['c-51'] = { ...fsrsMap['c-1']!, cardId: 'c-51' };
    const detected = detectBacklog(fsrsMap, NOW);
    expect(detected.overdueCount).toBe(51);
    expect(detected.isBacklog).toBe(true);
  });

  it('locks new cards to 0, caps at 60-80, and sorts overdue cards by Descending Retrievability', () => {
    const cards: VocabItem[] = Array.from({ length: 90 }, (_, idx) =>
      makeCard(`c-${idx + 1}`),
    );
    const fsrsMap: Record<string, FsrsCardRecord> = {};

    // Cards c-1..c-75 are overdue with varying stability -> varying retrievability
    // c-76..c-90 are brand new (unlearned) -> must NOT appear in triage queue
    for (let i = 1; i <= 75; i += 1) {
      const stability = i <= 10 ? 30 : 2; // higher stability after same elapsed time = higher R!
      fsrsMap[`c-${i}`] = {
        cardId: `c-${i}`,
        due: NOW - 1000,
        stability,
        difficulty: 5,
        elapsedDays: 3,
        scheduledDays: 2,
        learningSteps: 0,
        reps: 2,
        lapses: 0,
        state: 2,
        lastReview: NOW - 3 * DAY_MS,
      };
    }

    const triageQueue = buildBacklogTriageQueue(cards, fsrsMap, NOW, 65);
    expect(triageQueue).toHaveLength(65);
    // All new cards (c-76..c-90) are locked out
    expect(triageQueue.some((c) => Number(c.id.split('-')[1]) > 75)).toBe(
      false,
    );
    // Highest retrievability cards (c-1..c-10, stability=30) must appear first!
    expect(
      triageQueue.slice(0, 10).every((c) => Number(c.id.split('-')[1]) <= 10),
    ).toBe(true);

    // buildDailySessionQueue respects backlogRescueActive vs normal dailyNewCardLimit
    const normalDaily = buildDailySessionQueue(cards, fsrsMap, NOW, {
      backlogRescueActive: false,
      backlogDailyLimit: 70,
      dailyNewCardLimit: 5,
    });
    expect(normalDaily).toHaveLength(75 + 5);

    // Enrolled New card (state=0 in fsrsMap) must surface ahead of un-enrolled New cards
    const withEnrolled = {
      ...fsrsMap,
      'c-88': {
        cardId: 'c-88',
        due: NOW,
        stability: 0,
        difficulty: 0,
        elapsedDays: 0,
        scheduledDays: 0,
        learningSteps: 0,
        reps: 0,
        lapses: 0,
        state: 0 as const,
        lastReview: null,
      },
    };
    const dailyWithEnrolled = buildDailySessionQueue(cards, withEnrolled, NOW, {
      backlogRescueActive: false,
      backlogDailyLimit: 70,
      dailyNewCardLimit: 1,
    });
    expect(dailyWithEnrolled[dailyWithEnrolled.length - 1]?.id).toBe('c-88');
  });

  it('renders BacklogTriageBanner when overdue > 50 and toggles rescue mode', () => {
    const onToggle = vi.fn();
    render(
      createElement(BacklogTriageBanner, {
        overdueCount: 55,
        backlogRescueActive: false,
        backlogDailyLimit: 70,
        onToggleBacklogRescue: onToggle,
      }),
    );

    expect(screen.getByTestId('backlog-triage-banner')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('toggle-backlog-rescue-btn'));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});
