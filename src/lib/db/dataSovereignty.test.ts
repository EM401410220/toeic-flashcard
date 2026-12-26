import { zipSync, strToU8 } from 'fflate';
import { beforeEach, describe, expect, it } from 'vitest';
import type {
  FsrsCardRecord,
  ReviewLogEntry,
  VocabItem,
} from '../../types/vocab';
import {
  DEFAULT_SETTINGS,
  loadCustomVocab,
  loadFsrsMap,
  saveFsrsMap,
} from '../../utils/storage';
import { SqliteReader } from './sqliteReader';
import { resetFlashcardDbForTests } from './flashcardDb';
import {
  exportBackupJsonString,
  exportCsvString,
  exportMarkdownString,
  importApkgBuffer,
  importCsvString,
  importJsonBackup,
  stripAnkiMarkup,
} from './dataSovereignty';

const SAMPLE_VOCAB: VocabItem[] = [
  {
    id: 'toeic-001',
    word: 'reimburse',
    ipa: '/ˌriːɪmˈbɜːrs/',
    pos: 'v',
    meaning_vi: 'hoàn tiền, bồi hoàn chi phí',
    topic: 'Finance, Banking & Accounting',
    level: 750,
    collocations: ['reimburse expenses'],
    example_en: 'The company will reimburse "approved" costs, promptly.',
    example_vi: 'Công ty sẽ hoàn trả chi phí được duyệt.',
    visual_query: 'receipt',
    image_path: '',
    image_fallback_text: 'reimburse',
    source: 'test',
  },
];

// --- Minimal Pure-TS SQLite3 Binary Fixture Builder (with Interior 0x05, Leaf 0x0d & Overflow) ---
function encodeSqliteVarint(n: bigint | number): number[] {
  let v = typeof n === 'bigint' ? n : BigInt(n);
  if (v < 0n) {
    v = BigInt.asUintN(64, v);
  }
  const out: number[] = [];
  if (v <= 0x7fn) {
    return [Number(v)];
  }
  const bytes: number[] = [];
  // Simple 1-9 byte SQLite varint encoder for non-negative values up to 2^56
  if (v > 0xffffffffffffffn) {
    bytes.push(Number(v & 0xffn));
    v >>= 8n;
    for (let i = 0; i < 8; i += 1) {
      bytes.push(Number(v & 0x7fn));
      v >>= 7n;
    }
    for (let i = bytes.length - 1; i >= 1; i -= 1) {
      out.push(bytes[i]! | 0x80);
    }
    out.push(bytes[0]!);
    return out;
  }
  while (v > 0n) {
    bytes.push(Number(v & 0x7fn));
    v >>= 7n;
  }
  for (let i = bytes.length - 1; i >= 0; i -= 1) {
    out.push(i > 0 ? bytes[i]! | 0x80 : bytes[i]!);
  }
  return out;
}

function encodeSqliteRecord(
  values: Array<null | number | bigint | string>,
): Uint8Array {
  const serialTypes: number[] = [];
  const body: number[] = [];

  for (const val of values) {
    if (val === null) {
      serialTypes.push(...encodeSqliteVarint(0));
    } else if (typeof val === 'number' && Number.isInteger(val)) {
      if (val === 0) {
        serialTypes.push(...encodeSqliteVarint(8));
      } else if (val === 1) {
        serialTypes.push(...encodeSqliteVarint(9));
      } else if (val >= -128 && val <= 127) {
        serialTypes.push(...encodeSqliteVarint(1));
        body.push(val & 0xff);
      } else if (val >= -32768 && val <= 32767) {
        serialTypes.push(...encodeSqliteVarint(2));
        body.push((val >> 8) & 0xff, val & 0xff);
      } else {
        serialTypes.push(...encodeSqliteVarint(4));
        body.push(
          (val >>> 24) & 0xff,
          (val >>> 16) & 0xff,
          (val >>> 8) & 0xff,
          val & 0xff,
        );
      }
    } else if (typeof val === 'bigint') {
      serialTypes.push(...encodeSqliteVarint(6));
      const b = new ArrayBuffer(8);
      new DataView(b).setBigInt64(0, val, false);
      body.push(...new Uint8Array(b));
    } else if (typeof val === 'number') {
      serialTypes.push(...encodeSqliteVarint(7));
      const b = new ArrayBuffer(8);
      new DataView(b).setFloat64(0, val, false);
      body.push(...new Uint8Array(b));
    } else {
      const textBytes = new TextEncoder().encode(val);
      const st = textBytes.length * 2 + 13;
      serialTypes.push(...encodeSqliteVarint(st));
      body.push(...textBytes);
    }
  }

  // Compute header size varint iteratively
  let headerLen = 1 + serialTypes.length;
  if (headerLen >= 128) {
    headerLen = 2 + serialTypes.length;
  }
  const headerPrefix = encodeSqliteVarint(headerLen);
  return new Uint8Array([...headerPrefix, ...serialTypes, ...body]);
}

function buildLeafPage(
  pageSize: number,
  isPage1: boolean,
  cells: Array<{ rowid: number; payload: Uint8Array }>,
): Uint8Array {
  const page = new Uint8Array(pageSize);
  const bh = isPage1 ? 100 : 0;
  page[bh] = 0x0d; // leaf table B-tree
  const dv = new DataView(page.buffer);
  dv.setUint16(bh + 3, cells.length, false);

  let writeCursor = pageSize;
  const cellOffsets: number[] = [];
  for (const cell of cells) {
    const encoded = [
      ...encodeSqliteVarint(cell.payload.length),
      ...encodeSqliteVarint(cell.rowid),
      ...cell.payload,
    ];
    writeCursor -= encoded.length;
    page.set(encoded, writeCursor);
    cellOffsets.push(writeCursor);
  }

  dv.setUint16(bh + 5, writeCursor, false);
  for (let i = 0; i < cellOffsets.length; i += 1) {
    dv.setUint16(bh + 8 + i * 2, cellOffsets[i]!, false);
  }
  return page;
}

function buildInteriorPage(
  pageSize: number,
  isPage1: boolean,
  children: Array<{ leftChildPage: number; key: number }>,
  rightMostChildPage: number,
): Uint8Array {
  const page = new Uint8Array(pageSize);
  const bh = isPage1 ? 100 : 0;
  page[bh] = 0x05; // interior table B-tree
  const dv = new DataView(page.buffer);
  dv.setUint16(bh + 3, children.length, false);
  dv.setUint32(bh + 8, rightMostChildPage, false);

  let writeCursor = pageSize;
  const cellOffsets: number[] = [];
  for (const ch of children) {
    const keyBytes = encodeSqliteVarint(ch.key);
    const cellLen = 4 + keyBytes.length;
    writeCursor -= cellLen;
    dv.setUint32(writeCursor, ch.leftChildPage, false);
    page.set(keyBytes, writeCursor + 4);
    cellOffsets.push(writeCursor);
  }

  dv.setUint16(bh + 5, writeCursor, false);
  for (let i = 0; i < cellOffsets.length; i += 1) {
    dv.setUint16(bh + 12 + i * 2, cellOffsets[i]!, false);
  }
  return page;
}

function buildSyntheticMultiPageAnkiSqlite(): Uint8Array {
  const pageSize = 512;
  // Page 1: interior sqlite_schema pointing to Page 2 & Page 3 (multi-page sqlite_schema!)
  // Page 2: schema rows for notes & cards
  // Page 3: schema row for revlog
  // Page 4: interior notes page pointing to Page 5 & Page 6 (multi-page notes + overflow!)
  // Page 5: note 1 (with overflow payload on Page 7)
  // Page 6: note 2 (with cloze & HTML)
  // Page 7: overflow page for note 1
  // Page 8: cards leaf page
  // Page 9: revlog leaf page

  const page1 = buildInteriorPage(
    pageSize,
    true,
    [{ leftChildPage: 2, key: 2 }],
    3,
  );
  // Write SQLite3 header into page 1
  page1.set(new TextEncoder().encode('SQLite format 3\0'), 0);
  const dv1 = new DataView(page1.buffer);
  dv1.setUint16(16, pageSize, false);
  page1[18] = 1;
  page1[19] = 1;
  page1[20] = 0; // reserved = 0

  const page2 = buildLeafPage(pageSize, false, [
    {
      rowid: 1,
      payload: encodeSqliteRecord([
        'table',
        'notes',
        'notes',
        4,
        'CREATE TABLE notes (id INTEGER PRIMARY KEY, guid TEXT, mid INTEGER, mod INTEGER, usn INTEGER, tags TEXT, flds TEXT, sfld TEXT)',
      ]),
    },
    {
      rowid: 2,
      payload: encodeSqliteRecord([
        'table',
        'cards',
        'cards',
        8,
        'CREATE TABLE cards (id INTEGER PRIMARY KEY, nid INTEGER, did INTEGER, ord INTEGER, mod INTEGER, usn INTEGER, type INTEGER, queue INTEGER, due INTEGER, ivl INTEGER, factor INTEGER, reps INTEGER, lapses INTEGER)',
      ]),
    },
  ]);

  const page3 = buildLeafPage(pageSize, false, [
    {
      rowid: 3,
      payload: encodeSqliteRecord([
        'table',
        'revlog',
        'revlog',
        9,
        'CREATE TABLE revlog (id INTEGER PRIMARY KEY, cid INTEGER, usn INTEGER, ease INTEGER, ivl INTEGER, lastIvl INTEGER, factor INTEGER, time INTEGER, type INTEGER)',
      ]),
    },
  ]);

  const page4 = buildInteriorPage(
    pageSize,
    false,
    [{ leftChildPage: 5, key: 101 }],
    6,
  );

  // Note 1: large flds that forces an overflow chain onto Page 7 (> 477 bytes local)
  const longNoteExample =
    'We must scrutinize the audit report carefully before signing. '.repeat(9);
  const note1Payload = encodeSqliteRecord([
    null, // INTEGER PRIMARY KEY -> uses rowid 101
    'guid-101',
    1,
    1700000000,
    0,
    'toeic',
    `<div><b>{{c1::scrutinize}}</b></div>\x1fkiểm tra kỹ lưỡng · ${longNoteExample}`,
    'scrutinize',
  ]);

  // Split note1Payload into local + overflow page 7
  // U = 512, X = 477, M = (((512-12)*32)/255|0)-23 = 39, K = 39 + ((N - 39) % 508)
  const U = pageSize;
  const M = Math.floor(((U - 12) * 32) / 255) - 23;
  const K = M + ((note1Payload.length - M) % (U - 4));
  const localLen = K <= U - 35 ? K : M;

  const page5 = new Uint8Array(pageSize);
  page5[0] = 0x0d;
  const dv5 = new DataView(page5.buffer);
  dv5.setUint16(3, 1, false);
  const localSlice = note1Payload.slice(0, localLen);
  const cell5Header = [
    ...encodeSqliteVarint(note1Payload.length),
    ...encodeSqliteVarint(101),
  ];
  const cell5TotalLen = cell5Header.length + localSlice.length + 4;
  const cell5Offset = pageSize - cell5TotalLen;
  page5.set(cell5Header, cell5Offset);
  page5.set(localSlice, cell5Offset + cell5Header.length);
  dv5.setUint32(cell5Offset + cell5Header.length + localSlice.length, 7, false); // overflow -> page 7
  dv5.setUint16(5, cell5Offset, false);
  dv5.setUint16(8, cell5Offset, false);

  const page7 = new Uint8Array(pageSize);
  const dv7 = new DataView(page7.buffer);
  dv7.setUint32(0, 0, false); // last overflow page
  page7.set(note1Payload.slice(localLen), 4);

  const page6 = buildLeafPage(pageSize, false, [
    {
      rowid: 102,
      payload: encodeSqliteRecord([
        null,
        'guid-102',
        1,
        1700000000,
        0,
        'toeic',
        '{{c1::allocate::phân bổ}}<br/>The manager will allocate funds.',
        'allocate',
      ]),
    },
  ]);

  const page8 = buildLeafPage(pageSize, false, [
    {
      rowid: 201,
      payload: encodeSqliteRecord([
        null,
        101,
        1,
        0,
        1700000000,
        0,
        2, // type=review
        2, // queue=review
        10,
        12, // ivl = 12 days
        2500, // ease factor 2.5
        4, // reps
        1, // lapses
      ]),
    },
  ]);

  const page9 = buildLeafPage(pageSize, false, [
    {
      rowid: 1700000000123, // 9-byte/64-bit integer rowid!
      payload: encodeSqliteRecord([
        null,
        201,
        0,
        3, // ease Good
        12,
        5,
        2500,
        1800,
        1,
      ]),
    },
  ]);

  const total = new Uint8Array(pageSize * 9);
  [page1, page2, page3, page4, page5, page6, page7, page8, page9].forEach(
    (p, idx) => total.set(p, idx * pageSize),
  );
  return total;
}

describe('dataSovereignty (JSON / RFC-4180 CSV / Markdown / Anki .apkg)', () => {
  beforeEach(async () => {
    localStorage.clear();
    await resetFlashcardDbForTests();
  });

  it('exports full JSON backup and re-imports FSRS, logs, sentences, and customVocab', async () => {
    const fsrsMap: Record<string, FsrsCardRecord> = {
      'toeic-001': {
        cardId: 'toeic-001',
        due: 1_700_500_000_000,
        stability: 8.5,
        difficulty: 4.8,
        elapsedDays: 3,
        scheduledDays: 8,
        learningSteps: 0,
        reps: 3,
        lapses: 0,
        state: 2,
        lastReview: 1_700_000_000_000,
      },
    };
    const logs: ReviewLogEntry[] = [
      {
        id: 'log-1',
        card_id: 'toeic-001',
        rating: 3,
        review_time: 1_700_000_000_000,
        response_latency_ms: 1200,
        elapsed_days: 3,
        scheduled_days: 8,
        state_before: 2,
        stability_after: 8.5,
        difficulty_after: 4.8,
      },
    ];

    const json = exportBackupJsonString({
      srs: {},
      sentences: { 'toeic-001': 'Backup sentence.' },
      settings: DEFAULT_SETTINGS,
      customVocab: [],
      fsrs: fsrsMap,
      reviewLogs: logs,
    });

    localStorage.clear();
    const summary = await importJsonBackup(json, SAMPLE_VOCAB);
    expect(summary.restoredProgressCount).toBe(1);
    expect(summary.restoredSentenceCount).toBe(1);
    expect(loadFsrsMap()['toeic-001']?.stability).toBe(8.5);
  });

  it('exports RFC-4180 CSV with FSRS metrics and imports CSV with quoted commas without duplicates', async () => {
    const csv = exportCsvString(SAMPLE_VOCAB, {
      'toeic-001': {
        cardId: 'toeic-001',
        due: 1_700_500_000_000,
        stability: 5.2,
        difficulty: 5.0,
        elapsedDays: 1,
        scheduledDays: 5,
        learningSteps: 0,
        reps: 2,
        lapses: 0,
        state: 2,
        lastReview: 1_700_000_000_000,
      },
    });
    expect(csv).toContain('"hoàn tiền, bồi hoàn chi phí"');
    expect(csv).toContain(
      '"The company will reimburse ""approved"" costs, promptly."',
    );
    expect(csv).toContain('5.20');

    const incomingCsv = [
      'word,ipa,pos,meaning_vi,topic,level,example_en',
      'reimburse,/r/,v,"trùng từ, bỏ qua",Contracts & Legal,750,"Already exists"',
      'mitigate,/ˈmɪtɪɡeɪt/,v,"giảm nhẹ, xoa dịu","Contracts & Legal",750,"We must mitigate ""key"" risks, early."',
    ].join('\r\n');

    const res = await importCsvString(incomingCsv, SAMPLE_VOCAB);
    expect(res.addedVocabCount).toBe(1);
    const custom = loadCustomVocab();
    expect(custom).toHaveLength(1);
    expect(custom[0]?.word).toBe('mitigate');
    expect(custom[0]?.meaning_vi).toBe('giảm nhẹ, xoa dịu');
    expect(custom[0]?.example_en).toBe('We must mitigate "key" risks, early.');
  });

  it('exports clean Markdown tables grouped by topic', () => {
    const md = exportMarkdownString(SAMPLE_VOCAB, {});
    expect(md).toContain('# Sổ tay từ vựng TOEIC');
    expect(md).toContain('## Finance, Banking & Accounting');
    expect(md).toContain(
      '| reimburse | /ˌriːɪmˈbɜːrs/ | v | hoàn tiền, bồi hoàn chi phí |',
    );
  });

  it('strips Anki cloze syntax and HTML tags cleanly', () => {
    expect(
      stripAnkiMarkup('<div><b>{{c1::allocate::phân bổ}}</b>&nbsp;funds</div>'),
    ).toBe('allocate funds');
  });

  it('parses multi-page SQLite3 .apkg with interior B-trees, overflow pages, varints, and revlog history', async () => {
    const sqliteBytes = buildSyntheticMultiPageAnkiSqlite();
    const apkgBytes = zipSync({
      'collection.anki21': sqliteBytes,
      media: strToU8('{}'),
    });

    const summary = await importApkgBuffer(apkgBytes.buffer, SAMPLE_VOCAB);
    expect(summary.addedVocabCount).toBe(2);
    expect(summary.restoredProgressCount).toBeGreaterThanOrEqual(1);

    const custom = loadCustomVocab();
    expect(custom.map((c) => c.word)).toEqual(['scrutinize', 'allocate']);
    expect(custom[0]?.meaning_vi).toContain('kiểm tra kỹ lưỡng');
    expect(custom[0]?.meaning_vi).toContain('We must scrutinize');

    const fsrs = loadFsrsMap();
    const scrutinizeCard = custom.find((c) => c.word === 'scrutinize');
    expect(scrutinizeCard).toBeDefined();
    expect(fsrs[scrutinizeCard!.id]?.stability).toBe(12);
    expect(fsrs[scrutinizeCard!.id]?.reps).toBe(4);
  });

  it('returns clear error for modern zstd .anki21b .apkg exports without legacy db', async () => {
    const zstdMagic = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 0x00, 0x01]);
    const apkgBytes = zipSync({
      'collection.anki21b': zstdMagic,
      media: strToU8('{}'),
    });

    await expect(
      importApkgBuffer(apkgBytes.buffer, SAMPLE_VOCAB),
    ).rejects.toThrow(/zstd|\.anki21b/i);
  });

  it('imports legacy-compatible .apkg containing BOTH zstd collection.anki21b and valid collection.anki21', async () => {
    const sqliteBytes = buildSyntheticMultiPageAnkiSqlite();
    const zstdMagic = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 0x00, 0x01]);
    const apkgBytes = zipSync({
      'collection.anki21b': zstdMagic,
      'collection.anki21': sqliteBytes,
      media: strToU8('{}'),
    });

    const summary = await importApkgBuffer(apkgBytes.buffer, SAMPLE_VOCAB);
    expect(summary.addedVocabCount).toBe(2);
    expect(loadCustomVocab().map((c) => c.word)).toEqual([
      'scrutinize',
      'allocate',
    ]);
  });

  it('preserves existing learned FSRS progress when importing matching .apkg words', async () => {
    saveFsrsMap({
      'toeic-001': {
        cardId: 'toeic-001',
        due: 1_800_000_000_000,
        stability: 42.5,
        difficulty: 3.1,
        elapsedDays: 10,
        scheduledDays: 42,
        learningSteps: 0,
        reps: 9,
        lapses: 0,
        state: 2,
        lastReview: 1_750_000_000_000,
      },
    });

    // Build SQLite DB with note for existing word 'reimburse' and card reps=1, ivl=2
    const pageSize = 512;
    const page1 = buildLeafPage(pageSize, true, [
      {
        rowid: 1,
        payload: encodeSqliteRecord([
          'table',
          'notes',
          'notes',
          2,
          'CREATE TABLE notes (id INTEGER PRIMARY KEY, flds TEXT)',
        ]),
      },
      {
        rowid: 2,
        payload: encodeSqliteRecord([
          'table',
          'cards',
          'cards',
          3,
          'CREATE TABLE cards (id INTEGER PRIMARY KEY, nid INTEGER, type INTEGER, ivl INTEGER, factor INTEGER, reps INTEGER, lapses INTEGER)',
        ]),
      },
    ]);
    page1.set(new TextEncoder().encode('SQLite format 3\0'), 0);
    new DataView(page1.buffer).setUint16(16, pageSize, false);
    page1[18] = 1;
    page1[19] = 1;

    const page2 = buildLeafPage(pageSize, false, [
      {
        rowid: 50,
        payload: encodeSqliteRecord([null, 'reimburse\x1fhoàn tiền']),
      },
    ]);
    const page3 = buildLeafPage(pageSize, false, [
      { rowid: 60, payload: encodeSqliteRecord([null, 50, 2, 2, 2500, 1, 0]) },
    ]);
    const db = new Uint8Array(pageSize * 3);
    [page1, page2, page3].forEach((p, idx) => db.set(p, idx * pageSize));

    const apkgBytes = zipSync({ 'collection.anki21': db });
    await importApkgBuffer(apkgBytes.buffer, SAMPLE_VOCAB);

    const fsrs = loadFsrsMap();
    expect(fsrs['toeic-001']?.stability).toBe(42.5);
    expect(fsrs['toeic-001']?.reps).toBe(9);
  });

  it('rejects malformed SQLite pageSize and oversized cell payloads cleanly without RangeError', () => {
    const badPageSize = new Uint8Array(512);
    badPageSize.set(new TextEncoder().encode('SQLite format 3\0'), 0);
    new DataView(badPageSize.buffer).setUint16(16, 300, false); // invalid non-power-of-2 < 512
    expect(() => new SqliteReader(badPageSize)).toThrow(
      /pageSize|không hợp lệ/i,
    );

    const badPayload = buildLeafPage(512, true, [
      { rowid: 1, payload: new Uint8Array([0x01]) },
    ]);
    badPayload.set(new TextEncoder().encode('SQLite format 3\0'), 0);
    new DataView(badPayload.buffer).setUint16(16, 512, false);
    // Corrupt cell payload varint at cell offset (last cell starts at 512 - 3 = 509)
    const dv = new DataView(badPayload.buffer);
    const cellOff = dv.getUint16(108, false);
    badPayload[cellOff] = 0x8f; // huge varint > buffer length
    badPayload[cellOff + 1] = 0x7f;
    expect(() => new SqliteReader(badPayload)).toThrow(
      /hỏng|vượt quá|không hợp lệ/i,
    );
  });
});
