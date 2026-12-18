import { CURATED_DRUG_DB, inferDrugFamilies, lookupCuratedDrug, normalizeDrugName } from './drugDatabase';
import { runDeterministicSafetyAudit } from './safetyEngine';
import type { ClinicalFlag, OpenFdaSummary, PatientProfile, RegimenMedication } from './types';

/**
 * Lexi-Interact / UpToDate inspired 5-tier interaction risk rating:
 * - X: Avoid combination (critical hazard)
 * - D: Consider therapy modification (major hazard / duplicate therapy)
 * - C: Monitor therapy closely (moderate hazard)
 * - B: No action needed (minor note)
 * - A: No known interaction
 */
export type LexiRiskRating = 'X' | 'D' | 'C' | 'B' | 'A';

export interface PairwiseMatrixCell {
  drugAId: string;
  drugAName: string;
  drugBId: string;
  drugBName: string;
  rating: LexiRiskRating;
  summary: string;
  mechanism: string;
  recommendedAction: string;
  isDuplicateTherapy: boolean;
}

export interface DuplicateTherapyAlert {
  id: string;
  therapeuticClass: string;
  drugs: string[];
  severity: 'critical' | 'major';
  explanation: string;
  recommendedAction: string;
}

export interface FoodLifestyleInteraction {
  id: string;
  trigger:
    | 'Alcohol'
    | 'Grapefruit & Seville Orange'
    | 'Leafy Greens (Vitamin K)'
    | 'Dairy, Calcium & Antacids'
    | 'High-Potassium Foods'
    | 'Caffeine & Energy Drinks'
    | 'Aged Cheese & Tyramine Foods'
    | 'Direct Sunlight / UV';
  severity: 'avoid' | 'limit' | 'space_apart';
  affectedDrugs: string[];
  mechanism: string;
  patientGuidance: string;
}

export interface PolypharmacyBurdenAxis {
  id: 'acb' | 'bleeding' | 'sedation' | 'qt' | 'renal';
  label: string;
  score: number;
  maxScale: number;
  level: 'low' | 'moderate' | 'high';
  contributors: Array<{ drugName: string; points: number; note: string }>;
  clinicalSummary: string;
}

export interface SaferAlternativeSuggestion {
  id: string;
  forDrugId: string;
  forDrugName: string;
  reasonFlagged: string;
  candidateName: string;
  candidateDoseMg: number;
  candidateClass: string;
  whySafer: string;
  beforeCriticalCount: number;
  afterCriticalCount: number;
  beforeTotalFlags: number;
  afterTotalFlags: number;
  verifiedAgainstProfile: boolean;
}

export interface OptimizedScheduleSlot {
  medId: string;
  medName: string;
  doseMg: number;
  recommendedHours: number[];
  periodLabel: string;
  mealRule:
    | 'Empty stomach (30-60m before food)'
    | 'With meals'
    | 'Bedtime'
    | 'Morning (avoid night)'
    | 'Anytime (consistent)'
    | 'Do not combine — ask doctor';
  spacingNote?: string;
  changedFromCurrent: boolean;
  /** Populated when this medication has a Grade X (Avoid) clash and must not be scheduled alongside listed drugs */
  contraindicatedWith?: string[];
}

export interface ClinicalSuiteReport {
  matrixDrugs: Array<{ id: string; name: string; canonicalKey: string | null }>;
  pairwiseCells: PairwiseMatrixCell[];
  duplicateTherapies: DuplicateTherapyAlert[];
  foodLifestyleAlerts: FoodLifestyleInteraction[];
  burdenAxes: PolypharmacyBurdenAxis[];
  totalAcbScore: number;
  saferAlternatives: SaferAlternativeSuggestion[];
  optimizedSchedule: OptimizedScheduleSlot[];
  scheduleConflictsResolved: number;
  overallGrade: 'X' | 'D' | 'C' | 'B' | 'A';
}

// ============================================================================
// 1. VALIDATED ANTICHOLINERGIC COGNITIVE BURDEN (ACB) SCALE (0-3)
//    Grounded in Boustani et al. / Aging Brain Care ACB Scale
// ============================================================================
const ACB_SCORE_MAP: Record<string, { score: 1 | 2 | 3; note: string }> = {
  // Definite strong anticholinergics (ACB = 3)
  diphenhydramine: { score: 3, note: 'Strong CNS anticholinergic (drowsiness, memory impairment, delirium)' },
  hydroxyzine: { score: 3, note: 'Strong H1/muscarinic blocker (confusion, falls in older adults)' },
  promethazine: { score: 3, note: 'Strong anticholinergic & sedative burden' },
  amitriptyline: { score: 3, note: 'Tricyclic antidepressant — high anticholinergic & fall hazard' },
  nortriptyline: { score: 3, note: 'Tricyclic antidepressant — significant muscarinic blockade' },
  doxepin: { score: 3, note: 'High-potency central anticholinergic' },
  paroxetine: { score: 3, note: 'Most anticholinergic SSRI' },
  oxybutynin: { score: 3, note: 'Bladder antimuscarinic crossing blood-brain barrier' },
  tolterodine: { score: 3, note: 'Bladder antimuscarinic — cognitive & dry-mouth burden' },
  solifenacin: { score: 3, note: 'Antimuscarinic agent contributing to cognitive load' },
  olanzapine: { score: 3, note: 'Atypical antipsychotic with high muscarinic affinity' },
  quetiapine: { score: 3, note: 'Strong anticholinergic & sedative load' },
  chlorpromazine: { score: 3, note: 'High anticholinergic potency antipsychotic' },
  scopolamine: { score: 3, note: 'Potent central antimuscarinic' },
  meclizine: { score: 3, note: 'Sedating antihistamine with high ACB score' },
  dicyclomine: { score: 3, note: 'GI antispasmodic with high central anticholinergic risk' },
  hyoscyamine: { score: 3, note: 'GI antispasmodic with high central anticholinergic risk' },

  // Moderate anticholinergics (ACB = 2)
  cyclobenzaprine: { score: 2, note: 'Tricyclic-like muscle relaxant — confusion & fall risk' },
  carbamazepine: { score: 2, note: 'Moderate anticholinergic burden' },
  oxcarbazepine: { score: 2, note: 'Moderate anticholinergic burden' },
  baclofen: { score: 2, note: 'Central muscle relaxant contributing to cognitive/sedation load' },
  amantadine: { score: 2, note: 'Moderate anticholinergic activity' },

  // Possible/mild anticholinergics (ACB = 1)
  alprazolam: { score: 1, note: 'Mild ACB contribution plus additive CNS sedation' },
  lorazepam: { score: 1, note: 'Mild ACB contribution plus additive CNS sedation' },
  diazepam: { score: 1, note: 'Long-acting benzodiazepine — mild ACB + fall hazard' },
  clonazepam: { score: 1, note: 'Mild ACB + CNS sedation load' },
  furosemide: { score: 1, note: 'Mild serum anticholinergic activity (ACB 1)' },
  digoxin: { score: 1, note: 'Mild ACB score (1) + narrow therapeutic index' },
  warfarin: { score: 1, note: 'Mild ACB score (1)' },
  prednisone: { score: 1, note: 'Mild ACB score (1)' },
  metoprolol: { score: 1, note: 'Mild ACB score (1)' },
  atenolol: { score: 1, note: 'Mild ACB score (1)' },
  captopril: { score: 1, note: 'Mild ACB score (1)' },
  chlorthalidone: { score: 1, note: 'Mild ACB score (1)' },
  codeine: { score: 1, note: 'Mild ACB score (1) + opioid sedation' },
  tramadol: { score: 1, note: 'Mild ACB score (1) + serotonin & seizure load' },
  oxycodone: { score: 1, note: 'Mild ACB score (1) + opioid CNS depression' },
  morphine: { score: 1, note: 'Mild ACB score (1) + opioid CNS depression' },
  cetirizine: { score: 1, note: 'Minimal/mild anticholinergic effect (ACB 1 — much safer than Benadryl)' },
  loratadine: { score: 1, note: 'Minimal/mild anticholinergic effect (ACB 1)' },
  ranitidine: { score: 1, note: 'Mild H2-blocker ACB contribution' },
  famotidine: { score: 1, note: 'Low/mild H2-blocker ACB score (1)' },
  venlafaxine: { score: 1, note: 'Mild ACB contribution' },
  bupropion: { score: 1, note: 'Mild ACB contribution' },
  trazodone: { score: 1, note: 'Mild ACB contribution + orthostatic sedation' },
  risperidone: { score: 1, note: 'Mild ACB contribution' },
  haloperidol: { score: 1, note: 'Mild ACB contribution' },
  colchicine: { score: 1, note: 'Mild ACB contribution' },
};

// ============================================================================
// 2. THERAPEUTIC DUPLICATE CLASS DEFINITIONS (Epocrates / Drugs.com / Lexi)
// ============================================================================
interface DuplicateGroupSpec {
  id: string;
  label: string;
  severity: 'critical' | 'major';
  match: (canonical: string | null, families: Set<string>) => boolean;
  explanation: string;
  action: string;
}

const DUPLICATE_GROUPS: DuplicateGroupSpec[] = [
  {
    id: 'dup-nsaid',
    label: 'Duplicate NSAID Pain Relievers',
    severity: 'critical',
    match: (c, f) =>
      f.has('nsaid') ||
      ['ibuprofen', 'naproxen', 'diclofenac', 'celecoxib', 'meloxicam', 'ketorolac', 'indomethacin', 'piroxicam', 'etoricoxib', 'aceclofenac', 'mefenamic_acid'].includes(c || ''),
    explanation: 'Taking two systemic NSAIDs together provides no extra pain relief while multiplying stomach ulcer, GI bleeding, and kidney injury risk.',
    action: 'Use only ONE NSAID at a time (or switch to a non-NSAID option after checking with your pharmacist).',
  },
  {
    id: 'dup-anticoagulant',
    label: 'Duplicate Anticoagulants (Blood Thinners)',
    severity: 'critical',
    match: (c, f) =>
      f.has('anticoagulant') ||
      ['warfarin', 'apixaban', 'rivaroxaban', 'dabigatran', 'edoxaban', 'enoxaparin'].includes(c || ''),
    explanation: 'Stacking two systemic anticoagulants creates an extreme risk of severe internal or brain hemorrhage.',
    action: 'STOP and verify immediately with your prescriber — unless briefly bridging under direct hospital supervision, never combine two anticoagulants.',
  },
  {
    id: 'dup-ssri-snri',
    label: 'Duplicate Serotonergic Antidepressants (SSRI / SNRI)',
    severity: 'critical',
    match: (c, f) =>
      f.has('ssri_snri') ||
      ['sertraline', 'fluoxetine', 'escitalopram', 'citalopram', 'paroxetine', 'fluvoxamine', 'venlafaxine', 'desvenlafaxine', 'duloxetine'].includes(c || ''),
    explanation: 'Combining two SSRIs or SNRIs risks life-threatening Serotonin Syndrome, agitation, rapid heart rate, and hyponatremia.',
    action: 'Confirm with your clinician whether you are actively cross-tapering; never take full doses of two SSRIs/SNRIs together.',
  },
  {
    id: 'dup-statin',
    label: 'Duplicate Statin Cholesterol Drugs',
    severity: 'major',
    match: (c, f) =>
      f.has('statin') ||
      ['atorvastatin', 'rosuvastatin', 'simvastatin', 'pravastatin', 'lovastatin', 'pitavastatin', 'fluvastatin'].includes(c || ''),
    explanation: 'Combining two statins significantly raises the risk of severe muscle breakdown (rhabdomyolysis) and liver enzyme elevation.',
    action: 'Use only one statin per day; ask your doctor which prescription is active.',
  },
  {
    id: 'dup-ppi',
    label: 'Duplicate Proton Pump Inhibitors (Acid Reducers)',
    severity: 'major',
    match: (c, f) =>
      f.has('ppi') ||
      ['omeprazole', 'esomeprazole', 'pantoprazole', 'lansoprazole', 'rabeprazole', 'dexlansoprazole'].includes(c || ''),
    explanation: 'Taking two PPIs duplicates acid suppression and increases long-term magnesium deficiency, B12 depletion, and fracture risk.',
    action: 'Consolidate to a single daily PPI after confirming with your pharmacist.',
  },
  {
    id: 'dup-raas',
    label: 'Duplicate Blood Pressure RAAS Blockers (ACEi / ARB)',
    severity: 'critical',
    match: (c, f) =>
      f.has('ace_inhibitor') ||
      f.has('arb') ||
      ['lisinopril', 'enalapril', 'ramipril', 'perindopril', 'benazepril', 'losartan', 'valsartan', 'telmisartan', 'olmesartan', 'irbesartan', 'candesartan', 'sacubitril_valsartan'].includes(c || ''),
    explanation: 'Dual RAAS blockade causes dangerous potassium spikes (hyperkalemia), blood pressure drops, and acute kidney failure.',
    action: 'Never combine two ACE inhibitors or ARBs; ask your prescriber to confirm which single blood pressure medicine to keep.',
  },
  {
    id: 'dup-opioid',
    label: 'Duplicate Opioid Analgesics',
    severity: 'critical',
    match: (c, f) =>
      f.has('opioid') ||
      ['oxycodone', 'hydrocodone', 'morphine', 'hydromorphone', 'fentanyl', 'tramadol', 'codeine', 'methadone', 'buprenorphine'].includes(c || ''),
    explanation: 'Stacking multiple opioids compounds fatal respiratory depression and overdose risk.',
    action: 'Review immediately with your prescriber and keep emergency naloxone (Narcan) accessible.',
  },
  {
    id: 'dup-benzo',
    label: 'Duplicate Benzodiazepines / Z-Drug Sedatives',
    severity: 'critical',
    match: (c, f) =>
      f.has('benzodiazepine') ||
      ['alprazolam', 'lorazepam', 'diazepam', 'clonazepam', 'temazepam', 'zolpidem', 'eszopiclone'].includes(c || ''),
    explanation: 'Taking multiple GABA sedatives sharply increases falls, memory blackouts, and breathing suppression.',
    action: 'Consult your doctor before combining sedatives; never abruptly stop chronic benzodiazepines without medical tapering.',
  },
  {
    id: 'dup-beta-blocker',
    label: 'Duplicate Beta-Blockers',
    severity: 'major',
    match: (c, f) =>
      f.has('beta_blocker') ||
      ['metoprolol', 'atenolol', 'propranolol', 'carvedilol', 'bisoprolol', 'nebivolol', 'labetalol'].includes(c || ''),
    explanation: 'Two beta-blockers together can cause dangerously slow heart rate (bradycardia), dizziness, and heart block.',
    action: 'Confirm which single beta-blocker you should continue with your physician.',
  },
  {
    id: 'dup-sulfonylurea',
    label: 'Duplicate Sulfonylurea Diabetes Pills',
    severity: 'critical',
    match: (c, f) =>
      f.has('sulfonylurea') || ['glipizide', 'glyburide', 'glimepiride', 'gliclazide'].includes(c || ''),
    explanation: 'Two sulfonylureas cause severe, prolonged low blood sugar (hypoglycemia).',
    action: 'Use only one sulfonylurea and monitor blood glucose closely.',
  },
];

// ============================================================================
// 3. FOOD, ALCOHOL & LIFESTYLE INTERACTION RULES (Drugs.com / Medscape grade)
// ============================================================================
interface FoodRuleSpec {
  id: string;
  trigger: FoodLifestyleInteraction['trigger'];
  severity: FoodLifestyleInteraction['severity'];
  match: (canonical: string | null, families: Set<string>) => boolean;
  mechanism: string;
  guidance: string;
}

const FOOD_LIFESTYLE_RULES: FoodRuleSpec[] = [
  {
    id: 'food-grapefruit-cyp3a4',
    trigger: 'Grapefruit & Seville Orange',
    severity: 'avoid',
    match: (c) =>
      [
        'simvastatin',
        'atorvastatin',
        'lovastatin',
        'amlodipine',
        'nifedipine',
        'diltiazem',
        'verapamil',
        'amiodarone',
        'tacrolimus',
        'cyclosporine',
        'colchicine',
        'buspirone',
        'sildenafil',
        'tadalafil',
        'quetiapine',
        'apixaban',
        'rivaroxaban',
        'nirmatrelvir_ritonavir',
        'ranolazine',
        'fexofenadine',
      ].includes(c || ''),
    mechanism: 'Grapefruit irreversibly blocks intestinal CYP3A4 enzymes (or OATP transporters for Fexofenadine), causing unpredictable 2x–5x drug concentration spikes.',
    guidance: 'Avoid fresh grapefruit, grapefruit juice, pomelo, and Seville orange marmalade while taking this medication.',
  },
  {
    id: 'food-alcohol-severe',
    trigger: 'Alcohol',
    severity: 'avoid',
    match: (c, f) =>
      f.has('opioid') ||
      f.has('benzodiazepine') ||
      [
        'metronidazole',
        'tinidazole',
        'warfarin',
        'acetaminophen',
        'ibuprofen',
        'naproxen',
        'diclofenac',
        'aspirin',
        'metformin',
        'zolpidem',
        'gabapentin',
        'pregabalin',
        'cyclobenzaprine',
        'diphenhydramine',
        'hydroxyzine',
        'amitriptyline',
        'duloxetine',
        'methotrexate',
        'isoniazid',
        'insulin_glargine',
        'glipizide',
        'glimepiride',
      ].includes(c || ''),
    mechanism: 'Alcohol compounds CNS/breathing depression, triggers severe disulfiram reactions (Metronidazole), increases GI ulcer bleeding (NSAIDs/Warfarin), or stresses liver/lactic acid clearance.',
    guidance: 'Avoid alcoholic beverages completely while on these medications (for Metronidazole, avoid alcohol for 72 hours after the last dose).',
  },
  {
    id: 'food-vitamin-k',
    trigger: 'Leafy Greens (Vitamin K)',
    severity: 'limit',
    match: (c) => c === 'warfarin',
    mechanism: 'Vitamin K directly reverses Warfarin’s blood-thinning effect, causing sudden INR swings and clot or bleed hazards.',
    guidance: 'Keep Vitamin K intake (spinach, kale, broccoli, Brussels sprouts, green tea) steady day-to-day rather than bingeing or abruptly cutting them out.',
  },
  {
    id: 'food-dairy-chelation',
    trigger: 'Dairy, Calcium & Antacids',
    severity: 'space_apart',
    match: (c, f) =>
      f.has('fluoroquinolone') ||
      f.has('tetracycline') ||
      ['levothyroxine', 'ciprofloxacin', 'levofloxacin', 'moxifloxacin', 'doxycycline', 'minocycline', 'alendronate', 'ferrous_sulfate', 'sotalol'].includes(c || ''),
    mechanism: 'Calcium, magnesium, aluminum, and iron cations bind these drugs in the stomach (chelation), cutting absorption by 40%–85%.',
    guidance: 'Separate from milk, yogurt, calcium-fortified juice, multivitamins, and antacids by at least 2 to 4 hours.',
  },
  {
    id: 'food-high-potassium',
    trigger: 'High-Potassium Foods',
    severity: 'limit',
    match: (c, f) =>
      f.has('ace_inhibitor') ||
      f.has('arb') ||
      ['spironolactone', 'eplerenone', 'potassium_chloride', 'trimethoprim_sulfamethoxazole', 'sacubitril_valsartan'].includes(c || ''),
    mechanism: 'These medicines reduce kidney potassium excretion; adding potassium salt substitutes or heavy supplements can trigger dangerous cardiac arrhythmias.',
    guidance: 'Avoid potassium-chloride salt substitutes (like NoSalt/Lite Salt) and ask your doctor before using potassium supplements.',
  },
  {
    id: 'food-tyramine',
    trigger: 'Aged Cheese & Tyramine Foods',
    severity: 'avoid',
    match: (c, f) => f.has('maoi') || ['linezolid', 'phenelzine', 'tranylcypromine', 'selegiline', 'isoniazid'].includes(c || ''),
    mechanism: 'MAO inhibition prevents breakdown of dietary tyramine, which can trigger a sudden hypertensive crisis (blood pressure spike).',
    guidance: 'Avoid aged cheeses, cured meats (salami/pepperoni), tap beer, soy sauce, and fermented foods during treatment.',
  },
  {
    id: 'food-caffeine',
    trigger: 'Caffeine & Energy Drinks',
    severity: 'limit',
    match: (c) =>
      ['ciprofloxacin', 'albuterol', 'methylphenidate', 'amphetamine_dextroamphetamine', 'lisdexamfetamine', 'lithium', 'clozapine', 'tizanidine', 'pseudoephedrine', 'bupropion'].includes(c || ''),
    mechanism: 'Ciprofloxacin and Fluvoxamine block CYP1A2 caffeine breakdown (causing jitters/palpitations), while stimulants + caffeine elevate heart rate and blood pressure; abrupt caffeine changes also shift Lithium levels.',
    guidance: 'Limit coffee, energy drinks, and pre-workout stimulants; keep caffeine intake modest and consistent.',
  },
  {
    id: 'food-sun-uv',
    trigger: 'Direct Sunlight / UV',
    severity: 'limit',
    match: (c, f) =>
      f.has('tetracycline') ||
      f.has('fluoroquinolone') ||
      ['doxycycline', 'amiodarone', 'hydrochlorothiazide', 'isotretinoin', 'methotrexate', 'trimethoprim_sulfamethoxazole', 'naproxen'].includes(c || ''),
    mechanism: 'Drug molecules absorb UV radiation in skin cells, causing rapid severe sunburn or blistering rash (photosensitivity).',
    guidance: 'Wear SPF 30+ broad-spectrum sunscreen, protective clothing, and limit midday direct sun exposure.',
  },
];

// ============================================================================
// 4. THERAPEUTIC ALTERNATIVES CATALOG (for Patient-Verified 1-Click Safe Swaps)
// ============================================================================
interface SwapCandidate {
  canonical: string;
  name: string;
  doseMg: number;
  whySafer: string;
}

const THERAPEUTIC_ALTERNATIVES: Record<string, SwapCandidate[]> = {
  ibuprofen: [
    { canonical: 'acetaminophen', name: 'Acetaminophen', doseMg: 500, whySafer: 'Relieves pain/fever without NSAID stomach bleeding, antiplatelet interference, or kidney-constriction hazard.' },
    { canonical: 'celecoxib', name: 'Celecoxib', doseMg: 100, whySafer: 'COX-2 selective option with lower GI ulcer risk than non-selective Ibuprofen (still check kidney/heart status).' },
  ],
  naproxen: [
    { canonical: 'acetaminophen', name: 'Acetaminophen', doseMg: 500, whySafer: 'Avoids NSAID GI bleed and Triple-Whammy kidney failure risk.' },
  ],
  diclofenac: [
    { canonical: 'acetaminophen', name: 'Acetaminophen', doseMg: 500, whySafer: 'Eliminates systemic NSAID cardiovascular, bleeding, and renal risk.' },
  ],
  aspirin: [
    { canonical: 'acetaminophen', name: 'Acetaminophen', doseMg: 500, whySafer: 'For pain/fever use, avoids additive platelet bleeding risk (never stop cardiac Aspirin without cardiologist approval).' },
  ],
  diphenhydramine: [
    { canonical: 'cetirizine', name: 'Cetirizine', doseMg: 10, whySafer: '2nd-generation non-sedating antihistamine with minimal anticholinergic cognitive burden (ACB 1 vs 3).' },
    { canonical: 'fexofenadine', name: 'Fexofenadine', doseMg: 180, whySafer: 'Zero-sedation antihistamine with ACB 0 — safest allergy option for older adults.' },
    { canonical: 'melatonin', name: 'Melatonin', doseMg: 3, whySafer: 'If used for sleep, avoids Beers Criteria confusion, falls, and urinary retention.' },
  ],
  hydroxyzine: [
    { canonical: 'cetirizine', name: 'Cetirizine', doseMg: 10, whySafer: 'Avoids QT prolongation and high anticholinergic cognitive burden (ACB 3).' },
    { canonical: 'fexofenadine', name: 'Fexofenadine', doseMg: 180, whySafer: 'Non-sedating, no QT risk, and zero anticholinergic load.' },
  ],
  omeprazole: [
    { canonical: 'pantoprazole', name: 'Pantoprazole', doseMg: 40, whySafer: 'Minimal CYP2C19 inhibition — safe alongside Clopidogrel (Plavix) unlike Omeprazole.' },
    { canonical: 'famotidine', name: 'Famotidine', doseMg: 20, whySafer: 'H2 acid blocker without CYP2C19 interaction or long-term PPI nutrient depletion.' },
  ],
  esomeprazole: [
    { canonical: 'pantoprazole', name: 'Pantoprazole', doseMg: 40, whySafer: 'Avoids strong CYP2C19 Clopidogrel activation block.' },
    { canonical: 'famotidine', name: 'Famotidine', doseMg: 20, whySafer: 'Gentle H2 blocker with minimal drug-drug interactions.' },
  ],
  simvastatin: [
    { canonical: 'rosuvastatin', name: 'Rosuvastatin', doseMg: 10, whySafer: 'Not metabolized by CYP3A4 — avoids rhabdomyolysis spikes with Amiodarone, Amlodipine, or Paxlovid.' },
    { canonical: 'pravastatin', name: 'Pravastatin', doseMg: 20, whySafer: 'Non-CYP3A4 hydrophilic statin with minimal drug interactions.' },
  ],
  atorvastatin: [
    { canonical: 'rosuvastatin', name: 'Rosuvastatin', doseMg: 10, whySafer: 'Avoids CYP3A4 inhibition spikes with macrolides, azoles, or Paxlovid.' },
    { canonical: 'pravastatin', name: 'Pravastatin', doseMg: 20, whySafer: 'Minimal CYP450 interaction footprint.' },
  ],
  fluoxetine: [
    { canonical: 'sertraline', name: 'Sertraline', doseMg: 50, whySafer: 'Avoids strong CYP2D6 inhibition (safe with Tamoxifen and shorter washout than Fluoxetine).' },
    { canonical: 'escitalopram', name: 'Escitalopram', doseMg: 10, whySafer: 'Cleaner CYP450 interaction profile (still check QT interval).' },
  ],
  paroxetine: [
    { canonical: 'sertraline', name: 'Sertraline', doseMg: 50, whySafer: 'Eliminates Paroxetine’s high ACB=3 anticholinergic burden and strong CYP2D6 Tamoxifen block.' },
  ],
  amitriptyline: [
    { canonical: 'duloxetine', name: 'Duloxetine', doseMg: 30, whySafer: 'For nerve pain/depression, avoids severe ACB=3 anticholinergic & cardiac toxicity of tricyclics.' },
    { canonical: 'sertraline', name: 'Sertraline', doseMg: 50, whySafer: 'Much safer cardiovascular & cognitive profile than Amitriptyline.' },
  ],
  ciprofloxacin: [
    { canonical: 'nitrofurantoin', name: 'Nitrofurantoin', doseMg: 100, whySafer: 'For uncomplicated UTI (when eGFR >= 30), avoids fluoroquinolone tendon rupture, QT prolongation, and CYP1A2 Tizanidine/Warfarin spikes.' },
    { canonical: 'cephalexin', name: 'Cephalexin', doseMg: 500, whySafer: 'Avoids QT prolongation, tendon toxicity, and chelation issues.' },
  ],
  clarithromycin: [
    { canonical: 'azithromycin', name: 'Azithromycin', doseMg: 250, whySafer: 'Does not potently inhibit CYP3A4 (avoids fatal Colchicine/Statin/DOAC toxicity spikes).' },
    { canonical: 'doxycycline', name: 'Doxycycline', doseMg: 100, whySafer: 'Zero CYP3A4 inhibition and zero QT prolongation risk.' },
  ],
  azithromycin: [
    { canonical: 'doxycycline', name: 'Doxycycline', doseMg: 100, whySafer: 'Avoids QT-prolongation arrhythmia stacking when combined with Amiodarone or other QT drugs.' },
    { canonical: 'amoxicillin', name: 'Amoxicillin', doseMg: 500, whySafer: 'Zero QT-interval effect (safe if no penicillin allergy).' },
  ],
  trimethoprim_sulfamethoxazole: [
    { canonical: 'nitrofurantoin', name: 'Nitrofurantoin', doseMg: 100, whySafer: 'Avoids sulfa allergy, severe Warfarin INR spike, hyperkalemia, and Methotrexate toxicity (when eGFR >= 30).' },
    { canonical: 'cephalexin', name: 'Cephalexin', doseMg: 500, whySafer: 'Non-sulfa option with minimal Warfarin/potassium interaction.' },
  ],
  metformin: [
    { canonical: 'linagliptin', name: 'Linagliptin', doseMg: 5, whySafer: 'Biliary-cleared DPP-4 inhibitor safe even in severe CKD (eGFR < 30) with zero lactic acidosis risk.' },
    { canonical: 'semaglutide', name: 'Semaglutide', doseMg: 0.5, whySafer: 'Cardiorenal-protective GLP-1 therapy with no lactic acidosis accumulation in renal impairment.' },
  ],
  glyburide: [
    { canonical: 'glipizide', name: 'Glipizide', doseMg: 5, whySafer: 'Shorter-acting sulfonylurea without active renal metabolites (safer in older adults & CKD).' },
    { canonical: 'linagliptin', name: 'Linagliptin', doseMg: 5, whySafer: 'Near-zero hypoglycemia risk and safe across all kidney stages.' },
  ],
  zolpidem: [
    { canonical: 'melatonin', name: 'Melatonin', doseMg: 3, whySafer: 'Supports sleep onset without complex sleep behaviors, falls, or opioid respiratory compounding.' },
  ],
  alprazolam: [
    { canonical: 'buspirone', name: 'Buspirone', doseMg: 10, whySafer: 'Non-sedating anxiety treatment without opioid respiratory collapse or dependence risk.' },
  ],
  lorazepam: [
    { canonical: 'buspirone', name: 'Buspirone', doseMg: 10, whySafer: 'Avoids benzodiazepine fall, memory, and breathing-suppression risks.' },
  ],
  tramadol: [
    { canonical: 'acetaminophen', name: 'Acetaminophen', doseMg: 500, whySafer: 'Avoids serotonin syndrome with SSRIs/SNRIs, seizure threshold lowering, and opioid sedation.' },
  ],
  amoxicillin: [
    { canonical: 'azithromycin', name: 'Azithromycin', doseMg: 250, whySafer: 'Beta-lactam-free macrolide option safe for patients with documented Penicillin allergy.' },
    { canonical: 'doxycycline', name: 'Doxycycline', doseMg: 100, whySafer: 'Penicillin-free broad-spectrum alternative.' },
  ],
  lisinopril: [
    { canonical: 'amlodipine', name: 'Amlodipine', doseMg: 5, whySafer: 'Avoids dual RAAS blockade, hyperkalemia, and ACEi teratogenicity/angioedema.' },
    { canonical: 'labetalol', name: 'Labetalol', doseMg: 100, whySafer: 'First-line pregnancy-safe antihypertensive when ACEi/ARBs are contraindicated.' },
  ],
  losartan: [
    { canonical: 'amlodipine', name: 'Amlodipine', doseMg: 5, whySafer: 'Avoids ARB pregnancy toxicity and dual RAAS potassium/kidney injury.' },
    { canonical: 'labetalol', name: 'Labetalol', doseMg: 100, whySafer: 'Preferred pregnancy-safe blood pressure option.' },
  ],
  ginkgo_biloba: [
    { canonical: 'vitamin_d3', name: 'Vitamin D3', doseMg: 0.05, whySafer: 'Removes herbal antiplatelet bleeding interference with Warfarin/DOACs.' },
  ],
  st_johns_wort: [
    { canonical: 'sertraline', name: 'Sertraline', doseMg: 50, whySafer: 'Eliminates St. John’s Wort’s potent CYP3A4/P-gp enzyme induction that cancels lifesaving prescriptions.' },
  ],
  cyclobenzaprine: [
    { canonical: 'acetaminophen', name: 'Acetaminophen', doseMg: 500, whySafer: 'Relieves musculoskeletal discomfort without ACB=2 anticholinergic sedation or serotonin risk.' },
  ],
};

// ============================================================================
// 5. SMART SCHEDULE TIMING METADATA (Conflict-Free Daily Optimizer)
// ============================================================================
const EMPTY_STOMACH_MORNING = new Set([
  'levothyroxine',
  'alendronate',
  'omeprazole',
  'esomeprazole',
  'pantoprazole',
  'lansoprazole',
  'rabeprazole',
  'sucralfate',
]);

const CHELATION_VICTIMS = new Set([
  'levothyroxine',
  'ciprofloxacin',
  'levofloxacin',
  'moxifloxacin',
  'doxycycline',
  'minocycline',
  'alendronate',
]);

const CHELATION_BINDERS = new Set([
  'calcium_carbonate',
  'ferrous_sulfate',
  'magnesium_oxide',
  'sucralfate',
  'antacid',
]);

const WITH_MEAL_DRUGS = new Set([
  'ibuprofen',
  'naproxen',
  'diclofenac',
  'celecoxib',
  'meloxicam',
  'aspirin',
  'metformin',
  'prednisone',
  'doxycycline',
  'amoxicillin_clavulanate',
  'rivaroxaban',
  'nitrofurantoin',
  'spironolactone',
  'vitamin_d3',
  'omega_3',
]);

const MORNING_ALERTING_OR_DIURETIC = new Set([
  'furosemide',
  'hydrochlorothiazide',
  'chlorthalidone',
  'torsemide',
  'bumetanide',
  'metolazone',
  'prednisone',
  'methylphenidate',
  'amphetamine_dextroamphetamine',
  'lisdexamfetamine',
  'bupropion',
  'fluoxetine',
]);

const BEDTIME_SEDATING_OR_EVENING = new Set([
  'simvastatin',
  'lovastatin',
  'pravastatin',
  'zolpidem',
  'melatonin',
  'trazodone',
  'amitriptyline',
  'nortriptyline',
  'mirtazapine',
  'quetiapine',
  'diphenhydramine',
  'hydroxyzine',
  'cetirizine',
  'cyclobenzaprine',
  'tizanidine',
  'tamsulosin',
  'montelukast',
]);

function ratingWeight(r: LexiRiskRating): number {
  switch (r) {
    case 'X': return 4;
    case 'D': return 3;
    case 'C': return 2;
    case 'B': return 1;
    default: return 0;
  }
}

function flagSeverityToLexi(sev: ClinicalFlag['severity']): LexiRiskRating {
  if (sev === 'critical') return 'X';
  if (sev === 'major' || sev === 'unverified') return 'D';
  if (sev === 'moderate') return 'C';
  return 'B';
}

function formatHour(h: number): string {
  const whole = Math.floor(h);
  const mins = Math.round((h - whole) * 60);
  const period = whole >= 12 ? 'PM' : 'AM';
  const hr12 = whole % 12 === 0 ? 12 : whole % 12;
  return mins > 0 ? `${hr12}:${String(mins).padStart(2, '0')} ${period}` : `${hr12}:00 ${period}`;
}

/**
 * Runs the upgraded, 100% offline-capable Antidote Clinical Intelligence Suite:
 * - Lexi-Interact A/B/C/D/X Pairwise Interaction Matrix
 * - Therapeutic Duplicate Screening
 * - Drug-Food, Alcohol & Lifestyle Screening
 * - Multi-Axis Cumulative Polypharmacy Burden (ACB Cognitive, Bleeding, Sedation, QT, Renal)
 * - Patient-Verified Safer Alternative Finder (filtered against the user's real profile)
 * - Conflict-Free Daily Schedule Optimizer
 */
export function buildClinicalSuiteReport(
  medications: RegimenMedication[],
  patient: PatientProfile,
  openFdaByName: Record<string, OpenFdaSummary> = {}
): ClinicalSuiteReport {
  // Resolve every medication once
  const resolved = medications.map((med) => {
    const profile = lookupCuratedDrug(med.name);
    const canonical = profile?.canonicalName ?? normalizeDrugName(med.name);
    const fda = openFdaByName[med.name];
    const families = inferDrugFamilies(med.name, fda?.pharmClass);
    return {
      med,
      canonical: profile ? profile.canonicalName : canonical || null,
      profile,
      families,
      displayName: profile?.displayName ?? med.name,
    };
  });

  // Run deterministic audit across the whole regimen
  const fullAudit = runDeterministicSafetyAudit(medications, patient, {}, openFdaByName);

  // 1. Therapeutic Duplicate Therapy Screening
  const duplicateTherapies: DuplicateTherapyAlert[] = [];
  for (const group of DUPLICATE_GROUPS) {
    const matched = resolved.filter((r) => group.match(r.canonical, r.families));
    // Distinct entries (even same drug added twice is duplicate therapy!)
    if (matched.length >= 2) {
      duplicateTherapies.push({
        id: group.id,
        therapeuticClass: group.label,
        drugs: matched.map((m) => m.med.name),
        severity: group.severity,
        explanation: group.explanation,
        recommendedAction: group.action,
      });
    }
  }

  // 2. Pairwise Lexi-Interact A/B/C/D/X Matrix
  const pairwiseCells: PairwiseMatrixCell[] = [];
  for (let i = 0; i < resolved.length; i++) {
    for (let j = i + 1; j < resolved.length; j++) {
      const a = resolved[i];
      const b = resolved[j];

      // Check flags that involve BOTH drug A and drug B
      const matchingFlags = fullAudit.flags.filter((f) => {
        if (f.involvedDrugs.length < 2) return false;
        const lowerInv = f.involvedDrugs.map((d) => d.toLowerCase());
        const matchA =
          lowerInv.includes(a.med.name.toLowerCase()) ||
          lowerInv.includes(a.displayName.toLowerCase()) ||
          (a.canonical !== null && lowerInv.some((x) => x.includes(a.canonical!.replace(/_/g, ' '))));
        const matchB =
          lowerInv.includes(b.med.name.toLowerCase()) ||
          lowerInv.includes(b.displayName.toLowerCase()) ||
          (b.canonical !== null && lowerInv.some((x) => x.includes(b.canonical!.replace(/_/g, ' '))));
        return matchA && matchB;
      });

      // Check duplicate therapy between A and B
      const dupMatch = duplicateTherapies.find(
        (d) =>
          d.drugs.includes(a.med.name) &&
          d.drugs.includes(b.med.name) &&
          (a.med.id !== b.med.id)
      );

      let rating: LexiRiskRating = 'A';
      let summary = 'No known direct interaction';
      let mechanism = 'No clinically significant pharmacokinetic or pharmacodynamic clash detected between this pair.';
      let recommendedAction = 'May be taken together per normal dosing directions.';

      if (matchingFlags.length > 0) {
        const sorted = [...matchingFlags].sort(
          (x, y) => ratingWeight(flagSeverityToLexi(y.severity)) - ratingWeight(flagSeverityToLexi(x.severity))
        );
        const top = sorted[0];
        rating = flagSeverityToLexi(top.severity);
        summary = top.title;
        mechanism = top.mechanism;
        recommendedAction = top.recommendedAction;
      }

      if (dupMatch) {
        const dupRating: LexiRiskRating = dupMatch.severity === 'critical' ? 'X' : 'D';
        if (ratingWeight(dupRating) >= ratingWeight(rating)) {
          rating = dupRating;
          summary = dupMatch.therapeuticClass;
          mechanism = dupMatch.explanation;
          recommendedAction = dupMatch.recommendedAction;
        }
      }

      pairwiseCells.push({
        drugAId: a.med.id,
        drugAName: a.med.name,
        drugBId: b.med.id,
        drugBName: b.med.name,
        rating,
        summary,
        mechanism,
        recommendedAction,
        isDuplicateTherapy: Boolean(dupMatch),
      });
    }
  }

  // 3. Drug-Food, Alcohol & Lifestyle Screening
  const foodLifestyleAlerts: FoodLifestyleInteraction[] = [];
  for (const rule of FOOD_LIFESTYLE_RULES) {
    const hits = resolved.filter((r) => rule.match(r.canonical, r.families));
    if (hits.length > 0) {
      foodLifestyleAlerts.push({
        id: rule.id,
        trigger: rule.trigger,
        severity: rule.severity,
        affectedDrugs: Array.from(new Set(hits.map((h) => h.med.name))),
        mechanism: rule.mechanism,
        patientGuidance: rule.guidance,
      });
    }
  }
  foodLifestyleAlerts.sort((a, b) => {
    const order = { avoid: 0, space_apart: 1, limit: 2 };
    return order[a.severity] - order[b.severity];
  });

  // 4. Multi-Axis Cumulative Polypharmacy Burden Engine
  const acbContributors: Array<{ drugName: string; points: number; note: string }> = [];
  const bleedContributors: Array<{ drugName: string; points: number; note: string }> = [];
  const sedContributors: Array<{ drugName: string; points: number; note: string }> = [];
  const qtContributors: Array<{ drugName: string; points: number; note: string }> = [];
  const renalContributors: Array<{ drugName: string; points: number; note: string }> = [];

  for (const r of resolved) {
    const c = r.canonical || '';
    const acb = ACB_SCORE_MAP[c];
    if (acb) {
      acbContributors.push({ drugName: r.med.name, points: acb.score, note: acb.note });
    }

    // Bleeding load
    if (r.families.has('anticoagulant') || ['warfarin', 'apixaban', 'rivaroxaban', 'dabigatran', 'enoxaparin'].includes(c)) {
      bleedContributors.push({ drugName: r.med.name, points: 3, note: 'Systemic anticoagulant — high baseline bleeding risk' });
    } else if (['clopidogrel', 'prasugrel', 'ticagrelor', 'aspirin'].includes(c)) {
      bleedContributors.push({ drugName: r.med.name, points: 2, note: 'Antiplatelet agent — prolongs clotting time' });
    } else if (r.families.has('nsaid') || ['ibuprofen', 'naproxen', 'diclofenac', 'ketorolac', 'meloxicam', 'celecoxib'].includes(c)) {
      bleedContributors.push({ drugName: r.med.name, points: 2, note: 'NSAID — gastric mucosal irritation & platelet inhibition' });
    } else if (['ginkgo_biloba', 'garlic_supplement', 'omega_3', 'sertraline', 'fluoxetine', 'escitalopram', 'paroxetine', 'venlafaxine', 'duloxetine', 'prednisone'].includes(c)) {
      bleedContributors.push({ drugName: r.med.name, points: 1, note: 'Additive platelet/GI bleeding contributor' });
    }

    // Sedation / CNS Depression load
    if (r.families.has('opioid') || r.families.has('benzodiazepine') || ['zolpidem', 'oxycodone', 'hydrocodone', 'morphine', 'alprazolam', 'lorazepam', 'diazepam', 'clonazepam'].includes(c)) {
      sedContributors.push({ drugName: r.med.name, points: 3, note: 'Major CNS/respiratory depressant' });
    } else if (['gabapentin', 'pregabalin', 'diphenhydramine', 'hydroxyzine', 'quetiapine', 'olanzapine', 'amitriptyline', 'trazodone', 'cyclobenzaprine', 'tizanidine', 'baclofen', 'promethazine'].includes(c)) {
      sedContributors.push({ drugName: r.med.name, points: 2, note: 'Significant drowsiness & fall-risk agent' });
    } else if (['tramadol', 'mirtazapine', 'melatonin', 'cetirizine'].includes(c)) {
      sedContributors.push({ drugName: r.med.name, points: 1, note: 'Mild sedative effect' });
    }

    // QT Prolongation load
    if (['amiodarone', 'sotalol', 'dofetilide', 'haloperidol', 'methadone', 'domperidone', 'moxifloxacin', 'clarithromycin', 'erythromycin', 'citalopram', 'escitalopram', 'azithromycin', 'ondansetron', 'fluconazole', 'hydroxychloroquine', 'hydroxyzine', 'ciprofloxacin', 'levofloxacin', 'quetiapine', 'ranolazine'].includes(c) || r.families.has('qt_prolonging')) {
      const highQt = ['amiodarone', 'sotalol', 'dofetilide', 'methadone', 'haloperidol', 'domperidone', 'moxifloxacin'].includes(c);
      qtContributors.push({
        drugName: r.med.name,
        points: highQt ? 3 : 2,
        note: highQt ? 'High-risk Torsades de Pointes QT prolonger' : 'Known/conditional QT-interval prolonger',
      });
    }

    // Renal / Nephrotoxic load
    if (r.families.has('nsaid') || ['ibuprofen', 'naproxen', 'diclofenac', 'ketorolac', 'meloxicam', 'vancomycin', 'gentamicin', 'lithium', 'methotrexate', 'tacrolimus', 'cyclosporine', 'acyclovir'].includes(c)) {
      renalContributors.push({
        drugName: r.med.name,
        points: patient.egfr < 60 ? 3 : 2,
        note: patient.egfr < 60 ? `Nephrotoxic load amplified by reduced kidney function (eGFR ${patient.egfr})` : 'Direct renal perfusion/tubular load',
      });
    } else if (r.profile && r.profile.renalClearanceFraction >= 0.7 && patient.egfr < 60) {
      renalContributors.push({
        drugName: r.med.name,
        points: patient.egfr < 30 ? 3 : 1,
        note: `Heavily kidney-cleared (${Math.round(r.profile.renalClearanceFraction * 100)}%) — accumulates at eGFR ${patient.egfr}`,
      });
    }
  }

  const totalAcbScore = acbContributors.reduce((sum, x) => sum + x.points, 0);
  const totalBleed = bleedContributors.reduce((sum, x) => sum + x.points, 0);
  const totalSed = sedContributors.reduce((sum, x) => sum + x.points, 0);
  const totalQt = qtContributors.reduce((sum, x) => sum + x.points, 0);
  const totalRenal = renalContributors.reduce((sum, x) => sum + x.points, 0);

  const burdenAxes: PolypharmacyBurdenAxis[] = [
    {
      id: 'acb',
      label: 'Anticholinergic Cognitive Burden (ACB)',
      score: totalAcbScore,
      maxScale: 6,
      level: totalAcbScore >= 3 ? 'high' : totalAcbScore >= 1 ? 'moderate' : 'low',
      contributors: acbContributors,
      clinicalSummary:
        totalAcbScore >= 3
          ? `ACB score ${totalAcbScore} (>= 3 threshold) — clinically linked to memory decline, confusion, dry mouth, and fall risk${patient.age >= 65 ? ' (elevated priority at age ' + patient.age + ')' : ''}.`
          : totalAcbScore >= 1
          ? `Mild anticholinergic burden (${totalAcbScore}). Keep total score below 3.`
          : 'Zero anticholinergic cognitive load detected.',
    },
    {
      id: 'bleeding',
      label: 'Cumulative Bleeding Burden',
      score: totalBleed,
      maxScale: 6,
      level: totalBleed >= 4 ? 'high' : totalBleed >= 2 ? 'moderate' : 'low',
      contributors: bleedContributors,
      clinicalSummary:
        totalBleed >= 4
          ? 'Multiple blood-thinning or GI-irritating agents stacked together — high internal/stomach bleed hazard.'
          : totalBleed >= 2
          ? 'Moderate bleeding sensitivity — avoid adding OTC NSAIDs or blood-thinning herbals.'
          : 'Low baseline medication bleeding load.',
    },
    {
      id: 'sedation',
      label: 'CNS Sedation & Fall Load',
      score: totalSed,
      maxScale: 6,
      level: totalSed >= 4 ? 'high' : totalSed >= 2 ? 'moderate' : 'low',
      contributors: sedContributors,
      clinicalSummary:
        totalSed >= 4
          ? 'Heavy cumulative sedation — elevated danger of falls, slowed breathing, and impaired driving.'
          : totalSed >= 2
          ? 'Noticeable drowsiness load — avoid alcohol and take sedating doses at bedtime.'
          : 'Minimal sedative burden.',
    },
    {
      id: 'qt',
      label: 'Cardiac QT Rhythm Load',
      score: totalQt,
      maxScale: 6,
      level: totalQt >= 4 ? 'high' : totalQt >= 2 ? 'moderate' : 'low',
      contributors: qtContributors,
      clinicalSummary:
        totalQt >= 4
          ? 'Stacked QT-prolonging drugs — elevated risk of dangerous Torsades de Pointes arrhythmia; check ECG & potassium/magnesium.'
          : totalQt >= 2
          ? 'Single QT-active medication — monitor if adding antibiotics or anti-nausea drugs.'
          : 'No QT-prolonging drug stacking detected.',
    },
    {
      id: 'renal',
      label: `Kidney Stress Load (eGFR ${patient.egfr})`,
      score: totalRenal,
      maxScale: 6,
      level: totalRenal >= 3 ? 'high' : totalRenal >= 1 ? 'moderate' : 'low',
      contributors: renalContributors,
      clinicalSummary:
        totalRenal >= 3
          ? 'High kidney stress or renal accumulation risk for this patient’s eGFR.'
          : totalRenal >= 1
          ? 'Moderate renal workload — stay hydrated and monitor creatinine periodically.'
          : 'Low kidney strain for current eGFR.',
    },
  ];

  // Shared set of avoidable OTC / secondary culprits for both safer-alternative ranking and schedule holds
  const AVOIDABLE_SECONDARY_KEYS = new Set([
    'ibuprofen',
    'naproxen',
    'diclofenac',
    'ketorolac',
    'meloxicam',
    'celecoxib',
    'aspirin',
    'ginkgo_biloba',
    'st_johns_wort',
    'garlic_supplement',
    'diphenhydramine',
    'dextromethorphan',
  ]);

  // 5. Patient-Verified Safer Alternative Recommender (1-Click Swap)
  const saferAlternatives: SaferAlternativeSuggestion[] = [];
  const beforeCriticalCount = fullAudit.flags.filter((f) => f.severity === 'critical').length;
  const beforeTotalFlags = fullAudit.flags.length;

  // Track drugs directly involved in at least one critical alert so we do not suggest
  // swapping an innocent standing prescription solely because it also clashes with a critical OTC culprit
  const criticallyFlaggedDrugNames = new Set<string>();
  for (const f of fullAudit.flags) {
    if (f.severity === 'critical') {
      for (const d of f.involvedDrugs) {
        criticallyFlaggedDrugNames.add(d.toLowerCase());
      }
    }
  }

  for (const r of resolved) {
    if (!r.canonical) continue;
    const candidates = THERAPEUTIC_ALTERNATIVES[r.canonical];
    if (!candidates || candidates.length === 0) continue;

    // Only suggest alternatives for drugs that are actually flagged, high-ACB (>=2), or duplicate therapy
    const relatedFlags = fullAudit.flags.filter((f) =>
      f.involvedDrugs.some(
        (d) =>
          d.toLowerCase() === r.med.name.toLowerCase() ||
          d.toLowerCase() === r.displayName.toLowerCase()
      )
    );
    const acbPoints = ACB_SCORE_MAP[r.canonical]?.score ?? 0;
    const isHighAcbSenior = acbPoints >= 2 && patient.age >= 60;
    const isDuplicate = duplicateTherapies.some((d) => d.drugs.includes(r.med.name));

    if (relatedFlags.length === 0 && !isHighAcbSenior && !isDuplicate) continue;

    const rIsAvoidableSecondary = AVOIDABLE_SECONDARY_KEYS.has(r.canonical);
    const rHasOwnCritical = relatedFlags.some((f) => f.severity === 'critical');
    const rOnlyClashesWithSwappableCriticalCulprit =
      !rIsAvoidableSecondary &&
      !isHighAcbSenior &&
      !isDuplicate &&
      relatedFlags.length > 0 &&
      relatedFlags.every((f) =>
        f.involvedDrugs.some((d) => {
          const dLower = d.toLowerCase();
          if (dLower === r.med.name.toLowerCase() || dLower === r.displayName.toLowerCase()) {
            return false;
          }
          if (!criticallyFlaggedDrugNames.has(dLower)) return false;
          const partner = resolved.find(
            (other) =>
              other.med.name.toLowerCase() === dLower ||
              other.displayName.toLowerCase() === dLower
          );
          if (!partner?.canonical || (THERAPEUTIC_ALTERNATIVES[partner.canonical]?.length ?? 0) === 0) {
            return false;
          }
          return !rHasOwnCritical || AVOIDABLE_SECONDARY_KEYS.has(partner.canonical);
        })
      );

    // Skip suggesting a bystander prescription swap (e.g. changing Lisinopril) when replacing the
    // swappable critically-flagged culprit (e.g. OTC Ibuprofen → Acetaminophen) already resolves the clash
    if (rOnlyClashesWithSwappableCriticalCulprit) continue;

    // Test every candidate replacement against the REAL patient profile & remaining regimen!
    let bestCandidate: SaferAlternativeSuggestion | null = null;
    for (const cand of candidates) {
      // Skip if candidate is already in the patient's active regimen
      const alreadyTaking = resolved.some((other) => other.canonical === cand.canonical && other.med.id !== r.med.id);
      if (alreadyTaking) continue;

      const simulatedRegimen: RegimenMedication[] = medications.map((m) =>
        m.id === r.med.id
          ? { ...m, name: cand.name, doseMg: cand.doseMg }
          : m
      );
      const simAudit = runDeterministicSafetyAudit(simulatedRegimen, patient, {}, openFdaByName);
      const afterCriticalCount = simAudit.flags.filter((f) => f.severity === 'critical').length;
      const afterTotalFlags = simAudit.flags.length;

      // Check if candidate itself triggers a critical flag (allergy, pregnancy, liver, renal, severe DDI)
      const candHasCritical = simAudit.flags.some(
        (f) =>
          f.severity === 'critical' &&
          f.involvedDrugs.some((d) => d.toLowerCase().includes(cand.name.toLowerCase()))
      );
      if (candHasCritical) continue;

      const reducesCritical = afterCriticalCount < beforeCriticalCount;
      const reducesTotalWithoutWorseningCritical =
        afterCriticalCount <= beforeCriticalCount && afterTotalFlags < beforeTotalFlags;
      const reducesAcbLoad =
        isHighAcbSenior &&
        afterCriticalCount <= beforeCriticalCount &&
        (ACB_SCORE_MAP[cand.canonical]?.score ?? 0) < acbPoints;

      // If this drug itself has a critical flag, require a real reduction in critical alerts
      const reducesRisk = rHasOwnCritical
        ? reducesCritical
        : reducesCritical || reducesTotalWithoutWorseningCritical || reducesAcbLoad;

      if (!reducesRisk) continue;

      const candProfile = CURATED_DRUG_DB[cand.canonical];
      const suggestion: SaferAlternativeSuggestion = {
        id: `swap-${r.med.id}-${cand.canonical}`,
        forDrugId: r.med.id,
        forDrugName: r.med.name,
        reasonFlagged:
          relatedFlags[0]?.title ??
          (isDuplicate ? 'Duplicate therapeutic class' : `High anticholinergic cognitive load (ACB ${acbPoints})`),
        candidateName: cand.name,
        candidateDoseMg: cand.doseMg,
        candidateClass: candProfile?.drugClass ?? 'Alternative therapy',
        whySafer: cand.whySafer,
        beforeCriticalCount,
        afterCriticalCount,
        beforeTotalFlags,
        afterTotalFlags,
        verifiedAgainstProfile: true,
      };

      if (
        !bestCandidate ||
        suggestion.afterCriticalCount < bestCandidate.afterCriticalCount ||
        (suggestion.afterCriticalCount === bestCandidate.afterCriticalCount &&
          suggestion.afterTotalFlags < bestCandidate.afterTotalFlags)
      ) {
        bestCandidate = suggestion;
      }
    }

    if (bestCandidate) {
      saferAlternatives.push(bestCandidate);
    }
  }

  // Rank swaps with the largest critical-risk reduction first
  saferAlternatives.sort((a, b) => {
    const critDeltaA = a.beforeCriticalCount - a.afterCriticalCount;
    const critDeltaB = b.beforeCriticalCount - b.afterCriticalCount;
    if (critDeltaB !== critDeltaA) return critDeltaB - critDeltaA;
    const totalDeltaA = a.beforeTotalFlags - a.afterTotalFlags;
    const totalDeltaB = b.beforeTotalFlags - b.afterTotalFlags;
    return totalDeltaB - totalDeltaA;
  });

  // 6. Conflict-Free Daily Schedule Optimizer
  // Identify Grade X (Avoid) pairwise clashes so contraindicated pairs are never scheduled side-by-side.
  const holdContraindicatedByMedId = new Map<string, string[]>();
  const resolvedById = new Map(resolved.map((r) => [r.med.id, r]));

  for (const cell of pairwiseCells) {
    if (cell.rating !== 'X') continue;
    const rA = resolvedById.get(cell.drugAId);
    const rB = resolvedById.get(cell.drugBId);
    if (!rA || !rB) continue;

    const aIsAvoidable = Boolean(
      (rA.canonical && AVOIDABLE_SECONDARY_KEYS.has(rA.canonical)) || rA.families.has('nsaid')
    );
    const bIsAvoidable = Boolean(
      (rB.canonical && AVOIDABLE_SECONDARY_KEYS.has(rB.canonical)) || rB.families.has('nsaid')
    );

    let holdTarget: { id: string; partnerName: string };
    if (bIsAvoidable && !aIsAvoidable) {
      holdTarget = { id: rB.med.id, partnerName: rA.med.name };
    } else if (aIsAvoidable && !bIsAvoidable) {
      holdTarget = { id: rA.med.id, partnerName: rB.med.name };
    } else {
      // Both chronic prescriptions or both OTC: hold the second entry and flag its partner
      holdTarget = { id: rB.med.id, partnerName: rA.med.name };
    }

    const existing = holdContraindicatedByMedId.get(holdTarget.id) ?? [];
    if (!existing.includes(holdTarget.partnerName)) {
      existing.push(holdTarget.partnerName);
      holdContraindicatedByMedId.set(holdTarget.id, existing);
    }
  }

  const hasChelationVictim = resolved.some(
    (r) => !holdContraindicatedByMedId.has(r.med.id) && r.canonical && CHELATION_VICTIMS.has(r.canonical)
  );
  const hasChelationBinder = resolved.some(
    (r) => !holdContraindicatedByMedId.has(r.med.id) && r.canonical && CHELATION_BINDERS.has(r.canonical)
  );
  let scheduleConflictsResolved = 0;

  const optimizedSchedule: OptimizedScheduleSlot[] = resolved.map((r) => {
    const c = r.canonical || '';
    const currentHours = r.med.scheduleHours.length > 0 ? r.med.scheduleHours : [8];
    const contraindicatedWith = holdContraindicatedByMedId.get(r.med.id);

    if (contraindicatedWith && contraindicatedWith.length > 0) {
      scheduleConflictsResolved++;
      return {
        medId: r.med.id,
        medName: r.med.name,
        doseMg: r.med.doseMg,
        recommendedHours: [],
        periodLabel: 'Hold — Do not schedule',
        mealRule: 'Do not combine — ask doctor',
        spacingNote: `Grade X (Avoid) clash with ${contraindicatedWith.join(', ')}. Spacing doses apart does not make this combination safe — ask your doctor for a safer alternative.`,
        changedFromCurrent: true,
        contraindicatedWith,
      };
    }

    const doseCount = Math.min(3, Math.max(1, currentHours.length));

    let recommendedHours: number[] = [...currentHours];
    let mealRule: OptimizedScheduleSlot['mealRule'] = 'Anytime (consistent)';
    let spacingNote: string | undefined;

    if (EMPTY_STOMACH_MORNING.has(c)) {
      recommendedHours = [6.5];
      mealRule = 'Empty stomach (30-60m before food)';
      if (hasChelationBinder && CHELATION_VICTIMS.has(c)) {
        spacingNote = 'Spaced 5.5 hours ahead of Calcium/Iron/Antacids at lunch to prevent absorption block.';
        scheduleConflictsResolved++;
      } else {
        spacingNote = 'Take with plain water 30–60 minutes before breakfast for full absorption.';
      }
    } else if (CHELATION_BINDERS.has(c)) {
      recommendedHours = hasChelationVictim ? [12.5] : [8];
      mealRule = 'With meals';
      if (hasChelationVictim) {
        spacingNote = 'Moved to 12:30 PM lunch (≥ 4 hours away from Thyroid/Antibiotic morning dose).';
        scheduleConflictsResolved++;
      }
    } else if (CHELATION_VICTIMS.has(c)) {
      recommendedHours = doseCount >= 2 ? [7, 19] : [7];
      mealRule = WITH_MEAL_DRUGS.has(c) ? 'With meals' : 'Anytime (consistent)';
      if (hasChelationBinder) {
        spacingNote = 'Spaced ≥ 4 hours apart from Calcium, Iron, Magnesium, or Antacids.';
        scheduleConflictsResolved++;
      }
    } else if (BEDTIME_SEDATING_OR_EVENING.has(c)) {
      recommendedHours = [22];
      mealRule = 'Bedtime';
      spacingNote = 'Scheduled at bedtime to reduce daytime drowsiness/falls (or match overnight cholesterol synthesis).';
      if (currentHours.some((h) => h < 18)) scheduleConflictsResolved++;
    } else if (MORNING_ALERTING_OR_DIURETIC.has(c)) {
      recommendedHours = doseCount >= 2 ? [8, 14] : [8];
      mealRule = 'Morning (avoid night)';
      spacingNote = 'Taken early in the day to prevent nighttime bathroom trips or insomnia.';
      if (currentHours.some((h) => h >= 18)) scheduleConflictsResolved++;
    } else if (WITH_MEAL_DRUGS.has(c)) {
      recommendedHours = doseCount === 1 ? [8] : doseCount === 2 ? [8, 19] : [8, 13, 19];
      mealRule = 'With meals';
      spacingNote = 'Take with food to protect the stomach lining and smooth absorption.';
    } else {
      recommendedHours = doseCount === 1 ? [8] : doseCount === 2 ? [8, 20] : [8, 14, 20];
      mealRule = 'Anytime (consistent)';
    }

    const changedFromCurrent =
      recommendedHours.length !== currentHours.length ||
      recommendedHours.some((h, idx) => Math.abs(h - (currentHours[idx] ?? -1)) >= 0.5);

    return {
      medId: r.med.id,
      medName: r.med.name,
      doseMg: r.med.doseMg,
      recommendedHours,
      periodLabel: recommendedHours.map(formatHour).join(' & '),
      mealRule,
      spacingNote,
      changedFromCurrent,
    };
  });

  // Compute overall Lexi grade across the entire suite
  let overallGrade: LexiRiskRating = 'A';
  for (const c of pairwiseCells) {
    if (ratingWeight(c.rating) > ratingWeight(overallGrade)) overallGrade = c.rating;
  }
  for (const f of fullAudit.flags) {
    const r = flagSeverityToLexi(f.severity);
    if (ratingWeight(r) > ratingWeight(overallGrade)) overallGrade = r;
  }

  return {
    matrixDrugs: resolved.map((r) => ({ id: r.med.id, name: r.med.name, canonicalKey: r.canonical })),
    pairwiseCells,
    duplicateTherapies,
    foodLifestyleAlerts,
    burdenAxes,
    totalAcbScore,
    saferAlternatives,
    optimizedSchedule,
    scheduleConflictsResolved,
    overallGrade,
  };
}
