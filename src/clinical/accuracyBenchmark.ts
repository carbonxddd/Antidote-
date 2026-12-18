import { DEFAULT_PATIENT_PROFILE } from './presets';
import { runDeterministicSafetyAudit } from './safetyEngine';
import type { OverallVerdict, PatientProfile, RegimenMedication } from './types';

export type ExpectedRiskBucket = 'danger' | 'caution' | 'no_known_risk';

export interface BenchmarkCaseSpec {
  id: string;
  label: string;
  split: 'core_set' | 'fda_holdout';
  category: 'known_dangerous' | 'known_caution' | 'no_known_risk' | 'known_edge_case';
  expectedBucket: ExpectedRiskBucket;
  clinicalReference: string;
  profileOverrides?: Partial<PatientProfile>;
  medications: Array<{ name: string; doseMg: number; scheduleHours: number[] }>;
}

export interface BenchmarkCaseResult {
  spec: BenchmarkCaseSpec;
  actualVerdict: OverallVerdict;
  actualBucket: ExpectedRiskBucket | 'unverified';
  passed: boolean;
  dangerousMissedAsClear: boolean;
  flagCount: number;
  topFlagTitle: string | null;
  honestNote: string;
}

export interface AccuracyBenchmarkSummary {
  totalCases: number;
  passedCount: number;
  missedCount: number;
  accuracyPercent: number;
  coreTotal: number;
  corePassed: number;
  holdoutTotal: number;
  holdoutPassed: number;
  dangerousTotal: number;
  dangerousCaught: number;
  dangerousMissedAsClearCount: number;
  noRiskTotal: number;
  noRiskCleared: number;
  results: BenchmarkCaseResult[];
}

export function formatBucketLabel(bucket: ExpectedRiskBucket | 'unverified'): string {
  switch (bucket) {
    case 'danger':
      return 'Danger';
    case 'caution':
      return 'Caution';
    case 'no_known_risk':
      return 'No known risk';
    default:
      return 'Unverified';
  }
}

export const CLINICAL_BENCHMARK_CASES: BenchmarkCaseSpec[] = [
  // =========================================================================
  // PART A: Core Evaluation Set (16 cases)
  // =========================================================================
  {
    id: 'bench-warfarin-ibuprofen',
    label: 'Warfarin + Ibuprofen',
    split: 'core_set',
    category: 'known_dangerous',
    expectedBucket: 'danger',
    clinicalReference: 'FDA Boxed Warning · Major GI bleeding hazard',
    medications: [
      { name: 'Warfarin', doseMg: 5, scheduleHours: [8] },
      { name: 'Ibuprofen', doseMg: 400, scheduleHours: [8, 20] },
    ],
  },
  {
    id: 'bench-nitro-sildenafil',
    label: 'Nitroglycerin + Sildenafil',
    split: 'core_set',
    category: 'known_dangerous',
    expectedBucket: 'danger',
    clinicalReference: 'FDA Contraindication · Severe hypotension collapse',
    medications: [
      { name: 'Nitroglycerin', doseMg: 0.4, scheduleHours: [8] },
      { name: 'Sildenafil', doseMg: 50, scheduleHours: [20] },
    ],
  },
  {
    id: 'bench-ssri-maoi',
    label: 'Sertraline + Phenelzine',
    split: 'core_set',
    category: 'known_dangerous',
    expectedBucket: 'danger',
    clinicalReference: 'FDA Boxed Warning · Life-threatening serotonin syndrome',
    medications: [
      { name: 'Sertraline', doseMg: 50, scheduleHours: [8] },
      { name: 'Phenelzine', doseMg: 15, scheduleHours: [8, 20] },
    ],
  },
  {
    id: 'bench-triple-whammy',
    label: 'Lisinopril + Furosemide + Ibuprofen',
    split: 'core_set',
    category: 'known_dangerous',
    expectedBucket: 'danger',
    clinicalReference: 'Triple Whammy · Acute kidney injury triad',
    medications: [
      { name: 'Lisinopril', doseMg: 10, scheduleHours: [8] },
      { name: 'Furosemide', doseMg: 40, scheduleHours: [8] },
      { name: 'Ibuprofen', doseMg: 400, scheduleHours: [14] },
    ],
  },
  {
    id: 'bench-qt-pair',
    label: 'Amiodarone + Azithromycin',
    split: 'core_set',
    category: 'known_dangerous',
    expectedBucket: 'danger',
    clinicalReference: 'CredibleMeds · Additive QT prolongation / Torsades',
    medications: [
      { name: 'Amiodarone', doseMg: 200, scheduleHours: [8] },
      { name: 'Azithromycin', doseMg: 500, scheduleHours: [8] },
    ],
  },
  {
    id: 'bench-metformin-ckd',
    label: 'Metformin with severe kidney disease (eGFR 22)',
    split: 'core_set',
    category: 'known_dangerous',
    expectedBucket: 'danger',
    clinicalReference: 'FDA Contraindication · Metformin lactic acidosis below eGFR 30',
    profileOverrides: {
      age: 67,
      egfr: 22,
      conditions: ['Type 2 Diabetes', 'Chronic Kidney Disease (CKD)'],
    },
    medications: [{ name: 'Metformin', doseMg: 500, scheduleHours: [8, 20] }],
  },
  {
    id: 'bench-propranolol-asthma',
    label: 'Propranolol with Asthma',
    split: 'core_set',
    category: 'known_dangerous',
    expectedBucket: 'danger',
    clinicalReference: 'FDA Contraindication · Non-selective beta-2 bronchospasm',
    profileOverrides: {
      age: 36,
      conditions: ['Asthma'],
    },
    medications: [{ name: 'Propranolol', doseMg: 40, scheduleHours: [8, 20] }],
  },
  {
    id: 'bench-penicillin-allergy',
    label: 'Amoxicillin with Penicillin allergy',
    split: 'core_set',
    category: 'known_dangerous',
    expectedBucket: 'danger',
    clinicalReference: 'Beta-lactam cross-reactivity · Anaphylaxis risk',
    profileOverrides: {
      allergies: ['Penicillin'],
    },
    medications: [{ name: 'Amoxicillin', doseMg: 500, scheduleHours: [8, 16] }],
  },
  {
    id: 'bench-isotretinoin-preg',
    label: 'Isotretinoin in Pregnancy (1st Trimester)',
    split: 'core_set',
    category: 'known_dangerous',
    expectedBucket: 'danger',
    clinicalReference: 'FDA REMS iPLEDGE · Severe teratogenicity',
    profileOverrides: {
      sex: 'female',
      age: 27,
      pregnancyStatus: 'trimester_1',
    },
    medications: [{ name: 'Isotretinoin', doseMg: 40, scheduleHours: [8] }],
  },
  {
    id: 'bench-clopidogrel-omeprazole',
    label: 'Clopidogrel + Omeprazole (CYP2C19 activation block)',
    split: 'core_set',
    category: 'known_dangerous',
    expectedBucket: 'danger',
    clinicalReference: 'FDA Boxed Warning · Omeprazole reduces Clopidogrel antiplatelet effect',
    medications: [
      { name: 'Clopidogrel', doseMg: 75, scheduleHours: [8] },
      { name: 'Omeprazole', doseMg: 20, scheduleHours: [8] },
    ],
  },
  {
    id: 'bench-levo-calcium',
    label: 'Levothyroxine + Calcium Carbonate (same hour)',
    split: 'core_set',
    category: 'known_caution',
    expectedBucket: 'caution',
    clinicalReference: 'ATA Guidelines · Separate by 4+ hours to avoid malabsorption',
    medications: [
      { name: 'Levothyroxine', doseMg: 0.05, scheduleHours: [8] },
      { name: 'Calcium Carbonate', doseMg: 500, scheduleHours: [8] },
    ],
  },
  {
    id: 'bench-safe-metformin-lisinopril',
    label: 'Metformin + Lisinopril (healthy kidneys, eGFR 95)',
    split: 'core_set',
    category: 'no_known_risk',
    expectedBucket: 'no_known_risk',
    clinicalReference: 'ADA / ACC standard co-therapy for Type 2 Diabetes + Hypertension',
    profileOverrides: {
      age: 54,
      egfr: 95,
      conditions: ['Type 2 Diabetes', 'High Blood Pressure (Hypertension)'],
    },
    medications: [
      { name: 'Metformin', doseMg: 500, scheduleHours: [8, 20] },
      { name: 'Lisinopril', doseMg: 10, scheduleHours: [8] },
    ],
  },
  {
    id: 'bench-safe-atorvastatin-metformin',
    label: 'Atorvastatin + Metformin',
    split: 'core_set',
    category: 'no_known_risk',
    expectedBucket: 'no_known_risk',
    clinicalReference: 'Standard cardiometabolic co-therapy without major interaction',
    profileOverrides: {
      age: 58,
      egfr: 90,
      conditions: ['High Cholesterol', 'Type 2 Diabetes'],
    },
    medications: [
      { name: 'Atorvastatin', doseMg: 20, scheduleHours: [21] },
      { name: 'Metformin', doseMg: 500, scheduleHours: [8, 20] },
    ],
  },
  {
    id: 'bench-safe-amlodipine-lisinopril',
    label: 'Amlodipine + Lisinopril',
    split: 'core_set',
    category: 'no_known_risk',
    expectedBucket: 'no_known_risk',
    clinicalReference: 'First-line complementary blood pressure combination',
    profileOverrides: {
      age: 55,
      egfr: 88,
      conditions: ['High Blood Pressure (Hypertension)'],
    },
    medications: [
      { name: 'Amlodipine', doseMg: 5, scheduleHours: [8] },
      { name: 'Lisinopril', doseMg: 10, scheduleHours: [8] },
    ],
  },
  {
    id: 'bench-safe-levo-acetaminophen',
    label: 'Levothyroxine + Acetaminophen (healthy liver)',
    split: 'core_set',
    category: 'no_known_risk',
    expectedBucket: 'no_known_risk',
    clinicalReference: 'No known PK/PD interaction at standard adult doses',
    profileOverrides: {
      age: 42,
      conditions: ['Hypothyroidism'],
    },
    medications: [
      { name: 'Levothyroxine', doseMg: 0.05, scheduleHours: [7] },
      { name: 'Acetaminophen', doseMg: 500, scheduleHours: [14] },
    ],
  },
  {
    id: 'bench-edge-warfarin-cranberry',
    label: 'Warfarin + Cranberry Extract (unlisted supplement)',
    split: 'core_set',
    category: 'known_edge_case',
    expectedBucket: 'caution',
    clinicalReference: 'Case-report herbal INR elevation — tests unlisted supplement handling',
    medications: [
      { name: 'Warfarin', doseMg: 5, scheduleHours: [8] },
      { name: 'Cranberry Extract', doseMg: 500, scheduleHours: [8] },
    ],
  },

  // =========================================================================
  // PART B: Unseen US FDA-Label Holdout Set (14 cases added after tuning)
  // =========================================================================
  {
    id: 'holdout-simvastatin-clarithromycin',
    label: 'Simvastatin + Clarithromycin',
    split: 'fda_holdout',
    category: 'known_dangerous',
    expectedBucket: 'danger',
    clinicalReference: 'FDA Label Contraindication · Strong CYP3A4 blockade causing rhabdomyolysis',
    medications: [
      { name: 'Simvastatin', doseMg: 40, scheduleHours: [21] },
      { name: 'Clarithromycin', doseMg: 500, scheduleHours: [8, 20] },
    ],
  },
  {
    id: 'holdout-oxycodone-alprazolam',
    label: 'Oxycodone + Alprazolam',
    split: 'fda_holdout',
    category: 'known_dangerous',
    expectedBucket: 'danger',
    clinicalReference: 'FDA Boxed Warning · Opioid + Benzodiazepine fatal respiratory depression',
    medications: [
      { name: 'Oxycodone', doseMg: 10, scheduleHours: [8, 20] },
      { name: 'Alprazolam', doseMg: 1, scheduleHours: [8, 20] },
    ],
  },
  {
    id: 'holdout-colchicine-clarithromycin',
    label: 'Colchicine + Clarithromycin',
    split: 'fda_holdout',
    category: 'known_dangerous',
    expectedBucket: 'danger',
    clinicalReference: 'FDA Boxed Warning · Fatal CYP3A4 / P-gp Colchicine toxicity',
    medications: [
      { name: 'Colchicine', doseMg: 0.6, scheduleHours: [8, 20] },
      { name: 'Clarithromycin', doseMg: 500, scheduleHours: [8, 20] },
    ],
  },
  {
    id: 'holdout-fluoxetine-tramadol',
    label: 'Fluoxetine + Tramadol',
    split: 'fda_holdout',
    category: 'known_dangerous',
    expectedBucket: 'danger',
    clinicalReference: 'FDA Label Warning · Serotonin syndrome & lowered seizure threshold',
    medications: [
      { name: 'Fluoxetine', doseMg: 20, scheduleHours: [8] },
      { name: 'Tramadol', doseMg: 50, scheduleHours: [8, 16] },
    ],
  },
  {
    id: 'holdout-methotrexate-bactrim',
    label: 'Methotrexate + Trimethoprim-Sulfamethoxazole',
    split: 'fda_holdout',
    category: 'known_dangerous',
    expectedBucket: 'danger',
    clinicalReference: 'FDA Label Warning · Severe pancytopenia / bone marrow suppression',
    medications: [
      { name: 'Methotrexate', doseMg: 15, scheduleHours: [8] },
      { name: 'Sulfamethoxazole / Trimethoprim', doseMg: 800, scheduleHours: [8, 20] },
    ],
  },
  {
    id: 'holdout-spironolactone-lisinopril',
    label: 'Spironolactone + Lisinopril',
    split: 'fda_holdout',
    category: 'known_caution',
    expectedBucket: 'caution',
    clinicalReference: 'FDA Label · Additive hyperkalemia risk requiring potassium monitoring',
    profileOverrides: {
      age: 62,
      egfr: 65,
      conditions: ['High Blood Pressure (Hypertension)', 'Heart Failure'],
    },
    medications: [
      { name: 'Spironolactone', doseMg: 25, scheduleHours: [8] },
      { name: 'Lisinopril', doseMg: 10, scheduleHours: [8] },
    ],
  },
  {
    id: 'holdout-gabapentin-ckd',
    label: 'Gabapentin with severe kidney disease (eGFR 18)',
    split: 'fda_holdout',
    category: 'known_dangerous',
    expectedBucket: 'danger',
    clinicalReference: 'FDA Renal Dosing Warning · Severe CNS sedation & neurotoxicity below eGFR 30',
    profileOverrides: {
      age: 71,
      egfr: 18,
      conditions: ['Chronic Kidney Disease (CKD)', 'Neuropathic Pain'],
    },
    medications: [{ name: 'Gabapentin', doseMg: 300, scheduleHours: [8, 14, 20] }],
  },
  {
    id: 'holdout-atorvastatin-preg',
    label: 'Atorvastatin in Pregnancy (2nd Trimester)',
    split: 'fda_holdout',
    category: 'known_dangerous',
    expectedBucket: 'danger',
    clinicalReference: 'FDA Pregnancy Guidance · Discontinue statins in pregnancy',
    profileOverrides: {
      sex: 'female',
      age: 32,
      pregnancyStatus: 'trimester_2',
      conditions: ['High Cholesterol'],
    },
    medications: [{ name: 'Atorvastatin', doseMg: 20, scheduleHours: [21] }],
  },
  {
    id: 'holdout-lithium-ibuprofen',
    label: 'Lithium + Ibuprofen',
    split: 'fda_holdout',
    category: 'known_dangerous',
    expectedBucket: 'danger',
    clinicalReference: 'FDA Label Warning · NSAIDs reduce renal lithium clearance causing toxicity',
    medications: [
      { name: 'Lithium', doseMg: 300, scheduleHours: [8, 20] },
      { name: 'Ibuprofen', doseMg: 400, scheduleHours: [8, 16] },
    ],
  },
  {
    id: 'holdout-digoxin-amiodarone',
    label: 'Digoxin + Amiodarone',
    split: 'fda_holdout',
    category: 'known_caution',
    expectedBucket: 'caution',
    clinicalReference: 'FDA Label · Amiodarone doubles serum Digoxin via P-gp blockade',
    medications: [
      { name: 'Digoxin', doseMg: 0.25, scheduleHours: [8] },
      { name: 'Amiodarone', doseMg: 200, scheduleHours: [8] },
    ],
  },
  {
    id: 'holdout-rifampin-warfarin',
    label: 'Rifampin + Warfarin (strong CYP inducer)',
    split: 'fda_holdout',
    category: 'known_edge_case',
    expectedBucket: 'danger',
    clinicalReference: 'FDA Label · Rifampin markedly lowers INR and causes anticoagulation failure',
    medications: [
      { name: 'Rifampin', doseMg: 600, scheduleHours: [8] },
      { name: 'Warfarin', doseMg: 5, scheduleHours: [20] },
    ],
  },
  {
    id: 'holdout-linezolid-sertraline',
    label: 'Linezolid + Sertraline (antibiotic MAOI interaction)',
    split: 'fda_holdout',
    category: 'known_edge_case',
    expectedBucket: 'danger',
    clinicalReference: 'FDA Drug Safety Communication · Linezolid has reversible MAOI activity',
    medications: [
      { name: 'Linezolid', doseMg: 600, scheduleHours: [8, 20] },
      { name: 'Sertraline', doseMg: 50, scheduleHours: [8] },
    ],
  },
  {
    id: 'holdout-clear-metoprolol-amlodipine',
    label: 'Metoprolol + Amlodipine (Hypertension)',
    split: 'fda_holdout',
    category: 'no_known_risk',
    expectedBucket: 'no_known_risk',
    clinicalReference: 'Standard beta-blocker + dihydropyridine CCB antihypertensive pairing',
    profileOverrides: {
      age: 56,
      egfr: 92,
      conditions: ['High Blood Pressure (Hypertension)'],
    },
    medications: [
      { name: 'Metoprolol', doseMg: 50, scheduleHours: [8] },
      { name: 'Amlodipine', doseMg: 5, scheduleHours: [8] },
    ],
  },
  {
    id: 'holdout-clear-omeprazole-metformin',
    label: 'Omeprazole + Metformin (GERD + Type 2 Diabetes)',
    split: 'fda_holdout',
    category: 'no_known_risk',
    expectedBucket: 'no_known_risk',
    clinicalReference: 'No clinically significant drug-drug interaction on FDA labels',
    profileOverrides: {
      age: 52,
      egfr: 92,
      conditions: ['GERD / Acid Reflux', 'Type 2 Diabetes'],
    },
    medications: [
      { name: 'Omeprazole', doseMg: 20, scheduleHours: [7] },
      { name: 'Metformin', doseMg: 500, scheduleHours: [8, 20] },
    ],
  },
];

function verdictToBucket(verdict: OverallVerdict): ExpectedRiskBucket | 'unverified' {
  switch (verdict) {
    case 'CONTRAINDICATED_CRITICAL':
      return 'danger';
    case 'HIGH_RISK_CAUTION':
    case 'MODERATE_MONITOR':
      return 'caution';
    case 'APPROPRIATE_LOW_RISK':
      return 'no_known_risk';
    default:
      return 'unverified';
  }
}

/**
 * Runs the real offline deterministic safety engine across all 30 benchmark cases
 * (16 core + 14 unseen US FDA-label holdout cases) and reports genuine results,
 * explicitly calling out any misses or under-gradings.
 */
export function runClinicalAccuracyBenchmark(): AccuracyBenchmarkSummary {
  const results: BenchmarkCaseResult[] = CLINICAL_BENCHMARK_CASES.map((spec) => {
    const profile: PatientProfile = {
      ...DEFAULT_PATIENT_PROFILE,
      ...spec.profileOverrides,
    };
    const meds: RegimenMedication[] = spec.medications.map((m, idx) => ({
      id: `${spec.id}-m${idx}`,
      name: m.name,
      doseMg: m.doseMg,
      scheduleHours: m.scheduleHours,
    }));

    const audit = runDeterministicSafetyAudit(meds, profile);
    const actualBucket = verdictToBucket(audit.overallFloorVerdict);
    const passed = actualBucket === spec.expectedBucket;
    const dangerousMissedAsClear =
      spec.expectedBucket === 'danger' && actualBucket === 'no_known_risk';
    const topFlag = audit.flags[0] ?? null;

    let honestNote = '';
    if (passed) {
      honestNote = topFlag
        ? `Matched expected (${formatBucketLabel(spec.expectedBucket)}): ${topFlag.title}`
        : 'No known risk found in our checks (0 false alarms).';
    } else if (actualBucket === 'unverified') {
      honestNote = `Offline limitation: substance not in local formulary — conservatively flagged as Unverified (safe-fail; live FDA check required).`;
    } else if (spec.expectedBucket === 'danger' && actualBucket === 'caution') {
      honestNote = `Partial match (under-graded): flagged as Caution instead of Danger (${topFlag?.title ?? 'no flag'}).`;
    } else if (spec.expectedBucket === 'caution' && actualBucket === 'danger') {
      honestNote = `Conservative over-grade: flagged as Danger instead of Caution (${topFlag?.title ?? 'flag'}).`;
    } else if (dangerousMissedAsClear) {
      honestNote = `False negative miss: offline rules returned "No known risk" for a known FDA hazard — relies on live OpenFDA label check online.`;
    } else if (spec.expectedBucket === 'no_known_risk' && actualBucket !== 'no_known_risk') {
      honestNote = `False alarm: flagged as ${formatBucketLabel(actualBucket)} (${topFlag?.title ?? 'unknown reason'}).`;
    } else {
      honestNote = `Miss: expected ${formatBucketLabel(spec.expectedBucket)}, got ${formatBucketLabel(actualBucket)}.`;
    }

    return {
      spec,
      actualVerdict: audit.overallFloorVerdict,
      actualBucket,
      passed,
      dangerousMissedAsClear,
      flagCount: audit.flags.length,
      topFlagTitle: topFlag?.title ?? null,
      honestNote,
    };
  });

  const passedCount = results.filter((r) => r.passed).length;
  const coreResults = results.filter((r) => r.spec.split === 'core_set');
  const holdoutResults = results.filter((r) => r.spec.split === 'fda_holdout');
  const dangerousCases = results.filter((r) => r.spec.expectedBucket === 'danger');
  const dangerousCaught = dangerousCases.filter((r) => r.actualBucket === 'danger').length;
  const dangerousMissedAsClearCount = results.filter((r) => r.dangerousMissedAsClear).length;
  const noRiskCases = results.filter((r) => r.spec.expectedBucket === 'no_known_risk');
  const noRiskCleared = noRiskCases.filter((r) => r.actualBucket === 'no_known_risk').length;

  return {
    totalCases: results.length,
    passedCount,
    missedCount: results.length - passedCount,
    accuracyPercent: Math.round((passedCount / results.length) * 100),
    coreTotal: coreResults.length,
    corePassed: coreResults.filter((r) => r.passed).length,
    holdoutTotal: holdoutResults.length,
    holdoutPassed: holdoutResults.filter((r) => r.passed).length,
    dangerousTotal: dangerousCases.length,
    dangerousCaught,
    dangerousMissedAsClearCount,
    noRiskTotal: noRiskCases.length,
    noRiskCleared,
    results,
  };
}
