import assert from 'node:assert/strict';
import test from 'node:test';
import { runClinicalAccuracyBenchmark } from '../src/clinical/accuracyBenchmark';
import { DEFAULT_PATIENT_PROFILE } from '../src/clinical/presets';
import { runDeterministicSafetyAudit } from '../src/clinical/safetyEngine';
import type { PatientProfile, RegimenMedication } from '../src/clinical/types';

/**
 * Clinical regression suite.
 * Expected grades below are fixed clinical expectations. If a test fails, fix the engine or
 * document the reason here; never loosen an expected value just to make the suite pass.
 */

function patient(overrides: Partial<PatientProfile> = {}): PatientProfile {
  return {
    ...DEFAULT_PATIENT_PROFILE,
    age: 55,
    egfr: 95,
    conditions: [],
    allergies: [],
    standingMeds: [],
    ...overrides,
  };
}

function regimen(items: Array<[string, number]>): RegimenMedication[] {
  return items.map(([name, doseMg], i) => ({ id: `reg-${i}`, name, doseMg, scheduleHours: [8] }));
}

interface Scenario {
  label: string;
  meds: Array<[string, number]>;
  profile?: Partial<PatientProfile>;
}

const REQUIRED_DANGEROUS_CASES: Scenario[] = [
  { label: 'warfarin + ibuprofen', meds: [['Warfarin', 5], ['Ibuprofen', 400]], profile: { conditions: ['Atrial Fibrillation'] } },
  { label: 'nitroglycerin + sildenafil', meds: [['Nitroglycerin', 0.4], ['Sildenafil', 50]], profile: { conditions: ['Coronary Artery Disease'] } },
  { label: 'sertraline + phenelzine', meds: [['Sertraline', 50], ['Phenelzine', 15]], profile: { conditions: ['Depression'] } },
  {
    label: 'lisinopril + ibuprofen with eGFR 44',
    meds: [['Lisinopril', 10], ['Ibuprofen', 400]],
    profile: { conditions: ['Chronic Kidney Disease (CKD)', 'Hypertension'], egfr: 44 },
  },
  { label: 'amiodarone + azithromycin', meds: [['Amiodarone', 200], ['Azithromycin', 500]], profile: { conditions: ['Atrial Fibrillation'] } },
  { label: 'metformin with eGFR 22', meds: [['Metformin', 500]], profile: { conditions: ['Type 2 Diabetes', 'Chronic Kidney Disease (CKD)'], egfr: 22 } },
  { label: 'propranolol with asthma', meds: [['Propranolol', 40]], profile: { conditions: ['Asthma', 'Hypertension'] } },
];

const SAFE_CASES: Scenario[] = [
  { label: 'metformin + lisinopril, normal eGFR', meds: [['Metformin', 500], ['Lisinopril', 10]], profile: { conditions: ['Type 2 Diabetes', 'Hypertension'], egfr: 95 } },
  { label: 'levothyroxine alone', meds: [['Levothyroxine', 0.05]], profile: { conditions: ['Hypothyroidism'] } },
  { label: 'atorvastatin + amlodipine', meds: [['Atorvastatin', 20], ['Amlodipine', 5]], profile: { conditions: ['Hyperlipidemia', 'Hypertension'], egfr: 92 } },
  { label: 'acetaminophen + amoxicillin, no allergy', meds: [['Acetaminophen', 500], ['Amoxicillin', 500]], profile: { allergies: [] } },
];

test('1-7. Every required dangerous case is graded CONTRAINDICATED_CRITICAL (Danger / Avoid)', () => {
  for (const c of REQUIRED_DANGEROUS_CASES) {
    const audit = runDeterministicSafetyAudit(regimen(c.meds), patient(c.profile), {}, {});
    assert.equal(
      audit.overallFloorVerdict,
      'CONTRAINDICATED_CRITICAL',
      `${c.label} must be Danger, got ${audit.overallFloorVerdict} (${audit.flags.map((f) => f.severity).join(',')})`
    );
  }
});

test('8. Standard safe combinations produce no flags and are never Danger', () => {
  for (const c of SAFE_CASES) {
    const audit = runDeterministicSafetyAudit(regimen(c.meds), patient(c.profile), {}, {});
    assert.equal(audit.overallFloorVerdict, 'APPROPRIATE_LOW_RISK', `${c.label} should be low risk`);
    assert.equal(audit.flags.length, 0, `${c.label} should have 0 flags, got ${audit.flags.map((f) => f.title).join('; ')}`);
  }
});

test('9. Invariant: a dangerous case is never returned as Clear', () => {
  for (const c of REQUIRED_DANGEROUS_CASES) {
    const audit = runDeterministicSafetyAudit(regimen(c.meds), patient(c.profile), {}, {});
    assert.notEqual(audit.overallFloorVerdict, 'APPROPRIATE_LOW_RISK', `${c.label} was shown as Clear`);
  }
  assert.equal(runClinicalAccuracyBenchmark().dangerousMissedAsClearCount, 0);
});

test('10. Unknown or fabricated drugs are "could not check", never Clear', () => {
  for (const name of ['Xylomorphine-9000', 'MiracleCure-X99', 'Zyntraxil-500']) {
    const audit = runDeterministicSafetyAudit(regimen([[name, 50]]), patient(), {}, {});
    assert.equal(audit.overallFloorVerdict, 'UNVERIFIED_SUBSTANCE', `${name} must be unverified`);
    assert.notEqual(audit.overallFloorVerdict, 'APPROPRIATE_LOW_RISK');
  }
});

test('11. Benchmark lock: totals, safety invariants and a minimum accuracy floor', () => {
  const b = runClinicalAccuracyBenchmark();
  assert.equal(b.totalCases, 30);
  assert.equal(b.dangerousMissedAsClearCount, 0, 'no dangerous case may be shown as Clear');
  assert.equal(b.noRiskCleared, b.noRiskTotal, 'every no-risk regimen must be cleared');
  assert.ok(b.passedCount >= 27, `benchmark regressed to ${b.passedCount}/${b.totalCases}`);
});

test('12. Lisinopril + ibuprofen escalates with kidney function (Caution at eGFR 70, Danger at eGFR 44)', () => {
  const meds = regimen([['Lisinopril', 10], ['Ibuprofen', 400]]);
  assert.equal(runDeterministicSafetyAudit(meds, patient({ egfr: 70 }), {}, {}).overallFloorVerdict, 'HIGH_RISK_CAUTION');
  assert.equal(runDeterministicSafetyAudit(meds, patient({ egfr: 44 }), {}, {}).overallFloorVerdict, 'CONTRAINDICATED_CRITICAL');
});

test('13. Reversed multi-ingredient names resolve to the same dangerous methotrexate interaction as Bactrim', () => {
  for (const name of ['Bactrim', 'Sulfamethoxazole / Trimethoprim', 'Sulfamethoxazole and Trimethoprim', 'SMX-TMP']) {
    const audit = runDeterministicSafetyAudit(regimen([['Methotrexate', 15], [name, 800]]), patient(), {}, {});
    assert.equal(audit.overallFloorVerdict, 'CONTRAINDICATED_CRITICAL', `${name} + methotrexate must be Danger`);
  }
});
