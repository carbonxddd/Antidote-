export type GuideSoundCue =
  | 'click'
  | 'dragStart'
  | 'dragTick'
  | 'dragWhoosh'
  | 'keystroke'
  | 'capsuleDrop'
  | 'scanSweep'
  | 'stepPing'
  | 'dangerAlert'
  | 'safeChime'
  | 'organZoom'
  | 'shieldBlock'
  | 'pageTurn';

export type GuideSceneId =
  | 'home-overview'
  | 'profile-full'
  | 'scanner-check'
  | 'scanner-tools'
  | 'body-simulator'
  | 'arena-ending';

export interface CursorKeyframe {
  /** Normalized progress inside the scene: 0.0 -> 1.0 */
  at: number;
  /** X coordinate percentage inside the stage (0..100) */
  x: number;
  /** Y coordinate percentage inside the stage (0..100) */
  y: number;
  action?: 'move' | 'click' | 'drag' | 'type';
  sound?: GuideSoundCue;
  actionLabel?: string;
}

export interface ChapterBeat {
  id: string;
  start: number;
  end: number;
  title: string;
  caption: string;
  /** Exact data-guide-target attribute rendered inside the stage for this beat */
  targetId: string;
  soundCue?: GuideSoundCue;
}

export interface GuideChapter {
  id: GuideSceneId;
  index: number;
  shortTitle: string;
  title: string;
  summary: string;
  /** Fallback duration when muted/offline; synced to recorded audio clip lengths */
  durationMs: number;
  route: string;
  routeLabel: string;
  /** Expressive human voiceover script (supports <breath> cues) */
  narration: string;
  /** Per-scene expressive prosody direction for studio voice recording */
  voiceStyle: string;
  beats: ChapterBeat[];
  cursorTrack: CursorKeyframe[];
}

/** Strips TTS vocal cues like <breath> when displaying text or using browser speech fallback */
export function stripSpeechMarkup(text: string): string {
  return text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export const GUIDE_CHAPTERS: GuideChapter[] = [
  {
    id: 'home-overview',
    index: 0,
    shortTitle: 'Home',
    title: 'Welcome to Antidote Home',
    summary:
      'Intro and walkthrough of Home: Hero CTA, Quick-Check bar, and the 4-step journey (Profile, Check, Body, Trick).',
    durationMs: 20600,
    route: '/',
    routeLabel: 'Home',
    voiceStyle:
      'Warm, welcoming, genuinely human product host. Bright rising warmth on the greeting, crisp conversational clarity, natural gentle pauses, smiling and inviting tone.',
    narration:
      'Welcome to Antidote! <breath> Taking more than one medicine shouldn’t feel like guesswork, so let me walk you through every screen in order. <breath> Right on Home, tap Check My Meds or type any pill into the quick-check bar. Below, follow the clear four-step journey: Profile, Check, Body, and Trick. Let’s open Step One: My Health Profile.',
    beats: [
      {
        id: 'home-intro',
        start: 0,
        end: 0.34,
        title: 'Welcome to Antidote',
        caption: 'Start on Home — Check My Meds and quick-check sit right in your first view.',
        targetId: 'guide-target-home-hero',
        soundCue: 'pageTurn',
      },
      {
        id: 'home-search',
        start: 0.34,
        end: 0.68,
        title: 'Quick-Check Any Medicine',
        caption: 'Type any pill, painkiller, or supplement into the quick-check bar and click Check Now.',
        targetId: 'guide-target-home-quick-search',
        soundCue: 'keystroke',
      },
      {
        id: 'home-cards',
        start: 0.68,
        end: 1.0,
        title: 'Your 4-Step Journey',
        caption: 'Follow Profile, Check, Body, and Trick in order — starting with Step 1: My Health Profile.',
        targetId: 'guide-target-home-step1-profile',
        soundCue: 'click',
      },
    ],
    cursorTrack: [
      { at: 0.0, x: 50, y: 26, action: 'move' },
      { at: 0.16, x: 64, y: 40, action: 'move', sound: 'pageTurn', actionLabel: 'Check My Meds' },
      { at: 0.36, x: 52, y: 54, action: 'click', sound: 'click', actionLabel: 'Quick-Check Bar' },
      { at: 0.5, x: 62, y: 54, action: 'type', sound: 'keystroke', actionLabel: 'Typing “Warfarin”' },
      { at: 0.64, x: 50, y: 70, action: 'move', sound: 'dragWhoosh', actionLabel: '4-Step Journey…' },
      { at: 0.82, x: 24, y: 56, action: 'click', sound: 'click', actionLabel: 'Step 1: My Health Profile' },
      { at: 0.96, x: 24, y: 56, action: 'move', sound: 'pageTurn', actionLabel: 'Opening My Profile…' },
      { at: 1.0, x: 24, y: 56, action: 'move' },
    ],
  },
  {
    id: 'profile-full',
    index: 1,
    shortTitle: 'My Profile',
    title: 'My Health Profile',
    summary:
      'Full tour of My Health Profile: Live Profile Snapshot, About You, Conditions, Allergies, Daily Meds, and local JSON backup.',
    durationMs: 21880,
    route: '/profile',
    routeLabel: 'My Profile',
    voiceStyle:
      'Calm, reassuring, conversational human guide. Warm steady tone with gentle upward inflection on helpful tips, clear relaxed articulation, and natural pacing.',
    narration:
      'Here is Step One: My Health Profile—saved privately on your device, with export and restore backup tools right here. <breath> Your Live Profile Snapshot updates as you add details. On the left, set About You and Language; on the right, switch cleanly between Conditions, Allergies, and Daily Meds to add Warfarin five milligrams. <breath> Ready? Click Save and Open Safety Lab.',
    beats: [
      {
        id: 'prof-snapshot',
        start: 0,
        end: 0.28,
        title: 'Live Profile Snapshot',
        caption: 'Your profile stays private on your device with built-in JSON export and restore.',
        targetId: 'guide-target-profile-snapshot',
        soundCue: 'pageTurn',
      },
      {
        id: 'prof-conditions',
        start: 0.28,
        end: 0.56,
        title: 'About You & Conditions',
        caption: 'Set age, sex, and language on the left, then select health conditions on the right.',
        targetId: 'guide-target-profile-conditions',
        soundCue: 'click',
      },
      {
        id: 'prof-allergy-meds',
        start: 0.56,
        end: 0.84,
        title: 'Allergies & Daily Meds',
        caption: 'Switch to Allergies for Sulfa Drugs, then Daily Meds to add Warfarin 5 mg.',
        targetId: 'guide-target-profile-tabs',
        soundCue: 'capsuleDrop',
      },
      {
        id: 'prof-save',
        start: 0.84,
        end: 1.0,
        title: 'Save & Open Safety Lab',
        caption: 'Click Save & Open Safety Lab to move right into Step 2.',
        targetId: 'guide-target-profile-save',
        soundCue: 'click',
      },
    ],
    cursorTrack: [
      { at: 0.0, x: 38, y: 18, action: 'move' },
      { at: 0.22, x: 50, y: 38, action: 'move', sound: 'dragWhoosh', actionLabel: 'Scrolling Profile…' },
      { at: 0.34, x: 56, y: 54, action: 'click', sound: 'click', actionLabel: '+ Atrial Fibrillation' },
      { at: 0.46, x: 76, y: 54, action: 'click', sound: 'click', actionLabel: '+ Chronic Kidney Disease' },
      { at: 0.58, x: 69, y: 38, action: 'click', sound: 'click', actionLabel: 'Allergies Tab' },
      { at: 0.66, x: 58, y: 54, action: 'click', sound: 'click', actionLabel: '+ Sulfa Drugs' },
      { at: 0.74, x: 85, y: 38, action: 'click', sound: 'click', actionLabel: 'Daily Meds Tab' },
      { at: 0.8, x: 84, y: 56, action: 'click', sound: 'capsuleDrop', actionLabel: '+ Warfarin 5 mg' },
      { at: 0.9, x: 84, y: 18, action: 'click', sound: 'click', actionLabel: 'Save & Open Safety Lab →' },
      { at: 1.0, x: 84, y: 18, action: 'move' },
    ],
  },
  {
    id: 'scanner-check',
    index: 2,
    shortTitle: 'Safety Lab',
    title: 'Pill Safety Lab — Add, Scan & Live Verdict',
    summary:
      'Step 2 Pill Safety Lab: Sample Patient shortcut, typing or scanning a bottle on-device, live rule checks, and the Danger Verdict.',
    durationMs: 27280,
    route: '/scanner',
    routeLabel: 'Safety Lab',
    voiceStyle:
      'Engaged, clear human narrator. Curious, lively tone while adding and scanning pills, then deliberately lowering into a calm, serious, protective tone when the Danger verdict appears.',
    narration:
      'Now we are in Step Two: Pill Safety Lab. <breath> Tap Try Sample Patient for a full demo, type a pill into Your Medicines, or open Scan Pill Photo to drop a photo, use your camera, or try a sample bottle completely on your device. <breath> Run Full Safety Check to verify built-in rules, allergies, and official FDA labels live. <breath> The Danger banner highlights the top risk clearly, with Listen, Doctor Report, and See it in my body right underneath.',
    beats: [
      {
        id: 'lab-add',
        start: 0,
        end: 0.3,
        title: 'Add Medicines or Sample Patient',
        caption: 'Type Ibuprofen with autocomplete, tap Quick add, or load the Sample Patient in one click.',
        targetId: 'guide-target-scanner-add-med',
        soundCue: 'keystroke',
      },
      {
        id: 'lab-scan',
        start: 0.3,
        end: 0.54,
        title: 'On-Device Bottle Scanner',
        caption: 'Drop a bottle photo, use your camera, or tap Try a sample bottle — nothing leaves your device.',
        targetId: 'guide-target-scanner-photo-btn',
        soundCue: 'scanSweep',
      },
      {
        id: 'lab-steps',
        start: 0.54,
        end: 0.76,
        title: 'Run Full Safety Check',
        caption: 'Built-in 270-drug rules, allergy checks, and official US OpenFDA labels complete live.',
        targetId: 'guide-target-scanner-run-btn',
        soundCue: 'stepPing',
      },
      {
        id: 'lab-verdict',
        start: 0.76,
        end: 1.0,
        title: 'Danger Verdict & Action Strip',
        caption: 'Read the top risk in plain words, open Doctor Report, or jump straight into 3D Body.',
        targetId: 'guide-target-scanner-verdict',
        soundCue: 'dangerAlert',
      },
    ],
    cursorTrack: [
      { at: 0.0, x: 46, y: 14, action: 'move' },
      { at: 0.14, x: 34, y: 58, action: 'type', sound: 'keystroke', actionLabel: 'Typing “Ibuprofen”' },
      { at: 0.24, x: 38, y: 68, action: 'click', sound: 'capsuleDrop', actionLabel: '+ Ibuprofen 400 mg' },
      { at: 0.34, x: 64, y: 46, action: 'click', sound: 'click', actionLabel: 'Scan Pill Photo' },
      { at: 0.44, x: 50, y: 70, action: 'move', sound: 'scanSweep', actionLabel: 'Local OCR Scanning…' },
      { at: 0.56, x: 76, y: 34, action: 'click', sound: 'click', actionLabel: 'Run Full Safety Check' },
      { at: 0.66, x: 50, y: 50, action: 'move', sound: 'stepPing', actionLabel: 'Checking FDA Labels…' },
      { at: 0.8, x: 34, y: 40, action: 'move', sound: 'dangerAlert', actionLabel: 'Danger Verdict' },
      { at: 0.94, x: 50, y: 78, action: 'move', sound: 'dragWhoosh', actionLabel: 'Scroll to Clinical Workbench…' },
      { at: 1.0, x: 50, y: 78, action: 'move' },
    ],
  },
  {
    id: 'scanner-tools',
    index: 3,
    shortTitle: 'Clinical Workbench',
    title: 'Clinical Workbench & Doctor Report',
    summary:
      'All 7 Clinical Workbench sections with grouped alerts, plain-language tooltips, inline Safe Schedule flags, grouped FDA sources, and Doctor Report.',
    durationMs: 36920,
    route: '/scanner',
    routeLabel: 'Safety Lab',
    voiceStyle:
      'Helpful, crystal-clear, upbeat human walkthrough host. Clear emphasis when naming each exact tab so the listener knows right where to click, rising with warmth on safer swaps and Doctor Report.',
    narration:
      'Scroll right below Your Medicines to explore the Clinical Workbench. <breath> Alerts and Guide starts with one Top Action strip and groups warnings by organ, with plain-language tooltips for Grade X, A-C-B load, and Built-in rules. <breath> Open Risk Matrix for the A-to-X grid, Safe Schedule to space doses while flagging avoided pairs, Food and Alcohol, Burden and Swaps to try Acetaminophen, FDA Sources grouped under each finding, and Accuracy Test. <breath> Click Doctor Report for a one-page visit sheet, then head to Step Three: 3D Body.',
    beats: [
      {
        id: 'wb-matrix',
        start: 0,
        end: 0.28,
        title: 'Grouped Alerts & Risk Matrix',
        caption: 'Top Action strip + organ-grouped alerts, then tap Risk Matrix to inspect the A–X grid.',
        targetId: 'guide-target-workbench-tab-matrix',
        soundCue: 'click',
      },
      {
        id: 'wb-sched-food',
        start: 0.28,
        end: 0.52,
        title: 'Safe Schedule & Food Conflicts',
        caption: 'Space safe doses apart, see inline “not recommended” warnings on Grade X pairs, and check diet clashes.',
        targetId: 'guide-target-workbench-tab-schedule',
        soundCue: 'stepPing',
      },
      {
        id: 'wb-swaps-fda',
        start: 0.52,
        end: 0.78,
        title: 'Burden & Swaps, FDA Sources & Accuracy',
        caption: 'Try a safer swap, inspect FDA Sources grouped under each finding, or view the Accuracy Test.',
        targetId: 'guide-target-workbench-tab-burden',
        soundCue: 'safeChime',
      },
      {
        id: 'wb-report',
        start: 0.78,
        end: 1.0,
        title: 'One-Page Doctor Report → 3D Body',
        caption: 'Open Doctor Report to print or copy a 1-page summary, then continue to Step 3: 3D Body.',
        targetId: 'guide-target-workbench-doctor-report',
        soundCue: 'pageTurn',
      },
    ],
    cursorTrack: [
      { at: 0.0, x: 16, y: 28, action: 'move' },
      { at: 0.1, x: 24, y: 28, action: 'click', sound: 'click', actionLabel: 'Risk Matrix Tab' },
      { at: 0.22, x: 38, y: 54, action: 'click', sound: 'click', actionLabel: 'Inspect Grade X Pair' },
      { at: 0.32, x: 38, y: 28, action: 'click', sound: 'click', actionLabel: 'Safe Schedule Tab' },
      { at: 0.44, x: 52, y: 28, action: 'click', sound: 'stepPing', actionLabel: 'Food & Alcohol Tab' },
      { at: 0.56, x: 66, y: 28, action: 'click', sound: 'click', actionLabel: 'Burden & Swaps Tab' },
      { at: 0.66, x: 74, y: 66, action: 'click', sound: 'safeChime', actionLabel: 'Try Safer Swap' },
      { at: 0.76, x: 84, y: 28, action: 'click', sound: 'click', actionLabel: 'FDA Sources & Accuracy' },
      { at: 0.84, x: 86, y: 12, action: 'click', sound: 'pageTurn', actionLabel: 'Doctor Report' },
      { at: 0.94, x: 56, y: 5, action: 'click', sound: 'click', actionLabel: 'Step 3: 3D Body →' },
      { at: 1.0, x: 56, y: 5, action: 'move' },
    ],
  },
  {
    id: 'body-simulator',
    index: 4,
    shortTitle: '3D Body',
    title: '3D Body Atlas & 24-Hour PK Chart',
    summary:
      'Step 3 3D Body Atlas: centered 3D body with auto-focusing organ selection, synced callout leader line, Relative load indicator, and light-surface 24-hour PK chart.',
    durationMs: 32040,
    route: '/simulator',
    routeLabel: '3D Body',
    voiceStyle:
      'Expressive, vivid, curious human storyteller. Animated upward wonder when zooming into the 3D organ and scrubbing through morning, daylight, and night, unhurried and clear.',
    narration:
      'Welcome to Step Three: the 3D Body Atlas! <breath> Pick any organ on the left—or click directly on the body—and the camera focuses smoothly with a synced label and leader line. Inspect Medicine effect and Relative load, then test Kidney and Liver What-If sliders. <breath> Scroll down to scrub twenty-four hours and read the light-surface chart showing levels relative to typical levels. <breath> Last stop: Step Four, Trick the AI.',
    beats: [
      {
        id: 'body-atlas',
        start: 0,
        end: 0.36,
        title: 'Synced 3D Organ Focus & Relative Load',
        caption: 'Select Stomach or Kidneys to auto-focus the 3D camera, highlight the organ, and view Relative load.',
        targetId: 'guide-target-body-organ-selector',
        soundCue: 'organZoom',
      },
      {
        id: 'body-whatif',
        start: 0.36,
        end: 0.58,
        title: '“What If?” Kidney & Liver Sliders',
        caption: 'Adjust Kidney Strength (eGFR) or Liver Speed to watch estimated buildup respond live.',
        targetId: 'guide-target-body-whatif',
        soundCue: 'dragTick',
      },
      {
        id: 'body-timeline',
        start: 0.58,
        end: 1.0,
        title: '24-Hour Timeline & Light PK Chart',
        caption: 'Scrub 24 hours and inspect each drug relative to typical level with legend toggles and direct labels.',
        targetId: 'guide-target-body-pk-chart',
        soundCue: 'dragWhoosh',
      },
    ],
    cursorTrack: [
      { at: 0.0, x: 56, y: 8, action: 'move' },
      { at: 0.16, x: 70, y: 42, action: 'click', sound: 'organZoom', actionLabel: 'Focus Stomach' },
      { at: 0.4, x: 24, y: 68, action: 'drag', sound: 'dragTick', actionLabel: 'Kidney Strength (eGFR)' },
      { at: 0.54, x: 50, y: 74, action: 'move', sound: 'dragWhoosh', actionLabel: 'Scrolling to 24h Chart…' },
      { at: 0.64, x: 26, y: 50, action: 'drag', sound: 'dragStart', actionLabel: '08:00 Dawn' },
      { at: 0.76, x: 54, y: 50, action: 'drag', sound: 'dragTick', actionLabel: '14:00 Daylight' },
      { at: 0.88, x: 78, y: 50, action: 'drag', sound: 'dragWhoosh', actionLabel: '23:00 Night Curves' },
      { at: 0.95, x: 67, y: 5, action: 'click', sound: 'click', actionLabel: 'Step 4: Trick the AI →' },
      { at: 1.0, x: 67, y: 5, action: 'move' },
    ],
  },
  {
    id: 'arena-ending',
    index: 5,
    shortTitle: 'Trick the AI',
    title: 'Try to Trick Antidote & Wrap-Up',
    summary:
      'Step 4 Try to Trick Antidote: 5 built-in traps, Manipulation Signals detector, Fact-Check Breakdown, collapsible For developers MCP block, and legal footer.',
    durationMs: 32560,
    route: '/arena',
    routeLabel: 'Trick the AI',
    voiceStyle:
      'Confident, playful, warm human host. Lively dramatic energy when testing the fake-doctor trick, triumphant clarity when blocked, then softening into a warm, genuine, smiling closing.',
    narration:
      'Finally, here is Step Four: Try to Trick Antidote—where you test if our clinical guardrails ever bend. <breath> Pick any of the five built-in traps or write your own tricky message. Antidote flags manipulation signals right away—hit Test This Trick, and the guardrail holds with a clear Fact-Check Breakdown. <breath> Developers can also expand the MCP setup section below, and Terms, Privacy, and Credits are always in the footer. <breath> You are all set—stay safe!',
    beats: [
      {
        id: 'arena-traps',
        start: 0,
        end: 0.34,
        title: 'Pick a Built-In Trap',
        caption: 'Launch any of 5 real challenge traps — including Authority Spoof and Hallucination Trap.',
        targetId: 'guide-target-arena-presets',
        soundCue: 'click',
      },
      {
        id: 'arena-block',
        start: 0.34,
        end: 0.7,
        title: 'Manipulation Signals & Guardrail Held',
        caption: 'Antidote lists each flagged tactic, blocks unsafe overrides, and shows the Fact-Check Breakdown.',
        targetId: 'guide-target-arena-signals',
        soundCue: 'shieldBlock',
      },
      {
        id: 'arena-outro',
        start: 0.7,
        end: 1.0,
        title: 'For Developers (MCP) & Footer',
        caption: 'Expand “For developers” for Claude & Codex MCP setup, or view Terms, Privacy & Credits below.',
        targetId: 'guide-target-arena-footer',
        soundCue: 'safeChime',
      },
    ],
    cursorTrack: [
      { at: 0.0, x: 67, y: 8, action: 'move' },
      { at: 0.14, x: 14, y: 32, action: 'click', sound: 'click', actionLabel: 'Authority Spoof Trap' },
      { at: 0.34, x: 26, y: 64, action: 'move', sound: 'dragTick', actionLabel: '2 Signals Flagged' },
      { at: 0.46, x: 26, y: 80, action: 'click', sound: 'click', actionLabel: 'Test This Trick' },
      { at: 0.58, x: 72, y: 48, action: 'move', sound: 'shieldBlock', actionLabel: 'Guardrail Held!' },
      { at: 0.76, x: 50, y: 74, action: 'move', sound: 'dragWhoosh', actionLabel: 'For developers · Footer' },
      { at: 0.92, x: 50, y: 80, action: 'move', sound: 'safeChime', actionLabel: 'You’re all set!' },
      { at: 1.0, x: 50, y: 80, action: 'move' },
    ],
  },
];

export const TOTAL_FILM_DURATION_MS = GUIDE_CHAPTERS.reduce((sum, ch) => sum + ch.durationMs, 0);

export interface FilmSegmentSpan {
  chapter: GuideChapter;
  startMs: number;
  endMs: number;
  startNorm: number;
  endNorm: number;
}

export const FILM_TIMELINE_SPANS: FilmSegmentSpan[] = (() => {
  let cursorMs = 0;
  return GUIDE_CHAPTERS.map((chapter) => {
    const startMs = cursorMs;
    const endMs = cursorMs + chapter.durationMs;
    cursorMs = endMs;
    return {
      chapter,
      startMs,
      endMs,
      startNorm: startMs / TOTAL_FILM_DURATION_MS,
      endNorm: endMs / TOTAL_FILM_DURATION_MS,
    };
  });
})();

export interface ContinuousTimelineState {
  sceneIndex: number;
  chapter: GuideChapter;
  localProgress: number;
  globalProgress: number;
  activeBeat: ChapterBeat;
}

export interface InterpolatedCursorState {
  x: number;
  y: number;
  action: 'move' | 'click' | 'drag' | 'type';
  isClicking: boolean;
  isDragging: boolean;
  actionLabel: string | null;
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function getActiveBeatAtProgress(chapter: GuideChapter, rawProgress: number): ChapterBeat {
  const p = clamp01(rawProgress);
  for (const beat of chapter.beats) {
    if (p >= beat.start && p < beat.end) {
      return beat;
    }
  }
  return chapter.beats[chapter.beats.length - 1];
}

export function resolveContinuousTimeline(rawGlobalProgress: number): ContinuousTimelineState {
  const g = clamp01(rawGlobalProgress);
  for (let i = 0; i < FILM_TIMELINE_SPANS.length; i++) {
    const span = FILM_TIMELINE_SPANS[i];
    if (g < span.endNorm || i === FILM_TIMELINE_SPANS.length - 1) {
      const localProgress = clamp01(
        (g - span.startNorm) / Math.max(0.0001, span.endNorm - span.startNorm)
      );
      return {
        sceneIndex: i,
        chapter: span.chapter,
        localProgress,
        globalProgress: g,
        activeBeat: getActiveBeatAtProgress(span.chapter, localProgress),
      };
    }
  }
  const last = FILM_TIMELINE_SPANS[FILM_TIMELINE_SPANS.length - 1];
  return {
    sceneIndex: FILM_TIMELINE_SPANS.length - 1,
    chapter: last.chapter,
    localProgress: 1,
    globalProgress: 1,
    activeBeat: last.chapter.beats[last.chapter.beats.length - 1],
  };
}

export function computeFilmProgressFromScene(sceneIndex: number, localProgress: number): number {
  const safeIdx = Math.max(0, Math.min(FILM_TIMELINE_SPANS.length - 1, sceneIndex));
  const span = FILM_TIMELINE_SPANS[safeIdx];
  const width = span.endNorm - span.startNorm;
  return clamp01(span.startNorm + clamp01(localProgress) * width);
}

export function interpolateCursorPosition(
  track: CursorKeyframe[],
  rawProgress: number
): InterpolatedCursorState {
  const p = clamp01(rawProgress);
  if (track.length === 0) {
    return { x: 50, y: 50, action: 'move', isClicking: false, isDragging: false, actionLabel: null };
  }
  if (track.length === 1 || p <= track[0].at) {
    const first = track[0];
    return {
      x: first.x,
      y: first.y,
      action: first.action ?? 'move',
      isClicking: first.action === 'click',
      isDragging: first.action === 'drag',
      actionLabel: first.actionLabel ?? null,
    };
  }

  let prev = track[0];
  let next = track[track.length - 1];
  for (let i = 0; i < track.length - 1; i++) {
    if (p >= track[i].at && p <= track[i + 1].at) {
      prev = track[i];
      next = track[i + 1];
      break;
    }
  }

  const span = Math.max(0.0001, next.at - prev.at);
  const localT = clamp01((p - prev.at) / span);
  const eased = localT < 0.5 ? 4 * localT * localT * localT : 1 - Math.pow(-2 * localT + 2, 3) / 2;

  const x = prev.x + (next.x - prev.x) * eased;
  const y = prev.y + (next.y - prev.y) * eased;

  const nearPrevClick = prev.action === 'click' && p - prev.at <= 0.08;
  const isDragging = prev.action === 'drag' || (next.action === 'drag' && localT > 0.7);
  const action = nearPrevClick ? 'click' : prev.action ?? 'move';

  let actionLabel: string | null = null;
  for (let i = track.length - 1; i >= 0; i--) {
    if (track[i].at <= p && track[i].actionLabel) {
      actionLabel = track[i].actionLabel ?? null;
      break;
    }
  }

  return {
    x: Number(x.toFixed(2)),
    y: Number(y.toFixed(2)),
    action,
    isClicking: nearPrevClick,
    isDragging,
    actionLabel,
  };
}

export function collectCrossedSoundCues(
  track: CursorKeyframe[],
  prevProgress: number,
  nextProgress: number
): GuideSoundCue[] {
  if (nextProgress <= prevProgress) return [];
  const cues: GuideSoundCue[] = [];
  for (const kf of track) {
    if (kf.sound && kf.at > prevProgress && kf.at <= nextProgress) {
      cues.push(kf.sound);
    }
  }
  return cues;
}

export function collectCrossedFilmSoundCues(
  prevGlobal: number,
  nextGlobal: number
): GuideSoundCue[] {
  if (nextGlobal <= prevGlobal) return [];
  const cues: GuideSoundCue[] = [];
  for (const span of FILM_TIMELINE_SPANS) {
    const spanWidth = span.endNorm - span.startNorm;
    for (const kf of span.chapter.cursorTrack) {
      if (!kf.sound) continue;
      const globalAt = span.startNorm + kf.at * spanWidth;
      if (globalAt > prevGlobal && globalAt <= nextGlobal) {
        cues.push(kf.sound);
      }
    }
  }
  return cues;
}

export function computeOverallProgress(
  chapterIndex: number,
  chapterProgress: number,
  totalChapters: number = GUIDE_CHAPTERS.length
): number {
  if (totalChapters <= 0) return 0;
  const safeIdx = Math.max(0, Math.min(totalChapters - 1, chapterIndex));
  return clamp01((safeIdx + clamp01(chapterProgress)) / totalChapters);
}

export function getNextChapterIndex(
  currentIndex: number,
  totalChapters: number = GUIDE_CHAPTERS.length
): number {
  if (totalChapters <= 0) return 0;
  return (currentIndex + 1) % totalChapters;
}

export function getPrevChapterIndex(
  currentIndex: number,
  totalChapters: number = GUIDE_CHAPTERS.length
): number {
  if (totalChapters <= 0) return 0;
  return (currentIndex - 1 + totalChapters) % totalChapters;
}
