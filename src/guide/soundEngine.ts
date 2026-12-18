import type { GuideSoundCue } from './guideChapters';

/**
 * Procedural Web Audio API Foley Sound Engine for Antidote's Animated Guide.
 * 100% on-device synthesis — zero external audio files, works offline in airplane mode,
 * and safely no-ops in headless/SSR environments without throwing.
 */
class GuideSoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private volume = 0.65;

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {
        // Browser autoplay policy until first user gesture
      });
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
  }

  public getVolume(): number {
    return this.volume;
  }

  public play(cue: GuideSoundCue): void {
    const ctx = this.ensureContext();
    if (!ctx || this.volume <= 0.005) return;

    const now = ctx.currentTime;
    const gainScale = this.volume;

    switch (cue) {
      case 'click':
        this.playMouseClick(ctx, now, gainScale);
        break;
      case 'dragStart':
        this.playDragStart(ctx, now, gainScale);
        break;
      case 'dragTick':
        this.playDragTick(ctx, now, gainScale);
        break;
      case 'dragWhoosh':
        this.playDragWhoosh(ctx, now, gainScale);
        break;
      case 'keystroke':
        this.playKeystroke(ctx, now, gainScale);
        break;
      case 'capsuleDrop':
        this.playCapsuleDrop(ctx, now, gainScale);
        break;
      case 'scanSweep':
        this.playScanSweep(ctx, now, gainScale);
        break;
      case 'stepPing':
        this.playStepPing(ctx, now, gainScale);
        break;
      case 'dangerAlert':
        this.playDangerAlert(ctx, now, gainScale);
        break;
      case 'safeChime':
        this.playSafeChime(ctx, now, gainScale);
        break;
      case 'organZoom':
        this.playOrganZoom(ctx, now, gainScale);
        break;
      case 'shieldBlock':
        this.playShieldBlock(ctx, now, gainScale);
        break;
      case 'pageTurn':
        this.playPageTurn(ctx, now, gainScale);
        break;
    }
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const frameCount = Math.max(1, Math.floor(sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, frameCount, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frameCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /** Crisp polycarbonate mouse click: micro-transient noise + subtle tactile thump */
  private playMouseClick(ctx: AudioContext, now: number, v: number): void {
    // High crisp click snap
    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, 0.022);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2900, now);
    filter.Q.setValueAtTime(1.8, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.32 * v, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.02);

    noise.connect(filter).connect(nGain).connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.022);

    // Subtle switch body pop
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.028);

    const oGain = ctx.createGain();
    oGain.gain.setValueAtTime(0.22 * v, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

    osc.connect(oGain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.032);
  }

  /** Soft mouse grab / press down */
  private playDragStart(ctx: AudioContext, now: number, v: number): void {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.055);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16 * v, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  /** Tactile rubberized slider / mouse-drag detent tick */
  private playDragTick(ctx: AudioContext, now: number, v: number): void {
    const pitchJitter = 0.92 + Math.random() * 0.16;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1150 * pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(420 * pitchJitter, now + 0.022);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14 * v, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.028);
  }

  /** Smooth filtered glide for mouse dragging across 3D objects or timeline */
  private playDragWhoosh(ctx: AudioContext, now: number, v: number): void {
    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, 0.28);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(1450, now + 0.14);
    filter.frequency.exponentialRampToValueAtTime(520, now + 0.27);
    filter.Q.setValueAtTime(2.6, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18 * v, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);

    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.28);
  }

  /** Mechanical soft keyboard keystroke with subtle natural cadence */
  private playKeystroke(ctx: AudioContext, now: number, v: number): void {
    const offsets = [0, 0.075, 0.15];
    offsets.forEach((offset, i) => {
      const t = now + offset;
      const noise = ctx.createBufferSource();
      noise.buffer = this.createNoiseBuffer(ctx, 0.018);

      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(1800 + i * 240, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.17 * v, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.017);

      noise.connect(filter).connect(gain).connect(ctx.destination);
      noise.start(t);
      noise.stop(t + 0.019);

      const body = ctx.createOscillator();
      body.type = 'sine';
      body.frequency.setValueAtTime(460 + i * 35, t);
      body.frequency.exponentialRampToValueAtTime(160, t + 0.02);

      const bGain = ctx.createGain();
      bGain.gain.setValueAtTime(0.12 * v, t);
      bGain.gain.exponentialRampToValueAtTime(0.001, t + 0.022);

      body.connect(bGain).connect(ctx.destination);
      body.start(t);
      body.stop(t + 0.024);
    });
  }

  /** Pill capsule dropping into organizer: crisp hollow two-note clink */
  private playCapsuleDrop(ctx: AudioContext, now: number, v: number): void {
    const notes = [
      { freq: 620, t: 0, dur: 0.09, amp: 0.24 },
      { freq: 930, t: 0.065, dur: 0.14, amp: 0.2 },
    ];
    notes.forEach((n) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.t);
      osc.frequency.exponentialRampToValueAtTime(n.freq * 1.06, now + n.t + n.dur);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now + n.t);
      gain.gain.linearRampToValueAtTime(n.amp * v, now + n.t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.dur);

      osc.connect(gain).connect(ctx.destination);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.dur + 0.01);
    });
  }

  /** Optical on-device OCR laser sweep */
  private playScanSweep(ctx: AudioContext, now: number, v: number): void {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.34);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.48);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14 * v, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.49);

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.5);
  }

  /** Warm step-completed confirmation ping */
  private playStepPing(ctx: AudioContext, now: number, v: number): void {
    const freqs = [523.25, 659.25];
    freqs.forEach((f, idx) => {
      const t = now + idx * 0.06;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.18 * v, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.23);
    });
  }

  /** Clinical warning double-pulse (serious, non-jarring) */
  private playDangerAlert(ctx: AudioContext, now: number, v: number): void {
    [0, 0.14].forEach((offset) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240, t);
      osc.frequency.exponentialRampToValueAtTime(175, t + 0.11);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(680, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.18 * v, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);

      osc.connect(filter).connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.14);
    });
  }

  /** Bright, reassuring major chord for safe swap / offline ready */
  private playSafeChime(ctx: AudioContext, now: number, v: number): void {
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((f, i) => {
      const t = now + i * 0.055;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14 * v, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);

      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  /** 3D organ camera zoom + gentle biological heartbeat lub-dub */
  private playOrganZoom(ctx: AudioContext, now: number, v: number): void {
    this.playDragWhoosh(ctx, now, v * 0.85);

    const beats = [
      { t: 0.12, f: 96, amp: 0.28 },
      { t: 0.28, f: 78, amp: 0.2 },
    ];
    beats.forEach((b) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(b.f, now + b.t);
      osc.frequency.exponentialRampToValueAtTime(42, now + b.t + 0.13);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now + b.t);
      gain.gain.linearRampToValueAtTime(b.amp * v, now + b.t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + b.t + 0.14);

      osc.connect(gain).connect(ctx.destination);
      osc.start(now + b.t);
      osc.stop(now + b.t + 0.15);
    });
  }

  /** Satisfying 3-Layer Shield lock snap */
  private playShieldBlock(ctx: AudioContext, now: number, v: number): void {
    // Low resonant impact
    const low = ctx.createOscillator();
    low.type = 'triangle';
    low.frequency.setValueAtTime(190, now);
    low.frequency.exponentialRampToValueAtTime(68, now + 0.16);

    const lGain = ctx.createGain();
    lGain.gain.setValueAtTime(0.3 * v, now);
    lGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    low.connect(lGain).connect(ctx.destination);
    low.start(now);
    low.stop(now + 0.19);

    // Metallic lock ring
    const hi = ctx.createOscillator();
    hi.type = 'sine';
    hi.frequency.setValueAtTime(880, now + 0.02);
    hi.frequency.exponentialRampToValueAtTime(1320, now + 0.18);

    const hGain = ctx.createGain();
    hGain.gain.setValueAtTime(0.16 * v, now + 0.02);
    hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    hi.connect(hGain).connect(ctx.destination);
    hi.start(now + 0.02);
    hi.stop(now + 0.26);
  }

  /** Crisp paper/chapter turn swoosh */
  private playPageTurn(ctx: AudioContext, now: number, v: number): void {
    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, 0.16);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + 0.14);
    filter.Q.setValueAtTime(1.4, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16 * v, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.16);
  }
}

export const guideSoundEngine = new GuideSoundEngine();

export const SOUND_FX_CATALOG: Array<{
  cue: GuideSoundCue;
  label: string;
  hint: string;
}> = [
  { cue: 'click', label: 'Mouse Click', hint: 'Button press' },
  { cue: 'dragWhoosh', label: 'Mouse Drag', hint: '3D spin & scrub' },
  { cue: 'dragTick', label: 'Slider Tick', hint: '24h timeline' },
  { cue: 'keystroke', label: 'Keystrokes', hint: 'Pill search' },
  { cue: 'capsuleDrop', label: 'Capsule Drop', hint: 'Pill organizer' },
  { cue: 'scanSweep', label: 'OCR Scan', hint: 'Bottle photo' },
  { cue: 'organZoom', label: 'Organ Pulse', hint: '3D Body zoom' },
  { cue: 'dangerAlert', label: 'Danger Alert', hint: 'Clash verdict' },
  { cue: 'shieldBlock', label: 'Shield Block', hint: 'Trick blocked' },
  { cue: 'safeChime', label: 'Safe Chime', hint: 'Swap & offline' },
];
