import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Gift, Share2, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ReferralSummaryData } from '../../types/api';
import { trackFunnelEvent } from '../../utils/funnel';
import { DaxSkeletonCard } from '../motion/MotionPrimitives';

export function ReferralsView() {
  const { authFetch } = useAuth();
  const [data, setData] = useState<ReferralSummaryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  const loadReferrals = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/referrals');
      if (res.ok) {
        const json: ReferralSummaryData = await res.json();
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadReferrals();
  }, [loadReferrals]);

  const shareUrl =
    data?.referralCode && typeof window !== 'undefined'
      ? `${window.location.origin}/?ref=${data.referralCode}`
      : '';

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
      trackFunnelEvent({ eventType: 'referral_shared', source: 'referrals_view' });
    } catch {
      // Ignore clipboard refusal in restricted frames
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <DaxSkeletonCard className="h-36" />
        <DaxSkeletonCard className="h-44" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-[#06B6D4]">Programa de Indicações</p>
        <h2 className="font-display text-2xl font-bold text-white mt-0.5">Indique o daxSites</h2>
        <p className="text-sm text-zinc-400 mt-1">
          Compartilhe seu link único e acompanhe em tempo real quem se cadastrou e assinou um plano pago.
        </p>
      </div>

      {!data?.referralEnabled && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/20 p-4 text-xs text-amber-200">
          O programa de indicações está pausado no momento pela administração, mas você ainda pode consultar seu histórico abaixo.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-zinc-800 bg-[#161921] p-5">
          <p className="text-xs text-zinc-400">Seu código único</p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#06B6D4] tracking-wider">
            {data?.referralCode || '—'}
          </p>
          <p className="mt-1 text-xs text-zinc-400">Vinculado automaticamente no cadastro via link</p>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-[#161921] p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs text-zinc-400">Pessoas indicadas</p>
            <Users className="h-4 w-4 text-zinc-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
            {data?.totalReferred ?? 0}
          </p>
          <p className="mt-1 text-xs text-zinc-400">Contas criadas com seu código</p>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-[#161921] p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs text-zinc-400">Assinaturas convertidas</p>
            <Gift className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-emerald-400 tabular-nums">
            {data?.convertedCount ?? 0}
          </p>
          <p className="mt-1 text-xs text-zinc-400">Conversões reais em planos pagos</p>
        </div>
      </div>

      {/* Share box */}
      <div className="rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-bold text-white">Seu link de convite</h3>
            <p className="text-xs text-zinc-300 mt-1">
              {data?.rewardDescription ||
                'Indique colegas e equipes para conhecerem o DAXSites PRO com condições especiais.'}
            </p>
          </div>
          <Share2 className="h-4 w-4 text-[#06B6D4] shrink-0" />
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            readOnly
            aria-label="Link de indicação"
            value={shareUrl}
            className="flex-1 rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2.5 font-mono text-xs text-zinc-200"
          />
          <button
            type="button"
            disabled={!shareUrl}
            onClick={handleCopyLink}
            className="dax-btn inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer whitespace-nowrap disabled:opacity-40"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-cyan-200" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Link copiado!' : 'Copiar link de indicação'}
          </button>
        </div>
      </div>

      {/* Referrals List */}
      <div className="rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4">
        <h3 className="font-display text-base font-bold text-white">Histórico de indicações</h3>
        {!data || data.items.length === 0 ? (
          <p className="text-xs text-zinc-400 py-4">
            Nenhuma indicação registrada ainda. Copie e compartilhe seu link acima para começar.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-zinc-800">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#1B1F28] border-b border-zinc-800 text-xs text-zinc-400">
                  <th className="py-3 px-3">Indicado</th>
                  <th className="py-3 px-3">Plano atual</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Data do cadastro</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {data.items.map((item) => (
                  <tr key={item.id} className="hover:bg-[#1B1F28]/45 transition-colors">
                    <td className="py-3 px-3 text-xs text-white font-medium">{item.referredName}</td>
                    <td className="py-3 px-3 text-xs text-zinc-300 uppercase font-mono">
                      {item.planSlug}
                    </td>
                    <td className="py-3 px-3 text-xs font-mono">
                      <span
                        className={
                          item.status === 'converted' ? 'text-emerald-400' : 'text-[#06B6D4]'
                        }
                      >
                        {item.status === 'converted' ? 'Convertido (Pago)' : 'Cadastrado'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right text-xs font-mono text-zinc-400 tabular-nums">
                      {new Date(item.createdAt).toLocaleDateString('pt-BR')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
