import { describe, expect, it } from 'vitest';
import { detectAttachmentKind, parseDelimitedText } from '@/lib/documentPreview';

describe('documentPreview helpers', () => {
  it('detects attachment kinds accurately ignoring query strings', () => {
    expect(detectAttachmentKind('https://cdn/banner.webp?v=123')).toBe('image');
    expect(detectAttachmentKind('https://cdn/report.pdf#page=2')).toBe('pdf');
    expect(detectAttachmentKind('notes.txt')).toBe('text');
    expect(detectAttachmentKind('readme.md')).toBe('text');
    expect(detectAttachmentKind('data.csv')).toBe('csv');
    expect(detectAttachmentKind('data.tsv')).toBe('tsv');
    expect(detectAttachmentKind('contract.docx')).toBe('docx');
    expect(detectAttachmentKind('stats.xlsx')).toBe('xlsx');
    expect(detectAttachmentKind('archive.zip')).toBe('other');
  });

  it('parses CSV and TSV with quoted commas and escaped quotes', () => {
    const csv = 'Name,Role,Note\n"Sơn Tùng, M-TP",main,"Line ""1"""\nĐen,featured,Live';
    const parsed = parseDelimitedText(csv, ',');
    expect(parsed.truncated).toBe(false);
    expect(parsed.rows).toEqual([
      ['Name', 'Role', 'Note'],
      ['Sơn Tùng, M-TP', 'main', 'Line "1"'],
      ['Đen', 'featured', 'Live'],
    ]);

    const tsv = 'Col1\tCol2\nA\tB';
    expect(parseDelimitedText(tsv, '\t').rows).toEqual([
      ['Col1', 'Col2'],
      ['A', 'B'],
    ]);
  });
});
