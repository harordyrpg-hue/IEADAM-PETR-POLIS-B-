import React from 'react';

/**
 * Finely detailed pixel-art studio scene for the Thank You screen:
 * Left: Studio softbox lamp illuminating the set
 * Center-Left: Person waving happily toward the lens
 * Center-Right: Media photographer capturing the photo with a DSLR camera + shutter flash
 */
export const PixelPhotographerScene: React.FC<{ className?: string }> = ({
  className = 'w-full h-auto',
}) => {
  return (
    <div className="relative w-full bg-gradient-to-b from-slate-100 via-indigo-50/50 to-amber-50/40 border-b border-zinc-200 overflow-hidden">
      <svg
        viewBox="0 0 160 76"
        shapeRendering="crispEdges"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        role="img"
        aria-label="Animação em pixel art de uma pessoa acenando enquanto um fotógrafo da equipe de mídia registra a foto com uma câmera"
      >
        {/* Studio Backdrop Wall & Subtle Window Glow */}
        <rect x="0" y="0" width="160" height="63" fill="#EEF2FF" />
        <rect x="0" y="54" width="160" height="9" fill="#E0E7FF" />
        {/* Studio Paper Backdrop Curve */}
        <rect x="26" y="6" width="108" height="57" fill="#F8FAFC" />
        <rect x="26" y="6" width="108" height="2" fill="#CBD5E1" />
        <rect x="26" y="56" width="108" height="7" fill="#F1F5F9" />

        {/* Studio Floor */}
        <rect x="0" y="63" width="160" height="1" fill="#CBD5E1" />
        <rect x="0" y="64" width="160" height="12" fill="#E2E8F0" />

        {/* Floor Shadows under Softbox, Waving Person, and Photographer */}
        <rect x="11" y="65" width="16" height="2" fill="#CBD5E1" />
        <rect x="47" y="65" width="22" height="3" fill="#CBD5E1" />
        <rect x="96" y="65" width="24" height="3" fill="#CBD5E1" />

        {/* ============================================================
            1. STUDIO SOFTBOX LIGHT STAND (LEFT)
            ============================================================ */}
        <g>
          {/* Stand Pole & Tripod Legs */}
          <rect x="18" y="25" width="2" height="38" fill="#475569" />
          <rect x="17" y="48" width="4" height="2" fill="#1E293B" />
          <rect x="15" y="50" width="2" height="6" fill="#334155" />
          <rect x="13" y="56" width="2" height="9" fill="#334155" />
          <rect x="21" y="50" width="2" height="6" fill="#334155" />
          <rect x="23" y="56" width="2" height="9" fill="#334155" />
          <rect x="18" y="50" width="2" height="15" fill="#1E293B" />

          {/* Softbox Housing & Diffuser */}
          <rect x="10" y="12" width="14" height="14" fill="#1E293B" />
          <rect x="22" y="13" width="5" height="12" fill="#334155" />
          <rect x="25" y="14" width="3" height="10" fill="#FEF3C7" />
          <rect x="26" y="15" width="2" height="8" fill="#FFFFFF" />
          {/* Warm Soft Light Ray Tint */}
          <rect x="28" y="16" width="4" height="6" fill="#FEF9C3" opacity="0.65" />
        </g>

        {/* ============================================================
            2. FRIENDLY PERSON WAVING (CENTER-LEFT)
            ============================================================ */}
        <g>
          {/* Animated Waving Left Arm (pivots naturally from shoulder) */}
          <g
            className="animate-pixel-wave"
            style={{ transformOrigin: '50px 35px' }}
          >
            {/* Upper Arm */}
            <rect x="44" y="31" width="5" height="5" fill="#1D4ED8" />
            <rect x="42" y="27" width="4" height="5" fill="#2563EB" />
            {/* Forearm & Sleeve Cuff */}
            <rect x="40" y="22" width="4" height="6" fill="#F3C6A5" />
            <rect x="40" y="25" width="4" height="2" fill="#FFFFFF" />
            {/* Open Waving Hand + Fingers */}
            <rect x="38" y="17" width="5" height="5" fill="#FDE6D4" />
            <rect x="38" y="15" width="1" height="2" fill="#F3C6A5" />
            <rect x="40" y="14" width="1" height="3" fill="#FDE6D4" />
            <rect x="42" y="15" width="1" height="2" fill="#F3C6A5" />
            <rect x="43" y="19" width="2" height="2" fill="#D99B72" />
          </g>

          {/* Legs & Sneakers */}
          <rect x="51" y="49" width="5" height="13" fill="#0F172A" />
          <rect x="57" y="49" width="5" height="13" fill="#1E293B" />
          <rect x="52" y="49" width="1" height="12" fill="#334155" />
          {/* Sneakers */}
          <rect x="50" y="62" width="6" height="3" fill="#F59E0B" />
          <rect x="57" y="62" width="6" height="3" fill="#D97706" />
          <rect x="50" y="64" width="6" height="1" fill="#FFFFFF" />
          <rect x="57" y="64" width="6" height="1" fill="#FFFFFF" />

          {/* Torso (Cobalt Jacket over White Tee) */}
          <rect x="49" y="33" width="15" height="16" fill="#1D4ED8" />
          <rect x="50" y="33" width="13" height="15" fill="#2563EB" />
          <rect x="54" y="34" width="5" height="14" fill="#FFFFFF" />
          <rect x="55" y="34" width="3" height="14" fill="#F8FAFC" />
          {/* Jacket Collar & Zipper Edge */}
          <rect x="53" y="33" width="1" height="15" fill="#1E40AF" />
          <rect x="59" y="33" width="1" height="15" fill="#1E40AF" />

          {/* Right Arm Relaxed */}
          <rect x="63" y="34" width="4" height="11" fill="#1E40AF" />
          <rect x="64" y="35" width="3" height="9" fill="#2563EB" />
          <rect x="64" y="45" width="3" height="4" fill="#F3C6A5" />

          {/* Neck & Head */}
          <rect x="54" y="30" width="5" height="3" fill="#D99B72" />
          <rect x="51" y="18" width="11" height="13" fill="#F3C6A5" />
          <rect x="52" y="19" width="9" height="10" fill="#FDE6D4" />
          {/* Ear */}
          <rect x="50" y="23" width="2" height="3" fill="#D99B72" />
          {/* Hair (Layered Espresso) */}
          <rect x="50" y="15" width="13" height="5" fill="#1C1917" />
          <rect x="49" y="17" width="3" height="6" fill="#292524" />
          <rect x="52" y="14" width="9" height="3" fill="#292524" />
          <rect x="54" y="15" width="5" height="1" fill="#44403C" />
          <rect x="61" y="18" width="2" height="3" fill="#1C1917" />
          {/* Eyes & Smile */}
          <rect x="55" y="22" width="2" height="3" fill="#1E293B" />
          <rect x="55" y="22" width="1" height="1" fill="#FFFFFF" />
          <rect x="59" y="22" width="2" height="3" fill="#1E293B" />
          <rect x="59" y="22" width="1" height="1" fill="#FFFFFF" />
          <rect x="54" y="25" width="2" height="1" fill="#FDA4AF" opacity="0.7" />
          <rect x="57" y="27" width="4" height="1" fill="#9F6444" />
          <rect x="58" y="27" width="2" height="1" fill="#FFFFFF" />
        </g>

        {/* ============================================================
            3. POLAROID POP-UP & SHUTTER FLASH (BETWEEN SUBJECTS)
            ============================================================ */}
        {/* Animated Shutter Burst from DSLR Lens */}
        <g
          className="animate-pixel-flash"
          style={{ transformOrigin: '80px 30px' }}
        >
          <rect x="79" y="20" width="2" height="5" fill="#FDE047" />
          <rect x="79" y="36" width="2" height="5" fill="#FDE047" />
          <rect x="70" y="29" width="5" height="2" fill="#FDE047" />
          <rect x="74" y="23" width="3" height="3" fill="#FEF08A" />
          <rect x="74" y="35" width="3" height="3" fill="#FEF08A" />
          <rect x="77" y="26" width="6" height="8" fill="#FFFFFF" />
        </g>

        {/* Tiny Pixel Snapshot Card Popping Above */}
        <g className="animate-pixel-photo">
          <rect x="73" y="8" width="11" height="12" fill="#FFFFFF" />
          <rect x="73" y="8" width="11" height="1" fill="#CBD5E1" />
          <rect x="73" y="19" width="11" height="1" fill="#CBD5E1" />
          <rect x="74" y="9" width="9" height="7" fill="#DBEAFE" />
          <rect x="77" y="11" width="3" height="4" fill="#2563EB" />
          <rect x="77" y="10" width="3" height="1" fill="#F3C6A5" />
        </g>

        {/* ============================================================
            4. MEDIA PHOTOGRAPHER WITH DSLR CAMERA (CENTER-RIGHT)
            ============================================================ */}
        <g>
          {/* Legs & Sneakers */}
          <rect x="102" y="49" width="5" height="13" fill="#1E293B" />
          <rect x="109" y="49" width="5" height="13" fill="#0F172A" />
          <rect x="101" y="62" width="6" height="3" fill="#334155" />
          <rect x="109" y="62" width="6" height="3" fill="#1E293B" />
          <rect x="101" y="64" width="6" height="1" fill="#E2E8F0" />
          <rect x="109" y="64" width="6" height="1" fill="#E2E8F0" />

          {/* Torso (Charcoal Media Team Hoodie + Amber Crew Badge) */}
          <rect x="100" y="33" width="16" height="16" fill="#18181B" />
          <rect x="101" y="34" width="14" height="14" fill="#27272A" />
          <rect x="109" y="34" width="4" height="13" fill="#3F3F46" />
          {/* Crew Badge */}
          <rect x="108" y="38" width="4" height="3" fill="#F59E0B" />
          {/* Camera Strap around neck */}
          <rect x="102" y="33" width="2" height="5" fill="#92400E" />
          <rect x="100" y="36" width="3" height="2" fill="#78350F" />

          {/* Head (Focused into Viewfinder) */}
          <rect x="103" y="30" width="5" height="3" fill="#D99B72" />
          <rect x="101" y="19" width="11" height="12" fill="#F3C6A5" />
          <rect x="102" y="20" width="8" height="9" fill="#FDE6D4" />
          {/* Hair + Back Cap Brim */}
          <rect x="100" y="16" width="13" height="5" fill="#18181B" />
          <rect x="109" y="18" width="6" height="3" fill="#27272A" />
          <rect x="111" y="20" width="2" height="6" fill="#18181B" />
          {/* Eye peeking at viewfinder */}
          <rect x="102" y="24" width="2" height="2" fill="#1E293B" />

          {/* Detailed Pixel DSLR Camera Held Forward */}
          <g>
            {/* Camera Body */}
            <rect x="88" y="26" width="13" height="10" fill="#09090B" />
            <rect x="89" y="27" width="11" height="8" fill="#18181B" />
            {/* Pentaprism & Viewfinder Eyepiece */}
            <rect x="92" y="23" width="6" height="3" fill="#27272A" />
            <rect x="98" y="24" width="3" height="3" fill="#09090B" />
            {/* Shutter Button & REC Light */}
            <rect x="90" y="25" width="2" height="1" fill="#F59E0B" />
            <rect x="97" y="28" width="2" height="2" fill="#EF4444" />
            {/* Telephoto Lens Barrel Pointing Left */}
            <rect x="81" y="27" width="7" height="8" fill="#1E293B" />
            <rect x="83" y="27" width="2" height="8" fill="#64748B" />
            <rect x="80" y="28" width="2" height="6" fill="#09090B" />
            {/* Optical Glass Front Element */}
            <rect x="79" y="29" width="2" height="4" fill="#38BDF8" />
            <rect x="79" y="29" width="1" height="2" fill="#FFFFFF" />
          </g>

          {/* Hands Holding Camera & Supporting Lens */}
          <rect x="93" y="34" width="9" height="4" fill="#27272A" />
          <rect x="86" y="34" width="5" height="3" fill="#F3C6A5" />
          <rect x="93" y="32" width="4" height="3" fill="#FDE6D4" />
        </g>

        {/* ============================================================
            5. SUBTLE STUDIO TRIPOD ACCENT ON FAR RIGHT
            ============================================================ */}
        <g opacity="0.85">
          <rect x="139" y="42" width="4" height="3" fill="#334155" />
          <rect x="140" y="45" width="2" height="19" fill="#475569" />
          <rect x="137" y="48" width="2" height="16" fill="#64748B" />
          <rect x="143" y="48" width="2" height="16" fill="#64748B" />
          {/* Resting Spare Lens / Bag */}
          <rect x="134" y="59" width="12" height="6" fill="#1E293B" />
          <rect x="136" y="60" width="8" height="2" fill="#F59E0B" />
        </g>
      </svg>
    </div>
  );
};
