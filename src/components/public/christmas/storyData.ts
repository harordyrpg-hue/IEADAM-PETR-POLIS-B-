import { MusicThemeId, SfxKind } from './christmasAudioEngine.js';

export type StoryChapterId = 'intro' | 'part1' | 'part2' | 'final';

export interface StoryBeat {
  id: string;
  trackId: string;
  speaker?: string;
  speakerRole?: 'narrator' | 'scripture' | 'angel' | 'mary' | 'crowd' | 'centurion' | 'message';
  verseRef?: string;
  text: string;
  bannerText?: string;
  visualPhase: number; // Controls choreography within the scene canvas
  dialoguePosition?: 'top' | 'bottom';
  sfxOnEnter?: SfxKind;
}

export interface StoryScene {
  id: string;
  chapterId: StoryChapterId;
  chapterLabel: string;
  title: string;
  location?: string;
  verseRef?: string;
  musicTheme: MusicThemeId;
  nextButtonLabel?: string;
  beats: StoryBeat[];
}

export const CHAPTER_SUMMARIES: {
  id: StoryChapterId;
  label: string;
  shortLabel: string;
}[] = [
  { id: 'intro', label: 'Introdução — Antes de Tudo', shortLabel: 'Introdução' },
  { id: 'part1', label: 'Parte 1 — O Nascimento', shortLabel: 'Nascimento' },
  { id: 'part2', label: 'Parte 2 — A Missão e a Ressurreição', shortLabel: 'Missão & Vitória' },
  { id: 'final', label: 'Final — O Verdadeiro Sentido', shortLabel: 'Sentido do Natal' },
];

export const STORY_SCENES: StoryScene[] = [
  // =====================================================
  // INTRODUÇÃO — ANTES DE TUDO
  // =====================================================
  {
    id: 'intro_1',
    chapterId: 'intro',
    chapterLabel: 'Introdução — Antes de Tudo',
    title: 'Cena 1 — O Princípio',
    location: 'Antes da fundação do universo',
    verseRef: 'João 1:1-2',
    musicTheme: 'creation_space',
    nextButtonLabel: 'PRÓXIMO',
    beats: [
      {
        id: 'intro_1_b1',
        trackId: 'intro_1_beat_1',
        speaker: 'Escrituras · João 1:1-2',
        speakerRole: 'scripture',
        verseRef: 'João 1:1-2',
        text: 'No princípio era o Verbo, e o Verbo estava com Deus, e o Verbo era Deus.',
        visualPhase: 0,
        dialoguePosition: 'bottom',
        sfxOnEnter: 'flash',
      },
      {
        id: 'intro_1_b2',
        trackId: 'intro_1_beat_2',
        speaker: 'Escrituras · João 1:1-2',
        speakerRole: 'scripture',
        verseRef: 'João 1:1-2',
        text: 'Ele estava no princípio com Deus. Antes de haver estrelas, planetas ou tempo, a Luz de Deus já brilhava eternamente.',
        visualPhase: 1,
        dialoguePosition: 'bottom',
      },
    ],
  },
  {
    id: 'intro_2',
    chapterId: 'intro',
    chapterLabel: 'Introdução — Antes de Tudo',
    title: 'Cena 2 — A Criação',
    location: 'Planeta Terra · Jardim do Éden',
    verseRef: 'João 1:3 — ACF',
    musicTheme: 'eden_nature',
    nextButtonLabel: 'PRÓXIMO',
    beats: [
      {
        id: 'intro_2_b1',
        trackId: 'intro_2_beat_1',
        speaker: 'Escrituras · João 1:3 — ACF',
        speakerRole: 'scripture',
        verseRef: 'João 1:3 — ACF',
        text: 'Todas as coisas foram feitas por ele, e sem ele nada do que foi feito se fez.',
        visualPhase: 0,
        dialoguePosition: 'top',
        sfxOnEnter: 'chime',
      },
      {
        id: 'intro_2_b2',
        trackId: 'intro_2_beat_2',
        speaker: 'Narração',
        speakerRole: 'narrator',
        text: 'Montanhas se ergueram, rios começaram a correr, árvores e flores brotaram e os animais encheram a Terra. No Jardim do Éden, Adão e Eva caminhavam contemplando a beleza perfeita da criação.',
        visualPhase: 1,
        dialoguePosition: 'top',
      },
    ],
  },
  {
    id: 'intro_3',
    chapterId: 'intro',
    chapterLabel: 'Introdução — Antes de Tudo',
    title: 'Cena 3 — O Verbo se Fez Carne',
    location: 'Promessa da Redenção',
    verseRef: 'João 1:14',
    musicTheme: 'prophetic_transition',
    nextButtonLabel: 'PRÓXIMO',
    beats: [
      {
        id: 'intro_3_b1',
        trackId: 'intro_3_beat_1',
        speaker: 'Escrituras · João 1:14',
        speakerRole: 'scripture',
        verseRef: 'João 1:14',
        text: 'E o Verbo se fez carne, e habitou entre nós...',
        visualPhase: 0,
        dialoguePosition: 'top',
        sfxOnEnter: 'stone',
      },
      {
        id: 'intro_3_b2',
        trackId: 'intro_3_beat_2',
        speaker: 'Transição',
        speakerRole: 'message',
        bannerText: 'Mas para entender essa história, precisamos voltar ao começo...',
        text: 'Mas para entender essa história, precisamos voltar ao começo...',
        visualPhase: 1,
        dialoguePosition: 'bottom',
        sfxOnEnter: 'flash',
      },
    ],
  },

  // =====================================================
  // PARTE 1 — O NASCIMENTO DO SALVADOR
  // =====================================================
  {
    id: 'part1_1',
    chapterId: 'part1',
    chapterLabel: 'Parte 1 — O Nascimento do Salvador',
    title: 'Cena 1 — O Anjo Visita Maria',
    location: 'Uma pequena casa em Nazaré',
    verseRef: 'Lucas 1:26-38',
    musicTheme: 'nazareth_angel',
    nextButtonLabel: 'PRÓXIMO',
    beats: [
      {
        id: 'part1_1_b1',
        trackId: 'part1_1_beat_1',
        speaker: 'Narração',
        speakerRole: 'narrator',
        text: 'Em uma pequena cidade chamada Nazaré, uma jovem chamada Maria recebeu uma visita extraordinária. Um anjo enviado por Deus apareceu para anunciar que ela seria a mãe do Salvador.',
        visualPhase: 0,
        dialoguePosition: 'top',
        sfxOnEnter: 'flash',
      },
      {
        id: 'part1_1_b2',
        trackId: 'part1_1_beat_2',
        speaker: 'Anjo Gabriel',
        speakerRole: 'angel',
        text: 'Maria, não temas, porque achaste graça diante de Deus. Eis que conceberás e darás à luz um filho, e chamarás o seu nome Jesus. Ele será grande, será chamado Filho do Altíssimo e o seu reino não terá fim.',
        visualPhase: 1,
        dialoguePosition: 'top',
      },
      {
        id: 'part1_1_b3',
        trackId: 'part1_1_beat_3',
        speaker: 'Maria',
        speakerRole: 'mary',
        text: 'Como acontecerá isso, se não conheço homem algum?',
        visualPhase: 2,
        dialoguePosition: 'top',
      },
      {
        id: 'part1_1_b4',
        trackId: 'part1_1_beat_4',
        speaker: 'Anjo Gabriel',
        speakerRole: 'angel',
        text: 'O Espírito Santo virá sobre ti, e a virtude do Altíssimo te cobrirá. Também Isabel, tua parenta, concebeu um filho na sua velhice. Porque para Deus nada é impossível.',
        visualPhase: 3,
        dialoguePosition: 'top',
        sfxOnEnter: 'chime',
      },
      {
        id: 'part1_1_b5',
        trackId: 'part1_1_beat_5',
        speaker: 'Maria',
        speakerRole: 'mary',
        text: 'Eis aqui a serva do Senhor; cumpra-se em mim segundo a tua palavra.',
        visualPhase: 4,
        dialoguePosition: 'top',
      },
      {
        id: 'part1_1_b6',
        trackId: 'part1_1_beat_6',
        speaker: 'Narração',
        speakerRole: 'narrator',
        text: 'Maria confiou na promessa de Deus, mesmo sem compreender tudo o que aconteceria.',
        visualPhase: 5,
        dialoguePosition: 'top',
      },
    ],
  },
  {
    id: 'part1_2',
    chapterId: 'part1',
    chapterLabel: 'Parte 1 — O Nascimento do Salvador',
    title: 'Cena 2 — O Anúncio aos Pastores',
    location: 'Campos próximos a Belém, durante a noite',
    verseRef: 'Lucas 2:9-14',
    musicTheme: 'shepherds_glory',
    nextButtonLabel: 'PRÓXIMO',
    beats: [
      {
        id: 'part1_2_b1',
        trackId: 'part1_2_beat_1',
        speaker: 'Narração',
        speakerRole: 'narrator',
        text: 'Naquela noite, enquanto os pastores vigiavam seus rebanhos nos campos próximos a Belém, algo extraordinário estava prestes a acontecer.',
        visualPhase: 0,
        dialoguePosition: 'top',
      },
      {
        id: 'part1_2_b2',
        trackId: 'part1_2_beat_2',
        speaker: 'Narração',
        speakerRole: 'narrator',
        text: 'De repente, um anjo do Senhor apareceu diante deles, e a glória do Senhor os cercou de luz. Os pastores ficaram com muito medo.',
        visualPhase: 1,
        dialoguePosition: 'top',
        sfxOnEnter: 'flash',
      },
      {
        id: 'part1_2_b3',
        trackId: 'part1_2_beat_3',
        speaker: 'Anjo do Senhor',
        speakerRole: 'angel',
        text: 'Não tenham medo! Trago boas-novas de grande alegria para todo o povo. Hoje, na cidade de Davi, nasceu o Salvador, que é Cristo, o Senhor. E encontrarão um bebê envolto em panos e deitado em uma manjedoura.',
        visualPhase: 2,
        dialoguePosition: 'top',
      },
      {
        id: 'part1_2_b4',
        trackId: 'part1_2_beat_4',
        speaker: 'Exército Celestial · Lucas 2:9-14',
        speakerRole: 'scripture',
        verseRef: 'Lucas 2:9-14',
        bannerText: 'Glória a Deus nas alturas, paz na terra, boa vontade para com os homens!',
        text: 'De repente, uma multidão do exército celestial apareceu, louvando a Deus: "Glória a Deus nas alturas, paz na terra, boa vontade para com os homens!"',
        visualPhase: 3,
        dialoguePosition: 'bottom',
        sfxOnEnter: 'chime',
      },
      {
        id: 'part1_2_b5',
        trackId: 'part1_2_beat_5',
        speaker: 'Narração · Lucas 2:9-14',
        speakerRole: 'narrator',
        verseRef: 'Lucas 2:9-14',
        text: 'Os pastores ficaram maravilhados enquanto o céu se enchia de luz dourada e a estrela de Belém brilhava em destaque acima da noite.',
        visualPhase: 4,
        dialoguePosition: 'top',
      },
    ],
  },
  {
    id: 'part1_3',
    chapterId: 'part1',
    chapterLabel: 'Parte 1 — O Nascimento do Salvador',
    title: 'Cena 3 — Jesus Nasce em Belém',
    location: 'Belém, em uma humilde manjedoura',
    verseRef: 'Lucas 2:15-20',
    musicTheme: 'nativity_joy',
    nextButtonLabel: 'CONTINUAR',
    beats: [
      {
        id: 'part1_3_b1',
        trackId: 'part1_3_beat_1',
        speaker: 'Narração · Lucas 2:15-20',
        speakerRole: 'narrator',
        verseRef: 'Lucas 2:15-20',
        text: 'Depois de receberem a notícia, os pastores decidiram ir até Belém para encontrar o menino que havia nascido, conforme o anjo lhes havia anunciado.',
        visualPhase: 0,
        dialoguePosition: 'top',
      },
      {
        id: 'part1_3_b2',
        trackId: 'part1_3_beat_2',
        speaker: 'Narração',
        speakerRole: 'narrator',
        text: 'E ali encontraram Maria, José e o menino deitado na manjedoura. O Salvador havia nascido!',
        visualPhase: 1,
        dialoguePosition: 'top',
        sfxOnEnter: 'flash',
      },
      {
        id: 'part1_3_b3',
        trackId: 'part1_3_beat_3',
        speaker: 'Narração',
        speakerRole: 'narrator',
        text: 'Os pastores ficaram cheios de alegria. Contaram tudo o que haviam ouvido sobre aquela criança e saíram anunciando a notícia a todos pelas ruas de Belém.',
        visualPhase: 2,
        dialoguePosition: 'top',
      },
      {
        id: 'part1_3_b4',
        trackId: 'part1_3_beat_4',
        speaker: 'Belém · Lucas 2:15-20',
        speakerRole: 'message',
        verseRef: 'Lucas 2:15-20',
        bannerText: 'O Salvador nasceu!',
        text: 'O Salvador nasceu! Sob o brilho da estrela de Belém, a promessa de Deus repousava nos braços de Maria.',
        visualPhase: 3,
        dialoguePosition: 'top',
        sfxOnEnter: 'chime',
      },
    ],
  },

  // =====================================================
  // PARTE 2 — A MISSÃO DE JESUS
  // =====================================================
  {
    id: 'part2_1',
    chapterId: 'part2',
    chapterLabel: 'Parte 2 — A Missão de Jesus',
    title: 'Cena 1 — Jesus Inicia Seu Ministério',
    location: 'Cidades e vilarejos da Galileia',
    musicTheme: 'ministry_calm',
    nextButtonLabel: 'PRÓXIMO',
    beats: [
      {
        id: 'part2_1_b1',
        trackId: 'part2_1_beat_1',
        speaker: 'Narração',
        speakerRole: 'narrator',
        text: 'Jesus cresceu e chegou o momento de iniciar sua missão. Ele percorreu cidades e vilarejos, anunciando o Reino de Deus, ensinando sobre o amor, a fé e o perdão.',
        visualPhase: 0,
        dialoguePosition: 'top',
      },
      {
        id: 'part2_1_b2',
        trackId: 'part2_1_beat_2',
        speaker: 'Narração',
        speakerRole: 'narrator',
        text: 'Por onde passava, Jesus realizava maravilhas: devolvia a visão aos cegos, erguia o coxo para caminhar, acolhia os cansados e curava os enfermos.',
        visualPhase: 1,
        dialoguePosition: 'top',
        sfxOnEnter: 'chime',
      },
      {
        id: 'part2_1_b3',
        trackId: 'part2_1_beat_3',
        speaker: 'Narração',
        speakerRole: 'narrator',
        text: 'Liberando os oprimidos e ensinando às multidões sobre o amor de Deus, Jesus caminhava cercado por seus discípulos enquanto o povo observava maravilhado.',
        visualPhase: 2,
        dialoguePosition: 'top',
      },
    ],
  },
  {
    id: 'part2_2',
    chapterId: 'part2',
    chapterLabel: 'Parte 2 — A Missão de Jesus',
    title: 'Cena 2 — Jesus Anda Sobre as Águas',
    location: 'Mar da Galileia, durante a noite',
    musicTheme: 'miracle_water',
    nextButtonLabel: 'PRÓXIMO',
    beats: [
      {
        id: 'part2_2_b1',
        trackId: 'part2_2_beat_1',
        speaker: 'Narração',
        speakerRole: 'narrator',
        text: 'Jesus realizou muitos milagres. Em uma ocasião, seus discípulos estavam em um barco no mar quando viram algo extraordinário: Jesus caminhava sobre as águas.',
        visualPhase: 0,
        dialoguePosition: 'top',
        sfxOnEnter: 'wave',
      },
      {
        id: 'part2_2_b2',
        trackId: 'part2_2_beat_2',
        speaker: 'Narração',
        speakerRole: 'narrator',
        text: 'Pedro, ao reconhecer Jesus, pediu para ir até ele. Jesus o chamou, e Pedro também começou a caminhar sobre as águas. Mas, ao sentir o vento forte, ficou com medo e começou a afundar. Jesus estendeu a mão e o segurou.',
        visualPhase: 1,
        dialoguePosition: 'top',
        sfxOnEnter: 'flash',
      },
      {
        id: 'part2_2_b3',
        trackId: 'part2_2_beat_3',
        speaker: 'Narração',
        speakerRole: 'narrator',
        text: 'Quando Jesus e Pedro subiram ao barco, o vento se acalmou e os discípulos reconheceram ainda mais o poder de Deus.',
        visualPhase: 2,
        dialoguePosition: 'top',
        sfxOnEnter: 'chime',
      },
    ],
  },
  {
    id: 'part2_3',
    chapterId: 'part2',
    chapterLabel: 'Parte 2 — A Missão de Jesus',
    title: 'Cena 3 — Jesus é Preso',
    location: 'Jardim do Getsêmani, durante a noite',
    musicTheme: 'gethsemane_night',
    nextButtonLabel: 'PRÓXIMO',
    beats: [
      {
        id: 'part2_3_b1',
        trackId: 'part2_3_beat_1',
        speaker: 'Narração',
        speakerRole: 'narrator',
        text: 'Mas chegou o momento em que Jesus seria entregue. Mesmo sabendo o que estava prestes a acontecer, ele permaneceu em oração no jardim e não abandonou sua missão.',
        visualPhase: 0,
        dialoguePosition: 'top',
      },
      {
        id: 'part2_3_b2',
        trackId: 'part2_3_beat_2',
        speaker: 'Narração',
        speakerRole: 'narrator',
        text: 'Judas se aproximou acompanhado dos guardas do templo e soldados. Com expressão serena, Jesus foi preso diante dos olhares entristecidos de seus discípulos.',
        visualPhase: 1,
        dialoguePosition: 'top',
      },
    ],
  },
  {
    id: 'part2_4',
    chapterId: 'part2',
    chapterLabel: 'Parte 2 — A Missão de Jesus',
    title: 'Cena 4 — Jesus Diante de Pilatos',
    location: 'Pátio do Governador em Jerusalém',
    musicTheme: 'pilate_court',
    nextButtonLabel: 'PRÓXIMO',
    beats: [
      {
        id: 'part2_4_b1',
        trackId: 'part2_4_beat_1',
        speaker: 'Narração',
        speakerRole: 'narrator',
        text: 'Jesus foi levado diante das autoridades. Pilatos, o governador, precisava decidir o que fazer com ele. A multidão reunida exigia sua condenação.',
        visualPhase: 0,
        dialoguePosition: 'top',
      },
      {
        id: 'part2_4_b2',
        trackId: 'part2_4_beat_2',
        speaker: 'A Multidão',
        speakerRole: 'crowd',
        bannerText: 'SOLTE BARRABÁS!',
        text: 'SOLTE BARRABÁS! — gritava a multidão em alvoroço enquanto Pilatos demonstrava preocupação diante de Jesus e de Barrabás.',
        visualPhase: 1,
        dialoguePosition: 'top',
        sfxOnEnter: 'stone',
      },
      {
        id: 'part2_4_b3',
        trackId: 'part2_4_beat_3',
        speaker: 'Narração',
        speakerRole: 'narrator',
        text: 'Mesmo sem encontrar nele culpa digna de morte, Jesus foi condenado à crucificação.',
        visualPhase: 2,
        dialoguePosition: 'top',
      },
    ],
  },
  {
    id: 'part2_5',
    chapterId: 'part2',
    chapterLabel: 'Parte 2 — A Missão de Jesus',
    title: 'Cena 5 — A Crucificação',
    location: 'Colina do Calvário',
    verseRef: 'Mateus 27:45-54',
    musicTheme: 'calvary_reverence',
    nextButtonLabel: 'PRÓXIMO',
    beats: [
      {
        id: 'part2_5_b1',
        trackId: 'part2_5_beat_1',
        speaker: 'Narração',
        speakerRole: 'narrator',
        text: 'Jesus foi levado ao Calvário e colocado em uma cruz. Aquele que havia curado, ensinado e amado a todos estava entregando sua vida por nós.',
        visualPhase: 0,
        dialoguePosition: 'top',
      },
      {
        id: 'part2_5_b2',
        trackId: 'part2_5_beat_2',
        speaker: 'Narração',
        speakerRole: 'narrator',
        text: 'Naquele momento, Jesus entregou sua vida. O véu do templo se rasgou de alto a baixo, e a terra estremeceu.',
        visualPhase: 1,
        dialoguePosition: 'top',
        sfxOnEnter: 'thunder',
      },
      {
        id: 'part2_5_b3',
        trackId: 'part2_5_beat_3',
        speaker: 'Centurião · Mateus 27:45-54',
        speakerRole: 'centurion',
        verseRef: 'Mateus 27:45-54',
        text: 'Verdadeiramente, este era o Filho de Deus.',
        visualPhase: 2,
        dialoguePosition: 'top',
      },
    ],
  },
  {
    id: 'part2_6',
    chapterId: 'part2',
    chapterLabel: 'Parte 2 — A Missão de Jesus',
    title: 'Cena 6 — Três Dias Se Passaram',
    location: 'Jardim do Sepulcro',
    musicTheme: 'tomb_silence',
    nextButtonLabel: 'PRÓXIMO',
    beats: [
      {
        id: 'part2_6_b1',
        trackId: 'part2_6_beat_1',
        speaker: 'Narração',
        speakerRole: 'narrator',
        text: 'Jesus havia morrido. Seu corpo foi colocado em um túmulo, e uma grande pedra fechou sua entrada. Parecia que tudo havia terminado.',
        visualPhase: 0,
        dialoguePosition: 'top',
        sfxOnEnter: 'stone',
      },
      {
        id: 'part2_6_b2',
        trackId: 'part2_6_beat_2',
        speaker: 'Narração',
        speakerRole: 'narrator',
        text: 'O dia deu lugar à noite e a noite ao amanhecer. Três dias se passaram diante da pedra fechada. Mas aquilo que parecia ser o fim não era o fim. A promessa de Deus estava prestes a se cumprir.',
        visualPhase: 1,
        dialoguePosition: 'top',
      },
    ],
  },
  {
    id: 'part2_7',
    chapterId: 'part2',
    chapterLabel: 'Parte 2 — A Missão de Jesus',
    title: 'Cena 7 — Jesus Ressuscita!',
    location: 'Amanhecer no Sepulcro Aberto',
    musicTheme: 'resurrection_triumph',
    nextButtonLabel: 'PRÓXIMO',
    beats: [
      {
        id: 'part2_7_b1',
        trackId: 'part2_7_beat_1',
        speaker: 'Narração',
        speakerRole: 'narrator',
        bannerText: 'ELE RESSUSCITOU!',
        text: 'Ao terceiro dia, algo extraordinário aconteceu. Jesus venceu a morte! O túmulo já não poderia mantê-lo preso.',
        visualPhase: 0,
        dialoguePosition: 'top',
        sfxOnEnter: 'stone',
      },
      {
        id: 'part2_7_b2',
        trackId: 'part2_7_beat_2',
        speaker: 'Vitória Sobre a Morte',
        speakerRole: 'message',
        bannerText: 'ELE RESSUSCITOU!',
        text: 'A grande pedra se moveu, uma luz gloriosa encheu o amanhecer e a sombra da morte foi derrotada para sempre. ELE RESSUSCITOU!',
        visualPhase: 1,
        dialoguePosition: 'top',
        sfxOnEnter: 'flash',
      },
    ],
  },
  {
    id: 'part2_8',
    chapterId: 'part2',
    chapterLabel: 'Parte 2 — A Missão de Jesus',
    title: 'Cena 8 — Maria Encontra o Túmulo Vazio',
    location: 'Caminho do Sepulcro ao Amanhecer',
    verseRef: 'João 20:1-18',
    musicTheme: 'morning_joy',
    nextButtonLabel: 'PRÓXIMO',
    beats: [
      {
        id: 'part2_8_b1',
        trackId: 'part2_8_beat_1',
        speaker: 'Narração · João 20:1-18',
        speakerRole: 'narrator',
        verseRef: 'João 20:1-18',
        text: 'Maria Madalena foi visitar o túmulo de Jesus, mas encontrou a pedra removida e o túmulo vazio. Pensando que o corpo de seu Senhor havia sido levado, começou a chorar.',
        visualPhase: 0,
        dialoguePosition: 'top',
      },
      {
        id: 'part2_8_b2',
        trackId: 'part2_8_beat_2',
        speaker: 'O Anjo',
        speakerRole: 'angel',
        text: 'Maria, por que choras? Não está aqui o teu Senhor. Ele ressuscitou!',
        visualPhase: 1,
        dialoguePosition: 'top',
        sfxOnEnter: 'flash',
      },
      {
        id: 'part2_8_b3',
        trackId: 'part2_8_beat_3',
        speaker: 'Narração',
        speakerRole: 'narrator',
        text: 'Em seguida, o próprio Jesus apareceu a Maria! Ao ouvir sua voz, Maria reconheceu seu Senhor com profunda emoção.',
        visualPhase: 2,
        dialoguePosition: 'top',
        sfxOnEnter: 'chime',
      },
      {
        id: 'part2_8_b4',
        trackId: 'part2_8_beat_4',
        speaker: 'Narração · João 20:1-18',
        speakerRole: 'narrator',
        verseRef: 'João 20:1-18',
        text: 'A tristeza se transformou em alegria. Maria correu pela estrada iluminada pelo amanhecer para contar aos outros discípulos a maior notícia de todas: Jesus está vivo!',
        visualPhase: 3,
        dialoguePosition: 'top',
      },
    ],
  },

  // =====================================================
  // FINAL — O VERDADEIRO SENTIDO DO NATAL
  // =====================================================
  {
    id: 'final_1',
    chapterId: 'final',
    chapterLabel: 'Final — O Verdadeiro Sentido do Natal',
    title: 'Memórias da Redenção',
    location: 'Do Presépio ao Amanhecer da Vitória',
    musicTheme: 'christmas_climax',
    nextButtonLabel: 'CONTINUAR',
    beats: [
      {
        id: 'final_1_b1',
        trackId: 'final_1_beat_1',
        speaker: 'Mensagem de Natal',
        speakerRole: 'message',
        text: 'O Salvador nasceu e morreu por nós. Ele veio para nos salvar e mostrar o caminho da vida eterna.',
        visualPhase: 0,
        dialoguePosition: 'bottom',
        sfxOnEnter: 'chime',
      },
      {
        id: 'final_1_b2',
        trackId: 'final_1_beat_2',
        speaker: 'Mensagem de Natal',
        speakerRole: 'message',
        text: 'Façamos como Maria, que ao descobrir que Cristo havia ressuscitado, se alegrou e correu para contar aos outros.',
        visualPhase: 1,
        dialoguePosition: 'bottom',
      },
      {
        id: 'final_1_b3',
        trackId: 'final_1_beat_3',
        speaker: 'Mensagem de Natal',
        speakerRole: 'message',
        text: 'Jesus é o verdadeiro sentido do Natal. Ele nasceu por um propósito. E morreu por um propósito. E sabe qual foi esse propósito? VOCÊ, {NOME}!',
        visualPhase: 2,
        dialoguePosition: 'bottom',
        sfxOnEnter: 'flash',
      },
    ],
  },
  {
    id: 'final_2',
    chapterId: 'final',
    chapterLabel: 'Final — O Verdadeiro Sentido do Natal',
    title: 'O Verdadeiro Sentido do Natal',
    location: 'Belém sob a Estrela de Natal',
    musicTheme: 'christmas_finale',
    nextButtonLabel: 'CONCLUIR JORNADA',
    beats: [
      {
        id: 'final_2_b1',
        trackId: 'final_2_beat_1',
        speaker: 'Propósito Eterno',
        speakerRole: 'message',
        bannerText: 'ESTE PROPÓSITO FOI VOCÊ.',
        text: 'No silêncio e na luz do Natal, lembre-se sempre: ESTE PROPÓSITO FOI VOCÊ.',
        visualPhase: 0,
        dialoguePosition: 'bottom',
        sfxOnEnter: 'flash',
      },
      {
        id: 'final_2_b2',
        trackId: 'final_2_beat_2',
        speaker: 'Natal com Jesus',
        speakerRole: 'message',
        bannerText: 'FELIZ NATAL!',
        text: 'FELIZ NATAL, {NOME}! Que a estrela da esperança e o amor de Cristo brilhem sobre sua vida hoje e sempre.',
        visualPhase: 1,
        dialoguePosition: 'bottom',
        sfxOnEnter: 'chime',
      },
    ],
  },
];

export interface NarrationTrackDocItem {
  trackId: string;
  sceneTitle: string;
  speaker: string;
  previewText: string;
}

export const NARRATION_TRACK_CATALOG: NarrationTrackDocItem[] = STORY_SCENES.flatMap((scene) =>
  scene.beats.map((beat) => ({
    trackId: beat.trackId,
    sceneTitle: `${scene.chapterLabel} · ${scene.title}`,
    speaker: beat.speaker || 'Narração',
    previewText: beat.text,
  }))
);

export function formatStoryTextForViewer(template: string, viewerName: string): string {
  const cleanName = (viewerName || 'Visitante').trim() || 'Visitante';
  return template.replace(/\{NOME\}/g, cleanName);
}
