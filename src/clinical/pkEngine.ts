import type {
  DrugPKProfile,
  HourlyDrugConcentration,
  OrganCollisionEvent,
  OrganId,
  PatientProfile,
  PKSimulationOutput,
  RegimenMedication,
} from './types';

const ALL_ORGANS: OrganId[] = [
  'brain',
  'heart',
  'lungs',
  'stomach',
  'liver',
  'kidneys',
  'blood',
];

/**
 * Computes effective clearance multiplier based on real renal (eGFR) and hepatic status.
 * Uses the standard Rowland-Tozer organ clearance partition model:
 *   CL_eff / CL_norm = f_renal * renalFactor + f_hepatic * hepaticFactor
 */
export function computeClearanceMultiplier(
  pk: DrugPKProfile,
  patient: Pick<PatientProfile, 'egfr' | 'liverStatus'>
): number {
  const clampedEgfr = Math.max(5, Math.min(130, patient.egfr));
  const renalFactor = Math.min(1, clampedEgfr / 90);
  const hepaticFactor =
    patient.liverStatus === 'normal'
      ? 1.0
      : patient.liverStatus === 'mild'
      ? 0.78
      : 0.45;

  const totalFraction = pk.renalClearanceFraction + pk.hepaticClearanceFraction;
  const fRenal = totalFraction > 0 ? pk.renalClearanceFraction / totalFraction : 0.5;
  const fHepatic = totalFraction > 0 ? pk.hepaticClearanceFraction / totalFraction : 0.5;

  return Math.max(0.18, fRenal * renalFactor + fHepatic * hepaticFactor);
}

/**
 * Solves for oral absorption rate constant ka given elimination constant ke and Tmax:
 *   Tmax = ln(ka / ke) / (ka - ke)
 * Uses safeguarded Newton / bisection so ka > ke always holds cleanly.
 */
export function solveAbsorptionRateKa(ke: number, tmaxHours: number): number {
  const safeTmax = Math.max(0.15, tmaxHours);
  let low = ke * 1.05;
  let high = Math.max(ke * 25, 12 / safeTmax);

  const f = (ka: number) => Math.log(ka / ke) / (ka - ke) - safeTmax;
  while (f(high) > 0 && high < 200) {
    high *= 2;
  }

  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2;
    if (f(mid) > 0) {
      low = mid;
    } else {
      high = mid;
    }
  }
  return (low + high) / 2;
}

/**
 * Single-dose Bateman one-compartment oral concentration profile (amount in systemic compartment).
 * Returns normalized ratio relative to standard single-dose healthy Cmax (1.0 = healthy single-dose peak).
 */
export function batemanAmount(
  doseMg: number,
  bioavailability: number,
  ka: number,
  ke: number,
  dtHours: number
): number {
  if (dtHours <= 0) return 0;
  if (Math.abs(ka - ke) < 1e-5) {
    return bioavailability * doseMg * ke * dtHours * Math.exp(-ke * dtHours);
  }
  const value =
    (bioavailability * doseMg * ka) / (ka - ke) *
    (Math.exp(-ke * dtHours) - Math.exp(-ka * dtHours));
  return Math.max(0, value);
}

export function simulateRegimenPK(
  meds: Array<{ med: RegimenMedication; pk: DrugPKProfile }>,
  patient: Pick<PatientProfile, 'egfr' | 'liverStatus' | 'weightKg'>,
  interactingPairs: Array<{ drugs: string[]; organs: OrganId[]; severity: 'critical' | 'major' | 'moderate'; title: string; mechanism: string }>
): PKSimulationOutput {
  const hours: number[] = [];
  for (let h = 0; h <= 24; h += 0.5) {
    hours.push(h);
  }

  const seriesByDrug: Record<string, HourlyDrugConcentration[]> = {};
  const weightFactor = Math.max(0.55, Math.min(1.6, 70 / Math.max(35, patient.weightKg || 70)));

  for (const { med, pk } of meds) {
    const clearanceMult = computeClearanceMultiplier(pk, patient);
    const keHealthy = Math.LN2 / Math.max(0.3, pk.halfLifeHours);
    const ka = solveAbsorptionRateKa(keHealthy, pk.tmaxHours);
    const effectiveHalfLife = pk.halfLifeHours / clearanceMult;
    const keEffective = Math.LN2 / effectiveHalfLife;

    // Healthy single standard-dose Cmax reference (so ratio 1.0 = normal therapeutic peak)
    const refPeakAmount = Math.max(
      1e-6,
      batemanAmount(pk.standardDoseMg, pk.bioavailability, ka, keHealthy, pk.tmaxHours)
    );

    const schedule = med.scheduleHours.length > 0 ? med.scheduleHours : [8];
    // Include 3 prior days of scheduled doses for realistic steady-state superposition on long half-life drugs
    const doseTimes: number[] = [];
    for (let dayOffset = -3; dayOffset <= 0; dayOffset++) {
      for (const sh of schedule) {
        doseTimes.push(dayOffset * 24 + sh);
      }
    }

    const points: HourlyDrugConcentration[] = hours.map((h) => {
      let totalMg = 0;
      for (const dt0 of doseTimes) {
        const elapsed = h - dt0;
        if (elapsed > 0) {
          totalMg += batemanAmount(med.doseMg, pk.bioavailability, ka, keEffective, elapsed);
        }
      }
      // Adjust for steady-state baseline scaling on long-t1/2 drugs (e.g. Warfarin t1/2=40h)
      // so healthy steady-state stays around ~1.0 while renal/hepatic accumulation pushes >1.4!
      let healthySteadyPeak = refPeakAmount;
      if (pk.halfLifeHours > 12) {
        const tau = 24 / Math.max(1, schedule.length);
        const accumHealthy = 1 / Math.max(0.15, 1 - Math.exp(-keHealthy * tau));
        healthySteadyPeak = refPeakAmount * accumHealthy;
      }

      const ratio = Number(((totalMg * weightFactor) / healthySteadyPeak).toFixed(3));
      return {
        hour: h,
        drugName: pk.displayName,
        concentrationRatio: Math.min(3.2, Math.max(0, ratio)),
        mgInBody: Number(totalMg.toFixed(2)),
        effectiveHalfLifeHours: Number(effectiveHalfLife.toFixed(1)),
        clearanceMultiplier: Number(clearanceMult.toFixed(2)),
      };
    });

    seriesByDrug[pk.canonicalName] = points;
  }

  // Compute organ physiological stress & active pathways for each half-hour
  const organStressByHour: PKSimulationOutput['organStressByHour'] = {};
  const collisions: OrganCollisionEvent[] = [];

  for (let idx = 0; idx < hours.length; idx++) {
    const h = hours[idx];
    const organMap = {} as PKSimulationOutput['organStressByHour'][number];
    for (const organ of ALL_ORGANS) {
      organMap[organ] = { therapeuticLoad: 0, stressLoad: 0, activeDrugs: [] };
    }

    for (const { pk } of meds) {
      const point = seriesByDrug[pk.canonicalName]?.[idx];
      if (!point || point.concentrationRatio < 0.06) continue;

      const concIntensity = Math.min(1.5, point.concentrationRatio);
      for (const eff of pk.organEffects) {
        const scaled = Math.min(100, Math.round(eff.baseIntensity * concIntensity * 72));
        organMap[eff.organ].activeDrugs.push({
          drug: pk.displayName,
          action: eff.action,
          pathway: eff.pathway,
          direction: eff.direction,
          intensity: scaled,
        });

        // Renal impairment amplifies kidney stress for renally cleared drugs
        const organImpairmentBoost =
          eff.organ === 'kidneys' && patient.egfr < 45 && pk.renalClearanceFraction > 0.3
            ? 1.45
            : eff.organ === 'liver' && patient.liverStatus === 'moderate_severe' && pk.hepaticClearanceFraction > 0.5
            ? 1.45
            : 1.0;

        if (eff.direction === 'stress' || eff.direction === 'inhibitory') {
          organMap[eff.organ].stressLoad = Math.min(
            100,
            Math.round(organMap[eff.organ].stressLoad + scaled * organImpairmentBoost)
          );
        } else {
          organMap[eff.organ].therapeuticLoad = Math.min(
            100,
            Math.round(organMap[eff.organ].therapeuticLoad + scaled)
          );
        }

        // Supratherapeutic buildup (>1.35x) also registers stress on clearing organs
        if (point.concentrationRatio > 1.35) {
          organMap[eff.organ].stressLoad = Math.min(
            100,
            Math.round(organMap[eff.organ].stressLoad + (point.concentrationRatio - 1.2) * 45)
          );
        }
      }
    }

    // Check declared interacting pairs overlapping at hour h
    for (const pair of interactingPairs) {
      const activeConcs = pair.drugs
        .map((dKey) => seriesByDrug[dKey]?.[idx]?.concentrationRatio ?? 0)
        .filter((r) => r >= 0.25);

      if (activeConcs.length >= 2) {
        const overlapStrength = Math.min(...activeConcs);
        if (overlapStrength >= 0.35) {
          for (const organ of pair.organs) {
            organMap[organ].stressLoad = Math.min(
              100,
              Math.max(organMap[organ].stressLoad, pair.severity === 'critical' ? 94 : 78)
            );
          }
          // Record whole-hour collision events
          if (Number.isInteger(h)) {
            collisions.push({
              hour: h,
              organ: pair.organs[0] ?? 'blood',
              drugs: pair.drugs,
              severity: pair.severity,
              title: pair.title,
              mechanism: pair.mechanism,
            });
          }
        }
      }
    }

    organStressByHour[h] = organMap;
  }

  // Find peak collision hour (highest combined stress)
  let peakCollisionHour: number | null = null;
  let maxStress = 0;
  for (const h of hours) {
    if (!Number.isInteger(h)) continue;
    const organMap = organStressByHour[h];
    const hourMax = Math.max(...ALL_ORGANS.map((o) => organMap[o].stressLoad));
    if (hourMax > maxStress && hourMax >= 65) {
      maxStress = hourMax;
      peakCollisionHour = h;
    }
  }

  return {
    hours,
    seriesByDrug,
    organStressByHour,
    collisions,
    peakCollisionHour,
  };
}
