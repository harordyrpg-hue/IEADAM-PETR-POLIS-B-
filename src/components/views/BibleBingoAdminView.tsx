import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Dices,
  Download,
  ExternalLink,
  LayoutGrid,
  QrCode,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useApp } from '../../context/AppContext.js';
import {
  buildPublicUrl,
  copyTextSafely,
  isRunningOnDevPreviewOrigin,
  navigateToPublicRoute,
} from '../../utils/publicUrl.js';

export const BibleBingoAdminView: React.FC = () => {
  const { notify } = useApp();
  const [copiedKey, setCopiedKey] = useState<'cartelas' | 'sorteio' | 'hub' | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);

  const hubLink = useMemo(() => buildPublicUrl('/?bingo=1'), []);
  const sorteioLink = useMemo(() => buildPublicUrl('/?bingo=sorteio'), []);
  const cartelasLink = useMemo(() => buildPublicUrl('/?bingo=cartelas'), []);
  const onDevOrigin = useMemo(() => isRunningOnDevPreviewOrigin(), []);

  const handleCopy = async (key: 'cartelas' | 'sorteio' | 'hub', url: string, label: string) => {
    const ok = await copyTextSafely(url);
    if (ok) {
      setCopiedKey(key);
      notify(`${label} copiado!`, 'success');
      window.setTimeout(() => setCopiedKey(null), 2500);
    } else {
      notify(`Link: ${url}`, 'info');
    }
  };

  const handleOpenQr = async () => {
    try {
      const url = await QRCode.toDataURL(cartelasLink, {
        width: 520,
        margin: 2,
        color: { dark: '#2d1157', light: '#ffffff' },
      });
      setQrDataUrl(url);
      setQrOpen(true);
    } catch {
      notify('Não foi possível gerar o QR Code das cartelas.', 'error');
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex items-center gap-3 pb-4 border-b border-ptb-border">
        <div className="w-10 h-10 rounded-xl bg-ptb-gold-soft border border-ptb-gold-border text-ptb-gold-text flex items-center justify-center shrink-0">
          <Dices className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-ptb-text">Bingo Bíblico</h1>
          <p className="text-xs text-ptb-text-secondary mt-0.5">
            Links públicos sem login para o sorteio no telão e as cartelas dos participantes.
          </p>
        </div>
      </div>

      {/* Main actions card */}
      <div className="bg-ptb-card border border-ptb-border rounded-2xl p-4 sm:p-5 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-base sm:text-lg font-bold text-ptb-text flex items-center gap-2">
              <LayoutGrid className="w-5 h-5 text-ptb-gold-text" />
              <span>Ações rápidas</span>
            </h2>
            <p className="text-xs text-ptb-text-secondary">
              66 livros da Bíblia evangélica, sem repetir no sorteio, com conferência pelo código da cartela.
            </p>
          </div>
          <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium whitespace-nowrap">
            Público · Sem login
          </span>
        </div>

        {/* Requested primary buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => navigateToPublicRoute('bingo-sorteio')}
            className="min-h-[48px] px-4 py-3 rounded-xl bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            <span>Abrir sorteio</span>
          </button>

          <button
            type="button"
            onClick={() => handleCopy('cartelas', cartelasLink, 'Link das cartelas')}
            className="min-h-[48px] px-4 py-3 rounded-xl bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text border border-ptb-border-strong text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            {copiedKey === 'cartelas' ? (
              <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            ) : (
              <Copy className="w-4 h-4 shrink-0" />
            )}
            <span>
              {copiedKey === 'cartelas' ? 'Link copiado' : 'Copiar link das cartelas'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleOpenQr}
            className="min-h-[48px] px-4 py-3 rounded-xl bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text border border-ptb-border-strong text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <QrCode className="w-4 h-4 text-ptb-gold-text shrink-0" />
            <span>QR Code das cartelas</span>
          </button>
        </div>

        {onDevOrigin && (
          <p className="text-[11px] text-ptb-gold-text/80">
            Os links copiados usam o endereço público compartilhado do aplicativo.
          </p>
        )}
      </div>

      {/* Individual links overview */}
      <div className="bg-ptb-card border border-ptb-border rounded-2xl p-4 sm:p-5 space-y-3">
        <h3 className="text-sm font-bold text-ptb-text">Todos os links públicos</h3>

        <div className="space-y-2.5">
          {/* Hub */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 p-3 bg-ptb-bg border border-ptb-border rounded-xl">
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold text-ptb-text">
                Tela inicial (Sorteio / Jogar como participante)
              </div>
              <div className="text-[11px] font-mono text-ptb-text-secondary truncate">{hubLink}</div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleCopy('hub', hubLink, 'Link da tela inicial')}
                className="px-3 min-h-[36px] rounded-xl bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text border border-ptb-border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedKey === 'hub' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'hub' ? 'Copiado' : 'Copiar'}</span>
              </button>
              <button
                type="button"
                onClick={() => navigateToPublicRoute('bingo')}
                className="px-3 min-h-[36px] rounded-xl bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text border border-ptb-border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Abrir</span>
              </button>
            </div>
          </div>

          {/* Sorteio */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 p-3 bg-ptb-bg border border-ptb-border rounded-xl">
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold text-ptb-text">Sorteio (Dirigente e telão)</div>
              <div className="text-[11px] font-mono text-ptb-text-secondary truncate">
                {sorteioLink}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleCopy('sorteio', sorteioLink, 'Link do sorteio')}
                className="px-3 min-h-[36px] rounded-xl bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text border border-ptb-border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedKey === 'sorteio' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'sorteio' ? 'Copiado' : 'Copiar'}</span>
              </button>
              <button
                type="button"
                onClick={() => navigateToPublicRoute('bingo-sorteio')}
                className="px-3 min-h-[36px] rounded-xl bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text border border-ptb-border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Abrir</span>
              </button>
            </div>
          </div>

          {/* Cartelas */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 p-3 bg-ptb-bg border border-ptb-border rounded-xl">
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold text-ptb-text">Cartelas (Participantes)</div>
              <div className="text-[11px] font-mono text-ptb-text-secondary truncate">
                {cartelasLink}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleCopy('cartelas', cartelasLink, 'Link das cartelas')}
                className="px-3 min-h-[36px] rounded-xl bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text border border-ptb-border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedKey === 'cartelas' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'cartelas' ? 'Copiado' : 'Copiar'}</span>
              </button>
              <button
                type="button"
                onClick={() => navigateToPublicRoute('bingo-cartelas')}
                className="px-3 min-h-[36px] rounded-xl bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text border border-ptb-border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Abrir</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* QR Code modal */}
      {qrOpen && qrDataUrl && (
        <div
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setQrOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="bingo-qr-title"
        >
          <div
            className="w-full max-w-sm bg-ptb-card border border-ptb-border rounded-3xl p-5 space-y-4 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 id="bingo-qr-title" className="text-base font-bold text-ptb-text">
                QR Code das Cartelas
              </h3>
              <button
                type="button"
                onClick={() => setQrOpen(false)}
                aria-label="Fechar QR Code"
                className="p-1.5 rounded-lg text-ptb-text-secondary hover:text-ptb-text hover:bg-ptb-surface cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-white rounded-2xl p-4 inline-flex items-center justify-center border border-ptb-border">
              <img
                src={qrDataUrl}
                alt="QR Code para abrir as cartelas do Bingo Bíblico"
                className="w-56 h-56 object-contain"
              />
            </div>

            <p className="text-xs text-ptb-text-secondary">
              Os participantes podem apontar a câmera do celular para abrir sua cartela sem login.
            </p>

            <div className="flex items-center gap-2">
              <a
                href={qrDataUrl}
                download="qrcode-cartelas-bingo-biblico.png"
                className="flex-1 min-h-[42px] rounded-xl bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span>Baixar PNG</span>
              </a>
              <button
                type="button"
                onClick={() => handleCopy('cartelas', cartelasLink, 'Link das cartelas')}
                className="flex-1 min-h-[42px] rounded-xl bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text border border-ptb-border-strong text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-4 h-4" />
                <span>Copiar link</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
