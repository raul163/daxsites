import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { LgpdPrivacyOverviewData, UserProfile } from '../../types/api';
import { COOKIE_CONSENT_STORAGE_KEY, COOKIE_CONSENT_VERSION } from '../../domain/compliance';
import { DaxSpinner } from '../motion/MotionPrimitives';

interface SettingsViewProps {
  user: UserProfile | null;
  adminStatus: { needsInitialClaim: boolean; hasEnvPasscode: boolean } | null;
  onPromotedToAdmin: () => void;
  onNotify: (msg: { type: 'success' | 'error'; text: string }) => void;
}

export function SettingsView({
  user,
  adminStatus,
  onPromotedToAdmin,
  onNotify,
}: SettingsViewProps) {
  const { authFetch, refreshMe, logout } = useAuth();
  const [profileName, setProfileName] = useState(user?.name || '');
  const [verifyCode, setVerifyCode] = useState('');
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [showCurrentPwd, setShowCurrentPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [adminPasscode, setAdminPasscode] = useState('');

  // 2FA / TOTP state
  const [mfaSetupData, setMfaSetupData] = useState<{
    secret: string;
    qrDataUrl: string;
    setupChallenge: string;
  } | null>(null);
  const [mfaTotpCode, setMfaTotpCode] = useState('');
  const [mfaDisablePwd, setMfaDisablePwd] = useState('');
  const [mfaDisableCode, setMfaDisableCode] = useState('');
  const [mfaLoading, setMfaLoading] = useState(false);

  // LGPD & Sessions state
  const [privacyData, setPrivacyData] = useState<LgpdPrivacyOverviewData | null>(null);
  const [privacyLoading, setPrivacyLoading] = useState(false);
  const [exportingData, setExportingData] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [showDeleteBox, setShowDeleteBox] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  const loadPrivacyOverview = useCallback(async () => {
    setPrivacyLoading(true);
    try {
      const res = await authFetch('/api/privacy/overview');
      if (res.ok) {
        const json: LgpdPrivacyOverviewData = await res.json();
        setPrivacyData(json);
      }
    } catch {
      // Ignore transient errors
    } finally {
      setPrivacyLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadPrivacyOverview();
  }, [loadPrivacyOverview]);

  useEffect(() => {
    if (user?.name) setProfileName(user.name);
  }, [user?.name]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: profileName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao atualizar perfil.');
      onNotify({ type: 'success', text: 'Perfil atualizado com sucesso.' });
      await refreshMe();
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao atualizar nome.',
      });
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ token: verifyCode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Código inválido.');
      setVerifyCode('');
      onNotify({ type: 'success', text: 'E-mail verificado com sucesso.' });
      await refreshMe();
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro na validação.',
      });
    }
  };

  const handleResendVerification = async () => {
    try {
      const res = await authFetch('/api/auth/resend-verification', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao gerar código.');
      if (data.previewVerificationToken) {
        setVerifyCode(data.previewVerificationToken);
      }
      onNotify({
        type: 'success',
        text: data.message || 'Novo código de verificação gerado.',
      });
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao reenviar código.',
      });
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: currentPwd, newPassword: newPwd }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao atualizar senha.');
      setCurrentPwd('');
      setNewPwd('');
      onNotify({ type: 'success', text: data.message || 'Senha alterada com sucesso.' });
      await loadPrivacyOverview();
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao alterar senha.',
      });
    }
  };

  const handleStartMfaSetup = async () => {
    setMfaLoading(true);
    try {
      const res = await authFetch('/api/auth/mfa/setup', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao iniciar 2FA.');
      setMfaSetupData({
        secret: data.secret,
        qrDataUrl: data.qrDataUrl,
        setupChallenge: data.setupChallenge,
      });
      setMfaTotpCode('');
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao gerar QR Code 2FA.',
      });
    } finally {
      setMfaLoading(false);
    }
  };

  const handleEnableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaSetupData) return;
    setMfaLoading(true);
    try {
      const res = await authFetch('/api/auth/mfa/enable', {
        method: 'POST',
        body: JSON.stringify({
          setupChallenge: mfaSetupData.setupChallenge,
          totpCode: mfaTotpCode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Código 2FA inválido.');
      setMfaSetupData(null);
      setMfaTotpCode('');
      onNotify({ type: 'success', text: 'Autenticação em duas etapas (2FA) ativada.' });
      await refreshMe();
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao ativar 2FA.',
      });
    } finally {
      setMfaLoading(false);
    }
  };

  const handleDisableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaLoading(true);
    try {
      const res = await authFetch('/api/auth/mfa/disable', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: mfaDisablePwd || undefined,
          totpCode: mfaDisableCode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao desativar 2FA.');
      setMfaDisablePwd('');
      setMfaDisableCode('');
      onNotify({ type: 'success', text: '2FA desativado nesta conta.' });
      await refreshMe();
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao desativar 2FA.',
      });
    } finally {
      setMfaLoading(false);
    }
  };

  const handleRevokeSession = async (sessionId: number) => {
    try {
      const res = await authFetch(`/api/auth/sessions/${sessionId}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao encerrar sessão.');
      onNotify({ type: 'success', text: 'Sessão encerrada com sucesso.' });
      await loadPrivacyOverview();
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao encerrar sessão.',
      });
    }
  };

  const handleRevokeOtherSessions = async () => {
    try {
      const res = await authFetch('/api/auth/sessions/revoke-all', {
        method: 'POST',
        body: JSON.stringify({ includeCurrent: false }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao revogar sessões.');
      onNotify({ type: 'success', text: data.message || 'Outras sessões encerradas.' });
      await loadPrivacyOverview();
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao revogar sessões.',
      });
    }
  };

  const handleToggleAnalyticsConsent = async (nextVal: boolean) => {
    try {
      const res = await authFetch('/api/privacy/consent', {
        method: 'POST',
        body: JSON.stringify({ analyticsConsent: nextVal }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao atualizar consentimento.');
      try {
        window.localStorage.setItem(
          COOKIE_CONSENT_STORAGE_KEY,
          JSON.stringify({
            essential: true,
            analytics: nextVal,
            updatedAt: new Date().toISOString(),
            version: COOKIE_CONSENT_VERSION,
          })
        );
      } catch {
        // Ignore storage errors
      }
      onNotify({
        type: 'success',
        text: nextVal
          ? 'Consentimento para métricas analíticas ativado.'
          : 'Métricas analíticas desativadas (apenas cookies essenciais).',
      });
      await Promise.all([refreshMe(), loadPrivacyOverview()]);
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao atualizar preferência LGPD.',
      });
    }
  };

  const handleExportPersonalData = async () => {
    setExportingData(true);
    try {
      const res = await authFetch('/api/privacy/export');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao exportar dados.');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `daxsites-lgpd-dados-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onNotify({ type: 'success', text: 'Portabilidade JSON concluída e registrada.' });
      await loadPrivacyOverview();
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Falha na exportação de dados.',
      });
    } finally {
      setExportingData(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeletingAccount(true);
    try {
      const res = await authFetch('/api/privacy/delete-account', {
        method: 'POST',
        body: JSON.stringify({
          confirmationText: deleteConfirmText,
          currentPassword: deletePassword || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao excluir conta.');
      onNotify({ type: 'success', text: data.message || 'Conta encerrada conforme LGPD.' });
      await logout();
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Falha ao encerrar conta.',
      });
    } finally {
      setDeletingAccount(false);
    }
  };

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/admin/claim', {
        method: 'POST',
        body: JSON.stringify({ passcode: adminPasscode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao validar acesso admin.');
      setAdminPasscode('');
      await refreshMe();
      onNotify({ type: 'success', text: 'Permissão administrativa ativada para esta conta.' });
      onPromotedToAdmin();
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao validar acesso admin.',
      });
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="font-display text-2xl font-bold text-white">
          Configurações, Segurança & Privacidade (LGPD)
        </h2>
        <p className="text-sm text-zinc-400 mt-1">
          Gerencie seu perfil, verificação em duas etapas (2FA), sessões ativas e direitos da LGPD.
        </p>
      </div>

      {/* Profile */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4"
      >
        <h3 className="font-display text-base font-bold text-white">Dados do perfil</h3>
        <div>
          <label className="block text-xs text-zinc-300 mb-1">Nome</label>
          <input
            type="text"
            required
            value={profileName}
            onChange={(e) => setProfileName(e.target.value)}
            className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2.5 text-sm text-white"
          />
        </div>
        <div>
          <label className="block text-xs text-zinc-300 mb-1">E-mail</label>
          <input
            type="email"
            disabled
            value={user?.email || ''}
            className="w-full rounded-lg border border-zinc-800 bg-[#0D0F14]/70 px-3.5 py-2.5 text-sm text-zinc-400"
          />
        </div>
        <button
          type="submit"
          className="dax-btn rounded-lg bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
        >
          Salvar perfil
        </button>
      </form>

      {/* Email verification */}
      <div className="rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-white">Validação de e-mail</h3>
          {!user?.emailVerified && (
            <button
              type="button"
              onClick={handleResendVerification}
              className="text-xs font-medium text-[#06B6D4] hover:underline cursor-pointer"
            >
              Gerar novo código
            </button>
          )}
        </div>
        <p className="text-xs text-zinc-300">
          Status atual:{' '}
          <strong className={user?.emailVerified ? 'text-emerald-400' : 'text-amber-400'}>
            {user?.emailVerified ? 'E-mail verificado' : 'Aguardando confirmação'}
          </strong>
        </p>
        {!user?.emailVerified && (
          <form onSubmit={handleVerifyCode} className="flex flex-wrap gap-3">
            <input
              type="text"
              required
              value={verifyCode}
              onChange={(e) => setVerifyCode(e.target.value)}
              placeholder="Cole o código de verificação"
              className="flex-1 min-w-[200px] rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 font-mono text-xs text-white"
            />
            <button
              type="submit"
              className="dax-btn rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Confirmar e-mail
            </button>
          </form>
        )}
      </div>

      {/* Password change */}
      <form
        onSubmit={handleChangePassword}
        className="rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4"
      >
        <h3 className="font-display text-base font-bold text-white">Segurança e senha</h3>
        <div>
          <label htmlFor="settings-cur-pwd" className="block text-xs text-zinc-300 mb-1">
            Senha atual (deixe em branco apenas se criou conta via Google)
          </label>
          <div className="relative">
            <input
              id="settings-cur-pwd"
              type={showCurrentPwd ? 'text' : 'password'}
              value={currentPwd}
              onChange={(e) => setCurrentPwd(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] pl-3.5 pr-10 py-2 text-sm text-white"
            />
            <button
              type="button"
              aria-label={showCurrentPwd ? 'Ocultar senha atual' : 'Mostrar senha atual'}
              onClick={() => setShowCurrentPwd((v) => !v)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-white cursor-pointer"
            >
              {showCurrentPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <div>
          <label htmlFor="settings-new-pwd" className="block text-xs text-zinc-300 mb-1">
            Nova senha
          </label>
          <div className="relative">
            <input
              id="settings-new-pwd"
              type={showNewPwd ? 'text' : 'password'}
              required
              minLength={8}
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
              placeholder="Mínimo 8 caracteres (letras e números)"
              className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] pl-3.5 pr-10 py-2 text-sm text-white"
            />
            <button
              type="button"
              aria-label={showNewPwd ? 'Ocultar nova senha' : 'Mostrar nova senha'}
              onClick={() => setShowNewPwd((v) => !v)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-white cursor-pointer"
            >
              {showNewPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <button
          type="submit"
          className="dax-btn rounded-lg border border-zinc-700 bg-[#1B1F28] px-4 py-2 text-xs font-semibold text-zinc-100 hover:bg-[#242934] hover:border-[#2563EB] cursor-pointer"
        >
          Atualizar senha
        </button>
      </form>

      {/* 2FA / TOTP */}
      <div className="rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#06B6D4]" />
            <h3 className="font-display text-base font-bold text-white">
              Autenticação em Dois Fatores (2FA / TOTP)
            </h3>
          </div>
          <span
            className={`font-mono text-xs font-semibold ${
              user?.mfaEnabled ? 'text-emerald-400' : 'text-zinc-400'
            }`}
          >
            {user?.mfaEnabled ? '2FA Ativo' : 'Desativado'}
          </span>
        </div>

        <p className="text-xs text-zinc-300 leading-relaxed">
          Proteja sua conta com códigos temporários (Google Authenticator, Authy ou 1Password),
          especialmente recomendado para assinantes PRO/Studio e administradores.
        </p>

        {!user?.mfaEnabled ? (
          mfaSetupData ? (
            <form onSubmit={handleEnableMfa} className="space-y-4 rounded-lg border border-zinc-800 bg-[#0D0F14] p-4">
              <div className="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-4 items-center">
                <img
                  src={mfaSetupData.qrDataUrl}
                  alt="QR Code para configurar autenticação em dois fatores"
                  className="h-44 w-44 rounded-lg bg-white p-2 border border-zinc-700 mx-auto"
                />
                <div className="space-y-2.5 text-xs">
                  <p className="text-zinc-200 font-medium">
                    1. Escaneie o QR Code no seu aplicativo autenticador ou insira a chave manual:
                  </p>
                  <p className="rounded border border-zinc-700 bg-[#161921] px-3 py-2 font-mono text-[11px] text-[#06B6D4] break-all">
                    {mfaSetupData.secret}
                  </p>
                  <div>
                    <label htmlFor="mfa-enable-code" className="block text-zinc-300 mb-1">
                      2. Digite o código de 6 dígitos gerado:
                    </label>
                    <input
                      id="mfa-enable-code"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      required
                      value={mfaTotpCode}
                      onChange={(e) => setMfaTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="000000"
                      className="w-40 rounded-lg border border-zinc-700 bg-[#161921] px-3 py-2 font-mono text-sm tracking-widest text-white"
                    />
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={mfaLoading}
                  className="dax-btn rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer disabled:opacity-60"
                >
                  {mfaLoading ? 'Validando...' : 'Confirmar e ativar 2FA'}
                </button>
                <button
                  type="button"
                  onClick={() => setMfaSetupData(null)}
                  className="dax-btn rounded-lg border border-zinc-700 bg-[#1B1F28] px-3 py-2 text-xs text-zinc-200 hover:bg-[#242934] cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              disabled={mfaLoading}
              onClick={handleStartMfaSetup}
              className="dax-btn inline-flex items-center gap-2 rounded-lg border border-[#06B6D4]/50 bg-[#06B6D4]/10 px-4 py-2 text-xs font-semibold text-[#06B6D4] hover:bg-[#06B6D4]/20 cursor-pointer"
            >
              {mfaLoading && <DaxSpinner className="h-3.5 w-3.5" />}
              Configurar 2FA agora
            </button>
          )
        ) : (
          <form onSubmit={handleDisableMfa} className="space-y-3 rounded-lg border border-zinc-800 bg-[#0D0F14] p-4">
            <p className="text-xs text-zinc-300">
              Para desativar a proteção 2FA, confirme sua senha atual (se aplicável) e o código de 6 dígitos atual:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="password"
                value={mfaDisablePwd}
                onChange={(e) => setMfaDisablePwd(e.target.value)}
                placeholder="Senha atual"
                className="rounded-lg border border-zinc-700 bg-[#161921] px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={mfaDisableCode}
                onChange={(e) => setMfaDisableCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Código 2FA (6 dígitos)"
                className="rounded-lg border border-zinc-700 bg-[#161921] px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <button
              type="submit"
              disabled={mfaLoading}
              className="dax-btn rounded-lg border border-red-500/40 px-4 py-2 text-xs font-semibold text-red-300 hover:bg-red-950/30 cursor-pointer"
            >
              Desativar 2FA
            </button>
          </form>
        )}
      </div>

      {/* Active Sessions */}
      <div className="rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-white">
              Sessões ativas e dispositivos
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Sua conta permanece conectada via cookie HttpOnly revogável até você sair ou encerrar a sessão.
            </p>
          </div>
          {privacyData && privacyData.sessions.length > 1 && (
            <button
              type="button"
              onClick={handleRevokeOtherSessions}
              className="dax-btn inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1B1F28] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-[#242934] hover:border-red-400/60 hover:text-red-200 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Encerrar outras sessões
            </button>
          )}
        </div>

        {privacyLoading && !privacyData ? (
          <p className="text-xs text-zinc-400">Carregando sessões...</p>
        ) : !privacyData || privacyData.sessions.length === 0 ? (
          <p className="text-xs text-zinc-400">Nenhuma sessão ativa registrada.</p>
        ) : (
          <div className="space-y-2.5">
            {privacyData.sessions.map((s) => (
              <div
                key={s.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-[#0D0F14] px-4 py-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium text-white truncate">
                    {s.userAgent || 'Navegador autenticado'}
                    {s.isCurrent && (
                      <span className="ml-2 font-mono text-[11px] text-[#06B6D4]">
                        {' '}· Sessão atual
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] font-mono text-zinc-400 mt-0.5">
                    IP: {s.ipAddress || 'anonimizado'} · Última atividade:{' '}
                    {new Date(s.lastSeenAt || s.lastActiveAt || s.createdAt).toLocaleString('pt-BR')}
                  </p>
                </div>
                {!s.isCurrent && (
                  <button
                    type="button"
                    onClick={() => handleRevokeSession(s.id)}
                    className="rounded border border-zinc-700 bg-[#1B1F28] px-2.5 py-1 text-[11px] font-medium text-red-300 hover:bg-[#242934] hover:border-red-400/60 cursor-pointer self-start sm:self-center shrink-0"
                  >
                    Revogar
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Privacy & LGPD Center */}
      <div className="rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#06B6D4]" />
            <h3 className="font-display text-base font-bold text-white">
              Central de Privacidade e Direitos LGPD (Art. 18)
            </h3>
          </div>
          <button
            type="button"
            disabled={exportingData}
            onClick={handleExportPersonalData}
            className="dax-btn inline-flex items-center gap-1.5 rounded-lg border border-[#06B6D4]/50 bg-[#06B6D4]/10 px-3.5 py-2 text-xs font-semibold text-[#06B6D4] hover:bg-[#06B6D4]/20 cursor-pointer disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" />
            {exportingData ? 'Exportando...' : 'Exportar meus dados (JSON)'}
          </button>
        </div>

        <label className="flex items-start justify-between gap-4 rounded-lg border border-zinc-800 bg-[#0D0F14] p-4 text-xs cursor-pointer">
          <div>
            <p className="font-semibold text-white">
              Consentimento para telemetria e métricas de funil (Opcional)
            </p>
            <p className="text-zinc-400 mt-0.5 leading-relaxed">
              Quando ativado, permite registrar eventos agregados de uso das ferramentas para aprimorar o daxSites. Você pode revogar a qualquer momento.
            </p>
          </div>
          <input
            type="checkbox"
            checked={Boolean(privacyData?.analyticsConsent ?? user?.analyticsConsent)}
            onChange={(e) => handleToggleAnalyticsConsent(e.target.checked)}
            className="mt-1 h-4 w-4 rounded border-zinc-600 bg-[#161921] text-[#2563EB]"
          />
        </label>

        {privacyData?.dataInventory && (
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-zinc-300">
              Inventário simplificado de tratamento de dados pessoais:
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {privacyData.dataInventory.map((item) => (
                <div
                  key={item.category}
                  className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3.5 text-xs space-y-1"
                >
                  <p className="font-semibold text-white">{item.category}</p>
                  <p className="text-[11px] text-zinc-400">
                    <strong className="text-zinc-300">Base legal:</strong> {item.legalBasis}
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    <strong className="text-zinc-300">Retenção:</strong> {item.retention}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-4 text-xs pt-1">
          <button
            type="button"
            onClick={() =>
              window.dispatchEvent(new CustomEvent('daxsites:open-legal', { detail: { doc: 'privacidade' } }))
            }
            className="text-[#06B6D4] hover:underline cursor-pointer"
          >
            Ler Política de Privacidade
          </button>
          <button
            type="button"
            onClick={() =>
              window.dispatchEvent(new CustomEvent('daxsites:open-legal', { detail: { doc: 'termos' } }))
            }
            className="text-[#06B6D4] hover:underline cursor-pointer"
          >
            Termos de Uso
          </button>
          <button
            type="button"
            onClick={() =>
              window.dispatchEvent(new CustomEvent('daxsites:open-legal', { detail: { doc: 'fornecedor' } }))
            }
            className="text-[#06B6D4] hover:underline cursor-pointer"
          >
            Identificação do Fornecedor & DPO
          </button>
        </div>

        {/* Account deletion / anonymization */}
        <div className="pt-4 border-t border-zinc-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-red-300">
                Encerrar conta e anonimizar dados pessoais
              </p>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                Remove prompts, projetos e sessões ativas, preservando apenas registros fiscais obrigatórios anonimizados.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowDeleteBox((v) => !v)}
              className="dax-btn inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-950/30 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {showDeleteBox ? 'Cancelar' : 'Excluir / Anonimizar conta'}
            </button>
          </div>

          {showDeleteBox && (
            <form
              onSubmit={handleDeleteAccount}
              className="rounded-lg border border-red-500/40 bg-red-950/20 p-4 space-y-3 text-xs"
            >
              <div className="flex items-start gap-2 text-red-200">
                <AlertTriangle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                <p>
                  Ação irreversível: para confirmar, digite{' '}
                  <strong className="font-mono text-white">EXCLUIR MINHA CONTA</strong> abaixo.
                </p>
              </div>
              <input
                type="text"
                required
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="EXCLUIR MINHA CONTA"
                className="w-full rounded-lg border border-red-500/40 bg-[#0D0F14] px-3 py-2 font-mono text-xs text-white"
              />
              <input
                type="password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Sua senha atual (se cadastrada com e-mail e senha)"
                className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
              />
              <button
                type="submit"
                disabled={deletingAccount}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer disabled:opacity-60"
              >
                {deletingAccount ? 'Processando exclusão...' : 'Confirmar exclusão definitiva'}
              </button>
            </form>
          )}
        </div>
      </div>

      {user?.role !== 'admin' && (
        <form
          onSubmit={handleClaimAdmin}
          className="rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4"
        >
          <h3 className="font-display text-base font-bold text-white">Acesso Administrativo</h3>
          <p className="text-xs text-zinc-400 leading-relaxed">
            {adminStatus?.needsInitialClaim
              ? 'Nenhum código de administrador foi configurado ainda. Defina a senha mestre inicial (mínimo 8 caracteres) para assumir o painel administrativo.'
              : 'Informe a senha de administrador configurada no servidor para liberar o Painel Admin.'}
          </p>
          <div className="flex flex-wrap gap-3">
            <input
              type="password"
              required
              minLength={8}
              value={adminPasscode}
              onChange={(e) => setAdminPasscode(e.target.value)}
              placeholder="Senha administrativa (mín. 8 caracteres)"
              className="flex-1 min-w-[200px] rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 text-xs text-white"
            />
            <button
              type="submit"
              className="dax-btn rounded-lg border border-zinc-700 bg-[#1B1F28] px-4 py-2 text-xs font-semibold text-zinc-100 hover:bg-[#242934] hover:border-[#2563EB] cursor-pointer"
            >
              {adminStatus?.needsInitialClaim
                ? 'Definir e ativar Admin'
                : 'Validar acesso Admin'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
