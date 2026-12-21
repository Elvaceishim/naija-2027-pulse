/**
 * Fluid physics utilities translated from Apple WWDC 2018 ("Designing Fluid Interfaces")
 * for direct manipulation, velocity handoff, momentum projection, and rubber-banding.
 */

export const SPRING_CRITICALLY_DAMPED = {
  type: "spring" as const,
  bounce: 0,
  duration: 0.36,
};

export const SPRING_SNAPPY = {
  type: "spring" as const,
  bounce: 0,
  duration: 0.28,
};

export const SPRING_SHEET_PROGRAMMATIC = {
  type: "spring" as const,
  bounce: 0,
  duration: 0.36,
};

export const SPRING_SHEET_MOMENTUM = {
  type: "spring" as const,
  bounce: 0.16,
  duration: 0.34,
};

/**
 * Apple's exponential-decay momentum projection (WWDC 2018 sample code).
 * decelerationRate = 0.998 (normal scroll feel) or 0.99 (snappier sheet flick).
 */
export function project(initialVelocityPxPerSec: number, decelerationRate = 0.995): number {
  return ((initialVelocityPxPerSec / 1000) * decelerationRate) / (1 - decelerationRate);
}

/**
 * Soft boundary resistance: the further past the boundary the user drags,
 * the more progressively the surface resists instead of stopping hard.
 */
export function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  if (dimension <= 0) return 0;
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

export interface PointerSample {
  position: number;
  time: number;
}

/**
 * Computes instantaneous pointer velocity (px/s) over a short trailing window
 * so release velocity feels faithful to the final flick trajectory.
 */
export function computeReleaseVelocity(samples: PointerSample[], windowMs = 95): number {
  if (samples.length < 2) return 0;
  const latest = samples[samples.length - 1];
  let earliest = samples[0];

  for (let i = samples.length - 2; i >= 0; i--) {
    if (latest.time - samples[i].time <= windowMs) {
      earliest = samples[i];
    } else {
      break;
    }
  }

  const dtSec = (latest.time - earliest.time) / 1000;
  if (dtSec <= 0.001) return 0;
  return (latest.position - earliest.position) / dtSec;
}
