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

function renderInline(line: string, keyPrefix: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  // Match **bold**, `code`, or inline $math$ complexity expressions safely (no dangerouslySetInnerHTML!)
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\$[^$\n]+\$)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let k = 0;
  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIdx) {
      parts.push(line.slice(lastIdx, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(<strong key={`${keyPrefix}-b-${k++}`}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code key={`${keyPrefix}-c-${k++}`} className="md-inline-code">
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('$') && token.endsWith('$')) {
      parts.push(
        <code key={`${keyPrefix}-m-${k++}`} className="md-inline-code">
          {formatMath(token.slice(1, -1))}
        </code>
      );
    }
    lastIdx = match.index + token.length;
  }
  if (lastIdx < line.length) {
    parts.push(line.slice(lastIdx));
  }
  return parts;
}

/**
 * Safe, zero-dependency Markdown renderer for AI feedback and interview replies.
 * Renders headings, bold text, inline code, fenced code blocks, and lists without raw HTML injection.
 */
export const MarkdownText: React.FC<MarkdownTextProps> = ({ text }) => {
  const blocks = text.split(/(```[\s\S]*?```)/g);
  return (
    <div className="md-body">
      {blocks.map((block, bi) => {
        if (block.startsWith('```') && block.endsWith('```')) {
          const inner = block.slice(3, -3).replace(/^[a-zA-Z0-9_-]*\n/, '');
          return (
            <pre key={`cb-${bi}`} className="md-code-block">
              <code>{inner}</code>
            </pre>
          );
        }
        const lines = block.split(/\r?\n/);
        const nodes: React.ReactNode[] = [];
        let listItems: string[] = [];

        const flushList = (keyBase: string) => {
          if (listItems.length === 0) return;
          nodes.push(
            <ul key={`${keyBase}-ul`} className="md-list">
              {listItems.map((item, li) => (
                <li key={`${keyBase}-li-${li}`}>{renderInline(item, `${keyBase}-li-${li}`)}</li>
              ))}
            </ul>
          );
          listItems = [];
        };

        lines.forEach((rawLine, li) => {
          const line = rawLine.trim();
          const key = `b-${bi}-l-${li}`;
          if (!line) {
            flushList(key);
            return;
          }
          const bulletMatch = line.match(/^(?:[-*]|\d+\.)\s+(.*)$/);
          if (bulletMatch) {
            listItems.push(bulletMatch[1]);
            return;
          }
          flushList(key);
          const hMatch = line.match(/^#{1,4}\s+(.*)$/);
          if (hMatch) {
            nodes.push(
              <div key={key} className="md-heading">
                {renderInline(hMatch[1], key)}
              </div>
            );
            return;
          }
          nodes.push(
            <p key={key} className="md-para">
              {renderInline(line, key)}
            </p>
          );
        });
        flushList(`b-${bi}-end`);
        return <React.Fragment key={`frag-${bi}`}>{nodes}</React.Fragment>;
      })}
    </div>
  );
};
