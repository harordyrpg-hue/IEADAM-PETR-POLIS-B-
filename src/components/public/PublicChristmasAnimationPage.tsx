import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Star, Volume2, VolumeX } from 'lucide-react';
import { ChristmasAnimationSettings } from '../../types.js';
import { api } from '../../services/api.js';
import { christmasAudio } from './christmas/christmasAudioEngine.js';
import { narrationService } from './christmas/narrationService.js';
import { PIXEL_H, PIXEL_W, renderChristmasPixelScene } from './christmas/pixelScenes.js';
import { PixelDialogueBox } from './christmas/PixelDialogueBox.js';
import {
  FINAL_NARRATION_TEXT,
  FINAL_TRACK_ID,
  formatStoryTextForViewer,
  STORY_SCENES,
} from './christmas/storyData.js';

type JourneyPhase = 'welcome' | 'playing' | 'thanks';

interface SavedJourneyState {
  phase: JourneyPhase;
  viewerName: string;
  audioEnabled: boolean;
  sceneIndex: number;
  beatIndex: number;
  viewId: string | null;
  maxSceneVisited: number;
}

const STORAGE_KEY = 'ptb_natal_journey_v2';

function loadSavedJourney(): SavedJourneyState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedJourneyState>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      phase:
        parsed.phase === 'playing' || parsed.phase === 'thanks' ? parsed.phase : 'welcome',
      viewerName: typeof parsed.viewerName === 'string' ? parsed.viewerName : '',
      audioEnabled: typeof parsed.audioEnabled === 'boolean' ? parsed.audioEnabled : true,
      sceneIndex:
        typeof parsed.sceneIndex === 'number' &&
        parsed.sceneIndex >= 0 &&
        parsed.sceneIndex < STORY_SCENES.length
          ? parsed.sceneIndex
          : 0,
      beatIndex: typeof parsed.beatIndex === 'number' && parsed.beatIndex >= 0 ? parsed.beatIndex : 0,
      viewId: typeof parsed.viewId === 'string' ? parsed.viewId : null,
      maxSceneVisited:
        typeof parsed.maxSceneVisited === 'number' && parsed.maxSceneVisited >= 1
          ? parsed.maxSceneVisited
          : 1,
    };
  } catch {
    return null;
  }
}

function saveJourney(state: SavedJourneyState) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {}
}

function clearSavedJourney() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {}
}

const PIXEL_BOX_STYLE: React.CSSProperties = {
  border: '3px solid #04050a',
  boxShadow: 'inset 0 0 0 2px #8e97eb, 0 0 0 2px #04050a, 0 12px 28px rgba(0,0,0,0.72)',
};

export const PublicChristmasAnimationPage: React.FC = () => {
  const initialSaved = useMemo(() => loadSavedJourney(), []);

  const [settings, setSettings] = useState<ChristmasAnimationSettings>(() =>
    api.getDefaultChristmasAnimationSettings()
  );
  const [loadingSettings, setLoadingSettings] = useState(true);

  // 3 core structures only: 'welcome' | 'playing' | 'thanks'
  const [phase, setPhase] = useState<JourneyPhase>(initialSaved?.phase || 'welcome');
  const [viewerName, setViewerName] = useState<string>(initialSaved?.viewerName || '');
  const [audioEnabled, setAudioEnabled] = useState<boolean>(
    initialSaved ? initialSaved.audioEnabled : true
  );
  const [sceneIndex, setSceneIndex] = useState<number>(initialSaved?.sceneIndex || 0);
  const [beatIndex, setBeatIndex] = useState<number>(initialSaved?.beatIndex || 0);
  const [viewId, setViewId] = useState<string | null>(initialSaved?.viewId || null);
  const [maxSceneVisited, setMaxSceneVisited] = useState<number>(
    initialSaved?.maxSceneVisited || 1
  );
  const [nameError, setNameError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  // Smooth transition fade between scenes
  const [sceneFading, setSceneFading] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Pixel canvas ref & animation counters
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef<number>(0);
  const phaseTicksRef = useRef<number>(0);
  const lastLoggedChapterRef = useRef<string | null>(null);

  const currentScene = STORY_SCENES[sceneIndex] || STORY_SCENES[0];
  const currentBeat =
    currentScene.beats[Math.min(beatIndex, currentScene.beats.length - 1)] ||
    currentScene.beats[0];

  const totalBeats = useMemo(
    () => STORY_SCENES.reduce((sum, s) => sum + s.beats.length, 0),
    []
  );

  const currentGlobalBeatIndex = useMemo(() => {
    let count = 0;
    for (let i = 0; i < sceneIndex; i++) {
      count += STORY_SCENES[i].beats.length;
    }
    return count + beatIndex;
  }, [sceneIndex, beatIndex]);

  const progressPercent = useMemo(() => {
    if (phase === 'thanks') return 100;
    if (phase === 'welcome') return 0;
    return Math.max(5, Math.min(99, Math.round(((currentGlobalBeatIndex + 1) / totalBeats) * 100)));
  }, [phase, currentGlobalBeatIndex, totalBeats]);

  // Load admin config
  useEffect(() => {
    let active = true;
    api
      .getChristmasAnimationSettings()
      .then((s) => {
        if (active) setSettings(s);
      })
      .finally(() => {
        if (active) setLoadingSettings(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Persist local journey state
  useEffect(() => {
    saveJourney({
      phase,
      viewerName,
      audioEnabled,
      sceneIndex,
      beatIndex,
      viewId,
      maxSceneVisited,
    });
  }, [phase, viewerName, audioEnabled, sceneIndex, beatIndex, viewId, maxSceneVisited]);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      narrationService.stop();
      christmasAudio.stop();
    };
  }, []);

  // Apply unified audio choice (music + SFX + voice narration)
  useEffect(() => {
    christmasAudio.setMusicVolume(0.42);
    christmasAudio.setMusicMuted(!audioEnabled);
    christmasAudio.setSfxVolume(audioEnabled ? 0.55 : 0);
    if (!audioEnabled) {
      narrationService.stop();
    }
  }, [audioEnabled]);

  const formattedBeatText = useMemo(
    () => formatStoryTextForViewer(currentBeat.text, viewerName),
    [currentBeat.text, viewerName]
  );

  const formattedBannerText = useMemo(
    () =>
      currentBeat.bannerText
        ? formatStoryTextForViewer(currentBeat.bannerText, viewerName)
        : undefined,
    [currentBeat.bannerText, viewerName]
  );

  // Reset scene-beat animation timer ONLY when phase, scene, or beat actually changes
  useEffect(() => {
    phaseTicksRef.current = 0;
  }, [phase, currentScene.id, currentBeat.id]);

  // Sync scene music theme & beat/final narration
  useEffect(() => {
    if (phase === 'welcome') {
      christmasAudio.setTheme('christmas_intro');
      narrationService.stop();
      return;
    }

    if (phase === 'thanks') {
      christmasAudio.setTheme('christmas_finale');
      if (audioEnabled) {
        narrationService.playBeat({
          trackId: FINAL_TRACK_ID,
          text: FINAL_NARRATION_TEXT,
          speaker: 'Mensagem Final',
          enabled: true,
          allowBrowserSpeech: true,
          baseUrl: settings.narrationAudioBaseUrl || '/audio/natal',
          volume: 0.9,
        });
      } else {
        narrationService.stop();
      }
      return;
    }

    // Playing phase
    christmasAudio.setTheme(currentScene.musicTheme);
    if (audioEnabled && currentBeat.sfxOnEnter && christmasAudio.isUnlocked()) {
      christmasAudio.playSfx(currentBeat.sfxOnEnter);
    }

    if (audioEnabled) {
      narrationService.playBeat({
        trackId: currentBeat.trackId,
        text: formattedBeatText,
        speaker: currentBeat.speaker,
        enabled: true,
        allowBrowserSpeech: true,
        baseUrl: settings.narrationAudioBaseUrl || '/audio/natal',
        volume: 0.9,
      });
    } else {
      narrationService.stop();
    }
  }, [
    phase,
    audioEnabled,
    currentScene.id,
    currentScene.musicTheme,
    currentBeat.id,
    currentBeat.trackId,
    currentBeat.sfxOnEnter,
    currentBeat.speaker,
    formattedBeatText,
    settings.narrationAudioBaseUrl,
  ]);

  // Continuous 2D Pixel Art canvas loop across all 3 screens (~30 FPS)
  useEffect(() => {
    let rafId = 0;
    let lastTick = 0;

    const loop = (now: number) => {
      if (now - lastTick >= 33) {
        lastTick = now;
        frameRef.current += 1;
        phaseTicksRef.current += 1;

        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const targetSceneId =
              phase === 'welcome'
                ? 'welcome'
                : phase === 'thanks'
                ? 'thanks'
                : currentScene.id;

            renderChristmasPixelScene(ctx, {
              sceneId: targetSceneId,
              phase: phase === 'playing' ? currentBeat.visualPhase : 0,
              frame: frameRef.current,
              phaseTicks: phaseTicksRef.current,
              avatarGender: 'masculino',
              viewerName: viewerName.trim() || 'Visitante',
              isSpeaking,
              bannerText: phase === 'playing' ? formattedBannerText : undefined,
            });
          }
        }
      }
      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    phase,
    currentScene.id,
    currentBeat.visualPhase,
    viewerName,
    isSpeaking,
    formattedBannerText,
  ]);

  // Log viewer milestones silently in background for admin panel
  useEffect(() => {
    if (phase !== 'playing' || !viewId) return;
    if (lastLoggedChapterRef.current === currentScene.chapterId) return;
    lastLoggedChapterRef.current = currentScene.chapterId;

    api
      .updateChristmasAnimationProgress(viewId, {
        currentChapter: currentScene.chapterLabel,
        currentSceneId: currentScene.id,
        currentSceneTitle: currentScene.title,
        scenesVisitedCount: Math.max(maxSceneVisited, sceneIndex + 1),
        progressPercent,
        completed: false,
      })
      .catch(() => {});
  }, [
    phase,
    viewId,
    currentScene.chapterId,
    currentScene.chapterLabel,
    currentScene.id,
    currentScene.title,
    sceneIndex,
    maxSceneVisited,
    progressPercent,
  ]);

  const transitionToScene = useCallback((nextSceneIdx: number, nextBeatIdx: number) => {
    setSceneFading(true);
    window.setTimeout(() => {
      setSceneIndex(nextSceneIdx);
      setBeatIndex(nextBeatIdx);
      setMaxSceneVisited((prev) => Math.max(prev, nextSceneIdx + 1));
      window.setTimeout(() => {
        setSceneFading(false);
      }, 110);
    }, 160);
  }, []);

  const handleToggleAudioInStory = () => {
    setAudioEnabled((prev) => {
      const next = !prev;
      if (next) {
        christmasAudio.unlock();
        christmasAudio.setMusicMuted(false);
        christmasAudio.setSfxVolume(0.55);
        christmasAudio.playSfx('select');
      } else {
        christmasAudio.setMusicMuted(true);
        christmasAudio.setSfxVolume(0);
        narrationService.stop();
      }
      return next;
    });
  };

  const handleStartStory = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanName = viewerName.trim();
    if (!cleanName) {
      setNameError('Digite seu nome para iniciar a história.');
      return;
    }
    setNameError(null);
    setStarting(true);

    if (audioEnabled) {
      christmasAudio.unlock();
      christmasAudio.setMusicMuted(false);
      christmasAudio.setSfxVolume(0.55);
      christmasAudio.playSfx('chime');
    } else {
      christmasAudio.setMusicMuted(true);
      christmasAudio.setSfxVolume(0);
      narrationService.stop();
    }

    try {
      const created = await api.recordChristmasAnimationStart({
        viewerName: cleanName,
        avatarGender: 'masculino',
        currentChapter: STORY_SCENES[0].chapterLabel,
        currentSceneId: STORY_SCENES[0].id,
        currentSceneTitle: STORY_SCENES[0].title,
      });
      setViewId(created.id);
      lastLoggedChapterRef.current = STORY_SCENES[0].chapterId;
    } catch {
      // Continua normalmente mesmo sem conexão
    } finally {
      setStarting(false);
    }

    setSceneFading(true);
    window.setTimeout(() => {
      setSceneIndex(0);
      setBeatIndex(0);
      setMaxSceneVisited(1);
      setPhase('playing');
      window.setTimeout(() => setSceneFading(false), 130);
    }, 200);
  };

  const handleNextBeat = useCallback(() => {
    if (audioEnabled) christmasAudio.unlock();

    if (beatIndex < currentScene.beats.length - 1) {
      setBeatIndex((b) => b + 1);
      return;
    }

    if (sceneIndex < STORY_SCENES.length - 1) {
      transitionToScene(sceneIndex + 1, 0);
      return;
    }

    // End of Scene 14 -> Tela Final
    setSceneFading(true);
    if (viewId) {
      api
        .updateChristmasAnimationProgress(viewId, {
          currentChapter: 'Concluída · Agradecimentos',
          currentSceneId: 'thanks',
          currentSceneTitle: 'O Verdadeiro Sentido do Natal',
          scenesVisitedCount: STORY_SCENES.length,
          progressPercent: 100,
          completed: true,
        })
        .catch(() => {});
    }
    if (audioEnabled) christmasAudio.playSfx('flash');
    window.setTimeout(() => {
      setPhase('thanks');
      window.setTimeout(() => setSceneFading(false), 150);
    }, 220);
  }, [audioEnabled, beatIndex, currentScene.beats.length, sceneIndex, transitionToScene, viewId]);

  const handlePrevBeat = useCallback(() => {
    if (audioEnabled) christmasAudio.unlock();

    if (beatIndex > 0) {
      setBeatIndex((b) => b - 1);
      return;
    }
    if (sceneIndex > 0) {
      const prevScene = STORY_SCENES[sceneIndex - 1];
      transitionToScene(sceneIndex - 1, Math.max(0, prevScene.beats.length - 1));
    }
  }, [audioEnabled, beatIndex, sceneIndex, transitionToScene]);

  const handleRestartExperience = () => {
    narrationService.stop();
    if (audioEnabled) christmasAudio.playSfx('select');
    clearSavedJourney();
    lastLoggedChapterRef.current = null;
    setViewId(null);
    setSceneIndex(0);
    setBeatIndex(0);
    setMaxSceneVisited(1);
    setSceneFading(true);
    window.setTimeout(() => {
      setPhase('welcome');
      window.setTimeout(() => setSceneFading(false), 140);
    }, 180);
  };

  // Keyboard navigation during story
  useEffect(() => {
    if (phase !== 'playing') return;

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'button') return;

      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        handleNextBeat();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrevBeat();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, handleNextBeat, handlePrevBeat]);

  const canGoBack = sceneIndex > 0 || beatIndex > 0;
  const cleanDisplayName = viewerName.trim();

  if (loadingSettings) {
    return (
      <div className="min-h-screen min-h-[100dvh] bg-[#050711] text-slate-100 flex flex-col items-center justify-center p-6">
        <div className="w-12 h-12 bg-[#0c0e1d] border-2 border-[#8e97eb] flex items-center justify-center mb-3 animate-pulse">
          <Star className="w-6 h-6 text-amber-300" />
        </div>
        <p className="font-pixel text-xs text-[#c2cafc]">CARREGANDO...</p>
      </div>
    );
  }

  if (settings.status !== 'aberto') {
    const isPaused = settings.status === 'pausado';
    return (
      <div className="min-h-screen min-h-[100dvh] bg-[#050711] text-slate-100 flex items-center justify-center p-5">
        <div className="w-full max-w-lg bg-[#080a16] p-7 text-center space-y-4" style={PIXEL_BOX_STYLE}>
          <div className="w-14 h-14 mx-auto bg-[#121633] border-2 border-amber-300/60 flex items-center justify-center">
            {isPaused ? (
              <Pause className="w-6 h-6 text-amber-300" />
            ) : (
              <Star className="w-6 h-6 text-rose-300" />
            )}
          </div>
          <h1 className="font-pixel text-base sm:text-lg text-amber-200">
            A HISTÓRIA DE JESUS
          </h1>
          <p className="font-mono text-xs text-slate-300 leading-relaxed">
            {isPaused
              ? settings.pausedMessage || 'Experiência temporariamente pausada.'
              : settings.closedMessage || 'Experiência encerrada.'}
          </p>
        </div>
      </div>
    );
  }

  // =====================================================
  // ESTRUTURA 1: TELA INICIAL (Estilo da imagem de referência)
  // =====================================================
  if (phase === 'welcome') {
    return (
      <div className="relative min-h-screen min-h-[100dvh] w-full overflow-x-hidden bg-gradient-to-b from-[#07112e] via-[#071026] to-[#04060d] text-slate-100 flex flex-col items-center justify-start sm:justify-center sm:p-6">
        {/* Animated 2D Pixel Art Bethlehem Night Landscape: full 16:9 on mobile, full-bleed on desktop */}
        <div className="relative w-full sm:fixed sm:inset-0 sm:h-full sm:w-full shrink-0 overflow-hidden pointer-events-none select-none">
          <canvas
            ref={canvasRef}
            width={PIXEL_W}
            height={PIXEL_H}
            className="w-full aspect-[16/9] sm:aspect-auto sm:h-full object-cover"
            style={{ imageRendering: 'pixelated' }}
          />
          {/* Mobile bottom seamless blend into starry sky */}
          <div className="sm:hidden absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#071026] to-transparent" />
          {/* Desktop soft central vignette so center cards stay crisp while side art shines */}
          <div
            className="hidden sm:block fixed inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 52%, rgba(4,7,18,0.52) 0%, rgba(4,7,18,0.18) 55%, rgba(4,7,18,0.08) 100%)',
            }}
          />
        </div>

        <form
          onSubmit={handleStartStory}
          className={`relative z-10 w-full max-w-5xl -mt-6 sm:mt-0 px-3 pb-7 sm:px-6 sm:py-2 flex flex-col items-center space-y-3 transition-opacity duration-200 ${
            sceneFading ? 'opacity-0' : 'opacity-100'
          }`}
        >
          {/* Title Card + Attached Subtitle Strip (top-left on desktop just like reference, leaving Bethlehem Star clear on right!) */}
          <div className="flex flex-col items-center sm:items-start sm:self-start sm:ml-4 w-full sm:w-auto">
            <div
              className="relative w-full max-w-[380px] sm:w-[390px] bg-[#050712]/95 px-5 py-3 text-center"
              style={PIXEL_BOX_STYLE}
            >
              <div className="flex items-center justify-center gap-3">
                <span className="font-pixel text-base sm:text-lg text-[#fde047] select-none">
                  ✦
                </span>
                <div className="leading-none">
                  <div className="font-pixel text-[11px] sm:text-xs text-white tracking-widest mb-1 drop-shadow-[0_2px_0_#04050a]">
                    A HISTÓRIA DE
                  </div>
                  <h1 className="font-pixel text-2xl sm:text-3xl text-[#facc15] tracking-wider drop-shadow-[0_3px_0_#78350f]">
                    JESUS
                  </h1>
                </div>
                <span className="font-pixel text-base sm:text-lg text-[#fde047] select-none">
                  ✦
                </span>
              </div>
            </div>

            <div
              className="-mt-1 sm:ml-9 bg-[#050712]/96 px-4 py-1 text-center"
              style={{
                border: '3px solid #04050a',
                boxShadow: 'inset 0 0 0 2px #8e97eb, 0 0 0 2px #04050a',
              }}
            >
              <p className="font-pixel text-[10px] sm:text-[11px] text-[#f5f6fc] tracking-wide">
                O verdadeiro sentido do Natal.
              </p>
            </div>
          </div>

          {/* Centered compact form stack so bottom-left traveler & bottom-right stable stay visible */}
          <div className="w-full max-w-[400px] flex flex-col items-center space-y-2.5 sm:pt-1">
            {/* Welcome Message Box */}
            <div
              className="w-full bg-[#050712]/94 px-3.5 py-2.5 text-center"
              style={PIXEL_BOX_STYLE}
            >
              <p className="font-pixel text-[9.5px] sm:text-[10.5px] leading-[1.6] text-[#f5f6fc]">
                "Seja bem-vindo a essa jornada especial. Vamos conhecer a história daquele que mudou
                o mundo e deu sua vida por nós."
              </p>
            </div>

            {/* Visitor Name Card */}
            <div className="flex flex-col items-center w-full max-w-[330px]">
              <div
                className="-mb-1 z-10 bg-[#050712] px-3 py-0.5"
                style={{
                  border: '2px solid #04050a',
                  boxShadow: 'inset 0 0 0 1.5px #8e97eb, 0 0 0 2px #04050a',
                }}
              >
                <label
                  htmlFor="natal-visitor-name"
                  className="font-pixel text-[10px] text-white cursor-pointer"
                >
                  Qual é o seu nome?
                </label>
              </div>

              <div className="w-full bg-[#050712] p-1" style={PIXEL_BOX_STYLE}>
                <input
                  id="natal-visitor-name"
                  type="text"
                  maxLength={80}
                  value={viewerName}
                  onChange={(e) => {
                    setViewerName(e.target.value);
                    if (nameError) setNameError(null);
                  }}
                  placeholder="Digite seu nome..."
                  className="w-full min-h-[42px] px-3 py-1.5 bg-[#cbd2ea] border-2 border-[#4d568f] focus:border-[#facc15] text-center font-pixel text-xs text-[#080b18] placeholder-[#525b7a] focus:outline-none"
                />
              </div>
            </div>

            {/* Music & Voice Narration Preference */}
            <div
              className="w-full bg-[#050712]/95 px-3.5 py-2.5 space-y-2 text-center"
              style={PIXEL_BOX_STYLE}
            >
              <div className="font-pixel text-[10px] text-[#f5f6fc]">
                Deseja música e narração por voz?
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAudioEnabled(true);
                    christmasAudio.unlock();
                    christmasAudio.setMusicMuted(false);
                    christmasAudio.setSfxVolume(0.55);
                    christmasAudio.playSfx('select');
                  }}
                  className={`min-h-[42px] px-3 py-1.5 font-pixel text-[10px] sm:text-xs flex items-center justify-center gap-1.5 border-2 cursor-pointer transition-all ${
                    audioEnabled
                      ? 'bg-[#2a398f] border-[#facc15] text-white shadow-[2px_2px_0_#04050a]'
                      : 'bg-[#0b0e20] border-[#424b85] text-slate-300 hover:border-[#8e97eb]'
                  }`}
                >
                  <Volume2 className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                  <span>SIM</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAudioEnabled(false);
                    christmasAudio.setMusicMuted(true);
                    christmasAudio.setSfxVolume(0);
                    narrationService.stop();
                  }}
                  className={`min-h-[42px] px-3 py-1.5 font-pixel text-[10px] sm:text-xs flex items-center justify-center gap-1.5 border-2 cursor-pointer transition-all ${
                    !audioEnabled
                      ? 'bg-[#7c223c] border-[#facc15] text-white shadow-[2px_2px_0_#04050a]'
                      : 'bg-[#0b0e20] border-[#424b85] text-slate-300 hover:border-[#8e97eb]'
                  }`}
                >
                  <VolumeX className="w-3.5 h-3.5 shrink-0 text-rose-300" />
                  <span>NÃO</span>
                </button>
              </div>
            </div>

            {nameError && (
              <div className="w-full bg-rose-950/95 border-2 border-rose-400 px-3 py-1.5 text-center font-pixel text-[10px] text-rose-100">
                {nameError}
              </div>
            )}

            {/* Start CTA */}
            <button
              type="submit"
              disabled={starting}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-7 py-2.5 bg-[#facc15] hover:bg-[#fde047] text-[#080a16] font-pixel text-xs sm:text-sm border-[3px] border-[#04050a] shadow-[0_0_0_2px_#b45309,4px_4px_0_#04050a] active:translate-y-0.5 cursor-pointer transition-all disabled:opacity-60"
            >
              <span>{starting ? 'INICIANDO...' : 'INICIAR HISTÓRIA'}</span>
              <Play className="w-4 h-4 fill-current shrink-0" />
            </button>
          </div>
        </form>
      </div>
    );
  }

  // =====================================================
  // ESTRUTURA 3: TELA FINAL DE AGRADECIMENTO
  // =====================================================
  if (phase === 'thanks') {
    return (
      <div className="min-h-screen min-h-[100dvh] bg-[#04060d] text-slate-100 flex flex-col items-center justify-center p-3 sm:p-5">
        <div
          className={`w-full max-w-4xl space-y-3 transition-opacity duration-200 ${
            sceneFading ? 'opacity-0' : 'opacity-100'
          }`}
        >
          {/* 4-Scene Animated Pixel Art Finale Montage */}
          <div
            className="relative overflow-hidden bg-[#030408] rounded-xl"
            style={{
              border: '4px solid #030408',
              boxShadow:
                'inset 0 0 0 2px #8e97eb, 0 0 0 2px #030408, 0 20px 44px rgba(0,0,0,0.8)',
            }}
          >
            <div className="relative aspect-[16/9] w-full overflow-hidden">
              <canvas
                ref={canvasRef}
                width={PIXEL_W}
                height={PIXEL_H}
                className="w-full h-full object-cover select-none"
                style={{ imageRendering: 'pixelated' }}
              />
              <div
                className={`pointer-events-none absolute inset-0 bg-[#03040a] transition-opacity duration-200 ${
                  sceneFading ? 'opacity-100' : 'opacity-0'
                }`}
              />
            </div>
          </div>

          {/* Finale Message & Credits Box */}
          <div className="bg-[#05060c] p-4 sm:p-6 text-center space-y-4" style={PIXEL_BOX_STYLE}>
            <div className="space-y-2">
              <h1 className="font-pixel text-lg sm:text-2xl text-[#facc15] tracking-wider drop-shadow-[0_2px_0_#78350f]">
                FELIZ NATAL!
              </h1>
              {cleanDisplayName && (
                <p className="font-pixel text-[11px] sm:text-xs text-[#c5cdfc]">
                  Este presente é para você, {cleanDisplayName}!
                </p>
              )}
            </div>

            <p className="font-pixel text-[11px] sm:text-[13px] leading-[1.7] text-[#f5f6fc] max-w-2xl mx-auto">
              {FINAL_NARRATION_TEXT}
            </p>

            {/* Credits */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-xs font-mono">
              <div className="bg-[#0b0e20] border border-[#3a4378] px-3 py-2">
                <div className="text-[10px] text-slate-400">Criado por</div>
                <div className="text-slate-100 font-bold mt-0.5">Mídia PTB</div>
              </div>
              <div className="bg-[#0b0e20] border border-[#3a4378] px-3 py-2">
                <div className="text-[10px] text-slate-400">História por</div>
                <div className="text-slate-100 font-bold mt-0.5">Pedro Henrique</div>
              </div>
              <div className="bg-[#0b0e20] border border-[#3a4378] px-3 py-2">
                <div className="text-[10px] text-slate-400">Programação por</div>
                <div className="text-slate-100 font-bold mt-0.5">Pedro Henrique</div>
              </div>
            </div>

            {/* Audio Toggle & Replay CTA */}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleToggleAudioInStory}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 bg-[#0c0e1d] hover:bg-[#171b36] border-2 border-[#5b66ab] font-pixel text-[11px] text-slate-100 cursor-pointer"
              >
                {audioEnabled ? (
                  <>
                    <Volume2 className="w-4 h-4 text-amber-300" />
                    <span>ÁUDIO: SIM</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="w-4 h-4 text-rose-300" />
                    <span>ÁUDIO: NÃO</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleRestartExperience}
                className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-2.5 bg-[#facc15] hover:bg-[#fde047] text-[#070915] font-pixel text-xs sm:text-sm border-2 border-[#04050b] shadow-[4px_4px_0_#8e97eb] active:translate-y-0.5 cursor-pointer transition-all"
              >
                <RotateCcw className="w-4 h-4" />
                <span>REVIVER A HISTÓRIA</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =====================================================
  // ESTRUTURA 2: TELA PRINCIPAL DA HISTÓRIA (Limpa, sem logs ou barras de progresso)
  // =====================================================
  return (
    <div className="min-h-screen min-h-[100dvh] bg-[#04060d] text-slate-100 flex flex-col items-center justify-center p-2.5 sm:p-5">
      <div className="w-full max-w-4xl space-y-2.5">
        {/* Clean 16:9 2D Pixel Art Animation Viewport */}
        <div
          className="relative overflow-hidden bg-[#030408] rounded-xl"
          style={{
            border: '4px solid #030408',
            boxShadow:
              'inset 0 0 0 2px #4c5694, 0 0 0 2px #030408, 0 20px 44px rgba(0,0,0,0.8)',
          }}
        >
          <div className="relative aspect-[16/9] w-full overflow-hidden">
            <canvas
              ref={canvasRef}
              width={PIXEL_W}
              height={PIXEL_H}
              onClick={handleNextBeat}
              className="w-full h-full object-cover cursor-pointer select-none"
              style={{ imageRendering: 'pixelated' }}
            />

            {/* Scene Transition Black Fade Overlay */}
            <div
              className={`pointer-events-none absolute inset-0 bg-[#03040a] transition-opacity duration-200 ${
                sceneFading ? 'opacity-100' : 'opacity-0'
              }`}
            />
          </div>
        </div>

        {/* Bottom Stepped Pixel Dialogue Box + Controls (VOLTAR | Áudio | PRÓXIMO) */}
        <PixelDialogueBox
          beat={currentBeat}
          formattedText={formattedBeatText}
          canGoBack={canGoBack}
          nextLabel={
            beatIndex === currentScene.beats.length - 1
              ? currentScene.nextButtonLabel || 'PRÓXIMO'
              : 'PRÓXIMO'
          }
          onNext={handleNextBeat}
          onBack={handlePrevBeat}
          onTypingStateChange={setIsSpeaking}
          audioControlSlot={
            <button
              type="button"
              onClick={handleToggleAudioInStory}
              aria-label={audioEnabled ? 'Desativar música e narração' : 'Ativar música e narração'}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 sm:px-4 py-2 font-pixel text-[10px] sm:text-xs bg-[#0c0e1d] hover:bg-[#171b36] border-2 border-[#5b66ab] text-slate-100 cursor-pointer transition-colors whitespace-nowrap"
            >
              {audioEnabled ? (
                <>
                  <Volume2 className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>ÁUDIO</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-4 h-4 text-rose-300 shrink-0" />
                  <span>MUDO</span>
                </>
              )}
            </button>
          }
        />
      </div>
    </div>
  );
};
