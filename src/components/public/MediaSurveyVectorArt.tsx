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
      <linearGradient id="camBodyV2" x1="8" y1="10" x2="56" y2="48" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#1E293B" />
        <stop offset="100%" stopColor="#0F172A" />
      </linearGradient>
      <linearGradient id="camLensV2" x1="22" y1="18" x2="42" y2="38" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#38BDF8" />
        <stop offset="50%" stopColor="#6366F1" />
        <stop offset="100%" stopColor="#312E81" />
      </linearGradient>
    </defs>
    <path
      d="M21 11L24.5 5.5C25.2 4.4 26.4 3.7 27.7 3.7H36.3C37.6 3.7 38.8 4.4 39.5 5.5L43 11H21Z"
      fill="#334155"
    />
    <rect x="11" y="7.5" width="7" height="3.5" rx="1.75" fill="#F59E0B" />
    <rect x="4" y="11" width="56" height="36" rx="9" fill="url(#camBodyV2)" />
    <rect x="6" y="13" width="52" height="32" rx="7.5" stroke="#475569" strokeWidth="1.2" />
    <rect x="8.5" y="17" width="5" height="24" rx="2.5" fill="#334155" />
    <circle cx="32" cy="29" r="13.5" fill="#020617" stroke="#94A3B8" strokeWidth="2.2" />
    <circle cx="32" cy="29" r="10.2" fill="#1E1B4B" stroke="#818CF8" strokeWidth="1.4" />
    <circle cx="32" cy="29" r="7.4" fill="url(#camLensV2)" />
    <circle cx="32" cy="29" r="3.2" fill="#0F172A" opacity="0.65" />
    <circle cx="28.6" cy="25.6" r="2.2" fill="#FFFFFF" opacity="0.85" />
    <circle cx="35.2" cy="32.2" r="1" fill="#BAE6FD" opacity="0.7" />
    <circle cx="51" cy="18.5" r="2.3" fill="#F43F5E" />
  </svg>
);

/**
 * Sleek Lens Aperture Emblem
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
      <linearGradient id="apertureGradV2" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#4F46E5" />
        <stop offset="55%" stopColor="#0284C7" />
        <stop offset="100%" stopColor="#F59E0B" />
      </linearGradient>
    </defs>
    <circle cx="24" cy="24" r="21" fill="#FFFFFF" stroke="url(#apertureGradV2)" strokeWidth="2.8" />
    <circle cx="24" cy="24" r="15.5" stroke="#CBD5E1" strokeWidth="1.2" strokeDasharray="3 3" />
    <path d="M24 9L29.5 19H18.5L24 9Z" fill="#4F46E5" opacity="0.85" />
    <path d="M37 16.5L29.5 26L25 18L37 16.5Z" fill="#0284C7" opacity="0.85" />
    <path d="M37 31.5L24.5 29L29 21L37 31.5Z" fill="#F59E0B" opacity="0.9" />
    <path d="M24 39L18.5 29H29.5L24 39Z" fill="#4F46E5" opacity="0.85" />
    <path d="M11 31.5L18.5 22L23 30L11 31.5Z" fill="#0EA5E9" opacity="0.85" />
    <path d="M11 16.5L23.5 19L19 27L11 16.5Z" fill="#F59E0B" opacity="0.9" />
    <circle cx="24" cy="24" r="5" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.8" />
  </svg>
);

/**
 * Cinema Clapperboard Vector Icon
 */
export const StudioClapperIcon: React.FC<VectorProps> = ({ className = 'w-10 h-10' }) => (
  <svg
    viewBox="0 0 52 52"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <g transform="rotate(-10 8 18)">
      <rect x="7" y="10" width="38" height="8" rx="2.2" fill="#1E293B" />
      <path d="M12 10L16 18H21L17 10H12Z" fill="#F59E0B" />
      <path d="M23 10L27 18H32L28 10H23Z" fill="#F59E0B" />
      <path d="M34 10L38 18H43L39 10H34Z" fill="#F59E0B" />
    </g>
    <rect x="7" y="20" width="38" height="24" rx="4" fill="#0F172A" />
    <rect x="9" y="22" width="34" height="20" rx="2.5" stroke="#475569" strokeWidth="1" />
    <path d="M22.5 26.8L32.5 32L22.5 37.2V26.8Z" fill="#38BDF8" />
  </svg>
);

/**
 * Creative Spark / Media Palette Vector Icon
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
 * Studio Microphone / Audio Wave Vector Icon
 */
export const StudioMicIcon: React.FC<VectorProps> = ({ className = 'w-9 h-9' }) => (
  <svg
    viewBox="0 0 44 44"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect x="16" y="6" width="12" height="20" rx="6" fill="#1E293B" stroke="#4F46E5" strokeWidth="2" />
    <line x1="19" y1="12" x2="25" y2="12" stroke="#38BDF8" strokeWidth="1.6" strokeLinecap="round" />
    <line x1="19" y1="16" x2="25" y2="16" stroke="#38BDF8" strokeWidth="1.6" strokeLinecap="round" />
    <path
      d="M11 21C11 27.1 15.9 32 22 32C28.1 32 33 27.1 33 21"
      stroke="#0F172A"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <line x1="22" y1="32" x2="22" y2="38" stroke="#0F172A" strokeWidth="2.4" strokeLinecap="round" />
    <line x1="16" y1="38" x2="28" y2="38" stroke="#F59E0B" strokeWidth="2.6" strokeLinecap="round" />
  </svg>
);

/**
 * Animated Studio Color & Filmstrip Divider (Mirrors Confra Fire's Pool Strip Divider, tailored to Media & Creativity)
 */
export const StudioAnimatedRibbon: React.FC<VectorProps> = ({ className = 'w-full h-6' }) => (
  <div
    className={`relative bg-gradient-to-r from-indigo-600 via-sky-500 to-amber-500 border-y-2 border-indigo-200 overflow-hidden flex items-center justify-around px-3 ${className}`}
    aria-hidden="true"
  >
    <div className="animate-studio-strip flex items-center justify-around w-full gap-3">
      <span className="w-8 h-1.5 rounded-full bg-white/85" />
      <span className="w-3 h-1.5 rounded-full bg-amber-200" />
      <span className="w-10 h-1.5 rounded-full bg-white/75" />
      <span className="w-4 h-1.5 rounded-full bg-sky-100" />
      <span className="w-8 h-1.5 rounded-full bg-white/85" />
      <span className="w-3 h-1.5 rounded-full bg-amber-200" />
      <span className="w-10 h-1.5 rounded-full bg-white/75 hidden sm:inline-block" />
    </div>
  </div>
);

/**
 * Bright Light Animated Backdrop with Floating Non-Pixel Media Vectors (Mirrors ConfraFirePixelBackdrop)
 */
export const MediaSurveyAnimatedBackdrop: React.FC = () => (
  <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" aria-hidden="true">
    {/* Soft ambient light studio glows */}
    <div className="absolute -top-24 -left-24 w-80 h-80 rounded-full bg-indigo-300/30 blur-3xl" />
    <div className="absolute top-1/3 -right-24 w-72 h-72 rounded-full bg-amber-300/30 blur-3xl" />
    <div className="absolute -bottom-24 left-1/3 w-80 h-80 rounded-full bg-sky-300/30 blur-3xl" />

    {/* Floating animated media icons on light backdrop */}
    <div className="hidden md:block absolute top-12 left-8 lg:left-16 animate-studio-float opacity-75">
      <StudioCameraIcon className="w-14 h-11" />
    </div>
    <div
      className="hidden md:block absolute top-20 right-10 lg:right-20 animate-studio-bob opacity-75"
      style={{ animationDelay: '0.5s' }}
    >
      <StudioApertureIcon className="w-12 h-12" />
    </div>
    <div
      className="hidden md:block absolute bottom-20 left-10 lg:left-20 animate-studio-bob opacity-70"
      style={{ animationDelay: '1.1s' }}
    >
      <StudioClapperIcon className="w-12 h-12" />
    </div>
    <div
      className="hidden md:block absolute bottom-16 right-10 lg:right-24 animate-studio-float opacity-75"
      style={{ animationDelay: '0.8s' }}
    >
      <StudioCreativeSparkIcon className="w-11 h-11" />
    </div>
    <div
      className="hidden xl:block absolute top-1/2 left-10 animate-studio-float opacity-55"
      style={{ animationDelay: '1.5s' }}
    >
      <StudioMicIcon className="w-10 h-10" />
    </div>
  </div>
);
