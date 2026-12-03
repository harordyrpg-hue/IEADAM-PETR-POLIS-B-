import React from 'react';

interface VectorProps {
  className?: string;
}

/**
 * Premium DSLR Camera Vector Icon (Smooth high-precision SVG, zero pixel art)
 */
export const StudioCameraIcon: React.FC<VectorProps> = ({ className = 'w-11 h-9' }) => (
  <svg
    viewBox="0 0 64 52"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="camBody" x1="8" y1="10" x2="56" y2="48" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#1E293B" />
        <stop offset="100%" stopColor="#0F172A" />
      </linearGradient>
      <linearGradient id="camLens" x1="22" y1="18" x2="42" y2="38" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#38BDF8" />
        <stop offset="50%" stopColor="#6366F1" />
        <stop offset="100%" stopColor="#312E81" />
      </linearGradient>
    </defs>
    {/* Top flash / prism */}
    <path
      d="M21 11L24.5 5.5C25.2 4.4 26.4 3.7 27.7 3.7H36.3C37.6 3.7 38.8 4.4 39.5 5.5L43 11H21Z"
      fill="#334155"
    />
    {/* Shutter button */}
    <rect x="11" y="7.5" width="7" height="3.5" rx="1.75" fill="#F59E0B" />
    {/* Camera Body */}
    <rect x="4" y="11" width="56" height="36" rx="9" fill="url(#camBody)" />
    <rect x="6" y="13" width="52" height="32" rx="7.5" stroke="#475569" strokeWidth="1.2" />
    {/* Grip accent */}
    <rect x="8.5" y="17" width="5" height="24" rx="2.5" fill="#334155" />
    {/* Lens Outer Ring */}
    <circle cx="32" cy="29" r="13.5" fill="#020617" stroke="#94A3B8" strokeWidth="2.2" />
    <circle cx="32" cy="29" r="10.2" fill="#1E1B4B" stroke="#818CF8" strokeWidth="1.4" />
    {/* Lens Glass */}
    <circle cx="32" cy="29" r="7.4" fill="url(#camLens)" />
    <circle cx="32" cy="29" r="3.2" fill="#0F172A" opacity="0.65" />
    {/* Optical Glare */}
    <circle cx="28.6" cy="25.6" r="2.2" fill="#FFFFFF" opacity="0.85" />
    <circle cx="35.2" cy="32.2" r="1" fill="#BAE6FD" opacity="0.7" />
    {/* Recording indicator LED */}
    <circle cx="51" cy="18.5" r="2.3" fill="#F43F5E" />
  </svg>
);

/**
 * Sleek Iris / Lens Aperture Emblem
 */
export const StudioApertureIcon: React.FC<VectorProps> = ({ className = 'w-10 h-10' }) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="apertureGrad" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#4F46E5" />
        <stop offset="55%" stopColor="#0284C7" />
        <stop offset="100%" stopColor="#F59E0B" />
      </linearGradient>
    </defs>
    <circle cx="24" cy="24" r="21" fill="#FFFFFF" stroke="url(#apertureGrad)" strokeWidth="2.8" />
    <circle cx="24" cy="24" r="15.5" stroke="#CBD5E1" strokeWidth="1.2" strokeDasharray="3 3" />
    <path
      d="M24 9L29.5 19H18.5L24 9Z"
      fill="#4F46E5"
      opacity="0.85"
    />
    <path
      d="M37 16.5L29.5 26L25 18L37 16.5Z"
      fill="#0284C7"
      opacity="0.85"
    />
    <path
      d="M37 31.5L24.5 29L29 21L37 31.5Z"
      fill="#F59E0B"
      opacity="0.9"
    />
    <path
      d="M24 39L18.5 29H29.5L24 39Z"
      fill="#4F46E5"
      opacity="0.85"
    />
    <path
      d="M11 31.5L18.5 22L23 30L11 31.5Z"
      fill="#0EA5E9"
      opacity="0.85"
    />
    <path
      d="M11 16.5L23.5 19L19 27L11 16.5Z"
      fill="#F59E0B"
      opacity="0.9"
    />
    <circle cx="24" cy="24" r="5" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.8" />
  </svg>
);

/**
 * Cinema Clapperboard / Production Icon
 */
export const StudioClapperIcon: React.FC<VectorProps> = ({ className = 'w-10 h-10' }) => (
  <svg
    viewBox="0 0 52 52"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Top Slate (tilted open slightly) */}
    <g transform="rotate(-10 8 18)">
      <rect x="7" y="10" width="38" height="8" rx="2.2" fill="#1E293B" />
      <path d="M12 10L16 18H21L17 10H12Z" fill="#F59E0B" />
      <path d="M23 10L27 18H32L28 10H23Z" fill="#F59E0B" />
      <path d="M34 10L38 18H43L39 10H34Z" fill="#F59E0B" />
    </g>
    {/* Lower Slate */}
    <rect x="7" y="20" width="38" height="24" rx="4" fill="#0F172A" />
    <rect x="9" y="22" width="34" height="20" rx="2.5" stroke="#475569" strokeWidth="1" />
    {/* Play Triangle */}
    <path d="M22.5 26.8L32.5 32L22.5 37.2V26.8Z" fill="#38BDF8" />
  </svg>
);

/**
 * Creative Spark / Pen & Lightbulb Media Icon
 */
export const StudioCreativeSparkIcon: React.FC<VectorProps> = ({ className = 'w-9 h-9' }) => (
  <svg
    viewBox="0 0 44 44"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect x="3" y="3" width="38" height="38" rx="12" fill="#FFFBEB" stroke="#F59E0B" strokeWidth="2" />
    <path
      d="M22 9L24.9 17.1L33 20L24.9 22.9L22 31L19.1 22.9L11 20L19.1 17.1L22 9Z"
      fill="#F59E0B"
    />
    <circle cx="31.5" cy="12.5" r="2" fill="#4F46E5" />
    <circle cx="12.5" cy="30.5" r="1.6" fill="#0284C7" />
  </svg>
);

/**
 * Sleek Studio Viewfinder & Color Calibration Strip Divider
 * (Replaces PixelPoolStrip with a modern photography/cinema studio strip)
 */
export const StudioViewfinderStrip: React.FC<VectorProps> = ({ className = 'w-full h-6' }) => (
  <div
    className={`relative flex items-center justify-between px-4 sm:px-6 bg-slate-900 border-y border-indigo-200/80 text-white select-none overflow-hidden ${className}`}
    aria-hidden="true"
  >
    <div className="flex items-center gap-2 text-[10px] font-mono-numbers tracking-widest uppercase text-slate-300">
      <span className="inline-block w-2 h-2 rounded-full bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.8)]" />
      <span className="font-semibold text-white">REC</span>
      <span className="text-slate-500">·</span>
      <span>MÍDIA &amp; CRIATIVIDADE</span>
    </div>

    {/* Subtle Studio Calibration Color Bars */}
    <div className="hidden sm:flex items-center gap-1" aria-hidden="true">
      <span className="w-5 h-1.5 rounded-full bg-indigo-400" />
      <span className="w-5 h-1.5 rounded-full bg-sky-400" />
      <span className="w-5 h-1.5 rounded-full bg-emerald-400" />
      <span className="w-5 h-1.5 rounded-full bg-amber-400" />
      <span className="w-5 h-1.5 rounded-full bg-rose-400" />
    </div>

    <div className="text-[10px] font-mono-numbers tracking-wider text-amber-300 font-semibold">
      ISO 100 · f/1.8
    </div>
  </div>
);

/**
 * Light Decorative Backdrop with Soft Creative Studio Elements (Zero Pixel Art)
 */
export const MediaSurveyBackdrop: React.FC = () => (
  <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" aria-hidden="true">
    {/* Soft ambient radial studio glows */}
    <div className="absolute -top-28 -left-28 w-96 h-96 rounded-full bg-indigo-200/45 blur-3xl" />
    <div className="absolute top-1/3 -right-24 w-80 h-80 rounded-full bg-amber-200/45 blur-3xl" />
    <div className="absolute -bottom-28 left-1/4 w-96 h-96 rounded-full bg-sky-200/45 blur-3xl" />

    {/* Subtle Floating Vector Motifs on Desktop */}
    <div className="hidden lg:block absolute top-14 left-12 opacity-25 -rotate-6">
      <StudioCameraIcon className="w-16 h-13" />
    </div>
    <div className="hidden lg:block absolute top-24 right-14 opacity-25 rotate-12">
      <StudioApertureIcon className="w-16 h-16" />
    </div>
    <div className="hidden lg:block absolute bottom-20 left-16 opacity-20 rotate-6">
      <StudioClapperIcon className="w-14 h-14" />
    </div>
    <div className="hidden lg:block absolute bottom-24 right-16 opacity-25 -rotate-12">
      <StudioCreativeSparkIcon className="w-14 h-14" />
    </div>
  </div>
);
