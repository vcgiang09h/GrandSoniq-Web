import { useEffect, useState } from 'react';
import { Icon } from '@/components/Icons';
import {
  detectAttachmentKind,
  parseDelimitedText,
  parseDocxBuffer,
  parseXlsxBuffer,
  type ParsedAttachment,
} from '@/lib/documentPreview';

export function BannerAttachmentViewer({
  title,
  src,
  fileName,
}: {
  title: string;
  src: string;
  fileName: string;
}) {
  return <BannerAttachmentViewerInner key={`${src}|${fileName}`} title={title} src={src} fileName={fileName} />;
}

function BannerAttachmentViewerInner({
  title,
  src,
  fileName,
}: {
  title: string;
  src: string;
  fileName: string;
}) {
  const kind = detectAttachmentKind(fileName);
  const canParseInline = Boolean(src) && kind !== 'image' && kind !== 'pdf' && kind !== 'other';
  const [parsed, setParsed] = useState<ParsedAttachment | null>(null);
  const [sheetIdx, setSheetIdx] = useState(0);
  const [loading, setLoading] = useState(canParseInline);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!canParseInline) return;
    const controller = new AbortController();

    const run = async () => {
      try {
        const res = await fetch(src, { signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        if (kind === 'text') {
          const text = await res.text();
          setParsed({ kind: 'text', text: text.slice(0, 60_000) });
        } else if (kind === 'csv' || kind === 'tsv') {
          const raw = await res.text();
          const table = parseDelimitedText(raw, kind === 'tsv' ? '\t' : ',');
          setParsed({ kind: 'table', sheets: [{ name: kind.toUpperCase(), ...table }] });
        } else if (kind === 'docx') {
          const buf = await res.arrayBuffer();
          const paragraphs = await parseDocxBuffer(buf);
          setParsed({ kind: 'docx', paragraphs });
        } else if (kind === 'xlsx') {
          const buf = await res.arrayBuffer();
          const sheets = await parseXlsxBuffer(buf);
          setParsed({ kind: 'table', sheets });
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error
            ? `Không thể đọc trực tiếp tệp (${err.message}). Bạn có thể mở hoặc tải xuống bên dưới.`
            : 'Không thể đọc trực tiếp tệp này.'
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    void run();
    return () => controller.abort();
  }, [canParseInline, kind, src]);

  if (kind === 'image') {
    return <img className="form-preview" alt="Tệp đính kèm" src={src} />;
  }

  if (kind === 'pdf') {
    return (
      <div className="form-grid">
        <iframe className="video-embed" title={title} src={src} />
        <a className="btn small" href={src} target="_blank" rel="noreferrer">
          <Icon name="outward" />
          Mở PDF ở tab mới
        </a>
      </div>
    );
  }

  return (
    <div className="form-grid">
      {loading ? <p className="sub">Đang đọc nội dung tệp...</p> : null}
      {error ? <p className="sub">{error}</p> : null}

      {parsed?.kind === 'text' ? (
        <pre className="doc-preview">{parsed.text || '(Tệp trống)'}</pre>
      ) : null}

      {parsed?.kind === 'docx' ? (
        <div className="doc-preview docx-preview">
          {parsed.paragraphs.length ? (
            parsed.paragraphs.map((p, i) => <p key={i}>{p}</p>)
          ) : (
            <p className="sub">(Không có nội dung văn bản)</p>
          )}
        </div>
      ) : null}

      {parsed?.kind === 'table' && parsed.sheets.length > 0 ? (
        <div className="sheet-preview">
          {parsed.sheets.length > 1 ? (
            <div className="tabs sheet-tabs">
              {parsed.sheets.map((sh, i) => (
                <button
                  key={sh.name}
                  type="button"
                  aria-pressed={sheetIdx === i}
                  onClick={() => setSheetIdx(i)}
                >
                  {sh.name}
                </button>
              ))}
            </div>
          ) : null}
          {(() => {
            const current = parsed.sheets[Math.min(sheetIdx, parsed.sheets.length - 1)];
            if (!current.rows.length) return <p className="sub">(Bảng tính trống)</p>;
            const [head, ...body] = current.rows;
            return (
              <>
                <div className="sheet-scroll">
                  <table className="sheet-table">
                    <thead>
                      <tr>
                        {head.map((cell, ci) => (
                          <th key={ci}>{cell}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {body.map((r, ri) => (
                        <tr key={ri}>
                          {head.map((_, ci) => (
                            <td key={ci}>{r[ci] ?? ''}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {current.truncated ? (
                  <small className="sub">Đang hiển thị tối đa 200 dòng đầu tiên.</small>
                ) : null}
              </>
            );
          })()}
        </div>
      ) : null}

      <a className="btn primary" href={src} target="_blank" rel="noreferrer">
        <Icon name="outward" />
        Mở / tải tệp đính kèm
      </a>
    </div>
  );
}
