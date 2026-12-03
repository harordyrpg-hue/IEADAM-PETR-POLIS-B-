import React from 'react';

interface VectorProps {
  className?: string;
}

/**
 * Minimalist Precision Camera Vector Mark (Clean vector fallback & editorial emblem)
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
      fill="#27272A"
    />
    <rect x="11" y="7.5" width="7" height="3.5" rx="1.75" fill="#D97706" />
    <rect x="4" y="11" width="56" height="36" rx="9" fill="#09090B" />
    <rect x="6" y="13" width="52" height="32" rx="7.5" stroke="#3F3F46" strokeWidth="1.2" />
    <rect x="8.5" y="17" width="5" height="24" rx="2.5" fill="#27272A" />
    <circle cx="32" cy="29" r="13.5" fill="#09090B" stroke="#A1A1AA" strokeWidth="2" />
    <circle cx="32" cy="29" r="9.8" fill="#18181B" stroke="#2563EB" strokeWidth="1.4" />
    <circle cx="32" cy="29" r="6.4" fill="#1E3A8A" />
    <circle cx="28.8" cy="25.8" r="2" fill="#FFFFFF" opacity="0.85" />
    <circle cx="51" cy="18.5" r="2" fill="#E11D48" />
  </svg>
);

/**
 * Clean Optical Iris Emblem
 */
export const StudioApertureIcon: React.FC<VectorProps> = ({ className = 'w-10 h-10' }) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <circle cx="24" cy="24" r="20.5" stroke="#18181B" strokeWidth="2" />
    <circle cx="24" cy="24" r="15.5" stroke="#D4D4D8" strokeWidth="1" strokeDasharray="3 3" />
    <path d="M24 9L29 18.5H19L24 9Z" fill="#1D4ED8" opacity="0.85" />
    <path d="M36.5 16.5L29 25.5L24.8 18L36.5 16.5Z" fill="#27272A" opacity="0.85" />
    <path d="M36.5 31.5L24.8 29L29 21.5L36.5 31.5Z" fill="#D97706" opacity="0.9" />
    <path d="M24 39L19 29.5H29L24 39Z" fill="#1D4ED8" opacity="0.85" />
    <path d="M11.5 31.5L19 22.5L23.2 30L11.5 31.5Z" fill="#27272A" opacity="0.85" />
    <path d="M11.5 16.5L23.2 19L19 26.5L11.5 16.5Z" fill="#D97706" opacity="0.9" />
    <circle cx="24" cy="24" r="4.8" fill="#FFFFFF" stroke="#18181B" strokeWidth="1.6" />
  </svg>
);
