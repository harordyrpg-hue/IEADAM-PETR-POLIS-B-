import React, { useEffect, useState } from 'react';

interface PixelPersonProps {
  x: number;
  y?: number;
  shirtMain: string;
  shirtDark: string;
  shirtLight: string;
  hairColor: string;
  hairHighlight: string;
  pose: 'worship' | 'walk_left' | 'walk_right' | 'camera';
  frame: number;
  facing?: 'left' | 'right';
}

const PixelStageCharacter: React.FC<PixelPersonProps> = ({
  x,
  y = 0,
  shirtMain,
  shirtDark,
  shirtLight,
  hairColor,
  hairHighlight,
  pose,
  frame,
  facing = 'left',
}) => {
  const walkStep = frame % 4;
  const sway = frame % 8 < 4 ? 0 : -1;
  const bounce = pose === 'walk_left' || pose === 'walk_right' ? (walkStep % 2 === 0 ? 0 : -1) : 0;

  return (
    <g transform={`translate(${Math.round(x)}, ${Math.round(y + bounce)})`}>
      {/* Ground Shadow */}
      <rect x="-5" y="38" width="11" height="2" fill="#CBD5E1" />

      {/* Legs & Shoes */}
      {pose === 'walk_left' || pose === 'walk_right' ? (
        walkStep % 2 === 0 ? (
          <>
            <rect x="-4" y="29" width="3" height="8" fill="#0F172A" />
            <rect x="2" y="29" width="3" height="8" fill="#1E293B" />
            <rect x="-5" y="37" width="4" height="2" fill="#F59E0B" />
            <rect x="2" y="37" width="4" height="2" fill="#D97706" />
          </>
        ) : (
          <>
            <rect x="-2" y="29" width="3" height="9" fill="#0F172A" />
            <rect x="0" y="29" width="3" height="8" fill="#334155" />
            <rect x="-2" y="37" width="4" height="2" fill="#F59E0B" />
            <rect x="1" y="36" width="4" height="2" fill="#D97706" />
          </>
        )
      ) : (
        <>
          <rect x="-3" y="29" width="3" height="8" fill="#0F172A" />
          <rect x="1" y="29" width="3" height="8" fill="#1E293B" />
          <rect x="-4" y="37" width="4" height="2" fill="#334155" />
          <rect x="1" y="37" width="4" height="2" fill="#334155" />
          <rect x="-4" y="38" width="4" height="1" fill="#FFFFFF" />
          <rect x="1" y="38" width="4" height="1" fill="#FFFFFF" />
        </>
      )}

      {/* Torso */}
      <rect x="-4" y="18" width="9" height="11" fill={shirtDark} />
      <rect x="-3" y="18" width="7" height="10" fill={shirtMain} />
      <rect x="-1" y="19" width="3" height="8" fill={shirtLight} opacity="0.6" />

      {/* Camera Strap when photographer or carrying camera */}
      {(pose === 'camera' || pose === 'walk_left' || pose === 'walk_right') && (
        <rect x="-2" y="18" width="2" height="6" fill="#78350F" />
      )}

      {/* Arms by Pose */}
      {pose === 'worship' && (
        <>
          {/* Left Arm Raised in Worship */}
          <rect x="-7" y={10 + sway} width="3" height="9" fill={shirtMain} />
          <rect x="-7" y={8 + sway} width="3" height="3" fill="#F3C6A5" />
          <rect x="-8" y={7 + sway} width="2" height="2" fill="#FDE6D4" />

          {/* Right Arm Raised in Worship */}
          <rect x="5" y={10 - sway} width="3" height="9" fill={shirtDark} />
          <rect x="5" y={8 - sway} width="3" height="3" fill="#F3C6A5" />
          <rect x="7" y={7 - sway} width="2" height="2" fill="#FDE6D4" />
        </>
      )}

      {pose === 'camera' && (
        <>
          {/* Photographer Holding Detailed Pixel DSLR Aiming Left */}
          <rect x="-9" y="19" width="6" height="3" fill={shirtMain} />
          <rect x="-11" y="19" width="3" height="2" fill="#F3C6A5" />
          {/* DSLR Body */}
          <rect x="-16" y="13" width="9" height="7" fill="#09090B" />
          <rect x="-15" y="14" width="7" height="5" fill="#18181B" />
          {/* Pentaprism & Shutter */}
          <rect x="-13" y="11" width="4" height="2" fill="#27272A" />
          <rect x="-15" y="12" width="2" height="1" fill="#F59E0B" />
          {/* Lens pointing left */}
          <rect x="-21" y="14" width="5" height="5" fill="#334155" />
          <rect x="-20" y="14" width="2" height="5" fill="#64748B" />
          <rect x="-22" y="15" width="1" height="3" fill="#38BDF8" />
        </>
      )}

      {(pose === 'walk_left' || pose === 'walk_right') && (
        <>
          {/* Walking while carrying camera */}
          <rect
            x={facing === 'left' ? -6 : 5}
            y="19"
            width="3"
            height="6"
            fill={shirtMain}
          />
          <rect
            x={facing === 'left' ? -8 : 6}
            y="24"
            width="3"
            height="3"
            fill="#F3C6A5"
          />
          {/* Handheld DSLR ready */}
          <rect
            x={facing === 'left' ? -12 : 7}
            y="22"
            width="6"
            height="5"
            fill="#09090B"
          />
          <rect
            x={facing === 'left' ? -14 : 13}
            y="23"
            width="2"
            height="3"
            fill="#38BDF8"
          />
        </>
      )}

      {/* Neck & Head */}
      <rect x="-1" y="16" width="3" height="2" fill="#D99B72" />
      <rect x="-4" y="7" width="9" height="9" fill="#F3C6A5" />
      <rect x="-3" y="8" width="7" height="7" fill="#FDE6D4" />

      {/* Hair */}
      <rect x="-5" y="5" width="11" height="4" fill={hairColor} />
      <rect x="-3" y="4" width="7" height="2" fill={hairHighlight} />
      <rect
        x={facing === 'left' ? 3 : -5}
        y="8"
        width="3"
        height="4"
        fill={hairColor}
      />

      {/* Eyes */}
      {facing === 'left' ? (
        <>
          <rect x="-3" y="11" width="1" height="2" fill="#1E293B" />
          <rect x="0" y="11" width="1" height="2" fill="#1E293B" />
        </>
      ) : (
        <>
          <rect x="0" y="11" width="1" height="2" fill="#1E293B" />
          <rect x="3" y="11" width="1" height="2" fill="#1E293B" />
        </>
      )}
      {/* Peaceful Smile */}
      <rect x="-1" y="14" width="3" height="1" fill="#9F6444" />
    </g>
  );
};

/**
 * Animated Pixel Worship & Media Relay Strip:
 * - Two people worship God with raised hands
 * - A photographer arrives with a camera, takes 2 flash photos, then joins worship
 * - Another arrives, swaps places with the one who was worshipping, and the relay continues seamlessly
 */
export const PixelWorshipMediaStrip: React.FC<{ className?: string }> = ({
  className = 'w-full',
}) => {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setTick(19);
      return;
    }

    const id = window.setInterval(() => {
      setTick((prev) => (prev < 74 ? prev + 1 : 75 + ((prev - 75 + 1) % 100)));
    }, 115);

    return () => window.clearInterval(id);
  }, []);

  // Phase 1 (tick 0..74): Initial arrival of P1 -> 2 flashes -> P1 joins worship -> P2 arrives
  // Phase 2 (tick 75..174, loopTick 0..99): Continuous swap relay between P2 and P1!
  const isLoop = tick >= 75;
  const loopTick = isLoop ? (tick - 75) % 100 : 0;

  let p1X = 128;
  let p1Pose: PixelPersonProps['pose'] = 'walk_left';
  let p1Facing: 'left' | 'right' = 'left';

  let p2Visible = false;
  let p2X = 250;
  let p2Pose: PixelPersonProps['pose'] = 'walk_left';
  let p2Facing: 'left' | 'right' = 'left';

  let flashActive = false;
  let flashOriginX = 112;

  if (!isLoop) {
    if (tick <= 16) {
      // P1 walks in from right with camera
      const t = tick / 16;
      p1X = 248 - t * (248 - 134);
      p1Pose = 'walk_left';
    } else if (tick <= 36) {
      // P1 stops and shoots 2 flashes
      p1X = 134;
      p1Pose = 'camera';
      flashOriginX = 110;
      flashActive = (tick >= 19 && tick <= 22) || (tick >= 28 && tick <= 31);
    } else if (tick <= 50) {
      // P1 walks to worship spot beside the two worshippers
      const t = (tick - 36) / 14;
      p1X = 134 - t * (134 - 96);
      p1Pose = 'walk_left';
    } else {
      // P1 raises hands worshipping together with them!
      p1X = 96;
      p1Pose = 'worship';
      p1Facing = 'left';

      // At tick 58..74, P2 walks in from right with camera!
      if (tick >= 58) {
        p2Visible = true;
        const t = (tick - 58) / 16;
        p2X = 248 - t * (248 - 138);
        p2Pose = 'walk_left';
      }
    }
  } else {
    p2Visible = true;

    if (loopTick <= 19) {
      // P2 at x=138 takes 2 flash photos while P1 worships at x=96
      p1X = 96;
      p1Pose = 'worship';
      p2X = 138;
      p2Pose = 'camera';
      flashOriginX = 114;
      flashActive =
        (loopTick >= 3 && loopTick <= 6) || (loopTick >= 12 && loopTick <= 15);
    } else if (loopTick <= 35) {
      // SWAP 1: P2 walks to worship (138 -> 96), P1 walks back with camera (96 -> 138)
      const t = (loopTick - 20) / 15;
      p2X = 138 - t * (138 - 96);
      p2Pose = 'walk_left';
      p2Facing = 'left';
      p1X = 96 + t * (138 - 96);
      p1Pose = 'walk_right';
      p1Facing = 'right';
    } else if (loopTick <= 49) {
      // P2 worships at x=96, P1 settles at x=138 facing left
      p2X = 96;
      p2Pose = 'worship';
      p1X = 138;
      p1Pose = 'camera';
      p1Facing = 'left';
    } else if (loopTick <= 69) {
      // P1 at x=138 takes 2 flash photos while P2 worships at x=96
      p2X = 96;
      p2Pose = 'worship';
      p1X = 138;
      p1Pose = 'camera';
      flashOriginX = 114;
      flashActive =
        (loopTick >= 53 && loopTick <= 56) || (loopTick >= 62 && loopTick <= 65);
    } else if (loopTick <= 85) {
      // SWAP 2: P1 walks to worship (138 -> 96), P2 walks back with camera (96 -> 138)
      const t = (loopTick - 70) / 15;
      p1X = 138 - t * (138 - 96);
      p1Pose = 'walk_left';
      p1Facing = 'left';
      p2X = 96 + t * (138 - 96);
      p2Pose = 'walk_right';
      p2Facing = 'right';
    } else {
      // P1 worships at x=96, P2 settles at x=138 ready to shoot again at loopTick 0!
      p1X = 96;
      p1Pose = 'worship';
      p2X = 138;
      p2Pose = 'camera';
      p2Facing = 'left';
    }
  }

  return (
    <div
      className={`relative bg-gradient-to-b from-[#EEF2FF] via-[#F8FAFC] to-[#E2E8F0] border-y-2 border-indigo-200 overflow-hidden ${className}`}
    >
      <svg
        viewBox="0 0 240 46"
        shapeRendering="crispEdges"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-24 sm:h-28 block"
        role="img"
        aria-label="Animação em pixel art de pessoas adorando a Deus enquanto integrantes da mídia alternam tirando fotos com flash e adorando juntos"
      >
        {/* Sanctuary / Studio Light Backdrop */}
        <rect x="0" y="0" width="240" height="39" fill="#EEF2FF" />
        {/* Warm Light Beams from Top */}
        <polygon points="24,0 64,0 82,39 10,39" fill="#FEF9C3" opacity="0.45" />
        <polygon points="84,0 120,0 132,39 74,39" fill="#E0F2FE" opacity="0.55" />

        {/* Subtle Sanctuary Cross / Window Silhouette on Left Wall */}
        <rect x="46" y="4" width="2" height="10" fill="#C7D2FE" opacity="0.65" />
        <rect x="43" y="7" width="8" height="2" fill="#C7D2FE" opacity="0.65" />

        {/* Stage Floor */}
        <rect x="0" y="39" width="240" height="1" fill="#94A3B8" />
        <rect x="0" y="40" width="240" height="6" fill="#CBD5E1" />

        {/* Subtle Musical / Praise Glow Pixels above worshippers */}
        <g opacity={tick % 8 < 5 ? 0.85 : 0.45}>
          <rect x="33" y="3" width="2" height="2" fill="#F59E0B" />
          <rect x="35" y="2" width="2" height="2" fill="#F59E0B" />
          <rect x="65" y="4" width="2" height="2" fill="#4F46E5" />
          <rect x="67" y="3" width="2" height="2" fill="#4F46E5" />
        </g>

        {/* Camera Flash Screen Illumination Overlay */}
        {flashActive && (
          <rect x="0" y="0" width="240" height="46" fill="#FFFFFF" opacity="0.42" />
        )}

        {/* Fixed Worshipper 1 */}
        <PixelStageCharacter
          x={38}
          y={0}
          shirtMain="#4F46E5"
          shirtDark="#3730A3"
          shirtLight="#818CF8"
          hairColor="#1C1917"
          hairHighlight="#44403C"
          pose="worship"
          frame={tick}
          facing="right"
        />

        {/* Fixed Worshipper 2 */}
        <PixelStageCharacter
          x={66}
          y={0}
          shirtMain="#0284C7"
          shirtDark="#0369A1"
          shirtLight="#38BDF8"
          hairColor="#292524"
          hairHighlight="#57534E"
          pose="worship"
          frame={tick + 3}
          facing="right"
        />

        {/* Rotating Media Team Member 1 (Amber Jacket) */}
        <PixelStageCharacter
          x={p1X}
          y={0}
          shirtMain="#D97706"
          shirtDark="#B45309"
          shirtLight="#FCD34D"
          hairColor="#0F172A"
          hairHighlight="#334155"
          pose={p1Pose}
          frame={tick + 1}
          facing={p1Facing}
        />

        {/* Rotating Media Team Member 2 (Emerald Hoodie) */}
        {p2Visible && (
          <PixelStageCharacter
            x={p2X}
            y={1}
            shirtMain="#059669"
            shirtDark="#047857"
            shirtLight="#34D399"
            hairColor="#1E293B"
            hairHighlight="#475569"
            pose={p2Pose}
            frame={tick + 2}
            facing={p2Facing}
          />
        )}

        {/* Crisp Pixel Camera Flash Starburst */}
        {flashActive && (
          <g>
            <rect x={flashOriginX} y="8" width="2" height="4" fill="#FDE047" />
            <rect x={flashOriginX} y="19" width="2" height="4" fill="#FDE047" />
            <rect x={flashOriginX - 6} y="14" width="4" height="2" fill="#FDE047" />
            <rect x={flashOriginX + 4} y="14" width="4" height="2" fill="#FDE047" />
            <rect x={flashOriginX - 2} y="12" width="6" height="6" fill="#FFFFFF" />
          </g>
        )}

        {/* Right Side Studio Gear Bag Accent */}
        <rect x="208" y="34" width="12" height="5" fill="#1E293B" />
        <rect x="210" y="35" width="8" height="1" fill="#F59E0B" />
      </svg>
    </div>
  );
};
