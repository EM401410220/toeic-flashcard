import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { FsrsCardRecord, ReviewLogEntry, VocabItem } from '../types/vocab';
import { CardTable } from './CardTable';

const NOW = 1_700_000_000_000;
const DAY_MS = 24 * 60 * 60 * 1000;

function makeCards(count: number): VocabItem[] {
  return Array.from({ length: count }, (_, idx) => {
    const n = idx + 1;
    return {
      id: `toeic-${String(n).padStart(3, '0')}`,
      word: idx === 0 ? 'reimburse' : idx === 1 ? 'stipulate' : `word-${n}`,
      ipa: `/w${n}/`,
      pos: 'n',
      meaning_vi:
        idx === 0 ? 'hoàn tiền' : idx === 1 ? 'quy định' : `nghĩa ${n}`,
      topic: 'Finance, Banking & Accounting',
      level: 600,
      collocations: [],
      example_en: `Example sentence ${n}.`,
      example_vi: `Câu ví dụ ${n}.`,
      visual_query: `word-${n}`,
      image_path: '',
      image_fallback_text: `word-${n}`,
      source: 'test',
    };
  });
}

function makeFsrs(
  cardId: string,
  overrides: Partial<FsrsCardRecord> = {},
): FsrsCardRecord {
  return {
    cardId,
    due: NOW + DAY_MS,
    stability: 5,
    difficulty: 5,
    elapsedDays: 1,
    scheduledDays: 5,
    learningSteps: 0,
    reps: 2,
    lapses: 0,
    state: 2,
    lastReview: NOW - DAY_MS,
    ...overrides,
  };
}

describe('CardTable (Module 3 Power Workspace)', () => {
  it('paginates 50 rows per page across large decks and supports instant search + filters', async () => {
    const user = userEvent.setup({ delay: null });
    const cards = makeCards(65);
    const fsrsMap: Record<string, FsrsCardRecord> = {
      'toeic-001': makeFsrs('toeic-001', {
        stability: 12,
        tags: ['finance'],
      }),
      'toeic-002': makeFsrs('toeic-002', {
        stability: 1.2,
        state: 1,
        lapses: 5,
        isLeech: true,
        tags: ['legal'],
      }),
      'toeic-003': makeFsrs('toeic-003', {
        stability: 25,
        suspended: true,
      }),
    };
    const logs: ReviewLogEntry[] = [
      {
        id: 'log-1',
        card_id: 'toeic-001',
        rating: 3,
        review_time: NOW - 1000,
        response_latency_ms: 4200,
        elapsed_days: 1,
        scheduled_days: 5,
        state_before: 2,
        stability_after: 12,
        difficulty_after: 5,
      },
    ];

    render(
      <CardTable
        cards={cards}
        fsrsMap={fsrsMap}
        logs={logs}
        onBulkAddTag={vi.fn()}
        onBulkSuspend={vi.fn()}
        onBulkResetFsrs={vi.fn()}
      />,
    );

    // Page 1 shows 50 rows + header row = 51 rows, counter shows 1 / 2
    expect(screen.getByTestId('card-table-page-info')).toHaveTextContent(
      'Trang 1 / 2',
    );
    expect(screen.getAllByRole('row')).toHaveLength(51);

    await user.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(screen.getByTestId('card-table-page-info')).toHaveTextContent(
      'Trang 2 / 2',
    );
    expect(screen.getAllByRole('row')).toHaveLength(16);

    // Search resets to page 1 and matches word/meaning/IPA
    await user.type(screen.getByLabelText('Tìm kiếm thẻ'), 'hoàn tiền');
    expect(screen.getAllByRole('row')).toHaveLength(2);
    expect(screen.getByText('reimburse')).toBeInTheDocument();

    // Clear search and test status = leech
    await user.clear(screen.getByLabelText('Tìm kiếm thẻ'));
    await user.selectOptions(
      screen.getByLabelText('Lọc trạng thái thẻ'),
      'leech',
    );
    expect(screen.getByText('stipulate')).toBeInTheDocument();
    expect(screen.queryByText('reimburse')).not.toBeInTheDocument();

    // Status = slow
    await user.selectOptions(
      screen.getByLabelText('Lọc trạng thái thẻ'),
      'slow',
    );
    expect(screen.getByText('reimburse')).toBeInTheDocument();
    expect(screen.queryByText('stipulate')).not.toBeInTheDocument();

    // Stability S >= 21d
    await user.selectOptions(
      screen.getByLabelText('Lọc trạng thái thẻ'),
      'all',
    );
    await user.selectOptions(screen.getByLabelText('Lọc độ bền S'), '>=21d');
    expect(screen.getByText('word-3')).toBeInTheDocument();

    // Tag filter
    await user.selectOptions(screen.getByLabelText('Lọc độ bền S'), 'all');
    await user.selectOptions(screen.getByLabelText('Lọc theo nhãn'), 'legal');
    expect(screen.getByText('stipulate')).toBeInTheDocument();
    expect(screen.queryByText('reimburse')).not.toBeInTheDocument();
  });

  it('triggers bulk tag, suspend/unsuspend, and reset FSRS actions on selected cards', async () => {
    const user = userEvent.setup({ delay: null });
    const onBulkAddTag = vi.fn();
    const onBulkSuspend = vi.fn();
    const onBulkResetFsrs = vi.fn();
    const cards = makeCards(3);

    render(
      <CardTable
        cards={cards}
        fsrsMap={{
          'toeic-001': makeFsrs('toeic-001'),
          'toeic-002': makeFsrs('toeic-002', { suspended: true }),
        }}
        logs={[]}
        onBulkAddTag={onBulkAddTag}
        onBulkSuspend={onBulkSuspend}
        onBulkResetFsrs={onBulkResetFsrs}
      />,
    );

    await user.click(screen.getByLabelText('Chọn reimburse'));
    await user.click(screen.getByLabelText('Chọn stipulate'));

    expect(screen.getByTestId('card-table-bulk-bar')).toHaveTextContent(
      'Đã chọn 2 thẻ',
    );

    await user.type(screen.getByLabelText('Nhãn hàng loạt'), 'part-5');
    await user.click(screen.getByRole('button', { name: 'Gán nhãn' }));
    expect(onBulkAddTag).toHaveBeenCalledWith(
      ['toeic-001', 'toeic-002'],
      'part-5',
    );

    await user.click(screen.getByRole('button', { name: 'Tạm ẩn' }));
    expect(onBulkSuspend).toHaveBeenCalledWith(
      ['toeic-001', 'toeic-002'],
      true,
    );

    await user.click(screen.getByRole('button', { name: 'Bỏ ẩn' }));
    expect(onBulkSuspend).toHaveBeenCalledWith(
      ['toeic-001', 'toeic-002'],
      false,
    );

    await user.click(screen.getByRole('button', { name: 'Đặt lại FSRS' }));
    expect(onBulkResetFsrs).toHaveBeenCalledWith(['toeic-001', 'toeic-002']);
  });
});
