import React, { useEffect } from 'react';
import { AlertCircle, ShieldCheck, X } from 'lucide-react';
import { LEGAL_DOCUMENTS, LegalDocumentId } from '../../domain/compliance';
import { DaxModalShell } from '../motion/MotionPrimitives';

interface LegalDocumentsModalProps {
  open: boolean;
  activeDoc: LegalDocumentId;
  onSelectDoc: (doc: LegalDocumentId) => void;
  onClose: () => void;
  supportEmail?: string | null;
}

export function LegalDocumentsModal({
  open,
  activeDoc,
  onSelectDoc,
  onClose,
  supportEmail,
}: LegalDocumentsModalProps) {
  const currentDoc =
    LEGAL_DOCUMENTS.find((doc) => doc.id === activeDoc) ?? LEGAL_DOCUMENTS[0];

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <DaxModalShell
      open={open}
      onClose={onClose}
      ariaLabelledBy="legal-doc-modal-title"
      maxWidthClass="max-w-3xl"
    >
      <div className="flex flex-col max-h-[86vh]">
        <div className="flex items-start justify-between gap-4 border-b border-zinc-800 px-6 py-4 bg-[#111318]">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#06B6D4]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Central Legal e Privacidade · daxSites</span>
            </div>
            <h3
              id="legal-doc-modal-title"
              className="font-display text-lg font-bold text-white mt-1"
            >
              {currentDoc.title}
            </h3>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Base normativa: {currentDoc.legalBasis} · Atualizado em {currentDoc.updatedAt}
            </p>
          </div>
          <button
            type="button"
            aria-label="Fechar documentos legais"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 border-b border-zinc-800 bg-[#0D0F14] px-6 py-3">
          {LEGAL_DOCUMENTS.map((doc) => {
            const active = doc.id === currentDoc.id;
            return (
              <button
                key={doc.id}
                type="button"
                onClick={() => onSelectDoc(doc.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#2563EB] text-white'
                    : 'border border-zinc-700/80 bg-[#1B1F28] text-zinc-300 hover:bg-[#242934] hover:border-zinc-500 hover:text-white'
                }`}
              >
                {doc.shortTitle}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 dax-scroll">
          {currentDoc.id === 'fornecedor' && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-950/20 px-4 py-3 text-xs text-amber-200 flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
              <div>
                <p className="font-semibold">Campos pendentes de preenchimento jurídico</p>
                <p className="mt-0.5 text-amber-100/90">
                  Os campos marcados com{' '}
                  <span className="font-mono">[PREENCHER / A CONFIRMAR]</span> devem ser
                  completados com os dados reais do titular ou pessoa jurídica antes da operação
                  comercial em escala, conforme Decreto Federal nº 7.962/2013 e Art. 41 da LGPD.
                </p>
              </div>
            </div>
          )}

          {currentDoc.sections.map((section) => (
            <section
              key={section.heading}
              className="rounded-xl border border-zinc-800/85 bg-[#0D0F14] p-4 space-y-2.5"
            >
              <h4 className="font-display text-sm font-bold text-white">{section.heading}</h4>
              {section.body.map((paragraph, idx) => {
                const hasPlaceholder = paragraph.includes('[PREENCHER');
                return (
                  <p
                    key={idx}
                    className={`text-xs sm:text-sm leading-relaxed ${
                      hasPlaceholder
                        ? 'rounded-md border border-amber-500/30 bg-amber-950/15 px-3 py-2 font-mono text-xs text-amber-200'
                        : 'text-zinc-300'
                    }`}
                  >
                    {paragraph}
                  </p>
                );
              })}
            </section>
          ))}

          {supportEmail && (
            <div className="rounded-xl border border-zinc-800 bg-[#111318] px-4 py-3 text-xs text-zinc-300">
              Canal oficial de atendimento e solicitações LGPD:{' '}
              <strong className="font-mono text-[#06B6D4]">{supportEmail}</strong>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-zinc-800 bg-[#111318] px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="dax-btn dax-btn-primary rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
          >
            Entendido e fechar
          </button>
        </div>
      </div>
    </DaxModalShell>
  );
}
