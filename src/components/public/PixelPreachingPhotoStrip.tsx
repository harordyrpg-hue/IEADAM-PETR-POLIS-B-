import React, { useEffect, useState } from 'react';

/**
 * Animated Pixel Strip for Identification Page:
 * - Pastor on a wooden pulpit preaching expressively
 * - Media photographer walks in, snaps two flash photos, then sits down on a chair to listen to the sermon
 */
export const PixelPreachingPhotoStrip: React.FC<{ className?: string }> = ({
  className = 'w-full',
}) => {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setTick(25);
      return;
    }

    const id = window.setInterval(() => {
      setTick((prev) => (prev + 1) % 96);
    }, 115);

    return () => window.clearInterval(id);
  }, []);

  // Timeline (96 ticks ~ 11s seamless loop):
  // 0..18: Photographer walks in from right (236 -> 114) holding DSLR
  // 19..38: Stops at 114 facing left toward Pastor, snaps 2 flash photos (22..25 and 31..34)
  // 39..55: Turns right and walks to chair (114 -> 174)
  // 56..83: Sits on chair at x=174 facing left listening attentively to the preaching
  // 84..95: Stands up and walks off right (174 -> 240) to repeat seamlessly
  let photoX = 114;
  let pose: 'walk_left' | 'camera' | 'walk_right' | 'sit' = 'walk_left';
  let flashActive = false;

  if (tick <= 18) {
    const t = tick / 18;
    photoX = 238 - t * (238 - 114);
    pose = 'walk_left';
  } else if (tick <= 38) {
    photoX = 114;
    pose = 'camera';
    flashActive = (tick >= 22 && tick <= 25) || (tick >= 31 && tick <= 34);
  } else if (tick <= 55) {
    const t = (tick - 38) / 17;
    photoX = 114 + t * (174 - 114);
    pose = 'walk_right';
  } else if (tick <= 83) {
    photoX = 174;
    pose = 'sit';
  } else {
    const t = (tick - 84) / 11;
    photoX = 174 + t * (244 - 174);
    pose = 'walk_right';
  }

  const walkStep = tick % 4;
  const bounce = pose === 'walk_left' || pose === 'walk_right' ? (walkStep % 2 === 0 ? 0 : -1) : 0;
  const pastorGesture = Math.floor(tick / 4) % 3; // 0 = arm mid, 1 = arm raised preaching, 2 = pointing
  const sitNod = pose === 'sit' && Math.floor(tick / 6) % 2 === 1 ? 1 : 0;

  return (
    <div className={`relative bg-gradient-to-b from-[#EEF2FF] via-[#F8FAFC] to-[#E2E8F0] border-y-2 border-indigo-200 overflow-hidden ${className}`}>
      <svg
        viewBox="0 0 240 48"
        shapeRendering="crispEdges"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-24 sm:h-28 block"
        role="img"
        aria-label="Animação em pixel art de um pastor pregando no púlpito enquanto o fotógrafo chega, tira fotos com flash e depois senta-se para ouvir a pregação"
      >
        {/* Sanctuary Backdrop */}
        <rect x="0" y="0" width="240" height="41" fill="#EEF2FF" />
        {/* Warm Pulpit Spotlight */}
        <polygon points="24,0 64,0 76,41 12,41" fill="#FEF9C3" opacity="0.5" />
        {/* Sanctuary Wall Cross */}
        <rect x="42" y="3" width="2" height="10" fill="#C7D2FE" opacity="0.7" />
        <rect x="39" y="6" width="8" height="2" fill="#C7D2FE" opacity="0.7" />

        {/* Elevated Altar Platform on Left */}
        <rect x="0" y="38" width="90" height="3" fill="#CBD5E1" />
        <rect x="0" y="37" width="90" height="1" fill="#94A3B8" />

        {/* Sanctuary Floor */}
        <rect x="0" y="41" width="240" height="1" fill="#94A3B8" />
        <rect x="0" y="42" width="240" height="6" fill="#CBD5E1" />

        {/* Screen Flash Overlay */}
        {flashActive && (
          <rect x="0" y="0" width="240" height="48" fill="#FFFFFF" opacity="0.45" />
        )}

        {/* ============================================================
            1. PASTOR PREACHING BEHIND WOODEN PULPIT (LEFT)
            ============================================================ */}
        <g transform="translate(42, 0)">
          {/* Legs behind pulpit */}
          <rect x="-4" y="29" width="3" height="8" fill="#0F172A" />
          <rect x="1" y="29" width="3" height="8" fill="#1E293B" />

          {/* Suit Jacket & Tie */}
          <rect x="-5" y="17" width="11" height="12" fill="#0F172A" />
          <rect x="-4" y="18" width="9" height="10" fill="#1E293B" />
          <rect x="-1" y="18" width="3" height="7" fill="#FFFFFF" />
          <rect x="0" y="19" width="1" height="5" fill="#4F46E5" />

          {/* Head & Beard/Hair */}
          <rect x="-4" y="7" width="9" height="9" fill="#F3C6A5" />
          <rect x="-3" y="8" width="7" height="7" fill="#FDE6D4" />
          <rect x="-5" y="5" width="10" height="4" fill="#1C1917" />
          <rect x="-3" y="4" width="6" height="2" fill="#44403C" />
          {/* Eyes facing right toward congregation */}
          <rect x="0" y="11" width="1" height="2" fill="#1E293B" />
          <rect x="3" y="11" width="1" height="2" fill="#1E293B" />
          {/* Speaking Mouth */}
          <rect x="1" y="14" width={pastorGesture === 1 ? 2 : 1} height="1" fill="#9F6444" />

          {/* Animated Preaching Arm */}
          {pastorGesture === 1 ? (
            <>
              <rect x="5" y="12" width="3" height="7" fill="#1E293B" />
              <rect x="6" y="10" width="3" height="3" fill="#F3C6A5" />
            </>
          ) : pastorGesture === 2 ? (
            <>
              <rect x="5" y="17" width="6" height="3" fill="#1E293B" />
              <rect x="11" y="17" width="2" height="2" fill="#F3C6A5" />
            </>
          ) : (
            <>
              <rect x="5" y="18" width="4" height="4" fill="#1E293B" />
              <rect x="8" y="20" width="2" height="2" fill="#F3C6A5" />
            </>
          )}

          {/* Wooden Pulpit Stand in Front of Pastor */}
          <rect x="7" y="21" width="14" height="3" fill="#78350F" />
          <rect x="9" y="24" width="10" height="13" fill="#92400E" />
          <rect x="10" y="25" width="8" height="11" fill="#78350F" />
          {/* Small Gold Cross on Pulpit */}
          <rect x="13" y="27" width="2" height="6" fill="#F59E0B" />
          <rect x="12" y="29" width="4" height="1" fill="#F59E0B" />
          {/* Pulpit Base */}
          <rect x="7" y="36" width="14" height="2" fill="#451A03" />
          {/* Open Bible + Gooseneck Mic on Top */}
          <rect x="9" y="19" width="9" height="2" fill="#FFFFFF" />
          <rect x="13" y="20" width="1" height="1" fill="#CBD5E1" />
          <rect x="8" y="16" width="1" height="5" fill="#1E293B" />
          <rect x="6" y="15" width="2" height="2" fill="#09090B" />
        </g>

        {/* ============================================================
            2. CONGREGATION CHAIR ON RIGHT (FACING LEFT TOWARD PULPIT)
            ============================================================ */}
        <g transform="translate(174, 0)">
          {/* Chair Shadow */}
          <rect x="-5" y="40" width="12" height="2" fill="#CBD5E1" />
          {/* Chair Frame (Indigo Cushion, Backrest on Right) */}
          <rect x="-4" y="31" width="9" height="3" fill="#312E81" />
          <rect x="-4" y="30" width="9" height="2" fill="#4F46E5" />
          <rect x="3" y="20" width="3" height="12" fill="#312E81" />
          <rect x="3" y="21" width="2" height="9" fill="#4F46E5" />
          {/* Chair Legs */}
          <rect x="-4" y="34" width="2" height="7" fill="#334155" />
          <rect x="4" y="34" width="2" height="7" fill="#334155" />
        </g>

        {/* ============================================================
            3. PHOTOGRAPHER (WALKS IN -> FLASHES -> SITS ON CHAIR)
            ============================================================ */}
        {pose === 'sit' ? (
          /* Seated Photographer on Chair at x=174 facing Left */
          <g transform={`translate(${Math.round(photoX)}, 0)`}>
            {/* Bent Seated Legs & Feet on Floor */}
            <rect x="-7" y="28" width="10" height="4" fill="#0F172A" />
            <rect x="-8" y="31" width="4" height="8" fill="#1E293B" />
            <rect x="-10" y="39" width="5" height="2" fill="#334155" />
            <rect x="-10" y="40" width="5" height="1" fill="#FFFFFF" />

            {/* Torso Leaning Slightly Attentively */}
            <rect x="-3" y="18" width="7" height="11" fill="#B45309" />
            <rect x="-2" y="18" width="5" height="10" fill="#D97706" />
            {/* Camera Resting on Lap / Strap */}
            <rect x="-6" y="26" width="6" height="4" fill="#09090B" />
            <rect x="-8" y="27" width="2" height="2" fill="#38BDF8" />
            <rect x="-2" y="19" width="2" height="7" fill="#78350F" />
            {/* Arms Resting on Lap */}
            <rect x="-4" y="22" width="4" height="4" fill="#D97706" />
            <rect x="-6" y="24" width="3" height="2" fill="#F3C6A5" />

            {/* Head Nodding Gently Listening */}
            <g transform={`translate(0, ${sitNod})`}>
              <rect x="-1" y="16" width="3" height="2" fill="#D99B72" />
              <rect x="-4" y="7" width="8" height="9" fill="#F3C6A5" />
              <rect x="-3" y="8" width="6" height="7" fill="#FDE6D4" />
              <rect x="-4" y="5" width="9" height="4" fill="#0F172A" />
              <rect x="2" y="8" width="3" height="4" fill="#0F172A" />
              <rect x="-3" y="11" width="1" height="2" fill="#1E293B" />
              <rect x="0" y="11" width="1" height="2" fill="#1E293B" />
              <rect x="-2" y="14" width="2" height="1" fill="#9F6444" />
            </g>
          </g>
        ) : (
          /* Standing / Walking / Shooting Photographer */
          <g transform={`translate(${Math.round(photoX)}, ${Math.round(bounce)})`}>
            <rect x="-5" y="40" width="11" height="2" fill="#CBD5E1" />

            {/* Legs */}
            {pose === 'walk_left' || pose === 'walk_right' ? (
              walkStep % 2 === 0 ? (
                <>
                  <rect x="-4" y="31" width="3" height="8" fill="#0F172A" />
                  <rect x="2" y="31" width="3" height="8" fill="#1E293B" />
                  <rect x="-5" y="39" width="4" height="2" fill="#334155" />
                  <rect x="2" y="39" width="4" height="2" fill="#1E293B" />
                </>
              ) : (
                <>
                  <rect x="-2" y="31" width="3" height="9" fill="#0F172A" />
                  <rect x="0" y="31" width="3" height="8" fill="#334155" />
                  <rect x="-2" y="39" width="4" height="2" fill="#334155" />
                  <rect x="1" y="38" width="4" height="2" fill="#1E293B" />
                </>
              )
            ) : (
              <>
                <rect x="-3" y="31" width="3" height="8" fill="#0F172A" />
                <rect x="1" y="31" width="3" height="8" fill="#1E293B" />
                <rect x="-4" y="39" width="4" height="2" fill="#334155" />
                <rect x="1" y="39" width="4" height="2" fill="#334155" />
              </>
            )}

            {/* Torso (Amber Media Shirt) */}
            <rect x="-4" y="20" width="9" height="11" fill="#B45309" />
            <rect x="-3" y="20" width="7" height="10" fill="#D97706" />
            <rect x="-2" y="20" width="2" height="6" fill="#78350F" />

            {/* Camera & Arms */}
            {pose === 'camera' ? (
              <>
                <rect x="-9" y="21" width="6" height="3" fill="#D97706" />
                <rect x="-11" y="21" width="3" height="2" fill="#F3C6A5" />
                {/* DSLR Raised */}
                <rect x="-16" y="15" width="9" height="7" fill="#09090B" />
                <rect x="-15" y="16" width="7" height="5" fill="#18181B" />
                <rect x="-13" y="13" width="4" height="2" fill="#27272A" />
                <rect x="-15" y="14" width="2" height="1" fill="#F59E0B" />
                <rect x="-21" y="16" width="5" height="5" fill="#334155" />
                <rect x="-22" y="17" width="1" height="3" fill="#38BDF8" />
              </>
            ) : (
              <>
                <rect
                  x={pose === 'walk_right' ? 4 : -6}
                  y="21"
                  width="3"
                  height="6"
                  fill="#D97706"
                />
                <rect
                  x={pose === 'walk_right' ? 5 : -8}
                  y="26"
                  width="3"
                  height="3"
                  fill="#F3C6A5"
                />
                <rect
                  x={pose === 'walk_right' ? 6 : -12}
                  y="24"
                  width="6"
                  height="5"
                  fill="#09090B"
                />
                <rect
                  x={pose === 'walk_right' ? 12 : -14}
                  y="25"
                  width="2"
                  height="3"
                  fill="#38BDF8"
                />
              </>
            )}

            {/* Head */}
            <rect x="-1" y="18" width="3" height="2" fill="#D99B72" />
            <rect x="-4" y="9" width="9" height="9" fill="#F3C6A5" />
            <rect x="-3" y="10" width="7" height="7" fill="#FDE6D4" />
            <rect x="-5" y="7" width="11" height="4" fill="#0F172A" />
            <rect x="-3" y="6" width="7" height="2" fill="#334155" />

            {pose === 'walk_right' ? (
              <>
                <rect x="0" y="13" width="1" height="2" fill="#1E293B" />
                <rect x="3" y="13" width="1" height="2" fill="#1E293B" />
                <rect x="-5" y="10" width="3" height="4" fill="#0F172A" />
              </>
            ) : (
              <>
                <rect x="-3" y="13" width="1" height="2" fill="#1E293B" />
                <rect x="0" y="13" width="1" height="2" fill="#1E293B" />
                <rect x="3" y="10" width="3" height="4" fill="#0F172A" />
              </>
            )}
            <rect x="-1" y="16" width="3" height="1" fill="#9F6444" />
          </g>
        )}

        {/* Camera Flash Starburst toward Pulpit */}
        {flashActive && (
          <g>
            <rect x="90" y="10" width="2" height="4" fill="#FDE047" />
            <rect x="90" y="21" width="2" height="4" fill="#FDE047" />
            <rect x="84" y="16" width="4" height="2" fill="#FDE047" />
            <rect x="94" y="16" width="4" height="2" fill="#FDE047" />
            <rect x="88" y="14" width="6" height="6" fill="#FFFFFF" />
          </g>
        )}
      </svg>
    </div>
  );
};
