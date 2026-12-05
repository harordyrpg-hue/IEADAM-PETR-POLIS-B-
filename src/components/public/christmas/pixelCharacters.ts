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
  longHair?: boolean;
  headband?: string;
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
  // Reference foreground traveler (Bethlehem Welcome hero!) — White tunic + plum-crimson draped mantle, fluffy chestnut hair & beard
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
    headband: '#9d2b59',
    longHair: true,
  },
};

const TINT_SWAPS = [
  { tunic: '#526487', tunicLight: '#6c81ab', tunicShadow: '#34415c', mantle: '#9c7b56', mantleLight: '#bd986e', mantleShadow: '#664d32' },
  { tunic: '#5d7357', tunicLight: '#789471', tunicShadow: '#394a35', mantle: '#8f6949', mantleLight: '#b0845f', mantleShadow: '#593e28' },
  { tunic: '#7d5659', tunicLight: '#9e7074', tunicShadow: '#4d3234', mantle: '#6a6f87', mantleLight: '#898fa8', mantleShadow: '#414557' },
  { tunic: '#6b634e', tunicLight: '#8c8369', tunicShadow: '#423d2f', mantle: '#825042', mantleLight: '#a66b5a', mantleShadow: '#4f2e24' },
];

// Offscreen sprite rasterizer + 1px dark outline + LRU cache
const SPRITE_W = 84;
const SPRITE_H = 92;
const ANCHOR_X = 42;
const ANCHOR_Y = 82;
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
  blink: boolean,
  mouthOpen: boolean,
  tintVariant: number
): HTMLCanvasElement {
  const key = `${id}|${pose}|${expression}|${walkStep}|${breathe}|${wingFlap}|${blink ? 1 : 0}|${mouthOpen ? 1 : 0}|${tintVariant}`;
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

  const stride = walkStep === 1 ? -3.5 : walkStep === 3 ? 3.5 : 0;
  const bob = (pose === 'walk' || pose === 'run') && walkStep % 2 === 1 ? -1.5 : 0;
  const isKneeling = pose === 'kneel' || pose === 'pray';
  const yOff = (isKneeling ? 11 : breathe) + bob;

  // 1. Angel Wings (layered curved feathers behind torso)
  if (pal.wings) {
    const fy = yOff + wingFlap * 2;
    fillPoly(
      c,
      [
        [-6, -34 + fy],
        [-28, -50 + fy],
        [-31, -40 + fy],
        [-24, -30 + fy],
        [-14, -22 + fy],
        [-5, -20 + fy],
      ],
      '#e2e8f0'
    );
    fillPoly(
      c,
      [
        [-7, -34 + fy],
        [-25, -47 + fy],
        [-24, -40 + fy],
        [-11, -28 + fy],
      ],
      '#ffffff'
    );
    fillPoly(
      c,
      [
        [-9, -28 + fy],
        [-22, -31 + fy],
        [-18, -23 + fy],
        [-6, -21 + fy],
      ],
      '#cbd5e1'
    );
  }

  // 2. Flowing Back Hair / Veil
  const headCy = -48 + yOff;
  if (pal.veil) {
    fillPoly(
      c,
      [
        [-11, headCy - 4],
        [-14, headCy + 20],
        [-4, headCy + 22],
        [4, headCy + 10],
      ],
      pal.veilShadow || pal.mantleShadow
    );
  } else if (pal.longHair) {
    fillPoly(
      c,
      [
        [-11, headCy - 4],
        [-13, headCy + 19],
        [-3, headCy + 18],
        [-2, headCy + 4],
      ],
      pal.hairDark
    );
    fillEllipse(c, -9, headCy + 8, 4.5, 9, pal.hair);
  }

  // 3. Back Arm (raised if arms_up)
  if (pose === 'arms_up') {
    fillPoly(
      c,
      [
        [4, -34 + yOff],
        [10, -49 + yOff],
        [13, -47 + yOff],
        [8, -32 + yOff],
      ],
      pal.tunicShadow
    );
    fillEllipse(c, 12, -50 + yOff, 2.5, 2.5, pal.skin);
  }

  // 4. Lower Robe / Legs / Sandals
  if (isKneeling) {
    fillPoly(
      c,
      [
        [-12, -4],
        [-9, -15],
        [10, -14],
        [12, -2],
        [-11, 0],
      ],
      pal.tunicShadow
    );
    fillPoly(
      c,
      [
        [-8, -14],
        [8, -13],
        [10, -4],
        [-7, -4],
      ],
      pal.tunic
    );
  } else if (pose !== 'sit' && pose !== 'sit_pulpit') {
    // Back leg
    fillPoly(
      c,
      [
        [-6 + stride * 0.7, -17],
        [-1 + stride * 0.7, -17],
        [0 + stride, -2],
        [-6 + stride, -2],
      ],
      pal.tunicShadow
    );
    fillEllipse(c, -2 + stride, -1.5, 4, 2, '#3d2417');

    // Front leg
    fillPoly(
      c,
      [
        [-1 - stride * 0.6, -17],
        [6 - stride * 0.6, -17],
        [7 - stride, -2],
        [0 - stride, -2],
      ],
      pal.tunic
    );
    fillPoly(
      c,
      [
        [2 - stride * 0.6, -17],
        [6 - stride * 0.6, -17],
        [7 - stride, -2],
        [3 - stride, -2],
      ],
      pal.tunicLight
    );
    fillEllipse(c, 4 - stride, -1.5, 4.2, 2, '#29170d');
  }

  // 5. Sculpted Torso, Tunic & Draped Mantle
  const torsoTop = -36 + yOff;
  if (pal.hoodedDeath) {
    fillPoly(
      c,
      [
        [-11, torsoTop + 2],
        [9, torsoTop + 2],
        [13, -1],
        [-14, -1],
      ],
      pal.tunic
    );
    fillPoly(
      c,
      [
        [-11, torsoTop + 4],
        [-2, torsoTop + 4],
        [-4, -1],
        [-13, -1],
      ],
      pal.mantleShadow
    );
  } else {
    // Base tunic with tapered shoulders & slight hem flare
    fillPoly(
      c,
      [
        [-8, torsoTop + 1],
        [8, torsoTop + 1],
        [10, torsoTop + 22],
        [-10, torsoTop + 22],
      ],
      pal.tunic
    );
    // Shaded left tunic panel & sunlit right edge
    fillPoly(
      c,
      [
        [-8, torsoTop + 1],
        [-2, torsoTop + 1],
        [-3, torsoTop + 22],
        [-10, torsoTop + 22],
      ],
      pal.tunicShadow
    );
    fillPoly(
      c,
      [
        [4, torsoTop + 2],
        [8, torsoTop + 2],
        [10, torsoTop + 21],
        [6, torsoTop + 21],
      ],
      pal.tunicLight
    );

    if (pal.romanArmor) {
      // Sculpted steel cuirass & crimson cape
      fillPoly(
        c,
        [
          [-11, torsoTop + 1],
          [-5, torsoTop + 1],
          [-7, torsoTop + 23],
          [-13, torsoTop + 22],
        ],
        pal.mantle
      );
      fillPoly(
        c,
        [
          [-7, torsoTop],
          [8, torsoTop],
          [7, torsoTop + 13],
          [-7, torsoTop + 13],
        ],
        '#94a3b8'
      );
      fillPoly(
        c,
        [
          [2, torsoTop + 1],
          [7, torsoTop + 1],
          [6, torsoTop + 11],
          [2, torsoTop + 11],
        ],
        '#cbd5e1'
      );
      fillPoly(
        c,
        [
          [-7, torsoTop + 12],
          [8, torsoTop + 12],
          [8, torsoTop + 15],
          [-7, torsoTop + 15],
        ],
        '#78350f'
      );
    } else {
      // Draped diagonal cloak/mantle (matching reference foreground traveler!)
      fillPoly(
        c,
        [
          [-10, torsoTop + 1],
          [-3, torsoTop],
          [7, torsoTop + 3],
          [3, torsoTop + 10],
          [-4, torsoTop + 22],
          [-12, torsoTop + 22],
        ],
        pal.mantle
      );
      fillPoly(
        c,
        [
          [-10, torsoTop + 5],
          [-4, torsoTop + 8],
          [-6, torsoTop + 22],
          [-12, torsoTop + 22],
        ],
        pal.mantleShadow
      );
      fillPoly(
        c,
        [
          [-4, torsoTop + 1],
          [6, torsoTop + 2],
          [5, torsoTop + 5],
          [-2, torsoTop + 4],
        ],
        pal.mantleLight
      );
    }
  }

  // 6. Neck
  if (!pal.hoodedDeath) {
    fillPoly(
      c,
      [
        [-3, headCy + 8],
        [4, headCy + 8],
        [4, torsoTop + 3],
        [-3, torsoTop + 3],
      ],
      pal.skinShadow
    );
    fillPoly(
      c,
      [
        [0, headCy + 8],
        [4, headCy + 8],
        [4, torsoTop + 2],
        [0, torsoTop + 2],
      ],
      pal.skin
    );
  }

  // 7. Rounded 3/4 Profile Head & Sculpted Face
  if (pal.hoodedDeath) {
    fillEllipse(c, 0, headCy + 1, 9.5, 10.5, pal.mantle);
    fillEllipse(c, 2, headCy + 2, 6.5, 8, '#040308');
    c.fillStyle = '#94a3b8';
    c.fillRect(1, Math.round(headCy + 1), 2, 2);
    c.fillRect(5, Math.round(headCy + 1), 2, 2);
  } else {
    // Cranium + tapered 3/4 jaw/chin
    fillEllipse(c, 0, headCy, 9.2, 9.8, pal.skin);
    fillPoly(
      c,
      [
        [5, headCy - 1],
        [10.2, headCy + 2.5],
        [8.5, headCy + 4.5],
        [6, headCy + 4.5],
      ],
      pal.skin
    ); // gentle sculpted nose tip
    fillPoly(
      c,
      [
        [-7, headCy + 4],
        [-2, headCy + 7],
        [6, headCy + 8.5],
        [2, headCy + 10.2],
        [-6, headCy + 8],
      ],
      pal.skinShadow
    ); // warm chin & jaw shadow
    fillEllipse(c, 3.5, headCy - 2, 4, 3.2, pal.skinLight); // sunlit cheek/brow
    // Ear
    fillEllipse(c, -4.5, headCy + 2, 2.2, 2.8, pal.skinShadow);
    fillEllipse(c, -4, headCy + 2, 1.3, 1.8, pal.skin);

    // Subtle warm cheek blush
    c.fillStyle = '#d47459';
    c.fillRect(3, Math.round(headCy + 3), 2, 1);

    // Expressive Pixel Eye (white sclera + dark iris + white highlight + curved brow)
    const eyeY = Math.round(headCy);
    const browShift = expression === 'surprised' || expression === 'afraid' ? -1 : expression === 'sad' ? 1 : 0;
    c.fillStyle = pal.hairDark;
    c.fillRect(2, eyeY - 3 + browShift, 5, 1);

    if (blink) {
      c.fillStyle = '#24181e';
      c.fillRect(3, eyeY, 4, 1);
    } else {
      c.fillStyle = '#ffffff';
      c.fillRect(2, eyeY - 1, 5, 3);
      c.fillStyle = '#1d1829';
      c.fillRect(4, eyeY - 1, 3, 3);
      c.fillStyle = '#ffffff';
      c.fillRect(4, eyeY - 1, 1, 1);
      c.fillStyle = '#2e2024';
      c.fillRect(2, eyeY - 2, 5, 1);
    }

    // Mouth / Expression
    const mouthY = Math.round(headCy + 5.5);
    if (mouthOpen) {
      c.fillStyle = '#5c1f16';
      c.fillRect(4, mouthY, 3, 2);
      c.fillStyle = '#fda4af';
      c.fillRect(5, mouthY + 1, 1, 1);
    } else if (expression === 'happy') {
      c.fillStyle = '#7c3322';
      c.fillRect(4, mouthY, 4, 1);
      c.fillRect(7, mouthY - 1, 1, 1);
    } else if (expression === 'surprised' || expression === 'afraid') {
      c.fillStyle = '#5c1f16';
      c.fillRect(5, mouthY, 2, 2);
    } else if (expression === 'sad') {
      c.fillStyle = '#7c3322';
      c.fillRect(4, mouthY + 1, 3, 1);
      c.fillStyle = '#60a5fa';
      c.fillRect(4, eyeY + 3, 1, 2);
    } else {
      c.fillStyle = '#7c3322';
      c.fillRect(4, mouthY, 3, 1);
    }

    // Beard & Mustache (organic curved jawline beard matching reference traveler!)
    if (pal.beard) {
      fillPoly(
        c,
        [
          [-3, headCy + 4],
          [0, headCy + 6],
          [7.5, headCy + 5.5],
          [8.5, headCy + 8.5],
          [5.5, headCy + 10.5],
          [-2, headCy + 9.5],
          [-4.5, headCy + 6],
        ],
        pal.hair
      );
      fillPoly(
        c,
        [
          [-3, headCy + 7.5],
          [5, headCy + 8.5],
          [4, headCy + 10.5],
          [-2, headCy + 9.5],
        ],
        pal.hairDark
      );
      c.fillStyle = pal.skin;
      c.fillRect(5, mouthY, 2, 1);
    }

    // Hair / Veil / Helmet / Crown (sculpted organic curls & wavy locks!)
    if (pal.veil) {
      fillPoly(
        c,
        [
          [-10, headCy - 3],
          [-6, headCy - 11],
          [5, headCy - 10],
          [8, headCy - 5],
          [2, headCy - 4],
          [-4, headCy + 2],
          [-5, headCy + 15],
          [-11, headCy + 14],
        ],
        pal.veil
      );
      fillEllipse(c, 0, headCy - 8, 6, 2.5, pal.mantleLight);
    } else if (pal.romanArmor) {
      fillPoly(
        c,
        [
          [-9.5, headCy - 2],
          [-7, headCy - 10],
          [7, headCy - 10],
          [9.5, headCy - 2],
          [2, headCy - 4],
          [-4, headCy + 4],
          [-9, headCy + 4],
        ],
        '#94a3b8'
      );
      fillPoly(
        c,
        [
          [-5, headCy - 10],
          [-3, headCy - 16],
          [4, headCy - 15],
          [6, headCy - 10],
        ],
        '#dc2626'
      );
      fillEllipse(c, 1, headCy - 13, 3, 1.5, '#f87171');
    } else {
      // Fluffy sculpted hair dome + sideburn + layered forehead locks!
      fillEllipse(c, -1.5, headCy - 6, 9.5, 5.8, pal.hair);
      fillPoly(
        c,
        [
          [-10.5, headCy - 6],
          [-6, headCy - 12.5],
          [0, headCy - 13.5],
          [5, headCy - 11.5],
          [9.5, headCy - 6.5],
          [7, headCy - 3],
          [1, headCy - 4.5],
          [-4, headCy - 1],
          [-5, headCy + 5],
          [-9.5, headCy + 5],
        ],
        pal.hair
      );
      // Shaded nape & sunlit crown locks
      fillPoly(
        c,
        [
          [-10.5, headCy - 3],
          [-6, headCy - 2],
          [-6, headCy + 6],
          [-10, headCy + 4],
        ],
        pal.hairDark
      );
      fillEllipse(c, 1, headCy - 9.5, 5.5, 2.2, pal.hairLight);
      // Curved bangs tip
      fillPoly(
        c,
        [
          [2, headCy - 6],
          [8, headCy - 4.5],
          [6.5, headCy - 2.5],
          [1, headCy - 3.5],
        ],
        pal.hair
      );

      if (pal.headband) {
        fillPoly(
          c,
          [
            [-8, headCy - 6],
            [6, headCy - 7],
            [6, headCy - 5],
            [-8, headCy - 4],
          ],
          pal.headband
        );
      }
      if (pal.crown) {
        fillPoly(
          c,
          [
            [-7, headCy - 9],
            [8, headCy - 9],
            [7, headCy - 12],
            [4, headCy - 10],
            [1, headCy - 13],
            [-3, headCy - 10],
            [-6, headCy - 12],
          ],
          '#facc15'
        );
      }
    }
  }

  // 8. Front Arm + Props
  if (pose === 'arms_up' || pose === 'bless') {
    const raise = pose === 'arms_up' ? -13 : -5;
    fillPoly(
      c,
      [
        [1, torsoTop + 5],
        [11, torsoTop + raise],
        [13, torsoTop + raise + 4],
        [3, torsoTop + 10],
      ],
      pal.tunicLight
    );
    fillEllipse(c, 13, torsoTop + raise + 1, 2.8, 2.8, pal.skin);
  } else if (pose === 'pray' || pose === 'kneel') {
    fillPoly(
      c,
      [
        [0, torsoTop + 6],
        [10, torsoTop + 11],
        [10, torsoTop + 15],
        [0, torsoTop + 11],
      ],
      pal.tunicLight
    );
    fillEllipse(c, 11.5, torsoTop + 12, 2.8, 2.5, pal.skin);
  } else if (pose === 'fear') {
    fillPoly(
      c,
      [
        [1, torsoTop + 5],
        [8, torsoTop + 1],
        [9, torsoTop + 5],
        [2, torsoTop + 9],
      ],
      pal.tunicLight
    );
    fillEllipse(c, 9.5, torsoTop + 2, 2.6, 2.6, pal.skin);
  } else {
    const armSwing = pose === 'walk' || pose === 'run' ? -stride * 0.7 : 0;
    fillPoly(
      c,
      [
        [-2, torsoTop + 4],
        [3, torsoTop + 4],
        [4 + armSwing, torsoTop + 16],
        [-1 + armSwing, torsoTop + 16],
      ],
      pal.tunicLight
    );
    fillEllipse(c, 1.5 + armSwing, torsoTop + 17.5, 2.6, 2.6, pal.skin);
  }

  // Staff / Shepherd Crook
  if (pal.staff || pal.shepherdCrook) {
    fillPoly(
      c,
      [
        [12, -52 + yOff],
        [14.5, -52 + yOff],
        [14.5, 0],
        [12, 0],
      ],
      '#6e472b'
    );
    if (pal.shepherdCrook) {
      fillPoly(
        c,
        [
          [9, -54 + yOff],
          [15, -54 + yOff],
          [15, -51 + yOff],
          [10.5, -51 + yOff],
          [10.5, -48 + yOff],
          [8.5, -48 + yOff],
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
        [13, -58 + yOff],
        [15, -58 + yOff],
        [15, 0],
        [13, 0],
      ],
      '#78350f'
    );
    fillPoly(
      c,
      [
        [14, -67 + yOff],
        [17, -58 + yOff],
        [11, -58 + yOff],
      ],
      '#e2e8f0'
    );
  }

  c.restore();

  // 9. Hard Alpha Threshold + Crisp 1px Dark Pixel Outline Pass!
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

  // Inject 1px dark outline (#19111d) around every solid pixel edge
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
          d[p4] = 25;
          d[p4 + 1] = 17;
          d[p4 + 2] = 29;
          d[p4 + 3] = 255;
        }
      }
    }
  }

  c.putImageData(img, 0, 0);

  // 10. Halo drawn AFTER outline pass so golden aura glows cleanly above head
  if (pal.halo) {
    c.save();
    c.translate(ANCHOR_X, ANCHOR_Y);
    c.strokeStyle = '#fde047';
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(0, -64 + yOff, 9, 2.5, 0, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }

  if (SPRITE_CACHE.size > 240) {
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
  } = opts;

  // Special case: Baby Jesus in swaddling cloth inside glowing manger
  if (id === 'jesus_bebe') {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(scale, scale);
    ctx.fillStyle = Math.floor(frame / 14) % 2 === 0 ? 'rgba(254, 240, 138, 0.35)' : 'rgba(254, 240, 138, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, -7, 15, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Outlined swaddled body
    fillEllipse(ctx, 0, -6, 10, 4.8, '#1b121c');
    fillEllipse(ctx, 0, -6, 9, 3.8, '#f7f3e8');
    fillEllipse(ctx, 0, -7, 6, 2, '#ffffff');
    // Head + halo
    fillEllipse(ctx, -6, -9, 4.5, 4.5, '#1b121c');
    fillEllipse(ctx, -6, -9, 3.5, 3.5, '#f0b88f');
    ctx.fillStyle = '#3b2416';
    ctx.fillRect(-6, -9, 2, 1);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(-6, -15, 4.5, 1.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const breathe =
    pose === 'idle' || pose === 'arms_up' || pose === 'bless'
      ? Math.floor(frame / 18) % 2 === 1
        ? -1
        : 0
      : 0;
  const walkStep =
    pose === 'walk'
      ? Math.floor(frame / 5) % 4
      : pose === 'run'
      ? Math.floor(frame / 3) % 4
      : 0;
  const wingFlap = Math.floor(frame / 12) % 2;
  const blink = frame % 120 > 115;
  const mouthOpen = speaking && frame % 10 < 5;
  const fearShake = pose === 'fear' ? (frame % 4 < 2 ? -1 : 1) : 0;

  const sprite = buildOutlinedSpriteCanvas(
    id,
    pose,
    expression,
    walkStep,
    breathe,
    wingFlap,
    blink,
    mouthOpen,
    tintVariant
  );

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(x + fearShake), Math.round(y));

  // Ground shadow
  if (pose !== 'sit' && pose !== 'sit_pulpit') {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.round(11 * scale), Math.round(2.5 * scale), 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Optional warm atmospheric rim aura behind sprite
  if (rimColor) {
    ctx.fillStyle = rimColor;
    ctx.globalAlpha = 0.12;
    ctx.beginPath();
    ctx.ellipse(0, Math.round(-30 * scale), Math.round(15 * scale), Math.round(26 * scale), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  ctx.scale((flip ? -1 : 1) * scale, scale);
  ctx.drawImage(sprite, -ANCHOR_X, -ANCHOR_Y);
  ctx.restore();
}
