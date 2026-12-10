import React from 'react';

interface MarkdownRendererProps {
  content: string;
}

function renderInlineFormatting(text: string): React.ReactNode[] {
  const segments = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return segments.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-[#1B1F28] px-1.5 py-0.5 font-mono text-[12px] text-[#06B6D4] border border-zinc-700/80"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function MarkdownRenderer({ content }: MarkdownRendererProps) {
  if (!content.trim()) {
    return null;
  }

  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let inCodeBlock = false;
  let codeLines: string[] = [];
  let listItems: string[] = [];

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={`${keyPrefix}-list`} className="space-y-1.5 pl-4 text-sm text-zinc-200 list-disc">
        {listItems.map((item, idx) => (
          <li key={idx} className="leading-relaxed">
            {renderInlineFormatting(item)}
          </li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((line, index) => {
    const trimmed = line.trim();

    if (trimmed.startsWith('```')) {
      flushList(`pre-${index}`);
      if (inCodeBlock) {
        blocks.push(
          <pre
            key={`code-${index}`}
            className="overflow-x-auto rounded-lg border border-zinc-800 bg-[#0D0F14] p-3.5 font-mono text-xs text-zinc-200 leading-relaxed"
          >
            <code>{codeLines.join('\n')}</code>
          </pre>
        );
        codeLines = [];
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
      }
      return;
    }

    if (inCodeBlock) {
      codeLines.push(line);
      return;
    }

    if (!trimmed) {
      flushList(`empty-${index}`);
      return;
    }

    if (trimmed.startsWith('### ')) {
      flushList(`h3-${index}`);
      blocks.push(
        <h3 key={`h3-${index}`} className="font-display text-sm font-bold text-[#06B6D4] pt-2">
          {renderInlineFormatting(trimmed.slice(4))}
        </h3>
      );
      return;
    }

    if (trimmed.startsWith('## ')) {
      flushList(`h2-${index}`);
      blocks.push(
        <h2
          key={`h2-${index}`}
          className="font-display text-base font-bold text-white pt-3 pb-1 border-b border-zinc-800/80"
        >
          {renderInlineFormatting(trimmed.slice(3))}
        </h2>
      );
      return;
    }

    if (trimmed.startsWith('# ')) {
      flushList(`h1-${index}`);
      blocks.push(
        <h1 key={`h1-${index}`} className="font-display text-lg font-bold text-white pt-2">
          {renderInlineFormatting(trimmed.slice(2))}
        </h1>
      );
      return;
    }

    if (/^[-*•]\s+/.test(trimmed)) {
      listItems.push(trimmed.replace(/^[-*•]\s+/, ''));
      return;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      listItems.push(trimmed);
      return;
    }

    flushList(`p-${index}`);
    blocks.push(
      <p key={`p-${index}`} className="text-sm text-zinc-200 leading-relaxed">
        {renderInlineFormatting(trimmed)}
      </p>
    );
  });

  flushList('end');
  if (inCodeBlock && codeLines.length > 0) {
    blocks.push(
      <pre
        key="code-end"
        className="overflow-x-auto rounded-lg border border-zinc-800 bg-[#0D0F14] p-3.5 font-mono text-xs text-zinc-200 leading-relaxed"
      >
        <code>{codeLines.join('\n')}</code>
      </pre>
    );
  }

  return <div className="space-y-3">{blocks}</div>;
}
