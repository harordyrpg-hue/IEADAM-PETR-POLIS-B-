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
  x: number; // ground center X (in 320x180 pixel space)
  y: number; // ground foot Y (in 320x180 pixel space)
  scale?: number; // 1 = ~22px tall; 1.4 = close-up like reference image
  flip?: boolean; // false = facing right, true = facing left
  pose?: CharacterPose;
  expression?: CharacterExpression;
  speaking?: boolean;
  frame?: number; // integer animation tick
  tintVariant?: number; // slight tunic variation for crowds/disciples/shepherds
}

interface CharacterPalette {
  skin: string;
  skinShadow: string;
  hair: string;
  hairLight: string;
  tunic: string;
  tunicShadow: string;
  mantle: string;
  mantleShadow: string;
  veil?: string;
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
}

const PALETTES: Record<CharacterId, CharacterPalette> = {
  maria: {
    skin: '#d99b6c',
    skinShadow: '#b07248',
    hair: '#2b1b17',
    hairLight: '#49302a',
    tunic: '#e8e2d5',
    tunicShadow: '#c7bea9',
    mantle: '#2b589c',
    mantleShadow: '#1b396b',
    veil: '#3569b8',
  },
  gabriel: {
    skin: '#f2c49b',
    skinShadow: '#cf966b',
    hair: '#e8c468',
    hairLight: '#fff0ad',
    tunic: '#f8fafc',
    tunicShadow: '#cbd5e1',
    mantle: '#fef08a',
    mantleShadow: '#eab308',
    halo: true,
    wings: true,
  },
  jose: {
    skin: '#c9885b',
    skinShadow: '#9e623a',
    hair: '#3b2419',
    hairLight: '#593929',
    tunic: '#6e523d',
    tunicShadow: '#4d3727',
    mantle: '#9c6f44',
    mantleShadow: '#734e2b',
    beard: true,
    staff: true,
  },
  jesus_bebe: {
    skin: '#f0b88f',
    skinShadow: '#cc8f66',
    hair: '#4a2e20',
    hairLight: '#6b4531',
    tunic: '#f8f5ec',
    tunicShadow: '#d8d0be',
    mantle: '#fef3c7',
    mantleShadow: '#e5d494',
    halo: true,
  },
  jesus: {
    skin: '#d49567',
    skinShadow: '#aa6d43',
    hair: '#3a2116',
    hairLight: '#5e3928',
    tunic: '#f2ece1',
    tunicShadow: '#ccc2b1',
    mantle: '#9f2a35',
    mantleShadow: '#6b1922',
    beard: true,
    halo: true,
  },
  pedro: {
    skin: '#c98a5d',
    skinShadow: '#9d623b',
    hair: '#44352d',
    hairLight: '#6b574b',
    tunic: '#2e6b62',
    tunicShadow: '#1d4741',
    mantle: '#8a5d3b',
    mantleShadow: '#5e3d24',
    beard: true,
  },
  discipulo: {
    skin: '#d49669',
    skinShadow: '#a76e45',
    hair: '#2c1e19',
    hairLight: '#4c362e',
    tunic: '#57688a',
    tunicShadow: '#3a4761',
    mantle: '#9b7b56',
    mantleShadow: '#6e5438',
    beard: true,
  },
  pastor: {
    skin: '#c48357',
    skinShadow: '#965c37',
    hair: '#473a32',
    hairLight: '#736055',
    tunic: '#785a40',
    tunicShadow: '#523b28',
    mantle: '#b89f7d',
    mantleShadow: '#877052',
    beard: true,
    shepherdCrook: true,
  },
  adao: {
    skin: '#d6976a',
    skinShadow: '#ab6e45',
    hair: '#42281b',
    hairLight: '#68422f',
    tunic: '#4a7c44',
    tunicShadow: '#2f542b',
    mantle: '#5c9154',
    mantleShadow: '#3d6936',
    leafGarment: true,
  },
  eva: {
    skin: '#e2a87e',
    skinShadow: '#b87d56',
    hair: '#361f16',
    hairLight: '#5c3829',
    tunic: '#4a7c44',
    tunicShadow: '#2f542b',
    mantle: '#6ea35f',
    mantleShadow: '#49733e',
    leafGarment: true,
  },
  judas: {
    skin: '#c6895f',
    skinShadow: '#945d38',
    hair: '#1f1614',
    hairLight: '#382a27',
    tunic: '#4d3a4b',
    tunicShadow: '#30212f',
    mantle: '#6e4e3a',
    mantleShadow: '#473022',
    beard: true,
  },
  pilatos: {
    skin: '#e0a984',
    skinShadow: '#b37e5c',
    hair: '#69666b',
    hairLight: '#918e94',
    tunic: '#f1f5f9',
    tunicShadow: '#cbd5e1',
    mantle: '#7f1d1d',
    mantleShadow: '#450a0a',
    crown: true,
  },
  barrabas: {
    skin: '#b87950',
    skinShadow: '#8a522e',
    hair: '#1e1918',
    hairLight: '#38302e',
    tunic: '#57534e',
    tunicShadow: '#292524',
    mantle: '#44403c',
    mantleShadow: '#1c1917',
    beard: true,
  },
  soldado: {
    skin: '#cfa07b',
    skinShadow: '#9d7251',
    hair: '#2a2626',
    hairLight: '#494242',
    tunic: '#64748b',
    tunicShadow: '#334155',
    mantle: '#991b1b',
    mantleShadow: '#7f1d1d',
    romanArmor: true,
  },
  centuriao: {
    skin: '#cfa07b',
    skinShadow: '#9d7251',
    hair: '#3f3b3b',
    hairLight: '#6b6464',
    tunic: '#94a3b8',
    tunicShadow: '#475569',
    mantle: '#b91c1c',
    mantleShadow: '#7f1d1d',
    romanArmor: true,
  },
  maria_madalena: {
    skin: '#dc9f72',
    skinShadow: '#b0744b',
    hair: '#2a1816',
    hairLight: '#4d2e2a',
    tunic: '#d6ccc2',
    tunicShadow: '#ada094',
    mantle: '#882b47',
    mantleShadow: '#59182c',
    veil: '#9c3655',
  },
  cego: {
    skin: '#c98d63',
    skinShadow: '#99633e',
    hair: '#44362e',
    hairLight: '#66544a',
    tunic: '#78716c',
    tunicShadow: '#57534e',
    mantle: '#a8a29e',
    mantleShadow: '#78716c',
    beard: true,
  },
  coxo: {
    skin: '#cc8f66',
    skinShadow: '#9a6440',
    hair: '#3a2c24',
    hairLight: '#5a463b',
    tunic: '#7c6551',
    tunicShadow: '#544233',
    mantle: '#9e846c',
    mantleShadow: '#6e5946',
  },
  povo: {
    skin: '#d29569',
    skinShadow: '#a36b43',
    hair: '#2f201a',
    hairLight: '#523a31',
    tunic: '#6d5d7a',
    tunicShadow: '#473b52',
    mantle: '#a37b58',
    mantleShadow: '#705136',
  },
  morte: {
    skin: '#1b1626',
    skinShadow: '#0b0812',
    hair: '#0f0c18',
    hairLight: '#28213b',
    tunic: '#14101d',
    tunicShadow: '#08060d',
    mantle: '#261e36',
    mantleShadow: '#120d1c',
    hoodedDeath: true,
  },
  visitante_fem: {
    skin: '#d9986a',
    skinShadow: '#ad6f46',
    hair: '#222b52',
    hairLight: '#3a4980',
    tunic: '#e3b341',
    tunicShadow: '#b8851d',
    mantle: '#7f2447',
    mantleShadow: '#52122b',
    modernGirl: true,
    hat: true,
  },
  visitante_masc: {
    skin: '#cf8e5f',
    skinShadow: '#a1663c',
    hair: '#4a2b1d',
    hairLight: '#734530',
    tunic: '#f1f5f9',
    tunicShadow: '#cbd5e1',
    mantle: '#7f1d38',
    mantleShadow: '#4f0e20',
    modernBoy: true,
  },
};

const TINT_SWAPS = [
  { tunic: '#57688a', tunicShadow: '#3a4761', mantle: '#9b7b56', mantleShadow: '#6e5438' },
  { tunic: '#5f7359', tunicShadow: '#3e4d39', mantle: '#8a6949', mantleShadow: '#5c442c' },
  { tunic: '#7a5959', tunicShadow: '#523838', mantle: '#6e7285', mantleShadow: '#454857' },
  { tunic: '#6b6553', tunicShadow: '#474234', mantle: '#7d5044', mantleShadow: '#523229' },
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
  } = opts;

  let pal = { ...PALETTES[id] };
  if ((id === 'discipulo' || id === 'pastor' || id === 'povo' || id === 'soldado') && tintVariant > 0) {
    const swap = TINT_SWAPS[tintVariant % TINT_SWAPS.length];
    if (id !== 'soldado') {
      pal = { ...pal, ...swap };
    }
  }

  // Special case: Baby Jesus in swaddling cloth
  if (id === 'jesus_bebe') {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(scale, scale);
    // Soft halo glow
    const glow = Math.sin(frame * 0.12) > 0 ? 'rgba(254, 240, 138, 0.45)' : 'rgba(254, 240, 138, 0.3)';
    ctx.fillStyle = glow;
    ctx.fillRect(-7, -10, 14, 9);
    // Swaddled body
    ctx.fillStyle = pal.tunicShadow;
    ctx.fillRect(-5, -4, 10, 4);
    ctx.fillStyle = pal.tunic;
    ctx.fillRect(-4, -5, 9, 3);
    // Baby head
    ctx.fillStyle = pal.skin;
    ctx.fillRect(-5, -7, 4, 4);
    ctx.fillStyle = pal.skinShadow;
    ctx.fillRect(-5, -4, 4, 1);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-3, -6, 1, 1);
    ctx.restore();
    return;
  }

  const idleBob = pose === 'idle' || pose === 'arms_up' || pose === 'bless' ? ((Math.floor(frame / 18) % 2) === 1 ? -1 : 0) : 0;
  const walkStep = pose === 'walk' ? Math.floor(frame / 6) % 4 : pose === 'run' ? Math.floor(frame / 4) % 4 : 0;
  const fearShake = pose === 'fear' ? (frame % 4 < 2 ? -1 : 1) : 0;
  const legLeftOffset = walkStep === 1 ? -1 : walkStep === 3 ? 1 : 0;
  const legRightOffset = walkStep === 3 ? -1 : walkStep === 1 ? 1 : 0;
  const isKneeling = pose === 'kneel' || pose === 'pray';
  const yOffset = isKneeling ? 4 : idleBob;

  ctx.save();
  ctx.translate(Math.round(x + fearShake), Math.round(y));
  ctx.scale((flip ? -1 : 1) * scale, scale);

  const px = (rx: number, ry: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(rx), Math.round(ry), Math.round(w), Math.round(h));
  };

  // Wings for angels (behind body)
  if (pal.wings) {
    const wingFlap = Math.floor(frame / 14) % 2 === 0 ? 0 : -1;
    px(-9, -20 + wingFlap + yOffset, 5, 8, '#e2e8f0');
    px(-11, -22 + wingFlap + yOffset, 4, 6, '#ffffff');
    px(-8, -14 + wingFlap + yOffset, 3, 4, '#cbd5e1');
  }

  // Halo
  if (pal.halo) {
    const haloPulse = Math.floor(frame / 16) % 2 === 0 ? '#fde047' : '#fef08a';
    px(-3, -27 + yOffset, 6, 1, haloPulse);
    px(-4, -26 + yOffset, 1, 1, '#facc15');
    px(3, -26 + yOffset, 1, 1, '#facc15');
  }

  // Feet & legs
  if (!isKneeling) {
    // Back leg
    px(-3 + legLeftOffset, -5, 3, 5, pal.tunicShadow);
    px(-3 + legLeftOffset, -1, 3, 1, '#452b1f');
    // Front leg
    px(1 + legRightOffset, -5, 3, 5, '#593b2b');
    px(1 + legRightOffset, -1, 4, 1, '#2b1b12');
  } else {
    // Kneeling robe fold
    px(-5, -3, 10, 3, pal.tunicShadow);
  }

  // Torso / Robe
  const torsoTop = -15 + yOffset;
  if (pal.hoodedDeath) {
    // Flowing dark cloak
    px(-5, torsoTop, 10, 15 - yOffset, pal.tunic);
    px(-6, torsoTop + 5, 2, 10 - yOffset, pal.mantleShadow);
    px(2, torsoTop + 2, 3, 13 - yOffset, pal.mantle);
  } else {
    px(-4, torsoTop, 8, isKneeling ? 10 : 11, pal.tunic);
    px(-4, torsoTop + 1, 3, isKneeling ? 9 : 10, pal.tunicShadow);
    // Mantle / Sash / Armor
    if (pal.romanArmor) {
      px(-4, torsoTop, 8, 5, '#94a3b8');
      px(-4, torsoTop + 2, 8, 1, '#e2e8f0');
      px(-5, torsoTop + 1, 2, 7, pal.mantle);
    } else if (pal.modernGirl) {
      // Yellow overalls + burgundy trim like reference girl
      px(-4, torsoTop + 2, 8, 8, '#eab308');
      px(-4, torsoTop, 2, 9, '#7f2447');
      px(2, torsoTop + 4, 2, 5, '#7f2447');
    } else if (pal.modernBoy) {
      // White jacket with burgundy trim like reference boy
      px(-4, torsoTop, 8, 9, '#f1f5f9');
      px(-4, torsoTop, 3, 9, '#7f1d38');
      px(2, torsoTop + 1, 2, 3, '#cbd5e1');
    } else {
      // Draped robe/mantle
      px(-5, torsoTop, 4, isKneeling ? 9 : 10, pal.mantle);
      px(-5, torsoTop + 3, 2, isKneeling ? 6 : 7, pal.mantleShadow);
      px(-1, torsoTop + 1, 5, 3, pal.mantle);
    }
  }

  // Head
  const headY = -23 + yOffset;
  if (pal.hoodedDeath) {
    px(-4, headY - 1, 8, 9, pal.mantle);
    px(-3, headY + 1, 6, 6, '#050408');
    // Subtle glowing faint eyes
    px(0, headY + 3, 1, 1, '#94a3b8');
    px(2, headY + 3, 1, 1, '#94a3b8');
  } else {
    // Neck & Face
    px(-1, headY + 6, 3, 2, pal.skinShadow);
    px(-3, headY, 7, 7, pal.skin);
    px(-3, headY + 5, 6, 2, pal.skinShadow);

    // Hair / Veil / Hat
    if (pal.veil) {
      px(-4, headY - 1, 7, 3, pal.veil);
      px(-5, headY + 1, 3, 9, pal.mantleShadow);
      px(-4, headY + 1, 2, 7, pal.veil);
    } else if (pal.hat) {
      // Cute olive/sage bucket hat matching the reference image girl!
      px(-4, headY - 2, 8, 3, '#849956');
      px(-5, headY, 10, 1, '#687a42');
      px(-4, headY + 1, 3, 7, pal.hair);
      px(-5, headY + 3, 2, 5, pal.hairLight);
    } else if (pal.romanArmor) {
      px(-3, headY - 1, 7, 2, '#94a3b8');
      px(-2, headY - 3, 4, 2, '#dc2626'); // Centurion/Soldier crest
      px(-4, headY, 2, 4, '#64748b');
    } else {
      px(-4, headY - 1, 7, 3, pal.hair);
      px(-4, headY + 1, 2, 5, pal.hair);
      px(-2, headY - 2, 4, 2, pal.hairLight);
      if (pal.modernBoy) {
        // Spiky anime/pixel hair matching the reference boy
        px(-4, headY - 3, 2, 2, pal.hair);
        px(-1, headY - 4, 2, 2, pal.hairLight);
        px(2, headY - 3, 2, 2, pal.hair);
      }
      if (id === 'eva' || id === 'maria_madalena') {
        px(-5, headY + 1, 2, 10, pal.hair);
        px(-4, headY + 4, 2, 7, pal.hairLight);
      }
      if (pal.crown) {
        px(-3, headY - 2, 7, 1, '#facc15');
        px(-3, headY - 3, 1, 1, '#fde047');
        px(0, headY - 3, 1, 1, '#fde047');
        px(3, headY - 3, 1, 1, '#fde047');
      }
    }

    // Beard
    if (pal.beard) {
      px(0, headY + 5, 4, 2, pal.hair);
      px(1, headY + 6, 3, 2, pal.hair);
    }

    // Eyes (blink every ~110 frames)
    const isBlinking = frame % 110 > 106;
    if (isBlinking) {
      px(2, headY + 3, 1, 1, pal.skinShadow);
    } else {
      px(2, headY + 2, 1, 2, '#1e293b');
      px(2, headY + 2, 1, 1, '#ffffff');
    }

    // Expression details
    if (expression === 'surprised' || expression === 'afraid') {
      px(2, headY + 2, 1, 2, '#0f172a');
      px(3, headY + 5, 1, 1, '#7c2d12');
    } else if (expression === 'sad') {
      px(1, headY + 2, 2, 1, pal.hair);
      px(2, headY + 5, 1, 1, '#60a5fa'); // tiny tear glint
    } else if (expression === 'happy') {
      px(3, headY + 4, 1, 1, '#7c2d12');
    }

    // Mouth speaking animation
    if (speaking && frame % 12 < 6) {
      px(3, headY + 5, 1, 1, '#451a03');
    }
  }

  // Arms & Props
  if (pose === 'arms_up' || pose === 'bless') {
    const raise = pose === 'arms_up' ? -5 : -2;
    px(3, torsoTop + raise, 4, 2, pal.skin);
    px(2, torsoTop + raise + 1, 3, 2, pal.tunic);
  } else if (pose === 'pray' || pose === 'kneel') {
    px(3, torsoTop + 3, 4, 2, pal.skin);
  } else if (pose === 'fear') {
    px(3, torsoTop - 1, 3, 3, pal.skin);
  } else {
    const armSwing = pose === 'walk' || pose === 'run' ? legLeftOffset : 0;
    px(1 + armSwing, torsoTop + 2, 2, 5, pal.tunicShadow);
    px(1 + armSwing, torsoTop + 7, 2, 2, pal.skin);
  }

  // Staff or Shepherd Crook
  if (pal.staff || pal.shepherdCrook) {
    px(5, -24 + yOffset, 1, 24, '#5c3c24');
    if (pal.shepherdCrook) {
      px(4, -25 + yOffset, 3, 1, '#5c3c24');
      px(3, -24 + yOffset, 1, 2, '#5c3c24');
    }
  }

  // Roman Spear
  if (pal.romanArmor) {
    px(5, -26 + yOffset, 1, 26, '#78350f');
    px(4, -28 + yOffset, 3, 2, '#cbd5e1');
  }

  ctx.restore();
}
