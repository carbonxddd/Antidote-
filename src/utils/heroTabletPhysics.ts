export interface SpringState {
  value: number;
  velocity: number;
}

/**
 * Second-order damped spring integrator (semi-implicit Euler with sub-stepping for stability).
 * Produces tactile overshoot and organic snap-back when the tablet splits or closes.
 */
export function stepSpring(
  state: SpringState,
  target: number,
  stiffness: number,
  damping: number,
  dt: number
): SpringState {
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  if (clampedDt <= 0) return { ...state };

  const subSteps = clampedDt > 0.02 ? 2 : 1;
  const h = clampedDt / subSteps;
  let value = state.value;
  let velocity = state.velocity;

  for (let i = 0; i < subSteps; i++) {
    const force = (target - value) * stiffness;
    const dampForce = -velocity * damping;
    velocity += (force + dampForce) * h;
    value += velocity * h;
  }

  return { value, velocity };
}

export interface SpinMomentumState {
  rotX: number;
  rotY: number;
  velX: number;
  velY: number;
}

/**
 * Advances drag-spin rotation with smooth exponential angular momentum decay.
 * Clamps vertical pitch so the tablet remains legible while allowing free 360° yaw spin.
 */
export function stepSpinMomentum(
  state: SpinMomentumState,
  dampingRate: number,
  dt: number,
  maxPitch = 1.18
): SpinMomentumState {
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  if (clampedDt <= 0) return { ...state };

  const decay = Math.exp(-dampingRate * clampedDt);
  const velX = Math.abs(state.velX) < 0.0004 ? 0 : state.velX * decay;
  const velY = Math.abs(state.velY) < 0.0004 ? 0 : state.velY * decay;

  let rotX = state.rotX + velX * clampedDt;
  const rotY = state.rotY + velY * clampedDt;

  let nextVelX = velX;
  if (rotX > maxPitch) {
    rotX = maxPitch;
    nextVelX *= -0.25;
  } else if (rotX < -maxPitch) {
    rotX = -maxPitch;
    nextVelX *= -0.25;
  }

  return { rotX, rotY, velX: nextVelX, velY };
}

export interface RepulsionVector {
  dx: number;
  dy: number;
  magnitude: number;
}

/**
 * Computes a smooth inverse-quadratic repulsion push so small pills drift gracefully
 * away from the user's pointer without jittering or snapping.
 */
export function computePointerRepulsion(
  pillX: number,
  pillY: number,
  pointerX: number,
  pointerY: number,
  pointerActive: boolean,
  radius: number,
  strength: number
): RepulsionVector {
  if (!pointerActive || radius <= 0 || strength <= 0) {
    return { dx: 0, dy: 0, magnitude: 0 };
  }

  const vx = pillX - pointerX;
  const vy = pillY - pointerY;
  const distSq = vx * vx + vy * vy;
  if (distSq >= radius * radius) {
    return { dx: 0, dy: 0, magnitude: 0 };
  }

  const dist = Math.sqrt(distSq);
  const falloff = 1 - dist / radius;
  const push = falloff * falloff * strength;

  if (dist < 0.0001) {
    return { dx: push, dy: 0, magnitude: push };
  }

  return {
    dx: (vx / dist) * push,
    dy: (vy / dist) * push,
    magnitude: push,
  };
}

export type TabletSequencePhase = 'closed' | 'opening' | 'open' | 'recalling' | 'closing';

export interface TabletSequenceState {
  phase: TabletSequencePhase;
  /** Target fed to the tablet split spring (1 = open halves, 0 = closed halves) */
  splitTarget: number;
  /** 0 = tiny meds completely hidden inside tablet, 1 = tiny meds flown completely off-screen */
  burstProgress: number;
}

/**
 * Coordinates the click-to-open / click-to-close sequence:
 * - Opening: halves split first; once cracked open, tiny meds pour out from inside and fly off-screen.
 * - Closing: halves STAY OPEN while all tiny meds fly back from outside the screen and enter the tablet;
 *   only AFTER every tiny med is tucked safely inside (burstProgress === 0) do the halves close!
 */
export function stepTabletSequence(
  state: TabletSequenceState,
  requestedOpen: boolean,
  currentSplitValue: number,
  dt: number,
  openRate = 1.28,
  recallRate = 1.42
): TabletSequenceState {
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  let burstProgress = Math.min(1, Math.max(0, state.burstProgress));

  if (requestedOpen) {
    const splitTarget = 1;
    // Wait until the seam cracks open before launching tiny meds outward
    if (currentSplitValue >= 0.34) {
      burstProgress = Math.min(1, burstProgress + openRate * clampedDt);
    }
    const phase: TabletSequencePhase =
      burstProgress >= 0.995 && currentSplitValue >= 0.85 ? 'open' : 'opening';
    return { phase, splitTarget, burstProgress };
  }

  // Closing requested: keep tablet halves OPEN until all tiny meds return inside!
  if (burstProgress > 0.001) {
    burstProgress = Math.max(0, burstProgress - recallRate * clampedDt);
    if (burstProgress > 0.001) {
      return {
        phase: 'recalling',
        splitTarget: 1,
        burstProgress,
      };
    }
  }

  // All tiny meds are safely inside the tablet -> now close the two halves!
  const phase: TabletSequencePhase = currentSplitValue <= 0.04 ? 'closed' : 'closing';
  return {
    phase,
    splitTarget: 0,
    burstProgress: 0,
  };
}

export interface Point3D {
  x: number;
  y: number;
  z: number;
}

/**
 * Guarantees that ambient small pills NEVER intersect or pass through the central 3D tablet.
 * Any position closer than `exclusionRadius` to the tablet center is smoothly projected outside.
 */
export function enforceTabletExclusion(
  x: number,
  y: number,
  z: number,
  tabletCenterY: number,
  exclusionRadius: number
): Point3D {
  const dy = y - tabletCenterY;
  const dist = Math.hypot(x, dy, z);
  if (dist >= exclusionRadius) {
    return { x, y, z };
  }
  if (dist < 0.0001) {
    return { x: exclusionRadius, y: tabletCenterY, z: 0 };
  }
  const scale = exclusionRadius / dist;
  return {
    x: x * scale,
    y: tabletCenterY + dy * scale,
    z: z * scale,
  };
}

export interface RevolvingOrbitParams {
  orbitRadius: number;
  angle: number;
  tiltX: number;
  tiltZ: number;
  tabletCenterY: number;
  repelX: number;
  repelY: number;
  exclusionRadius: number;
}

/**
 * Computes a smooth 3D inclined circular orbit position around the central tablet
 * (passing cleanly in front and behind in Z) and enforces a strict 3D spherical
 * exclusion radius so revolving pills never clip into or pass through the tablet.
 */
export function computeRevolvingOrbitPoint(params: RevolvingOrbitParams): Point3D {
  const {
    orbitRadius,
    angle,
    tiltX,
    tiltZ,
    tabletCenterY,
    repelX,
    repelY,
    exclusionRadius,
  } = params;

  // Base horizontal circle in XZ plane: (R cos a, 0, R sin a)
  const x0 = Math.cos(angle) * orbitRadius;
  const z0 = Math.sin(angle) * orbitRadius;

  // Tilt orbital plane around X axis (lifts front/back gently)
  const cosX = Math.cos(tiltX);
  const sinX = Math.sin(tiltX);
  const y1 = -z0 * sinX;
  const z1 = z0 * cosX;

  // Tilt orbital plane around Z axis (diagonal planetary ring angle)
  const cosZ = Math.cos(tiltZ);
  const sinZ = Math.sin(tiltZ);
  const x2 = x0 * cosZ - y1 * sinZ;
  const y2 = x0 * sinZ + y1 * cosZ;

  return enforceTabletExclusion(
    x2 + repelX,
    tabletCenterY + y2 + repelY,
    z1,
    tabletCenterY,
    exclusionRadius
  );
}
