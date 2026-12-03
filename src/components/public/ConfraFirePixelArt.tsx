import React from 'react';

interface SpriteProps {
  className?: string;
}

/**
 * Crisp 8-bit Pixel Gamer Sunglasses ("Deal With It" Youth Style)
 */
export const PixelSunglasses: React.FC<SpriteProps> = ({ className = 'w-12 h-6' }) => (
  <svg
    viewBox="0 0 24 10"
    shapeRendering="crispEdges"
    className={className}
    aria-hidden="true"
  >
    {/* Frame top */}
    <rect x="1" y="1" width="22" height="2" fill="#0F172A" />
    <rect x="0" y="2" width="1" height="3" fill="#0F172A" />
    <rect x="23" y="2" width="1" height="3" fill="#0F172A" />
    {/* Left lens */}
    <rect x="2" y="3" width="8" height="5" fill="#0F172A" />
    <rect x="3" y="8" width="6" height="1" fill="#0F172A" />
    {/* Right lens */}
    <rect x="14" y="3" width="8" height="5" fill="#0F172A" />
    <rect x="15" y="8" width="6" height="1" fill="#0F172A" />
    {/* Bridge */}
    <rect x="10" y="3" width="4" height="2" fill="#22D3EE" />
    {/* Pixel lens reflection */}
    <rect x="3" y="4" width="2" height="1" fill="#22D3EE" />
    <rect x="4" y="5" width="2" height="1" fill="#A5F3FC" />
    <rect x="15" y="4" width="2" height="1" fill="#22D3EE" />
    <rect x="16" y="5" width="2" height="1" fill="#A5F3FC" />
  </svg>
);

/**
 * Crisp 8-bit Pixel Video Game Controller
 */
export const PixelGamepad: React.FC<SpriteProps> = ({ className = 'w-12 h-9' }) => (
  <svg
    viewBox="0 0 20 14"
    shapeRendering="crispEdges"
    className={className}
    aria-hidden="true"
  >
    {/* Cable */}
    <rect x="9" y="0" width="2" height="2" fill="#38BDF8" />
    {/* Outer body */}
    <rect x="2" y="2" width="16" height="8" fill="#1E293B" />
    <rect x="1" y="4" width="18" height="6" fill="#1E293B" />
    <rect x="1" y="10" width="5" height="3" fill="#1E293B" />
    <rect x="14" y="10" width="5" height="3" fill="#1E293B" />
    {/* Inner face */}
    <rect x="3" y="3" width="14" height="6" fill="#334155" />
    {/* D-pad */}
    <rect x="5" y="4" width="2" height="4" fill="#F8FAFC" />
    <rect x="4" y="5" width="4" height="2" fill="#F8FAFC" />
    {/* Start / Select */}
    <rect x="9" y="7" width="2" height="1" fill="#94A3B8" />
    {/* Action buttons */}
    <rect x="13" y="4" width="1.5" height="1.5" fill="#F43F5E" />
    <rect x="15" y="5.5" width="1.5" height="1.5" fill="#FBBF24" />
    <rect x="13" y="7" width="1.5" height="1.5" fill="#22D3EE" />
    <rect x="11" y="5.5" width="1.5" height="1.5" fill="#34D399" />
  </svg>
);

/**
 * Crisp 8-bit Pixel Flame (CONFRA FIRE)
 */
export const PixelFlame: React.FC<SpriteProps> = ({ className = 'w-9 h-10' }) => (
  <svg
    viewBox="0 0 14 16"
    shapeRendering="crispEdges"
    className={className}
    aria-hidden="true"
  >
    <rect x="6" y="0" width="2" height="2" fill="#FF6B1A" />
    <rect x="5" y="2" width="4" height="2" fill="#FF6B1A" />
    <rect x="8" y="3" width="2" height="2" fill="#FF6B1A" />
    <rect x="3" y="4" width="8" height="3" fill="#FF6B1A" />
    <rect x="2" y="7" width="10" height="4" fill="#FF6B1A" />
    <rect x="3" y="11" width="8" height="3" fill="#EA580C" />
    <rect x="4" y="14" width="6" height="1" fill="#EA580C" />
    {/* Mid orange/amber */}
    <rect x="5" y="5" width="4" height="3" fill="#FBBF24" />
    <rect x="4" y="8" width="6" height="4" fill="#FBBF24" />
    {/* Core bright yellow */}
    <rect x="6" y="9" width="2" height="4" fill="#FEF08A" />
  </svg>
);

/**
 * Crisp 8-bit Pixel Smiley Emoji with Cool Shades
 */
export const PixelEmojiSmiley: React.FC<SpriteProps> = ({ className = 'w-10 h-10' }) => (
  <svg
    viewBox="0 0 14 14"
    shapeRendering="crispEdges"
    className={className}
    aria-hidden="true"
  >
    <rect x="4" y="1" width="6" height="12" fill="#FACC15" />
    <rect x="2" y="2" width="10" height="10" fill="#FACC15" />
    <rect x="1" y="4" width="12" height="6" fill="#FACC15" />
    {/* Cool shades */}
    <rect x="2" y="4" width="10" height="1" fill="#0F172A" />
    <rect x="2" y="5" width="4" height="2" fill="#0F172A" />
    <rect x="8" y="5" width="4" height="2" fill="#0F172A" />
    <rect x="3" y="5" width="1" height="1" fill="#38BDF8" />
    <rect x="9" y="5" width="1" height="1" fill="#38BDF8" />
    {/* Big smile */}
    <rect x="4" y="9" width="1" height="1" fill="#0F172A" />
    <rect x="9" y="9" width="1" height="1" fill="#0F172A" />
    <rect x="5" y="10" width="4" height="1" fill="#0F172A" />
  </svg>
);

/**
 * Crisp 8-bit Pixel Swimming Pool Water Tiles & Floaty Ring
 */
export const PixelPoolStrip: React.FC<SpriteProps> = ({ className = 'w-full h-9' }) => (
  <svg
    viewBox="0 0 120 18"
    preserveAspectRatio="none"
    shapeRendering="crispEdges"
    className={className}
    aria-hidden="true"
  >
    {/* Pool base water */}
    <rect x="0" y="4" width="120" height="14" fill="#0891B2" />
    <rect x="0" y="6" width="120" height="12" fill="#06B6D4" />
    {/* Top pool tile edge */}
    <rect x="0" y="2" width="120" height="2" fill="#E2E8F0" />
    <rect x="0" y="0" width="120" height="2" fill="#CBD5E1" />
    {/* Tile vertical dividers */}
    {[0, 12, 24, 36, 48, 60, 72, 84, 96, 108].map((x) => (
      <rect key={x} x={x} y="0" width="1" height="4" fill="#94A3B8" />
    ))}
    {/* Pixel water wave highlights */}
    <rect x="6" y="8" width="10" height="2" fill="#67E8F9" />
    <rect x="28" y="12" width="12" height="2" fill="#A5F3FC" />
    <rect x="52" y="8" width="14" height="2" fill="#67E8F9" />
    <rect x="78" y="13" width="10" height="2" fill="#A5F3FC" />
    <rect x="100" y="9" width="12" height="2" fill="#67E8F9" />
    {/* Pixel floaty ring (boia de piscina) */}
    <rect x="86" y="7" width="8" height="2" fill="#F43F5E" />
    <rect x="84" y="9" width="12" height="4" fill="#FB7185" />
    <rect x="88" y="9" width="4" height="3" fill="#06B6D4" />
    <rect x="86" y="13" width="8" height="2" fill="#F43F5E" />
    <rect x="86" y="7" width="3" height="2" fill="#FFFFFF" />
  </svg>
);

/**
 * Crisp 8-bit Pixel Trophy (Confirmation celebration)
 */
export const PixelTrophy: React.FC<SpriteProps> = ({ className = 'w-12 h-12' }) => (
  <svg
    viewBox="0 0 16 16"
    shapeRendering="crispEdges"
    className={className}
    aria-hidden="true"
  >
    {/* Cup */}
    <rect x="4" y="2" width="8" height="6" fill="#FACC15" />
    <rect x="5" y="8" width="6" height="2" fill="#EAB308" />
    {/* Shine */}
    <rect x="5" y="3" width="2" height="4" fill="#FEF08A" />
    {/* Handles */}
    <rect x="2" y="3" width="2" height="3" fill="#EAB308" />
    <rect x="12" y="3" width="2" height="3" fill="#EAB308" />
    {/* Stem & Base */}
    <rect x="7" y="10" width="2" height="3" fill="#CA8A04" />
    <rect x="5" y="13" width="6" height="2" fill="#0F172A" />
    <rect x="4" y="14" width="8" height="1" fill="#F59E0B" />
  </svg>
);

/**
 * Animated Youth Gamer & Pool Pixel Backdrop (Shared across Form & Confirmation)
 */
export const ConfraFirePixelBackdrop: React.FC = () => (
  <div
    className="pointer-events-none fixed inset-0 overflow-hidden select-none"
    aria-hidden="true"
  >
    {/* Subtle sunny arcade grid */}
    <div
      className="absolute inset-0 opacity-45"
      style={{
        backgroundImage:
          'linear-gradient(to right, rgba(6,182,212,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(6,182,212,0.18) 1px, transparent 1px)',
        backgroundSize: '28px 28px',
      }}
    />

    {/* Floating pixel sprites on desktop/tablet edges */}
    <div className="hidden sm:block absolute top-10 left-[6%] opacity-90 animate-confra-float">
      <PixelGamepad className="w-14 h-10" />
    </div>

    <div
      className="hidden sm:block absolute top-16 right-[7%] opacity-90 animate-confra-bob"
      style={{ animationDelay: '0.4s' }}
    >
      <PixelEmojiSmiley className="w-11 h-11" />
    </div>

    <div
      className="hidden md:block absolute bottom-24 left-[8%] opacity-85 animate-confra-bob"
      style={{ animationDelay: '0.8s' }}
    >
      <PixelSunglasses className="w-14 h-7" />
    </div>

    <div
      className="hidden md:block absolute bottom-28 right-[8%] opacity-85 animate-confra-float"
      style={{ animationDelay: '1.1s' }}
    >
      <PixelFlame className="w-10 h-12" />
    </div>

    {/* Bottom pixel pool water strip */}
    <div className="absolute bottom-0 left-0 right-0 opacity-75 animate-confra-pool">
      <PixelPoolStrip className="w-full h-8 sm:h-10" />
    </div>
  </div>
);

/**
 * Crisp 8-bit Pixel Photo Camera (Evento de Fotos)
 */
export const PixelCamera: React.FC<SpriteProps> = ({ className = 'w-11 h-9' }) => (
  <svg
    viewBox="0 0 18 14"
    shapeRendering="crispEdges"
    className={className}
    aria-hidden="true"
  >
    {/* Top shutter button & viewfinder bump */}
    <rect x="2" y="1" width="3" height="2" fill="#FF6B1A" />
    <rect x="6" y="0" width="6" height="3" fill="#0F172A" />
    <rect x="7" y="1" width="4" height="1" fill="#38BDF8" />
    {/* Camera body */}
    <rect x="1" y="3" width="16" height="10" fill="#0F172A" />
    <rect x="2" y="4" width="14" height="8" fill="#1E293B" />
    {/* Accent cyan stripe */}
    <rect x="2" y="4" width="14" height="2" fill="#0891B2" />
    {/* Lens */}
    <rect x="6" y="5" width="6" height="6" fill="#0F172A" />
    <rect x="7" y="6" width="4" height="4" fill="#22D3EE" />
    <rect x="8" y="7" width="2" height="2" fill="#0F172A" />
    <rect x="7" y="6" width="1" height="1" fill="#FFFFFF" />
    {/* Flash */}
    <rect x="13" y="5" width="2" height="2" fill="#FACC15" />
  </svg>
);

/**
 * Crisp 8-bit Pixel Star
 */
export const PixelStar: React.FC<SpriteProps> = ({ className = 'w-8 h-8' }) => (
  <svg
    viewBox="0 0 12 12"
    shapeRendering="crispEdges"
    className={className}
    aria-hidden="true"
  >
    <rect x="5" y="0" width="2" height="12" fill="#FACC15" />
    <rect x="0" y="4" width="12" height="2" fill="#FACC15" />
    <rect x="3" y="2" width="6" height="6" fill="#FACC15" />
    <rect x="2" y="6" width="8" height="3" fill="#F59E0B" />
    <rect x="2" y="9" width="2" height="2" fill="#F59E0B" />
    <rect x="8" y="9" width="2" height="2" fill="#F59E0B" />
    <rect x="5" y="4" width="2" height="2" fill="#FEF9C3" />
  </svg>
);

/**
 * Crisp 8-bit Pixel Heart
 */
export const PixelHeart: React.FC<SpriteProps> = ({ className = 'w-8 h-7' }) => (
  <svg
    viewBox="0 0 12 10"
    shapeRendering="crispEdges"
    className={className}
    aria-hidden="true"
  >
    <rect x="2" y="1" width="3" height="2" fill="#F43F5E" />
    <rect x="7" y="1" width="3" height="2" fill="#F43F5E" />
    <rect x="1" y="2" width="10" height="3" fill="#F43F5E" />
    <rect x="2" y="5" width="8" height="2" fill="#E11D48" />
    <rect x="4" y="7" width="4" height="2" fill="#E11D48" />
    <rect x="5" y="9" width="2" height="1" fill="#BE123C" />
    <rect x="2" y="2" width="2" height="1" fill="#FDA4AF" />
  </svg>
);

/**
 * Crisp 8-bit Pixel Lightning Spark
 */
export const PixelSpark: React.FC<SpriteProps> = ({ className = 'w-7 h-9' }) => (
  <svg
    viewBox="0 0 10 14"
    shapeRendering="crispEdges"
    className={className}
    aria-hidden="true"
  >
    <rect x="5" y="0" width="4" height="3" fill="#FACC15" />
    <rect x="3" y="3" width="4" height="3" fill="#FACC15" />
    <rect x="1" y="6" width="8" height="2" fill="#FEF08A" />
    <rect x="4" y="8" width="4" height="3" fill="#F59E0B" />
    <rect x="2" y="11" width="3" height="3" fill="#EA580C" />
  </svg>
);

/**
 * Enriched CONFRA FIRE Pixel Backdrop with Extra Pixel Icons for the Photo Booth
 */
export const ConfraPhotoExpandedBackdrop: React.FC = () => (
  <div
    className="pointer-events-none fixed inset-0 overflow-hidden select-none"
    aria-hidden="true"
  >
    {/* Sunny arcade grid */}
    <div
      className="absolute inset-0 opacity-45"
      style={{
        backgroundImage:
          'linear-gradient(to right, rgba(6,182,212,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(6,182,212,0.18) 1px, transparent 1px)',
        backgroundSize: '26px 26px',
      }}
    />

    {/* Floating arcade & photo pixel icons */}
    <div className="hidden sm:block absolute top-8 left-[5%] opacity-90 animate-confra-float">
      <PixelCamera className="w-14 h-11" />
    </div>

    <div
      className="hidden lg:block absolute top-28 left-[11%] opacity-85 animate-confra-bob"
      style={{ animationDelay: '0.3s' }}
    >
      <PixelFlame className="w-9 h-11" />
    </div>

    <div
      className="hidden sm:block absolute top-10 right-[5%] opacity-90 animate-confra-bob"
      style={{ animationDelay: '0.4s' }}
    >
      <PixelEmojiSmiley className="w-11 h-11" />
    </div>

    <div
      className="hidden lg:block absolute top-32 right-[12%] opacity-85 animate-confra-float"
      style={{ animationDelay: '0.9s' }}
    >
      <PixelStar className="w-9 h-9" />
    </div>

    <div
      className="hidden md:block absolute top-1/2 left-[4%] -translate-y-1/2 opacity-85 animate-confra-bob"
      style={{ animationDelay: '0.6s' }}
    >
      <PixelGamepad className="w-12 h-9" />
    </div>

    <div
      className="hidden md:block absolute top-1/2 right-[4%] -translate-y-1/2 opacity-85 animate-confra-float"
      style={{ animationDelay: '1.2s' }}
    >
      <PixelSpark className="w-8 h-10" />
    </div>

    <div
      className="hidden md:block absolute bottom-24 left-[7%] opacity-85 animate-confra-bob"
      style={{ animationDelay: '0.8s' }}
    >
      <PixelSunglasses className="w-14 h-7" />
    </div>

    <div
      className="hidden lg:block absolute bottom-36 left-[15%] opacity-80 animate-confra-float"
      style={{ animationDelay: '0.5s' }}
    >
      <PixelHeart className="w-8 h-7" />
    </div>

    <div
      className="hidden md:block absolute bottom-24 right-[7%] opacity-90 animate-confra-float"
      style={{ animationDelay: '1.1s' }}
    >
      <PixelFlame className="w-10 h-12" />
    </div>

    <div
      className="hidden lg:block absolute bottom-40 right-[15%] opacity-85 animate-confra-bob"
      style={{ animationDelay: '1.4s' }}
    >
      <PixelTrophy className="w-10 h-10" />
    </div>

    {/* Bottom pixel pool water strip */}
    <div className="absolute bottom-0 left-0 right-0 opacity-80 animate-confra-pool">
      <PixelPoolStrip className="w-full h-8 sm:h-10" />
    </div>
  </div>
);

