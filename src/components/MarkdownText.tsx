import React from 'react';

interface MarkdownTextProps {
  text: string;
}

function formatMath(expr: string): string {
  return expr
    .replace(/\\mathcal\{O\}/g, 'O')
    .replace(/\\log/g, 'log')
    .replace(/\\cdot/g, '·')
    .replace(/\\times/g, '×')
    .replace(/\\le/g, '≤')
    .replace(/\\ge/g, '≥')
    .replace(/\^2/g, '²')
    .replace(/\^3/g, '³')
    .replace(/\{([^}]+)\}/g, '$1')
    .trim();
}

/**
 * Safe inline formatter supporting ***bold italic***, **bold**, *italic*, _italic_,
 * `inline code`, and $math$ without dangerouslySetInnerHTML.
 */
function renderInline(line: string, keyPrefix: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex =
    /(\*\*\*[^*\n]+\*\*\*|\*\*[^*\n]+\*\*|\*(?!\s)[^*\n]+(?<!\s)\*|_(?!\s)[^_\n]+(?<!\s)_|`[^`\n]+`|\$[^$\n]+\$)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let k = 0;
  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIdx) {
      parts.push(line.slice(lastIdx, match.index));
    }
    const token = match[0];
    if (token.startsWith('***') && token.endsWith('***') && token.length > 6) {
      parts.push(
        <strong key={`${keyPrefix}-bi-${k++}`}>
          <em>{token.slice(3, -3)}</em>
        </strong>
      );
    } else if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      parts.push(<strong key={`${keyPrefix}-b-${k++}`}>{token.slice(2, -2)}</strong>);
    } else if (
      ((token.startsWith('*') && token.endsWith('*')) ||
        (token.startsWith('_') && token.endsWith('_'))) &&
      token.length > 2
    ) {
      parts.push(<em key={`${keyPrefix}-i-${k++}`}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      parts.push(
        <code key={`${keyPrefix}-c-${k++}`} className="md-inline-code">
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('$') && token.endsWith('$') && token.length > 2) {
      parts.push(
        <code key={`${keyPrefix}-m-${k++}`} className="md-inline-code">
          {formatMath(token.slice(1, -1))}
        </code>
      );
    } else {
      parts.push(token);
    }
    lastIdx = match.index + token.length;
  }
  if (lastIdx < line.length) {
    parts.push(line.slice(lastIdx));
  }
  return parts;
}

function splitTableRow(row: string): string[] {
  return row
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

function isTableSeparator(line: string): boolean {
  return /^\|?[\s:-]+\|[\s|:-]+\|?$/.test(line.trim());
}

/**
 * Safe, zero-dependency Markdown renderer for AI feedback and interview replies.
 * Renders headings, bold, italics, inline code, fenced code blocks, ordered/unordered lists,
 * horizontal rules, and tables without raw HTML injection.
 */
export const MarkdownText: React.FC<MarkdownTextProps> = ({ text }) => {
  try {
    const safeText = typeof text === 'string' ? text : String(text ?? '');
    const blocks = safeText.split(/(```[\s\S]*?```)/g);
    return (
      <div className="md-body">
        {blocks.map((block, bi) => {
          if (block.startsWith('```') && block.endsWith('```') && block.length >= 6) {
            const inner = block.slice(3, -3).replace(/^[a-zA-Z0-9_+#-]*\n/, '');
            return (
              <pre key={`cb-${bi}`} className="md-code-block">
                <code>{inner}</code>
              </pre>
            );
          }
          const lines = block.split(/\r?\n/);
          const nodes: React.ReactNode[] = [];
          let ulItems: string[] = [];
          let olItems: string[] = [];
          let i = 0;

          const flushLists = (keyBase: string) => {
            if (ulItems.length > 0) {
              nodes.push(
                <ul key={`${keyBase}-ul`} className="md-list">
                  {ulItems.map((item, li) => (
                    <li key={`${keyBase}-li-${li}`}>{renderInline(item, `${keyBase}-li-${li}`)}</li>
                  ))}
                </ul>
              );
              ulItems = [];
            }
            if (olItems.length > 0) {
              nodes.push(
                <ol key={`${keyBase}-ol`} className="md-list" style={{ listStyleType: 'decimal' }}>
                  {olItems.map((item, li) => (
                    <li key={`${keyBase}-oli-${li}`}>{renderInline(item, `${keyBase}-oli-${li}`)}</li>
                  ))}
                </ol>
              );
              olItems = [];
            }
          };

          while (i < lines.length) {
            const line = lines[i].trim();
            const key = `b-${bi}-l-${i}`;
            if (!line) {
              flushLists(key);
              i += 1;
              continue;
            }
            if (/^---+$/.test(line) || /^\*\*\*+$/.test(line)) {
              flushLists(key);
              nodes.push(<hr key={key} style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '8px 0' }} />);
              i += 1;
              continue;
            }
            // Markdown table detection
            if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
              flushLists(key);
              const headers = splitTableRow(line);
              i += 2;
              const rows: string[][] = [];
              while (i < lines.length && lines[i].trim().includes('|')) {
                rows.push(splitTableRow(lines[i]));
                i += 1;
              }
              nodes.push(
                <div key={`${key}-tw`} style={{ overflowX: 'auto', margin: '8px 0' }}>
                  <table className="sql-table" style={{ fontSize: 12.5 }}>
                    <thead>
                      <tr>
                        {headers.map((h, hi) => (
                          <th key={hi}>{renderInline(h, `${key}-th-${hi}`)}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r, ri) => (
                        <tr key={ri}>
                          {headers.map((_, ci) => (
                            <td key={ci}>{renderInline(r[ci] ?? '', `${key}-td-${ri}-${ci}`)}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
              continue;
            }
            const ulMatch = line.match(/^[-*•]\s+(.*)$/);
            if (ulMatch) {
              if (olItems.length > 0) flushLists(key);
              ulItems.push(ulMatch[1]);
              i += 1;
              continue;
            }
            const olMatch = line.match(/^\d+\.\s+(.*)$/);
            if (olMatch) {
              if (ulItems.length > 0) flushLists(key);
              olItems.push(olMatch[1]);
              i += 1;
              continue;
            }
            flushLists(key);
            const hMatch = line.match(/^#{1,4}\s+(.*)$/);
            if (hMatch) {
              nodes.push(
                <div key={key} className="md-heading">
                  {renderInline(hMatch[1], key)}
                </div>
              );
              i += 1;
              continue;
            }
            nodes.push(
              <p key={key} className="md-para">
                {renderInline(line, key)}
              </p>
            );
            i += 1;
          }
          flushLists(`b-${bi}-end`);
          return <React.Fragment key={`frag-${bi}`}>{nodes}</React.Fragment>;
        })}
      </div>
    );
  } catch {
    return <div style={{ whiteSpace: 'pre-wrap' }}>{String(text ?? '')}</div>;
  }
};
