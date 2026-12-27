import React, { useState, useRef, useEffect } from 'react';
import { Search, Menu, X, Tv, Square, AlertTriangle, Sun, Moon } from 'lucide-react';
import { useApp } from '../../context/AppContext.js';
import { getDefaultTabForUser, isSecretariaRole } from '../../utils/accessControl.js';

export const Header: React.FC = () => {
  const {
    searchQuery,
    setSearchQuery,
    mobileMenuOpen,
    setMobileMenuOpen,
    isTransmitting,
    toggleTransmission,
    user,
    setActiveTab,
    firestoreQuotaExceeded,
    quotaAlertMessage,
    theme,
    toggleTheme,
    activeTab,
  } = useApp();

  const [avatarError, setAvatarError] = useState(false);
  const [quotaPopoverOpen, setQuotaPopoverOpen] = useState(false);
  const quotaPopoverRef = useRef<HTMLDivElement | null>(null);
  const isSecretaria = isSecretariaRole(user?.role);

  useEffect(() => {
    if (!quotaPopoverOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (quotaPopoverRef.current && !quotaPopoverRef.current.contains(e.target as Node)) {
        setQuotaPopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [quotaPopoverOpen]);

  const initials = (user?.name || 'PT')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  const hideOnMobileHome = activeTab === 'dashboard' && !isSecretaria;

  return (
    <header
      className={`${
        hideOnMobileHome ? 'hidden md:flex' : 'flex'
      } sticky top-0 z-30 items-center justify-between gap-2 h-16 px-3 sm:px-4 md:px-6 bg-ptb-card/95 backdrop-blur-md border-b border-ptb-border text-ptb-text transition-colors`}
    >
      {/* Left: Menu Toggle & Brand */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="p-2 -ml-1 min-w-[40px] min-h-[40px] flex items-center justify-center text-ptb-text-mid hover:text-ptb-text rounded-xl hover:bg-ptb-surface transition-colors cursor-pointer md:hidden"
          aria-label="Abrir menu lateral"
          title="Menu"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab(getDefaultTabForUser(user))}
          className="flex items-center gap-2 cursor-pointer text-left"
          title="Ir para a tela inicial"
        >
          <div className="flex items-center justify-center w-8 h-8 rounded-lg ptb-icon-gold font-bold text-xs tracking-wider shrink-0">
            PTB
          </div>
          <span className="hidden sm:inline text-sm font-semibold tracking-tight text-ptb-text whitespace-nowrap">
            PT-B Mídia
          </span>
        </button>
      </div>

      {/* Center: Global Search (only for media workspace roles) */}
      {!isSecretaria ? (
        <div className="flex-1 min-w-0 max-w-md mx-1 sm:mx-4">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ptb-text-secondary pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Pesquisar arquivos, eventos..."
              className="w-full h-10 pl-9 pr-8 text-xs sm:text-sm bg-ptb-surface border border-ptb-border rounded-xl text-ptb-text placeholder:text-ptb-text-muted focus:outline-none focus:border-ptb-gold focus:ring-1 focus:ring-ptb-gold/30 transition-colors truncate"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpar pesquisa"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-ptb-text-secondary hover:text-ptb-text cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1" />
      )}

      {/* Right: Actions */}
      <div className="flex items-center gap-2 shrink-0">
        {firestoreQuotaExceeded && (
          <div ref={quotaPopoverRef} className="relative">
            <button
              type="button"
              onClick={() => setQuotaPopoverOpen((prev) => !prev)}
              aria-label="Aviso de cota do Firestore"
              title="Aviso de armazenamento"
              className="w-9 h-9 rounded-xl flex items-center justify-center text-ptb-gold-text hover:bg-ptb-surface transition-colors cursor-pointer"
            >
              <AlertTriangle className="w-4 h-4" />
            </button>
            {quotaPopoverOpen && (
              <div
                role="status"
                className="absolute right-0 mt-2 w-72 p-3 rounded-2xl bg-ptb-card border border-ptb-gold-border shadow-xl text-xs text-ptb-text z-50"
              >
                <p className="leading-relaxed">
                  {quotaAlertMessage}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Visible Theme Switcher (Sun / Moon) */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
          title={theme === 'dark' ? 'Mudar para modo claro' : 'Mudar para modo escuro'}
          className="w-9 h-9 rounded-xl flex items-center justify-center bg-ptb-surface hover:bg-ptb-surface-hover border border-ptb-border text-ptb-gold-text transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ptb-gold"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        {/* Mobile Profile Avatar */}
        {isSecretaria ? (
          <div className="md:hidden w-9 h-9 rounded-full ring-1 ring-ptb-gold-border overflow-hidden bg-ptb-surface flex items-center justify-center shrink-0">
            {user?.avatar && !avatarError ? (
              <img
                src={user.avatar}
                alt={user?.name || 'Perfil'}
                onError={() => setAvatarError(true)}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-xs font-bold text-ptb-gold-text">{initials}</span>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className="md:hidden w-9 h-9 rounded-full ring-1 ring-ptb-gold-border hover:ring-ptb-gold overflow-hidden bg-ptb-surface flex items-center justify-center transition-all cursor-pointer shrink-0"
            title="Meu perfil"
            aria-label="Abrir perfil"
          >
            {user?.avatar && !avatarError ? (
              <img
                src={user.avatar}
                alt={user?.name || 'Perfil'}
                onError={() => setAvatarError(true)}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-xs font-bold text-ptb-gold-text">{initials}</span>
            )}
          </button>
        )}

        {/* Desktop Screen transmission */}
        {!isSecretaria && (
          <button
            type="button"
            onClick={toggleTransmission}
            className={`hidden md:flex items-center gap-2 px-3.5 h-9 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              isTransmitting
                ? 'bg-rose-600 hover:bg-rose-500 text-white border border-rose-400/60'
                : 'bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text border border-ptb-border'
            }`}
            title={
              isTransmitting
                ? 'Parar transmissão para o telão'
                : 'Transmitir tela para o telão/projetor'
            }
          >
            {isTransmitting ? (
              <>
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Parar transmissão</span>
              </>
            ) : (
              <>
                <Tv className="w-4 h-4 text-ptb-gold-text" />
                <span>Transmitir tela</span>
              </>
            )}
          </button>
        )}
      </div>
    </header>
  );
};
