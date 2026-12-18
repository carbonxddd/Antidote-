import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Pause, Play, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import {
  GUIDE_AUDIO_SRC,
  GUIDE_AUDIO_TOTAL_SEC,
  resolveSceneAtAudioTime,
} from '../../guide/guideAudioManifest';
import { GUIDE_CHAPTERS, collectCrossedSoundCues } from '../../guide/guideChapters';
import { guideSoundEngine } from '../../guide/soundEngine';
import { prefetchAnatomyAtlas } from '../anatomy3d/atlasLoader';
import { AnimatedGuideStage } from './AnimatedGuideStage';

interface AnimatedGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AnimatedGuideModal({ isOpen, onClose }: AnimatedGuideModalProps) {
  const [sceneIndex, setSceneIndex] = useState(0);
  const [localProgress, setLocalProgress] = useState(0);
  const [globalProgress, setGlobalProgress] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isFinished, setIsFinished] = useState(false);
  const [audioOn, setAudioOn] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const pendingSeekSecRef = useRef<number | null>(null);
  const virtualTimeSecRef = useRef(0);
  const prevSceneIndexRef = useRef(0);
  const prevLocalProgressRef = useRef(0);
  const lastFrameMsRef = useRef<number | null>(null);
  const audioOnRef = useRef(true);
  const isPlayingRef = useRef(true);
  const isFinishedRef = useRef(false);

  audioOnRef.current = audioOn;
  isPlayingRef.current = isPlaying;
  isFinishedRef.current = isFinished;

  const currentChapter = GUIDE_CHAPTERS[sceneIndex] ?? GUIDE_CHAPTERS[0];

  // Detect prefers-reduced-motion
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  // Create and preload the single pre-recorded Zephyr studio MP3 track once (zero server latency!)
  useEffect(() => {
    if (typeof Audio === 'undefined') return;
    const audio = new Audio(GUIDE_AUDIO_SRC);
    audio.preload = 'auto';
    audio.volume = 0.98;
    audioRef.current = audio;

    const handleLoadedMetadata = () => {
      if (pendingSeekSecRef.current !== null) {
        const seekTarget = pendingSeekSecRef.current;
        pendingSeekSecRef.current = null;
        try {
          audio.currentTime = seekTarget;
        } catch {
          // ignore
        }
      }
    };

    const handleEnded = () => {
      virtualTimeSecRef.current = GUIDE_AUDIO_TOTAL_SEC;
      setSceneIndex(GUIDE_CHAPTERS.length - 1);
      setLocalProgress(1);
      setGlobalProgress(1);
      setIsPlaying(false);
      setIsFinished(true);
      if (audioOnRef.current) {
        guideSoundEngine.play('safeChime');
      }
    };

    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('ended', handleEnded);
    return () => {
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('ended', handleEnded);
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      audioRef.current = null;
    };
  }, []);

  // Sync SFX volume & mute cleanly — NEVER restarts or resets the audio track!
  useEffect(() => {
    guideSoundEngine.setEnabled(audioOn);
    guideSoundEngine.setVolume(0.28);
    const audio = audioRef.current;
    if (audio) {
      audio.muted = !audioOn;
      audio.volume = 0.98;
    }
  }, [audioOn]);

  // Reset & start instantaneously from 0.00s whenever the Guide popup opens
  useEffect(() => {
    const audio = audioRef.current;
    if (!isOpen) {
      if (audio) {
        audio.pause();
        audio.currentTime = 0;
      }
      return;
    }

    // Warm up the real 3D body Draco GLB files quietly so Scene 5 appears instantly
    prefetchAnatomyAtlas();

    virtualTimeSecRef.current = 0;
    prevSceneIndexRef.current = 0;
    prevLocalProgressRef.current = 0;
    lastFrameMsRef.current = null;
    setSceneIndex(0);
    setLocalProgress(0);
    setGlobalProgress(0);
    setIsFinished(false);
    setIsPlaying(true);

    guideSoundEngine.setEnabled(audioOnRef.current);
    guideSoundEngine.setVolume(0.28);
    guideSoundEngine.unlock();

    if (audio) {
      audio.muted = !audioOnRef.current;
      audio.volume = 0.98;
      try {
        audio.currentTime = 0;
      } catch {
        // Metadata still buffering; will start at 0
      }
      audio.play().catch(() => {
        // If browser autoplay blocks unmuted playback (e.g. automated headless),
        // retry muted so the master clock stays running, or virtual clock drives seamlessly
        audio.muted = true;
        audio.play().catch(() => {
          // Pure virtual clock fallback handles headless smoothly
        });
      });
    }

    return () => {
      if (audio) {
        audio.pause();
      }
    };
  }, [isOpen]);

  // Lock background scroll while modal is open
  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  // Master 60fps Video-Audio Synchronization Loop
  // Audio element runs continuously (even when muted!) so unmuting resumes at the EXACT millisecond of the video.
  useEffect(() => {
    if (!isOpen || !isPlaying || isFinished) {
      lastFrameMsRef.current = null;
      return;
    }

    let rafId = 0;
    const tick = (nowMs: number) => {
      if (lastFrameMsRef.current === null) {
        lastFrameMsRef.current = nowMs;
      }
      const dtMs = Math.min(250, Math.max(0, nowMs - lastFrameMsRef.current));
      lastFrameMsRef.current = nowMs;

      const audio = audioRef.current;
      const audioActivelyPlaying = Boolean(
        audio &&
          !audio.paused &&
          !audio.ended &&
          !audio.seeking &&
          audio.readyState >= 2 &&
          Number.isFinite(audio.currentTime)
      );

      let currentSec: number;
      if (audioActivelyPlaying && audio) {
        currentSec = audio.currentTime;
        virtualTimeSecRef.current = currentSec;
      } else {
        virtualTimeSecRef.current = Math.min(
          GUIDE_AUDIO_TOTAL_SEC,
          virtualTimeSecRef.current + dtMs / 1000
        );
        currentSec = virtualTimeSecRef.current;
      }

      const resolved = resolveSceneAtAudioTime(currentSec);

      // Fire subtle UI sound effects on cursor clicks/drags ONLY while unmuted
      if (audioOnRef.current) {
        if (resolved.sceneIndex === prevSceneIndexRef.current && resolved.localProgress > prevLocalProgressRef.current) {
          const chapter = GUIDE_CHAPTERS[resolved.sceneIndex];
          if (chapter) {
            const cues = collectCrossedSoundCues(
              chapter.cursorTrack,
              prevLocalProgressRef.current,
              resolved.localProgress
            );
            for (const cue of cues) {
              guideSoundEngine.play(cue);
            }
          }
        }
      }

      prevSceneIndexRef.current = resolved.sceneIndex;
      prevLocalProgressRef.current = resolved.localProgress;

      setSceneIndex(resolved.sceneIndex);
      setLocalProgress(resolved.localProgress);
      setGlobalProgress(resolved.globalProgress);

      if (resolved.isFinished) {
        if (audio && !audio.paused) {
          audio.pause();
        }
        setIsPlaying(false);
        setIsFinished(true);
        if (audioOnRef.current) {
          guideSoundEngine.play('safeChime');
        }
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isOpen, isPlaying, isFinished]);

  const handleClose = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    if (audioOnRef.current) {
      guideSoundEngine.unlock();
      guideSoundEngine.play('click');
    }
    onClose();
  }, [onClose]);

  const handleRewatch = useCallback(() => {
    guideSoundEngine.unlock();
    virtualTimeSecRef.current = 0;
    prevSceneIndexRef.current = 0;
    prevLocalProgressRef.current = 0;
    lastFrameMsRef.current = null;
    setSceneIndex(0);
    setLocalProgress(0);
    setGlobalProgress(0);
    setIsFinished(false);
    setIsPlaying(true);

    const audio = audioRef.current;
    if (audio) {
      audio.muted = !audioOnRef.current;
      audio.currentTime = 0;
      audio.play().catch(() => {
        // Fallback clock still runs cleanly
      });
    }
    if (audioOnRef.current) {
      guideSoundEngine.play('pageTurn');
    }
  }, []);

  const handleTogglePlay = useCallback(() => {
    guideSoundEngine.unlock();
    if (isFinishedRef.current) {
      handleRewatch();
      return;
    }
    setIsPlaying((prev) => {
      const next = !prev;
      const audio = audioRef.current;
      if (audio) {
        if (next) {
          audio.muted = !audioOnRef.current;
          if (Math.abs(audio.currentTime - virtualTimeSecRef.current) > 0.25) {
            try {
              audio.currentTime = Math.min(GUIDE_AUDIO_TOTAL_SEC - 0.1, virtualTimeSecRef.current);
            } catch {
              // ignore
            }
          }
          audio.play().catch(() => {
            // ignore
          });
        } else {
          audio.pause();
        }
      }
      return next;
    });
    if (audioOnRef.current) guideSoundEngine.play('click');
  }, [handleRewatch]);

  // True Video-Style Mute/Unmute: video & audio timeline keep rolling in sync;
  // unmuting resumes the narrator's voice at the EXACT millisecond of the video!
  const handleToggleAudio = useCallback(() => {
    setAudioOn((prev) => {
      const next = !prev;
      audioOnRef.current = next;
      guideSoundEngine.setEnabled(next);
      const audio = audioRef.current;
      if (audio) {
        audio.muted = !next;
        audio.volume = 0.98;
        // If unmuting while playing and audio was previously paused (e.g. autoplay block),
        // sync audio.currentTime directly to the current video timestamp and resume seamlessly!
        if (next && isPlayingRef.current && !isFinishedRef.current) {
          if (Math.abs(audio.currentTime - virtualTimeSecRef.current) > 0.25) {
            try {
              audio.currentTime = Math.min(GUIDE_AUDIO_TOTAL_SEC - 0.1, virtualTimeSecRef.current);
            } catch {
              // ignore
            }
          }
          if (audio.paused && !audio.ended) {
            audio.play().catch(() => {
              // ignore
            });
          }
        }
      }
      if (next) {
        guideSoundEngine.unlock();
        guideSoundEngine.play('click');
      }
      return next;
    });
  }, []);

  const handleSeek = useCallback((normalizedProgress: number) => {
    const clamped = Math.max(0, Math.min(0.999, normalizedProgress));
    const targetSec = clamped * GUIDE_AUDIO_TOTAL_SEC;
    virtualTimeSecRef.current = targetSec;
    const resolved = resolveSceneAtAudioTime(targetSec);
    prevSceneIndexRef.current = resolved.sceneIndex;
    prevLocalProgressRef.current = resolved.localProgress;
    setSceneIndex(resolved.sceneIndex);
    setLocalProgress(resolved.localProgress);
    setGlobalProgress(resolved.globalProgress);
    setIsFinished(false);

    const audio = audioRef.current;
    if (audio) {
      if (audio.readyState >= 1) {
        try {
          audio.currentTime = targetSec;
        } catch {
          pendingSeekSecRef.current = targetSec;
        }
      } else {
        pendingSeekSecRef.current = targetSec;
      }
      if (isPlayingRef.current && audio.paused) {
        audio.muted = !audioOnRef.current;
        audio.play().catch(() => {
          // ignore
        });
      }
    }
  }, []);

  // Keyboard shortcuts (Escape to close, Space to play/pause, M to mute)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      } else if (e.code === 'Space' && !isFinishedRef.current) {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key.toLowerCase() === 'm') {
        handleToggleAudio();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleClose, handleTogglePlay, handleToggleAudio]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Antidote interactive video guide"
      data-testid="animated-guide-modal"
      data-guide-scene={currentChapter.id}
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-6 bg-[#181110]/78 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      {/* Pure Video-Only Cinema Popup Frame */}
      <div className="relative w-full max-w-[1040px] rounded-3xl overflow-hidden shadow-2xl border border-white/15 bg-[#EBE9E1]">
        {/* Minimal Floating Corner Video Controls (Only Play/Pause, Mute/Unmute, Close) */}
        {!isFinished && (
          <div className="absolute top-2.5 right-3 z-40 flex items-center gap-1.5">
            <button
              type="button"
              data-testid="guide-play-toggle"
              onClick={handleTogglePlay}
              aria-pressed={!isPlaying}
              aria-label={isPlaying ? 'Pause guide video' : 'Play guide video'}
              className="w-8 h-8 rounded-full bg-[#181110]/72 hover:bg-[#181110]/90 text-white backdrop-blur-xs inline-flex items-center justify-center cursor-pointer transition-colors"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              data-testid="guide-sound-toggle"
              onClick={handleToggleAudio}
              aria-pressed={!audioOn}
              data-muted={audioOn ? 'false' : 'true'}
              aria-label={audioOn ? 'Mute voiceover and sound effects' : 'Unmute voiceover and sound effects'}
              className="w-8 h-8 rounded-full bg-[#181110]/72 hover:bg-[#181110]/90 text-white backdrop-blur-xs inline-flex items-center justify-center cursor-pointer transition-colors"
            >
              {audioOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              data-testid="guide-modal-close-x"
              onClick={handleClose}
              aria-label="Close guide"
              className="w-8 h-8 rounded-full bg-[#181110]/72 hover:bg-[#E43D12] text-white backdrop-blur-xs inline-flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Full-Bleed Continuous Scrolling Website Walkthrough locked 1:1 to Master Audio */}
        <AnimatedGuideStage
          chapter={currentChapter}
          progress={localProgress}
          globalProgress={globalProgress}
          reducedMotion={reducedMotion}
          isLoadingVoice={false}
          onSeek={handleSeek}
        />

        {/* END-OF-GUIDE TWO POPUP CARDS: REWATCH GUIDE & CLOSE GUIDE */}
        {isFinished && (
          <div
            data-testid="guide-end-popups"
            className="absolute inset-0 z-40 bg-[#181110]/78 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
          >
            <div className="w-full max-w-xl space-y-5 text-center">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-[#FFE08A] text-xs font-semibold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Guide Complete</span>
                </div>
                <h3 className="font-editorial text-2xl sm:text-3xl font-extrabold text-white">
                  You’re ready to use Antidote
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-left">
                {/* Popup 1: Rewatch Guide */}
                <div className="rounded-2xl bg-[#F7F5EE] border border-[#D6D0C2] p-5 shadow-xl flex flex-col justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-[#A12C52]">Watch Again</p>
                    <h4 className="font-editorial text-lg font-extrabold text-[#1E1916] mt-0.5">
                      Rewatch Guide
                    </h4>
                    <p className="text-xs text-[#695D54] mt-1 leading-relaxed">
                      Replay the complete guided walkthrough from the intro with studio narration.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="guide-rewatch-btn"
                    onClick={handleRewatch}
                    className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#A12C52] hover:bg-[#892243] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Rewatch Guide
                  </button>
                </div>

                {/* Popup 2: Close Guide */}
                <div className="rounded-2xl bg-gradient-to-br from-[#892243] via-[#A12C52] to-[#B93C66] border border-white/25 p-5 shadow-xl text-white flex flex-col justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-[#FFE08A]">Start Now</p>
                    <h4 className="font-editorial text-lg font-extrabold text-white mt-0.5">
                      Close Guide
                    </h4>
                    <p className="text-xs text-[#FFE8F0]/90 mt-1 leading-relaxed">
                      Close this popup and start checking your own medicines on Antidote.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="guide-close-end-btn"
                    onClick={handleClose}
                    className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-white hover:bg-[#FFF0F4] text-[#892243] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <X className="w-4 h-4" />
                    Close Guide
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
