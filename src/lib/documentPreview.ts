/**
 * Pure browser-native document preview parser (zero external dependencies):
 * - TXT / MD / JSON / LOG -> plain text
 * - CSV / TSV -> 2D string table
 * - DOCX -> extracted paragraphs from word/document.xml
 * - XLSX -> sheet list + 2D string tables from xl/workbook.xml + xl/sharedStrings.xml + xl/worksheets/*
 */

export type ParsedAttachment =
  | { kind: 'text'; text: string }
  | { kind: 'table'; sheets: Array<{ name: string; rows: string[][]; truncated: boolean }> }
  | { kind: 'docx'; paragraphs: string[] };

const MAX_ROWS = 200;
const MAX_COLS = 24;

export function detectAttachmentKind(
  name: string
): 'image' | 'pdf' | 'text' | 'csv' | 'tsv' | 'docx' | 'xlsx' | 'other' {
  const clean = name.split(/[?#]/)[0].toLowerCase();
  if (/\.(png|jpe?g|webp|gif|svg)$/.test(clean)) return 'image';
  if (/\.pdf$/.test(clean)) return 'pdf';
  if (/\.(txt|md|json|log)$/.test(clean)) return 'text';
  if (/\.csv$/.test(clean)) return 'csv';
  if (/\.tsv$/.test(clean)) return 'tsv';
  if (/\.docx$/.test(clean)) return 'docx';
  if (/\.xlsx$/.test(clean)) return 'xlsx';
  return 'other';
}

export function parseDelimitedText(raw: string, delimiter: ',' | '\t'): { rows: string[][]; truncated: boolean } {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let truncated = false;

  const pushRow = () => {
    if (rows.length >= MAX_ROWS) {
      truncated = true;
      return;
    }
    row.push(field);
    field = '';
    if (row.some((c) => c.length > 0)) {
      rows.push(row.slice(0, MAX_COLS));
    }
    row = [];
  };

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (inQuotes) {
      if (ch === '"') {
        if (raw[i + 1] === '"') {
          field += '"';
          i++;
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
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (raw[i + 1] === '\n') i++;
      pushRow();
      if (truncated) break;
    } else if (ch === '\n') {
      pushRow();
      if (truncated) break;
    } else {
      field += ch;
    }
  }
  if (!truncated && (field.length > 0 || row.length > 0)) {
    pushRow();
  }
  return { rows, truncated };
}

async function inflateRawBytes(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Trình duyệt không hỗ trợ giải nén tệp Office trực tiếp.');
  }
  const stream = new DecompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  const safeCopy = new Uint8Array(compressed.byteLength);
  safeCopy.set(compressed);
  await writer.write(safeCopy);
  await writer.close();
  const res = await new Response(stream.readable).arrayBuffer();
  return new Uint8Array(res);
}

async function unzipEntries(buffer: ArrayBuffer): Promise<Map<string, () => Promise<Uint8Array>>> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const decoder = new TextDecoder('utf-8');

  // Find End of Central Directory (EOCD) signature 0x06054b50
  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.length - 65558);
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Tệp không đúng định dạng Office OpenXML (.docx / .xlsx).');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  const entries = new Map<string, () => Promise<Uint8Array>>();

  let ptr = cdOffset;
  for (let idx = 0; idx < totalEntries; idx++) {
    if (ptr + 46 > bytes.length || view.getUint32(ptr, true) !== 0x02014b50) break;
    const method = view.getUint16(ptr + 10, true);
    const compSize = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);
    const name = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
    ptr += 46 + nameLen + extraLen + commentLen;

    entries.set(name, async () => {
      if (localHeaderOffset + 30 > bytes.length || view.getUint32(localHeaderOffset, true) !== 0x04034b50) {
        throw new Error(`Không đọc được mục "${name}" trong tệp.`);
      }
      const lNameLen = view.getUint16(localHeaderOffset + 26, true);
      const lExtraLen = view.getUint16(localHeaderOffset + 28, true);
      const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
      const raw = bytes.subarray(dataStart, dataStart + compSize);
      if (method === 0) return raw;
      if (method === 8) return inflateRawBytes(raw);
      throw new Error(`Phương thức nén không được hỗ trợ (${method}).`);
    });
  }

  return entries;
}

function parseXml(xmlText: string): Document {
  const parser = new DOMParser();
  return parser.parseFromString(xmlText, 'application/xml');
}

function colLettersToIndex(ref: string): number {
  const letters = ref.replace(/[^A-Z]/gi, '').toUpperCase();
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, col - 1);
}

export async function parseDocxBuffer(buffer: ArrayBuffer): Promise<string[]> {
  const entries = await unzipEntries(buffer);
  const loader = entries.get('word/document.xml');
  if (!loader) throw new Error('Không tìm thấy nội dung word/document.xml trong tệp DOCX.');
  const xmlText = new TextDecoder('utf-8').decode(await loader());
  const doc = parseXml(xmlText);
  const paragraphs: string[] = [];
  const pNodes = Array.from(doc.getElementsByTagNameNS('*', 'p'));
  for (const p of pNodes) {
    const texts = Array.from(p.getElementsByTagNameNS('*', 't')).map((t) => t.textContent ?? '');
    const joined = texts.join('').trim();
    if (joined) paragraphs.push(joined);
  }
  return paragraphs;
}

export async function parseXlsxBuffer(
  buffer: ArrayBuffer
): Promise<Array<{ name: string; rows: string[][]; truncated: boolean }>> {
  const entries = await unzipEntries(buffer);
  const decoder = new TextDecoder('utf-8');

  const sharedStrings: string[] = [];
  const ssLoader = entries.get('xl/sharedStrings.xml');
  if (ssLoader) {
    const ssDoc = parseXml(decoder.decode(await ssLoader()));
    const siNodes = Array.from(ssDoc.getElementsByTagNameNS('*', 'si'));
    for (const si of siNodes) {
      const txt = Array.from(si.getElementsByTagNameNS('*', 't'))
        .map((t) => t.textContent ?? '')
        .join('');
      sharedStrings.push(txt);
    }
  }

  const sheetMeta: Array<{ name: string; path: string }> = [];
  const wbLoader = entries.get('xl/workbook.xml');
  const relsLoader = entries.get('xl/_rels/workbook.xml.rels');
  const relMap = new Map<string, string>();
  if (relsLoader) {
    const relsDoc = parseXml(decoder.decode(await relsLoader()));
    for (const rel of Array.from(relsDoc.getElementsByTagNameNS('*', 'Relationship'))) {
      const id = rel.getAttribute('Id') || '';
      const target = (rel.getAttribute('Target') || '').replace(/^\/+/, '');
      if (id && target) {
        relMap.set(id, target.startsWith('xl/') ? target : `xl/${target}`);
      }
    }
  }
  if (wbLoader) {
    const wbDoc = parseXml(decoder.decode(await wbLoader()));
    const sheets = Array.from(wbDoc.getElementsByTagNameNS('*', 'sheet'));
    sheets.forEach((sheet, idx) => {
      const name = sheet.getAttribute('name') || `Sheet ${idx + 1}`;
      const rid = sheet.getAttribute('r:id') || sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || '';
      const path = relMap.get(rid) || `xl/worksheets/sheet${idx + 1}.xml`;
      if (entries.has(path)) sheetMeta.push({ name, path });
    });
  }

  if (!sheetMeta.length) {
    for (const key of entries.keys()) {
      if (/^xl\/worksheets\/sheet\d+\.xml$/i.test(key)) {
        sheetMeta.push({ name: key.replace(/^xl\/worksheets\/|\.xml$/g, ''), path: key });
      }
    }
  }

  const results: Array<{ name: string; rows: string[][]; truncated: boolean }> = [];
  for (const meta of sheetMeta.slice(0, 8)) {
    const loader = entries.get(meta.path);
    if (!loader) continue;
    const sheetDoc = parseXml(decoder.decode(await loader()));
    const rowNodes = Array.from(sheetDoc.getElementsByTagNameNS('*', 'row'));
    const truncated = rowNodes.length > MAX_ROWS;
    const rows: string[][] = [];

    for (const rowNode of rowNodes.slice(0, MAX_ROWS)) {
      const cells: string[] = [];
      for (const cNode of Array.from(rowNode.getElementsByTagNameNS('*', 'c'))) {
        const ref = cNode.getAttribute('r') || '';
        const colIdx = ref ? colLettersToIndex(ref) : cells.length;
        if (colIdx >= MAX_COLS) continue;
        while (cells.length <= colIdx) cells.push('');
        const t = cNode.getAttribute('t') || '';
        const vNode = cNode.getElementsByTagNameNS('*', 'v')[0];
        const isNode = cNode.getElementsByTagNameNS('*', 'is')[0];
        let val: string;
        if (t === 's' && vNode?.textContent) {
          val = sharedStrings[Number(vNode.textContent)] ?? '';
        } else if (t === 'inlineStr' && isNode) {
          val = Array.from(isNode.getElementsByTagNameNS('*', 't'))
            .map((x) => x.textContent ?? '')
            .join('');
        } else if (t === 'b' && vNode?.textContent) {
          val = vNode.textContent === '1' ? 'TRUE' : 'FALSE';
        } else {
          val = vNode?.textContent ?? '';
        }
        cells[colIdx] = val;
      }
      if (cells.some((x) => x.length > 0)) rows.push(cells);
    }

    results.push({ name: meta.name, rows, truncated });
  }
  return results;
}
