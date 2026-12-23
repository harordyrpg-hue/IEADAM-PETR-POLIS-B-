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
} from '../../utils/publicUrl.js';
import {
  DEFAULT_NATAL_TRANSFORM,
  NATAL_DESIGNS,
  NatalPhotoDesignId,
  renderNatalPhotoHighRes,
} from '../../utils/natalPhotoRenderer.js';
import natalSampleFamily from '../../assets/images/natal_sample_family_1798041124732.jpg';

export const NatalPhotoAdminPanel: React.FC = () => {
  const { notify } = useApp();
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [previews, setPreviews] = useState<Partial<Record<NatalPhotoDesignId, string>>>({});

  const publicLink = useMemo(() => buildPublicUrl('/?cabine=natal'), []);
  const onDevOrigin = useMemo(() => isRunningOnDevPreviewOrigin(), []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [noite, manjedoura, feliz] = await Promise.all([
          renderNatalPhotoHighRes(natalSampleFamily, 'noite_santa', DEFAULT_NATAL_TRANSFORM, 720),
          renderNatalPhotoHighRes(
            natalSampleFamily,
            'manjedoura_dourada',
            DEFAULT_NATAL_TRANSFORM,
            720
          ),
          renderNatalPhotoHighRes(natalSampleFamily, 'feliz_natal', DEFAULT_NATAL_TRANSFORM, 720),
        ]);
        if (active) {
          setPreviews({
            noite_santa: noite,
            manjedoura_dourada: manjedoura,
            feliz_natal: feliz,
          });
        }
      } catch {}
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleCopy = async () => {
    const ok = await copyTextSafely(publicLink);
    if (ok) {
      setCopied(true);
      notify('Link público da Cabine de Natal copiado!', 'success');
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
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-base sm:text-lg font-bold text-neutral-100 flex items-center gap-2">
              <Camera className="w-5 h-5 text-amber-400" />
              <span>Cabine de Fotos · Natal IEADAM Petrópolis B 2026</span>
            </h2>
            <p className="text-xs text-neutral-400">
              Link público com 3 modelos de Polaroid (Post e Story/Status) e editor completo para cortar, mover, girar e ajustar a foto.
            </p>
          </div>
          <span className="text-xs text-emerald-400 font-medium whitespace-nowrap">
            Aberto ao público
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 p-3 bg-neutral-950 border border-neutral-800 rounded-xl">
          <div className="flex-1 min-w-0">
            <div className="text-[11px] font-medium text-neutral-500">
              Link público para compartilhar
            </div>
            <div className="text-xs font-mono text-neutral-200 truncate">{publicLink}</div>
            {onDevOrigin && (
              <div className="text-[11px] text-amber-300/80 mt-0.5">
                O link copiado usa o endereço público compartilhado do aplicativo.
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={handleCopy}
              className="px-3 min-h-[38px] bg-neutral-800 hover:bg-neutral-700 text-neutral-100 border border-neutral-700 text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copied ? 'Copiado' : 'Copiar'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                window.location.hash = '#cabine-natal';
              }}
              className="px-3 min-h-[38px] bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Abrir Cabine</span>
            </button>

            <button
              type="button"
              onClick={handleOpenQr}
              className="px-3 min-h-[38px] bg-neutral-800 hover:bg-neutral-700 text-neutral-100 border border-neutral-700 text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <QrCode className="w-3.5 h-3.5 text-amber-400" />
              <span>QR Code</span>
            </button>
          </div>
        </div>
      </div>

      {/* Preview of the 2 Polaroid Models */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <h3 className="text-sm font-bold text-neutral-100">
          Modelos de Polaroid disponíveis na cabine
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-4xl">
          {(['noite_santa', 'manjedoura_dourada', 'feliz_natal'] as NatalPhotoDesignId[]).map(
            (id) => {
            const meta = NATAL_DESIGNS[id];
            return (
              <div
                key={id}
                className="bg-neutral-950 border border-neutral-800 rounded-2xl overflow-hidden flex flex-col"
              >
                <div className="aspect-[4/5] bg-neutral-900 flex items-center justify-center overflow-hidden">
                  {previews[id] ? (
                    <img
                      src={previews[id]}
                      alt={`Modelo ${meta.name}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <img
                      src={meta.bgSrc}
                      alt={`Fundo ${meta.name}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover opacity-70"
                    />
                  )}
                </div>
                <div className="p-3 space-y-0.5">
                  <div className="text-sm font-bold text-neutral-100">{meta.name}</div>
                  <div className="text-xs text-neutral-400">
                    {meta.subtitle} · {meta.reference}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {qrOpen && qrDataUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setQrOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-neutral-900 border border-neutral-700 rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b border-neutral-800">
              <h3 className="font-bold text-neutral-100 text-sm flex items-center gap-2">
                <QrCode className="w-4 h-4 text-amber-400" />
                <span>QR Code — Cabine de Natal</span>
              </h3>
              <button
                type="button"
                onClick={() => setQrOpen(false)}
                aria-label="Fechar"
                className="text-neutral-400 hover:text-neutral-200 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 text-center space-y-4">
              <div className="p-3 bg-white rounded-2xl inline-block">
                <img
                  src={qrDataUrl}
                  alt="QR Code Cabine de Fotos Natal"
                  className="w-56 h-56 object-contain"
                />
              </div>
              <p className="text-xs text-neutral-400">
                Aponte a câmera para abrir a cabine de fotos do Natal IEADAM Petrópolis B 2026.
              </p>
              <button
                type="button"
                onClick={handleCopy}
                className="w-full min-h-[42px] bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold text-xs rounded-xl cursor-pointer"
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
