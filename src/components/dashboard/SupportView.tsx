import React, { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ExternalLink, HelpCircle, Instagram, Mail, Send } from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { OFFICIAL_INSTAGRAM_URL } from '../../domain/plans';
import { SiteConfig, SupportTicketItem, UserProfile } from '../../types/api';
import { DAX_EASE, DaxSkeletonCard, DaxSpinner } from '../motion/MotionPrimitives';

interface SupportViewProps {
  user: UserProfile | null;
  onNotify: (msg: { type: 'success' | 'error'; text: string }) => void;
}

const SUPPORT_FAQ_ITEMS = [
  {
    q: 'Como funciona a aprovação do pagamento via Pix e em quanto tempo meu plano PRO ativa?',
    a: 'Ao gerar o QR Code Pix em Meu Plano, o código e o TxID ficam vinculados à sua cobrança. Após o pagamento e confirmação pelo webhook Pix ou conferência administrativa, sua conta sobe automaticamente para 250 execuções mensais.',
  },
  {
    q: 'Qual a diferença prática entre Starter (25/mês) e PRO (250/mês)?',
    a: 'O Starter inclui Melhorador de Prompts e Melhorador de Respostas com 25 execuções/mês. O PRO multiplica a capacidade em 10× (250 execuções/mês) e libera Prompt Master (10 especialidades), Analisador 0–100, Coleções, Controle de Versões, Prompt Builder Guiado, AI Playground A/B e histórico de 90 dias.',
  },
  {
    q: 'Como recuperar ou restaurar uma versão anterior de um prompt?',
    a: 'No plano PRO ou Studio, abra Meus Projetos e clique em "Versões" no card do projeto ou acesse o PRO Workspace -> Controle de Versões. Cada alteração salva gera um snapshot restaurável em 1 clique.',
  },
  {
    q: 'O que fazer se o pagamento Pix demorar para atualizar na tela?',
    a: 'Clique em "Já paguei — Verificar status" na tela de cobrança com seu TxID em mãos. Caso a confirmação ainda apareça pendente após alguns minutos, abra um chamado abaixo informando o número da cobrança ou TxID.',
  },
];

function getTicketStatusLabel(status: string): string {
  if (status === 'resolved') return 'Resolvido';
  if (status === 'in_progress') return 'Em análise';
  return 'Aberto';
}

export function SupportView({ user, onNotify }: SupportViewProps) {
  const { authFetch } = useAuth();
  const [tickets, setTickets] = useState<SupportTicketItem[]>([]);
  const [siteConfig, setSiteConfig] = useState<SiteConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [category, setCategory] = useState('duvida');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ticketsRes, configRes] = await Promise.all([
        authFetch('/api/support/tickets'),
        fetch('/api/site-config'),
      ]);
      if (ticketsRes.ok) {
        const tData = await ticketsRes.json();
        setTickets(tData.tickets || []);
      }
      if (configRes.ok) {
        const cData = await configRes.json();
        setSiteConfig(cData);
      }
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || submitting) return;
    setSubmitting(true);
    try {
      const res = await authFetch('/api/support/tickets', {
        method: 'POST',
        body: JSON.stringify({
          name: user.name,
          email: user.email,
          category,
          subject,
          message,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao abrir chamado.');
      setSubject('');
      setMessage('');
      onNotify({
        type: 'success',
        text: data.message || 'Chamado enviado para a equipe daxSites!',
      });
      await loadData();
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Falha ao enviar chamado.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-bold text-white">Suporte e Chamados</h2>
        <p className="text-sm text-zinc-400 mt-1">
          Envie dúvidas sobre planos, cobrança Pix ou recursos do DAX AI e acompanhe as respostas
          aqui.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4"
        >
          <h3 className="font-display text-base font-bold text-white">Abrir novo chamado</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="support-category" className="block text-xs text-zinc-300 mb-1">
                Categoria
              </label>
              <select
                id="support-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-sm text-white"
              >
                <option value="duvida">Dúvida geral</option>
                <option value="cobranca">Pagamento Pix / Assinatura</option>
                <option value="tecnico">Suporte técnico</option>
                <option value="sugestao">Sugestão de melhoria</option>
              </select>
            </div>
            <div>
              <label htmlFor="support-subject" className="block text-xs text-zinc-300 mb-1">
                Assunto
              </label>
              <input
                id="support-subject"
                type="text"
                required
                minLength={3}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Resumo da solicitação"
                className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div>
            <label htmlFor="support-message" className="block text-xs text-zinc-300 mb-1">
              Mensagem detalhada
            </label>
            <textarea
              id="support-message"
              rows={5}
              required
              minLength={8}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Descreva sua dúvida, TxID do Pix ou contexto do problema..."
              className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] p-3.5 text-sm text-white"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="dax-btn inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer disabled:opacity-60"
          >
            {submitting ? <DaxSpinner className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}
            {submitting ? 'Enviando...' : 'Enviar chamado'}
          </button>
        </form>

        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-xl border border-zinc-800 bg-[#161921] p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-white">Canais oficiais</h3>
            {siteConfig?.supportEmail && (
              <div className="flex items-center gap-3 rounded-lg border border-zinc-800 bg-[#0D0F14] p-3">
                <Mail className="h-4 w-4 text-[#06B6D4] shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] text-zinc-400">E-mail de atendimento</p>
                  <p className="text-xs font-mono text-white truncate">{siteConfig.supportEmail}</p>
                </div>
              </div>
            )}
            <a
              href={siteConfig?.instagramUrl || OFFICIAL_INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#0D0F14] p-3 hover:border-[#06B6D4] transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Instagram className="h-4 w-4 text-[#06B6D4] shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] text-zinc-400">Instagram Oficial</p>
                  <p className="text-xs font-mono text-white truncate">
                    {siteConfig?.instagramUrl || OFFICIAL_INSTAGRAM_URL}
                  </p>
                </div>
              </div>
              <ExternalLink className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
            </a>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-[#161921] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <HelpCircle className="h-4 w-4 text-[#06B6D4]" />
              <h3 className="font-display text-base font-bold text-white">
                Dúvidas Frequentes e Soluções Rápidas
              </h3>
            </div>
            <div className="divide-y divide-zinc-800">
              {SUPPORT_FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div key={item.q} className="py-2.5">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      className="w-full flex items-center justify-between gap-2 text-left text-xs font-medium text-white hover:text-[#06B6D4] cursor-pointer"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                          isOpen ? 'rotate-180 text-[#06B6D4]' : 'text-zinc-400'
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="mt-2 text-xs text-zinc-300 leading-relaxed">{item.a}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* User's Support Tickets */}
      <div className="rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4">
        <h3 className="font-display text-lg font-bold text-white">Meus chamados</h3>
        {loading ? (
          <DaxSkeletonCard className="h-24" />
        ) : tickets.length === 0 ? (
          <p className="text-xs text-zinc-400 py-4">
            Você ainda não abriu chamados de suporte.
          </p>
        ) : (
          <div className="space-y-3">
            {tickets.map((t, idx) => (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.22,
                  delay: Math.min(idx * 0.04, 0.24),
                  ease: DAX_EASE,
                }}
                className="dax-card rounded-lg border border-zinc-800 bg-[#0D0F14] p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-white">
                    #{t.id} · {t.subject}
                  </p>
                  <span
                    className={`font-mono text-xs ${
                      t.status === 'resolved'
                        ? 'text-emerald-400'
                        : t.status === 'in_progress'
                        ? 'text-[#06B6D4]'
                        : 'text-amber-300'
                    }`}
                  >
                    {getTicketStatusLabel(t.status)}
                  </span>
                </div>
                <p className="text-xs text-zinc-300 whitespace-pre-wrap">{t.message}</p>
                {t.adminReply && (
                  <div className="mt-2 rounded-lg border border-[#06B6D4]/30 bg-gradient-to-br from-[#0E1E3A] to-[#13161E] p-3">
                    <p className="text-[11px] font-semibold text-[#06B6D4] mb-1">
                      Resposta da equipe daxSites
                    </p>
                    <p className="text-xs text-zinc-200 whitespace-pre-wrap">{t.adminReply}</p>
                  </div>
                )}
                <p className="text-[11px] font-mono text-zinc-500">
                  Aberto em {new Date(t.createdAt).toLocaleString('pt-BR')}
                </p>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
