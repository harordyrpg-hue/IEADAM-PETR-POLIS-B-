import React, { useState } from 'react';
import {
  Mail,
  Key,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  RefreshCw,
  Eye,
  EyeOff,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.js';

type LoginStep = 'email' | 'password' | 'first_access';

export const LoginView: React.FC = () => {
  const { checkLoginEmail, completeFirstAccess, loginWithEmail } = useApp();

  const [step, setStep] = useState<LoginStep>('email');
  const [email, setEmail] = useState('');
  const [accountName, setAccountName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const resetToEmailStep = () => {
    setStep('email');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setErrorMessage(null);
  };

  const handleCheckEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMessage('Informe um e-mail válido.');
      return;
    }

    try {
      setLoading(true);
      const res = await checkLoginEmail(cleanEmail);
      setEmail(res.email || cleanEmail);
      setAccountName(res.name || cleanEmail);
      setPassword('');
      setConfirmPassword('');
      setStep(res.status === 'first_access_pending' ? 'first_access' : 'password');
    } catch (err: any) {
      setErrorMessage(
        err?.message ||
          'Não foi possível verificar seu e-mail. Tente novamente ou procure o Super Administrador.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!password) {
      setErrorMessage('Informe sua senha.');
      return;
    }

    try {
      setLoading(true);
      const res = await loginWithEmail(cleanEmail, password);
      if (res?.firstAccessPending) {
        setAccountName(res.name || cleanEmail);
        setPassword('');
        setConfirmPassword('');
        setStep('first_access');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Falha na autenticação.');
    } finally {
      setLoading(false);
    }
  };

  const handleFirstAccessSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (password.length < 8) {
      setErrorMessage('A senha definitiva deve ter no mínimo 8 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('A confirmação da senha não confere.');
      return;
    }

    try {
      setLoading(true);
      await completeFirstAccess(email.trim().toLowerCase(), password, confirmPassword);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Não foi possível concluir seu primeiro acesso.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-neutral-950 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-sm bg-neutral-900 border border-neutral-800 rounded-2xl p-6 sm:p-8 text-neutral-100 shadow-2xl animate-in fade-in duration-200">
        {/* Header */}
        <div className="flex flex-col items-center text-center mb-5">
          <div className="flex items-center justify-center w-12 h-12 rounded-xl bg-amber-500/20 text-amber-500 font-bold text-lg tracking-wider border border-amber-500/30 mb-3 shadow-inner">
            PTB
          </div>
          <h1 className="text-xl font-bold tracking-tight text-neutral-100">PT-B Mídia</h1>
          <p className="text-xs text-neutral-400 mt-0.5">
            {step === 'first_access'
              ? 'Primeiro acesso — crie sua senha definitiva'
              : 'Central de Arquivos e Mídias'}
          </p>
        </div>

        {/* Error message */}
        {errorMessage && (
          <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs space-y-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="flex-1 leading-relaxed">{errorMessage}</span>
            </div>
          </div>
        )}

        {/* STEP 1: EMAIL */}
        {step === 'email' && (
          <form onSubmit={handleCheckEmail} autoComplete="off" className="space-y-4 text-xs">
            <div>
              <label className="block text-neutral-300 font-medium mb-1.5">E-mail</label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu.email@gmail.com"
                  className="w-full pl-9 pr-3 py-2.5 bg-neutral-800 border border-neutral-700 rounded-xl text-neutral-200 placeholder-neutral-500 focus:outline-none focus:border-amber-500 transition-colors"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>Continuar</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}

        {/* STEP 2A: FIRST ACCESS (SET PERMANENT PASSWORD) */}
        {step === 'first_access' && (
          <form onSubmit={handleFirstAccessSubmit} autoComplete="off" className="space-y-4 text-xs">
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-200 text-[11px] leading-relaxed flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                Olá, <strong className="text-white">{accountName}</strong>! Escolha sua senha
                definitiva (mínimo de <strong>8 caracteres</strong>). Depois disso, esta tela não
                aparecerá mais e você entrará normalmente com e-mail e senha.
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-neutral-400 bg-neutral-800/60 border border-neutral-800 rounded-xl px-3 py-2">
              <span className="truncate font-mono">{email}</span>
              <button
                type="button"
                onClick={resetToEmailStep}
                className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300 shrink-0 ml-2 cursor-pointer"
              >
                <ArrowLeft className="w-3 h-3" />
                <span>Trocar</span>
              </button>
            </div>

            <div>
              <label className="block text-neutral-300 font-medium mb-1.5">
                Nova senha definitiva (mín. 8 caracteres)
              </label>
              <div className="relative">
                <Key className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Digite sua senha definitiva"
                  className="w-full pl-9 pr-10 py-2.5 bg-neutral-800 border border-neutral-700 rounded-xl text-neutral-200 placeholder-neutral-500 focus:outline-none focus:border-amber-500 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-300 cursor-pointer"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-neutral-300 font-medium mb-1.5">
                Confirmar senha definitiva
              </label>
              <div className="relative">
                <Key className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repita a senha definitiva"
                  className="w-full pl-9 pr-3 py-2.5 bg-neutral-800 border border-neutral-700 rounded-xl text-neutral-200 placeholder-neutral-500 focus:outline-none focus:border-amber-500 transition-colors"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>Definir Senha e Entrar</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}

        {/* STEP 2B: NORMAL PASSWORD LOGIN */}
        {step === 'password' && (
          <form onSubmit={handleLoginSubmit} autoComplete="off" className="space-y-4 text-xs">
            <div className="flex items-center justify-between text-[11px] text-neutral-400 bg-neutral-800/60 border border-neutral-800 rounded-xl px-3 py-2">
              <span className="truncate font-mono">{email}</span>
              <button
                type="button"
                onClick={resetToEmailStep}
                className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300 shrink-0 ml-2 cursor-pointer"
              >
                <ArrowLeft className="w-3 h-3" />
                <span>Trocar</span>
              </button>
            </div>

            <div>
              <label className="block text-neutral-300 font-medium mb-1.5">Senha</label>
              <div className="relative">
                <Key className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  autoFocus
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Digite sua senha"
                  className="w-full pl-9 pr-10 py-2.5 bg-neutral-800 border border-neutral-700 rounded-xl text-neutral-200 placeholder-neutral-500 focus:outline-none focus:border-amber-500 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-300 cursor-pointer"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[10px] text-neutral-500 mt-1.5">
                Esqueceu ou precisa alterar? Solicite ao Super Administrador.
              </p>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>Entrar no Sistema</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}

        {/* Public Church Page Access Link */}
        <div className="mt-6 pt-4 border-t border-neutral-800 text-center">
          <button
            type="button"
            onClick={() => {
              window.location.hash = '#igreja';
            }}
            className="w-full py-2.5 px-3 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 hover:text-amber-200 text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <span>Visitar Site Público da Igreja</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <p className="text-[10px] text-neutral-500 mt-1.5">
            Acesso livre para visitantes e membros (sem necessidade de login)
          </p>
        </div>
      </div>
    </div>
  );
};
