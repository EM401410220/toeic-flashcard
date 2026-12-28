import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  MessageSquare,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import {
  checkSentence,
  getCachedOrPoolExamples,
  runRoleplayTurn,
  type AiClientConfig,
  type RoleplayTurnResult,
  type SentenceCheckResult,
} from '../lib/ai/aiClient';
import type { ContextPool, VocabItem } from '../types/vocab';

export interface AiPracticeModalProps {
  isOpen: boolean;
  targetWords: readonly VocabItem[];
  contextPool: ContextPool;
  aiConfig?: AiClientConfig;
  onClose: () => void;
}

type AiTab = 'sentence' | 'roleplay';

const WORKPLACE_SCENARIOS = [
  'Thương lượng điều khoản hợp đồng với đối tác',
  'Báo cáo tiến độ dự án và ngân sách phòng ban',
  'Xử lý yêu cầu hoàn tiền và khiếu nại khách hàng',
] as const;

interface RoleplayEntry {
  turn: number;
  userMessage: string;
  result: RoleplayTurnResult;
}

export function AiPracticeModal({
  isOpen,
  targetWords,
  contextPool,
  aiConfig,
  onClose,
}: AiPracticeModalProps) {
  const [activeTab, setActiveTab] = useState<AiTab>('sentence');
  const [selectedWordId, setSelectedWordId] = useState<string>(
    () => targetWords[0]?.id ?? '',
  );
  const [sentenceInput, setSentenceInput] = useState<string>('');
  const [sentenceResult, setSentenceResult] =
    useState<SentenceCheckResult | null>(null);
  const [sentenceError, setSentenceError] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState<boolean>(false);

  const [scenarioIdx, setScenarioIdx] = useState<number>(0);
  const [roleplayInput, setRoleplayInput] = useState<string>('');
  const [roleplayHistory, setRoleplayHistory] = useState<RoleplayEntry[]>([]);
  const [usedTargetWords, setUsedTargetWords] = useState<string[]>([]);
  const [roleplayError, setRoleplayError] = useState<string | null>(null);
  const [isSendingTurn, setIsSendingTurn] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const roleplayTargets = useMemo(() => {
    const unique: string[] = [];
    for (const item of targetWords) {
      const clean = item.word.trim();
      if (clean && !unique.includes(clean)) {
        unique.push(clean);
      }
      if (unique.length >= 5) {
        break;
      }
    }
    return unique;
  }, [targetWords]);

  const activeWordItem = useMemo(
    () =>
      targetWords.find((w) => w.id === selectedWordId) ??
      targetWords[0] ??
      null,
    [selectedWordId, targetWords],
  );

  const pooledExamples = useMemo(() => {
    if (!activeWordItem) {
      return [];
    }
    return getCachedOrPoolExamples(
      activeWordItem.word,
      contextPool,
      activeWordItem.example_en,
    );
  }, [activeWordItem, contextPool]);

  if (!isOpen) {
    return null;
  }

  const currentScenario =
    WORKPLACE_SCENARIOS[scenarioIdx] ?? WORKPLACE_SCENARIOS[0];
  const currentTurn = roleplayHistory.length;
  const isMockMode = (aiConfig?.mode ?? 'mock') === 'mock';

  const handleSentenceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWordItem || !sentenceInput.trim()) {
      return;
    }
    setIsChecking(true);
    setSentenceError(null);
    const res = await checkSentence(
      {
        word: activeWordItem.word,
        sentence: sentenceInput,
        meaningVi: activeWordItem.meaning_vi,
        collocations: activeWordItem.collocations,
      },
      aiConfig,
    );
    setIsChecking(false);
    if (res.ok) {
      setSentenceResult(res.data);
    } else {
      setSentenceError(res.error);
    }
  };

  const handleRoleplaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !roleplayInput.trim() ||
      currentTurn >= 5 ||
      roleplayTargets.length === 0
    ) {
      return;
    }
    const nextTurn = currentTurn + 1;
    setIsSendingTurn(true);
    setRoleplayError(null);
    const res = await runRoleplayTurn(
      {
        scenario: currentScenario,
        targetWords: roleplayTargets,
        userMessage: roleplayInput,
        turnNumber: nextTurn,
        alreadyUsedWords: usedTargetWords,
      },
      aiConfig,
    );
    setIsSendingTurn(false);
    if (res.ok) {
      setRoleplayHistory((prev) => [
        ...prev,
        { turn: nextTurn, userMessage: roleplayInput.trim(), result: res.data },
      ]);
      setUsedTargetWords(res.data.used_target_words);
      setRoleplayInput('');
    } else {
      setRoleplayError(res.error);
    }
  };

  const handleResetRoleplay = () => {
    setRoleplayHistory([]);
    setUsedTargetWords([]);
    setRoleplayInput('');
    setRoleplayError(null);
  };

  return (
    <div
      className="animate-modal-backdrop fixed inset-0 z-50 flex items-end justify-center bg-scrim p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-practice-title"
        data-testid="ai-practice-modal"
        className="animate-modal-panel max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-line bg-bg p-5 text-ink shadow-xl sm:rounded-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-muted">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isMockMode
                  ? 'AI THỰC HÀNH · CHẾ ĐỘ MOCK NGOẠI TUYẾN'
                  : 'AI THỰC HÀNH · PROXY TIẾT KIỆM TOKEN'}
              </span>
            </div>
            <h2
              id="ai-practice-title"
              className="mt-1 text-base font-bold tracking-tight text-ink sm:text-lg"
            >
              Chấm câu 30 giây &amp; Nhập vai 5 lượt
            </h2>
          </div>

          <button
            type="button"
            aria-label="Đóng AI Thực hành"
            onClick={onClose}
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border-ui bg-surface text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div
          role="tablist"
          aria-label="Chế độ AI Thực hành"
          className="mt-4 inline-flex w-full rounded-xl border border-line bg-surface p-1 text-xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'sentence'}
            onClick={() => setActiveTab('sentence')}
            className={`flex-1 cursor-pointer rounded-lg px-3 py-2 font-medium transition-colors duration-150 ${
              activeTab === 'sentence'
                ? 'bg-accent text-accent-ink shadow-sm'
                : 'text-muted hover:text-ink'
            }`}
          >
            Chấm câu 30 giây
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'roleplay'}
            onClick={() => setActiveTab('roleplay')}
            className={`flex-1 cursor-pointer rounded-lg px-3 py-2 font-medium transition-colors duration-150 ${
              activeTab === 'roleplay'
                ? 'bg-accent text-accent-ink shadow-sm'
                : 'text-muted hover:text-ink'
            }`}
          >
            Hội thoại Nhập vai 5 lượt
          </button>
        </div>

        {activeTab === 'sentence' ? (
          <div className="mt-4 space-y-4">
            {activeWordItem ? (
              <>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <label
                    htmlFor="ai-target-word-select"
                    className="text-xs font-medium text-muted"
                  >
                    Từ mục tiêu:
                  </label>
                  <select
                    id="ai-target-word-select"
                    aria-label="Chọn từ mục tiêu"
                    value={activeWordItem.id}
                    onChange={(e) => {
                      setSelectedWordId(e.target.value);
                      setSentenceResult(null);
                      setSentenceError(null);
                    }}
                    className="h-10 w-full max-w-full min-w-0 flex-1 rounded-xl border border-border-ui bg-surface px-3 text-xs font-medium text-ink focus:border-accent"
                  >
                    {targetWords.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.word} — {w.meaning_vi}
                      </option>
                    ))}
                  </select>
                </div>

                {pooledExamples[0] ? (
                  <p className="rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs text-muted">
                    Ngữ cảnh tham khảo (Shared Pool):{' '}
                    <span className="italic text-ink">
                      &ldquo;{pooledExamples[0]}&rdquo;
                    </span>
                  </p>
                ) : null}

                <form onSubmit={handleSentenceSubmit} className="space-y-3">
                  <textarea
                    rows={3}
                    aria-label="Nhập câu thực hành của bạn"
                    placeholder={`Viết 1 câu công sở dùng từ "${activeWordItem.word}"...`}
                    value={sentenceInput}
                    onChange={(e) => setSentenceInput(e.target.value)}
                    className="w-full rounded-xl border border-border-ui bg-surface p-3 text-xs text-ink placeholder:text-muted focus:border-accent"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isChecking || !sentenceInput.trim()}
                      className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl border border-accent bg-accent px-4 text-xs font-semibold text-accent-ink transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {isChecking ? 'Đang chấm...' : 'Chấm câu ngay'}
                      </span>
                    </button>
                  </div>
                </form>

                {sentenceError ? (
                  <p className="rounded-xl border border-danger/40 bg-danger-bg px-3.5 py-2.5 text-xs text-danger">
                    {sentenceError}
                  </p>
                ) : null}

                {sentenceResult ? (
                  <div
                    data-testid="sentence-check-result"
                    className="space-y-2 rounded-xl border border-line bg-surface p-4 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-mono font-semibold ${
                          sentenceResult.is_natural
                            ? 'text-success'
                            : 'text-warn'
                        }`}
                      >
                        {sentenceResult.is_natural
                          ? 'Tự nhiên · Đạt chuẩn TOEIC'
                          : 'Cần chỉnh nhẹ'}
                      </span>
                    </div>
                    <p className="font-medium text-ink">
                      Câu chuẩn gợi ý: {sentenceResult.corrected_sentence}
                    </p>
                    <p className="text-muted">
                      {sentenceResult.brief_explanation_vi}
                    </p>
                    <p className="font-mono text-[11px] text-muted">
                      {sentenceResult.collocation_tip}
                    </p>
                  </div>
                ) : null}
              </>
            ) : (
              <p className="rounded-xl border border-line bg-surface p-5 text-center text-xs text-muted">
                Chưa có từ vựng nào để thực hành.
              </p>
            )}
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-[11px] text-muted">
                  Tình huống TOEIC
                </p>
                <p className="font-semibold text-ink">{currentScenario}</p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  data-testid="roleplay-turn-counter"
                  className="font-mono font-semibold tabular-nums text-ink"
                >
                  Lượt {currentTurn} / 5
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setScenarioIdx(
                      (prev) => (prev + 1) % WORKPLACE_SCENARIOS.length,
                    );
                    handleResetRoleplay();
                  }}
                  title="Đổi tình huống & làm mới"
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-border-ui bg-bg px-2.5 text-xs text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Đổi cảnh</span>
                </button>
              </div>
            </div>

            {/* Target Words Checklist */}
            <div
              data-testid="roleplay-word-checklist"
              className="flex flex-wrap gap-2"
            >
              {roleplayTargets.map((word) => {
                const isUsed = usedTargetWords.includes(word);
                return (
                  <span
                    key={word}
                    data-testid={`roleplay-word-${word}`}
                    data-used={isUsed ? 'true' : 'false'}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-xs transition-colors duration-150 ${
                      isUsed
                        ? 'border-accent bg-accent text-accent-ink'
                        : 'border-line bg-surface text-muted'
                    }`}
                  >
                    {isUsed ? (
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <Circle className="h-3 w-3" aria-hidden="true" />
                    )}
                    <span>{word}</span>
                  </span>
                );
              })}
            </div>

            {/* Transcript */}
            {roleplayHistory.length > 0 ? (
              <ul className="max-h-60 space-y-2.5 overflow-y-auto rounded-xl border border-line bg-surface p-3.5 text-xs">
                {roleplayHistory.map((item) => (
                  <li
                    key={item.turn}
                    className="space-y-1.5 border-b border-line pb-2.5 last:border-b-0 last:pb-0"
                  >
                    <p className="font-medium text-ink">
                      <span className="font-mono text-muted">
                        Bạn (Lượt {item.turn}):{' '}
                      </span>
                      {item.userMessage}
                    </p>
                    <p className="flex items-start gap-1.5 text-ink">
                      <MessageSquare
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted"
                        aria-hidden="true"
                      />
                      <span>{item.result.reply_en}</span>
                    </p>
                    <p className="text-[11px] text-muted">
                      {item.result.correction_tip_vi}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-xl border border-line bg-surface p-4 text-xs text-muted">
                Hãy viết lời thoại mở đầu bằng tiếng Anh và cố gắng lồng ghép
                các từ mục tiêu ở trên trong tối đa 5 lượt.
              </p>
            )}

            {roleplayError ? (
              <p className="rounded-xl border border-danger/40 bg-danger-bg px-3.5 py-2.5 text-xs text-danger">
                {roleplayError}
              </p>
            ) : null}

            <form
              onSubmit={handleRoleplaySubmit}
              className="flex flex-col gap-2 sm:flex-row"
            >
              <input
                type="text"
                aria-label="Nhập lời thoại tiếng Anh"
                disabled={currentTurn >= 5 || isSendingTurn}
                placeholder={
                  currentTurn >= 5
                    ? 'Đã hoàn tất 5 lượt hội thoại.'
                    : 'Nhập lời thoại tiếng Anh của bạn...'
                }
                value={roleplayInput}
                onChange={(e) => setRoleplayInput(e.target.value)}
                className="h-10 min-w-0 flex-1 rounded-xl border border-border-ui bg-surface px-3 text-xs text-ink placeholder:text-muted focus:border-accent disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={
                  currentTurn >= 5 || isSendingTurn || !roleplayInput.trim()
                }
                className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-accent bg-accent px-4 text-xs font-semibold text-accent-ink transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isSendingTurn ? 'Đang gửi...' : 'Gửi lượt'}</span>
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
