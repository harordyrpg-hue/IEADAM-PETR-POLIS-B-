import React, { useEffect, useState } from 'react';

/**
 * Solo Photographer Pixel Animation for the Thank You Screen:
 * 1. Photographer stands facing the respondent and waves cheerfully.
 * 2. Photographer lowers hand, lifts DSLR camera toward the viewer, and snaps a photo with flash.
 * 3. Smoothly lowers camera and repeats.
 */
export const PixelPhotographerScene: React.FC<{ className?: string }> = ({
  className = 'w-full h-auto',
}) => {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setTick(8);
      return;
    }

    const id = window.setInterval(() => {
      setTick((prev) => (prev + 1) % 48);
    }, 115);

    return () => window.clearInterval(id);
  }, []);

  // Timeline (48 ticks ~ 5.5s cycle):
  // 0..19: Photographer waves warmly with right arm while camera rests on chest strap
  // 20..25: Raising camera up to eye level
  // 26..41: Aiming DSLR straight toward viewer & capturing photo with bright flash (29..34)
  // 42..47: Lowering camera back down to chest strap
  const isWaving = tick <= 19;
  const isRaising = tick >= 20 && tick <= 25;
  const isShooting = tick >= 26 && tick <= 41;
  const isLowering = tick >= 42;

  const waveToggle = Math.floor(tick / 3) % 2 === 0;
  const flashActive = tick >= 30 && tick <= 34;

  // Camera Y vertical lift (34 resting on chest -> 20 up at eyes)
  let cameraY = 34;
  if (isRaising) {
    const t = (tick - 20) / 5;
    cameraY = Math.round(34 - t * 14);
  } else if (isShooting) {
    cameraY = 20;
  } else if (isLowering) {
    const t = (tick - 42) / 5;
    cameraY = Math.round(20 + t * 14);
  }

  return (
    <div className="relative w-full bg-gradient-to-b from-slate-50 via-indigo-50/40 to-amber-50/40 overflow-hidden">
      <svg
        viewBox="0 0 140 76"
        shapeRendering="crispEdges"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        role="img"
        aria-label="Animação em pixel art de um fotógrafo acenando e depois tirando uma foto com flash"
      >
        {/* Studio Paper Wall Backdrop */}
        <rect x="0" y="0" width="140" height="63" fill="#EEF2FF" />
        <rect x="24" y="6" width="92" height="57" fill="#F8FAFC" />
        <rect x="24" y="6" width="92" height="2" fill="#CBD5E1" />
        <rect x="24" y="55" width="92" height="8" fill="#F1F5F9" />

        {/* Studio Floor */}
        <rect x="0" y="63" width="140" height="1" fill="#CBD5E1" />
        <rect x="0" y="64" width="140" height="12" fill="#E2E8F0" />

        {/* Soft Studio Light Stand on Left */}
        <g opacity="0.9">
          <rect x="13" y="65" width="14" height="2" fill="#CBD5E1" />
          <rect x="19" y="25" width="2" height="38" fill="#475569" />
          <rect x="16" y="49" width="2" height="16" fill="#334155" />
          <rect x="22" y="49" width="2" height="16" fill="#334155" />
          <rect x="12" y="13" width="12" height="13" fill="#1E293B" />
          <rect x="23" y="14" width="3" height="11" fill="#FEF3C7" />
          <rect x="24" y="15" width="2" height="9" fill="#FFFFFF" />
        </g>

        {/* Camera Gear Bag / Tripod Accent on Right */}
        <g opacity="0.85">
          <rect x="111" y="65" width="14" height="2" fill="#CBD5E1" />
          <rect x="116" y="42" width="3" height="22" fill="#475569" />
          <rect x="113" y="49" width="2" height="15" fill="#64748B" />
          <rect x="120" y="49" width="2" height="15" fill="#64748B" />
          <rect x="110" y="59" width="13" height="6" fill="#1E293B" />
          <rect x="112" y="60" width="9" height="2" fill="#F59E0B" />
        </g>

        {/* Screen Flash Glow Overlay when shutter clicks */}
        {flashActive && (
          <rect x="0" y="0" width="140" height="76" fill="#FFFFFF" opacity="0.52" />
        )}

        {/* ============================================================
            SOLO MEDIA PHOTOGRAPHER (CENTERED FACING VIEWER)
            ============================================================ */}
        <g>
          {/* Ground Shadow */}
          <rect x="59" y="65" width="22" height="3" fill="#CBD5E1" />

          {/* Legs & Sneakers */}
          <rect x="63" y="49" width="6" height="13" fill="#0F172A" />
          <rect x="71" y="49" width="6" height="13" fill="#1E293B" />
          <rect x="64" y="50" width="1" height="11" fill="#334155" />
          <rect x="62" y="62" width="7" height="3" fill="#1E293B" />
          <rect x="71" y="62" width="7" height="3" fill="#334155" />
          <rect x="62" y="64" width="7" height="1" fill="#FFFFFF" />
          <rect x="71" y="64" width="7" height="1" fill="#FFFFFF" />

          {/* Torso (Dark Studio Jacket + Indigo Tee + Amber Crew Badge) */}
          <rect x="61" y="32" width="18" height="17" fill="#18181B" />
          <rect x="62" y="33" width="16" height="15" fill="#27272A" />
          <rect x="67" y="33" width="6" height="15" fill="#4F46E5" />
          {/* Amber Media Crew Badge */}
          <rect x="73" y="37" width="4" height="3" fill="#F59E0B" />

          {/* Leather Camera Neck Strap */}
          <rect x="64" y="31" width="2" height="7" fill="#92400E" />
          <rect x="74" y="31" width="2" height="7" fill="#92400E" />

          {/* Neck & Head (Facing Straight at Viewer) */}
          <rect x="67" y="29" width="6" height="3" fill="#D99B72" />
          <rect x="63" y="16" width="14" height="13" fill="#F3C6A5" />
          <rect x="64" y="17" width="12" height="11" fill="#FDE6D4" />
          {/* Ears */}
          <rect x="61" y="21" width="2" height="3" fill="#D99B72" />
          <rect x="77" y="21" width="2" height="3" fill="#D99B72" />

          {/* Hair */}
          <rect x="62" y="12" width="16" height="5" fill="#18181B" />
          <rect x="64" y="11" width="12" height="2" fill="#27272A" />
          <rect x="66" y="12" width="6" height="1" fill="#3F3F46" />
          <rect x="61" y="15" width="2" height="5" fill="#18181B" />
          <rect x="77" y="15" width="2" height="5" fill="#18181B" />

          {/* Face: Eyes & Smile */}
          <rect x="66" y="21" width="2" height="3" fill="#1E293B" />
          <rect x="66" y="21" width="1" height="1" fill="#FFFFFF" />
          <rect x="72" y="21" width="2" height="3" fill="#1E293B" />
          <rect x="72" y="21" width="1" height="1" fill="#FFFFFF" />
          {/* Cheeks & Warm Smile */}
          <rect x="64" y="24" width="2" height="1" fill="#FDA4AF" opacity="0.6" />
          <rect x="74" y="24" width="2" height="1" fill="#FDA4AF" opacity="0.6" />
          <rect x="68" y="26" width="4" height="1" fill="#9F6444" />
          <rect x="69" y="26" width="2" height="1" fill="#FFFFFF" />

          {/* ============================================================
              ARMS BY PHASE
              ============================================================ */}
          {isWaving ? (
            <>
              {/* Left Side Arm Resting Warmly */}
              <rect x="79" y="33" width="4" height="11" fill="#18181B" />
              <rect x="79" y="44" width="3" height="4" fill="#F3C6A5" />

              {/* Animated Waving Arm (Viewer's Left) */}
              {waveToggle ? (
                <g>
                  <rect x="55" y="30" width="6" height="5" fill="#27272A" />
                  <rect x="52" y="24" width="5" height="7" fill="#18181B" />
                  <rect x="50" y="18" width="5" height="7" fill="#F3C6A5" />
                  {/* Open Waving Hand Frame A */}
                  <rect x="48" y="13" width="6" height="5" fill="#FDE6D4" />
                  <rect x="48" y="11" width="1" height="2" fill="#F3C6A5" />
                  <rect x="50" y="10" width="1" height="3" fill="#FDE6D4" />
                  <rect x="52" y="11" width="1" height="2" fill="#F3C6A5" />
                  <rect x="54" y="15" width="2" height="2" fill="#D99B72" />
                </g>
              ) : (
                <g>
                  <rect x="55" y="30" width="6" height="5" fill="#27272A" />
                  <rect x="53" y="24" width="5" height="7" fill="#18181B" />
                  <rect x="54" y="18" width="5" height="7" fill="#F3C6A5" />
                  {/* Open Waving Hand Frame B (tilted inward) */}
                  <rect x="53" y="13" width="6" height="5" fill="#FDE6D4" />
                  <rect x="54" y="11" width="1" height="2" fill="#F3C6D4" />
                  <rect x="56" y="10" width="1" height="3" fill="#FDE6D4" />
                  <rect x="58" y="11" width="1" height="2" fill="#F3C6A5" />
                  <rect x="52" y="15" width="2" height="2" fill="#D99B72" />
                </g>
              )}
            </>
          ) : (
            <>
              {/* Both Arms Lifting / Holding Camera to Eye */}
              <rect x="57" y={cameraY + 4} width="5" height="10" fill="#27272A" />
              <rect x="78" y={cameraY + 4} width="5" height="10" fill="#18181B" />
              {/* Hands Gripping Sides of DSLR */}
              <rect x="60" y={cameraY + 4} width="4" height="5" fill="#F3C6A5" />
              <rect x="76" y={cameraY + 4} width="4" height="5" fill="#FDE6D4" />
            </>
          )}

          {/* ============================================================
              FRONT-FACING DSLR CAMERA (AT CHEST WHEN WAVING, AT EYE WHEN SHOOTING)
              ============================================================ */}
          <g transform={`translate(0, ${cameraY})`}>
            {/* Camera Main Body */}
            <rect x="62" y="0" width="16" height="11" fill="#09090B" />
            <rect x="63" y="1" width="14" height="9" fill="#18181B" />
            {/* Pentaprism & Hot-Shoe Flash Unit */}
            <rect x="66" y="-3" width="8" height="3" fill="#27272A" />
            <rect x="67" y="-2" width="6" height="1" fill="#E2E8F0" />
            {/* Shutter Button & REC LED */}
            <rect x="63" y="-1" width="2" height="1" fill="#F59E0B" />
            <rect x="75" y="2" width="1" height="1" fill="#EF4444" />

            {/* Front Telephoto Lens Facing Directly Toward Viewer */}
            <rect x="66" y="2" width="8" height="8" fill="#020617" />
            <rect x="67" y="1" width="6" height="1" fill="#475569" />
            <rect x="67" y="10" width="6" height="1" fill="#475569" />
            <rect x="65" y="3" width="1" height="6" fill="#475569" />
            <rect x="74" y="3" width="1" height="6" fill="#475569" />
            {/* Optical Glass Element */}
            <rect x="67" y="3" width="6" height="6" fill="#1E3A8A" />
            <rect x="68" y="4" width="4" height="4" fill="#38BDF8" />
            <rect x="68" y="4" width="2" height="2" fill="#FFFFFF" />
          </g>

          {/* ============================================================
              CAMERA SHUTTER FLASH STARBURST
              ============================================================ */}
          {flashActive && (
            <g>
              <rect x="69" y="8" width="2" height="8" fill="#FDE047" />
              <rect x="69" y="30" width="2" height="8" fill="#FDE047" />
              <rect x="53" y="22" width="9" height="2" fill="#FDE047" />
              <rect x="78" y="22" width="9" height="2" fill="#FDE047" />
              <rect x="59" y="13" width="4" height="4" fill="#FEF08A" />
              <rect x="77" y="13" width="4" height="4" fill="#FEF08A" />
              <rect x="59" y="29" width="4" height="4" fill="#FEF08A" />
              <rect x="77" y="29" width="4" height="4" fill="#FEF08A" />
              <rect x="65" y="18" width="10" height="10" fill="#FFFFFF" opacity="0.95" />
            </g>
          )}
        </g>
      </svg>
    </div>
  );
};
