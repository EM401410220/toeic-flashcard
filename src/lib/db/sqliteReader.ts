export type SqliteValue = null | number | string | Uint8Array;
export type SqliteRow = Record<string, SqliteValue>;

interface SqliteContext {
  bytes: Uint8Array;
  dv: DataView;
  pageSize: number;
  usableSize: number;
  totalPages: number;
}

interface RawRow {
  rowid: number;
  values: SqliteValue[];
}

const SQLITE_MAGIC = 'SQLite format 3\0';
const textDecoder = new TextDecoder('utf-8');

function toSafeNumber(val: bigint): number {
  if (
    val >= BigInt(Number.MIN_SAFE_INTEGER) &&
    val <= BigInt(Number.MAX_SAFE_INTEGER)
  ) {
    return Number(val);
  }
  return Number(val);
}

export function readVarint(
  bytes: Uint8Array,
  offset: number,
): { value: bigint; length: number } {
  if (offset < 0 || offset >= bytes.length) {
    throw new Error(
      'Dữ liệu SQLite3 bị hỏng (varint vượt quá giới hạn bộ đệm).',
    );
  }
  let result = 0n;
  for (let i = 0; i < 8; i += 1) {
    if (offset + i >= bytes.length) {
      throw new Error('Dữ liệu SQLite3 bị hỏng (varint bị cắt cụt).');
    }
    const b = bytes[offset + i]!;
    result = (result << 7n) | BigInt(b & 0x7f);
    if ((b & 0x80) === 0) {
      return { value: result, length: i + 1 };
    }
  }
  if (offset + 8 >= bytes.length) {
    throw new Error('Dữ liệu SQLite3 bị hỏng (varint 9-byte bị cắt cụt).');
  }
  const last = bytes[offset + 8]!;
  result = (result << 8n) | BigInt(last);
  return { value: BigInt.asIntN(64, result), length: 9 };
}

function readSignedIntBE(
  bytes: Uint8Array,
  offset: number,
  byteLen: number,
): number {
  let val = 0n;
  for (let i = 0; i < byteLen; i += 1) {
    val = (val << 8n) | BigInt(bytes[offset + i] ?? 0);
  }
  const bits = BigInt(byteLen * 8);
  const signed = BigInt.asIntN(Number(bits), val);
  return toSafeNumber(signed);
}

function assembleCellPayload(
  ctx: SqliteContext,
  payloadStart: number,
  totalSize: number,
): Uint8Array {
  if (
    !Number.isFinite(totalSize) ||
    totalSize < 0 ||
    totalSize > ctx.bytes.length
  ) {
    throw new Error('Kích thước bản ghi SQLite3 không hợp lệ hoặc bị hỏng.');
  }
  if (payloadStart < 0 || payloadStart >= ctx.bytes.length) {
    throw new Error('Vị trí bản ghi SQLite3 vượt quá giới hạn tệp.');
  }

  const U = ctx.usableSize;
  const X = U - 35;
  if (totalSize <= X) {
    if (payloadStart + totalSize > ctx.bytes.length) {
      throw new Error('Bản ghi SQLite3 bị cắt cụt.');
    }
    return ctx.bytes.slice(payloadStart, payloadStart + totalSize);
  }

  const M = Math.floor(((U - 12) * 32) / 255) - 23;
  const K = M + ((totalSize - M) % (U - 4));
  const localSize = K <= X ? K : M;
  if (localSize < 0 || payloadStart + localSize + 4 > ctx.bytes.length) {
    throw new Error('Phần dữ liệu cục bộ SQLite3 vượt quá giới hạn.');
  }

  const out = new Uint8Array(totalSize);
  const initialCopy = Math.min(localSize, totalSize);
  out.set(ctx.bytes.slice(payloadStart, payloadStart + initialCopy), 0);

  let written = initialCopy;
  let nextOverflowPage = ctx.dv.getUint32(payloadStart + localSize, false);
  const visited = new Set<number>();

  while (written < totalSize && nextOverflowPage > 0) {
    if (nextOverflowPage > ctx.totalPages || visited.has(nextOverflowPage)) {
      throw new Error('Chuỗi trang tràn (overflow) SQLite3 bị hỏng.');
    }
    visited.add(nextOverflowPage);
    const pageOffset = (nextOverflowPage - 1) * ctx.pageSize;
    if (pageOffset + 4 > ctx.bytes.length) {
      throw new Error('Trang tràn SQLite3 vượt quá giới hạn tệp.');
    }
    const nextPtr = ctx.dv.getUint32(pageOffset, false);
    const chunkMax = U - 4;
    const toCopy = Math.min(chunkMax, totalSize - written);
    if (pageOffset + 4 + toCopy > ctx.bytes.length) {
      throw new Error('Nội dung trang tràn SQLite3 bị cắt cụt.');
    }
    out.set(ctx.bytes.slice(pageOffset + 4, pageOffset + 4 + toCopy), written);
    written += toCopy;
    nextOverflowPage = nextPtr;
  }

  return out;
}

function assertPayloadRange(
  payload: Uint8Array,
  pos: number,
  needed: number,
): void {
  if (needed < 0 || pos + needed > payload.length) {
    throw new Error('Dữ liệu cột SQLite3 bị cắt cụt hoặc hỏng.');
  }
}

function decodeRecord(payload: Uint8Array): SqliteValue[] {
  if (payload.length === 0) {
    return [];
  }
  const dv = new DataView(
    payload.buffer,
    payload.byteOffset,
    payload.byteLength,
  );
  const headerInfo = readVarint(payload, 0);
  const headerSize = Number(headerInfo.value);
  if (
    !Number.isFinite(headerSize) ||
    headerSize < headerInfo.length ||
    headerSize > payload.length
  ) {
    throw new Error('Tiêu đề bản ghi SQLite3 không hợp lệ.');
  }
  let headerPos = headerInfo.length;
  const serialTypes: number[] = [];

  while (headerPos < headerSize) {
    const st = readVarint(payload, headerPos);
    serialTypes.push(Number(st.value));
    headerPos += st.length;
  }

  let bodyPos = headerSize;
  const values: SqliteValue[] = [];

  for (const st of serialTypes) {
    if (st === 0) {
      values.push(null);
    } else if (st === 1) {
      assertPayloadRange(payload, bodyPos, 1);
      values.push(readSignedIntBE(payload, bodyPos, 1));
      bodyPos += 1;
    } else if (st === 2) {
      assertPayloadRange(payload, bodyPos, 2);
      values.push(readSignedIntBE(payload, bodyPos, 2));
      bodyPos += 2;
    } else if (st === 3) {
      assertPayloadRange(payload, bodyPos, 3);
      values.push(readSignedIntBE(payload, bodyPos, 3));
      bodyPos += 3;
    } else if (st === 4) {
      assertPayloadRange(payload, bodyPos, 4);
      values.push(readSignedIntBE(payload, bodyPos, 4));
      bodyPos += 4;
    } else if (st === 5) {
      assertPayloadRange(payload, bodyPos, 6);
      values.push(readSignedIntBE(payload, bodyPos, 6));
      bodyPos += 6;
    } else if (st === 6) {
      assertPayloadRange(payload, bodyPos, 8);
      values.push(readSignedIntBE(payload, bodyPos, 8));
      bodyPos += 8;
    } else if (st === 7) {
      assertPayloadRange(payload, bodyPos, 8);
      values.push(dv.getFloat64(bodyPos, false));
      bodyPos += 8;
    } else if (st === 8) {
      values.push(0);
    } else if (st === 9) {
      values.push(1);
    } else if (st >= 12 && st % 2 === 0) {
      const len = (st - 12) / 2;
      assertPayloadRange(payload, bodyPos, len);
      values.push(payload.slice(bodyPos, bodyPos + len));
      bodyPos += len;
    } else if (st >= 13 && st % 2 === 1) {
      const len = (st - 13) / 2;
      assertPayloadRange(payload, bodyPos, len);
      values.push(textDecoder.decode(payload.subarray(bodyPos, bodyPos + len)));
      bodyPos += len;
    } else {
      values.push(null);
    }
  }

  return values;
}

function traverseTableBTree(ctx: SqliteContext, rootPage: number): RawRow[] {
  const rows: RawRow[] = [];
  const visited = new Set<number>();

  const walk = (pageNumber: number) => {
    if (
      pageNumber < 1 ||
      pageNumber > ctx.totalPages ||
      visited.has(pageNumber)
    ) {
      return;
    }
    visited.add(pageNumber);

    const pageOffset = (pageNumber - 1) * ctx.pageSize;
    const bh = pageNumber === 1 ? 100 : 0;
    if (pageOffset + bh + 8 > ctx.bytes.length) {
      throw new Error('Trang B-tree SQLite3 bị cắt cụt.');
    }
    const pageType = ctx.bytes[pageOffset + bh];
    const cellCount = ctx.dv.getUint16(pageOffset + bh + 3, false);

    if (pageType === 0x05) {
      if (pageOffset + bh + 12 + cellCount * 2 > ctx.bytes.length) {
        throw new Error(
          'Mảng con trỏ trang interior SQLite3 vượt quá giới hạn.',
        );
      }
      const rightMostChild = ctx.dv.getUint32(pageOffset + bh + 8, false);
      const ptrArrayStart = pageOffset + bh + 12;
      for (let i = 0; i < cellCount; i += 1) {
        const cellRelOffset = ctx.dv.getUint16(ptrArrayStart + i * 2, false);
        if (
          cellRelOffset >= ctx.pageSize ||
          pageOffset + cellRelOffset + 4 > ctx.bytes.length
        ) {
          throw new Error('Con trỏ cell interior SQLite3 không hợp lệ.');
        }
        const leftChildPage = ctx.dv.getUint32(
          pageOffset + cellRelOffset,
          false,
        );
        walk(leftChildPage);
      }
      walk(rightMostChild);
      return;
    }

    if (pageType === 0x0d) {
      if (pageOffset + bh + 8 + cellCount * 2 > ctx.bytes.length) {
        throw new Error('Mảng con trỏ trang leaf SQLite3 vượt quá giới hạn.');
      }
      const ptrArrayStart = pageOffset + bh + 8;
      for (let i = 0; i < cellCount; i += 1) {
        const cellRelOffset = ctx.dv.getUint16(ptrArrayStart + i * 2, false);
        if (cellRelOffset >= ctx.pageSize) {
          throw new Error('Con trỏ cell leaf SQLite3 không hợp lệ.');
        }
        let cursor = pageOffset + cellRelOffset;
        const payloadSizeInfo = readVarint(ctx.bytes, cursor);
        cursor += payloadSizeInfo.length;
        const rowidInfo = readVarint(ctx.bytes, cursor);
        cursor += rowidInfo.length;

        const payload = assembleCellPayload(
          ctx,
          cursor,
          Number(payloadSizeInfo.value),
        );
        rows.push({
          rowid: toSafeNumber(rowidInfo.value),
          values: decodeRecord(payload),
        });
      }
    }
  };

  walk(rootPage);
  return rows;
}

function splitTopLevelCommas(body: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;
  let quote: string | null = null;

  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i]!;
    if (quote) {
      current += ch;
      if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === '(') {
      depth += 1;
      current += ch;
      continue;
    }
    if (ch === ')') {
      depth = Math.max(0, depth - 1);
      current += ch;
      continue;
    }
    if (ch === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim()) {
    parts.push(current.trim());
  }
  return parts;
}

function parseTableColumns(sql: string): {
  columns: string[];
  rowidAliasIndex: number;
} {
  const openIdx = sql.indexOf('(');
  const closeIdx = sql.lastIndexOf(')');
  if (openIdx === -1 || closeIdx <= openIdx) {
    return { columns: [], rowidAliasIndex: -1 };
  }
  const defs = splitTopLevelCommas(sql.slice(openIdx + 1, closeIdx));
  const columns: string[] = [];
  let rowidAliasIndex = -1;

  for (const def of defs) {
    const upper = def.toUpperCase();
    if (
      upper.startsWith('PRIMARY KEY') ||
      upper.startsWith('FOREIGN KEY') ||
      upper.startsWith('UNIQUE') ||
      upper.startsWith('CHECK') ||
      upper.startsWith('CONSTRAINT')
    ) {
      continue;
    }
    const match = def.match(/^(?:"([^"]+)"|`([^`]+)`|\[([^\]]+)\]|([^\s(,]+))/);
    const colName = match?.[1] ?? match?.[2] ?? match?.[3] ?? match?.[4];
    if (!colName) {
      continue;
    }
    if (rowidAliasIndex === -1 && /\bINTEGER\s+PRIMARY\s+KEY\b/i.test(def)) {
      rowidAliasIndex = columns.length;
    }
    columns.push(colName);
  }

  return { columns, rowidAliasIndex };
}

export class SqliteReader {
  private readonly ctx: SqliteContext;
  private readonly tables = new Map<
    string,
    { rootPage: number; columns: string[]; rowidAliasIndex: number }
  >();

  constructor(buffer: ArrayBuffer | Uint8Array) {
    const bytes =
      buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    if (bytes.length < 100) {
      throw new Error('Tệp SQLite3 không hợp lệ (quá ngắn).');
    }
    const magic = textDecoder.decode(bytes.subarray(0, 16));
    if (magic !== SQLITE_MAGIC) {
      throw new Error('Không phải tệp cơ sở dữ liệu SQLite3 hợp lệ.');
    }

    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const rawPageSize = dv.getUint16(16, false);
    const pageSize = rawPageSize === 1 ? 65536 : rawPageSize;
    if (
      pageSize < 512 ||
      pageSize > 65536 ||
      (pageSize & (pageSize - 1)) !== 0
    ) {
      throw new Error(
        'Tệp SQLite3 bị hỏng hoặc kích thước trang (pageSize) không hợp lệ.',
      );
    }
    const reserved = bytes[20] ?? 0;
    const usableSize = pageSize - reserved;
    const totalPages = Math.floor(bytes.length / pageSize);
    if (usableSize < 480 || totalPages < 1) {
      throw new Error('Tệp SQLite3 bị hỏng hoặc không đủ trang hợp lệ.');
    }

    this.ctx = { bytes, dv, pageSize, usableSize, totalPages };

    // Read sqlite_schema from root page 1
    const schemaRows = traverseTableBTree(this.ctx, 1);
    for (const row of schemaRows) {
      const type = row.values[0];
      const name = row.values[1];
      const rootPage = Number(row.values[3] ?? 0);
      const sql = row.values[4];
      if (
        type === 'table' &&
        typeof name === 'string' &&
        rootPage > 0 &&
        typeof sql === 'string'
      ) {
        const parsed = parseTableColumns(sql);
        this.tables.set(name, {
          rootPage,
          columns: parsed.columns,
          rowidAliasIndex: parsed.rowidAliasIndex,
        });
      }
    }
  }

  getTableNames(): string[] {
    return Array.from(this.tables.keys());
  }

  readTable(tableName: string): SqliteRow[] {
    const meta = this.tables.get(tableName);
    if (!meta) {
      return [];
    }
    const rawRows = traverseTableBTree(this.ctx, meta.rootPage);
    return rawRows.map((raw) => {
      const obj: SqliteRow = {};
      for (let i = 0; i < meta.columns.length; i += 1) {
        const col = meta.columns[i]!;
        const val = i < raw.values.length ? raw.values[i]! : null;
        obj[col] = val === null && i === meta.rowidAliasIndex ? raw.rowid : val;
      }
      return obj;
    });
  }
}
