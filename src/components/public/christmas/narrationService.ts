/**
 * Serviço estruturado de narração para "A História de Jesus".
 * Suporta:
 *  1) Arquivos de áudio MP3/WAV dedicados (quando hospedados em public/audio/natal/<trackId>.mp3)
 *  2) Narração sintetizada nativa do navegador em Português (pt-BR) como recurso complementar opcional
 * Sem simular arquivos inexistentes.
 */

export type NarrationEngineStatus = 'idle' | 'playing_file' | 'playing_speech' | 'paused' | 'no_audio_file';

export interface NarrationBeatPlayOptions {
  trackId: string;
  text: string;
  speaker?: string;
  enabled: boolean;
  allowBrowserSpeech: boolean;
  baseUrl?: string;
  volume?: number;
  onStatusChange?: (status: NarrationEngineStatus) => void;
}

class NarrationService {
  private audioEl: HTMLAudioElement | null = null;
  private checkedMissingTracks = new Set<string>();
  private currentMode: 'none' | 'file' | 'speech' = 'none';
  private paused = false;
  private currentOptions: NarrationBeatPlayOptions | null = null;

  private emitStatus(cb: ((s: NarrationEngineStatus) => void) | undefined, status: NarrationEngineStatus) {
    if (cb) {
      try {
        cb(status);
      } catch {}
    }
  }

  hasBrowserSpeechSupport(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  async playBeat(options: NarrationBeatPlayOptions): Promise<void> {
    this.stop();
    this.currentOptions = options;
    this.paused = false;

    if (!options.enabled || !options.text.trim()) {
      this.emitStatus(options.onStatusChange, 'idle');
      return;
    }

    const baseUrl = (options.baseUrl || '/audio/natal').replace(/\/+$/, '');
    const audioUrl = `${baseUrl}/${options.trackId}.mp3`;

    // Tenta localizar arquivo de áudio dedicado se ainda não falhou na sessão
    if (!this.checkedMissingTracks.has(audioUrl)) {
      try {
        const res = await fetch(audioUrl, { method: 'HEAD' });
        const contentType = res.headers.get('content-type') || '';
        const isValidAudio =
          res.ok && (contentType.startsWith('audio/') || contentType === 'application/octet-stream');

        if (isValidAudio && typeof Audio !== 'undefined') {
          const audio = new Audio(audioUrl);
          audio.volume = Math.max(0, Math.min(1, options.volume ?? 0.9));
          this.audioEl = audio;
          this.currentMode = 'file';
          audio.onended = () => {
            this.currentMode = 'none';
            this.emitStatus(options.onStatusChange, 'idle');
          };
          audio.onerror = () => {
            this.checkedMissingTracks.add(audioUrl);
            this.fallbackOrIdle(options);
          };
          await audio.play();
          this.emitStatus(options.onStatusChange, 'playing_file');
          return;
        }
        this.checkedMissingTracks.add(audioUrl);
      } catch {
        this.checkedMissingTracks.add(audioUrl);
      }
    }

    this.fallbackOrIdle(options);
  }

  private fallbackOrIdle(options: NarrationBeatPlayOptions) {
    if (options.allowBrowserSpeech && this.hasBrowserSpeechSupport()) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(options.text);
        utter.lang = 'pt-BR';
        utter.rate = 0.96;
        utter.pitch = 1.0;
        utter.volume = Math.max(0, Math.min(1, options.volume ?? 0.9));

        const voices = window.speechSynthesis.getVoices();
        const ptBrVoice =
          voices.find((v) => v.lang.toLowerCase().includes('pt-br')) ||
          voices.find((v) => v.lang.toLowerCase().startsWith('pt'));
        if (ptBrVoice) {
          utter.voice = ptBrVoice;
        }

        this.currentMode = 'speech';
        utter.onstart = () => this.emitStatus(options.onStatusChange, 'playing_speech');
        utter.onend = () => {
          this.currentMode = 'none';
          this.emitStatus(options.onStatusChange, 'idle');
        };
        utter.onerror = () => {
          this.currentMode = 'none';
          this.emitStatus(options.onStatusChange, 'no_audio_file');
        };

        window.speechSynthesis.speak(utter);
        this.emitStatus(options.onStatusChange, 'playing_speech');
        return;
      } catch {
        // segue para status honesto sem áudio pré-gravado
      }
    }

    this.currentMode = 'none';
    this.emitStatus(options.onStatusChange, 'no_audio_file');
  }

  pause() {
    this.paused = true;
    if (this.currentMode === 'file' && this.audioEl) {
      this.audioEl.pause();
    } else if (this.currentMode === 'speech' && this.hasBrowserSpeechSupport()) {
      try {
        window.speechSynthesis.pause();
      } catch {}
    }
    this.emitStatus(this.currentOptions?.onStatusChange, 'paused');
  }

  resume() {
    this.paused = false;
    if (this.currentMode === 'file' && this.audioEl) {
      this.audioEl.play().catch(() => {});
      this.emitStatus(this.currentOptions?.onStatusChange, 'playing_file');
    } else if (this.currentMode === 'speech' && this.hasBrowserSpeechSupport()) {
      try {
        window.speechSynthesis.resume();
        this.emitStatus(this.currentOptions?.onStatusChange, 'playing_speech');
      } catch {}
    } else if (this.currentOptions) {
      this.playBeat(this.currentOptions);
    }
  }

  isPaused(): boolean {
    return this.paused;
  }

  stop() {
    this.paused = false;
    if (this.audioEl) {
      try {
        this.audioEl.pause();
        this.audioEl.src = '';
      } catch {}
      this.audioEl = null;
    }
    if (this.hasBrowserSpeechSupport()) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    this.currentMode = 'none';
  }
}

export const narrationService = new NarrationService();
