import React, { useEffect, useState } from 'react';

interface YouthSpec {
  x: number;
  shirt: string;
  shirtDark: string;
  hair: string;
  isGirl?: boolean;
  offset: number;
}

const YOUTH_GROUP: YouthSpec[] = [
  { x: 22, shirt: '#2563EB', shirtDark: '#1D4ED8', hair: '#1C1917', offset: 0 },
  { x: 42, shirt: '#E11D48', shirtDark: '#BE123C', hair: '#451A03', isGirl: true, offset: 1 },
  { x: 62, shirt: '#059669', shirtDark: '#047857', hair: '#0F172A', offset: 2 },
  { x: 82, shirt: '#9333EA', shirtDark: '#7E22CE', hair: '#292524', isGirl: true, offset: 1 },
  { x: 102, shirt: '#0284C7', shirtDark: '#0369A1', hair: '#18181B', offset: 0 },
];

/**
 * Animated Pixel Strip for Questions Page:
 * - Several youths (boys & girls) on the left
 * - Couple of youth leaders (male & female) on the right
 * - Leaders first look at each other, then turn to the youths and shout "Se não tem sacrifício não há?" (small pixel text, no bubble)
 * - Youths jump/raise hands and respond with one shared pixel text "Fire!" above the whole youth group
 */
export const PixelYouthFireStrip: React.FC<{ className?: string }> = ({
  className = 'w-full',
}) => {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setTick(66);
      return;
    }

    const id = window.setInterval(() => {
      setTick((prev) => (prev + 1) % 96);
    }, 115);

    return () => window.clearInterval(id);
  }, []);

  // Timeline (96 ticks ~ 11s loop):
  // 0..20: Couple of leaders look at each other & smile warmly (male faces right, female faces left)
  // 21..56: Both leaders turn left toward the youth and shout "Se não tem sacrifício não há?" (shown 24..54)
  // 57..87: All youths raise arms / jump cheering "Fire!" (shown 58..85)
  // 88..95: Settle back smoothly to repeat
  const coupleLookingEachOther = tick <= 20;
  const leadersSpeaking = tick >= 24 && tick <= 54;
  const youthCheering = tick >= 57 && tick <= 86;

  const maleFacing: 'left' | 'right' = coupleLookingEachOther ? 'right' : 'left';
  const femaleFacing: 'left' | 'right' = 'left';

  return (
    <div
      className={`relative bg-gradient-to-b from-[#FFFBEB] via-[#EEF2FF] to-[#E2E8F0] border-y-2 border-indigo-200 overflow-hidden ${className}`}
    >
      <svg
        viewBox="0 0 240 52"
        shapeRendering="crispEdges"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-28 sm:h-32 block"
        role="img"
        aria-label='Animação em pixel art de jovens e casal de líderes: líderes se olham, viram para os jovens e gritam "Se não tem sacrifício não há?", e os jovens respondem "Fire!"'
      >
        {/* Backdrop Sky & Subtle Warm Glow */}
        <rect x="0" y="0" width="240" height="44" fill="#EEF2FF" />
        <rect x="0" y="34" width="240" height="10" fill="#E0E7FF" />
        <rect x="0" y="44" width="240" height="1" fill="#94A3B8" />
        <rect x="0" y="45" width="240" height="7" fill="#CBD5E1" />

        {/* ============================================================
            1. YOUTH GROUP ON LEFT (BOYS & GIRLS)
            ============================================================ */}
        {YOUTH_GROUP.map((yKid, idx) => {
          const jump = youthCheering && (tick + idx) % 4 < 2 ? -2 : 0;
          const armUp = youthCheering;

          return (
            <g key={yKid.x} transform={`translate(${yKid.x}, ${jump})`}>
              {/* Shadow */}
              <rect x="-4" y={44 - jump} width="9" height="2" fill="#CBD5E1" />

              {/* Legs */}
              <rect x="-3" y="35" width="2" height="8" fill="#0F172A" />
              <rect x="1" y="35" width="2" height="8" fill="#1E293B" />
              <rect x="-4" y="43" width="3" height="2" fill="#334155" />
              <rect x="1" y="43" width="3" height="2" fill="#334155" />

              {/* Torso */}
              <rect x="-4" y="25" width="8" height="10" fill={yKid.shirtDark} />
              <rect x="-3" y="25" width="6" height="9" fill={yKid.shirt} />

              {/* Arms */}
              {armUp ? (
                <>
                  <rect x="-6" y="18" width="2" height="8" fill={yKid.shirt} />
                  <rect x="-6" y="16" width="2" height="2" fill="#F3C6A5" />
                  <rect x="4" y="18" width="2" height="8" fill={yKid.shirtDark} />
                  <rect x="4" y="16" width="2" height="2" fill="#F3C6A5" />
                </>
              ) : (
                <>
                  <rect x="-5" y="26" width="2" height="6" fill={yKid.shirtDark} />
                  <rect x="3" y="26" width="2" height="6" fill={yKid.shirt} />
                </>
              )}

              {/* Head */}
              <rect x="-3" y="16" width="7" height="8" fill="#F3C6A5" />
              <rect x="-2" y="17" width="5" height="6" fill="#FDE6D4" />

              {/* Hair (Girl vs Boy silhouettes) */}
              {yKid.isGirl ? (
                <>
                  <rect x="-4" y="14" width="9" height="4" fill={yKid.hair} />
                  <rect x="-5" y="16" width="2" height="7" fill={yKid.hair} />
                  <rect x="-6" y="18" width="2" height="4" fill={yKid.hair} />
                </>
              ) : (
                <>
                  <rect x="-4" y="14" width="9" height="3" fill={yKid.hair} />
                  <rect x="-3" y="13" width="6" height="2" fill={yKid.hair} />
                </>
              )}

              {/* Eyes facing right toward leaders */}
              <rect x="0" y="19" width="1" height="2" fill="#1E293B" />
              <rect x="2" y="19" width="1" height="2" fill="#1E293B" />
              {/* Mouth (Open cheering when saying Fire!) */}
              <rect
                x="1"
                y="22"
                width={youthCheering ? 2 : 1}
                height="1"
                fill="#9F6444"
              />
            </g>
          );
        })}

        {/* Shared Pixel Flame Sparks & Single "Fire!" Text Above Entire Youth Group */}
        {youthCheering && (
          <g>
            {/* Tiny Pixel Flame Sparkles around youth */}
            <rect x="32" y="11" width="2" height="2" fill="#FF6B1A" />
            <rect x="92" y="11" width="2" height="2" fill="#F59E0B" />
            <rect x="61" y="12" width="2" height="2" fill="#EF4444" />

            <text
              x="62"
              y="9"
              textAnchor="middle"
              fill="#EA580C"
              fontSize="7.5"
              fontWeight="700"
              style={{ fontFamily: "'Silkscreen', 'JetBrains Mono', monospace" }}
            >
              Fire!
            </text>
          </g>
        )}

        {/* ============================================================
            2. LEADER COUPLE ON RIGHT (MALE LEADER & FEMALE LEADER)
            ============================================================ */}
        {/* Male Leader (x = 172) */}
        <g transform="translate(172, 0)">
          <rect x="-4" y="44" width="9" height="2" fill="#CBD5E1" />
          <rect x="-3" y="34" width="3" height="9" fill="#0F172A" />
          <rect x="1" y="34" width="3" height="9" fill="#1E293B" />
          <rect x="-4" y="43" width="4" height="2" fill="#1E293B" />
          <rect x="1" y="43" width="4" height="2" fill="#334155" />

          {/* Leader Jacket */}
          <rect x="-4" y="23" width="9" height="11" fill="#312E81" />
          <rect x="-3" y="23" width="7" height="10" fill="#4338CA" />
          <rect x="-1" y="24" width="3" height="8" fill="#FFFFFF" opacity="0.85" />

          {/* Arms */}
          {leadersSpeaking ? (
            <>
              <rect x="-8" y="21" width="5" height="3" fill="#4338CA" />
              <rect x="-9" y="19" width="3" height="3" fill="#F3C6A5" />
            </>
          ) : (
            <>
              <rect
                x={maleFacing === 'right' ? 4 : -5}
                y="24"
                width="2"
                height="7"
                fill="#312E81"
              />
            </>
          )}

          {/* Head */}
          <rect x="-3" y="14" width="7" height="9" fill="#F3C6A5" />
          <rect x="-2" y="15" width="5" height="7" fill="#FDE6D4" />
          <rect x="-4" y="12" width="9" height="3" fill="#18181B" />
          <rect x="-2" y="11" width="6" height="2" fill="#27272A" />

          {maleFacing === 'right' ? (
            <>
              <rect x="0" y="17" width="1" height="2" fill="#1E293B" />
              <rect x="3" y="17" width="1" height="2" fill="#1E293B" />
              <rect x="1" y="20" width="2" height="1" fill="#9F6444" />
            </>
          ) : (
            <>
              <rect x="-2" y="17" width="1" height="2" fill="#1E293B" />
              <rect x="1" y="17" width="1" height="2" fill="#1E293B" />
              <rect
                x="-1"
                y="20"
                width={leadersSpeaking ? 2 : 2}
                height={leadersSpeaking ? 2 : 1}
                fill="#9F6444"
              />
            </>
          )}
        </g>

        {/* Female Leader (x = 194) */}
        <g transform="translate(194, 0)">
          <rect x="-4" y="44" width="9" height="2" fill="#CBD5E1" />
          <rect x="-3" y="36" width="2" height="7" fill="#F3C6A5" />
          <rect x="1" y="36" width="2" height="7" fill="#F3C6A5" />
          <rect x="-4" y="43" width="3" height="2" fill="#D97706" />
          <rect x="1" y="43" width="3" height="2" fill="#D97706" />

          {/* Dress / Blazer */}
          <rect x="-4" y="23" width="9" height="9" fill="#B45309" />
          <rect x="-3" y="23" width="7" height="8" fill="#F59E0B" />
          <rect x="-5" y="31" width="11" height="5" fill="#1E293B" />

          {/* Arm shouting/encouraging */}
          {leadersSpeaking ? (
            <>
              <rect x="-8" y="20" width="4" height="3" fill="#F59E0B" />
              <rect x="-9" y="18" width="3" height="3" fill="#F3C6A5" />
            </>
          ) : (
            <rect x="-5" y="24" width="2" height="6" fill="#D97706" />
          )}

          {/* Head & Long Hair */}
          <rect x="-3" y="14" width="7" height="9" fill="#F3C6A5" />
          <rect x="-2" y="15" width="5" height="7" fill="#FDE6D4" />
          <rect x="-4" y="12" width="9" height="4" fill="#292524" />
          <rect x="2" y="14" width="3" height="9" fill="#292524" />
          <rect x="3" y="16" width="2" height="8" fill="#44403C" />

          {/* Facing left (looks at husband first, then turns/stays left facing youth) */}
          <rect x="-2" y="17" width="1" height="2" fill="#1E293B" />
          <rect x="1" y="17" width="1" height="2" fill="#1E293B" />
          <rect
            x="-1"
            y="20"
            width="2"
            height={leadersSpeaking ? 2 : 1}
            fill="#9F6444"
          />
        </g>

        {/* Small Heart / Glance Sparkle when Leaders Look at Each Other */}
        {coupleLookingEachOther && tick >= 5 && (
          <g>
            <rect x="181" y="10" width="2" height="2" fill="#F43F5E" />
            <rect x="184" y="10" width="2" height="2" fill="#F43F5E" />
            <rect x="181" y="12" width="5" height="2" fill="#F43F5E" />
            <rect x="182" y="14" width="3" height="1" fill="#F43F5E" />
          </g>
        )}

        {/* Small Pixel Text (No Speech Bubble!) Above Leaders Shouting */}
        {leadersSpeaking && (
          <g>
            <text
              x="182"
              y="6"
              textAnchor="middle"
              fill="#0F172A"
              fontSize="4.6"
              fontWeight="700"
              style={{ fontFamily: "'Silkscreen', 'JetBrains Mono', monospace" }}
            >
              Se não tem
            </text>
            <text
              x="182"
              y="11"
              textAnchor="middle"
              fill="#312E81"
              fontSize="4.6"
              fontWeight="700"
              style={{ fontFamily: "'Silkscreen', 'JetBrains Mono', monospace" }}
            >
              sacrifício não há?
            </text>
          </g>
        )}
      </svg>
    </div>
  );
};
