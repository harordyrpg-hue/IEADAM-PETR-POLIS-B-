import React, { useState } from 'react';
import {
  Mail,
  Key,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Eye,
  EyeOff,
  Sun,
  Moon,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.js';

export const LoginView: React.FC = () => {
  const { loginWithEmail, resetPassword, theme, toggleTheme } = useApp();

  const [mode, setMode] = useState<'login' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMessage('Informe um e-mail válido.');
      return;
    }
    if (!password) {
      setErrorMessage('Informe sua senha.');
      return;
    }

    try {
      setLoading(true);
      await loginWithEmail(cleanEmail, password);
    } catch (err: any) {
      setErrorMessage(err?.message || 'E-mail ou senha incorretos.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMessage('Informe seu e-mail cadastrado para receber o link de redefinição.');
      return;
    }

    try {
      setLoading(true);
      await resetPassword(cleanEmail);
      setSuccessMessage(
        'Enviamos um link de redefinição/criação de senha para o seu e-mail. Verifique também a caixa de spam.'
      );
    } catch (err: any) {
      setErrorMessage(err?.message || 'Não foi possível enviar o link de redefinição agora.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-ptb-bg flex flex-col items-center justify-center p-4 relative transition-colors">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
        title={theme === 'dark' ? 'Mudar para modo claro' : 'Mudar para modo escuro'}
        className="absolute top-4 right-4 w-10 h-10 rounded-xl flex items-center justify-center bg-ptb-card hover:bg-ptb-surface border border-ptb-border text-ptb-gold-text transition-colors cursor-pointer"
      >
        {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
      </button>

      <div className="w-full max-w-sm ptb-card border-t-2 border-t-ptb-gold rounded-[22px] p-6 sm:p-8 text-ptb-text shadow-xl animate-in fade-in duration-200">
        {/* Header */}
        <div className="flex flex-col items-center text-center mb-5">
          <div className="flex items-center justify-center w-12 h-12 rounded-xl ptb-icon-gold font-bold text-lg tracking-wider mb-3">
            PTB
          </div>
          <h1 className="text-xl font-bold tracking-tight text-ptb-text">PT-B Mídia</h1>
          <p className="text-xs text-ptb-text-secondary mt-0.5">
            {mode === 'reset'
              ? 'Recuperar ou definir senha de acesso'
              : 'Central de Arquivos e Mídias'}
          </p>
        </div>

        {/* Error message */}
        {errorMessage && (
          <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 text-xs">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="flex-1 leading-relaxed">{errorMessage}</span>
            </div>
          </div>
        )}

        {/* Success message */}
        {successMessage && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="flex-1 leading-relaxed">{successMessage}</span>
            </div>
          </div>
        )}

        {/* LOGIN FORM (Firebase Email + Password) */}
        {mode === 'login' ? (
          <form onSubmit={handleLoginSubmit} autoComplete="on" className="space-y-4 text-xs">
            <div>
              <label className="block text-ptb-text-mid font-medium mb-1.5">E-mail</label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ptb-text-muted" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu.email@gmail.com"
                  className="w-full pl-9 pr-3 py-2.5 bg-ptb-surface border border-ptb-border rounded-xl text-ptb-text placeholder:text-ptb-text-muted focus:outline-none focus:border-ptb-gold transition-colors"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-ptb-text-mid font-medium">Senha</label>
                <button
                  type="button"
                  onClick={() => {
                    setMode('reset');
                    setErrorMessage(null);
                    setSuccessMessage(null);
                  }}
                  className="text-[11px] text-ptb-gold-text hover:underline transition-colors cursor-pointer"
                >
                  Esqueci minha senha
                </button>
              </div>
              <div className="relative">
                <Key className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ptb-text-muted" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Digite sua senha"
                  className="w-full pl-9 pr-10 py-2.5 bg-ptb-surface border border-ptb-border rounded-xl text-ptb-text placeholder:text-ptb-text-muted focus:outline-none focus:border-ptb-gold transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-ptb-text-muted hover:text-ptb-text cursor-pointer"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 ptb-btn-gold font-bold rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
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
        ) : (
          <form onSubmit={handleResetSubmit} className="space-y-4 text-xs">
            <div>
              <label className="block text-ptb-text-mid font-medium mb-1.5">
                E-mail cadastrado
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ptb-text-muted" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu.email@gmail.com"
                  className="w-full pl-9 pr-3 py-2.5 bg-ptb-surface border border-ptb-border rounded-xl text-ptb-text placeholder:text-ptb-text-muted focus:outline-none focus:border-ptb-gold transition-colors"
                />
              </div>
              <p className="text-[10px] text-ptb-text-secondary mt-1.5 leading-relaxed">
                O Firebase enviará um link seguro para você criar ou redefinir sua senha.
              </p>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 ptb-btn-gold font-bold rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>Enviar link por e-mail</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMessage(null);
                setSuccessMessage(null);
              }}
              className="w-full py-2 text-ptb-text-secondary hover:text-ptb-text text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar para o login</span>
            </button>
          </form>
        )}

        {/* Public Church Page Access Link */}
        <div className="mt-6 pt-4 border-t border-ptb-border text-center">
          <button
            type="button"
            onClick={() => {
              window.location.hash = '#igreja';
            }}
            className="w-full py-2.5 px-3 rounded-xl bg-ptb-gold-soft hover:opacity-90 border border-ptb-gold-border text-ptb-gold-text text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <span>Visitar Site Público da Igreja</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <p className="text-[10px] text-ptb-text-secondary mt-1.5">
            Acesso livre para visitantes e membros (sem necessidade de login)
          </p>
        </div>
      </div>
    </div>
  );
};
