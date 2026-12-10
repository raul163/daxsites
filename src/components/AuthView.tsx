import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, ShieldCheck, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AppRoute } from './Navbar';
import { BillingCycle } from '../types/api';
import { LegalDocumentId } from '../domain/compliance';
import { getStoredReferralCode } from '../utils/funnel';
import {
  DAX_EASE,
  DaxMagneticButton,
  DaxReveal,
  DaxSpinner,
  DaxSpotlightCard,
} from './motion/MotionPrimitives';

interface AuthViewProps {
  mode: 'login' | 'register' | 'reset';
  pendingPlan?: { slug: string; cycle: BillingCycle } | null;
  onNavigate: (route: AppRoute) => void;
  onSuccess: () => void;
  onOpenLegalDoc?: (doc: LegalDocumentId) => void;
}

export function AuthView({
  mode,
  pendingPlan,
  onNavigate,
  onSuccess,
  onOpenLegalDoc,
}: AuthViewProps) {
  const { loginWithEmail, registerWithEmail, loginWithGoogle, authFetch, refreshMe } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [verifyToken, setVerifyToken] = useState('');
  const [step, setStep] = useState<'form' | 'mfa' | 'verify_email' | 'reset_confirm'>('form');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const openDoc = (doc: LegalDocumentId) => {
    if (onOpenLegalDoc) {
      onOpenLegalDoc(doc);
    } else {
      window.dispatchEvent(new CustomEvent('daxsites:open-legal', { detail: { doc } }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setNotice(null);

    if (mode === 'register') {
      if (name.trim().length < 2) {
        setError('Informe seu nome completo com pelo menos 2 caracteres.');
        return;
      }
      if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
        setError('A senha deve ter ao menos 8 caracteres, incluindo letras e números.');
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const result = await loginWithEmail(
          email,
          password,
          step === 'mfa' ? totpCode.trim() : undefined
        );
        if (result?.requiresMfa) {
          setStep('mfa');
          setNotice('Autenticação em duas etapas ativa. Informe o código de 6 dígitos do seu aplicativo autenticador.');
          return;
        }
        onSuccess();
      } else if (mode === 'register') {
        const res = await registerWithEmail(name, email, password);
        if (res.previewVerificationToken) {
          setVerifyToken(res.previewVerificationToken);
          setNotice(
            'Conta criada! Use o código de confirmação abaixo para validar seu e-mail ou continue direto para o painel.'
          );
          setStep('verify_email');
        } else {
          onSuccess();
        }
      } else if (mode === 'reset') {
        if (step === 'form') {
          const r = await fetch('/api/auth/forgot-password', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'XMLHttpRequest',
            },
            body: JSON.stringify({ email }),
          });
          const data = await r.json();
          if (!r.ok) throw new Error(data.error || 'Falha ao solicitar recuperação.');
          if (data.previewResetToken) {
            setResetToken(data.previewResetToken);
          }
          setNotice(data.message);
          setStep('reset_confirm');
        } else {
          const r = await fetch('/api/auth/reset-password', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'XMLHttpRequest',
            },
            body: JSON.stringify({ token: resetToken, newPassword }),
          });
          const data = await r.json();
          if (!r.ok) throw new Error(data.error || 'Falha ao redefinir senha.');
          setNotice('Senha redefinida com sucesso. Faça login com sua nova senha.');
          setStep('form');
          onNavigate('login');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ocorreu um erro inesperado.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      const res = await authFetch('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ token: verifyToken }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Código de verificação inválido.');
      await refreshMe();
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao confirmar e-mail.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      await loginWithGoogle();
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha no login com Google.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="relative overflow-hidden">
      <div
        aria-hidden="true"
        className="dax-aurora-mesh pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-[340px] w-[720px] rounded-full opacity-55"
      />
      <div className="relative mx-auto max-w-[460px] px-6 py-16">
        <button
          type="button"
          onClick={() => onNavigate('landing')}
          className="inline-flex items-center gap-2 text-xs font-medium text-zinc-400 hover:text-white mb-6 cursor-pointer transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Voltar para o início
        </button>

        <AnimatePresence>
          {pendingPlan && mode !== 'reset' && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: DAX_EASE }}
              className="mb-4 rounded-xl border border-[#2563EB]/50 bg-gradient-to-br from-[#0E1E3A] to-[#13161E] px-4 py-3 text-xs text-zinc-200 flex items-center gap-2.5"
            >
              <Sparkles className="h-4 w-4 text-[#06B6D4] shrink-0" />
              <span>
                Plano selecionado:{' '}
                <strong className="text-white uppercase">{pendingPlan.slug}</strong> (
                {pendingPlan.cycle === 'annual' ? 'Anual' : 'Mensal'}). Você seguirá direto para o
                checkout após autenticar.
              </span>
            </motion.div>
          )}
          {mode === 'register' && getStoredReferralCode() && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: DAX_EASE }}
              className="mb-4 rounded-xl border border-[#06B6D4]/40 bg-[#111318] px-4 py-2.5 text-xs text-zinc-200"
            >
              Indicação detectada · Código{' '}
              <span className="font-mono font-semibold text-[#06B6D4]">
                {getStoredReferralCode()}
              </span>{' '}
              será vinculado ao seu cadastro.
            </motion.div>
          )}
        </AnimatePresence>

        <DaxReveal y={14}>
          <DaxSpotlightCard
            innerClassName=""
            className="rounded-xl border border-zinc-800 bg-[#161921] p-7 shadow-[0_24px_60px_-28px_rgba(0,0,0,0.75)]"
          >
            <h1 className="font-display text-2xl font-bold text-white">
              {step === 'verify_email'
                ? 'Confirme seu e-mail'
                : step === 'mfa'
                  ? 'Verificação em duas etapas (2FA)'
                  : mode === 'login'
                    ? 'Entrar no daxSites'
                    : mode === 'register'
                      ? 'Criar sua conta gratuita'
                      : 'Recuperar senha'}
            </h1>
            <p className="mt-1.5 text-sm text-zinc-400">
              {step === 'verify_email'
                ? 'Valide seu endereço de e-mail para ativar todos os recursos de segurança da conta.'
                : step === 'mfa'
                  ? 'Digite o código temporário de 6 dígitos gerado no seu aplicativo autenticador.'
                  : mode === 'login'
                    ? 'Acesse seus projetos, histórico e ferramentas do DAX AI Engine.'
                    : mode === 'register'
                      ? 'Comece gratuitamente no plano Starter com 25 execuções mensais.'
                      : 'Informe seu e-mail cadastrado para receber e aplicar o código de redefinição.'}
            </p>

            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: DAX_EASE }}
                  className="mt-5 rounded-lg border border-red-500/40 bg-red-950/30 px-4 py-3 text-xs text-red-200"
                >
                  {error}
                </motion.div>
              )}

              {notice && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: DAX_EASE }}
                  className="mt-5 rounded-lg border border-[#06B6D4]/40 bg-[#06B6D4]/10 px-4 py-3 text-xs text-cyan-100"
                >
                  {notice}
                </motion.div>
              )}
            </AnimatePresence>

            {step === 'verify_email' ? (
              <motion.form
                key="verify-form"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: DAX_EASE }}
                onSubmit={handleVerifyEmail}
                className="mt-6 space-y-4"
              >
                <div>
                  <label htmlFor="verify-token" className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Código de validação
                  </label>
                  <input
                    id="verify-token"
                    type="text"
                    required
                    value={verifyToken}
                    onChange={(e) => setVerifyToken(e.target.value)}
                    className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2.5 font-mono text-xs text-white focus:border-[#2563EB] focus:outline-none transition-colors"
                  />
                </div>
                <DaxMagneticButton
                  type="submit"
                  disabled={loading}
                  className="dax-btn dax-btn-primary w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-4 py-3 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer"
                >
                  {loading ? <DaxSpinner className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                  {loading ? 'Confirmando...' : 'Validar e acessar painel'}
                </DaxMagneticButton>
                <button
                  type="button"
                  onClick={onSuccess}
                  className="dax-btn w-full rounded-lg border border-zinc-700 bg-[#1B1F28] px-4 py-2.5 text-xs font-medium text-zinc-300 hover:bg-[#242934] hover:text-white cursor-pointer"
                >
                  Ir para o painel agora e confirmar depois
                </button>
              </motion.form>
            ) : (
              <>
                {mode !== 'reset' && step !== 'mfa' && (
                  <div className="mt-6">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={handleGoogleSignIn}
                      className="dax-btn w-full flex items-center justify-center gap-2.5 rounded-lg border border-zinc-700 bg-[#1B1F28] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#242934] hover:border-zinc-500 cursor-pointer disabled:opacity-60"
                    >
                      <span>Continuar com Google</span>
                    </button>
                    <div className="my-5 flex items-center gap-3 text-xs text-zinc-500">
                      <span className="h-px flex-1 bg-zinc-800" />
                      <span>ou com e-mail</span>
                      <span className="h-px flex-1 bg-zinc-800" />
                    </div>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4 mt-4">
                  {step === 'mfa' ? (
                    <div className="space-y-3">
                      <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] px-3.5 py-2.5 text-xs text-zinc-300 flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-[#06B6D4] shrink-0" />
                        <span>Conta: <strong className="text-white">{email}</strong></span>
                      </div>
                      <div>
                        <label htmlFor="auth-totp" className="block text-xs font-medium text-zinc-300 mb-1.5">
                          Código 2FA (6 dígitos)
                        </label>
                        <input
                          id="auth-totp"
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]{6}"
                          maxLength={6}
                          required
                          autoFocus
                          value={totpCode}
                          onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="000000"
                          className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2.5 font-mono text-base tracking-[0.3em] text-center text-white placeholder:text-zinc-600 focus:border-[#2563EB] focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setStep('form');
                          setTotpCode('');
                          setNotice(null);
                          setError(null);
                        }}
                        className="text-xs text-zinc-400 hover:text-white cursor-pointer"
                      >
                        ← Usar outro e-mail ou senha
                      </button>
                    </div>
                  ) : (
                    <>
                      {mode === 'register' && (
                        <div>
                          <label htmlFor="auth-name" className="block text-xs font-medium text-zinc-300 mb-1.5">
                            Nome completo
                          </label>
                          <input
                            id="auth-name"
                            type="text"
                            required
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Seu nome"
                            className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
                          />
                        </div>
                      )}

                      {!(mode === 'reset' && step === 'reset_confirm') && (
                        <div>
                          <label htmlFor="auth-email" className="block text-xs font-medium text-zinc-300 mb-1.5">
                            E-mail
                          </label>
                          <input
                            id="auth-email"
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="voce@empresa.com.br"
                            className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
                          />
                        </div>
                      )}

                      {mode !== 'reset' && (
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <label htmlFor="auth-password" className="text-xs font-medium text-zinc-300">
                              Senha
                            </label>
                            {mode === 'login' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setStep('form');
                                  setError(null);
                                  setNotice(null);
                                  onNavigate('reset');
                                }}
                                className="text-xs text-[#06B6D4] hover:underline cursor-pointer"
                              >
                                Esqueci minha senha
                              </button>
                            )}
                          </div>
                          <div className="relative">
                            <input
                              id="auth-password"
                              type={showPassword ? 'text' : 'password'}
                              required
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder={mode === 'register' ? 'Mínimo 8 caracteres (letras e números)' : 'Sua senha'}
                              className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] pl-3.5 pr-10 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
                            />
                            <button
                              type="button"
                              aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                              onClick={() => setShowPassword((v) => !v)}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-white cursor-pointer"
                            >
                              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                          </div>
                        </div>
                      )}

                      {mode === 'reset' && step === 'reset_confirm' && (
                        <>
                          <div>
                            <label htmlFor="reset-token" className="block text-xs font-medium text-zinc-300 mb-1.5">
                              Código de recuperação
                            </label>
                            <input
                              id="reset-token"
                              type="text"
                              required
                              value={resetToken}
                              onChange={(e) => setResetToken(e.target.value)}
                              className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2.5 font-mono text-xs text-white focus:border-[#2563EB] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label htmlFor="reset-new-password" className="block text-xs font-medium text-zinc-300 mb-1.5">
                              Nova senha
                            </label>
                            <div className="relative">
                              <input
                                id="reset-new-password"
                                type={showNewPassword ? 'text' : 'password'}
                                required
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                placeholder="Mínimo 8 caracteres (letras e números)"
                                className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] pl-3.5 pr-10 py-2.5 text-sm text-white focus:border-[#2563EB] focus:outline-none"
                              />
                              <button
                                type="button"
                                aria-label={showNewPassword ? 'Ocultar nova senha' : 'Mostrar nova senha'}
                                onClick={() => setShowNewPassword((v) => !v)}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-white cursor-pointer"
                              >
                                {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                              </button>
                            </div>
                          </div>
                        </>
                      )}
                    </>
                  )}

                  {mode !== 'reset' && (
                    <p className="text-[11px] text-zinc-400 leading-relaxed">
                      Sua sessão permanece protegida por cookie HttpOnly revogável ao recarregar o
                      site. Ao continuar, você declara ciência dos{' '}
                      <button
                        type="button"
                        onClick={() => openDoc('termos')}
                        className="text-[#06B6D4] hover:underline cursor-pointer"
                      >
                        Termos de Uso
                      </button>{' '}
                      e da{' '}
                      <button
                        type="button"
                        onClick={() => openDoc('privacidade')}
                        className="text-[#06B6D4] hover:underline cursor-pointer"
                      >
                        Política de Privacidade (LGPD)
                      </button>
                      .
                    </p>
                  )}

                  <DaxMagneticButton
                    type="submit"
                    disabled={loading}
                    className="dax-btn dax-btn-primary w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-4 py-3 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer"
                  >
                    {loading && <DaxSpinner className="h-4 w-4" />}
                    {loading
                      ? 'Processando...'
                      : step === 'mfa'
                        ? 'Validar código e entrar'
                        : mode === 'login'
                          ? 'Entrar'
                          : mode === 'register'
                            ? 'Criar conta'
                            : step === 'form'
                              ? 'Enviar código de recuperação'
                              : 'Atualizar senha'}
                  </DaxMagneticButton>
                </form>

                <div className="mt-6 pt-5 border-t border-zinc-800 text-center text-xs text-zinc-400">
                  {mode === 'login' ? (
                    <span>
                      Ainda não possui conta?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setStep('form');
                          setTotpCode('');
                          setError(null);
                          setNotice(null);
                          onNavigate('register');
                        }}
                        className="text-[#06B6D4] font-semibold hover:underline cursor-pointer"
                      >
                        Criar conta gratuita
                      </button>
                    </span>
                  ) : (
                    <span>
                      Já possui uma conta?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setStep('form');
                          setTotpCode('');
                          setError(null);
                          setNotice(null);
                          onNavigate('login');
                        }}
                        className="text-[#06B6D4] font-semibold hover:underline cursor-pointer"
                      >
                        Fazer login
                      </button>
                    </span>
                  )}
                </div>
              </>
            )}
          </DaxSpotlightCard>
        </DaxReveal>
      </div>
    </main>
  );
}
