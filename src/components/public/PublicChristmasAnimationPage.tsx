import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ChristmasAnimationSettings, ChristmasAvatarGender } from '../../types.js';
import { api } from '../../services/api.js';
import { christmasAudio } from './christmas/christmasAudioEngine.js';
import { narrationService, NarrationEngineStatus } from './christmas/narrationService.js';
import { PixelAvatarPreview } from './christmas/PixelAvatarPreview.js';
import { PIXEL_H, PIXEL_W, renderChristmasPixelScene } from './christmas/pixelScenes.js';
import { PixelDialogueBox } from './christmas/PixelDialogueBox.js';
import {
  CHAPTER_SUMMARIES,
  formatStoryTextForViewer,
  STORY_SCENES,
} from './christmas/storyData.js';

type JourneyPhase = 'welcome' | 'playing' | 'thanks';

interface SavedJourneyState {
  phase: JourneyPhase;
  viewerName: string;
  avatarGender: ChristmasAvatarGender | null;
  sceneIndex: number;
  beatIndex: number;
  viewId: string | null;
  maxSceneVisited: number;
}

const STORAGE_KEY = 'ptb_natal_journey_v1';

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
      avatarGender:
        parsed.avatarGender === 'feminino' || parsed.avatarGender === 'masculino'
          ? parsed.avatarGender
          : null,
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

export const PublicChristmasAnimationPage: React.FC = () => {
  const initialSaved = useMemo(() => loadSavedJourney(), []);

  const [settings, setSettings] = useState<ChristmasAnimationSettings>(() =>
    api.getDefaultChristmasAnimationSettings()
  );
  const [loadingSettings, setLoadingSettings] = useState(true);

  // Journey state
  const [phase, setPhase] = useState<JourneyPhase>(initialSaved?.phase || 'welcome');
  const [viewerName, setViewerName] = useState<string>(initialSaved?.viewerName || '');
  const [avatarGender, setAvatarGender] = useState<ChristmasAvatarGender | null>(
    initialSaved?.avatarGender || null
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

  // Audio & Narration controls
  const [musicVolume, setMusicVolume] = useState(0.45);
  const [sfxVolume, setSfxVolume] = useState(0.65);
  const [musicMuted, setMusicMuted] = useState(false);
  const [narrationEnabled, setNarrationEnabled] = useState(true);
  const [allowBrowserSpeech, setAllowBrowserSpeech] = useState(true);
  const [narrationStatus, setNarrationStatus] = useState<NarrationEngineStatus>('idle');
  const [narrationPaused, setNarrationPaused] = useState(false);
  const [audioMenuOpen, setAudioMenuOpen] = useState(false);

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

  // Load settings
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
      avatarGender,
      sceneIndex,
      beatIndex,
      viewId,
      maxSceneVisited,
    });
  }, [phase, viewerName, avatarGender, sceneIndex, beatIndex, viewId, maxSceneVisited]);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      narrationService.stop();
      christmasAudio.stop();
    };
  }, []);

  // Sync audio volumes
  useEffect(() => {
    christmasAudio.setMusicVolume(musicVolume);
  }, [musicVolume]);

  useEffect(() => {
    christmasAudio.setSfxVolume(sfxVolume);
  }, [sfxVolume]);

  useEffect(() => {
    christmasAudio.setMusicMuted(musicMuted);
  }, [musicMuted]);

  // Sync scene music theme & beat narration/SFX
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

  useEffect(() => {
    phaseTicksRef.current = 0;

    if (phase === 'welcome') {
      christmasAudio.setTheme('christmas_intro');
      narrationService.stop();
      setNarrationStatus('idle');
      return;
    }

    if (phase === 'thanks') {
      christmasAudio.setTheme('christmas_finale');
      narrationService.stop();
      setNarrationStatus('idle');
      return;
    }

    // Playing phase
    christmasAudio.setTheme(currentScene.musicTheme);
    if (currentBeat.sfxOnEnter && christmasAudio.isUnlocked()) {
      christmasAudio.playSfx(currentBeat.sfxOnEnter);
    }

    setNarrationPaused(false);
    if (narrationEnabled) {
      narrationService.playBeat({
        trackId: currentBeat.trackId,
        text: formattedBeatText,
        speaker: currentBeat.speaker,
        enabled: narrationEnabled,
        allowBrowserSpeech,
        baseUrl: settings.narrationAudioBaseUrl || '/audio/natal',
        volume: Math.max(0.2, Math.min(1, sfxVolume + 0.2)),
        onStatusChange: setNarrationStatus,
      });
    } else {
      narrationService.stop();
      setNarrationStatus('idle');
    }
  }, [
    phase,
    currentScene.id,
    currentScene.musicTheme,
    currentBeat.id,
    currentBeat.trackId,
    currentBeat.sfxOnEnter,
    currentBeat.speaker,
    formattedBeatText,
    narrationEnabled,
    allowBrowserSpeech,
    settings.narrationAudioBaseUrl,
  ]);

  // Canvas 2D Pixel Art Animation Loop (always active across welcome / playing / thanks)
  useEffect(() => {
    let rafId = 0;
    let lastTick = 0;

    const loop = (now: number) => {
      if (now - lastTick >= 60) {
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
              avatarGender: avatarGender || 'masculino',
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
    avatarGender,
    viewerName,
    isSpeaking,
    formattedBannerText,
  ]);

  // Log chapter checkpoints to Firestore efficiently (chapter change + completion)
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
      }, 120);
    }, 180);
  }, []);

  const handleStartStory = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanName = viewerName.trim();
    if (!cleanName) {
      setNameError('Por favor, digite seu nome para iniciar a jornada.');
      return;
    }
    if (!avatarGender) {
      setNameError('Escolha uma opção de personagem (Feminino ou Masculino).');
      return;
    }
    setNameError(null);
    setStarting(true);

    christmasAudio.unlock();
    christmasAudio.playSfx('chime');

    try {
      const created = await api.recordChristmasAnimationStart({
        viewerName: cleanName,
        avatarGender,
        currentChapter: STORY_SCENES[0].chapterLabel,
        currentSceneId: STORY_SCENES[0].id,
        currentSceneTitle: STORY_SCENES[0].title,
      });
      setViewId(created.id);
      lastLoggedChapterRef.current = STORY_SCENES[0].chapterId;
    } catch {
      // Continua a experiência mesmo se offline
    } finally {
      setStarting(false);
    }

    setSceneFading(true);
    window.setTimeout(() => {
      setSceneIndex(0);
      setBeatIndex(0);
      setMaxSceneVisited(1);
      setPhase('playing');
      window.setTimeout(() => setSceneFading(false), 140);
    }, 220);
  };

  const handleNextBeat = useCallback(() => {
    christmasAudio.unlock();
    if (beatIndex < currentScene.beats.length - 1) {
      setBeatIndex((b) => b + 1);
      return;
    }

    if (sceneIndex < STORY_SCENES.length - 1) {
      transitionToScene(sceneIndex + 1, 0);
      return;
    }

    // Reached end of Final -> Thanks screen
    setSceneFading(true);
    if (viewId) {
      api
        .updateChristmasAnimationProgress(viewId, {
          currentChapter: 'Concluída · Agradecimentos',
          currentSceneId: 'thanks',
          currentSceneTitle: 'Fim da Jornada — O Verdadeiro Sentido do Natal',
          scenesVisitedCount: STORY_SCENES.length,
          progressPercent: 100,
          completed: true,
        })
        .catch(() => {});
    }
    christmasAudio.playSfx('flash');
    window.setTimeout(() => {
      setPhase('thanks');
      window.setTimeout(() => setSceneFading(false), 160);
    }, 240);
  }, [beatIndex, currentScene.beats.length, sceneIndex, transitionToScene, viewId]);

  const handlePrevBeat = useCallback(() => {
    christmasAudio.unlock();
    if (beatIndex > 0) {
      setBeatIndex((b) => b - 1);
      return;
    }
    if (sceneIndex > 0) {
      const prevScene = STORY_SCENES[sceneIndex - 1];
      transitionToScene(sceneIndex - 1, Math.max(0, prevScene.beats.length - 1));
    }
  }, [beatIndex, sceneIndex, transitionToScene]);

  const handleJumpChapter = (chapterId: string) => {
    const idx = STORY_SCENES.findIndex((s) => s.chapterId === chapterId);
    if (idx >= 0) {
      christmasAudio.unlock();
      christmasAudio.playSfx('select');
      transitionToScene(idx, 0);
    }
  };

  const handleRestartExperience = () => {
    narrationService.stop();
    christmasAudio.playSfx('select');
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

  const handleToggleNarrationPause = () => {
    if (!narrationEnabled) return;
    if (narrationPaused) {
      narrationService.resume();
      setNarrationPaused(false);
    } else {
      narrationService.pause();
      setNarrationPaused(true);
    }
  };

  // Keyboard shortcuts during story playback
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
        <p className="font-pixel text-xs text-[#c2cafc]">CARREGANDO JORNADA...</p>
      </div>
    );
  }

  if (settings.status !== 'aberto') {
    const isPaused = settings.status === 'pausado';
    return (
      <div className="min-h-screen min-h-[100dvh] bg-[#050711] text-slate-100 flex items-center justify-center p-5">
        <div
          className="w-full max-w-lg bg-[#080a16] p-7 text-center space-y-4"
          style={{
            border: '3px solid #04050b',
            boxShadow: 'inset 0 0 0 2px #8e97eb, 0 0 0 2px #04050b',
          }}
        >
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
          <p className="font-mono text-[11px] text-slate-500">
            IEADAM Petrópolis B · Projetos do Henrique
          </p>
        </div>
      </div>
    );
  }

  // =====================================================
  // RENDER: TELA INICIAL — BOAS-VINDAS
  // =====================================================
  if (phase === 'welcome') {
    return (
      <div className="min-h-screen min-h-[100dvh] bg-[#050711] text-slate-100 flex flex-col items-center justify-center p-3 sm:p-6">
        <div
          className={`w-full max-w-4xl space-y-4 transition-opacity duration-200 ${
            sceneFading ? 'opacity-0' : 'opacity-100'
          }`}
        >
          {/* Retro Top Credit Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span className="font-pixel text-[11px] text-[#a5b0f5] tracking-wider">
                ANIMAÇÃO DE NATAL · 2D PIXEL ART
              </span>
            </div>
            <span className="font-mono text-[11px] text-slate-400">
              Por Pedro Henrique · Mídia PTB
            </span>
          </div>

          {/* Pixel Art Stage Preview */}
          <div
            className="relative overflow-hidden bg-[#04060e]"
            style={{
              border: '3px solid #04050b',
              boxShadow:
                'inset 0 0 0 2px #8e97eb, 0 0 0 2px #04050b, 0 18px 40px rgba(0,0,0,0.65)',
            }}
          >
            <div className="relative aspect-[16/9] max-h-[250px] sm:max-h-[300px] w-full overflow-hidden">
              <canvas
                ref={canvasRef}
                width={PIXEL_W}
                height={PIXEL_H}
                className="w-full h-full object-cover"
                style={{ imageRendering: 'pixelated' }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#050711] via-[#050711]/35 to-transparent pointer-events-none" />
              <div className="absolute bottom-3 left-4 right-4 sm:bottom-5 sm:left-6 sm:right-6 text-center space-y-1">
                <div className="inline-block bg-[#06070f]/90 border border-amber-300/60 px-2.5 py-0.5 font-pixel text-[10px] text-amber-300 tracking-widest">
                  O VERDADEIRO SENTIDO DO NATAL
                </div>
                <h1 className="font-pixel text-xl sm:text-3xl text-white drop-shadow-[0_3px_0_#050711] tracking-wide">
                  A HISTÓRIA DE JESUS
                </h1>
                <p className="font-mono text-xs sm:text-sm text-[#d4dafc]">
                  Uma história de amor, esperança e salvação.
                </p>
              </div>
            </div>

            {/* Welcome Narrative & Personalization Box */}
            <form onSubmit={handleStartStory} className="p-4 sm:p-6 bg-[#070915] space-y-5">
              <div
                className="bg-[#050711] p-3.5 sm:p-4 text-center"
                style={{
                  border: '2px solid #04050b',
                  boxShadow: 'inset 0 0 0 2px #4c5694',
                }}
              >
                <p className="font-mono text-xs sm:text-sm text-slate-200 leading-relaxed">
                  "Seja bem-vindo a uma jornada especial. Vamos conhecer a história daquele que
                  mudou o mundo e deu sua vida por nós."
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                {/* Visitor Name */}
                <div className="md:col-span-5 space-y-3">
                  <div>
                    <label
                      htmlFor="natal-visitor-name"
                      className="block font-pixel text-[11px] text-amber-300 mb-2"
                    >
                      SEU NOME
                    </label>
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
                      className="w-full min-h-[46px] px-3.5 py-2.5 bg-[#0d1024] border-2 border-[#6470b8] focus:border-amber-300 text-sm font-mono text-white placeholder-slate-500 focus:outline-none"
                    />
                  </div>

                  {avatarGender && cleanDisplayName && (
                    <div className="bg-[#121633] border-2 border-amber-300/70 p-3 text-center animate-in fade-in duration-200">
                      <p className="font-pixel text-xs text-amber-200">
                        Prazer em conhecer você, {cleanDisplayName}!
                      </p>
                    </div>
                  )}

                  {avatarGender && !cleanDisplayName && (
                    <div className="bg-[#10142b] border border-[#515c9e] p-2.5 text-center">
                      <p className="font-mono text-[11px] text-[#b4bdf5]">
                        Digite seu nome acima para personalizar a história.
                      </p>
                    </div>
                  )}
                </div>

                {/* Gender Character Selection */}
                <div className="md:col-span-7 space-y-2.5">
                  <div className="font-pixel text-[11px] text-amber-300">
                    COMO DEVEMOS IDENTIFICAR VOCÊ?
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        christmasAudio.unlock();
                        christmasAudio.playSfx('select');
                        setAvatarGender('feminino');
                        if (nameError) setNameError(null);
                      }}
                      className={`p-3 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-all min-h-[128px] ${
                        avatarGender === 'feminino'
                          ? 'bg-[#171d40] border-2 border-amber-300 shadow-[4px_4px_0_#8e97eb]'
                          : 'bg-[#0b0e20] border-2 border-[#394175] hover:border-[#7984d1]'
                      }`}
                    >
                      <PixelAvatarPreview
                        gender="feminino"
                        size={72}
                        selected={avatarGender === 'feminino'}
                        pose={avatarGender === 'feminino' ? 'arms_up' : 'idle'}
                      />
                      <span
                        className={`font-pixel text-xs ${
                          avatarGender === 'feminino' ? 'text-amber-300' : 'text-slate-200'
                        }`}
                      >
                        FEMININO
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        christmasAudio.unlock();
                        christmasAudio.playSfx('select');
                        setAvatarGender('masculino');
                        if (nameError) setNameError(null);
                      }}
                      className={`p-3 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-all min-h-[128px] ${
                        avatarGender === 'masculino'
                          ? 'bg-[#171d40] border-2 border-amber-300 shadow-[4px_4px_0_#8e97eb]'
                          : 'bg-[#0b0e20] border-2 border-[#394175] hover:border-[#7984d1]'
                      }`}
                    >
                      <PixelAvatarPreview
                        gender="masculino"
                        size={72}
                        selected={avatarGender === 'masculino'}
                        pose={avatarGender === 'masculino' ? 'arms_up' : 'idle'}
                      />
                      <span
                        className={`font-pixel text-xs ${
                          avatarGender === 'masculino' ? 'text-amber-300' : 'text-slate-200'
                        }`}
                      >
                        MASCULINO
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              {nameError && (
                <div className="bg-rose-950/70 border-2 border-rose-400 px-3.5 py-2.5 text-center font-mono text-xs text-rose-200">
                  {nameError}
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
                <p className="font-mono text-[11px] text-slate-400 text-center sm:text-left">
                  Trilha sonora e efeitos em Pixel Art · Áudio liberado ao iniciar
                </p>

                <button
                  type="submit"
                  disabled={starting}
                  className="w-full sm:w-auto min-h-[48px] px-7 py-3 bg-[#facc15] hover:bg-[#fde047] text-[#070915] font-pixel text-xs sm:text-sm border-2 border-[#04050b] shadow-[4px_4px_0_#8e97eb] active:translate-y-0.5 cursor-pointer transition-all disabled:opacity-60"
                >
                  {starting ? 'PREPARANDO...' : '[ INICIAR HISTÓRIA ]'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // =====================================================
  // RENDER: PÁGINA FINAL — AGRADECIMENTOS
  // =====================================================
  if (phase === 'thanks') {
    return (
      <div className="min-h-screen min-h-[100dvh] bg-[#050711] text-slate-100 flex flex-col items-center justify-center p-3 sm:p-6">
        <div
          className={`w-full max-w-4xl space-y-4 transition-opacity duration-200 ${
            sceneFading ? 'opacity-0' : 'opacity-100'
          }`}
        >
          <div
            className="overflow-hidden bg-[#070915]"
            style={{
              border: '3px solid #04050b',
              boxShadow:
                'inset 0 0 0 2px #8e97eb, 0 0 0 2px #04050b, 0 18px 44px rgba(0,0,0,0.7)',
            }}
          >
            {/* Bethlehem Night Sky Finale Canvas */}
            <div className="relative aspect-[16/9] max-h-[260px] sm:max-h-[320px] w-full overflow-hidden">
              <canvas
                ref={canvasRef}
                width={PIXEL_W}
                height={PIXEL_H}
                className="w-full h-full object-cover"
                style={{ imageRendering: 'pixelated' }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#070915] via-transparent to-transparent pointer-events-none" />
              <div className="absolute top-3 right-3 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    christmasAudio.unlock();
                    setMusicMuted((m) => !m);
                  }}
                  className="min-h-[38px] px-3 py-1.5 bg-[#06070f]/90 border border-[#8e97eb] text-xs font-pixel text-slate-200 flex items-center gap-1.5 cursor-pointer"
                >
                  {musicMuted ? (
                    <VolumeX className="w-4 h-4 text-rose-300" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-amber-300" />
                  )}
                  <span className="hidden sm:inline">{musicMuted ? 'MUDO' : 'MÚSICA'}</span>
                </button>
              </div>
            </div>

            <div className="p-5 sm:p-7 text-center space-y-5">
              <div className="flex flex-col items-center gap-2">
                <PixelAvatarPreview
                  gender={avatarGender || 'masculino'}
                  size={80}
                  selected
                  pose="arms_up"
                />
                <h1 className="font-pixel text-base sm:text-xl text-amber-300 tracking-wide">
                  OBRIGADO POR ACOMPANHAR ESTA HISTÓRIA!
                </h1>
                {cleanDisplayName && (
                  <p className="font-mono text-xs sm:text-sm text-[#c5cdfc]">
                    Que a paz e a alegria de Jesus permaneçam com você,{' '}
                    <strong className="text-white">{cleanDisplayName}</strong>!
                  </p>
                )}
              </div>

              <div
                className="max-w-xl mx-auto bg-[#050711] p-4 sm:p-5 space-y-2.5 text-center"
                style={{
                  border: '2px solid #04050b',
                  boxShadow: 'inset 0 0 0 2px #525d9c',
                }}
              >
                <div className="font-pixel text-[11px] text-amber-300 tracking-widest mb-2">
                  CRÉDITOS DA EXPERIÊNCIA
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs font-mono">
                  <div className="bg-[#0c0f22] border border-[#323a6b] p-2.5">
                    <div className="text-[10px] text-slate-400">Criado por</div>
                    <div className="text-slate-100 font-bold mt-0.5">Mídia PTB</div>
                  </div>
                  <div className="bg-[#0c0f22] border border-[#323a6b] p-2.5">
                    <div className="text-[10px] text-slate-400">História por</div>
                    <div className="text-slate-100 font-bold mt-0.5">Pedro Henrique</div>
                  </div>
                  <div className="bg-[#0c0f22] border border-[#323a6b] p-2.5">
                    <div className="text-[10px] text-slate-400">Programação por</div>
                    <div className="text-slate-100 font-bold mt-0.5">Pedro Henrique</div>
                  </div>
                </div>
              </div>

              <p className="font-mono text-xs text-slate-300 max-w-xl mx-auto leading-relaxed">
                "Porque Deus amou o mundo de tal maneira que deu o seu Filho unigênito, para que
                todo aquele que nele crê não pereça, mas tenha a vida eterna." — João 3:16
              </p>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={handleRestartExperience}
                  className="inline-flex items-center justify-center gap-2 min-h-[48px] px-7 py-3 bg-[#facc15] hover:bg-[#fde047] text-[#070915] font-pixel text-xs sm:text-sm border-2 border-[#04050b] shadow-[4px_4px_0_#8e97eb] active:translate-y-0.5 cursor-pointer transition-all"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>[ REVIVER A HISTÓRIA ]</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =====================================================
  // RENDER: EXPERIÊNCIA INTERATIVA DE HISTÓRIA 2D PIXEL ART
  // =====================================================
  const narrationStatusLabel =
    narrationStatus === 'playing_file'
      ? 'Narração em áudio MP3'
      : narrationStatus === 'playing_speech'
      ? 'Voz sintetizada (pt-BR)'
      : narrationStatus === 'paused'
      ? 'Narração pausada'
      : narrationStatus === 'no_audio_file'
      ? 'Modo texto (MP3 não encontrado)'
      : narrationEnabled
      ? 'Pronta para narrar'
      : 'Narração desativada';

  return (
    <div className="min-h-screen min-h-[100dvh] bg-[#04060d] text-slate-100 flex flex-col items-center justify-center p-2.5 sm:p-5">
      <div className="w-full max-w-5xl space-y-2.5">
        {/* Top Retro HUD */}
        <div
          className="bg-[#080a16] px-3 py-2.5 sm:px-4 space-y-2"
          style={{
            border: '2px solid #04050b',
            boxShadow: 'inset 0 0 0 2px #47508a',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-pixel text-[11px] sm:text-xs text-amber-300 truncate">
                  {currentScene.chapterLabel}
                </span>
                <span className="font-mono-numbers text-[11px] text-[#a5b0f5] bg-[#121633] px-1.5 py-0.5 border border-[#3e4885]">
                  {progressPercent}%
                </span>
              </div>
              <p className="font-mono text-[11px] text-slate-300 truncate mt-0.5">
                {currentScene.title}
                {currentScene.location ? ` · ${currentScene.location}` : ''}
              </p>
            </div>

            {/* Audio & Utility Buttons */}
            <div className="flex items-center gap-1.5 shrink-0">
              {narrationEnabled && (
                <button
                  type="button"
                  onClick={handleToggleNarrationPause}
                  title={narrationPaused ? 'Continuar narração' : 'Pausar narração'}
                  className="min-h-[38px] px-2.5 py-1.5 bg-[#121633] hover:bg-[#1a204a] border border-[#5b66ab] text-xs font-pixel text-slate-100 flex items-center gap-1.5 cursor-pointer"
                >
                  {narrationPaused ? (
                    <Play className="w-3.5 h-3.5 text-emerald-300" />
                  ) : (
                    <Pause className="w-3.5 h-3.5 text-amber-300" />
                  )}
                  <span className="hidden md:inline">
                    {narrationPaused ? 'RETOMAR' : 'PAUSAR VOZ'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  christmasAudio.unlock();
                  setMusicMuted((m) => !m);
                }}
                title={musicMuted ? 'Ativar música' : 'Silenciar música'}
                className="min-h-[38px] px-2.5 py-1.5 bg-[#121633] hover:bg-[#1a204a] border border-[#5b66ab] text-xs font-pixel text-slate-100 flex items-center gap-1 cursor-pointer"
              >
                {musicMuted ? (
                  <VolumeX className="w-4 h-4 text-rose-300" />
                ) : (
                  <Volume2 className="w-4 h-4 text-amber-300" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setAudioMenuOpen((v) => !v)}
                title="Controles de áudio e narração"
                className={`min-h-[38px] px-2.5 py-1.5 border text-xs font-pixel flex items-center gap-1.5 cursor-pointer ${
                  audioMenuOpen
                    ? 'bg-amber-300 text-[#070915] border-[#04050b]'
                    : 'bg-[#121633] hover:bg-[#1a204a] border-[#5b66ab] text-slate-100'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">ÁUDIO</span>
              </button>

              <button
                type="button"
                onClick={handleRestartExperience}
                title="Reiniciar história"
                className="min-h-[38px] px-2.5 py-1.5 bg-[#121633] hover:bg-rose-950 border border-[#5b66ab] hover:border-rose-400 text-xs font-pixel text-slate-200 flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Chapter Navigation Progress Bar */}
          <div className="space-y-1.5">
            <div className="w-full h-2 bg-[#04050b] border border-[#343c70] overflow-hidden">
              <div
                className="h-full bg-amber-300 transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {CHAPTER_SUMMARIES.map((chap) => {
                const isCurrent = currentScene.chapterId === chap.id;
                return (
                  <button
                    key={chap.id}
                    type="button"
                    onClick={() => handleJumpChapter(chap.id)}
                    className={`px-2 py-1 text-[10px] font-pixel truncate border transition-colors cursor-pointer ${
                      isCurrent
                        ? 'bg-[#1b224f] border-amber-300 text-amber-200'
                        : 'bg-[#0b0e1f] border-[#2e3666] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {chap.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Collapsible Audio & Narration Settings Bar */}
          {audioMenuOpen && (
            <div className="bg-[#050711] border-2 border-[#6470b8] p-3 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-3.5 h-3.5 text-amber-300" />
                  <span className="font-pixel text-[11px] text-amber-300">
                    CONTROLES DE ÁUDIO E NARRAÇÃO
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setAudioMenuOpen(false)}
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Fechar painel de áudio"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-center font-mono">
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-300">
                    <span>Volume Música</span>
                    <span className="font-mono-numbers">{Math.round(musicVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(musicVolume * 100)}
                    onChange={(e) => {
                      christmasAudio.unlock();
                      setMusicVolume(Number(e.target.value) / 100);
                    }}
                    className="w-full accent-amber-300 cursor-pointer"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-300">
                    <span>Volume Efeitos (SFX)</span>
                    <span className="font-mono-numbers">{Math.round(sfxVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(sfxVolume * 100)}
                    onChange={(e) => {
                      christmasAudio.unlock();
                      setSfxVolume(Number(e.target.value) / 100);
                    }}
                    className="w-full accent-[#8e97eb] cursor-pointer"
                  />
                </div>

                <label className="flex items-center gap-2 cursor-pointer text-[11px] text-slate-200">
                  <input
                    type="checkbox"
                    checked={narrationEnabled}
                    onChange={(e) => setNarrationEnabled(e.target.checked)}
                    className="w-4 h-4 accent-amber-300"
                  />
                  <span>Ativar Narração</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-[11px] text-slate-200">
                  <input
                    type="checkbox"
                    checked={allowBrowserSpeech}
                    disabled={!narrationEnabled}
                    onChange={(e) => setAllowBrowserSpeech(e.target.checked)}
                    className="w-4 h-4 accent-[#8e97eb]"
                  />
                  <span>Usar Voz do Navegador (pt-BR)</span>
                </label>
              </div>

              <div className="text-[11px] font-mono text-slate-400">
                Estado da narração: <span className="text-[#c2cafc]">{narrationStatusLabel}</span>
              </div>
            </div>
          )}
        </div>

        {/* 16:9 2D Pixel Art Viewport */}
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

            {/* Floating Until Then-style Black Stepped Pixel Dialogue Box inside 16:9 scene on sm:+ */}
            <div
              className={`hidden sm:block absolute z-10 transition-all duration-200 ${
                currentBeat.dialoguePosition === 'bottom'
                  ? 'bottom-3 left-4 right-4 md:left-6 md:right-6'
                  : 'top-4 left-4 md:top-5 md:left-6 max-w-[68%] lg:max-w-[62%]'
              }`}
            >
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
                renderBoxOnly
              />
            </div>

            {/* Scene Transition Black Fade Overlay */}
            <div
              className={`pointer-events-none absolute inset-0 bg-[#03040a] transition-opacity duration-200 ${
                sceneFading ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {/* Scene Beat Counter inside top-right corner */}
            <div className="pointer-events-none absolute top-2.5 right-3 bg-[#05060c]/85 border border-[#8e97eb]/80 px-2 py-0.5 font-mono-numbers text-[10px] text-[#c2cafc]">
              Cena {sceneIndex + 1}/{STORY_SCENES.length} · Fala {beatIndex + 1}/
              {currentScene.beats.length}
            </div>
          </div>
        </div>

        {/* Mobile stacked dialogue box (<640px) so character art stays unobstructed */}
        <div className="sm:hidden">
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
            renderBoxOnly
          />
        </div>

        {/* Tactile Navigation Controls docked cleanly below the pixel viewport */}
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
          renderControlsOnly
        />
      </div>
    </div>
  );
};
