import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { GoldenTimeDashboard } from './GoldenTimeDashboard';
import type { SrsCardState } from '../types/vocab';

const NOW = 1_700_000_000_000;

describe('GoldenTimeDashboard (5-Level Chart & Thời điểm vàng)', () => {
  it('renders 5 memory level columns with exact counts and Golden Time due CTA when cards are due', async () => {
    const user = userEvent.setup();
    const onReviewNow = vi.fn();
    const srsMap: Record<string, SrsCardState> = {
      'toeic-001': {
        cardId: 'toeic-001',
        level: 1,
        nextReview: NOW - 5000,
        lastReviewedAt: NOW - 600_000,
        lapses: 0,
      },
      'toeic-002': {
        cardId: 'toeic-002',
        level: 3,
        nextReview: NOW - 1000,
        lastReviewedAt: NOW - 86_400_000,
        lapses: 0,
      },
      'toeic-003': {
        cardId: 'toeic-003',
        level: 5,
        nextReview: NOW + 86_400_000,
        lastReviewedAt: NOW,
        lapses: 0,
      },
    };

    render(
      <GoldenTimeDashboard
        srsMap={srsMap}
        now={NOW}
        onStartGoldenReview={onReviewNow}
        onStartFreePractice={vi.fn()}
        onTriggerDemoFastForward={vi.fn()}
      />,
    );

    expect(screen.getByTestId('level-bar-1')).toHaveTextContent('1');
    expect(screen.getByTestId('level-bar-2')).toHaveTextContent('0');
    expect(screen.getByTestId('level-bar-3')).toHaveTextContent('1');
    expect(screen.getByTestId('level-bar-4')).toHaveTextContent('0');
    expect(screen.getByTestId('level-bar-5')).toHaveTextContent('1');

    expect(screen.getByTestId('golden-due-count')).toHaveTextContent('2');
    await user.click(screen.getByRole('button', { name: /Ôn tập ngay/i }));
    expect(onReviewNow).toHaveBeenCalledTimes(1);
  });

  it('shows HH:MM:SS countdown, Free Practice button, and Demo Fast-Forward button when no cards are due yet', async () => {
    const user = userEvent.setup();
    const onFreePractice = vi.fn();
    const onDemo = vi.fn();
    const srsMap: Record<string, SrsCardState> = {
      'toeic-001': {
        cardId: 'toeic-001',
        level: 1,
        nextReview: NOW + 10 * 60 * 1000,
        lastReviewedAt: NOW,
        lapses: 0,
      },
    };

    render(
      <GoldenTimeDashboard
        srsMap={srsMap}
        now={NOW}
        onStartGoldenReview={vi.fn()}
        onStartFreePractice={onFreePractice}
        onTriggerDemoFastForward={onDemo}
      />,
    );

    expect(screen.getByTestId('golden-countdown')).toHaveTextContent(
      '00:10:00',
    );
    await user.click(screen.getByRole('button', { name: /Luyện tập tự do/i }));
    expect(onFreePractice).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: /Chế độ Demo/i }));
    expect(onDemo).toHaveBeenCalledTimes(1);
  });
});
