export type CharacterId =
  | 'maria'
  | 'gabriel'
  | 'jose'
  | 'jesus_bebe'
  | 'jesus'
  | 'pedro'
  | 'discipulo'
  | 'pastor'
  | 'adao'
  | 'eva'
  | 'judas'
  | 'pilatos'
  | 'barrabas'
  | 'soldado'
  | 'centuriao'
  | 'maria_madalena'
  | 'cego'
  | 'coxo'
  | 'povo'
  | 'morte'
  | 'visitante_fem'
  | 'visitante_masc';

export type CharacterPose =
  | 'idle'
  | 'walk'
  | 'run'
  | 'kneel'
  | 'pray'
  | 'arms_up'
  | 'fear'
  | 'bless'
  | 'sit'
  | 'sit_pulpit';

export type CharacterExpression = 'calm' | 'happy' | 'surprised' | 'sad' | 'afraid' | 'solemn';

export interface DrawCharacterOptions {
  x: number; // ground center X in 320x180 pixel space
  y: number; // ground foot Y in 320x180 pixel space
  scale?: number; // 1.0 = ~48px tall detailed indie pixel sprite; 1.5 = Until Then close-up (~72px)
  flip?: boolean; // false = facing right (3/4 profile), true = facing left
  pose?: CharacterPose;
  expression?: CharacterExpression;
  speaking?: boolean;
  frame?: number;
  tintVariant?: number;
  rimColor?: string; // atmospheric back/top rim light tint
}

interface CharacterPalette {
  skin: string;
  skinLight: string;
  skinShadow: string;
  hair: string;
  hairLight: string;
  hairDark: string;
  tunic: string;
  tunicLight: string;
  tunicShadow: string;
  mantle: string;
  mantleLight: string;
  mantleShadow: string;
  veil?: string;
  veilShadow?: string;
  beard?: boolean;
  halo?: boolean;
  wings?: boolean;
  romanArmor?: boolean;
  crown?: boolean;
  staff?: boolean;
  shepherdCrook?: boolean;
  hoodedDeath?: boolean;
  leafGarment?: boolean;
  modernGirl?: boolean;
  modernBoy?: boolean;
  hat?: boolean;
  longHair?: boolean;
}

const PALETTES: Record<CharacterId, CharacterPalette> = {
  maria: {
    skin: '#d99a6c',
    skinLight: '#efb78c',
    skinShadow: '#a66b43',
    hair: '#2b1b17',
    hairLight: '#4a3028',
    hairDark: '#170d0b',
    tunic: '#e8e0cf',
    tunicLight: '#faf5ea',
    tunicShadow: '#bfb5a1',
    mantle: '#2a5696',
    mantleLight: '#4375bd',
    mantleShadow: '#193563',
    veil: '#3264ad',
    veilShadow: '#1c3b6e',
  },
  gabriel: {
    skin: '#f2c39b',
    skinLight: '#ffe0c2',
    skinShadow: '#c78f63',
    hair: '#e0b858',
    hairLight: '#fef08a',
    hairDark: '#a67f2b',
    tunic: '#f8fafc',
    tunicLight: '#ffffff',
    tunicShadow: '#cbd5e1',
    mantle: '#fde047',
    mantleLight: '#fef9c3',
    mantleShadow: '#ca8a04',
    halo: true,
    wings: true,
    longHair: true,
  },
  jose: {
    skin: '#c7865a',
    skinLight: '#e0a277',
    skinShadow: '#915833',
    hair: '#3a2318',
    hairLight: '#5c3a29',
    hairDark: '#21120b',
    tunic: '#70533e',
    tunicLight: '#8f6c52',
    tunicShadow: '#4a3425',
    mantle: '#a67648',
    mantleLight: '#c4915e',
    mantleShadow: '#6e4a28',
    beard: true,
    staff: true,
  },
  jesus_bebe: {
    skin: '#f0b88f',
    skinLight: '#ffd9bd',
    skinShadow: '#c2865d',
    hair: '#4a2e20',
    hairLight: '#6b4531',
    hairDark: '#2b1810',
    tunic: '#f7f3e8',
    tunicLight: '#ffffff',
    tunicShadow: '#d1c7b2',
    mantle: '#fef3c7',
    mantleLight: '#fffbeb',
    mantleShadow: '#dec985',
    halo: true,
  },
  jesus: {
    skin: '#d49366',
    skinLight: '#ecb085',
    skinShadow: '#9e623a',
    hair: '#3b2115',
    hairLight: '#5e3725',
    hairDark: '#211009',
    tunic: '#f3ede2',
    tunicLight: '#ffffff',
    tunicShadow: '#c7beae',
    mantle: '#a12734',
    mantleLight: '#c93a49',
    mantleShadow: '#63141d',
    beard: true,
    halo: true,
    longHair: true,
  },
  pedro: {
    skin: '#c7885c',
    skinLight: '#e0a479',
    skinShadow: '#945b35',
    hair: '#42332b',
    hairLight: '#665146',
    hairDark: '#261c17',
    tunic: '#2b6b61',
    tunicLight: '#3d8c80',
    tunicShadow: '#19423c',
    mantle: '#8f5e39',
    mantleLight: '#b37a4e',
    mantleShadow: '#59371e',
    beard: true,
  },
  discipulo: {
    skin: '#d19266',
    skinLight: '#e8ae84',
    skinShadow: '#9e653f',
    hair: '#2b1d18',
    hairLight: '#4a332b',
    hairDark: '#170e0b',
    tunic: '#526487',
    tunicLight: '#6c81ab',
    tunicShadow: '#34415c',
    mantle: '#9c7b56',
    mantleLight: '#bd986e',
    mantleShadow: '#664d32',
    beard: true,
  },
  pastor: {
    skin: '#c28156',
    skinLight: '#db9c72',
    skinShadow: '#8f5631',
    hair: '#473931',
    hairLight: '#6e594d',
    hairDark: '#261e19',
    tunic: '#785a40',
    tunicLight: '#967354',
    tunicShadow: '#4d3724',
    mantle: '#bfa582',
    mantleLight: '#dbbfa0',
    mantleShadow: '#826b4e',
    beard: true,
    shepherdCrook: true,
  },
  adao: {
    skin: '#d49468',
    skinLight: '#ebb086',
    skinShadow: '#9e633b',
    hair: '#42281b',
    hairLight: '#69432f',
    hairDark: '#24140c',
    tunic: '#4a7c44',
    tunicLight: '#65a15e',
    tunicShadow: '#2b4f27',
    mantle: '#5d9154',
    mantleLight: '#7eb874',
    mantleShadow: '#385e32',
    leafGarment: true,
  },
  eva: {
    skin: '#e0a57b',
    skinLight: '#f7c199',
    skinShadow: '#ad724b',
    hair: '#361f16',
    hairLight: '#5c3829',
    hairDark: '#1c0f0a',
    tunic: '#4a7c44',
    tunicLight: '#65a15e',
    tunicShadow: '#2b4f27',
    mantle: '#6ea35f',
    mantleLight: '#8cc47c',
    mantleShadow: '#426b37',
    leafGarment: true,
    longHair: true,
  },
  judas: {
    skin: '#c4865c',
    skinLight: '#dba076',
    skinShadow: '#8c5531',
    hair: '#1f1614',
    hairLight: '#3b2b27',
    hairDark: '#0f0a09',
    tunic: '#4c384a',
    tunicLight: '#694f66',
    tunicShadow: '#2b1e2a',
    mantle: '#6e4e3a',
    mantleLight: '#8f6850',
    mantleShadow: '#422d1f',
    beard: true,
  },
  pilatos: {
    skin: '#deb08a',
    skinLight: '#f5ccb0',
    skinShadow: '#ab7854',
    hair: '#69666b',
    hairLight: '#949096',
    hairDark: '#424045',
    tunic: '#f1f5f9',
    tunicLight: '#ffffff',
    tunicShadow: '#cbd5e1',
    mantle: '#881c24',
    mantleLight: '#b82a35',
    mantleShadow: '#4a0b10',
    crown: true,
  },
  barrabas: {
    skin: '#b5764d',
    skinLight: '#cf9167',
    skinShadow: '#804c2a',
    hair: '#1e1918',
    hairLight: '#38302e',
    hairDark: '#0d0a0a',
    tunic: '#57534e',
    tunicLight: '#78716c',
    tunicShadow: '#292524',
    mantle: '#44403c',
    mantleLight: '#57534e',
    mantleShadow: '#1c1917',
    beard: true,
  },
  soldado: {
    skin: '#cca07b',
    skinLight: '#e6bb97',
    skinShadow: '#966b48',
    hair: '#2a2626',
    hairLight: '#4a4343',
    hairDark: '#141212',
    tunic: '#64748b',
    tunicLight: '#94a3b8',
    tunicShadow: '#334155',
    mantle: '#991b1b',
    mantleLight: '#dc2626',
    mantleShadow: '#5c0e0e',
    romanArmor: true,
  },
  centuriao: {
    skin: '#cca07b',
    skinLight: '#e6bb97',
    skinShadow: '#966b48',
    hair: '#3f3b3b',
    hairLight: '#696262',
    hairDark: '#1f1c1c',
    tunic: '#94a3b8',
    tunicLight: '#cbd5e1',
    tunicShadow: '#475569',
    mantle: '#b91c1c',
    mantleLight: '#ef4444',
    mantleShadow: '#6e0f0f',
    romanArmor: true,
  },
  maria_madalena: {
    skin: '#da9c70',
    skinLight: '#f2ba91',
    skinShadow: '#a66b43',
    hair: '#2a1816',
    hairLight: '#4f2f2b',
    hairDark: '#140a09',
    tunic: '#d6ccc2',
    tunicLight: '#ede6df',
    tunicShadow: '#a6998c',
    mantle: '#8f2948',
    mantleLight: '#b83960',
    mantleShadow: '#521326',
    veil: '#a33355',
    veilShadow: '#61192f',
    longHair: true,
  },
  cego: {
    skin: '#c78c62',
    skinLight: '#dea47c',
    skinShadow: '#915c38',
    hair: '#44362e',
    hairLight: '#69554a',
    hairDark: '#241c17',
    tunic: '#78716c',
    tunicLight: '#a8a29e',
    tunicShadow: '#44403c',
    mantle: '#a8a29e',
    mantleLight: '#d6d3d1',
    mantleShadow: '#6b6560',
    beard: true,
  },
  coxo: {
    skin: '#ca8d64',
    skinLight: '#e3a67d',
    skinShadow: '#945d39',
    hair: '#3a2c24',
    hairLight: '#5e493d',
    hairDark: '#1f1712',
    tunic: '#7c6551',
    tunicLight: '#9e826a',
    tunicShadow: '#4d3c2e',
    mantle: '#9e846c',
    mantleLight: '#bfa38a',
    mantleShadow: '#665240',
  },
  povo: {
    skin: '#d19367',
    skinLight: '#ebae83',
    skinShadow: '#9c633c',
    hair: '#2f201a',
    hairLight: '#543b31',
    hairDark: '#170e0b',
    tunic: '#6d5d7a',
    tunicLight: '#8e7b9e',
    tunicShadow: '#42364d',
    mantle: '#a37b58',
    mantleLight: '#c49974',
    mantleShadow: '#664930',
  },
  morte: {
    skin: '#1b1626',
    skinLight: '#2c243d',
    skinShadow: '#08060d',
    hair: '#0f0c18',
    hairLight: '#28213b',
    hairDark: '#050408',
    tunic: '#14101d',
    tunicLight: '#221b30',
    tunicShadow: '#06040a',
    mantle: '#2a213d',
    mantleLight: '#3f3259',
    mantleShadow: '#120d1c',
    hoodedDeath: true,
  },
  // Directly inspired by the Until Then reference image (girl in olive bucket hat, blue hair, yellow overalls & burgundy trim)
  visitante_fem: {
    skin: '#c78554',
    skinLight: '#e6a675',
    skinShadow: '#915633',
    hair: '#223163',
    hairLight: '#3c539c',
    hairDark: '#131b3d',
    tunic: '#e3aa36',
    tunicLight: '#fad066',
    tunicShadow: '#ab761a',
    mantle: '#8c244f',
    mantleLight: '#b8356b',
    mantleShadow: '#54122d',
    modernGirl: true,
    hat: true,
    longHair: true,
  },
  // Directly inspired by the Until Then reference image (boy with spiky brown hair, white jacket with burgundy sleeves/collar)
  visitante_masc: {
    skin: '#bf7c4b',
    skinLight: '#de9b68',
    skinShadow: '#874f29',
    hair: '#4d2b1b',
    hairLight: '#75442d',
    hairDark: '#2b160c',
    tunic: '#e4ecf5',
    tunicLight: '#ffffff',
    tunicShadow: '#aeb9cc',
    mantle: '#781d3a',
    mantleLight: '#a32b51',
    mantleShadow: '#4a0d20',
    modernBoy: true,
  },
};

const TINT_SWAPS = [
  { tunic: '#526487', tunicLight: '#6c81ab', tunicShadow: '#34415c', mantle: '#9c7b56', mantleLight: '#bd986e', mantleShadow: '#664d32' },
  { tunic: '#5d7357', tunicLight: '#789471', tunicShadow: '#394a35', mantle: '#8f6949', mantleLight: '#b0845f', mantleShadow: '#593e28' },
  { tunic: '#7d5659', tunicLight: '#9e7074', tunicShadow: '#4d3234', mantle: '#6a6f87', mantleLight: '#898fa8', mantleShadow: '#414557' },
  { tunic: '#6b634e', tunicLight: '#8c8369', tunicShadow: '#423d2f', mantle: '#825042', mantleLight: '#a66b5a', mantleShadow: '#4f2e24' },
];

export function drawPixelCharacter(
  ctx: CanvasRenderingContext2D,
  id: CharacterId,
  opts: DrawCharacterOptions
) {
  const {
    x,
    y,
    scale = 1,
    flip = false,
    pose = 'idle',
    expression = 'calm',
    speaking = false,
    frame = 0,
    tintVariant = 0,
    rimColor,
  } = opts;

  let pal = { ...PALETTES[id] };
  if ((id === 'discipulo' || id === 'pastor' || id === 'povo') && tintVariant > 0) {
    const swap = TINT_SWAPS[tintVariant % TINT_SWAPS.length];
    pal = { ...pal, ...swap };
  }

  // Special case: Baby Jesus in swaddling cloth (refined pixel art)
  if (id === 'jesus_bebe') {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(scale, scale);
    const glow = Math.floor(frame / 14) % 2 === 0 ? 'rgba(254, 240, 138, 0.35)' : 'rgba(254, 240, 138, 0.22)';
    ctx.fillStyle = glow;
    ctx.fillRect(-13, -17, 26, 16);
    // Swaddled body with folds
    ctx.fillStyle = pal.tunicShadow;
    ctx.fillRect(-9, -8, 18, 7);
    ctx.fillStyle = pal.tunic;
    ctx.fillRect(-8, -9, 16, 6);
    ctx.fillStyle = pal.tunicLight;
    ctx.fillRect(-6, -9, 12, 2);
    // Diagonal wrap lines
    ctx.fillStyle = pal.tunicShadow;
    ctx.fillRect(-2, -7, 4, 1);
    ctx.fillRect(3, -6, 3, 1);
    // Baby head & halo
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-9, -15, 6, 1);
    ctx.fillStyle = pal.skinShadow;
    ctx.fillRect(-9, -12, 7, 7);
    ctx.fillStyle = pal.skin;
    ctx.fillRect(-9, -13, 6, 6);
    ctx.fillStyle = pal.skinLight;
    ctx.fillRect(-8, -13, 3, 2);
    ctx.fillStyle = '#3b2416';
    ctx.fillRect(-6, -10, 2, 1); // sleeping eye
    ctx.restore();
    return;
  }

  // Subtle natural breathing & gait cadence
  const breathe = pose === 'idle' || pose === 'arms_up' || pose === 'bless' ? (Math.floor(frame / 16) % 2 === 1 ? -1 : 0) : 0;
  const walkCycle = pose === 'walk' ? Math.floor(frame / 5) % 4 : pose === 'run' ? Math.floor(frame / 3) % 4 : 0;
  const stride = walkCycle === 1 ? -2 : walkCycle === 3 ? 2 : 0;
  const walkBob = (pose === 'walk' || pose === 'run') && walkCycle % 2 === 1 ? -1 : 0;
  const fearShake = pose === 'fear' ? (frame % 4 < 2 ? -1 : 1) : 0;
  const isKneeling = pose === 'kneel' || pose === 'pray';
  const yOff = (isKneeling ? 11 : breathe) + walkBob;

  ctx.save();
  ctx.translate(Math.round(x + fearShake), Math.round(y));
  ctx.scale((flip ? -1 : 1) * scale, scale);

  const px = (rx: number, ry: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(rx), Math.round(ry), Math.round(w), Math.round(h));
  };

  // Ground contact shadow
  if (pose !== 'sit' && pose !== 'sit_pulpit') {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.fillRect(-8, -1, 16, 2);
  }

  // Angel Wings (layered feathered pixel art behind back)
  if (pal.wings) {
    const flap = Math.floor(frame / 12) % 2 === 0 ? 0 : -2;
    px(-18, -38 + flap + yOff, 10, 16, '#cbd5e1');
    px(-22, -42 + flap + yOff, 9, 12, '#e2e8f0');
    px(-25, -45 + flap + yOff, 7, 8, '#ffffff');
    px(-14, -24 + flap + yOff, 6, 8, '#94a3b8');
    // Feather tips
    px(-26, -40 + flap + yOff, 3, 2, '#ffffff');
    px(-23, -33 + flap + yOff, 3, 2, '#e2e8f0');
  }

  // Glowing Halo
  if (pal.halo) {
    const haloPulse = Math.floor(frame / 12) % 2 === 0 ? '#fde047' : '#fef9c3';
    px(-6, -55 + yOff, 12, 2, haloPulse);
    px(-8, -53 + yOff, 2, 2, '#eab308');
    px(6, -53 + yOff, 2, 2, '#eab308');
    px(-6, -52 + yOff, 12, 1, 'rgba(250, 204, 21, 0.55)');
  }

  // Back arm (when walking/running/praying/arms_up)
  if (pose === 'arms_up') {
    px(4, -40 + yOff, 4, 11, pal.tunicShadow);
    px(5, -43 + yOff, 3, 4, pal.skin);
  }

  // Legs / Lower Robe / Feet
  if (!isKneeling && pose !== 'sit') {
    // Back leg
    px(-5 + stride, -14, 5, 13, pal.tunicShadow);
    px(-5 + stride, -2, 6, 2, '#3d2518');
    // Front leg
    px(1 - stride, -14, 5, 13, pal.modernBoy || pal.modernGirl ? '#27314a' : pal.tunic);
    px(1 - stride, -14, 2, 12, pal.modernBoy || pal.modernGirl ? '#182033' : pal.tunicShadow);
    px(1 - stride, -2, 7, 2, '#24140b');
  } else if (isKneeling) {
    // Draped kneeling robe fold on ground
    px(-10, -6, 20, 6, pal.tunicShadow);
    px(-8, -8, 16, 4, pal.tunic);
    px(-4, -8, 10, 2, pal.tunicLight);
  }

  // Torso & Clothing (rich 3/4 profile with cel shading + shoulder curve + folds!)
  const torsoTop = -33 + yOff;
  const torsoH = isKneeling ? 20 : 21;

  if (pal.hoodedDeath) {
    // Flowing hooded silhouette
    px(-9, torsoTop, 18, torsoH + 10, pal.tunic);
    px(-11, torsoTop + 6, 4, torsoH + 4, pal.mantleShadow);
    px(3, torsoTop + 2, 6, torsoH + 8, pal.mantle);
    px(-3, torsoTop + 5, 2, torsoH, '#07050a');
  } else if (pal.modernBoy) {
    // Reference Boy: White jacket with burgundy back panel, collar, diagonal cel shade & crisp rim highlight!
    px(-7, torsoTop, 15, torsoH, pal.tunic);
    // Shaded back / burgundy left-side stripe exactly like reference boy!
    px(-8, torsoTop + 1, 5, torsoH - 1, pal.mantle);
    px(-8, torsoTop + 4, 3, torsoH - 4, pal.mantleShadow);
    // White collar & bright rim light on front chest/shoulder
    px(-3, torsoTop - 1, 9, 3, pal.tunicLight);
    px(4, torsoTop + 2, 4, torsoH - 4, pal.tunicLight);
    px(-1, torsoTop + 5, 3, 12, pal.tunicShadow); // jacket fold shadow
    // Burgundy cuff
    px(2, torsoTop + 13, 5, 3, pal.mantleShadow);
  } else if (pal.modernGirl) {
    // Reference Girl: Yellow overalls + burgundy undershirt & shoulder strap + rim light
    px(-7, torsoTop + 2, 15, torsoH - 2, pal.tunic);
    px(-7, torsoTop + 3, 4, torsoH - 3, pal.tunicShadow);
    // Burgundy shirt & straps
    px(-7, torsoTop, 5, 11, pal.mantle);
    px(2, torsoTop, 4, 6, pal.mantle);
    px(5, torsoTop + 2, 3, 6, pal.mantleLight);
    // Overall strap & pocket fold
    px(-2, torsoTop + 4, 7, 13, pal.tunicLight);
    px(-2, torsoTop + 10, 5, 2, pal.tunicShadow);
  } else {
    // Biblical / Roman Tunic + Draped Mantle with diagonal folds!
    px(-7, torsoTop, 15, torsoH, pal.tunic);
    px(-7, torsoTop + 2, 4, torsoH - 2, pal.tunicShadow);
    px(5, torsoTop + 2, 3, torsoH - 3, pal.tunicLight);

    if (pal.romanArmor) {
      // Bronze/steel breastplate + crimson cape
      px(-8, torsoTop + 1, 4, torsoH - 1, pal.mantleShadow);
      px(-6, torsoTop, 14, 11, '#94a3b8');
      px(-6, torsoTop + 4, 14, 2, '#475569');
      px(3, torsoTop + 1, 5, 8, '#cbd5e1');
      px(-5, torsoTop + 11, 12, 3, '#78350f'); // belt
    } else {
      // Draped diagonal mantle/shawl across shoulder
      px(-8, torsoTop, 9, torsoH - 2, pal.mantle);
      px(-8, torsoTop + 5, 5, torsoH - 7, pal.mantleShadow);
      px(-3, torsoTop + 1, 9, 6, pal.mantle);
      px(2, torsoTop + 1, 6, 4, pal.mantleLight);
      // Fold lines
      px(-2, torsoTop + 8, 6, 2, pal.tunicShadow);
      px(0, torsoTop + 14, 5, 2, pal.tunicShadow);
    }
  }

  // Rim highlight along front shoulder edge if scene supplies warm atmospheric rim light
  if (rimColor) {
    px(7, torsoTop + 2, 1, 10, rimColor);
  }

  // Neck
  const headY = -50 + yOff;
  if (!pal.hoodedDeath) {
    px(-2, headY + 13, 6, 5, pal.skinShadow);
    px(1, headY + 13, 3, 4, pal.skin);
  }

  // Back hair behind head (for long-haired characters like Maria, Eva, Visitante Fem, Jesus)
  if (pal.longHair && !pal.veil) {
    px(-10, headY + 2, 7, 17, pal.hairDark);
    px(-9, headY + 4, 5, 13, pal.hair);
    px(-7, headY + 6, 2, 9, pal.hairLight);
  }

  // Head & Expressive 3/4 Profile Face
  if (pal.hoodedDeath) {
    px(-7, headY, 14, 15, pal.mantle);
    px(-5, headY + 2, 10, 11, '#040308');
    // Subtle glowing eyes under hood
    px(1, headY + 6, 2, 2, '#94a3b8');
    px(5, headY + 6, 1, 2, '#94a3b8');
  } else {
    // Cranium base
    px(-6, headY + 1, 13, 13, pal.skin);
    // Warm jawline & cheek shading
    px(-6, headY + 10, 11, 4, pal.skinShadow);
    px(-6, headY + 2, 4, 10, pal.skinShadow);
    // Bright highlight on brow & cheek facing light
    px(2, headY + 2, 5, 4, pal.skinLight);
    px(2, headY + 8, 4, 3, pal.skinLight);
    // Sculpted 3/4 nose profile protrusion!
    px(7, headY + 6, 2, 3, pal.skin);
    px(7, headY + 8, 2, 1, pal.skinShadow);
    // Ear
    px(-4, headY + 6, 2, 4, pal.skinShadow);
    px(-3, headY + 7, 1, 2, pal.skin);

    // Subtle rosy cheek warmth (Until Then style!)
    px(2, headY + 9, 2, 1, '#d97757');

    // Expressive Eye (almond-shaped pixel eye with iris, pupil, specular & brow!)
    const isBlinking = frame % 115 > 110;
    const eyeY = headY + 6;
    // Eyebrow
    const browShift = expression === 'surprised' || expression === 'afraid' ? -1 : expression === 'sad' ? 1 : 0;
    px(2, eyeY - 2 + browShift, 4, 1, pal.hairDark);

    if (isBlinking) {
      px(3, eyeY + 1, 3, 1, '#1e1b24');
    } else {
      // White sclera + dark pupil + crisp specular highlight pixel
      px(2, eyeY, 4, 3, '#ffffff');
      px(4, eyeY, 2, 3, '#1a1625');
      px(4, eyeY, 1, 1, '#ffffff'); // eye shine
      px(2, eyeY, 4, 1, '#2d2226'); // upper eyelash line
    }

    // Mouth / Expression
    const mouthY = headY + 11;
    if (speaking && frame % 10 < 5) {
      px(4, mouthY, 3, 2, '#5c1f16');
      px(5, mouthY, 1, 1, '#fca5a5');
    } else if (expression === 'happy') {
      px(3, mouthY, 4, 1, '#7c3322');
      px(6, mouthY - 1, 1, 1, '#7c3322');
    } else if (expression === 'surprised' || expression === 'afraid') {
      px(4, mouthY, 2, 2, '#5c1f16');
    } else if (expression === 'sad') {
      px(4, mouthY + 1, 3, 1, '#7c3322');
      px(4, headY + 9, 1, 2, '#60a5fa'); // glistening tear
    } else {
      px(4, mouthY, 3, 1, '#7c3322');
    }

    // Beard & Mustache
    if (pal.beard) {
      px(-1, headY + 10, 8, 4, pal.hair);
      px(1, headY + 12, 6, 3, pal.hairDark);
      px(2, headY + 9, 5, 2, pal.hair); // mustache
      px(4, headY + 11, 2, 1, pal.skin); // lip gap
    }

    // Hair / Veil / Hat / Helmet (rich layered pixel silhouettes!)
    if (pal.veil) {
      // Draped biblical head-veil framing face and falling over shoulders
      px(-8, headY - 2, 14, 5, pal.veil);
      px(-9, headY + 1, 5, 16, pal.veilShadow || pal.mantleShadow);
      px(-7, headY + 1, 4, 13, pal.veil);
      px(-4, headY - 2, 8, 2, pal.mantleLight);
    } else if (pal.hat) {
      // Olive/sage bucket hat with curved brim matching the reference girl!
      px(-7, headY - 5, 13, 5, '#829656');
      px(-5, headY - 5, 9, 2, '#a3b874'); // crown highlight
      px(-9, headY - 1, 17, 2, '#5d6e3a'); // wide bucket brim
      px(-2, headY - 1, 10, 1, '#9ab06b');
      // Indigo bangs + side hair strands
      px(-7, headY + 1, 6, 13, pal.hair);
      px(-6, headY + 3, 3, 10, pal.hairLight);
      px(2, headY + 1, 4, 3, pal.hairDark);
    } else if (pal.romanArmor) {
      // Roman helmet with red crest & cheek guard
      px(-7, headY - 3, 14, 5, '#94a3b8');
      px(-5, headY - 3, 9, 2, '#e2e8f0');
      px(-5, headY - 7, 10, 4, '#dc2626'); // red crest
      px(-3, headY - 8, 6, 2, '#f87171');
      px(-6, headY + 2, 4, 8, '#64748b');
    } else if (pal.modernBoy) {
      // Reference Boy spiky brown anime hair!
      px(-8, headY - 2, 13, 5, pal.hair);
      px(-8, headY + 2, 5, 9, pal.hairDark);
      px(-7, headY - 6, 4, 4, pal.hair);
      px(-3, headY - 8, 4, 6, pal.hairLight);
      px(1, headY - 6, 4, 4, pal.hair);
      px(4, headY - 3, 4, 3, pal.hairLight);
      px(-2, headY + 1, 6, 3, pal.hair); // bangs
    } else {
      // Standard sculpted biblical hair
      px(-8, headY - 2, 13, 5, pal.hair);
      px(-8, headY + 2, 5, 9, pal.hairDark);
      px(-4, headY - 3, 8, 2, pal.hairLight);
      px(1, headY + 1, 5, 3, pal.hair);
      if (pal.crown) {
        // Golden laurel/crown for Pilatos
        px(-6, headY - 4, 13, 2, '#facc15');
        px(-5, headY - 6, 2, 2, '#fef08a');
        px(0, headY - 6, 2, 2, '#fef08a');
        px(4, headY - 6, 2, 2, '#fef08a');
      }
    }

    if (rimColor) {
      px(6, headY + 1, 1, 5, rimColor);
    }
  }

  // Front Arm & Props
  if (pose === 'arms_up' || pose === 'bless') {
    const raiseY = pose === 'arms_up' ? -9 : -3;
    px(5, torsoTop + raiseY, 7, 4, pal.tunicLight);
    px(10, torsoTop + raiseY - 1, 4, 4, pal.skin);
  } else if (pose === 'pray' || pose === 'kneel') {
    px(5, torsoTop + 7, 7, 4, pal.tunicShadow);
    px(10, torsoTop + 5, 4, 4, pal.skin);
  } else if (pose === 'fear') {
    px(4, torsoTop + 1, 6, 5, pal.skin);
  } else {
    const armSwing = pose === 'walk' || pose === 'run' ? -stride : 0;
    px(-1 + armSwing, torsoTop + 4, 5, 10, pal.tunicShadow);
    px(0 + armSwing, torsoTop + 13, 4, 4, pal.skin);
  }

  // Staff / Shepherd Crook
  if (pal.staff || pal.shepherdCrook) {
    px(9, -48 + yOff, 2, 48 - yOff, '#5c3c24');
    px(9, -48 + yOff, 1, 48 - yOff, '#855836');
    if (pal.shepherdCrook) {
      px(7, -51 + yOff, 5, 2, '#6e472b');
      px(6, -49 + yOff, 2, 4, '#5c3c24');
    }
  }

  // Roman Spear
  if (pal.romanArmor) {
    px(10, -54 + yOff, 2, 54 - yOff, '#78350f');
    px(9, -59 + yOff, 4, 5, '#cbd5e1');
    px(10, -61 + yOff, 2, 2, '#ffffff');
  }

  ctx.restore();
}
