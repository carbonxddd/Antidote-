import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  GUIDE_CHAPTERS,
  TOTAL_FILM_DURATION_MS,
  collectCrossedFilmSoundCues,
  collectCrossedSoundCues,
  computeFilmProgressFromScene,
  computeOverallProgress,
  getActiveBeatAtProgress,
  getNextChapterIndex,
  getPrevChapterIndex,
  interpolateCursorPosition,
  resolveContinuousTimeline,
  stripSpeechMarkup,
} from './guideChapters.ts';

import {
  GUIDE_AUDIO_SEGMENTS,
  GUIDE_AUDIO_TOTAL_SEC,
  resolveSceneAtAudioTime,
} from './guideAudioManifest.ts';

describe('Pre-recorded studio audio timeline synchronization', () => {
  it('maps exact audio timestamps to all 6 full-page scenes and detects end-of-guide cleanly', () => {
    assert.equal(GUIDE_AUDIO_SEGMENTS.length, 6);
    const start = resolveSceneAtAudioTime(0);
    assert.equal(start.sceneIndex, 0);
    assert.equal(start.sceneId, 'home-overview');
    assert.equal(start.isFinished, false);

    // Mid-way through 3D Body Atlas scene
    const bodySeg = GUIDE_AUDIO_SEGMENTS[4];
    const bodyMid = resolveSceneAtAudioTime(bodySeg.startSec + bodySeg.durationSec * 0.5);
    assert.equal(bodyMid.sceneIndex, 4);
    assert.equal(bodyMid.sceneId, 'body-simulator');
    assert.ok(Math.abs(bodyMid.localProgress - 0.5) < 0.02);

    // End of guide triggers finished popups
    const done = resolveSceneAtAudioTime(GUIDE_AUDIO_TOTAL_SEC);
    assert.equal(done.isFinished, true);
    assert.equal(done.sceneIndex, 5);
    assert.equal(done.globalProgress, 1);
  });
});

describe('Continuous full-page guide timeline and expressive script', () => {
  it('covers all 6 real Antidote full-page chapters in natural user order with expressive voice styles', () => {
    assert.equal(GUIDE_CHAPTERS.length, 6);
    assert.deepEqual(
      GUIDE_CHAPTERS.map((c) => c.id),
      [
        'home-overview',
        'profile-full',
        'scanner-check',
        'scanner-tools',
        'body-simulator',
        'arena-ending',
      ]
    );
    assert.ok(TOTAL_FILM_DURATION_MS >= 70000);
    for (const ch of GUIDE_CHAPTERS) {
      assert.ok(ch.narration.length > 60, `Chapter ${ch.id} should have rich human narration`);
      assert.ok(ch.voiceStyle.length > 25, `Chapter ${ch.id} should have expressive voiceStyle`);
      assert.ok(
        !stripSpeechMarkup(ch.narration).includes('<breath>'),
        'stripSpeechMarkup must strip vocal cues cleanly'
      );
      assert.ok(
        !/airplane mode/i.test(ch.narration),
        'Script must only reference real features available on the site'
      );
    }
  });

  it('every beat targetId exists in the rendered guide stage components (fails if any target is missing)', () => {
    const stagePath = path.resolve(process.cwd(), 'src/components/guide/AnimatedGuideStage.tsx');
    const workbenchPath = path.resolve(
      process.cwd(),
      'src/components/guide/GuideWorkbenchShowcase.tsx'
    );
    const combinedSource =
      fs.readFileSync(stagePath, 'utf8') + '\n' + fs.readFileSync(workbenchPath, 'utf8');

    const missingTargets: string[] = [];
    for (const chapter of GUIDE_CHAPTERS) {
      assert.ok(chapter.beats.length > 0, `Chapter ${chapter.id} must have at least one beat`);
      for (const beat of chapter.beats) {
        assert.ok(
          beat.targetId && beat.targetId.startsWith('guide-target-'),
          `Beat ${chapter.id}/${beat.id} must define a valid guide targetId`
        );
        const literalAttr = `data-guide-target="${beat.targetId}"`;
        const templateAttr = `data-guide-target={\`guide-target-workbench-tab-\${id}\`}`;
        const matchesWorkbenchTab =
          beat.targetId.startsWith('guide-target-workbench-tab-') &&
          combinedSource.includes(templateAttr) &&
          combinedSource.includes(
            `id: '${beat.targetId.replace('guide-target-workbench-tab-', '')}'`
          );

        if (!combinedSource.includes(literalAttr) && !matchesWorkbenchTab) {
          missingTargets.push(`${chapter.id}/${beat.id} -> ${beat.targetId}`);
        }
      }
    }

    assert.deepEqual(
      missingTargets,
      [],
      `Missing guide target(s) in stage markup: ${missingTargets.join(', ')}`
    );
  });

  it('resolveContinuousTimeline and computeFilmProgressFromScene stay consistent across all 6 scenes', () => {
    const start = resolveContinuousTimeline(0);
    assert.equal(start.sceneIndex, 0);
    assert.equal(start.chapter.id, 'home-overview');

    const midScene3 = computeFilmProgressFromScene(3, 0.5);
    const resolved = resolveContinuousTimeline(midScene3);
    assert.equal(resolved.sceneIndex, 3);
    assert.equal(resolved.chapter.id, 'scanner-tools');
    assert.ok(Math.abs(resolved.localProgress - 0.5) < 0.02);

    const end = resolveContinuousTimeline(1);
    assert.equal(end.sceneIndex, GUIDE_CHAPTERS.length - 1);
    assert.equal(end.chapter.id, 'arena-ending');
  });

  it('getActiveBeatAtProgress resolves exact beat across chapter timeline', () => {
    const home = GUIDE_CHAPTERS[0];
    assert.equal(getActiveBeatAtProgress(home, 0).id, 'home-intro');
    assert.equal(getActiveBeatAtProgress(home, 0.5).id, 'home-search');
    assert.equal(getActiveBeatAtProgress(home, 0.9).id, 'home-cards');
    assert.equal(getActiveBeatAtProgress(home, 1.5).id, 'home-cards');
  });

  it('interpolateCursorPosition stays inside 0..100 bounds and detects click/drag states', () => {
    const body = GUIDE_CHAPTERS.find((c) => c.id === 'body-simulator')!;
    for (let t = 0; t <= 1.001; t += 0.05) {
      const pos = interpolateCursorPosition(body.cursorTrack, t);
      assert.ok(pos.x >= 0 && pos.x <= 100, `x out of bounds at t=${t}: ${pos.x}`);
      assert.ok(pos.y >= 0 && pos.y <= 100, `y out of bounds at t=${t}: ${pos.y}`);
    }
    const clickPos = interpolateCursorPosition(body.cursorTrack, 0.17);
    assert.equal(clickPos.isClicking, true);
    const dragPos = interpolateCursorPosition(body.cursorTrack, 0.72);
    assert.equal(dragPos.isDragging, true);
  });

  it('collectCrossedSoundCues and collectCrossedFilmSoundCues trigger cues once moving forward', () => {
    const home = GUIDE_CHAPTERS[0];
    const cues = collectCrossedSoundCues(home.cursorTrack, 0.1, 0.55);
    assert.ok(cues.includes('pageTurn'));
    assert.ok(cues.includes('click'));
    assert.ok(cues.includes('keystroke'));

    assert.deepEqual(collectCrossedSoundCues(home.cursorTrack, 0.55, 0.1), []);

    const fullCues = collectCrossedFilmSoundCues(0, 1);
    assert.ok(fullCues.includes('dangerAlert'));
    assert.ok(fullCues.includes('organZoom'));
    assert.ok(fullCues.includes('shieldBlock'));
    assert.ok(fullCues.includes('safeChime'));
  });

  it('overall progress and chapter wrap helpers calculate cleanly', () => {
    assert.equal(computeOverallProgress(0, 0, 6), 0);
    assert.equal(computeOverallProgress(3, 0, 6), 0.5);
    assert.equal(computeOverallProgress(5, 1, 6), 1);
    assert.equal(getNextChapterIndex(5, 6), 0);
    assert.equal(getPrevChapterIndex(0, 6), 5);
  });
});
