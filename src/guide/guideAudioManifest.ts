import type { GuideSceneId } from './guideChapters';

export interface GuideAudioSegment {
  id: GuideSceneId;
  index: number;
  startSec: number;
  endSec: number;
  durationSec: number;
}

/**
 * Pre-recorded continuous studio female voiceover (Zephyr, 96kbps broadcast-normalized MP3).
 * Bundled statically in /public/guide-audio/ so the Guide starts instantly with zero server
 * latency, zero API quota dependency, and 100% real-video mute/unmute/pause synchronization.
 */
export const GUIDE_AUDIO_SRC = '/guide-audio/antidote-guide-full.mp3';

export const GUIDE_AUDIO_TOTAL_SEC = 173.08;

export const GUIDE_AUDIO_SEGMENTS: GuideAudioSegment[] = [
  { id: 'home-overview', index: 0, startSec: 0, endSec: 20.6, durationSec: 20.6 },
  { id: 'profile-full', index: 1, startSec: 20.96, endSec: 42.84, durationSec: 21.88 },
  { id: 'scanner-check', index: 2, startSec: 43.2, endSec: 70.48, durationSec: 27.28 },
  { id: 'scanner-tools', index: 3, startSec: 70.84, endSec: 107.76, durationSec: 36.92 },
  { id: 'body-simulator', index: 4, startSec: 108.12, endSec: 140.16, durationSec: 32.04 },
  { id: 'arena-ending', index: 5, startSec: 140.52, endSec: 173.08, durationSec: 32.56 },
];

export interface ResolvedAudioTimeline {
  sceneIndex: number;
  sceneId: GuideSceneId;
  localProgress: number;
  globalProgress: number;
  isFinished: boolean;
}

/**
 * Maps an exact playback timestamp (in seconds) of the single continuous guide MP3
 * to the active full-page scene index, normalized scene progress (0..1), and overall progress (0..1).
 */
export function resolveSceneAtAudioTime(rawTimeSec: number): ResolvedAudioTimeline {
  const t = Number.isFinite(rawTimeSec) ? Math.max(0, rawTimeSec) : 0;
  const clamped = Math.min(GUIDE_AUDIO_TOTAL_SEC, t);
  const globalProgress = Math.max(0, Math.min(1, clamped / GUIDE_AUDIO_TOTAL_SEC));

  if (t >= GUIDE_AUDIO_TOTAL_SEC - 0.04) {
    const last = GUIDE_AUDIO_SEGMENTS[GUIDE_AUDIO_SEGMENTS.length - 1];
    return {
      sceneIndex: last.index,
      sceneId: last.id,
      localProgress: 1,
      globalProgress: 1,
      isFinished: true,
    };
  }

  for (let i = 0; i < GUIDE_AUDIO_SEGMENTS.length; i++) {
    const seg = GUIDE_AUDIO_SEGMENTS[i];
    const nextSeg = GUIDE_AUDIO_SEGMENTS[i + 1];
    const boundaryEnd = nextSeg ? nextSeg.startSec : GUIDE_AUDIO_TOTAL_SEC;
    if (clamped < boundaryEnd || i === GUIDE_AUDIO_SEGMENTS.length - 1) {
      const localProgress = Math.max(
        0,
        Math.min(1, (clamped - seg.startSec) / Math.max(0.01, seg.durationSec))
      );
      return {
        sceneIndex: seg.index,
        sceneId: seg.id,
        localProgress,
        globalProgress,
        isFinished: false,
      };
    }
  }

  const fallback = GUIDE_AUDIO_SEGMENTS[0];
  return {
    sceneIndex: 0,
    sceneId: fallback.id,
    localProgress: 0,
    globalProgress: 0,
    isFinished: false,
  };
}
