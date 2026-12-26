import { unzipSync } from 'fflate';
import {
  TOEIC_LEVELS,
  TOEIC_TOPICS,
  type AppSettings,
  type FsrsCardRecord,
  type FsrsCardStateKind,
  type FsrsRatingValue,
  type FsrsSettings,
  type ReviewLogEntry,
  type SrsCardState,
  type ToeicLevel,
  type VocabItem,
} from '../../types/vocab';
import {
  createBackupJson,
  importFromJsonString,
  loadCustomVocab,
  loadFsrsMap,
  loadReviewLogs,
  loadSrsMap,
  saveCustomVocab,
  saveFsrsMap,
  saveReviewLogs,
  saveSrsMap,
  type ImportSummary,
} from '../../utils/storage';
import {
  createInitialFsrsRecord,
  syncAllFsrsToLegacySrs,
} from '../srs/fsrsEngine';
import { mergeReviewLogs } from '../srs/reviewLog';
import {
  persistCustomVocabToDb,
  persistFsrsMapToDb,
  persistReviewLogsToDb,
} from './flashcardDb';
import { SqliteReader } from './sqliteReader';

const DAY_MS = 24 * 60 * 60 * 1000;
const ZSTD_MAGIC = [0x28, 0xb5, 0x2f, 0xfd];

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportBackupJsonString(params: {
  srs: Record<string, SrsCardState>;
  sentences: Record<string, string>;
  settings: AppSettings;
  customVocab?: VocabItem[];
  fsrs?: Record<string, FsrsCardRecord>;
  reviewLogs?: ReviewLogEntry[];
  fsrsSettings?: FsrsSettings;
}): string {
  return createBackupJson(params);
}

export function exportCsvString(
  cards: readonly VocabItem[],
  fsrsMap: Record<string, FsrsCardRecord>,
): string {
  const header = [
    'word',
    'ipa',
    'pos',
    'meaning_vi',
    'topic',
    'level',
    'example_en',
    'stability',
    'difficulty',
    'reps',
    'lapses',
    'due',
  ].join(',');

  const rows = cards.map((card) => {
    const rec = fsrsMap[card.id];
    return [
      escapeCsvCell(card.word),
      escapeCsvCell(card.ipa),
      escapeCsvCell(card.pos),
      escapeCsvCell(card.meaning_vi),
      escapeCsvCell(card.topic),
      escapeCsvCell(card.level),
      escapeCsvCell(card.example_en),
      escapeCsvCell(rec ? rec.stability.toFixed(2) : '0.00'),
      escapeCsvCell(rec ? rec.difficulty.toFixed(2) : '0.00'),
      escapeCsvCell(rec ? rec.reps : 0),
      escapeCsvCell(rec ? rec.lapses : 0),
      escapeCsvCell(rec && rec.due > 0 ? new Date(rec.due).toISOString() : ''),
    ].join(',');
  });

  return [header, ...rows].join('\r\n');
}

function escapeMdCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

export function exportMarkdownString(
  cards: readonly VocabItem[],
  fsrsMap: Record<string, FsrsCardRecord>,
): string {
  const byTopic = new Map<string, VocabItem[]>();
  for (const card of cards) {
    const list = byTopic.get(card.topic) ?? [];
    list.push(card);
    byTopic.set(card.topic, list);
  }

  const learnedCount = Object.values(fsrsMap).filter((r) => r.reps > 0).length;
  const lines: string[] = [
    '# Sổ tay từ vựng TOEIC',
    '',
    `- Tổng số thẻ: ${cards.length}`,
    `- Số thẻ đã ôn tập: ${learnedCount}`,
    '',
  ];

  for (const [topic, list] of byTopic.entries()) {
    lines.push(`## ${topic}`);
    lines.push('');
    lines.push(
      '| Từ vựng | IPA | Loại | Nghĩa tiếng Việt | Stability (ngày) |',
    );
    lines.push('| --- | --- | --- | --- | --- |');
    for (const card of list) {
      const rec = fsrsMap[card.id];
      const sLabel = rec ? rec.stability.toFixed(1) : '0.0';
      lines.push(
        `| ${escapeMdCell(card.word)} | ${escapeMdCell(card.ipa)} | ${escapeMdCell(card.pos)} | ${escapeMdCell(card.meaning_vi)} | ${sLabel} |`,
      );
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function parseRfc4180Csv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const clean = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') {
        i += 1;
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim().length > 0));
}

export async function importJsonBackup(
  jsonText: string,
  existingBaseVocab: readonly VocabItem[],
): Promise<ImportSummary> {
  const summary = importFromJsonString(jsonText, existingBaseVocab);
  await Promise.all([
    persistFsrsMapToDb(loadFsrsMap()),
    persistReviewLogsToDb(loadReviewLogs()),
    persistCustomVocabToDb(loadCustomVocab()),
  ]);
  return summary;
}

export async function importCsvString(
  csvText: string,
  existingBaseVocab: readonly VocabItem[],
): Promise<ImportSummary> {
  const rows = parseRfc4180Csv(csvText);
  if (rows.length < 2) {
    throw new Error('File CSV không có dữ liệu từ vựng hợp lệ.');
  }

  const headers = rows[0]!.map((h) => h.trim().toLowerCase());
  const idx = (name: string) => headers.indexOf(name);
  const wordIdx = idx('word');
  const meaningIdx = idx('meaning_vi');
  if (wordIdx === -1 || meaningIdx === -1) {
    throw new Error('CSV cần có tối thiểu cột "word" và "meaning_vi".');
  }

  const existingCustom = loadCustomVocab();
  const seenWords = new Set(
    [...existingBaseVocab, ...existingCustom].map((v) =>
      v.word.trim().toLowerCase(),
    ),
  );
  const mergedCustom = [...existingCustom];
  let addedCount = 0;

  for (let r = 1; r < rows.length; r += 1) {
    const row = rows[r]!;
    const word = String(row[wordIdx] ?? '')
      .trim()
      .toLowerCase();
    const meaningVi = String(row[meaningIdx] ?? '').trim();
    if (!word || !meaningVi || seenWords.has(word)) {
      continue;
    }

    const ipa =
      idx('ipa') !== -1 && row[idx('ipa')]?.trim()
        ? row[idx('ipa')]!.trim()
        : `/${word}/`;
    const pos =
      idx('pos') !== -1 && row[idx('pos')]?.trim()
        ? row[idx('pos')]!.trim()
        : 'n';
    const rawTopic =
      idx('topic') !== -1 ? String(row[idx('topic')] ?? '').trim() : '';
    const topic = (TOEIC_TOPICS as readonly string[]).includes(rawTopic)
      ? rawTopic
      : TOEIC_TOPICS[0];
    const rawLevel =
      idx('level') !== -1 ? (Number(row[idx('level')]) as ToeicLevel) : 600;
    const level: ToeicLevel = TOEIC_LEVELS.includes(rawLevel) ? rawLevel : 600;
    const exampleEn =
      idx('example_en') !== -1 && row[idx('example_en')]?.trim()
        ? row[idx('example_en')]!.trim()
        : `Example using ${word}.`;
    const exampleVi =
      idx('example_vi') !== -1 && row[idx('example_vi')]?.trim()
        ? row[idx('example_vi')]!.trim()
        : meaningVi;

    const newItem: VocabItem = {
      id: `csv-${Date.now()}-${addedCount + 1}`,
      word,
      ipa,
      pos,
      meaning_vi: meaningVi,
      topic,
      level,
      collocations: [word],
      example_en: exampleEn,
      example_vi: exampleVi,
      visual_query: `${word} business office`,
      image_path: '',
      image_fallback_text: word,
      source: 'Imported CSV',
    };
    mergedCustom.push(newItem);
    seenWords.add(word);
    addedCount += 1;
  }

  saveCustomVocab(mergedCustom);
  await persistCustomVocabToDb(mergedCustom);

  return {
    restoredProgressCount: 0,
    restoredSentenceCount: 0,
    addedVocabCount: addedCount,
  };
}

export function stripAnkiMarkup(raw: string): string {
  const withoutCloze = raw.replace(
    /\{\{c\d+::([\s\S]*?)(?:::[\s\S]*?)?\}\}/gi,
    '$1',
  );
  const withoutHtml = withoutCloze
    .replace(/<(?:br|\/div|\/p|\/li)\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
  return withoutHtml.replace(/\s+/g, ' ').trim();
}

function extractAnkiFrontInfo(rawField: string): {
  word: string;
  clozeHint: string;
  fullText: string;
} {
  const clozeMatch = rawField.match(
    /\{\{c\d+::([\s\S]*?)(?:::([\s\S]*?))?\}\}/i,
  );
  const fullText = stripAnkiMarkup(rawField);
  if (clozeMatch) {
    const word = stripAnkiMarkup(clozeMatch[1] ?? '');
    const clozeHint = stripAnkiMarkup(clozeMatch[2] ?? '');
    return {
      word: word || fullText,
      clozeHint,
      fullText,
    };
  }
  return {
    word: fullText,
    clozeHint: '',
    fullText,
  };
}

function isZstdCompressed(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === ZSTD_MAGIC[0] &&
    bytes[1] === ZSTD_MAGIC[1] &&
    bytes[2] === ZSTD_MAGIC[2] &&
    bytes[3] === ZSTD_MAGIC[3]
  );
}

export async function importApkgBuffer(
  arrayBuffer: ArrayBuffer,
  existingBaseVocab: readonly VocabItem[],
  now: number = Date.now(),
): Promise<ImportSummary> {
  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = unzipSync(new Uint8Array(arrayBuffer));
  } catch {
    throw new Error(
      'Không thể giải nén tệp .apkg (định dạng ZIP không hợp lệ).',
    );
  }

  const anki21 = unzipped['collection.anki21'];
  const anki2 = unzipped['collection.anki2'];
  const anki21b = unzipped['collection.anki21b'];
  const zstdErrorMsg =
    'Tệp .apkg định dạng mới (zstd .anki21b) chưa hỗ trợ trực tiếp; hãy xuất lại từ Anki với tùy chọn hỗ trợ phiên bản cũ (.anki2/.anki21).';

  if (anki21b && !anki21 && !anki2) {
    throw new Error(zstdErrorMsg);
  }

  const dbBytes = anki21 ?? anki2;
  if (!dbBytes) {
    throw new Error(
      'Không tìm thấy collection.anki21 hoặc collection.anki2 bên trong tệp .apkg.',
    );
  }

  const reader = new SqliteReader(dbBytes);
  const noteRows = reader.readTable('notes');
  if (
    !anki21 &&
    anki21b &&
    isZstdCompressed(anki21b) &&
    noteRows.length <= 1 &&
    noteRows.some(
      (n) =>
        typeof n.flds === 'string' &&
        n.flds
          .toLowerCase()
          .includes('please update to the latest anki version'),
    )
  ) {
    throw new Error(zstdErrorMsg);
  }
  const cardRows = reader.readTable('cards');
  const revlogRows = reader.readTable('revlog');

  const existingCustom = loadCustomVocab();
  const existingByWord = new Map<string, VocabItem>();
  for (const item of [...existingBaseVocab, ...existingCustom]) {
    existingByWord.set(item.word.trim().toLowerCase(), item);
  }

  const mergedCustom = [...existingCustom];
  const noteIdToCardId = new Map<number, string>();
  let addedVocabCount = 0;

  for (const note of noteRows) {
    const nid = Number(note.id ?? 0);
    const fldsRaw = typeof note.flds === 'string' ? note.flds : '';
    const rawFields = fldsRaw.split('\x1f');
    const frontInfo = extractAnkiFrontInfo(rawFields[0] ?? '');
    const backFields = rawFields
      .slice(1)
      .map((f) => stripAnkiMarkup(f))
      .filter(Boolean);
    const rawBack = backFields.join(' · ') || frontInfo.clozeHint;
    if (!frontInfo.word) {
      continue;
    }

    const normalizedWord = frontInfo.word.toLowerCase();
    const existing = existingByWord.get(normalizedWord);
    if (existing) {
      if (nid > 0) {
        noteIdToCardId.set(nid, existing.id);
      }
      continue;
    }

    const cardId = `apkg-${nid > 0 ? nid : Date.now()}-${addedVocabCount + 1}`;
    const exampleCandidate =
      backFields[1] ||
      (frontInfo.fullText !== frontInfo.word
        ? frontInfo.fullText
        : `Example using ${normalizedWord}.`);
    const newItem: VocabItem = {
      id: cardId,
      word: normalizedWord,
      ipa: `/${normalizedWord}/`,
      pos: 'n',
      meaning_vi: rawBack || normalizedWord,
      topic: TOEIC_TOPICS[0],
      level: 600,
      collocations: [normalizedWord],
      example_en: exampleCandidate,
      example_vi: rawBack || normalizedWord,
      visual_query: `${normalizedWord} business office`,
      image_path: '',
      image_fallback_text: normalizedWord,
      source: 'Imported Anki .apkg',
    };
    mergedCustom.push(newItem);
    existingByWord.set(normalizedWord, newItem);
    if (nid > 0) {
      noteIdToCardId.set(nid, cardId);
    }
    addedVocabCount += 1;
  }

  const fsrsMap = loadFsrsMap();
  const srsMap = loadSrsMap();
  const ankiCardIdToAppCardId = new Map<number, string>();
  let restoredProgressCount = 0;

  for (const cardRow of cardRows) {
    const cid = Number(cardRow.id ?? 0);
    const nid = Number(cardRow.nid ?? 0);
    const appCardId = noteIdToCardId.get(nid);
    if (!appCardId) {
      continue;
    }
    if (cid > 0) {
      ankiCardIdToAppCardId.set(cid, appCardId);
    }

    const reps = Math.max(0, Number(cardRow.reps ?? 0) || 0);
    const lapses = Math.max(0, Number(cardRow.lapses ?? 0) || 0);
    const ivl = Math.max(0, Number(cardRow.ivl ?? 0) || 0);
    const factor = Number(cardRow.factor ?? 2500) || 2500;
    const type = Number(cardRow.type ?? 0);

    if (reps === 0 && ivl === 0) {
      continue;
    }

    // Preserve existing learned FSRS progress on matching cards
    const existingFsrs = fsrsMap[appCardId];
    if (existingFsrs && existingFsrs.state !== 0) {
      continue;
    }

    const state: FsrsCardStateKind =
      type === 2 ? 2 : type === 3 ? 3 : reps > 0 ? 1 : 0;
    const stability = Math.max(0.5, ivl > 0 ? ivl : 0.5);
    const difficulty = Math.min(
      10,
      Math.max(1, Number((10 - (factor - 1300) / 300).toFixed(2))),
    );
    const base = createInitialFsrsRecord(appCardId, now);
    fsrsMap[appCardId] = {
      ...base,
      due: now + ivl * DAY_MS,
      stability,
      difficulty,
      scheduledDays: ivl,
      reps,
      lapses,
      state,
      lastReview: now,
      isLeech: lapses >= 5,
    };
    restoredProgressCount += 1;
  }

  const importedLogs: ReviewLogEntry[] = [];
  for (const rev of revlogRows) {
    const cid = Number(rev.cid ?? 0);
    const appCardId = ankiCardIdToAppCardId.get(cid);
    if (!appCardId) {
      continue;
    }
    const revTime = Number(rev.id ?? now);
    const ease = Math.min(
      4,
      Math.max(1, Number(rev.ease ?? 3) || 3),
    ) as FsrsRatingValue;
    const ivl = Math.max(0, Number(rev.ivl ?? 0) || 0);
    const durationMs = Number(rev.time ?? 0);
    importedLogs.push({
      id: `apkg-rev-${revTime}-${cid}`,
      card_id: appCardId,
      rating: ease,
      review_time: revTime > 1_000_000_000_000 ? revTime : now,
      response_latency_ms:
        durationMs > 0 && durationMs <= 30_000 ? durationMs : null,
      elapsed_days: Math.max(0, Number(rev.lastIvl ?? 0) || 0),
      scheduled_days: ivl,
      state_before: 2,
      stability_after: Math.max(0.5, ivl),
      difficulty_after: 5,
    });
  }

  const syncedSrs = syncAllFsrsToLegacySrs(fsrsMap, srsMap);
  const mergedLogs = mergeReviewLogs(loadReviewLogs(), importedLogs);

  saveCustomVocab(mergedCustom);
  saveFsrsMap(fsrsMap);
  saveSrsMap(syncedSrs);
  saveReviewLogs(mergedLogs);

  await Promise.all([
    persistCustomVocabToDb(mergedCustom),
    persistFsrsMapToDb(fsrsMap),
    persistReviewLogsToDb(mergedLogs),
  ]);

  return {
    restoredProgressCount,
    restoredSentenceCount: 0,
    addedVocabCount,
  };
}
