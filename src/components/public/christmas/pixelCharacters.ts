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
  | 'visitante_masc'
  | 'eduardo'
  | 'pedro_david';

export type CharacterPose =
  | 'idle'
  | 'walk'
  | 'run'
  | 'kneel'
  | 'pray'
  | 'sit_mat'
  | 'arms_up'
  | 'fear'
  | 'bless'
  | 'sit'
  | 'sit_pulpit';

export type CharacterExpression = 'calm' | 'happy' | 'surprised' | 'sad' | 'afraid' | 'solemn';

export interface DrawCharacterOptions {
  x: number;
  y: number;
  scale?: number;
  flip?: boolean;
  pose?: CharacterPose;
  expression?: CharacterExpression;
  speaking?: boolean;
  frame?: number;
  tintVariant?: number;
  rimColor?: string;
  blindfolded?: boolean;
  crutch?: boolean;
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
  sash?: string;
  eyeColor?: string;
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
  longHair?: boolean;
  headband?: string;
  modernClothes?: boolean;
  pants?: string;
  pantsLight?: string;
  pantsShadow?: string;
  shoeColor?: string;
}

const PALETTES: Record<CharacterId, CharacterPalette> = {
  maria: {
    skin: '#d99a6c',
    skinLight: '#f2be96',
    skinShadow: '#a66b43',
    hair: '#301d18',
    hairLight: '#4f3229',
    hairDark: '#1a0e0b',
    tunic: '#ece4d5',
    tunicLight: '#fcf8ef',
    tunicShadow: '#c2b7a3',
    mantle: '#2a5799',
    mantleLight: '#4879c2',
    mantleShadow: '#183563',
    sash: '#d4af37',
    veil: '#3365b0',
    veilShadow: '#1b3a6e',
  },
  gabriel: {
    skin: '#f2c49c',
    skinLight: '#ffe2c7',
    skinShadow: '#c99065',
    hair: '#e0b858',
    hairLight: '#fef08a',
    hairDark: '#a67f2b',
    tunic: '#f8fafc',
    tunicLight: '#ffffff',
    tunicShadow: '#cbd5e1',
    mantle: '#facc15',
    mantleLight: '#fef08a',
    mantleShadow: '#ca8a04',
    sash: '#eab308',
    eyeColor: '#2563eb',
    halo: true,
    wings: true,
    longHair: true,
  },
  jose: {
    skin: '#c7865a',
    skinLight: '#e3a67b',
    skinShadow: '#915833',
    hair: '#3b2419',
    hairLight: '#5e3b2a',
    hairDark: '#21120b',
    tunic: '#70533e',
    tunicLight: '#916d52',
    tunicShadow: '#4a3425',
    mantle: '#a67648',
    mantleLight: '#c79360',
    mantleShadow: '#6e4a28',
    sash: '#4a2e16',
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
    skinLight: '#efb489',
    skinShadow: '#9e623a',
    hair: '#3d2216',
    hairLight: '#613926',
    hairDark: '#211009',
    tunic: '#f4eee4',
    tunicLight: '#ffffff',
    tunicShadow: '#c7beae',
    mantle: '#9c2436',
    mantleLight: '#c9384e',
    mantleShadow: '#61121e',
    sash: '#d4af37',
    beard: true,
    halo: true,
    longHair: true,
  },
  pedro: {
    skin: '#c7885c',
    skinLight: '#e3a77d',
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
    sash: '#5c3c24',
    beard: true,
  },
  discipulo: {
    skin: '#d19266',
    skinLight: '#eab188',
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
    sash: '#4a3425',
    beard: true,
  },
  pastor: {
    skin: '#c28156',
    skinLight: '#dea076',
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
    sash: '#4a321e',
    beard: true,
    shepherdCrook: true,
  },
  adao: {
    skin: '#d49468',
    skinLight: '#edb38a',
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
    sash: '#2e5429',
  },
  eva: {
    skin: '#e0a57b',
    skinLight: '#f7c49e',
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
    sash: '#3b6633',
    longHair: true,
  },
  judas: {
    skin: '#c4865c',
    skinLight: '#dea278',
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
    sash: '#b45309',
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
    sash: '#facc15',
    crown: true,
  },
  barrabas: {
    skin: '#b5764d',
    skinLight: '#d19369',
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
    sash: '#292524',
    beard: true,
  },
  soldado: {
    skin: '#cca07b',
    skinLight: '#e8bd99',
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
    skinLight: '#e8bd99',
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
    sash: '#be185d',
    veil: '#a33355',
    veilShadow: '#61192f',
    longHair: true,
  },
  cego: {
    skin: '#c78c62',
    skinLight: '#e0a77e',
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
    sash: '#57534e',
    beard: true,
  },
  coxo: {
    skin: '#ca8d64',
    skinLight: '#e3a87f',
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
    sash: '#4a321e',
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
    sash: '#5c3c24',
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
  visitante_masc: {
    skin: '#c7885a',
    skinLight: '#e6a87a',
    skinShadow: '#8f5633',
    hair: '#4d2b1b',
    hairLight: '#73432c',
    hairDark: '#29150c',
    tunic: '#edf1f7',
    tunicLight: '#ffffff',
    tunicShadow: '#b8c1d1',
    mantle: '#7d2240',
    mantleLight: '#a63358',
    mantleShadow: '#4a1023',
    sash: '#d4af37',
    beard: true,
  },
  visitante_fem: {
    skin: '#c78554',
    skinLight: '#e6a675',
    skinShadow: '#915633',
    hair: '#3a2218',
    hairLight: '#5e392a',
    hairDark: '#1c0f0a',
    tunic: '#e3aa36',
    tunicLight: '#fad066',
    tunicShadow: '#ab761a',
    mantle: '#8c244f',
    mantleLight: '#b8356b',
    mantleShadow: '#54122d',
    sash: '#fef08a',
    headband: '#9d2b59',
    longHair: true,
  },
  eduardo: {
    skin: '#f2ccb0',
    skinLight: '#ffe7d4',
    skinShadow: '#cc9b78',
    hair: '#1c1514',
    hairLight: '#382c2a',
    hairDark: '#0b0808',
    tunic: '#f8fafc',
    tunicLight: '#ffffff',
    tunicShadow: '#cbd5e1',
    mantle: '#2563eb',
    mantleLight: '#60a5fa',
    mantleShadow: '#1e3a8a',
    pants: '#1e293b',
    pantsLight: '#334155',
    pantsShadow: '#0f172a',
    shoeColor: '#e2e8f0',
    modernClothes: true,
  },
  pedro_david: {
    skin: '#9e623f',
    skinLight: '#bf7e58',
    skinShadow: '#6e3f23',
    hair: '#161110',
    hairLight: '#2e2422',
    hairDark: '#080606',
    tunic: '#059669',
    tunicLight: '#34d399',
    tunicShadow: '#065f46',
    mantle: '#1f2937',
    mantleLight: '#374151',
    mantleShadow: '#111827',
    pants: '#44403c',
    pantsLight: '#57534e',
    pantsShadow: '#292524',
    shoeColor: '#f1f5f9',
    modernClothes: true,
  },
};

const TINT_SWAPS = [
  { tunic: '#526487', tunicLight: '#6c81ab', tunicShadow: '#34415c', mantle: '#9c7b56', mantleLight: '#bd986e', mantleShadow: '#664d32' },
  { tunic: '#5d7357', tunicLight: '#789471', tunicShadow: '#394a35', mantle: '#8f6949', mantleLight: '#b0845f', mantleShadow: '#593e28' },
  { tunic: '#7d5659', tunicLight: '#9e7074', tunicShadow: '#4d3234', mantle: '#6a6f87', mantleLight: '#898fa8', mantleShadow: '#414557' },
  { tunic: '#6b634e', tunicLight: '#8c8369', tunicShadow: '#423d2f', mantle: '#825042', mantleLight: '#a66b5a', mantleShadow: '#4f2e24' },
];

// High-detail 118x132 offscreen sprite rasterizer (base standing height ~88px + halo)
const SPRITE_W = 118;
const SPRITE_H = 132;
const ANCHOR_X = 59;
const ANCHOR_Y = 122;
const SPRITE_CACHE = new Map<string, HTMLCanvasElement>();

function fillEllipse(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string
) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(cx, cy, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2);
  c.fill();
}

function fillPoly(c: CanvasRenderingContext2D, pts: [number, number][], color: string) {
  if (pts.length < 3) return;
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    c.lineTo(pts[i][0], pts[i][1]);
  }
  c.closePath();
  c.fill();
}

function buildOutlinedSpriteCanvas(
  id: CharacterId,
  pose: CharacterPose,
  expression: CharacterExpression,
  walkStep: number,
  breathe: number,
  wingFlap: number,
  clothSway: number,
  blink: boolean,
  mouthOpen: boolean,
  gestureLift: number,
  tintVariant: number,
  blindfolded: boolean,
  crutch: boolean
): HTMLCanvasElement {
  const key = `${id}|${pose}|${expression}|${walkStep}|${breathe}|${wingFlap}|${clothSway}|${blink ? 1 : 0}|${mouthOpen ? 1 : 0}|${gestureLift}|${tintVariant}|${blindfolded ? 1 : 0}|${crutch ? 1 : 0}`;
  const cached = SPRITE_CACHE.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = SPRITE_W;
  canvas.height = SPRITE_H;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  if (!c) return canvas;

  let pal = { ...PALETTES[id] };
  if ((id === 'discipulo' || id === 'pastor' || id === 'povo') && tintVariant > 0) {
    pal = { ...pal, ...TINT_SWAPS[tintVariant % TINT_SWAPS.length] };
  }

  c.save();
  c.translate(ANCHOR_X, ANCHOR_Y);

  const strideAmp = pose === 'run' ? 6.5 : 4.8;
  const stride = walkStep === 1 ? -strideAmp : walkStep === 3 ? strideAmp : 0;
  const stepLiftA = walkStep === 1 ? -2.5 : 0;
  const stepLiftB = walkStep === 3 ? -2.5 : 0;
  const bob = (pose === 'walk' || pose === 'run') && walkStep % 2 === 1 ? -2 : 0;
  const isKneeling = pose === 'kneel' || pose === 'pray';
  const isSitMat = pose === 'sit_mat';
  const yOff = (isSitMat ? 23 : isKneeling ? 15 : breathe) + bob;
  const swayPx = clothSway === 1 ? -1.8 : 0.8;

  // 1. Angel Wings (rich multi-layered curved feathers behind torso)
  if (pal.wings) {
    const fy = yOff + wingFlap * 2.5;
    fillPoly(
      c,
      [
        [-8, -50 + fy],
        [-38, -74 + fy],
        [-43, -60 + fy],
        [-35, -45 + fy],
        [-22, -33 + fy],
        [-7, -28 + fy],
      ],
      '#cbd5e1'
    );
    fillPoly(
      c,
      [
        [-9, -49 + fy],
        [-35, -70 + fy],
        [-38, -58 + fy],
        [-29, -47 + fy],
        [-15, -37 + fy],
      ],
      '#f1f5f9'
    );
    fillPoly(
      c,
      [
        [-11, -48 + fy],
        [-31, -66 + fy],
        [-29, -58 + fy],
        [-14, -44 + fy],
      ],
      '#ffffff'
    );
    // Wing feather tip notches
    fillPoly(
      c,
      [
        [-12, -38 + fy],
        [-29, -44 + fy],
        [-24, -34 + fy],
        [-9, -30 + fy],
      ],
      '#e2e8f0'
    );
  }

  // 2. Flowing Back Hair / Veil (with gentle cloth/hair breeze sway!)
  const headCy = -69 + yOff;
  if (pal.veil) {
    fillPoly(
      c,
      [
        [-15, headCy - 6],
        [-20 + swayPx, headCy + 28],
        [-7 + swayPx * 0.6, headCy + 31],
        [4, headCy + 14],
      ],
      pal.veilShadow || pal.mantleShadow
    );
    fillPoly(
      c,
      [
        [-14, headCy - 4],
        [-17 + swayPx * 0.8, headCy + 25],
        [-9 + swayPx * 0.4, headCy + 26],
        [-4, headCy + 10],
      ],
      pal.veil
    );
  } else if (pal.longHair) {
    fillPoly(
      c,
      [
        [-15, headCy - 6],
        [-19 + swayPx, headCy + 26],
        [-5 + swayPx * 0.5, headCy + 25],
        [-3, headCy + 6],
      ],
      pal.hairDark
    );
    fillEllipse(c, -12 + swayPx * 0.4, headCy + 12, 6, 13, pal.hair);
    fillEllipse(c, -11 + swayPx * 0.3, headCy + 10, 3, 9, pal.hairLight);
  }

  // 3. Back Arm (raised if arms_up or subtly visible when walking)
  if (pose === 'arms_up') {
    fillPoly(
      c,
      [
        [6, -49 + yOff],
        [15, -70 + yOff],
        [19, -68 + yOff],
        [11, -46 + yOff],
      ],
      pal.tunicShadow
    );
    fillEllipse(c, 18, -71 + yOff, 3.5, 3.5, pal.skinShadow);
  } else if (pose === 'walk' || pose === 'run') {
    const backSwing = stride * 0.65;
    fillPoly(
      c,
      [
        [6, -48 + yOff],
        [11, -48 + yOff],
        [13 + backSwing, -31 + yOff],
        [8 + backSwing, -31 + yOff],
      ],
      pal.tunicShadow
    );
    fillEllipse(c, 10.5 + backSwing, -29.5 + yOff, 3, 3, pal.skinShadow);
  }

  // 4. Lower Robe, Proportional Legs & Strapped Ancient Sandals
  if (isSitMat) {
    fillPoly(
      c,
      [
        [-12, -10],
        [19, -9],
        [22, -2],
        [-13, -1],
      ],
      pal.tunicShadow
    );
    fillPoly(
      c,
      [
        [-9, -13],
        [15, -12],
        [18, -4],
        [-10, -4],
      ],
      pal.tunic
    );
    // Extended ankles & sandals
    fillEllipse(c, 20, -4, 3.5, 2.5, pal.skinShadow);
    fillEllipse(c, 22, -2.5, 4.5, 2.5, '#5c3c24');
  } else if (isKneeling) {
    fillPoly(
      c,
      [
        [-17, -5],
        [-12, -22],
        [14, -20],
        [17, -2],
        [-16, 0],
      ],
      pal.tunicShadow
    );
    fillPoly(
      c,
      [
        [-12, -21],
        [11, -19],
        [13, -5],
        [-10, -5],
      ],
      pal.tunic
    );
    fillPoly(
      c,
      [
        [-2, -20],
        [7, -19],
        [9, -6],
        [1, -6],
      ],
      pal.tunicLight
    );
    fillEllipse(c, -15, -2.5, 4, 2.4, '#4a2e1b');
  } else if (pose !== 'sit' && pose !== 'sit_pulpit') {
    if (pal.modernClothes) {
      const pCol = pal.pants || '#1e293b';
      const pLight = pal.pantsLight || '#334155';
      const pDark = pal.pantsShadow || '#0f172a';
      const sCol = pal.shoeColor || '#f1f5f9';

      // Back pant leg + sneaker
      fillPoly(
        c,
        [
          [-9 + stride * 0.7, -27],
          [-2 + stride * 0.7, -27],
          [0 + stride, -4 + stepLiftB],
          [-8 + stride, -4 + stepLiftB],
        ],
        pDark
      );
      fillEllipse(c, -2.5 + stride, -2.5 + stepLiftB, 5.5, 2.8, '#475569');
      c.fillStyle = sCol;
      c.fillRect(Math.round(-7 + stride), Math.round(-2 + stepLiftB), 9, 2);

      // Front pant leg + crease highlight + modern sneaker
      fillPoly(
        c,
        [
          [-1 - stride * 0.6, -27],
          [8 - stride * 0.6, -27],
          [9 - stride, -4 + stepLiftA],
          [-1 - stride, -4 + stepLiftA],
        ],
        pCol
      );
      fillPoly(
        c,
        [
          [3 - stride * 0.6, -27],
          [8 - stride * 0.6, -27],
          [9 - stride, -4 + stepLiftA],
          [4 - stride, -4 + stepLiftA],
        ],
        pLight
      );
      fillEllipse(c, 5 - stride, -2.6 + stepLiftA, 6.2, 3, sCol);
      c.fillStyle = '#0f172a';
      c.fillRect(Math.round(-0.5 - stride), Math.round(-1.5 + stepLiftA), 10.5, 1.5);
    } else {
      // Back leg + ankle + sandal
      fillPoly(
        c,
        [
          [-9 + stride * 0.7, -26],
          [-2 + stride * 0.7, -26],
          [1 + stride, -4 + stepLiftB],
          [-8 + stride, -4 + stepLiftB],
        ],
        pal.tunicShadow
      );
      fillPoly(
        c,
        [
          [-6 + stride, -6 + stepLiftB],
          [0 + stride, -6 + stepLiftB],
          [0 + stride, -2 + stepLiftB],
          [-6 + stride, -2 + stepLiftB],
        ],
        pal.skinShadow
      );
      fillEllipse(c, -2 + stride, -1.8 + stepLiftB, 5.5, 2.5, '#3d2417');

      // Front leg + sunlit fold + sandal straps
      fillPoly(
        c,
        [
          [-2 - stride * 0.6, -26],
          [8 - stride * 0.6, -26],
          [10 - stride, -4 + stepLiftA],
          [-1 - stride, -4 + stepLiftA],
        ],
        pal.tunic
      );
      fillPoly(
        c,
        [
          [3 - stride * 0.6, -26],
          [8 - stride * 0.6, -26],
          [10 - stride, -4 + stepLiftA],
          [5 - stride, -4 + stepLiftA],
        ],
        pal.tunicLight
      );
      fillPoly(
        c,
        [
          [0 - stride, -6 + stepLiftA],
          [8 - stride, -6 + stepLiftA],
          [8 - stride, -2 + stepLiftA],
          [0 - stride, -2 + stepLiftA],
        ],
        pal.skin
      );
      fillEllipse(c, 5.5 - stride, -1.8 + stepLiftA, 5.8, 2.5, '#29170d');
      c.fillStyle = '#6e472b';
      c.fillRect(Math.round(2 - stride), Math.round(-4 + stepLiftA), 5, 1);
    }
  }

  // 5. Sculpted Torso, Layered Tunic Folds, Belt/Sash & Draped Mantle
  const torsoTop = -53 + yOff;
  if (pal.hoodedDeath) {
    fillPoly(
      c,
      [
        [-16, torsoTop + 3],
        [13, torsoTop + 3],
        [19 + swayPx, -1],
        [-20 + swayPx, -1],
      ],
      pal.tunic
    );
    fillPoly(
      c,
      [
        [-15, torsoTop + 5],
        [-3, torsoTop + 5],
        [-6, -1],
        [-18 + swayPx, -1],
      ],
      pal.mantleShadow
    );
    fillPoly(
      c,
      [
        [4, torsoTop + 6],
        [11, torsoTop + 6],
        [16, -1],
        [9, -1],
      ],
      pal.mantle
    );
  } else if (pal.modernClothes) {
    // Modern Casual T-Shirt + Open Casual Jacket + Belt Waistline (NO ancient robes!)
    fillPoly(
      c,
      [
        [-11, torsoTop + 2],
        [10, torsoTop + 2],
        [10.5, torsoTop + 28],
        [-11, torsoTop + 28],
      ],
      pal.tunic
    );
    fillPoly(
      c,
      [
        [2, torsoTop + 2],
        [10, torsoTop + 2],
        [10.5, torsoTop + 28],
        [2, torsoTop + 28],
      ],
      pal.tunicLight
    );
    // Open casual jacket panels + collar trim
    fillPoly(
      c,
      [
        [-12, torsoTop + 1],
        [-1, torsoTop + 1],
        [-1.5, torsoTop + 28],
        [-12, torsoTop + 28],
      ],
      pal.mantle
    );
    fillPoly(
      c,
      [
        [-12, torsoTop + 1],
        [-6, torsoTop + 1],
        [-7, torsoTop + 28],
        [-12, torsoTop + 28],
      ],
      pal.mantleShadow
    );
    fillPoly(
      c,
      [
        [4.5, torsoTop + 2],
        [10.5, torsoTop + 2],
        [11, torsoTop + 28],
        [6, torsoTop + 28],
      ],
      pal.mantle
    );
    // Belt line above jeans
    c.fillStyle = '#0f172a';
    c.fillRect(-11, Math.round(torsoTop + 25), 21, 3);
    c.fillStyle = '#cbd5e1';
    c.fillRect(1, Math.round(torsoTop + 25), 3, 3);
  } else {
    // Tapered tunic torso & flared skirt
    fillPoly(
      c,
      [
        [-12, torsoTop + 2],
        [11, torsoTop + 2],
        [15, torsoTop + 32],
        [-14, torsoTop + 32],
      ],
      pal.tunic
    );
    // Shaded left pleat + sunlit right highlight + central tunic crease
    fillPoly(
      c,
      [
        [-12, torsoTop + 2],
        [-3, torsoTop + 2],
        [-5, torsoTop + 32],
        [-14, torsoTop + 32],
      ],
      pal.tunicShadow
    );
    fillPoly(
      c,
      [
        [5, torsoTop + 3],
        [11, torsoTop + 3],
        [15, torsoTop + 31],
        [8, torsoTop + 31],
      ],
      pal.tunicLight
    );
    // Vertical fabric fold shadows on lower robe
    fillPoly(
      c,
      [
        [1, torsoTop + 17],
        [3.5, torsoTop + 17],
        [5, torsoTop + 32],
        [2, torsoTop + 32],
      ],
      pal.tunicShadow
    );

    // Waist sash / belt
    if (pal.sash && !pal.romanArmor) {
      fillPoly(
        c,
        [
          [-12, torsoTop + 15],
          [13, torsoTop + 15],
          [13, torsoTop + 18.5],
          [-12, torsoTop + 18.5],
        ],
        pal.sash
      );
      fillPoly(
        c,
        [
          [3, torsoTop + 18],
          [6, torsoTop + 18],
          [8, torsoTop + 26],
          [4, torsoTop + 26],
        ],
        pal.sash
      );
    }

    if (pal.romanArmor) {
      // Sculpted steel cuirass + leather pteruges + flowing crimson cape
      fillPoly(
        c,
        [
          [-16, torsoTop + 2],
          [-6, torsoTop + 2],
          [-10 + swayPx, torsoTop + 33],
          [-19 + swayPx, torsoTop + 31],
        ],
        pal.mantle
      );
      fillPoly(
        c,
        [
          [-10, torsoTop],
          [11, torsoTop],
          [10, torsoTop + 18],
          [-10, torsoTop + 18],
        ],
        '#64748b'
      );
      fillPoly(
        c,
        [
          [-8, torsoTop + 1],
          [9, torsoTop + 1],
          [8, torsoTop + 16],
          [-8, torsoTop + 16],
        ],
        '#94a3b8'
      );
      fillPoly(
        c,
        [
          [2, torsoTop + 2],
          [9, torsoTop + 2],
          [8, torsoTop + 14],
          [2, torsoTop + 14],
        ],
        '#cbd5e1'
      );
      // Leather belt & bronze clasp
      fillPoly(
        c,
        [
          [-10, torsoTop + 16],
          [11, torsoTop + 16],
          [11, torsoTop + 20],
          [-10, torsoTop + 20],
        ],
        '#78350f'
      );
      c.fillStyle = '#facc15';
      c.fillRect(1, Math.round(torsoTop + 16), 4, 4);
    } else {
      // Draped diagonal cloak/mantle with sunlit shoulder rim & breeze sway at hem
      fillPoly(
        c,
        [
          [-15, torsoTop + 1],
          [-4, torsoTop],
          [10, torsoTop + 4],
          [4, torsoTop + 14],
          [-5 + swayPx * 0.4, torsoTop + 32],
          [-17 + swayPx, torsoTop + 31],
        ],
        pal.mantle
      );
      fillPoly(
        c,
        [
          [-14, torsoTop + 7],
          [-5, torsoTop + 12],
          [-8 + swayPx * 0.5, torsoTop + 32],
          [-17 + swayPx, torsoTop + 31],
        ],
        pal.mantleShadow
      );
      fillPoly(
        c,
        [
          [-5, torsoTop + 1],
          [9, torsoTop + 3],
          [7, torsoTop + 7],
          [-3, torsoTop + 6],
        ],
        pal.mantleLight
      );
      // Diagonal fold crease across chest
      fillPoly(
        c,
        [
          [-10, torsoTop + 11],
          [2, torsoTop + 9],
          [0, torsoTop + 12],
          [-11, torsoTop + 15],
        ],
        pal.mantleLight
      );
    }
  }

  // 6. Neck & Collar Shadow
  if (!pal.hoodedDeath) {
    fillPoly(
      c,
      [
        [-5, headCy + 11],
        [5, headCy + 11],
        [5, torsoTop + 4],
        [-5, torsoTop + 4],
      ],
      pal.skinShadow
    );
    fillPoly(
      c,
      [
        [0, headCy + 11],
        [5, headCy + 11],
        [5, torsoTop + 3],
        [0, torsoTop + 3],
      ],
      pal.skin
    );
  }

  // 7. Expressive 3/4 Profile Head, Detailed Eyes, Nose, Hair & Beard
  if (pal.hoodedDeath) {
    fillEllipse(c, 0, headCy + 1, 13, 14.5, pal.mantle);
    fillEllipse(c, 2, headCy + 3, 9, 11, '#040308');
    c.fillStyle = '#94a3b8';
    c.fillRect(1, Math.round(headCy + 1), 3, 2);
    c.fillRect(6, Math.round(headCy + 1), 3, 2);
  } else {
    // Cranium + contoured 3/4 jaw & chin
    fillEllipse(c, 0, headCy, 12.6, 13.5, pal.skin);
    // Nose bridge + sculpted tip + shadow
    fillPoly(
      c,
      [
        [7, headCy - 2],
        [14.2, headCy + 3.5],
        [12, headCy + 6],
        [8, headCy + 6],
      ],
      pal.skin
    );
    c.fillStyle = pal.skinShadow;
    c.fillRect(10, Math.round(headCy + 5), 3, 1);

    // Warm jawline & chin shadow
    fillPoly(
      c,
      [
        [-10, headCy + 5],
        [-3, headCy + 10],
        [9, headCy + 11.5],
        [3, headCy + 13.8],
        [-8, headCy + 11],
      ],
      pal.skinShadow
    );
    // Sunlit brow & cheekbone highlight
    fillEllipse(c, 4.5, headCy - 3.5, 5.5, 4, pal.skinLight);

    // Sculpted Ear
    fillEllipse(c, -6.5, headCy + 2.5, 3, 3.8, pal.skinShadow);
    fillEllipse(c, -5.8, headCy + 2.5, 1.8, 2.4, pal.skin);

    // Soft warm cheek blush
    c.fillStyle = '#d47459';
    c.fillRect(3, Math.round(headCy + 4), 3, 2);

    // Expressive Eye (with iris, pupil, specular catchlight & animated brow!)
    const eyeY = Math.round(headCy);
    const browTilt =
      expression === 'surprised' || expression === 'afraid'
        ? -2
        : expression === 'sad'
        ? 1
        : expression === 'solemn'
        ? 1
        : 0;
    c.fillStyle = pal.hairDark;
    c.fillRect(2, eyeY - 5 + browTilt, 7, 1.5);

    if (blindfolded) {
      fillPoly(
        c,
        [
          [-10, eyeY - 3],
          [11, eyeY - 3],
          [11, eyeY + 3],
          [-10, eyeY + 3],
        ],
        '#ebe3ce'
      );
      c.fillStyle = '#bfb393';
      c.fillRect(-8, eyeY, 17, 1.5);
      c.fillStyle = '#ffffff';
      c.fillRect(-5, eyeY - 2, 12, 1);
    } else if (blink) {
      c.fillStyle = '#24181e';
      c.fillRect(3, eyeY, 6, 1.5);
    } else {
      // Sclera
      c.fillStyle = '#ffffff';
      c.fillRect(2, eyeY - 2, 7, 4);
      // Iris + Dark pupil
      c.fillStyle = pal.eyeColor || '#3b2419';
      c.fillRect(5, eyeY - 2, 4, 4);
      c.fillStyle = '#14111c';
      c.fillRect(6, eyeY - 1, 2, 3);
      // Specular catchlight
      c.fillStyle = '#ffffff';
      c.fillRect(5, eyeY - 2, 1.5, 1.5);
      // Upper lash line
      c.fillStyle = '#24181c';
      c.fillRect(2, eyeY - 3, 7, 1);
    }

    // Mouth / Emotion + Speaking Animation
    const mouthY = Math.round(headCy + 7.5);
    if (mouthOpen) {
      c.fillStyle = '#5c1f16';
      c.fillRect(5, mouthY, 4.5, 3);
      c.fillStyle = '#fda4af';
      c.fillRect(6, mouthY + 1.5, 2.5, 1.5);
    } else if (expression === 'happy') {
      c.fillStyle = '#7c3322';
      c.fillRect(4.5, mouthY, 5.5, 1.5);
      c.fillRect(9.5, mouthY - 1, 1.5, 1.5);
      c.fillStyle = '#ffffff';
      c.fillRect(6, mouthY, 3, 1);
    } else if (expression === 'surprised' || expression === 'afraid') {
      c.fillStyle = '#5c1f16';
      c.fillRect(6, mouthY, 3, 3);
    } else if (expression === 'sad') {
      c.fillStyle = '#7c3322';
      c.fillRect(5, mouthY + 1, 4, 1.5);
      c.fillRect(4, mouthY + 2, 1.5, 1);
      // Tear glint
      c.fillStyle = '#60a5fa';
      c.fillRect(5, eyeY + 3, 1.5, 3);
    } else {
      c.fillStyle = '#7c3322';
      c.fillRect(5, mouthY, 4.5, 1.5);
    }

    // Beard & Mustache (organic contoured jawline beard)
    if (pal.beard) {
      fillPoly(
        c,
        [
          [-4.5, headCy + 5.5],
          [0, headCy + 8.5],
          [10, headCy + 7.5],
          [11.5, headCy + 11.5],
          [7.5, headCy + 14.5],
          [-3, headCy + 13],
          [-6.5, headCy + 8.5],
        ],
        pal.hair
      );
      fillPoly(
        c,
        [
          [-4, headCy + 10],
          [7, headCy + 11.5],
          [5.5, headCy + 14.5],
          [-3, headCy + 13],
        ],
        pal.hairDark
      );
      fillEllipse(c, 5, headCy + 9.5, 2.5, 1.5, pal.hairLight);
      c.fillStyle = pal.skin;
      c.fillRect(6, mouthY, 3.5, 1.5);
    }

    // Hair / Veil / Helmet / Crown (sculpted wavy locks + subtle breeze sway)
    if (pal.veil) {
      fillPoly(
        c,
        [
          [-14, headCy - 4],
          [-8, headCy - 15],
          [7, headCy - 14],
          [11, headCy - 7],
          [3, headCy - 6],
          [-5, headCy + 3],
          [-7, headCy + 20],
          [-15, headCy + 19],
        ],
        pal.veil
      );
      fillEllipse(c, 0, headCy - 11, 8, 3.2, pal.mantleLight);
      // Sunlit hairline peek
      fillPoly(
        c,
        [
          [3, headCy - 8],
          [9, headCy - 6],
          [6, headCy - 4],
          [1, headCy - 5],
        ],
        pal.hair
      );
    } else if (pal.romanArmor) {
      fillPoly(
        c,
        [
          [-13, headCy - 3],
          [-9.5, headCy - 14],
          [9.5, headCy - 14],
          [13, headCy - 3],
          [3, headCy - 5],
          [-5, headCy + 6],
          [-12, headCy + 6],
        ],
        '#94a3b8'
      );
      fillEllipse(c, 1, headCy - 10, 7, 2.5, '#cbd5e1');
      // Helmet crest plume
      fillPoly(
        c,
        [
          [-7, headCy - 14],
          [-4, headCy - 22],
          [6, headCy - 21],
          [8.5, headCy - 14],
        ],
        '#dc2626'
      );
      fillEllipse(c, 1.5, headCy - 18, 4.5, 2, '#f87171');
    } else {
      fillEllipse(c, -2, headCy - 8.5, 13, 8, pal.hair);
      fillPoly(
        c,
        [
          [-14.5, headCy - 8],
          [-8.5, headCy - 17.5],
          [0, headCy - 19],
          [7, headCy - 16],
          [13.5, headCy - 9],
          [10, headCy - 4],
          [2, headCy - 6.5],
          [-5.5, headCy - 1.5],
          [-7, headCy + 7],
          [-13, headCy + 7],
        ],
        pal.hair
      );
      // Shaded nape + sunlit crown highlight locks
      fillPoly(
        c,
        [
          [-14.5, headCy - 4],
          [-8, headCy - 2.5],
          [-8, headCy + 8.5],
          [-13.5, headCy + 6],
        ],
        pal.hairDark
      );
      fillEllipse(c, 1.5, headCy - 13, 7.5, 3, pal.hairLight);
      // Wind-kissed bangs locks
      fillPoly(
        c,
        [
          [3, headCy - 8.5],
          [11.5 + swayPx * 0.3, headCy - 6],
          [9 + swayPx * 0.3, headCy - 3],
          [1.5, headCy - 5],
        ],
        pal.hair
      );
      fillPoly(
        c,
        [
          [-4, headCy - 7],
          [3, headCy - 6],
          [1, headCy - 2.5],
          [-4, headCy - 4],
        ],
        pal.hairLight
      );

      if (pal.headband) {
        fillPoly(
          c,
          [
            [-11, headCy - 8.5],
            [8.5, headCy - 10],
            [8.5, headCy - 7],
            [-11, headCy - 5.5],
          ],
          pal.headband
        );
      }
      if (pal.crown) {
        fillPoly(
          c,
          [
            [-10, headCy - 12],
            [11, headCy - 12],
            [10, headCy - 17],
            [5.5, headCy - 14],
            [1.5, headCy - 18.5],
            [-4, headCy - 14],
            [-8.5, headCy - 17],
          ],
          '#facc15'
        );
        fillEllipse(c, 1.5, headCy - 14.5, 2, 1.2, '#fef9c3');
      }
    }
  }

  // 8. Front Arm (upper sleeve, cuff, hand + expressive gesture motion)
  if (pose === 'arms_up' || pose === 'bless') {
    const raise = (pose === 'arms_up' ? -18 : -7) - gestureLift * 2;
    fillPoly(
      c,
      [
        [1.5, torsoTop + 7],
        [15.5, torsoTop + raise],
        [18.5, torsoTop + raise + 5.5],
        [4.5, torsoTop + 14],
      ],
      pal.tunicLight
    );
    fillEllipse(c, 18.5, torsoTop + raise + 1.5, 3.8, 3.8, pal.skin);
  } else if (pose === 'pray' || pose === 'kneel' || pose === 'sit_mat') {
    fillPoly(
      c,
      [
        [0, torsoTop + 8],
        [14, torsoTop + 12],
        [14, torsoTop + 18],
        [0, torsoTop + 15],
      ],
      pal.tunicLight
    );
    fillEllipse(c, 16, torsoTop + 14, 3.8, 3.4, pal.skin);
  } else if (pose === 'fear') {
    fillPoly(
      c,
      [
        [1.5, torsoTop + 7],
        [11.5, torsoTop + 1],
        [13, torsoTop + 7],
        [3, torsoTop + 13],
      ],
      pal.tunicLight
    );
    fillEllipse(c, 13.5, torsoTop + 3, 3.5, 3.5, pal.skin);
  } else {
    const armSwing =
      pose === 'walk' || pose === 'run'
        ? -stride * 0.72
        : gestureLift > 0
        ? -4.5
        : 0;
    const armRaiseY = gestureLift > 0 ? -4 : 0;
    if (pal.modernClothes) {
      // Casual jacket / t-shirt sleeve + forearm + hand
      fillPoly(
        c,
        [
          [-3, torsoTop + 5],
          [4.5, torsoTop + 5],
          [5.5 + armSwing * 0.6, torsoTop + 16 + armRaiseY],
          [-2 + armSwing * 0.6, torsoTop + 16 + armRaiseY],
        ],
        pal.mantleLight
      );
      fillPoly(
        c,
        [
          [-1.5 + armSwing * 0.6, torsoTop + 15 + armRaiseY],
          [5 + armSwing * 0.6, torsoTop + 15 + armRaiseY],
          [5.8 + armSwing, torsoTop + 23 + armRaiseY],
          [-1 + armSwing, torsoTop + 23 + armRaiseY],
        ],
        pal.skin
      );
      fillEllipse(c, 2.2 + armSwing, torsoTop + 24.5 + armRaiseY, 3.5, 3.5, pal.skin);
    } else {
      fillPoly(
        c,
        [
          [-3, torsoTop + 6],
          [4.5, torsoTop + 6],
          [6 + armSwing, torsoTop + 23 + armRaiseY],
          [-1.5 + armSwing, torsoTop + 23 + armRaiseY],
        ],
        pal.tunicLight
      );
      fillEllipse(c, 2 + armSwing, torsoTop + 25 + armRaiseY, 3.6, 3.6, pal.skin);
    }
  }

  // Staff / Shepherd Crook
  if (pal.staff || pal.shepherdCrook) {
    fillPoly(
      c,
      [
        [17, -74 + yOff],
        [20.5, -74 + yOff],
        [20.5, 0],
        [17, 0],
      ],
      '#6e472b'
    );
    fillPoly(
      c,
      [
        [18, -74 + yOff],
        [19.5, -74 + yOff],
        [19.5, 0],
        [18, 0],
      ],
      '#8f5e39'
    );
    if (pal.shepherdCrook) {
      fillPoly(
        c,
        [
          [12.5, -77 + yOff],
          [21, -77 + yOff],
          [21, -73 + yOff],
          [15, -73 + yOff],
          [15, -68 + yOff],
          [12, -68 + yOff],
        ],
        '#6e472b'
      );
    }
  }

  // Roman Spear
  if (pal.romanArmor) {
    fillPoly(
      c,
      [
        [18.5, -83 + yOff],
        [21.5, -83 + yOff],
        [21.5, 0],
        [18.5, 0],
      ],
      '#78350f'
    );
    fillPoly(
      c,
      [
        [20, -96 + yOff],
        [24.5, -83 + yOff],
        [15.5, -83 + yOff],
      ],
      '#e2e8f0'
    );
  }

  // Blind walking cane or wooden underarm crutch prop
  if (blindfolded) {
    fillPoly(
      c,
      [
        [10, torsoTop + 19],
        [13.5, torsoTop + 19],
        [24, 0],
        [20.5, 0],
      ],
      '#855836'
    );
  }
  if (crutch) {
    fillPoly(
      c,
      [
        [8.5, torsoTop + 4],
        [18.5, torsoTop + 4],
        [18.5, torsoTop + 8.5],
        [8.5, torsoTop + 8.5],
      ],
      '#855836'
    );
    fillPoly(
      c,
      [
        [12, torsoTop + 7.5],
        [15.5, torsoTop + 7.5],
        [15.5, 0],
        [12, 0],
      ],
      '#6e472b'
    );
  }

  c.restore();

  // 9. Crisp Alpha Threshold + 1px Dark Pixel Outline Pass (#17101c)
  const img = c.getImageData(0, 0, SPRITE_W, SPRITE_H);
  const d = img.data;
  const solid = new Uint8Array(SPRITE_W * SPRITE_H);

  for (let i = 0; i < SPRITE_W * SPRITE_H; i++) {
    const a = d[i * 4 + 3];
    if (a >= 112) {
      d[i * 4 + 3] = 255;
      solid[i] = 1;
    } else {
      d[i * 4 + 3] = 0;
    }
  }

  for (let py = 1; py < SPRITE_H - 1; py++) {
    for (let pxIdx = 1; pxIdx < SPRITE_W - 1; pxIdx++) {
      const idx = py * SPRITE_W + pxIdx;
      if (solid[idx] === 0) {
        if (
          solid[idx - 1] ||
          solid[idx + 1] ||
          solid[idx - SPRITE_W] ||
          solid[idx + SPRITE_W]
        ) {
          const p4 = idx * 4;
          d[p4] = 23;
          d[p4 + 1] = 16;
          d[p4 + 2] = 28;
          d[p4 + 3] = 255;
        }
      }
    }
  }

  c.putImageData(img, 0, 0);

  // 10. Halo drawn cleanly above hair outline
  if (pal.halo) {
    c.save();
    c.translate(ANCHOR_X, ANCHOR_Y);
    c.strokeStyle = '#fde047';
    c.lineWidth = 2.2;
    c.beginPath();
    c.ellipse(0, -96 + yOff, 12.5, 3.2, 0, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }

  if (SPRITE_CACHE.size > 320) {
    const firstKey = SPRITE_CACHE.keys().next().value;
    if (firstKey) SPRITE_CACHE.delete(firstKey);
  }
  SPRITE_CACHE.set(key, canvas);
  return canvas;
}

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
    blindfolded = false,
    crutch = false,
  } = opts;

  if (id === 'jesus_bebe') {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(scale, scale);
    ctx.fillStyle =
      Math.floor(frame / 24) % 2 === 0 ? 'rgba(254, 240, 138, 0.38)' : 'rgba(254, 240, 138, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, -8, 17, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Outlined swaddled body
    fillEllipse(ctx, 0, -7, 11.5, 5.5, '#17101c');
    fillEllipse(ctx, 0, -7, 10.5, 4.5, '#f7f3e8');
    fillEllipse(ctx, 0, -8.5, 7, 2.2, '#ffffff');
    // Head + soft features + halo
    fillEllipse(ctx, -7, -10.5, 5.2, 5.2, '#17101c');
    fillEllipse(ctx, -7, -10.5, 4.2, 4.2, '#f0b88f');
    ctx.fillStyle = '#3b2416';
    ctx.fillRect(-7, -11, 2.5, 1);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(-7, -17.5, 5.2, 1.8, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const breathe =
    pose === 'idle' || pose === 'arms_up' || pose === 'bless'
      ? Math.floor(frame / 28) % 2 === 1
        ? -1
        : 0
      : 0;
  const walkStep =
    pose === 'walk'
      ? Math.floor(frame / 7) % 4
      : pose === 'run'
      ? Math.floor(frame / 4) % 4
      : 0;
  const wingFlap = Math.floor(frame / 18) % 2;
  const clothSway = Math.floor(frame / 24) % 2;
  const blink = frame % 165 > 158;
  const mouthOpen = speaking && frame % 12 < 6;
  const gestureLift = speaking && Math.floor(frame / 18) % 2 === 1 ? 1 : 0;
  const fearShake = pose === 'fear' ? (frame % 6 < 3 ? -1 : 1) : 0;

  const sprite = buildOutlinedSpriteCanvas(
    id,
    pose,
    expression,
    walkStep,
    breathe,
    wingFlap,
    clothSway,
    blink,
    mouthOpen,
    gestureLift,
    tintVariant,
    blindfolded,
    crutch
  );

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(x + fearShake), Math.round(y));

  // Ground cast shadow
  if (pose !== 'sit' && pose !== 'sit_pulpit') {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.round(14 * scale), Math.round(3.2 * scale), 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Atmospheric rim aura behind character
  if (rimColor) {
    ctx.fillStyle = rimColor;
    ctx.globalAlpha = 0.14;
    ctx.beginPath();
    ctx.ellipse(0, Math.round(-42 * scale), Math.round(19 * scale), Math.round(36 * scale), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  ctx.scale((flip ? -1 : 1) * scale, scale);
  ctx.drawImage(sprite, -ANCHOR_X, -ANCHOR_Y);
  ctx.restore();
}
