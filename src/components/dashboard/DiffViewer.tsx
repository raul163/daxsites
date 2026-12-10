import React, { useMemo, useState } from 'react';
import { computeLineDiff } from '../../domain/aiPrompts';

interface DiffViewerProps {
  beforeText: string;
  afterText: string;
  beforeLabel?: string;
  afterLabel?: string;
  maxHeightClass?: string;
}

export function DiffViewer({
  beforeText,
  afterText,
  beforeLabel = 'Anterior',
  afterLabel = 'Atual',
  maxHeightClass = 'max-h-[420px]',
}: DiffViewerProps) {
  const [changesOnly, setChangesOnly] = useState(false);

  const diff = useMemo(
    () => computeLineDiff(beforeText, afterText),
    [beforeText, afterText]
  );

  const visibleLines = useMemo(
    () => (changesOnly ? diff.lines.filter((l) => l.type !== 'unchanged') : diff.lines),
    [changesOnly, diff.lines]
  );

  return (
    <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-zinc-800 bg-[#161921] text-[11px]">
        <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
          <span className="text-zinc-400">
            {beforeLabel} → <strong className="text-zinc-200">{afterLabel}</strong>
          </span>
          <span className="text-emerald-400">+{diff.addedCount} linhas</span>
          <span className="text-rose-400">-{diff.removedCount} linhas</span>
          <span className="text-zinc-500">{diff.unchangedCount} mantidas</span>
        </div>
        <button
          type="button"
          onClick={() => setChangesOnly((v) => !v)}
          className="rounded border border-zinc-700 bg-[#1B1F28] px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-[#242934] hover:border-[#06B6D4] hover:text-white cursor-pointer"
        >
          {changesOnly ? 'Mostrar contexto completo' : 'Somente alterações'}
        </button>
      </div>

      {visibleLines.length === 0 ? (
        <div className="p-6 text-center text-xs text-zinc-400">
          Nenhuma diferença entre as versões comparadas.
        </div>
      ) : (
        <div className={`${maxHeightClass} overflow-y-auto dax-scroll p-3 font-mono text-xs space-y-0.5`}>
          {visibleLines.map((line, idx) => (
            <div
              key={`${idx}-${line.type}`}
              className={`flex items-start gap-2 rounded px-2 py-0.5 whitespace-pre-wrap break-words leading-relaxed ${
                line.type === 'added'
                  ? 'bg-emerald-950/45 text-emerald-200'
                  : line.type === 'removed'
                    ? 'bg-rose-950/45 text-rose-200'
                    : 'text-zinc-400'
              }`}
            >
              <span
                aria-hidden="true"
                className={`select-none w-3 shrink-0 font-bold ${
                  line.type === 'added'
                    ? 'text-emerald-400'
                    : line.type === 'removed'
                      ? 'text-rose-400'
                      : 'text-zinc-600'
                }`}
              >
                {line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '}
              </span>
              <span className="flex-1">{line.text || '\u00A0'}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
