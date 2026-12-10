import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  DatabaseBackup,
  Globe,
  Lock,
  PackageCheck,
  Plus,
  RefreshCw,
  Save,
  Send,
  ShieldAlert,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  AdminOverviewData,
  AdminSecurityOverviewData,
  CouponItem,
  PlanItem,
  SupportTicketItem,
  ToolId,
  UserProfile,
} from '../types/api';
import { AnimatePresence, motion } from 'motion/react';
import {
  ALL_TOOLS,
  formatCurrencyBrl,
  getPaymentProviderLabel,
  getPaymentStatusLabel,
  getSubscriptionStatusLabel,
  getToolLabel,
} from '../domain/plans';
import {
  AnimatedNumber,
  DAX_EASE,
  DaxModalShell,
  DaxSkeletonCard,
  DaxSpinner,
} from './motion/MotionPrimitives';

type AdminTab =
  | 'users'
  | 'growth'
  | 'coupons'
  | 'plans'
  | 'payments'
  | 'support'
  | 'ai'
  | 'security'
  | 'errors';

function getTicketStatusLabel(status: string): string {
  if (status === 'resolved') return 'Resolvido';
  if (status === 'in_progress') return 'Em análise';
  return 'Aberto';
}

export function AdminPanel() {
  const { authFetch, user } = useAuth();
  const subnavGroupId = useId();
  const [tab, setTab] = useState<AdminTab>('users');
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [editingPlan, setEditingPlan] = useState<PlanItem | null>(null);
  const [featuresText, setFeaturesText] = useState('');
  const [saving, setSaving] = useState(false);

  // User filters & inspection
  const [userSearch, setUserSearch] = useState('');
  const [userPlanFilter, setUserPlanFilter] = useState<string>('all');
  const [userStatusFilter, setUserStatusFilter] = useState<string>('all');
  const [userRoleFilter, setUserRoleFilter] = useState<string>('all');
  const [inspectUser, setInspectUser] = useState<UserProfile | null>(null);

  // Payment filters & manual Pix approval
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<string>('all');
  const [paymentProviderFilter, setPaymentProviderFilter] = useState<string>('all');
  const [decidingPaymentId, setDecidingPaymentId] = useState<number | null>(null);

  // Support ticket management
  const [ticketStatusFilter, setTicketStatusFilter] = useState<string>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});
  const [statusDrafts, setStatusDrafts] = useState<Record<number, string>>({});
  const [savingTicketId, setSavingTicketId] = useState<number | null>(null);

  // Commercial & PRO Growth settings form state
  const [pixKey, setPixKey] = useState('');
  const [pixMerchantName, setPixMerchantName] = useState('DAXSITES');
  const [pixMerchantCity, setPixMerchantCity] = useState('SAO PAULO');
  const [instagramUrl, setInstagramUrl] = useState('');
  const [supportEmail, setSupportEmail] = useState('');
  const [proHeroHeadline, setProHeroHeadline] = useState('');
  const [proBannerText, setProBannerText] = useState('');
  const [referralEnabled, setReferralEnabled] = useState(true);
  const [referralRewardDescription, setReferralRewardDescription] = useState('');

  // Coupons form state
  const [couponCode, setCouponCode] = useState('');
  const [couponCampaign, setCouponCampaign] = useState('');
  const [couponDiscountType, setCouponDiscountType] = useState<'percent' | 'fixed_cents'>(
    'percent'
  );
  const [couponDiscountValue, setCouponDiscountValue] = useState('20');
  const [couponApplicablePlans, setCouponApplicablePlans] = useState('all');
  const [couponMaxUses, setCouponMaxUses] = useState('');
  const [couponExpiresAt, setCouponExpiresAt] = useState('');
  const [creatingCoupon, setCreatingCoupon] = useState(false);
  const [togglingCouponId, setTogglingCouponId] = useState<number | null>(null);

  // Error modal
  const [inspectError, setInspectError] = useState<AdminOverviewData['errors'][number] | null>(
    null
  );

  // Security, Backups & Incident Response (ANPD 3-business-day SLA)
  const [securityData, setSecurityData] = useState<AdminSecurityOverviewData | null>(null);
  const [backupNotes, setBackupNotes] = useState('');
  const [backupLoading, setBackupLoading] = useState(false);
  const [verifyingBackupId, setVerifyingBackupId] = useState<number | null>(null);
  const [incidentTitle, setIncidentTitle] = useState('');
  const [incidentSeverity, setIncidentSeverity] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');
  const [incidentCategories, setIncidentCategories] = useState('');
  const [incidentAffectedCount, setIncidentAffectedCount] = useState('0');
  const [incidentSummary, setIncidentSummary] = useState('');
  const [incidentRemediation, setIncidentRemediation] = useState('');
  const [creatingIncident, setCreatingIncident] = useState(false);
  const [updatingIncidentId, setUpdatingIncidentId] = useState<number | null>(null);
  const [auditFilter, setAuditFilter] = useState<'all' | 'denied' | 'critical'>('all');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, secRes] = await Promise.all([
        authFetch('/api/admin/overview'),
        authFetch('/api/admin/security'),
      ]);
      const json: AdminOverviewData & { error?: string } = await res.json();
      if (!res.ok) throw new Error(json.error || 'Falha ao carregar painel administrativo.');
      setData(json);
      if (secRes.ok) {
        const secJson: AdminSecurityOverviewData = await secRes.json();
        setSecurityData(secJson);
      }
      setPixKey(json.settings.pix_key || '');
      setPixMerchantName(json.settings.pix_merchant_name || 'DAXSITES');
      setPixMerchantCity(json.settings.pix_merchant_city || 'SAO PAULO');
      setInstagramUrl(json.settings.instagram_url || '');
      setSupportEmail(json.settings.support_email || '');
      setProHeroHeadline(json.settings.pro_hero_headline || '');
      setProBannerText(json.settings.pro_banner_text || '');
      setReferralEnabled(json.settings.referral_enabled !== false);
      setReferralRewardDescription(json.settings.referral_reward_description || '');

      const nextReplies: Record<number, string> = {};
      const nextStatuses: Record<number, string> = {};
      (json.tickets || []).forEach((t) => {
        nextReplies[t.id] = t.adminReply || '';
        nextStatuses[t.id] = t.status;
      });
      setReplyDrafts(nextReplies);
      setStatusDrafts(nextStatuses);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar administração.');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const filteredUsers = useMemo(() => {
    if (!data) return [];
    const q = userSearch.toLowerCase();
    return data.users.filter((u) => {
      const matchSearch =
        !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
      const matchPlan = userPlanFilter === 'all' || u.planSlug === userPlanFilter;
      const matchStatus =
        userStatusFilter === 'all' || u.subscriptionStatus === userStatusFilter;
      const matchRole = userRoleFilter === 'all' || u.role === userRoleFilter;
      return matchSearch && matchPlan && matchStatus && matchRole;
    });
  }, [data, userSearch, userPlanFilter, userStatusFilter, userRoleFilter]);

  const filteredPayments = useMemo(() => {
    if (!data) return [];
    return data.payments.filter((pay) => {
      const matchStatus = paymentStatusFilter === 'all' || pay.status === paymentStatusFilter;
      const matchProvider =
        paymentProviderFilter === 'all' || pay.provider === paymentProviderFilter;
      return matchStatus && matchProvider;
    });
  }, [data, paymentStatusFilter, paymentProviderFilter]);

  const filteredTickets = useMemo(() => {
    if (!data) return [];
    return (data.tickets || []).filter(
      (t) => ticketStatusFilter === 'all' || t.status === ticketStatusFilter
    );
  }, [data, ticketStatusFilter]);

  if (user?.role !== 'admin') {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-950/20 p-8 text-center">
        <ShieldAlert className="h-8 w-8 text-red-400 mx-auto mb-3" />
        <h2 className="font-display text-lg font-bold text-white">Acesso restrito</h2>
        <p className="text-sm text-zinc-300 mt-1">
          Somente administradores autorizados podem acessar esta área.
        </p>
      </div>
    );
  }

  const startEditPlan = (p: PlanItem) => {
    setEditingPlan({ ...p });
    setFeaturesText((p.features || []).join('\n'));
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlan) return;
    setSaving(true);
    setStatusMsg(null);
    setError(null);
    try {
      const parsedFeatures = featuresText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      const payload: PlanItem = {
        ...editingPlan,
        features: parsedFeatures,
      };
      const res = await authFetch(`/api/admin/plans/${editingPlan.slug}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao atualizar plano.');
      setStatusMsg(`Plano ${editingPlan.name} atualizado no PostgreSQL.`);
      setEditingPlan(null);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao salvar plano.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateUser = async (
    targetUserId: number,
    planSlug: string,
    subscriptionStatus: string,
    role: string
  ) => {
    setStatusMsg(null);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/users/${targetUserId}`, {
        method: 'PATCH',
        body: JSON.stringify({ planSlug, subscriptionStatus, role }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao atualizar usuário.');
      setStatusMsg('Assinatura e permissões do usuário atualizadas.');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao atualizar usuário.');
    }
  };

  const handlePaymentDecision = async (paymentId: number, decision: 'approved' | 'rejected') => {
    setDecidingPaymentId(paymentId);
    setStatusMsg(null);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/payments/${paymentId}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao registrar decisão de pagamento.');
      setStatusMsg(
        decision === 'approved'
          ? `Pagamento #${paymentId} aprovado e assinatura liberada para o usuário.`
          : `Pagamento #${paymentId} marcado como recusado.`
      );
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao processar decisão do pagamento.');
    } finally {
      setDecidingPaymentId(null);
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingCoupon(true);
    setStatusMsg(null);
    setError(null);
    try {
      const res = await authFetch('/api/admin/coupons', {
        method: 'POST',
        body: JSON.stringify({
          code: couponCode.trim().toUpperCase(),
          campaignName: couponCampaign.trim(),
          discountType: couponDiscountType,
          discountValue: Number(couponDiscountValue) || 0,
          applicablePlans: couponApplicablePlans,
          maxUses: couponMaxUses.trim() ? Number(couponMaxUses) : null,
          expiresAt: couponExpiresAt.trim() ? new Date(couponExpiresAt).toISOString() : null,
          isActive: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao criar cupom.');
      setStatusMsg(`Cupom ${json.coupon?.code || couponCode.toUpperCase()} criado com sucesso.`);
      setCouponCode('');
      setCouponCampaign('');
      setCouponMaxUses('');
      setCouponExpiresAt('');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao criar cupom.');
    } finally {
      setCreatingCoupon(false);
    }
  };

  const handleToggleCoupon = async (coupon: CouponItem) => {
    setTogglingCouponId(coupon.id);
    setStatusMsg(null);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/coupons/${coupon.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !coupon.isActive }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao atualizar cupom.');
      setStatusMsg(
        `Cupom ${coupon.code} ${!coupon.isActive ? 'ativado' : 'pausado'}.`
      );
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao alternar cupom.');
    } finally {
      setTogglingCouponId(null);
    }
  };

  const handleDeleteCoupon = async (coupon: CouponItem) => {
    setTogglingCouponId(coupon.id);
    setStatusMsg(null);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/coupons/${coupon.id}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao remover cupom.');
      setStatusMsg(`Cupom ${coupon.code} removido.`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao remover cupom.');
    } finally {
      setTogglingCouponId(null);
    }
  };

  const handleSaveReferralSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    setError(null);
    try {
      const res = await authFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          referral_enabled: referralEnabled,
          referral_reward_description: referralRewardDescription,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao salvar regras de indicação.');
      setStatusMsg('Configurações do programa de indicações salvas.');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao salvar indicações.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSettings = async (
    ai_provider: string,
    ai_model: string,
    enabled_tools: Record<string, boolean>
  ) => {
    setSaving(true);
    setStatusMsg(null);
    setError(null);
    try {
      const res = await authFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ ai_provider, ai_model, enabled_tools }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao salvar configurações.');
      setStatusMsg('Configurações de IA e ferramentas atualizadas.');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao salvar configurações.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCommercialSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    setError(null);
    try {
      const payload: Record<string, string> = {
        pix_merchant_name: pixMerchantName,
        pix_merchant_city: pixMerchantCity,
        support_email: supportEmail,
        pro_hero_headline: proHeroHeadline,
        pro_banner_text: proBannerText,
      };
      if (!data?.settings.pix_env_configured) {
        payload.pix_key = pixKey;
      }
      if (!data?.settings.instagram_env_configured) {
        payload.instagram_url = instagramUrl;
      }
      const res = await authFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao salvar configurações comerciais.');
      setStatusMsg('Configurações comerciais, Pix e textos PRO salvos no PostgreSQL.');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao salvar dados comerciais.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateTicket = async (ticket: SupportTicketItem) => {
    setSavingTicketId(ticket.id);
    setStatusMsg(null);
    setError(null);
    try {
      const status = statusDrafts[ticket.id] || ticket.status;
      const adminReply = replyDrafts[ticket.id] ?? '';
      const res = await authFetch(`/api/admin/support/${ticket.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, adminReply }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao atualizar chamado.');
      setStatusMsg(`Chamado #${ticket.id} atualizado (${getTicketStatusLabel(status)}).`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao responder chamado.');
    } finally {
      setSavingTicketId(null);
    }
  };

  const handleExportEncryptedBackup = async () => {
    setBackupLoading(true);
    setStatusMsg(null);
    setError(null);
    try {
      const res = await authFetch('/api/admin/backups/export', {
        method: 'POST',
        body: JSON.stringify({ notes: backupNotes.trim() || undefined }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao gerar backup criptografado.');
      const archiveContent = JSON.stringify(
        {
          format: 'daxsites-encrypted-backup-v1',
          createdAt: new Date().toISOString(),
          checksumSha256: json.checksumSha256,
          recordCounts: json.recordCounts,
          encryptedArchive: json.encryptedArchive,
        },
        null,
        2
      );
      const blob = new Blob([archiveContent], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `daxsites-backup-${new Date().toISOString().slice(0, 10)}.daxbackup.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setBackupNotes('');
      setStatusMsg(`Backup criptografado AES-256-GCM gerado (SHA-256: ${String(json.checksumSha256).slice(0, 12)}...).`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao exportar backup.');
    } finally {
      setBackupLoading(false);
    }
  };

  const handleVerifyBackupRestore = async (backupId: number) => {
    setVerifyingBackupId(backupId);
    setStatusMsg(null);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/backups/${backupId}/verify`, {
        method: 'POST',
        body: JSON.stringify({ notes: 'Restauração e checksum validados pelo administrador.' }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao verificar backup.');
      setStatusMsg(`Restauração do backup #${backupId} verificada e registrada na auditoria.`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao verificar backup.');
    } finally {
      setVerifyingBackupId(null);
    }
  };

  const handleCreateIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingIncident(true);
    setStatusMsg(null);
    setError(null);
    try {
      const res = await authFetch('/api/admin/incidents', {
        method: 'POST',
        body: JSON.stringify({
          title: incidentTitle,
          severity: incidentSeverity,
          affectedDataCategories: incidentCategories,
          estimatedAffectedUsers: Number(incidentAffectedCount) || 0,
          summary: incidentSummary,
          remediationNotes: incidentRemediation || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao registrar incidente.');
      setIncidentTitle('');
      setIncidentCategories('');
      setIncidentAffectedCount('0');
      setIncidentSummary('');
      setIncidentRemediation('');
      setStatusMsg('Incidente registrado com prazo legal ANPD (3 dias úteis) calculado.');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao registrar incidente.');
    } finally {
      setCreatingIncident(false);
    }
  };

  const handleUpdateIncident = async (
    incidentId: number,
    patch: {
      status?: 'open' | 'investigating' | 'contained' | 'resolved';
      markAnpdNotified?: boolean;
      markHoldersNotified?: boolean;
    }
  ) => {
    setUpdatingIncidentId(incidentId);
    setStatusMsg(null);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/incidents/${incidentId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao atualizar incidente.');
      setStatusMsg(`Incidente #${incidentId} atualizado.`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao atualizar incidente.');
    } finally {
      setUpdatingIncidentId(null);
    }
  };

  const analytics = data?.analytics;
  const coupons = data?.coupons || [];
  const funnelSteps = analytics
    ? [
        { label: 'Landing Page', value: analytics.funnelCounts.landingViews },
        { label: 'Página PRO', value: analytics.funnelCounts.proPageViews },
        { label: 'Demo Interativa', value: analytics.funnelCounts.demoRuns },
        { label: 'Calculadora PRO', value: analytics.funnelCounts.calculatorUses },
        { label: 'Checkout Iniciado', value: analytics.funnelCounts.checkoutStarted },
        { label: 'Pagamentos Aprovados', value: analytics.funnelCounts.paymentsApproved },
        { label: 'Upgrades Concluídos', value: analytics.funnelCounts.upgradesCompleted },
        { label: 'Indicações Convertidas', value: analytics.funnelCounts.referralsConverted },
      ]
    : [];
  const maxFunnelValue = Math.max(1, ...funnelSteps.map((s) => s.value));
  const maxToolUsage = Math.max(
    1,
    ...(analytics?.toolUsageBreakdown || []).map((t) => t.count)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-zinc-800">
        <div>
          <p className="text-xs font-medium text-[#06B6D4]">Administração</p>
          <h2 className="font-display text-2xl font-bold text-white mt-0.5">
            Painel Administrativo daxSites
          </h2>
        </div>
        <button
          type="button"
          onClick={loadOverview}
          className="dax-btn inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-[#1B1F28] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-[#242934] hover:border-zinc-500 cursor-pointer self-start whitespace-nowrap"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Atualizar dados
        </button>
      </div>

      <AnimatePresence>
        {statusMsg && (
          <motion.div
            key="admin-status"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: DAX_EASE }}
            className="rounded-lg border border-emerald-500/30 bg-emerald-950/30 px-4 py-3 text-xs text-emerald-200"
          >
            {statusMsg}
          </motion.div>
        )}
        {error && (
          <motion.div
            key="admin-error"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: DAX_EASE }}
            className="rounded-lg border border-red-500/40 bg-red-950/30 px-4 py-3 text-xs text-red-200"
          >
            {error}
          </motion.div>
        )}
      </AnimatePresence>

      {loading && !data ? (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <DaxSkeletonCard key={i} className="h-24" />
          ))}
        </div>
      ) : data ? (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="dax-card rounded-xl border border-zinc-800 bg-[#161921] p-5">
              <p className="text-xs text-zinc-400">Usuários cadastrados</p>
              <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
                <AnimatedNumber value={data.metrics.totalUsers} />
              </p>
            </div>
            <div className="dax-card rounded-xl border border-zinc-800 bg-[#161921] p-5">
              <p className="text-xs text-zinc-400">Assinaturas pagas ativas</p>
              <p className="mt-2 font-mono text-2xl font-bold text-[#06B6D4] tabular-nums">
                <AnimatedNumber value={data.metrics.activePaidUsers} />
              </p>
            </div>
            <div className="dax-card rounded-xl border border-zinc-800 bg-[#161921] p-5">
              <p className="text-xs text-zinc-400">Receita confirmada</p>
              <p className="mt-2 font-mono text-2xl font-bold text-emerald-400 tabular-nums">
                <AnimatedNumber
                  value={data.metrics.approvedRevenueCents}
                  formatter={(v) => formatCurrencyBrl(Math.round(v))}
                />
              </p>
            </div>
            <div className="dax-card rounded-xl border border-zinc-800 bg-[#161921] p-5">
              <p className="text-xs text-zinc-400">Creator Sites (Studio)</p>
              <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
                <AnimatedNumber value={data.metrics.totalCreatorSites ?? 0} />
              </p>
              <p className="mt-1 text-[11px] font-mono text-[#06B6D4] tabular-nums">
                {data.metrics.publishedCreatorSites ?? 0} publicados
              </p>
            </div>
            <div className="dax-card rounded-xl border border-zinc-800 bg-[#161921] p-5">
              <p className="text-xs text-zinc-400">Chamados abertos</p>
              <p className="mt-2 font-mono text-2xl font-bold text-amber-300 tabular-nums">
                <AnimatedNumber value={data.metrics.openTickets} />
              </p>
            </div>
          </div>

          {/* Sub-navigation */}
          <div className="flex flex-wrap gap-2 border-b border-zinc-800 pb-4">
            {(
              [
                { id: 'users', label: `Usuários (${data.users.length})` },
                { id: 'growth', label: 'Growth & Funil' },
                { id: 'coupons', label: `Cupons & Indicações (${coupons.length})` },
                { id: 'plans', label: 'Planos e Preços' },
                { id: 'payments', label: `Pagamentos (${data.payments.length})` },
                { id: 'support', label: `Suporte (${data.metrics.openTickets})` },
                { id: 'ai', label: 'IA, Pix e Comercial' },
                {
                  id: 'security',
                  label: securityData
                    ? `DAX Security Center (${securityData.summary.securityScore}/100)`
                    : 'DAX Security Center',
                },
                { id: 'errors', label: `Erros (${data.metrics.totalErrors})` },
              ] as const
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`relative rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap cursor-pointer border transition-colors ${
                    active
                      ? 'border-[#2563EB] text-white'
                      : 'bg-[#161921] border-zinc-800 text-zinc-300 hover:bg-[#1B1F28] hover:border-zinc-700 hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId={`admin-subnav-pill-${subnavGroupId}`}
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-[#2563EB]"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: DAX_EASE }}
            >
              {/* Tab: Users */}
              {tab === 'users' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-3">
                    <input
                      type="search"
                      placeholder="Buscar usuário por nome ou e-mail..."
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      className="flex-1 min-w-[200px] rounded-lg border border-zinc-700 bg-[#0D0F14] px-4 py-2 text-sm text-white placeholder:text-zinc-500"
                    />
                    <select
                      aria-label="Filtrar por plano"
                      value={userPlanFilter}
                      onChange={(e) => setUserPlanFilter(e.target.value)}
                      className="rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
                    >
                      <option value="all">Todos os planos</option>
                      {data.plans.map((p) => (
                        <option key={p.slug} value={p.slug}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Filtrar por status"
                      value={userStatusFilter}
                      onChange={(e) => setUserStatusFilter(e.target.value)}
                      className="rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
                    >
                      <option value="all">Todos os status</option>
                      <option value="active">Ativa</option>
                      <option value="pending">Pendente</option>
                      <option value="canceled">Cancelada</option>
                      <option value="past_due">Em atraso</option>
                    </select>
                    <select
                      aria-label="Filtrar por permissão"
                      value={userRoleFilter}
                      onChange={(e) => setUserRoleFilter(e.target.value)}
                      className="rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
                    >
                      <option value="all">Todas permissões</option>
                      <option value="user">Usuário</option>
                      <option value="admin">Administrador</option>
                    </select>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-[#161921]">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="bg-[#1B1F28] border-b border-zinc-800 text-xs text-zinc-400">
                          <th className="py-3.5 px-4">Usuário</th>
                          <th className="py-3.5 px-4">Plano</th>
                          <th className="py-3.5 px-4">Status</th>
                          <th className="py-3.5 px-4">Permissão</th>
                          <th className="py-3.5 px-4 text-right">Uso mensal</th>
                          <th className="py-3.5 px-4 text-right">Ação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/70">
                        {filteredUsers.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-xs text-zinc-400">
                              Nenhum usuário encontrado com os filtros aplicados.
                            </td>
                          </tr>
                        ) : (
                          filteredUsers.map((u) => (
                            <tr key={u.id} className="hover:bg-[#1B1F28]/45 transition-colors">
                              <td className="py-3 px-4">
                                <p className="font-medium text-white">{u.name}</p>
                                <p className="text-xs text-zinc-400">{u.email}</p>
                              </td>
                              <td className="py-3 px-4">
                                <select
                                  aria-label={`Plano de ${u.email}`}
                                  value={u.planSlug}
                                  onChange={(e) =>
                                    handleUpdateUser(u.id, e.target.value, u.subscriptionStatus, u.role)
                                  }
                                  className="rounded border border-zinc-700 bg-[#0D0F14] px-2.5 py-1 text-xs text-white"
                                >
                                  {data.plans.map((p) => (
                                    <option key={p.slug} value={p.slug}>
                                      {p.name}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="py-3 px-4">
                                <select
                                  aria-label={`Status de ${u.email}`}
                                  value={u.subscriptionStatus}
                                  onChange={(e) =>
                                    handleUpdateUser(u.id, u.planSlug, e.target.value, u.role)
                                  }
                                  className="rounded border border-zinc-700 bg-[#0D0F14] px-2.5 py-1 text-xs text-white"
                                >
                                  <option value="active">Ativa</option>
                                  <option value="pending">Pendente</option>
                                  <option value="canceled">Cancelada</option>
                                  <option value="past_due">Em atraso</option>
                                </select>
                              </td>
                              <td className="py-3 px-4">
                                <select
                                  aria-label={`Papel de ${u.email}`}
                                  value={u.role}
                                  onChange={(e) =>
                                    handleUpdateUser(u.id, u.planSlug, u.subscriptionStatus, e.target.value)
                                  }
                                  className="rounded border border-zinc-700 bg-[#0D0F14] px-2.5 py-1 text-xs text-white"
                                >
                                  <option value="user">Usuário</option>
                                  <option value="admin">Administrador</option>
                                </select>
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-200">
                                {u.monthlyUsageCount}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => setInspectUser(u)}
                                  className="text-xs font-medium text-[#06B6D4] hover:underline cursor-pointer"
                                >
                                  Detalhes
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Tab: Growth & Funnel */}
              {tab === 'growth' && analytics && (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
                    <div className="rounded-xl border border-zinc-800 bg-[#161921] p-4">
                      <p className="text-[11px] text-zinc-400">Starter</p>
                      <p className="mt-1.5 font-mono text-xl font-bold text-white tabular-nums">
                        {analytics.tierCounts.starter}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#06B6D4]/40 bg-gradient-to-br from-[#0E1E3A] to-[#13161E] p-4">
                      <p className="text-[11px] text-[#06B6D4]">Plano PRO</p>
                      <p className="mt-1.5 font-mono text-xl font-bold text-white tabular-nums">
                        {analytics.tierCounts.pro}
                      </p>
                    </div>
                    <div className="rounded-xl border border-zinc-800 bg-[#161921] p-4">
                      <p className="text-[11px] text-zinc-400">Plano Studio</p>
                      <p className="mt-1.5 font-mono text-xl font-bold text-white tabular-nums">
                        {analytics.tierCounts.studio}
                      </p>
                    </div>
                    <div className="rounded-xl border border-zinc-800 bg-[#161921] p-4">
                      <p className="text-[11px] text-zinc-400">Cancelados</p>
                      <p className="mt-1.5 font-mono text-xl font-bold text-amber-300 tabular-nums">
                        {analytics.tierCounts.canceled}
                      </p>
                    </div>
                    <div className="rounded-xl border border-zinc-800 bg-[#161921] p-4">
                      <p className="text-[11px] text-zinc-400">Conversão paga</p>
                      <p className="mt-1.5 font-mono text-xl font-bold text-emerald-400 tabular-nums">
                        {analytics.paidConversionPercent}%
                      </p>
                    </div>
                    <div className="rounded-xl border border-zinc-800 bg-[#161921] p-4">
                      <p className="text-[11px] text-zinc-400">Cupons / Indicações</p>
                      <p className="mt-1.5 font-mono text-base font-bold text-white tabular-nums">
                        {analytics.totalCouponsRedeemed} cupons
                      </p>
                      <p className="text-[11px] font-mono text-zinc-400 tabular-nums mt-0.5">
                        {analytics.convertedReferrals}/{analytics.totalReferrals} indicações · -
                        {formatCurrencyBrl(analytics.totalDiscountCents)}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-7 rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4">
                      <div>
                        <p className="text-xs font-medium text-[#06B6D4]">
                          Telemetria real de conversão
                        </p>
                        <h3 className="font-display text-lg font-bold text-white mt-0.5">
                          Funil de Aquisição & Upgrade PRO
                        </h3>
                      </div>

                      <div className="space-y-3">
                        {funnelSteps.map((step, index) => {
                          const pct = Math.max(
                            step.value > 0 ? 6 : 0,
                            Math.round((step.value / maxFunnelValue) * 100)
                          );
                          return (
                            <div key={step.label} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-zinc-300">
                                  <span className="font-mono text-zinc-500 mr-2">
                                    0{index + 1}
                                  </span>
                                  {step.label}
                                </span>
                                <span className="font-mono font-semibold text-white tabular-nums">
                                  {step.value}
                                </span>
                              </div>
                              <div className="h-2.5 w-full rounded-full bg-[#0D0F14] border border-zinc-800/80 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#06B6D4] transition-all duration-500"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="lg:col-span-5 rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4">
                      <div>
                        <p className="text-xs font-medium text-[#06B6D4]">
                          Uso por ferramenta
                        </p>
                        <h3 className="font-display text-lg font-bold text-white mt-0.5">
                          Execuções no DAX AI Engine
                        </h3>
                      </div>

                      {analytics.toolUsageBreakdown.length === 0 ? (
                        <p className="text-xs text-zinc-400 py-6">
                          Nenhuma execução registrada no banco até o momento.
                        </p>
                      ) : (
                        <div className="space-y-3.5">
                          {analytics.toolUsageBreakdown.map((item) => {
                            const pct = Math.max(
                              8,
                              Math.round((item.count / maxToolUsage) * 100)
                            );
                            return (
                              <div key={item.tool} className="space-y-1">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="text-zinc-200 font-medium">
                                    {getToolLabel(item.tool)}
                                  </span>
                                  <span className="font-mono text-[#06B6D4] tabular-nums">
                                    {item.count}
                                  </span>
                                </div>
                                <div className="h-2 w-full rounded-full bg-[#0D0F14] overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-[#2563EB]"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Tool Feedbacks & Creator Sites Summary */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-4 rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4">
                      <div className="flex items-center gap-2">
                        <Globe className="h-4 w-4 text-[#06B6D4]" />
                        <h3 className="font-display text-base font-bold text-white">
                          Creator Sites & Satisfação
                        </h3>
                      </div>
                      <div className="grid grid-cols-2 gap-3 text-xs tabular-nums">
                        <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3">
                          <p className="text-zinc-400">Sites criados</p>
                          <p className="font-mono text-xl font-bold text-white mt-0.5">
                            {data.metrics.totalCreatorSites ?? 0}
                          </p>
                        </div>
                        <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3">
                          <p className="text-zinc-400">Sites públicos</p>
                          <p className="font-mono text-xl font-bold text-[#06B6D4] mt-0.5">
                            {data.metrics.publishedCreatorSites ?? 0}
                          </p>
                        </div>
                        <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3">
                          <p className="text-zinc-400">Nota média IA</p>
                          <p className="font-mono text-xl font-bold text-emerald-400 mt-0.5 inline-flex items-center gap-1">
                            {data.feedbackOverview?.avgRating
                              ? `${data.feedbackOverview.avgRating.toFixed(1)}/5`
                              : '—'}
                            <Star className="h-3.5 w-3.5 text-[#06B6D4]" />
                          </p>
                        </div>
                        <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3">
                          <p className="text-zinc-400">Avaliações</p>
                          <p className="font-mono text-xl font-bold text-white mt-0.5">
                            {data.feedbackOverview?.totalCount ?? 0}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="lg:col-span-8 rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4">
                      <div>
                        <p className="text-xs font-medium text-[#06B6D4]">Voz dos usuários</p>
                        <h3 className="font-display text-base font-bold text-white mt-0.5">
                          Avaliações recentes das ferramentas
                        </h3>
                      </div>
                      {!data.feedbackOverview || data.feedbackOverview.recentItems.length === 0 ? (
                        <p className="text-xs text-zinc-400 py-4">
                          Nenhuma avaliação registrada pelos usuários ainda.
                        </p>
                      ) : (
                        <div className="divide-y divide-zinc-800/80 max-h-60 overflow-y-auto dax-scroll">
                          {data.feedbackOverview.recentItems.map((fb) => (
                            <div key={fb.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                              <div className="min-w-0">
                                <p className="text-zinc-200 font-medium truncate">
                                  {fb.userEmail || `Usuário #${fb.userId}`} ·{' '}
                                  <span className="text-[#06B6D4]">{fb.tool}</span>
                                </p>
                                {fb.comment && (
                                  <p className="text-zinc-400 mt-0.5 leading-relaxed">
                                    “{fb.comment}”
                                  </p>
                                )}
                              </div>
                              <div className="shrink-0 text-right font-mono tabular-nums">
                                <span className="text-[#06B6D4] font-semibold">
                                  {fb.rating}/5 ★
                                </span>
                                <p className="text-[10px] text-zinc-500 mt-0.5">
                                  {new Date(fb.createdAt).toLocaleDateString('pt-BR')}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Tab: Coupons & Referrals */}
              {tab === 'coupons' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <form
                      onSubmit={handleCreateCoupon}
                      className="lg:col-span-7 rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4"
                    >
                      <div className="flex items-center gap-2">
                        <Plus className="h-4 w-4 text-[#06B6D4]" />
                        <h3 className="font-display text-base font-bold text-white">
                          Criar novo cupom promocional
                        </h3>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label htmlFor="coupon-code" className="block text-xs text-zinc-300 mb-1">
                            Código (ex.: PRO20)
                          </label>
                          <input
                            id="coupon-code"
                            type="text"
                            required
                            value={couponCode}
                            onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                            placeholder="PRO20"
                            className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 font-mono text-xs uppercase text-white"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="coupon-campaign"
                            className="block text-xs text-zinc-300 mb-1"
                          >
                            Nome da campanha
                          </label>
                          <input
                            id="coupon-campaign"
                            type="text"
                            required
                            value={couponCampaign}
                            onChange={(e) => setCouponCampaign(e.target.value)}
                            placeholder="Campanha Lançamento PRO"
                            className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                          <label
                            htmlFor="coupon-discount-type"
                            className="block text-xs text-zinc-300 mb-1"
                          >
                            Tipo de desconto
                          </label>
                          <select
                            id="coupon-discount-type"
                            value={couponDiscountType}
                            onChange={(e) =>
                              setCouponDiscountType(
                                e.target.value === 'fixed_cents' ? 'fixed_cents' : 'percent'
                              )
                            }
                            className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
                          >
                            <option value="percent">Percentual (%)</option>
                            <option value="fixed_cents">Valor fixo (centavos)</option>
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor="coupon-discount-value"
                            className="block text-xs text-zinc-300 mb-1"
                          >
                            {couponDiscountType === 'percent'
                              ? 'Percentual (%)'
                              : 'Centavos (1000 = R$ 10)'}
                          </label>
                          <input
                            id="coupon-discount-value"
                            type="number"
                            min={1}
                            max={couponDiscountType === 'percent' ? 95 : 100000}
                            required
                            value={couponDiscountValue}
                            onChange={(e) => setCouponDiscountValue(e.target.value)}
                            className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 font-mono text-xs text-white"
                          />
                          {couponDiscountType === 'fixed_cents' && (
                            <p className="text-[11px] font-mono text-[#06B6D4] mt-1 tabular-nums">
                              = {formatCurrencyBrl(Math.max(0, Number(couponDiscountValue) || 0))}
                            </p>
                          )}
                        </div>

                        <div>
                          <label htmlFor="coupon-plans" className="block text-xs text-zinc-300 mb-1">
                            Planos elegíveis
                          </label>
                          <select
                            id="coupon-plans"
                            value={couponApplicablePlans}
                            onChange={(e) => setCouponApplicablePlans(e.target.value)}
                            className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
                          >
                            <option value="all">Todos os planos pagos</option>
                            <option value="pro">Somente PRO</option>
                            <option value="studio">Somente Studio</option>
                            <option value="pro,studio">PRO e Studio</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label
                            htmlFor="coupon-max-uses"
                            className="block text-xs text-zinc-300 mb-1"
                          >
                            Limite de usos (opcional)
                          </label>
                          <input
                            id="coupon-max-uses"
                            type="number"
                            min={1}
                            value={couponMaxUses}
                            onChange={(e) => setCouponMaxUses(e.target.value)}
                            placeholder="Ilimitado"
                            className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 font-mono text-xs text-white"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="coupon-expires"
                            className="block text-xs text-zinc-300 mb-1"
                          >
                            Validade (opcional)
                          </label>
                          <input
                            id="coupon-expires"
                            type="date"
                            value={couponExpiresAt}
                            onChange={(e) => setCouponExpiresAt(e.target.value)}
                            className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 font-mono text-xs text-white"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={creatingCoupon}
                        className="dax-btn inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        {creatingCoupon ? (
                          <DaxSpinner className="h-3.5 w-3.5" />
                        ) : (
                          <Plus className="h-3.5 w-3.5" />
                        )}
                        {creatingCoupon ? 'Criando cupom...' : 'Criar cupom'}
                      </button>
                    </form>

                    {/* Referral Program Settings */}
                    <form
                      onSubmit={handleSaveReferralSettings}
                      className="lg:col-span-5 rounded-xl border border-zinc-800 bg-[#161921] p-6 flex flex-col justify-between space-y-4"
                    >
                      <div className="space-y-4">
                        <h3 className="font-display text-base font-bold text-white">
                          Programa de Indicações
                        </h3>
                        <p className="text-xs text-zinc-400">
                          Controle a disponibilidade dos links de indicação e a mensagem exibida na
                          aba Indicações de cada usuário.
                        </p>

                        <label className="inline-flex items-center gap-2.5 text-xs text-zinc-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={referralEnabled}
                            onChange={(e) => setReferralEnabled(e.target.checked)}
                          />
                          <span>Programa de indicações ativo</span>
                        </label>

                        <div>
                          <label
                            htmlFor="referral-reward-desc"
                            className="block text-xs text-zinc-300 mb-1.5"
                          >
                            Descrição do benefício para o indicador
                          </label>
                          <textarea
                            id="referral-reward-desc"
                            rows={3}
                            value={referralRewardDescription}
                            onChange={(e) => setReferralRewardDescription(e.target.value)}
                            placeholder="Ex.: Convide colegas e acompanhe conversões para o plano PRO."
                            className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={saving}
                        className="dax-btn inline-flex items-center gap-2 rounded-lg border border-[#06B6D4]/50 bg-[#06B6D4]/10 px-4 py-2.5 text-xs font-semibold text-[#06B6D4] hover:bg-[#06B6D4]/20 cursor-pointer disabled:opacity-60 self-start whitespace-nowrap"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Salvar regras de indicação
                      </button>
                    </form>
                  </div>

                  {/* Coupons Table */}
                  <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-[#161921]">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="bg-[#1B1F28] border-b border-zinc-800 text-xs text-zinc-400">
                          <th className="py-3.5 px-4">Código</th>
                          <th className="py-3.5 px-4">Campanha</th>
                          <th className="py-3.5 px-4">Desconto</th>
                          <th className="py-3.5 px-4">Planos</th>
                          <th className="py-3.5 px-4 text-right">Usos</th>
                          <th className="py-3.5 px-4">Validade</th>
                          <th className="py-3.5 px-4">Status</th>
                          <th className="py-3.5 px-4 text-right">Ações</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/70">
                        {coupons.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="py-8 text-center text-xs text-zinc-400">
                              Nenhum cupom cadastrado até o momento.
                            </td>
                          </tr>
                        ) : (
                          coupons.map((c) => (
                            <tr key={c.id} className="hover:bg-[#1B1F28]/45 transition-colors">
                              <td className="py-3 px-4 font-mono text-xs font-bold text-[#06B6D4]">
                                {c.code}
                              </td>
                              <td className="py-3 px-4 text-xs text-white">{c.campaignName}</td>
                              <td className="py-3 px-4 font-mono text-xs text-emerald-300 tabular-nums">
                                {c.discountType === 'percent'
                                  ? `${c.discountValue}%`
                                  : formatCurrencyBrl(c.discountValue)}
                              </td>
                              <td className="py-3 px-4 text-xs uppercase font-mono text-zinc-300">
                                {c.applicablePlans}
                              </td>
                              <td className="py-3 px-4 text-right font-mono text-xs text-zinc-200 tabular-nums">
                                {c.usedCount} / {c.maxUses ?? '∞'}
                              </td>
                              <td className="py-3 px-4 font-mono text-xs text-zinc-400">
                                {c.expiresAt
                                  ? new Date(c.expiresAt).toLocaleDateString('pt-BR')
                                  : 'Sem prazo'}
                              </td>
                              <td className="py-3 px-4 text-xs font-mono">
                                <span
                                  className={
                                    c.isActive ? 'text-emerald-300' : 'text-zinc-500'
                                  }
                                >
                                  {c.isActive ? 'Ativo' : 'Pausado'}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={togglingCouponId === c.id}
                                    onClick={() => handleToggleCoupon(c)}
                                    className="rounded border border-zinc-700 bg-[#1B1F28] px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-[#242934] hover:border-[#06B6D4] cursor-pointer whitespace-nowrap disabled:opacity-50"
                                  >
                                    {c.isActive ? 'Pausar' : 'Ativar'}
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Remover cupom ${c.code}`}
                                    disabled={togglingCouponId === c.id}
                                    onClick={() => handleDeleteCoupon(c)}
                                    className="p-1.5 text-zinc-400 hover:text-red-400 cursor-pointer disabled:opacity-50"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Tab: Plans */}
              {tab === 'plans' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    {data.plans.map((p) => (
                      <div
                        key={p.slug}
                        className={`dax-card rounded-xl border p-5 flex flex-col justify-between ${
                          p.isRecommended
                            ? 'border-[#06B6D4]/40 bg-gradient-to-br from-[#0E1E3A] to-[#13161E]'
                            : 'border-zinc-800 bg-[#161921]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <h3 className="font-display text-lg font-bold text-white">{p.name}</h3>
                            <span className="text-xs font-mono text-zinc-400">{p.slug}</span>
                          </div>
                          <p className="text-xs text-zinc-400 mt-1">{p.tagline}</p>
                          <div className="mt-4 space-y-1 text-xs text-zinc-300 font-mono tabular-nums">
                            <p>Mensal: {formatCurrencyBrl(p.monthlyPriceCents)}</p>
                            <p>Anual (/mês): {formatCurrencyBrl(p.annualMonthlyPriceCents)}</p>
                            <p>Limite mensal: {p.monthlyLimit}</p>
                            <p>Retenção: {p.historyRetentionDays} dias</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => startEditPlan(p)}
                          className="dax-btn mt-5 w-full rounded-lg border border-zinc-700 bg-[#1B1F28] px-3 py-2 text-xs font-semibold text-white hover:bg-[#242934] hover:border-[#2563EB] cursor-pointer"
                        >
                          Editar plano {p.name}
                        </button>
                      </div>
                    ))}
                  </div>

                  <AnimatePresence initial={false}>
                    {editingPlan && (
                      <motion.form
                        key={`edit-plan-${editingPlan.slug}`}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.22, ease: DAX_EASE }}
                        onSubmit={handleSavePlan}
                        className="rounded-xl border border-[#2563EB]/60 bg-gradient-to-br from-[#0E1E3A] to-[#13161E] p-6 space-y-4"
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="font-display text-lg font-bold text-white">
                            Editando plano: {editingPlan.name}
                          </h3>
                          <button
                            type="button"
                            onClick={() => setEditingPlan(null)}
                            className="text-xs text-zinc-400 hover:text-white cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                          <div>
                            <label className="block text-xs text-zinc-300 mb-1">Nome</label>
                            <input
                              type="text"
                              value={editingPlan.name}
                              onChange={(e) =>
                                setEditingPlan({ ...editingPlan, name: e.target.value })
                              }
                              className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-sm text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs text-zinc-300 mb-1">
                              Preço mensal (centavos)
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={editingPlan.monthlyPriceCents}
                              onChange={(e) =>
                                setEditingPlan({
                                  ...editingPlan,
                                  monthlyPriceCents: Number(e.target.value),
                                })
                              }
                              className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 font-mono text-sm text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs text-zinc-300 mb-1">
                              Preço anual / mês (centavos)
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={editingPlan.annualMonthlyPriceCents}
                              onChange={(e) =>
                                setEditingPlan({
                                  ...editingPlan,
                                  annualMonthlyPriceCents: Number(e.target.value),
                                })
                              }
                              className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 font-mono text-sm text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs text-zinc-300 mb-1">
                              Limite mensal
                            </label>
                            <input
                              type="number"
                              min={1}
                              value={editingPlan.monthlyLimit}
                              onChange={(e) =>
                                setEditingPlan({
                                  ...editingPlan,
                                  monthlyLimit: Number(e.target.value),
                                })
                              }
                              className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 font-mono text-sm text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs text-zinc-300 mb-1">
                              Retenção histórico (dias)
                            </label>
                            <input
                              type="number"
                              min={1}
                              value={editingPlan.historyRetentionDays}
                              onChange={(e) =>
                                setEditingPlan({
                                  ...editingPlan,
                                  historyRetentionDays: Number(e.target.value),
                                })
                              }
                              className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 font-mono text-sm text-white"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs text-zinc-300 mb-1">
                            Descrição curta
                          </label>
                          <input
                            type="text"
                            value={editingPlan.tagline}
                            onChange={(e) =>
                              setEditingPlan({ ...editingPlan, tagline: e.target.value })
                            }
                            className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-sm text-white"
                          />
                        </div>

                        <div>
                          <label className="block text-xs text-zinc-300 mb-1">
                            Benefícios listados no card (um item por linha)
                          </label>
                          <textarea
                            rows={4}
                            value={featuresText}
                            onChange={(e) => setFeaturesText(e.target.value)}
                            className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] p-3 text-xs text-white"
                          />
                        </div>

                        <div>
                          <span className="block text-xs text-zinc-300 mb-2">
                            Ferramentas liberadas neste plano
                          </span>
                          <div className="flex flex-wrap gap-3">
                            {ALL_TOOLS.map((t) => {
                              const checked = editingPlan.allowedTools.includes(t.id);
                              return (
                                <label
                                  key={t.id}
                                  className="inline-flex items-center gap-2 text-xs text-zinc-200 cursor-pointer"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(e) => {
                                      const nextTools: ToolId[] = e.target.checked
                                        ? [...editingPlan.allowedTools, t.id]
                                        : editingPlan.allowedTools.filter((id) => id !== t.id);
                                      setEditingPlan({ ...editingPlan, allowedTools: nextTools });
                                    }}
                                  />
                                  <span>{t.name}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex items-center gap-6">
                          <label className="inline-flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editingPlan.isRecommended}
                              onChange={(e) =>
                                setEditingPlan({ ...editingPlan, isRecommended: e.target.checked })
                              }
                            />
                            <span>Destacar como recomendado</span>
                          </label>
                          <label className="inline-flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editingPlan.isActive}
                              onChange={(e) =>
                                setEditingPlan({ ...editingPlan, isActive: e.target.checked })
                              }
                            />
                            <span>Plano ativo para contratação</span>
                          </label>
                        </div>

                        <button
                          type="submit"
                          disabled={saving}
                          className="dax-btn inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer disabled:opacity-60"
                        >
                          {saving ? <DaxSpinner className="h-4 w-4" /> : <Save className="h-4 w-4" />}
                          {saving ? 'Salvando...' : 'Salvar alterações no plano'}
                        </button>
                      </motion.form>
                    )}
                  </AnimatePresence>
                </div>
              )}

              {/* Tab: Payments */}
              {tab === 'payments' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-3">
                    <select
                      aria-label="Filtrar pagamentos por status"
                      value={paymentStatusFilter}
                      onChange={(e) => setPaymentStatusFilter(e.target.value)}
                      className="rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
                    >
                      <option value="all">Todos os status</option>
                      <option value="approved">Aprovado</option>
                      <option value="pending">Pendente</option>
                      <option value="rejected">Recusado</option>
                    </select>
                    <select
                      aria-label="Filtrar pagamentos por gateway"
                      value={paymentProviderFilter}
                      onChange={(e) => setPaymentProviderFilter(e.target.value)}
                      className="rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
                    >
                      <option value="all">Todos os gateways</option>
                      <option value="pix">Pix</option>
                      <option value="stripe">Stripe</option>
                    </select>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-[#161921]">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="bg-[#1B1F28] border-b border-zinc-800 text-xs text-zinc-400">
                          <th className="py-3.5 px-4">ID / Ref</th>
                          <th className="py-3.5 px-4">Usuário</th>
                          <th className="py-3.5 px-4">Gateway</th>
                          <th className="py-3.5 px-4">Plano / Ciclo</th>
                          <th className="py-3.5 px-4">Status</th>
                          <th className="py-3.5 px-4">Webhook</th>
                          <th className="py-3.5 px-4 text-right">Valor</th>
                          <th className="py-3.5 px-4 text-right">Ações</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/70">
                        {filteredPayments.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="py-8 text-center text-zinc-400 text-xs">
                              Nenhum pagamento encontrado para este filtro.
                            </td>
                          </tr>
                        ) : (
                          filteredPayments.map((pay) => (
                            <tr key={pay.id} className="hover:bg-[#1B1F28]/45 transition-colors">
                              <td className="py-3 px-4 font-mono text-xs text-zinc-300">
                                <p>#{pay.id}</p>
                                {pay.externalPaymentId && (
                                  <p className="text-[11px] text-zinc-500 truncate max-w-[140px]">
                                    {pay.externalPaymentId}
                                  </p>
                                )}
                              </td>
                              <td className="py-3 px-4 text-xs text-zinc-300">
                                {pay.userEmail || `Usuário #${pay.userId}`}
                              </td>
                              <td className="py-3 px-4 text-xs text-white">
                                {getPaymentProviderLabel(pay.provider)}
                              </td>
                              <td className="py-3 px-4 text-xs text-zinc-300 capitalize">
                                <span>
                                  {pay.planSlug} ·{' '}
                                  {pay.billingCycle === 'annual' ? 'Anual' : 'Mensal'}
                                </span>
                                {pay.couponCode && (
                                  <span className="block text-[11px] font-mono text-emerald-300 uppercase">
                                    {pay.couponCode} (-{formatCurrencyBrl(pay.discountCents || 0)})
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-xs font-mono text-[#06B6D4]">
                                {getPaymentStatusLabel(pay.status)}
                              </td>
                              <td className="py-3 px-4 text-xs text-zinc-300">
                                {pay.webhookVerified ? 'Verificado' : 'Aguardando'}
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums text-white">
                                {formatCurrencyBrl(pay.amountCents)}
                              </td>
                              <td className="py-3 px-4 text-right">
                                {pay.status === 'pending' ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={decidingPaymentId === pay.id}
                                      onClick={() => handlePaymentDecision(pay.id, 'approved')}
                                      className="inline-flex items-center gap-1 rounded bg-emerald-600/90 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                    >
                                      <Check className="h-3 w-3" />
                                      {pay.provider === 'pix' ? 'Aprovar Pix' : 'Aprovar'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={decidingPaymentId === pay.id}
                                      onClick={() => handlePaymentDecision(pay.id, 'rejected')}
                                      className="rounded border border-red-500/40 px-2.5 py-1 text-[11px] font-medium text-red-300 hover:bg-red-950/40 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                    >
                                      Recusar
                                    </button>
                                  </div>
                                ) : (
                                  <span className="text-xs text-zinc-500">—</span>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Tab: Support Tickets */}
              {tab === 'support' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-zinc-400">
                      Gerencie solicitações públicas e de assinantes e envie respostas visíveis no
                      painel do usuário.
                    </p>
                    <select
                      aria-label="Filtrar chamados por status"
                      value={ticketStatusFilter}
                      onChange={(e) => setTicketStatusFilter(e.target.value)}
                      className="rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
                    >
                      <option value="all">Todos os status</option>
                      <option value="open">Aberto</option>
                      <option value="in_progress">Em análise</option>
                      <option value="resolved">Resolvido</option>
                    </select>
                  </div>

                  {filteredTickets.length === 0 ? (
                    <div className="rounded-xl border border-zinc-800 bg-[#161921] p-8 text-center text-xs text-zinc-400">
                      Nenhum chamado encontrado neste filtro.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {filteredTickets.map((ticket) => (
                        <div
                          key={ticket.id}
                          className="rounded-xl border border-zinc-800 bg-[#161921] p-5 space-y-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <p className="text-xs font-mono text-[#06B6D4]">
                                #{ticket.id} · {ticket.category} · {ticket.name} ({ticket.email})
                              </p>
                              <h3 className="font-display text-base font-bold text-white mt-0.5">
                                {ticket.subject}
                              </h3>
                            </div>
                            <span className="text-[11px] font-mono text-zinc-400">
                              {new Date(ticket.createdAt).toLocaleString('pt-BR')}
                            </span>
                          </div>

                          <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3.5 text-xs text-zinc-200 whitespace-pre-wrap">
                            {ticket.message}
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-[180px_1fr_auto] gap-3 items-start">
                            <select
                              aria-label={`Status do chamado #${ticket.id}`}
                              value={statusDrafts[ticket.id] || ticket.status}
                              onChange={(e) =>
                                setStatusDrafts((prev) => ({
                                  ...prev,
                                  [ticket.id]: e.target.value,
                                }))
                              }
                              className="rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
                            >
                              <option value="open">Aberto</option>
                              <option value="in_progress">Em análise</option>
                              <option value="resolved">Resolvido</option>
                            </select>

                            <textarea
                              rows={2}
                              value={replyDrafts[ticket.id] ?? ''}
                              onChange={(e) =>
                                setReplyDrafts((prev) => ({
                                  ...prev,
                                  [ticket.id]: e.target.value,
                                }))
                              }
                              placeholder="Escreva a resposta oficial da equipe daxSites..."
                              className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
                            />

                            <button
                              type="button"
                              disabled={savingTicketId === ticket.id}
                              onClick={() => handleUpdateTicket(ticket)}
                              className="dax-btn inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer disabled:opacity-60 whitespace-nowrap"
                            >
                              {savingTicketId === ticket.id ? (
                                <DaxSpinner className="h-3.5 w-3.5" />
                              ) : (
                                <Send className="h-3.5 w-3.5" />
                              )}
                              {savingTicketId === ticket.id ? 'Salvando...' : 'Responder'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Tab: AI, Pix & Commercial Settings */}
              {tab === 'ai' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4">
                      <h3 className="font-display text-base font-bold text-white">
                        Provedor e Modelo do DAX AI Engine
                      </h3>
                      <div>
                        <label className="block text-xs text-zinc-300 mb-1.5">Modelo ativo</label>
                        <select
                          value={data.settings.ai_model}
                          onChange={(e) =>
                            handleSaveSettings(
                              data.settings.ai_provider,
                              e.target.value,
                              data.settings.enabled_tools
                            )
                          }
                          className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2.5 text-sm text-white"
                        >
                          <option value="gemini-4-hydrogen">Gemini 4 Hydrogen (Padrão)</option>
                          <option value="gemini-3.5-flash-lite">
                            Gemini 3.5 Flash Lite (Alta Velocidade)
                          </option>
                        </select>
                      </div>
                      <div className="pt-3 border-t border-zinc-800 space-y-2 text-xs text-zinc-300">
                        <p>
                          Pix:{' '}
                          <strong className="text-white">
                            {data.gateways.pixConfigured
                              ? 'Chave Pix configurada'
                              : 'Aguardando chave Pix'}
                          </strong>
                          {data.gateways.pixWebhookConfigured
                            ? ' · Webhook Secret OK'
                            : ' · PIX_WEBHOOK_SECRET pendente'}
                        </p>
                        <p>
                          Stripe:{' '}
                          <strong className="text-white">
                            {data.gateways.stripeConfigured
                              ? 'Chave configurada'
                              : 'Aguardando STRIPE_SECRET_KEY'}
                          </strong>
                          {data.gateways.stripeWebhookConfigured
                            ? ' · Webhook Secret OK'
                            : ' · STRIPE_WEBHOOK_SECRET pendente'}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4">
                      <h3 className="font-display text-base font-bold text-white">
                        Gerenciar Ferramentas Disponíveis
                      </h3>
                      <div className="space-y-3">
                        {ALL_TOOLS.map((t) => {
                          const isOn = data.settings.enabled_tools[t.id] !== false;
                          return (
                            <div
                              key={t.id}
                              className="flex items-center justify-between gap-4 py-2 border-b border-zinc-800/70 last:border-none"
                            >
                              <div>
                                <p className="text-sm font-medium text-white">{t.name}</p>
                                <p className="text-xs text-zinc-400">{t.shortDesc}</p>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  handleSaveSettings(
                                    data.settings.ai_provider,
                                    data.settings.ai_model,
                                    {
                                      ...data.settings.enabled_tools,
                                      [t.id]: !isOn,
                                    }
                                  )
                                }
                                className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                                  isOn
                                    ? 'bg-emerald-950/60 border border-emerald-500/40 text-emerald-300'
                                    : 'bg-[#1B1F28] border border-zinc-700 text-zinc-400'
                                }`}
                              >
                                {isOn ? 'Ativa' : 'Desativada'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Commercial Settings: Pix, Channels & PRO Copy */}
                  <form
                    onSubmit={handleSaveCommercialSettings}
                    className="rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4"
                  >
                    <div>
                      <h3 className="font-display text-base font-bold text-white">
                        Configurações Comerciais, Pix e Mensagens PRO
                      </h3>
                      <p className="text-xs text-zinc-400 mt-1">
                        Defina a chave Pix de recebimento, nome do recebedor, Instagram oficial,
                        e-mail de suporte e textos de destaque exibidos na página PRO.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label htmlFor="admin-pix-key" className="block text-xs text-zinc-300 mb-1">
                          Chave Pix oficial (CPF, CNPJ, E-mail ou Aleatória)
                        </label>
                        <input
                          id="admin-pix-key"
                          type="text"
                          disabled={data.settings.pix_env_configured}
                          value={pixKey}
                          onChange={(e) => setPixKey(e.target.value)}
                          placeholder="Ex.: db12d5fa-ffb3-4efc-8a51-13a742b96398"
                          className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 font-mono text-xs text-white disabled:opacity-60"
                        />
                        {data.settings.pix_env_configured && (
                          <p className="text-[11px] text-[#06B6D4] mt-1">
                            Definida via variável de ambiente PIX_KEY.
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="admin-pix-merchant"
                          className="block text-xs text-zinc-300 mb-1"
                        >
                          Nome do recebedor Pix
                        </label>
                        <input
                          id="admin-pix-merchant"
                          type="text"
                          value={pixMerchantName}
                          onChange={(e) => setPixMerchantName(e.target.value)}
                          placeholder="DAXSITES"
                          className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 text-xs text-white"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="admin-pix-city"
                          className="block text-xs text-zinc-300 mb-1"
                        >
                          Cidade do recebedor Pix
                        </label>
                        <input
                          id="admin-pix-city"
                          type="text"
                          value={pixMerchantCity}
                          onChange={(e) => setPixMerchantCity(e.target.value)}
                          placeholder="SAO PAULO"
                          className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 text-xs text-white"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="admin-instagram"
                          className="block text-xs text-zinc-300 mb-1"
                        >
                          Instagram Oficial (URL completa)
                        </label>
                        <input
                          id="admin-instagram"
                          type="url"
                          disabled={data.settings.instagram_env_configured}
                          value={instagramUrl}
                          onChange={(e) => setInstagramUrl(e.target.value)}
                          placeholder="https://www.instagram.com/_raulzz.x/"
                          className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 text-xs text-white disabled:opacity-60"
                        />
                        {data.settings.instagram_env_configured && (
                          <p className="text-[11px] text-[#06B6D4] mt-1">
                            Definida via variável de ambiente INSTAGRAM_URL.
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="admin-support-email"
                          className="block text-xs text-zinc-300 mb-1"
                        >
                          E-mail de suporte oficial
                        </label>
                        <input
                          id="admin-support-email"
                          type="email"
                          value={supportEmail}
                          onChange={(e) => setSupportEmail(e.target.value)}
                          placeholder="suporte@daxsites.com"
                          className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 text-xs text-white"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-zinc-800/80">
                      <div>
                        <label
                          htmlFor="admin-pro-headline"
                          className="block text-xs text-zinc-300 mb-1"
                        >
                          Headline principal do plano PRO
                        </label>
                        <input
                          id="admin-pro-headline"
                          type="text"
                          value={proHeroHeadline}
                          onChange={(e) => setProHeroHeadline(e.target.value)}
                          className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 text-xs text-white"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="admin-pro-banner"
                          className="block text-xs text-zinc-300 mb-1"
                        >
                          Texto complementar do banner PRO
                        </label>
                        <input
                          id="admin-pro-banner"
                          type="text"
                          value={proBannerText}
                          onChange={(e) => setProBannerText(e.target.value)}
                          className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 text-xs text-white"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={saving}
                      className="dax-btn inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer disabled:opacity-60 whitespace-nowrap"
                    >
                      {saving ? (
                        <DaxSpinner className="h-3.5 w-3.5" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      {saving ? 'Salvando...' : 'Salvar configurações comerciais'}
                    </button>
                  </form>
                </div>
              )}

              {/* Tab: DAX Security Center, Audit Logs, Backups & Incident Response */}
              {tab === 'security' && (
                <div className="space-y-6">
                  {securityData ? (
                    <>
                      {/* Posture Header & Security Score */}
                      <div className="rounded-2xl border border-zinc-800 bg-[#161921] p-6">
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-3">
                              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#06B6D4]/30 bg-[#06B6D4]/10 text-[#06B6D4]">
                                <ShieldCheck className="h-5 w-5" />
                              </div>
                              <div>
                                <div className="flex flex-wrap items-center gap-2.5">
                                  <h3 className="font-display text-lg font-bold text-white">
                                    DAX Security Center
                                  </h3>
                                  <span
                                    className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold uppercase ${
                                      securityData.summary.postureStatus === 'healthy'
                                        ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                                        : securityData.summary.postureStatus === 'attention'
                                          ? 'border-amber-500/40 bg-amber-950/40 text-amber-300'
                                          : 'border-red-500/40 bg-red-950/40 text-red-300'
                                    }`}
                                  >
                                    {securityData.summary.postureStatus === 'healthy'
                                      ? 'Postura Saudável'
                                      : securityData.summary.postureStatus === 'attention'
                                        ? 'Atenção Requerida'
                                        : 'Crítico'}
                                  </span>
                                </div>
                                <p className="text-xs text-zinc-400">
                                  Monitoramento defensivo em tempo real, integridade de webhooks, proteção de sessão e governança LGPD / ANPD.
                                </p>
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-4">
                            <div className="rounded-xl border border-zinc-800 bg-[#0D0F14] px-4 py-2.5 text-right">
                              <p className="text-[11px] text-zinc-400">Último restore verificado</p>
                              <p className="font-mono text-xs font-semibold text-white">
                                {securityData.summary.lastVerifiedBackupAt
                                  ? new Date(securityData.summary.lastVerifiedBackupAt).toLocaleString('pt-BR')
                                  : 'Pendente'}
                              </p>
                            </div>
                            <div className="rounded-xl border border-[#2563EB]/40 bg-[#0D0F14] px-4 py-2.5 text-right">
                              <p className="text-[11px] text-zinc-400">Score de Segurança</p>
                              <p className="font-mono text-2xl font-bold text-white tabular-nums">
                                <AnimatedNumber value={securityData.summary.securityScore} />
                                <span className="text-sm font-normal text-zinc-400">/100</span>
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={loadOverview}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1B1F28] px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-[#242934] hover:border-[#06B6D4] hover:text-white cursor-pointer"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              Atualizar
                            </button>
                          </div>
                        </div>

                        <div className="mt-5 grid grid-cols-2 md:grid-cols-4 gap-3.5">
                          <div className="rounded-xl border border-zinc-800 bg-[#0D0F14] p-3.5">
                            <p className="text-[11px] text-zinc-400">Sessões ativas</p>
                            <p className="mt-1 font-mono text-xl font-bold text-white tabular-nums">
                              {securityData.summary.activeSessions}
                            </p>
                          </div>
                          <div className="rounded-xl border border-zinc-800 bg-[#0D0F14] p-3.5">
                            <p className="text-[11px] text-zinc-400">Logins falhos (24h)</p>
                            <p className="mt-1 font-mono text-xl font-bold text-amber-300 tabular-nums">
                              {securityData.summary.failedLogins24h}
                            </p>
                          </div>
                          <div className="rounded-xl border border-zinc-800 bg-[#0D0F14] p-3.5">
                            <p className="text-[11px] text-zinc-400">Bloqueios totais (24h)</p>
                            <p className="mt-1 font-mono text-xl font-bold text-amber-300 tabular-nums">
                              {securityData.summary.deniedEvents24h}
                            </p>
                          </div>
                          <div className="rounded-xl border border-zinc-800 bg-[#0D0F14] p-3.5">
                            <p className="text-[11px] text-zinc-400">Webhooks barrados (24h)</p>
                            <p className="mt-1 font-mono text-xl font-bold text-red-400 tabular-nums">
                              {securityData.summary.webhookBlocks24h}
                            </p>
                          </div>
                          <div className="rounded-xl border border-zinc-800 bg-[#0D0F14] p-3.5">
                            <p className="text-[11px] text-zinc-400">Contas em lockout</p>
                            <p className="mt-1 font-mono text-xl font-bold text-white tabular-nums">
                              {securityData.summary.lockedAccounts}
                            </p>
                          </div>
                          <div className="rounded-xl border border-zinc-800 bg-[#0D0F14] p-3.5">
                            <p className="text-[11px] text-zinc-400">E-mails não verificados</p>
                            <p className="mt-1 font-mono text-xl font-bold text-zinc-200 tabular-nums">
                              {securityData.summary.unverifiedEmails}
                            </p>
                          </div>
                          <div className="rounded-xl border border-zinc-800 bg-[#0D0F14] p-3.5">
                            <p className="text-[11px] text-zinc-400">Admins com 2FA</p>
                            <p className="mt-1 font-mono text-xl font-bold text-[#06B6D4] tabular-nums">
                              {securityData.summary.mfaProtectedAdmins}/{securityData.summary.totalAdmins}
                            </p>
                          </div>
                          <div className="rounded-xl border border-zinc-800 bg-[#0D0F14] p-3.5">
                            <p className="text-[11px] text-zinc-400">Incidentes (SLA ANPD 3d)</p>
                            <p className="mt-1 font-mono text-xl font-bold text-red-400 tabular-nums">
                              {securityData.summary.openIncidents}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Alerts + Hardening Checklist */}
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                        <div className="lg:col-span-5 rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <AlertTriangle className="h-4 w-4 text-amber-400" />
                              <h3 className="font-display text-base font-bold text-white">
                                Alertas de Segurança ({securityData.alerts.length})
                              </h3>
                            </div>
                          </div>
                          {securityData.alerts.length === 0 ? (
                            <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-4 text-xs text-emerald-200 flex items-center gap-2.5">
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                              <span>Nenhum alerta crítico ou pendente detectado nas últimas 24 horas.</span>
                            </div>
                          ) : (
                            <div className="space-y-2.5">
                              {securityData.alerts.map((alertItem) => (
                                <div
                                  key={alertItem.id}
                                  className={`rounded-lg border p-3.5 text-xs space-y-1 ${
                                    alertItem.severity === 'critical'
                                      ? 'border-red-500/40 bg-red-950/25 text-red-100'
                                      : alertItem.severity === 'high'
                                        ? 'border-orange-500/40 bg-orange-950/25 text-orange-100'
                                        : alertItem.severity === 'warning'
                                          ? 'border-amber-500/40 bg-amber-950/25 text-amber-100'
                                          : 'border-[#06B6D4]/30 bg-cyan-950/20 text-cyan-100'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <p className="font-semibold text-white">{alertItem.title}</p>
                                    <span className="font-mono text-[10px] uppercase opacity-85">
                                      {alertItem.severity}
                                    </span>
                                  </div>
                                  <p className="text-[11px] opacity-90 leading-relaxed">
                                    {alertItem.description}
                                  </p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="lg:col-span-7 rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-3.5">
                          <div className="flex items-center gap-2">
                            <Lock className="h-4 w-4 text-[#06B6D4]" />
                            <h3 className="font-display text-base font-bold text-white">
                              Checklist de Blindagem & Configurações Pendentes
                            </h3>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {securityData.securityChecks.map((checkItem) => (
                              <div
                                key={checkItem.id}
                                className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3.5 space-y-1.5 text-xs"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-white">{checkItem.label}</span>
                                  <span
                                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                                      checkItem.status === 'ok'
                                        ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300'
                                        : checkItem.status === 'warning'
                                          ? 'border-amber-500/40 bg-amber-950/30 text-amber-300'
                                          : 'border-zinc-600 bg-[#1B1F28] text-zinc-300'
                                    }`}
                                  >
                                    {checkItem.status === 'ok' ? (
                                      <Check className="h-3 w-3" />
                                    ) : (
                                      <Clock className="h-3 w-3" />
                                    )}
                                    {checkItem.status === 'ok'
                                      ? 'Ativo'
                                      : checkItem.status === 'warning'
                                        ? 'Atenção'
                                        : 'Pendente'}
                                  </span>
                                </div>
                                <p className="text-[11px] text-zinc-400 leading-relaxed">
                                  {checkItem.detail}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Dependency Posture */}
                      <div className="rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <PackageCheck className="h-4 w-4 text-[#06B6D4]" />
                            <h3 className="font-display text-base font-bold text-white">
                              Postura de Dependências & Runtime
                            </h3>
                          </div>
                          <span className="font-mono text-xs text-zinc-400">
                            Runtime: <strong className="text-white">{securityData.dependencies.nodeVersion}</strong>
                          </span>
                        </div>
                        <p className="text-xs text-zinc-300">
                          {securityData.dependencies.advisoriesSummary}
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {securityData.dependencies.items.map((dep) => (
                            <div
                              key={dep.packageName}
                              className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3.5 text-xs space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono font-semibold text-white">
                                  {dep.packageName}
                                </span>
                                <span
                                  className={`font-mono text-[10px] uppercase ${
                                    dep.severity === 'high' ? 'text-amber-300' : 'text-zinc-400'
                                  }`}
                                >
                                  {dep.severity} · {dep.scope}
                                </span>
                              </div>
                              <p className="text-[11px] text-zinc-400">{dep.status}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    </>
                  ) : (
                    <DaxSkeletonCard />
                  )}

                  {/* Encrypted Backups & Restore Verification */}
                  <div className="rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <DatabaseBackup className="h-4 w-4 text-[#06B6D4]" />
                        <h3 className="font-display text-base font-bold text-white">
                          Backups Criptografados (AES-256-GCM) & Teste de Restauração
                        </h3>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={backupNotes}
                          onChange={(e) => setBackupNotes(e.target.value)}
                          placeholder="Observação do snapshot (opcional)"
                          className="rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-1.5 text-xs text-white"
                        />
                        <button
                          type="button"
                          disabled={backupLoading}
                          onClick={handleExportEncryptedBackup}
                          className="dax-btn dax-btn-primary inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer disabled:opacity-60 whitespace-nowrap"
                        >
                          {backupLoading && <DaxSpinner className="h-3.5 w-3.5" />}
                          {backupLoading ? 'Gerando...' : 'Gerar e baixar backup'}
                        </button>
                      </div>
                    </div>

                    {!securityData || securityData.backups.length === 0 ? (
                      <p className="text-xs text-zinc-400">
                        Nenhum snapshot registrado ainda. Gere o primeiro backup criptografado acima.
                      </p>
                    ) : (
                      <div className="overflow-x-auto rounded-lg border border-zinc-800">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-[#1B1F28] border-b border-zinc-800 text-zinc-400">
                              <th className="py-2.5 px-3">ID</th>
                              <th className="py-2.5 px-3">Checksum SHA-256</th>
                              <th className="py-2.5 px-3">Status</th>
                              <th className="py-2.5 px-3">Criado em</th>
                              <th className="py-2.5 px-3 text-right">Ação</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-800/70">
                            {securityData.backups.map((b) => (
                              <tr key={b.id} className="hover:bg-[#1B1F28]/45 transition-colors">
                                <td className="py-2.5 px-3 font-mono text-white">#{b.id}</td>
                                <td className="py-2.5 px-3 font-mono text-zinc-300">
                                  {b.checksumSha256.slice(0, 18)}...
                                </td>
                                <td className="py-2.5 px-3 font-mono text-[#06B6D4]">
                                  {b.restoreVerifiedAt
                                    ? `Verificado (${new Date(b.restoreVerifiedAt).toLocaleDateString('pt-BR')})`
                                    : b.status}
                                </td>
                                <td className="py-2.5 px-3 font-mono text-zinc-400">
                                  {new Date(b.createdAt).toLocaleString('pt-BR')}
                                </td>
                                <td className="py-2.5 px-3 text-right">
                                  <button
                                    type="button"
                                    disabled={verifyingBackupId === b.id}
                                    onClick={() => handleVerifyBackupRestore(b.id)}
                                    className="rounded border border-zinc-700 bg-[#1B1F28] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#242934] hover:border-[#06B6D4] cursor-pointer disabled:opacity-60 whitespace-nowrap"
                                  >
                                    {verifyingBackupId === b.id
                                      ? 'Validando...'
                                      : 'Verificar restauração'}
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Incident Registry + ANPD SLA */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <form
                      onSubmit={handleCreateIncident}
                      className="lg:col-span-5 rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-3.5"
                    >
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-[#06B6D4]" />
                        <h3 className="font-display text-base font-bold text-white">
                          Registrar Incidente (Res. ANPD 15/2024)
                        </h3>
                      </div>
                      <input
                        type="text"
                        required
                        minLength={4}
                        value={incidentTitle}
                        onChange={(e) => setIncidentTitle(e.target.value)}
                        placeholder="Título do incidente"
                        className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
                      />
                      <div className="grid grid-cols-2 gap-3">
                        <select
                          aria-label="Severidade do incidente"
                          value={incidentSeverity}
                          onChange={(e) =>
                            setIncidentSeverity(
                              e.target.value as 'low' | 'medium' | 'high' | 'critical'
                            )
                          }
                          className="rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
                        >
                          <option value="low">Baixa</option>
                          <option value="medium">Média</option>
                          <option value="high">Alta</option>
                          <option value="critical">Crítica</option>
                        </select>
                        <input
                          type="number"
                          min={0}
                          value={incidentAffectedCount}
                          onChange={(e) => setIncidentAffectedCount(e.target.value)}
                          placeholder="Titulares afetados"
                          className="rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 font-mono text-xs text-white"
                        />
                      </div>
                      <input
                        type="text"
                        value={incidentCategories}
                        onChange={(e) => setIncidentCategories(e.target.value)}
                        placeholder="Categorias de dados afetados (ex.: E-mail, Sessões)"
                        className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
                      />
                      <textarea
                        rows={3}
                        required
                        minLength={10}
                        value={incidentSummary}
                        onChange={(e) => setIncidentSummary(e.target.value)}
                        placeholder="Resumo técnico e escopo..."
                        className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
                      />
                      <input
                        type="text"
                        value={incidentRemediation}
                        onChange={(e) => setIncidentRemediation(e.target.value)}
                        placeholder="Ações imediatas de contenção"
                        className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
                      />
                      <button
                        type="submit"
                        disabled={creatingIncident}
                        className="dax-btn rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer disabled:opacity-60"
                      >
                        {creatingIncident ? 'Registrando...' : 'Registrar incidente'}
                      </button>
                    </form>

                    <div className="lg:col-span-7 rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-3.5">
                      <h3 className="font-display text-base font-bold text-white">
                        Incidentes & Prazos Legais ANPD
                      </h3>
                      {!securityData || securityData.incidents.length === 0 ? (
                        <p className="text-xs text-zinc-400">
                          Nenhum incidente de segurança registrado.
                        </p>
                      ) : (
                        <div className="space-y-3 max-h-[380px] overflow-y-auto dax-scroll pr-1">
                          {securityData.incidents.map((inc) => (
                            <div
                              key={inc.id}
                              className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-4 space-y-2 text-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="font-semibold text-white">
                                  #{inc.id} · {inc.title}
                                </p>
                                <span className="font-mono text-[11px] uppercase text-[#06B6D4]">
                                  {inc.severity} · {inc.status}
                                </span>
                              </div>
                              <p className="text-zinc-300">{inc.summary}</p>
                              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-mono text-zinc-400">
                                <span>
                                  Prazo ANPD (3 dias úteis):{' '}
                                  <strong className="text-amber-300">
                                    {new Date(inc.anpdDeadlineAt).toLocaleString('pt-BR')}
                                  </strong>
                                </span>
                                <span>
                                  ANPD:{' '}
                                  {inc.anpdNotifiedAt
                                    ? new Date(inc.anpdNotifiedAt).toLocaleDateString('pt-BR')
                                    : 'Pendente'}
                                </span>
                                <span>
                                  Titulares:{' '}
                                  {inc.holdersNotifiedAt
                                    ? new Date(inc.holdersNotifiedAt).toLocaleDateString('pt-BR')
                                    : 'Pendente'}
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-2 pt-1">
                                {!inc.anpdNotifiedAt && (
                                  <button
                                    type="button"
                                    disabled={updatingIncidentId === inc.id}
                                    onClick={() =>
                                      handleUpdateIncident(inc.id, { markAnpdNotified: true })
                                    }
                                    className="rounded border border-zinc-700 bg-[#1B1F28] px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-[#242934] hover:border-[#06B6D4] cursor-pointer"
                                  >
                                    Marcar ANPD notificada
                                  </button>
                                )}
                                {!inc.holdersNotifiedAt && (
                                  <button
                                    type="button"
                                    disabled={updatingIncidentId === inc.id}
                                    onClick={() =>
                                      handleUpdateIncident(inc.id, { markHoldersNotified: true })
                                    }
                                    className="rounded border border-zinc-700 bg-[#1B1F28] px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-[#242934] hover:border-[#06B6D4] cursor-pointer"
                                  >
                                    Marcar titulares notificados
                                  </button>
                                )}
                                {inc.status !== 'resolved' && (
                                  <button
                                    type="button"
                                    disabled={updatingIncidentId === inc.id}
                                    onClick={() =>
                                      handleUpdateIncident(inc.id, { status: 'resolved' })
                                    }
                                    className="rounded border border-emerald-500/40 bg-emerald-950/30 px-2.5 py-1 text-[11px] text-emerald-300 cursor-pointer"
                                  >
                                    Marcar como resolvido
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Security Audit Logs */}
                  <div className="rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <h3 className="font-display text-base font-bold text-white">
                        Trilha de Auditoria de Segurança (Últimos Eventos)
                      </h3>
                      <div className="flex items-center gap-2">
                        {(
                          [
                            { id: 'all', label: 'Todos' },
                            { id: 'denied', label: 'Bloqueios' },
                            { id: 'critical', label: 'Críticos' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setAuditFilter(opt.id)}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                              auditFilter === opt.id
                                ? 'border-[#2563EB] bg-[#2563EB]/20 text-white'
                                : 'border-zinc-700 bg-[#1B1F28] text-zinc-400 hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="overflow-x-auto rounded-lg border border-zinc-800">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#1B1F28] border-b border-zinc-800 text-zinc-400">
                            <th className="py-2.5 px-3">Ação</th>
                            <th className="py-2.5 px-3">Recurso</th>
                            <th className="py-2.5 px-3">Severidade</th>
                            <th className="py-2.5 px-3">Resultado</th>
                            <th className="py-2.5 px-3">IP (Mascarado)</th>
                            <th className="py-2.5 px-3 text-right">Data</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800/70">
                          {(securityData?.auditLogs || [])
                            .filter((log) => {
                              if (auditFilter === 'denied') return log.status === 'denied';
                              if (auditFilter === 'critical') return log.severity === 'critical';
                              return true;
                            })
                            .slice(0, 30)
                            .map((log) => (
                            <tr key={log.id} className="hover:bg-[#1B1F28]/45 transition-colors">
                              <td className="py-2.5 px-3 font-mono text-white">{log.action}</td>
                              <td className="py-2.5 px-3 font-mono text-zinc-300">
                                {log.resourceType}
                                {log.resourceId ? `#${log.resourceId}` : ''}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-zinc-300">{log.severity}</td>
                              <td
                                className={`py-2.5 px-3 font-mono ${
                                  log.status === 'denied' ? 'text-red-400' : 'text-emerald-400'
                                }`}
                              >
                                {log.status}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-zinc-400">
                                {log.ipAddress || '—'}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-zinc-400">
                                {new Date(log.createdAt).toLocaleString('pt-BR')}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab: System Errors */}
              {tab === 'errors' && (
                <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-[#161921]">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-[#1B1F28] border-b border-zinc-800 text-xs text-zinc-400">
                        <th className="py-3.5 px-4">Origem</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4">Usuário</th>
                        <th className="py-3.5 px-4">Mensagem</th>
                        <th className="py-3.5 px-4 text-right">Data</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/70">
                      {data.errors.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-zinc-400 text-xs">
                            Nenhum erro registrado pelo sistema.
                          </td>
                        </tr>
                      ) : (
                        data.errors.map((errItem) => (
                          <tr
                            key={errItem.id}
                            onClick={() => setInspectError(errItem)}
                            className="hover:bg-[#1B1F28]/45 cursor-pointer transition-colors"
                          >
                            <td className="py-3 px-4 font-mono text-xs text-[#06B6D4]">
                              {errItem.source}
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-red-400">
                              {errItem.statusCode ?? 500}
                            </td>
                            <td className="py-3 px-4 text-xs text-zinc-400">
                              {errItem.userEmail || '—'}
                            </td>
                            <td className="py-3 px-4 text-xs text-zinc-200 max-w-md truncate">
                              {errItem.message}
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-xs text-zinc-400">
                              {new Date(errItem.createdAt).toLocaleString('pt-BR')}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </>
      ) : null}

      {/* Modal: User Details */}
      <DaxModalShell
        open={Boolean(inspectUser)}
        onClose={() => setInspectUser(null)}
        ariaLabel="Detalhes da conta"
        maxWidthClass="max-w-md"
      >
        {inspectUser && (
          <div className="p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h3 className="font-display text-lg font-bold text-white">Detalhes da conta</h3>
              <button
                type="button"
                aria-label="Fechar detalhes do usuário"
                onClick={() => setInspectUser(null)}
                className="p-1.5 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs text-zinc-300">
              <p>
                <strong className="text-white">Nome:</strong> {inspectUser.name}
              </p>
              <p>
                <strong className="text-white">E-mail:</strong> {inspectUser.email}
              </p>
              <p>
                <strong className="text-white">E-mail verificado:</strong>{' '}
                {inspectUser.emailVerified ? 'Sim' : 'Não'}
              </p>
              <p>
                <strong className="text-white">Plano:</strong> {inspectUser.planSlug.toUpperCase()} (
                {inspectUser.billingCycle === 'annual' ? 'Anual' : 'Mensal'})
              </p>
              <p>
                <strong className="text-white">Status:</strong>{' '}
                {getSubscriptionStatusLabel(inspectUser.subscriptionStatus)}
              </p>
              <p>
                <strong className="text-white">Uso no ciclo atual:</strong>{' '}
                {inspectUser.monthlyUsageCount} execuções
              </p>
              <p>
                <strong className="text-white">Cadastro:</strong>{' '}
                {inspectUser.createdAt
                  ? new Date(inspectUser.createdAt).toLocaleString('pt-BR')
                  : '—'}
              </p>
              <p>
                <strong className="text-white">Renovação:</strong>{' '}
                {inspectUser.renewalDate
                  ? new Date(inspectUser.renewalDate).toLocaleDateString('pt-BR')
                  : '—'}
              </p>
            </div>
          </div>
        )}
      </DaxModalShell>

      {/* Modal: Error Details */}
      <DaxModalShell
        open={Boolean(inspectError)}
        onClose={() => setInspectError(null)}
        ariaLabel="Detalhe do erro"
        maxWidthClass="max-w-lg"
      >
        {inspectError && (
          <div className="p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h3 className="font-display text-lg font-bold text-white">
                Detalhe do erro #{inspectError.id}
              </h3>
              <button
                type="button"
                aria-label="Fechar detalhe do erro"
                onClick={() => setInspectError(null)}
                className="p-1.5 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs text-zinc-300">
              <p>
                <strong className="text-white">Origem:</strong>{' '}
                <span className="font-mono text-[#06B6D4]">{inspectError.source}</span>
              </p>
              <p>
                <strong className="text-white">Status HTTP:</strong>{' '}
                <span className="font-mono text-red-400">{inspectError.statusCode ?? 500}</span>
              </p>
              <p>
                <strong className="text-white">Usuário:</strong> {inspectError.userEmail || '—'}
              </p>
              <p>
                <strong className="text-white">Data:</strong>{' '}
                {new Date(inspectError.createdAt).toLocaleString('pt-BR')}
              </p>
            </div>
            <pre className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-4 font-mono text-xs text-red-200 whitespace-pre-wrap">
              {inspectError.message}
            </pre>
          </div>
        )}
      </DaxModalShell>
    </div>
  );
}
