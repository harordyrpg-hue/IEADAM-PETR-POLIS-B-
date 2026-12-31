import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  ExternalLink,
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
import {
  CABINE_CHURCH_NAME,
  CABINE_VERSE_REF,
  CABINE_VERSE_TEXT,
  renderCabineViradaSamplePreview,
} from '../../utils/cabineViradaRenderer.js';

export const NatalPhotoAdminPanel: React.FC = () => {
  const { notify } = useApp();
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [samplePreview, setSamplePreview] = useState<string | null>(null);

  const publicLink = useMemo(() => buildPublicUrl('/?cabine=natal'), []);
  const onDevOrigin = useMemo(() => isRunningOnDevPreviewOrigin(), []);

  useEffect(() => {
    let active = true;
    void renderCabineViradaSamplePreview(540)
      .then((dataUrl) => {
        if (active && dataUrl) setSamplePreview(dataUrl);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleCopy = async () => {
    const ok = await copyTextSafely(publicLink);
    if (ok) {
      setCopied(true);
      notify('Link público da Cabine da Virada copiado!', 'success');
      window.setTimeout(() => setCopied(false), 2500);
    } else {
      notify(`Link: ${publicLink}`, 'info');
    }
  };

  const handleOpenQr = async () => {
    try {
      const url = await QRCode.toDataURL(publicLink, {
        width: 480,
        margin: 2,
        color: { dark: '#0f172a', light: '#ffffff' },
      });
      setQrDataUrl(url);
      setQrOpen(true);
    } catch {
      notify('Não foi possível gerar o QR Code.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-ptb-card border border-ptb-border rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-base sm:text-lg font-bold text-ptb-text flex items-center gap-2">
              <Camera className="w-5 h-5 text-ptb-gold-text" />
              <span>2027 Cabine da Virada · {CABINE_CHURCH_NAME}</span>
            </h2>
            <p className="text-xs text-ptb-text-secondary">
              Link público sem login: câmera frontal (contagem de 8s) ou envio do celular, formatos Quadro (2×2) e Fita, estúdio de ajustes e revelação Polaroid no próprio aparelho.
            </p>
          </div>
          <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium whitespace-nowrap">
            Aberto ao público
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 p-3 bg-ptb-bg border border-ptb-border rounded-xl">
          <div className="flex-1 min-w-0">
            <div className="text-[11px] font-medium text-ptb-text-muted">
              Link público para compartilhar
            </div>
            <div className="text-xs font-mono text-ptb-text-soft truncate">{publicLink}</div>
            {onDevOrigin && (
              <div className="text-[11px] text-ptb-gold-text/80 mt-0.5">
                O link copiado usa o endereço público compartilhado do aplicativo.
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={handleCopy}
              className="px-3 min-h-[38px] bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text border border-ptb-border-strong text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copied ? 'Copiado' : 'Copiar'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                navigateToPublicRoute('cabine-natal');
              }}
              className="px-3 min-h-[38px] bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Abrir Cabine</span>
            </button>

            <button
              type="button"
              onClick={handleOpenQr}
              className="px-3 min-h-[38px] bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text border border-ptb-border-strong text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <QrCode className="w-3.5 h-3.5 text-ptb-gold-text" />
              <span>QR Code</span>
            </button>
          </div>
        </div>
      </div>

      {/* Preview of the Polaroid Quadro 10x15 frame */}
      <div className="bg-ptb-card border border-ptb-border rounded-2xl p-4 sm:p-5 space-y-4">
        <h3 className="text-sm font-bold text-ptb-text">
          Visual Polaroid (Quadro 10×15 cm e Fita)
        </h3>

        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
          <div className="w-full max-w-[240px] rounded-xl overflow-hidden border border-ptb-border bg-white shadow-sm shrink-0">
            {samplePreview ? (
              <img
                src={samplePreview}
                alt="Prévia da moldura Polaroid 2027 Cabine da Virada"
                className="w-full h-auto block"
              />
            ) : (
              <div className="aspect-[2/3] bg-[#FCF8F0] flex items-center justify-center text-xs text-ptb-text-secondary">
                Carregando prévia...
              </div>
            )}
          </div>

          <div className="space-y-2 text-xs text-ptb-text-secondary max-w-md leading-relaxed">
            <p className="text-sm font-semibold text-ptb-text">
              2027 · Até aqui {CABINE_VERSE_TEXT}
            </p>
            <p>
              {CABINE_VERSE_REF} · {CABINE_CHURCH_NAME}
            </p>
            <p>
              Processamento 100% no aparelho (sem envio ao servidor). O Quadro imprime em 10×15 cm e a Fita gera duas cópias lado a lado em 10×15 cm com guia pontilhada para corte.
            </p>
          </div>
        </div>
      </div>

      {qrOpen && qrDataUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setQrOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-ptb-card border border-ptb-border-strong rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b border-ptb-border">
              <h3 className="font-bold text-ptb-text text-sm flex items-center gap-2">
                <QrCode className="w-4 h-4 text-ptb-gold-text" />
                <span>QR Code — 2027 Cabine da Virada</span>
              </h3>
              <button
                type="button"
                onClick={() => setQrOpen(false)}
                aria-label="Fechar"
                className="text-ptb-text-secondary hover:text-ptb-text-soft p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 text-center space-y-4">
              <div className="p-3 bg-white rounded-2xl inline-block">
                <img
                  src={qrDataUrl}
                  alt="QR Code 2027 Cabine da Virada"
                  className="w-56 h-56 object-contain"
                />
              </div>
              <p className="text-xs text-ptb-text-secondary">
                Aponte a câmera para abrir a 2027 Cabine da Virada da {CABINE_CHURCH_NAME}.
              </p>
              <button
                type="button"
                onClick={handleCopy}
                className="w-full min-h-[42px] bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold text-xs rounded-xl cursor-pointer"
              >
                Copiar Link Público
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
