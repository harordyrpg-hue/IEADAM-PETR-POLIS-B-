import React from 'react';

interface VectorProps {
  className?: string;
}

/**
 * Cinema Stabilizer / Gimbal Rig Icon
 */
export const StudioGimbalRigIcon: React.FC<VectorProps> = ({ className = 'w-11 h-11' }) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Top Cinema Handle */}
    <path
      d="M16 12H32C33.1 12 34 12.9 34 14V16H30V15H18V19H15V13C15 12.4 15.4 12 16 12Z"
      fill="#334155"
    />
    {/* External Monitor */}
    <rect x="27" y="7" width="11" height="7" rx="1.5" fill="#0F172A" stroke="#6366F1" strokeWidth="1.4" />
    <rect x="29" y="9" width="7" height="3" rx="0.5" fill="#38BDF8" opacity="0.85" />
    {/* Mirrorless Camera on Rig */}
    <rect x="11" y="18" width="24" height="15" rx="4" fill="#0F172A" />
    <circle cx="22" cy="25.5" r="5.8" fill="#1E1B4B" stroke="#94A3B8" strokeWidth="1.8" />
    <circle cx="22" cy="25.5" r="3.2" fill="#38BDF8" />
    <circle cx="20.6" cy="24" r="1.1" fill="#FFFFFF" opacity="0.9" />
    {/* Stabilizer Gimbal Arm & Grip */}
    <path
      d="M35 23H38C39.7 23 41 24.3 41 26V32C41 33.7 39.7 35 38 35H24V43"
      stroke="#4F46E5"
      strokeWidth="2.8"
      strokeLinecap="round"
    />
    <rect x="21" y="37" width="6" height="8" rx="2.5" fill="#F59E0B" />
  </svg>
);

/**
 * Video Editing & Color Grading Timeline Icon
 */
export const StudioTimelineEditIcon: React.FC<VectorProps> = ({ className = 'w-11 h-11' }) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect x="4" y="8" width="40" height="27" rx="4.5" fill="#0F172A" stroke="#6366F1" strokeWidth="1.8" />
    {/* Preview Canvas */}
    <rect x="8" y="12" width="18" height="11" rx="2" fill="#1E293B" />
    <path d="M15 15L21 17.5L15 20V15Z" fill="#F59E0B" />
    {/* Color Grading Wheels */}
    <circle cx="33" cy="17.5" r="4.5" stroke="#38BDF8" strokeWidth="2" />
    <circle cx="33" cy="17.5" r="1.5" fill="#F59E0B" />
    {/* Timeline Tracks */}
    <rect x="8" y="26" width="14" height="2.6" rx="1.3" fill="#4F46E5" />
    <rect x="24" y="26" width="16" height="2.6" rx="1.3" fill="#38BDF8" />
    <rect x="11" y="30" width="22" height="2.6" rx="1.3" fill="#F59E0B" />
    {/* Monitor Stand */}
    <line x1="24" y1="35" x2="24" y2="41" stroke="#334155" strokeWidth="3" strokeLinecap="round" />
    <line x1="17" y1="41" x2="31" y2="41" stroke="#334155" strokeWidth="2.8" strokeLinecap="round" />
  </svg>
);

/**
 * Studio LED Ring / Broadcast Light Icon
 */
export const StudioBroadcastLightIcon: React.FC<VectorProps> = ({ className = 'w-10 h-10' }) => (
  <svg
    viewBox="0 0 44 44"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Broadcast Signal Arcs */}
    <path d="M32 9C34.5 11.5 36 14.8 36 18.5" stroke="#4F46E5" strokeWidth="2" strokeLinecap="round" />
    <path d="M12 9C9.5 11.5 8 14.8 8 18.5" stroke="#4F46E5" strokeWidth="2" strokeLinecap="round" />
    {/* Ring Light Halo */}
    <circle cx="22" cy="18" r="10.5" fill="#FFFBEB" stroke="#F59E0B" strokeWidth="3.2" />
    <circle cx="22" cy="18" r="4.5" fill="#0F172A" />
    <circle cx="20.8" cy="16.8" r="1.2" fill="#38BDF8" />
    {/* Tripod Stand */}
    <line x1="22" y1="29" x2="22" y2="39" stroke="#334155" strokeWidth="2.5" strokeLinecap="round" />
    <line x1="22" y1="34" x2="15" y2="40" stroke="#334155" strokeWidth="2.2" strokeLinecap="round" />
    <line x1="22" y1="34" x2="29" y2="40" stroke="#334155" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

/**
 * Graphic Design Tablet & Stylus Icon
 */
export const StudioDesignTabletIcon: React.FC<VectorProps> = ({ className = 'w-10 h-10' }) => (
  <svg
    viewBox="0 0 46 46"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect x="5" y="10" width="32" height="25" rx="4.5" fill="#1E293B" stroke="#4F46E5" strokeWidth="1.8" />
    <rect x="11" y="14" width="22" height="17" rx="2" fill="#FFFFFF" />
    {/* Bezier Art Curve */}
    <path d="M14 26C17 17 24 28 30 18" stroke="#4F46E5" strokeWidth="2" strokeLinecap="round" />
    <circle cx="14" cy="26" r="1.6" fill="#F59E0B" />
    <circle cx="30" cy="18" r="1.6" fill="#F59E0B" />
    {/* Side Express Keys */}
    <circle cx="8" cy="18" r="1.1" fill="#94A3B8" />
    <circle cx="8" cy="22.5" r="1.1" fill="#94A3B8" />
    <circle cx="8" cy="27" r="1.1" fill="#94A3B8" />
    {/* Stylus Pen */}
    <g transform="rotate(-32 36 24)">
      <rect x="34" y="10" width="4" height="22" rx="2" fill="#F59E0B" stroke="#0F172A" strokeWidth="1.2" />
      <path d="M34.5 31L36 35.5L37.5 31H34.5Z" fill="#0F172A" />
    </g>
  </svg>
);

/**
 * Legacy Camera Mark (used in loading screen & fallback)
 */
export const StudioCameraIcon: React.FC<VectorProps> = ({ className = 'w-11 h-9' }) => (
  <svg
    viewBox="0 0 64 52"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M21 11L24.5 5.5C25.2 4.4 26.4 3.7 27.7 3.7H36.3C37.6 3.7 38.8 4.4 39.5 5.5L43 11H21Z"
      fill="#334155"
    />
    <rect x="11" y="7.5" width="7" height="3.5" rx="1.75" fill="#F59E0B" />
    <rect x="4" y="11" width="56" height="36" rx="9" fill="#0F172A" />
    <rect x="6" y="13" width="52" height="32" rx="7.5" stroke="#475569" strokeWidth="1.2" />
    <circle cx="32" cy="29" r="13.5" fill="#020617" stroke="#94A3B8" strokeWidth="2.2" />
    <circle cx="32" cy="29" r="7.4" fill="#38BDF8" />
    <circle cx="28.6" cy="25.6" r="2.2" fill="#FFFFFF" opacity="0.85" />
    <circle cx="51" cy="18.5" r="2.3" fill="#F43F5E" />
  </svg>
);

/**
 * Bright Light Animated Backdrop with New Floating Media Vectors
 */
export const MediaSurveyAnimatedBackdrop: React.FC = () => (
  <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" aria-hidden="true">
    <div className="absolute -top-24 -left-24 w-80 h-80 rounded-full bg-indigo-300/30 blur-3xl" />
    <div className="absolute top-1/3 -right-24 w-72 h-72 rounded-full bg-amber-300/30 blur-3xl" />
    <div className="absolute -bottom-24 left-1/3 w-80 h-80 rounded-full bg-sky-300/30 blur-3xl" />

    <div className="hidden md:block absolute top-12 left-8 lg:left-16 animate-studio-float opacity-75">
      <StudioGimbalRigIcon className="w-12 h-12" />
    </div>
    <div
      className="hidden md:block absolute top-20 right-10 lg:right-20 animate-studio-bob opacity-75"
      style={{ animationDelay: '0.5s' }}
    >
      <StudioTimelineEditIcon className="w-12 h-12" />
    </div>
    <div
      className="hidden md:block absolute bottom-20 left-10 lg:left-20 animate-studio-bob opacity-70"
      style={{ animationDelay: '1.1s' }}
    >
      <StudioBroadcastLightIcon className="w-11 h-11" />
    </div>
    <div
      className="hidden md:block absolute bottom-16 right-10 lg:right-24 animate-studio-float opacity-75"
      style={{ animationDelay: '0.8s' }}
    >
      <StudioDesignTabletIcon className="w-11 h-11" />
    </div>
  </div>
);
