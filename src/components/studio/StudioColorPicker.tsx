import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check } from 'lucide-react';
import type { AlbumColorValue, AlbumStudioConfig } from '../../types.js';
import {
  analyzeStudioContrast,
  getReadableOnColor,
  hsvToHex,
  hexToRgb,
  normalizeHexColor,
  rgbToHsv,
} from '../../utils/albumStudioPresets.js';

export type ColorTargetKey = 'background' | 'buttonColor' | 'textColor';

interface StudioColorPickerProps {
  studio: AlbumStudioConfig;
  onChangeStudio: (updater: (prev: AlbumStudioConfig) => AlbumStudioConfig) => void;
}

const TARGET_TABS: { id: ColorTargetKey; label: string }[] = [
  { id: 'background', label: 'Fundo' },
  { id: 'buttonColor', label: 'Botões' },
  { id: 'textColor', label: 'Texto' },
];

export const StudioColorPicker: React.FC<StudioColorPickerProps> = ({
  studio,
  onChangeStudio,
}) => {
  const [target, setTarget] = useState<ColorTargetKey>('background');
  const [activeStop, setActiveStop] = useState<'primary' | 'secondary'>('primary');

  const currentColorObj: AlbumColorValue = studio[target];
  const editingStop: 'primary' | 'secondary' =
    currentColorObj.mode === 'gradient' ? activeStop : 'primary';

  const currentHex = normalizeHexColor(
    editingStop === 'secondary'
      ? currentColorObj.secondary || currentColorObj.primary
      : currentColorObj.primary,
    '#3A2A6B'
  );

  const [hexInput, setHexInput] = useState(currentHex);
  const initialRgb = hexToRgb(currentHex);
  const initialHsv = rgbToHsv(initialRgb.r, initialRgb.g, initialRgb.b);
  const [hue, setHue] = useState(initialHsv.h);
  const [sat, setSat] = useState(initialHsv.s);
  const [val, setVal] = useState(initialHsv.v);

  // Sync local HSV/hex when switching target tabs or stop or template reset
  useEffect(() => {
    setHexInput(currentHex);
    const rgb = hexToRgb(currentHex);
    const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
    setHue((prevHue) => (hsv.s === 0 ? prevHue : hsv.h));
    setSat(hsv.s);
    setVal(hsv.v);
  }, [currentHex, target, editingStop]);

  const svBoxRef = useRef<HTMLDivElement | null>(null);
  const hueBarRef = useRef<HTMLDivElement | null>(null);

  const commitColorHex = useCallback(
    (nextHex: string) => {
      const normalized = normalizeHexColor(nextHex, currentHex);
      onChangeStudio((prev) => {
        const cur = prev[target];
        const nextValue: AlbumColorValue =
          cur.mode === 'gradient' && editingStop === 'secondary'
            ? { ...cur, secondary: normalized }
            : {
                ...cur,
                primary: normalized,
                ...(cur.mode === 'gradient' && !cur.secondary ? { secondary: normalized } : {}),
              };
        return {
          ...prev,
          [target]: nextValue,
        };
      });
    },
    [currentHex, editingStop, onChangeStudio, target]
  );

  const handleSvPointer = useCallback(
    (clientX: number, clientY: number) => {
      const el = svBoxRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nextS = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const nextV = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
      setSat(nextS);
      setVal(nextV);
      const nextHex = hsvToHex(hue, nextS, nextV);
      setHexInput(nextHex);
      commitColorHex(nextHex);
    },
    [commitColorHex, hue]
  );

  const handleHuePointer = useCallback(
    (clientX: number) => {
      const el = hueBarRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const nextH = Math.round(ratio * 359);
      setHue(nextH);
      const nextHex = hsvToHex(nextH, sat, val);
      setHexInput(nextHex);
      commitColorHex(nextHex);
    },
    [commitColorHex, sat, val]
  );

  const setColorMode = (mode: 'solid' | 'gradient') => {
    onChangeStudio((prev) => {
      const cur = prev[target];
      if (mode === 'solid') {
        setActiveStop('primary');
        return {
          ...prev,
          [target]: {
            mode: 'solid',
            primary: cur.primary,
            secondary: cur.secondary || cur.primary,
          },
        };
      }
      return {
        ...prev,
        [target]: {
          mode: 'gradient',
          primary: cur.primary,
          secondary: cur.secondary && cur.secondary !== cur.primary ? cur.secondary : '#1E1B3A',
        },
      };
    });
  };

  const handleHexInputChange = (raw: string) => {
    const cleaned = raw.toUpperCase().replace(/[^#0-9A-F]/g, '').slice(0, 7);
    setHexInput(cleaned);
    if (/^#[0-9A-F]{6}$/.test(cleaned)) {
      const rgb = hexToRgb(cleaned);
      const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
      setHue(hsv.h);
      setSat(hsv.s);
      setVal(hsv.v);
      commitColorHex(cleaned);
    }
  };

  const contrastReport = analyzeStudioContrast(studio);
  const pureHueHex = hsvToHex(hue, 1, 1);

  return (
    <div className="space-y-3.5">
      {/* Target selector: Fundo / Botões / Texto */}
      <div className="grid grid-cols-3 gap-2">
        {TARGET_TABS.map((t) => {
          const active = target === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTarget(t.id);
                setActiveStop('primary');
              }}
              className={`min-h-[40px] rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                active
                  ? 'border-ptb-gold bg-ptb-gold-soft text-ptb-gold-text'
                  : 'border-ptb-border bg-ptb-card text-ptb-text-secondary hover:text-ptb-text'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Mode selector: Cor única / Gradiente */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setColorMode('solid')}
          className={`min-h-[38px] rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
            currentColorObj.mode === 'solid'
              ? 'border-ptb-gold bg-ptb-gold-soft text-ptb-gold-text'
              : 'border-ptb-border bg-ptb-card text-ptb-text-secondary hover:text-ptb-text'
          }`}
        >
          Cor única
        </button>
        <button
          type="button"
          onClick={() => setColorMode('gradient')}
          className={`min-h-[38px] rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
            currentColorObj.mode === 'gradient'
              ? 'border-ptb-gold bg-ptb-gold-soft text-ptb-gold-text'
              : 'border-ptb-border bg-ptb-card text-ptb-text-secondary hover:text-ptb-text'
          }`}
        >
          Gradiente
        </button>
      </div>

      {currentColorObj.mode === 'gradient' && (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setActiveStop('primary')}
            className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
              activeStop === 'primary'
                ? 'border-ptb-gold bg-ptb-surface text-ptb-text'
                : 'border-ptb-border bg-ptb-card text-ptb-text-secondary'
            }`}
          >
            <span
              className="w-4 h-4 rounded-full border border-white/25 shrink-0"
              style={{ backgroundColor: currentColorObj.primary }}
            />
            <span>Cor 1</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveStop('secondary')}
            className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
              activeStop === 'secondary'
                ? 'border-ptb-gold bg-ptb-surface text-ptb-text'
                : 'border-ptb-border bg-ptb-card text-ptb-text-secondary'
            }`}
          >
            <span
              className="w-4 h-4 rounded-full border border-white/25 shrink-0"
              style={{ backgroundColor: currentColorObj.secondary || currentColorObj.primary }}
            />
            <span>Cor 2</span>
          </button>
        </div>
      )}

      {/* Drag 2D SV Picker */}
      <div
        ref={svBoxRef}
        role="slider"
        aria-label="Seletor visual de cor"
        tabIndex={0}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          handleSvPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 0 && e.pointerType === 'mouse') return;
          if (e.currentTarget.hasPointerCapture(e.pointerId) || e.buttons > 0) {
            handleSvPointer(e.clientX, e.clientY);
          }
        }}
        className="relative w-full h-40 rounded-2xl overflow-hidden border border-ptb-border cursor-crosshair select-none touch-none"
        style={{ backgroundColor: pureHueHex }}
      >
        <div
          className="absolute inset-0"
          style={{ background: 'linear-gradient(90deg, #FFFFFF 0%, rgba(255,255,255,0) 100%)' }}
        />
        <div
          className="absolute inset-0"
          style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0) 0%, #000000 100%)' }}
        />
        <span
          className="absolute w-4 h-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgba(0,0,0,0.65)] pointer-events-none"
          style={{
            left: `${Math.round(sat * 100)}%`,
            top: `${Math.round((1 - val) * 100)}%`,
            backgroundColor: currentHex,
          }}
        />
      </div>

      {/* Drag Hue Spectrum Bar */}
      <div
        ref={hueBarRef}
        role="slider"
        aria-label="Seletor de matiz"
        aria-valuemin={0}
        aria-valuemax={359}
        aria-valuenow={hue}
        tabIndex={0}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          handleHuePointer(e.clientX);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 0 && e.pointerType === 'mouse') return;
          if (e.currentTarget.hasPointerCapture(e.pointerId) || e.buttons > 0) {
            handleHuePointer(e.clientX);
          }
        }}
        className="relative w-full h-3.5 rounded-full border border-ptb-border cursor-pointer select-none touch-none"
        style={{
          background:
            'linear-gradient(90deg, #FF0000 0%, #FFFF00 17%, #00FF00 33%, #00FFFF 50%, #0000FF 67%, #FF00FF 83%, #FF0000 100%)',
        }}
      >
        <span
          className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-white border-2 border-black/70 shadow pointer-events-none"
          style={{ left: `${(hue / 359) * 100}%` }}
        />
      </div>

      {/* Hex Code Field */}
      <div className="flex items-center gap-3 px-4 py-2.5 rounded-xl border border-ptb-border bg-ptb-card">
        <span
          className="w-6 h-6 rounded-lg border border-ptb-border shrink-0"
          style={{ background: currentHex }}
        />
        <span className="text-xs text-ptb-text-secondary font-medium shrink-0">Código</span>
        <input
          type="text"
          value={hexInput}
          onChange={(e) => handleHexInputChange(e.target.value)}
          placeholder="#3A2A6B"
          aria-label="Código hexadecimal da cor"
          className="flex-1 min-w-0 bg-transparent text-sm font-mono font-bold text-ptb-text focus:outline-none uppercase"
        />
      </div>

      {/* Illegibility / Contrast Warning */}
      {contrastReport.isIllegible && contrastReport.message ? (
        <div
          role="alert"
          className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                Texto pode ficar ilegível
              </p>
              <p className="text-[11px] text-amber-800/90 dark:text-amber-200/90 leading-snug mt-0.5">
                {contrastReport.message}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              onChangeStudio((prev) => ({
                ...prev,
                textColor: {
                  mode: 'solid',
                  primary: getReadableOnColor(prev.background.primary),
                  secondary: prev.textColor.secondary,
                },
              }))
            }
            className="px-2.5 py-1.5 rounded-lg bg-amber-500 text-black text-[11px] font-bold shrink-0 cursor-pointer hover:bg-amber-400 transition-colors"
          >
            Ajustar texto
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2 text-[11px] text-emerald-700 dark:text-emerald-400 px-1">
          <Check className="w-3.5 h-3.5 shrink-0" />
          <span>Contraste legível entre fundo e texto.</span>
        </div>
      )}
    </div>
  );
};
