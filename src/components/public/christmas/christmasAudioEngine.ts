export type MusicThemeId =
  | 'christmas_intro'
  | 'creation_space'
  | 'eden_nature'
  | 'prophetic_transition'
  | 'nazareth_angel'
  | 'shepherds_glory'
  | 'nativity_joy'
  | 'ministry_calm'
  | 'miracle_water'
  | 'gethsemane_night'
  | 'pilate_court'
  | 'calvary_reverence'
  | 'tomb_silence'
  | 'resurrection_triumph'
  | 'morning_joy'
  | 'christmas_climax'
  | 'christmas_finale';

export type SfxKind = 'blip' | 'chime' | 'flash' | 'stone' | 'thunder' | 'wave' | 'select';

interface ThemeDefinition {
  tempoMs: number;
  notes: number[];
  bass: number[];
  waveform: OscillatorType;
  attack: number;
  release: number;
  ambient?: 'birds' | 'crickets' | 'waves' | 'wind';
}

// Midi note to Hz helper
function mtof(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const THEMES: Record<MusicThemeId, ThemeDefinition> = {
  christmas_intro: {
    tempoMs: 520,
    notes: [65, 69, 72, 77, 76, 72, 69, 65, 67, 70, 74, 79, 77, 74, 72, 69],
    bass: [53, 53, 57, 57, 58, 58, 48, 48],
    waveform: 'triangle',
    attack: 0.03,
    release: 0.65,
  },
  creation_space: {
    tempoMs: 780,
    notes: [60, 67, 72, 74, 79, 74, 72, 67, 62, 69, 74, 76, 81, 76, 74, 69],
    bass: [48, 48, 48, 48, 50, 50, 45, 45],
    waveform: 'sine',
    attack: 0.12,
    release: 1.1,
    ambient: 'wind',
  },
  eden_nature: {
    tempoMs: 460,
    notes: [67, 71, 74, 79, 76, 74, 71, 67, 69, 72, 76, 81, 79, 76, 74, 71],
    bass: [55, 55, 52, 52, 57, 57, 50, 50],
    waveform: 'triangle',
    attack: 0.04,
    release: 0.55,
    ambient: 'birds',
  },
  prophetic_transition: {
    tempoMs: 680,
    notes: [64, 67, 71, 72, 71, 67, 64, 62, 64, 69, 72, 76, 74, 71, 69, 67],
    bass: [45, 45, 43, 43, 41, 41, 40, 40],
    waveform: 'sine',
    attack: 0.09,
    release: 0.9,
  },
  nazareth_angel: {
    tempoMs: 480,
    notes: [69, 72, 76, 81, 79, 76, 72, 69, 67, 71, 74, 79, 76, 74, 72, 71],
    bass: [57, 57, 53, 53, 55, 55, 52, 52],
    waveform: 'sine',
    attack: 0.04,
    release: 0.7,
  },
  shepherds_glory: {
    tempoMs: 420,
    notes: [62, 66, 69, 74, 78, 74, 69, 66, 67, 71, 74, 79, 81, 78, 74, 69],
    bass: [50, 50, 57, 57, 55, 55, 50, 50],
    waveform: 'triangle',
    attack: 0.03,
    release: 0.52,
    ambient: 'crickets',
  },
  nativity_joy: {
    tempoMs: 440,
    notes: [67, 69, 67, 64, 67, 69, 67, 64, 74, 74, 71, 72, 72, 67, 69, 72],
    bass: [48, 48, 53, 53, 55, 55, 48, 48],
    waveform: 'triangle',
    attack: 0.03,
    release: 0.6,
  },
  ministry_calm: {
    tempoMs: 470,
    notes: [60, 64, 67, 72, 71, 67, 64, 60, 65, 69, 72, 76, 74, 71, 67, 62],
    bass: [48, 48, 53, 53, 55, 55, 48, 48],
    waveform: 'triangle',
    attack: 0.04,
    release: 0.58,
  },
  miracle_water: {
    tempoMs: 430,
    notes: [64, 69, 72, 76, 79, 76, 72, 69, 65, 69, 74, 79, 81, 79, 76, 72],
    bass: [45, 45, 50, 50, 48, 48, 52, 52],
    waveform: 'sine',
    attack: 0.04,
    release: 0.65,
    ambient: 'waves',
  },
  gethsemane_night: {
    tempoMs: 720,
    notes: [62, 65, 69, 65, 64, 60, 64, 62, 60, 64, 67, 64, 62, 58, 62, 60],
    bass: [45, 45, 41, 41, 43, 43, 40, 40],
    waveform: 'sine',
    attack: 0.11,
    release: 1.0,
    ambient: 'wind',
  },
  pilate_court: {
    tempoMs: 500,
    notes: [57, 60, 64, 60, 56, 59, 64, 59, 55, 58, 62, 58, 56, 59, 64, 62],
    bass: [45, 45, 44, 44, 43, 43, 40, 40],
    waveform: 'triangle',
    attack: 0.04,
    release: 0.45,
  },
  calvary_reverence: {
    tempoMs: 760,
    notes: [57, 60, 64, 65, 64, 60, 59, 57, 57, 62, 65, 69, 67, 64, 62, 59],
    bass: [45, 45, 41, 41, 38, 38, 40, 40],
    waveform: 'sine',
    attack: 0.14,
    release: 1.15,
  },
  tomb_silence: {
    tempoMs: 1100,
    notes: [50, 57, 62, 57, 50, 57, 60, 57],
    bass: [38, 38, 38, 38],
    waveform: 'sine',
    attack: 0.25,
    release: 1.4,
  },
  resurrection_triumph: {
    tempoMs: 360,
    notes: [62, 66, 69, 74, 78, 81, 86, 81, 79, 83, 86, 91, 88, 86, 81, 78],
    bass: [50, 50, 55, 55, 57, 57, 62, 62],
    waveform: 'triangle',
    attack: 0.02,
    release: 0.55,
  },
  morning_joy: {
    tempoMs: 400,
    notes: [67, 71, 74, 79, 83, 79, 76, 74, 72, 76, 79, 84, 83, 79, 74, 71],
    bass: [55, 55, 48, 48, 57, 57, 50, 50],
    waveform: 'triangle',
    attack: 0.03,
    release: 0.55,
    ambient: 'birds',
  },
  christmas_climax: {
    tempoMs: 420,
    notes: [65, 69, 72, 77, 81, 77, 74, 72, 70, 74, 77, 82, 81, 79, 77, 72],
    bass: [53, 53, 58, 58, 48, 48, 53, 53],
    waveform: 'triangle',
    attack: 0.03,
    release: 0.7,
  },
  christmas_finale: {
    tempoMs: 560,
    notes: [67, 69, 67, 64, 72, 71, 69, 67, 69, 72, 71, 67, 65, 64, 62, 60],
    bass: [48, 48, 55, 55, 53, 53, 48, 48],
    waveform: 'sine',
    attack: 0.06,
    release: 0.85,
  },
};

class ChristmasAudioEngine {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private loopTimer: number | null = null;
  private step = 0;
  private currentTheme: MusicThemeId = 'christmas_intro';
  private musicVolume = 0.45;
  private sfxVolume = 0.65;
  private musicMuted = false;
  private unlocked = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicMuted ? 0 : this.musicVolume * 0.28;
      this.sfxGain.gain.value = this.sfxVolume * 0.35;
      this.musicGain.connect(this.ctx.destination);
      this.sfxGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
    return this.ctx;
  }

  unlock(): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (!this.loopTimer) {
      this.startLoop();
    }
    return true;
  }

  isUnlocked(): boolean {
    return this.unlocked;
  }

  setTheme(theme: MusicThemeId) {
    if (this.currentTheme === theme) return;
    this.currentTheme = theme;
    this.step = 0;
  }

  setMusicVolume(val: number) {
    this.musicVolume = Math.max(0, Math.min(1, val));
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(
        this.musicMuted ? 0 : this.musicVolume * 0.28,
        this.ctx.currentTime,
        0.05
      );
    }
  }

  setSfxVolume(val: number) {
    this.sfxVolume = Math.max(0, Math.min(1, val));
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume * 0.35, this.ctx.currentTime, 0.05);
    }
  }

  setMusicMuted(muted: boolean) {
    this.musicMuted = muted;
    this.setMusicVolume(this.musicVolume);
  }

  startLoop() {
    if (typeof window === 'undefined') return;
    if (this.loopTimer) {
      window.clearTimeout(this.loopTimer);
      this.loopTimer = null;
    }

    const tick = () => {
      const def = THEMES[this.currentTheme];
      if (this.ctx && this.ctx.state === 'running' && !this.musicMuted && this.musicVolume > 0.01) {
        const note = def.notes[this.step % def.notes.length];
        const bassNote = def.bass[Math.floor(this.step / 2) % def.bass.length];
        this.playTone(mtof(note), def.waveform, def.attack, def.release, 0.26, this.musicGain!);
        if (this.step % 2 === 0) {
          this.playTone(mtof(bassNote), 'sine', 0.05, def.release * 1.15, 0.16, this.musicGain!);
        }
        if (def.ambient && this.step % 4 === 0) {
          this.triggerAmbient(def.ambient);
        }
      }
      this.step += 1;
      const nextDelay = THEMES[this.currentTheme].tempoMs;
      this.loopTimer = window.setTimeout(tick, nextDelay);
    };

    tick();
  }

  stop() {
    if (this.loopTimer && typeof window !== 'undefined') {
      window.clearTimeout(this.loopTimer);
      this.loopTimer = null;
    }
  }

  private playTone(
    freq: number,
    type: OscillatorType,
    attack: number,
    release: number,
    peakGain: number,
    dest: AudioNode
  ) {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + attack + release);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + attack + release + 0.04);
  }

  private triggerAmbient(kind: 'birds' | 'crickets' | 'waves' | 'wind') {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;
    const volScale = this.currentTheme === 'tomb_silence' ? 0.04 : 0.12;

    if (kind === 'birds') {
      const f = 1480 + (this.step % 3) * 260;
      this.playTone(f, 'sine', 0.01, 0.09, 0.08, this.musicGain);
      window.setTimeout(() => {
        if (this.ctx?.state === 'running' && this.musicGain) {
          this.playTone(f * 1.18, 'sine', 0.01, 0.08, 0.07, this.musicGain);
        }
      }, 90);
    } else if (kind === 'crickets') {
      this.playTone(3200, 'sine', 0.005, 0.04, 0.045, this.musicGain);
    } else if (kind === 'waves' || kind === 'wind') {
      const duration = 0.9;
      const bufferSize = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.03 * white) / 1.03;
        lastOut = data[i];
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = kind === 'waves' ? 420 : 320;
      const g = ctx.createGain();
      const now = ctx.currentTime;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(volScale, now + 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.musicGain);
      src.start(now);
    }
  }

  playSfx(kind: SfxKind) {
    if (this.sfxVolume <= 0.01) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;

    if (kind === 'blip') {
      const freq = 460 + ((Math.random() * 60) | 0);
      this.playTone(freq, 'square', 0.004, 0.04, 0.055, this.sfxGain);
    } else if (kind === 'select') {
      this.playTone(587.33, 'triangle', 0.01, 0.1, 0.16, this.sfxGain);
      window.setTimeout(() => {
        if (this.sfxGain) this.playTone(880, 'triangle', 0.01, 0.14, 0.16, this.sfxGain);
      }, 60);
    } else if (kind === 'chime') {
      this.playTone(783.99, 'triangle', 0.01, 0.18, 0.18, this.sfxGain);
      window.setTimeout(() => {
        if (this.sfxGain) this.playTone(1046.5, 'triangle', 0.01, 0.25, 0.16, this.sfxGain);
      }, 75);
    } else if (kind === 'flash') {
      [523.25, 659.25, 783.99, 1046.5].forEach((hz, i) => {
        window.setTimeout(() => {
          if (this.sfxGain) this.playTone(hz, 'sine', 0.02, 0.55, 0.15, this.sfxGain);
        }, i * 55);
      });
    } else if (kind === 'stone' || kind === 'thunder') {
      const duration = kind === 'thunder' ? 0.9 : 0.65;
      const bufferSize = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = kind === 'thunder' ? 240 : 160;
      const g = ctx.createGain();
      g.gain.value = 0.35;
      src.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain);
      src.start();
    } else if (kind === 'wave') {
      this.playTone(330, 'sine', 0.04, 0.3, 0.14, this.sfxGain);
    }
  }
}

export const christmasAudio = new ChristmasAudioEngine();
