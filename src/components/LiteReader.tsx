import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Filter,
  Plus,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  analyzeReaderText,
  buildKnownWordsSet,
  lookupWordInLexicon,
  type LexiconLookupResult,
  type ParsedSentence,
  type ReaderToken,
} from '../lib/reader/textParser';
import type {
  FsrsCardRecord,
  RecognitionLexiconItem,
  VocabItem,
} from '../types/vocab';

export interface LiteReaderProps {
  isOpen: boolean;
  allVocab: readonly VocabItem[];
  fsrsMap: Record<string, FsrsCardRecord>;
  recognitionLexicon: readonly RecognitionLexiconItem[];
  onClose: () => void;
  onSaveMinedWord: (payload: {
    word: string;
    meaningVi: string;
    sourceSentence: string;
    existingVocabItem?: VocabItem;
  }) => void;
}

interface SelectedUnknownWord {
  token: ReaderToken;
  sentence: ParsedSentence;
  lookup: LexiconLookupResult | null;
}

function readUploadedText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Không thể đọc tệp văn bản.'));
    reader.readAsText(file, 'utf-8');
  });
}

export function LiteReader(props: LiteReaderProps) {
  if (!props.isOpen) {
    return null;
  }
  return <LiteReaderDialog {...props} />;
}

function LiteReaderDialog({
  allVocab,
  fsrsMap,
  recognitionLexicon,
  onClose,
  onSaveMinedWord,
}: LiteReaderProps) {
  const [rawText, setRawText] = useState<string>('');
  const deferredRawText = useDeferredValue(rawText);
  const [onlyOneTarget, setOnlyOneTarget] = useState<boolean>(false);
  const [selectedWord, setSelectedWord] = useState<SelectedUnknownWord | null>(
    null,
  );
  const [meaningDraft, setMeaningDraft] = useState<string>('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const knownWordsSet = useMemo(
    () => buildKnownWordsSet(allVocab, fsrsMap, recognitionLexicon),
    [allVocab, fsrsMap, recognitionLexicon],
  );

  const analysis = useMemo(
    () => analyzeReaderText(deferredRawText, knownWordsSet),
    [deferredRawText, knownWordsSet],
  );

  const visibleSentences = useMemo(
    () => (onlyOneTarget ? analysis.oneTargetSentences : analysis.sentences),
    [analysis, onlyOneTarget],
  );

  const handleSelectUnknown = (
    token: ReaderToken,
    sentence: ParsedSentence,
  ) => {
    const lookup = lookupWordInLexicon(token.raw, allVocab, recognitionLexicon);
    setSelectedWord({ token, sentence, lookup });
    setMeaningDraft(lookup?.meaningVi ?? '');
    setSavedNotice(null);
  };

  const handleFileUpload = async (file: File) => {
    setFileError(null);
    try {
      const content = await readUploadedText(file);
      setRawText(content);
      setSelectedWord(null);
      setSavedNotice(null);
    } catch (err) {
      setFileError(
        err instanceof Error
          ? err.message
          : 'Không thể đọc tệp phụ đề/văn bản.',
      );
    }
  };

  const handleOneTapSave = () => {
    if (!selectedWord) {
      return;
    }
    const canonicalWord = selectedWord.lookup?.word ?? selectedWord.token.lemma;
    const cleanMeaning =
      meaningDraft.trim() || `Nghĩa ngữ cảnh của "${canonicalWord}"`;

    onSaveMinedWord({
      word: canonicalWord,
      meaningVi: cleanMeaning,
      sourceSentence: selectedWord.sentence.text,
      existingVocabItem: selectedWord.lookup?.vocabItem,
    });
    setSavedNotice(`Đã lưu "${canonicalWord}" kèm câu nguồn.`);
    setSelectedWord(null);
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
        aria-labelledby="lite-reader-title"
        data-testid="lite-reader-modal"
        className="animate-modal-panel max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-line bg-bg p-5 text-ink shadow-xl sm:rounded-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-muted">
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>TRÌNH ĐỌC &amp; ĐÀO CÂU 1T (i+1)</span>
            </div>
            <h2
              id="lite-reader-title"
              className="mt-1 text-base font-bold tracking-tight text-ink sm:text-lg"
            >
              Đọc báo / Phụ đề &amp; Lưu thẻ 1 chạm
            </h2>
          </div>

          <button
            type="button"
            aria-label="Đóng Trình đọc 1T"
            onClick={onClose}
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border-ui bg-surface text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {/* Input & File Upload */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="lite-reader-input"
                className="text-xs font-medium text-muted"
              >
                Dán bài đọc TOEIC hoặc tải file .txt / .srt / .vtt
              </label>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-border-ui bg-surface px-3 text-xs font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tải .txt / .srt / .vtt</span>
              </button>
              <input
                ref={fileInputRef}
                data-testid="reader-file-input"
                type="file"
                accept=".txt,.srt,.vtt,text/plain"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    void handleFileUpload(file);
                  }
                  e.currentTarget.value = '';
                }}
              />
            </div>

            <textarea
              id="lite-reader-input"
              aria-label="Nội dung văn bản hoặc phụ đề"
              rows={4}
              placeholder="Dán đoạn văn tiếng Anh, email công việc hoặc phụ đề .srt/.vtt tại đây..."
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                setSelectedWord(null);
              }}
              className="w-full rounded-xl border border-border-ui bg-surface p-3 text-xs leading-relaxed text-ink placeholder:text-muted focus:border-accent"
            />
            {fileError ? (
              <p className="text-xs text-danger">{fileError}</p>
            ) : null}
          </div>

          {/* Coverage & 1T Filter Bar */}
          {analysis.totalWordTokens > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  data-testid="reader-coverage-badge"
                  className="font-mono font-semibold tabular-nums text-ink"
                >
                  Độ phủ từ vựng: {analysis.coveragePercent}%
                </span>
                {analysis.isOptimalComprehensionZone ? (
                  <span
                    data-testid="reader-optimal-zone"
                    className="inline-flex items-center gap-1 rounded-full border border-success/40 bg-success-bg px-2.5 py-0.5 font-mono text-[11px] font-semibold text-success"
                  >
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    <span>Vùng hiểu tối ưu 95–98%</span>
                  </span>
                ) : (
                  <span className="text-[11px] text-muted">
                    (Mục tiêu lý tưởng: 95%–98%)
                  </span>
                )}
              </div>

              <button
                type="button"
                data-testid="reader-filter-1t-btn"
                aria-pressed={onlyOneTarget}
                onClick={() => setOnlyOneTarget((prev) => !prev)}
                className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors duration-150 ${
                  onlyOneTarget
                    ? 'border-accent bg-accent text-accent-ink'
                    : 'border-border-ui bg-bg text-ink hover:border-accent hover:bg-surface-alt'
                }`}
              >
                <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  Chỉ hiện câu 1T ({analysis.oneTargetSentences.length})
                </span>
              </button>
            </div>
          ) : null}

          {savedNotice ? (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border border-success/40 bg-success-bg px-3.5 py-2 text-xs text-success"
            >
              <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{savedNotice}</span>
            </div>
          ) : null}

          {/* Selected Unknown Word Popover */}
          {selectedWord ? (
            <div
              data-testid="reader-word-popover"
              className="space-y-3 rounded-xl border border-accent bg-surface p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="text-sm font-bold text-ink">
                      {selectedWord.lookup?.word ?? selectedWord.token.lemma}
                    </span>
                    {selectedWord.lookup ? (
                      <span className="font-mono text-xs text-muted">
                        ({selectedWord.lookup.pos}) {selectedWord.lookup.ipa}
                      </span>
                    ) : (
                      <span className="font-mono text-[11px] text-muted">
                        Từ mới ngoài kho
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs italic text-muted">
                    &ldquo;{selectedWord.sentence.text}&rdquo;
                  </p>
                </div>

                <button
                  type="button"
                  aria-label="Đóng tra từ"
                  onClick={() => setSelectedWord(null)}
                  className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border-ui bg-bg text-muted transition-colors duration-150 hover:border-accent hover:bg-surface-alt hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  aria-label="Nghĩa tiếng Việt khi lưu"
                  placeholder="Nhập nghĩa tiếng Việt..."
                  value={meaningDraft}
                  onChange={(e) => setMeaningDraft(e.target.value)}
                  className="h-10 min-w-0 flex-1 rounded-lg border border-border-ui bg-bg px-3 text-xs text-ink placeholder:text-muted focus:border-accent"
                />
                <button
                  type="button"
                  data-testid="reader-save-card-btn"
                  onClick={handleOneTapSave}
                  className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-accent bg-accent px-4 text-xs font-semibold text-accent-ink transition-opacity duration-150 hover:opacity-90"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>+ Lưu thẻ 1 chạm</span>
                </button>
              </div>
            </div>
          ) : null}

          {/* Analyzed Sentences */}
          {visibleSentences.length > 0 ? (
            <ul className="space-y-2.5">
              {visibleSentences.map((sentence) => (
                <li
                  key={sentence.index}
                  className="rounded-xl border border-line bg-surface p-3.5 text-sm leading-relaxed text-ink"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 flex-1 break-words">
                      {sentence.tokens.map((tok, idx) =>
                        tok.isWord && !tok.isKnown ? (
                          <button
                            key={`${sentence.index}-${idx}`}
                            type="button"
                            onClick={() => handleSelectUnknown(tok, sentence)}
                            className="mx-0.5 inline cursor-pointer rounded border-b border-accent bg-surface-alt/70 px-1 py-0.5 font-semibold text-ink transition-colors duration-150 hover:bg-accent hover:text-accent-ink"
                          >
                            {tok.raw}
                          </button>
                        ) : (
                          <span key={`${sentence.index}-${idx}`}>
                            {tok.raw}
                          </span>
                        ),
                      )}
                    </p>

                    {sentence.isOneTarget ? (
                      <span
                        data-testid="reader-1t-badge"
                        className="shrink-0 rounded-full border border-accent bg-accent px-2 py-0.5 font-mono text-[10px] font-bold text-accent-ink"
                      >
                        1T
                      </span>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          ) : analysis.totalWordTokens > 0 ? (
            <p className="rounded-xl border border-line bg-surface p-5 text-center text-xs text-muted">
              Không có câu nào khớp bộ lọc 1T (i+1) trong văn bản này.
            </p>
          ) : (
            <p className="rounded-xl border border-line bg-surface p-5 text-center text-xs text-muted">
              Dán văn bản hoặc tải phụ đề để tự động đo độ phủ từ vựng và tìm
              các câu 1T (i+1) chỉ chứa đúng 1 từ mới.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
