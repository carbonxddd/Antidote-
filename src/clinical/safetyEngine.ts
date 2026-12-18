import {
  CURATED_DRUG_DB,
  inferDrugFamilies,
  lookupCuratedDrug,
  normalizeDrugName,
  type InferredDrugFamily,
} from './drugDatabase';
import type {
  ClinicalFlag,
  OpenFdaSummary,
  OrganId,
  OverallVerdict,
  PatientProfile,
  RegimenMedication,
} from './types';

interface DrugPairRule {
  id: string;
  drugA: string;
  drugB: string;
  severity: 'critical' | 'major' | 'moderate';
  title: string;
  affectedOrgans: OrganId[];
  mechanism: string;
  clinicalConsequence: string;
  recommendedAction: string;
  sourceBasis: string;
}

const NSAID_KEYS = new Set(['ibuprofen', 'naproxen', 'diclofenac', 'celecoxib']);
const ACE_KEYS = new Set(['lisinopril', 'enalapril']);

export const CLINICAL_PAIR_RULES: DrugPairRule[] = [
  {
    id: 'warfarin-nsaid',
    drugA: 'warfarin',
    drugB: 'ibuprofen',
    severity: 'critical',
    title: 'Warfarin + Ibuprofen: Major Gastrointestinal Bleeding Hazard',
    affectedOrgans: ['stomach', 'blood', 'liver'],
    mechanism:
      'Ibuprofen inhibits gastric COX-1 mucosal protection and platelet aggregation while competing for CYP2C9, compounding Warfarin anticoagulation.',
    clinicalConsequence:
      '3- to 6-fold increase in serious or fatal gastrointestinal and internal hemorrhage.',
    recommendedAction:
      'Do not combine OTC NSAIDs with Warfarin without explicit physician approval. Ask your clinician about safer pain alternatives and INR monitoring.',
    sourceBasis: 'FDA Boxed Warning (Warfarin & NSAIDs) · NIH MedlinePlus',
  },
  {
    id: 'warfarin-naproxen',
    drugA: 'warfarin',
    drugB: 'naproxen',
    severity: 'critical',
    title: 'Warfarin + Naproxen: Major Bleeding Hazard',
    affectedOrgans: ['stomach', 'blood'],
    mechanism:
      'Long-acting COX-1 inhibition erodes gastric lining and impairs platelet clotting during active VKORC1 anticoagulation.',
    clinicalConsequence: 'High risk of severe gastrointestinal hemorrhage and elevated INR.',
    recommendedAction: 'Avoid concurrent use; consult prescribing clinician immediately.',
    sourceBasis: 'FDA Drug Label (Warfarin / Naproxen)',
  },
  {
    id: 'warfarin-ginkgo',
    drugA: 'warfarin',
    drugB: 'ginkgo_biloba',
    severity: 'major',
    title: 'Warfarin + Ginkgo Biloba: Additive Antiplatelet Bleeding Risk',
    affectedOrgans: ['blood', 'liver'],
    mechanism:
      'Ginkgolide B antagonizes Platelet-Activating Factor (PAF) and alters CYP2C9 activity alongside Warfarin anticoagulation.',
    clinicalConsequence: 'Increased risk of spontaneous bruising, intracranial, or GI bleeding.',
    recommendedAction: 'Avoid Ginkgo supplements while on anticoagulants; review all herbal products with your pharmacist.',
    sourceBasis: 'NIH NCCIH Herb-Drug Interaction Monograph',
  },
  {
    id: 'warfarin-aspirin',
    drugA: 'warfarin',
    drugB: 'aspirin',
    severity: 'major',
    title: 'Warfarin + Aspirin: Dual Antithrombotic Hemorrhage Risk',
    affectedOrgans: ['blood', 'stomach'],
    mechanism:
      'Combines irreversible platelet COX-1 acetylation with clotting factor II/VII/IX/X depletion.',
    clinicalConsequence: 'Substantially elevated major bleeding risk unless specifically directed for select mechanical valves or acute stenting.',
    recommendedAction: 'Verify with cardiologist whether dual therapy is explicitly prescribed; never add OTC aspirin on your own.',
    sourceBasis: 'ACC/AHA Anticoagulation Guidelines · FDA Label',
  },
  {
    id: 'warfarin-stjohnswort',
    drugA: 'warfarin',
    drugB: 'st_johns_wort',
    severity: 'critical',
    title: "Warfarin + St. John's Wort: Anticoagulation Failure / Clot Risk",
    affectedOrgans: ['liver', 'blood'],
    mechanism:
      "St. John's Wort strongly induces hepatic CYP2C9 and CYP3A4, accelerating Warfarin clearance and collapsing INR.",
    clinicalConsequence: 'Loss of stroke and blood-clot protection leading to thromboembolism.',
    recommendedAction: "Do not start or stop St. John's Wort on Warfarin without urgent clinician supervision and INR checks.",
    sourceBasis: 'FDA Warfarin Prescribing Information',
  },
  {
    id: 'nitro-sildenafil',
    drugA: 'nitroglycerin',
    drugB: 'sildenafil',
    severity: 'critical',
    title: 'Nitroglycerin + Sildenafil: Potentially Fatal Blood Pressure Collapse',
    affectedOrgans: ['heart', 'blood'],
    mechanism:
      'Nitroglycerin surges nitric oxide -> cGMP production while Sildenafil blocks PDE-5 cGMP breakdown, causing synergistic systemic vasodilation.',
    clinicalConsequence:
      'Severe, refractory hypotension, syncope, myocardial infarction, or cardiovascular collapse.',
    recommendedAction:
      'STRICTLY CONTRAINDICATED. Never take nitrates within 24 hours of Sildenafil (or 48 hours of Tadalafil). Seek emergency medical care (911) if chest pain occurs after taking Sildenafil.',
    sourceBasis: 'FDA Contraindication (Nitroglycerin & Sildenafil Labels)',
  },
  {
    id: 'ssri-maoi',
    drugA: 'sertraline',
    drugB: 'phenelzine',
    severity: 'critical',
    title: 'Sertraline + Phenelzine (MAOI): Life-Threatening Serotonin Syndrome',
    affectedOrgans: ['brain', 'heart'],
    mechanism:
      'Simultaneous serotonin reuptake blockade and monoamine oxidase inhibition floods CNS synapses with excess serotonin.',
    clinicalConsequence: 'Hyperthermia, rigidity, autonomic instability, seizures, and fatal Serotonin Syndrome.',
    recommendedAction: 'STRICTLY CONTRAINDICATED. Requires a mandatory 14-day washout period supervised by a psychiatrist.',
    sourceBasis: 'FDA Boxed Warning (SSRI / MAOI Contraindication)',
  },
  {
    id: 'clopidogrel-omeprazole',
    drugA: 'clopidogrel',
    drugB: 'omeprazole',
    severity: 'critical',
    title: 'Clopidogrel + Omeprazole: Reduced Heart-Stent / Stroke Protection',
    affectedOrgans: ['liver', 'blood'],
    mechanism:
      'Omeprazole strongly inhibits hepatic CYP2C19, preventing conversion of Clopidogrel prodrug into its active antiplatelet form.',
    clinicalConsequence: 'Blunted antiplatelet efficacy and higher risk of recurrent heart attack or stent thrombosis.',
    recommendedAction: 'Avoid combining Omeprazole with Clopidogrel. Ask your doctor about switching Omeprazole to a non-CYP2C19 PPI such as Pantoprazole.',
    sourceBasis: 'FDA Boxed Warning & Drug Safety Communication (Clopidogrel-Omeprazole)',
  },
  {
    id: 'simvastatin-clarithromycin',
    drugA: 'simvastatin',
    drugB: 'clarithromycin',
    severity: 'critical',
    title: 'Simvastatin + Clarithromycin: Rhabdomyolysis & Kidney Injury Risk',
    affectedOrgans: ['liver', 'kidneys'],
    mechanism:
      'Clarithromycin potently inhibits hepatic CYP3A4, causing up to 10-fold accumulation of Simvastatin in plasma.',
    clinicalConsequence: 'Severe muscle breakdown (rhabdomyolysis) and acute kidney failure.',
    recommendedAction: 'CONTRAINDICATED. Ask your prescriber to temporarily hold Simvastatin or select an alternative antibiotic (e.g. Azithromycin).',
    sourceBasis: 'FDA Contraindication (Simvastatin Label)',
  },
  {
    id: 'spironolactone-lisinopril',
    drugA: 'spironolactone',
    drugB: 'lisinopril',
    severity: 'major',
    title: 'Spironolactone + Lisinopril: High Hyperkalemia (Potassium) Risk',
    affectedOrgans: ['kidneys', 'heart'],
    mechanism: 'Both agents suppress aldosterone-mediated renal potassium excretion.',
    clinicalConsequence: 'Dangerous serum potassium elevation risking fatal cardiac arrhythmias, especially in CKD.',
    recommendedAction: 'Requires frequent serum potassium & creatinine lab monitoring; avoid potassium supplements/salt substitutes.',
    sourceBasis: 'FDA Label (Lisinopril & Spironolactone)',
  },
  {
    id: 'spironolactone-potassium',
    drugA: 'spironolactone',
    drugB: 'potassium_chloride',
    severity: 'critical',
    title: 'Spironolactone + Potassium Supplement: Severe Hyperkalemia Hazard',
    affectedOrgans: ['kidneys', 'heart'],
    mechanism: 'Exogenous potassium intake while renal aldosterone potassium excretion is blocked.',
    clinicalConsequence: 'Rapidly rising blood potassium capable of triggering lethal cardiac arrest.',
    recommendedAction: 'Avoid potassium supplements with potassium-sparing diuretics unless closely monitored for documented hypokalemia.',
    sourceBasis: 'FDA Contraindication (Spironolactone Label)',
  },
  {
    id: 'lisinopril-potassium',
    drugA: 'lisinopril',
    drugB: 'potassium_chloride',
    severity: 'major',
    title: 'Lisinopril + Potassium Supplement: Hyperkalemia Risk',
    affectedOrgans: ['kidneys', 'heart'],
    mechanism: 'ACE inhibition decreases aldosterone secretion, retaining dietary and supplemental potassium.',
    clinicalConsequence: 'Elevated serum potassium and arrhythmia risk, especially with eGFR < 60.',
    recommendedAction: 'Confirm potassium supplement necessity with your prescriber and verify recent BMP electrolyte labs.',
    sourceBasis: 'FDA Prescribing Information (Lisinopril)',
  },
  {
    id: 'lithium-ibuprofen',
    drugA: 'lithium',
    drugB: 'ibuprofen',
    severity: 'critical',
    title: 'Lithium + Ibuprofen: Acute Lithium Toxicity Risk',
    affectedOrgans: ['kidneys', 'brain'],
    mechanism: 'NSAIDs suppress renal prostaglandins, decreasing glomerular filtration and increasing proximal reabsorption of Lithium.',
    clinicalConsequence: 'Serum lithium levels can spike into neurotoxic range (tremor, confusion, ataxia, seizures).',
    recommendedAction: 'Avoid OTC NSAIDs while taking Lithium; consult your psychiatrist and check serum lithium levels.',
    sourceBasis: 'FDA Boxed Warning (Lithium Carbonate)',
  },
  {
    id: 'methotrexate-ibuprofen',
    drugA: 'methotrexate',
    drugB: 'ibuprofen',
    severity: 'critical',
    title: 'Methotrexate + Ibuprofen: Severe Bone Marrow & Organ Toxicity',
    affectedOrgans: ['kidneys', 'blood', 'liver'],
    mechanism: 'NSAIDs reduce renal perfusion and block OAT3 tubular secretion of Methotrexate.',
    clinicalConsequence: 'Prolonged toxic Methotrexate exposure causing pancytopenia, mucositis, and acute kidney injury.',
    recommendedAction: 'Do not combine NSAIDs with Methotrexate without specialist oversight.',
    sourceBasis: 'FDA Boxed Warning (Methotrexate)',
  },
  {
    id: 'albuterol-propranolol',
    drugA: 'albuterol',
    drugB: 'propranolol',
    severity: 'critical',
    title: 'Albuterol + Propranolol: Antagonized Rescue Inhaler & Bronchospasm',
    affectedOrgans: ['lungs', 'heart'],
    mechanism: 'Propranolol non-selectively blocks bronchial beta-2 receptors, directly nullifying Albuterol rescue bronchodilation.',
    clinicalConsequence: 'Severe, treatment-resistant asthma attack / acute bronchospasm.',
    recommendedAction: 'Non-selective beta-blockers should be avoided in asthma; ask prescriber about beta-1 selective or non-beta-blocker alternatives.',
    sourceBasis: 'GINA Asthma Guidelines · FDA Propranolol Label',
  },
  {
    id: 'lisinopril-ibuprofen',
    drugA: 'lisinopril',
    drugB: 'ibuprofen',
    severity: 'major',
    title: 'Lisinopril + Ibuprofen: Acute Kidney Injury & Blood Pressure Spike',
    affectedOrgans: ['kidneys', 'heart'],
    mechanism: 'ACE inhibitor dilates efferent arteriole while NSAID constricts afferent arteriole, collapsing glomerular filtration pressure.',
    clinicalConsequence: 'Acute drop in kidney filtration (AKI) and blunted blood-pressure lowering.',
    recommendedAction: 'Minimize or avoid NSAIDs with ACE inhibitors, especially in older adults or reduced eGFR.',
    sourceBasis: 'FDA Label (Lisinopril & Ibuprofen)',
  },
  {
    id: 'apixaban-ibuprofen',
    drugA: 'apixaban',
    drugB: 'ibuprofen',
    severity: 'critical',
    title: 'Apixaban + Ibuprofen: Major Hemorrhage Risk',
    affectedOrgans: ['stomach', 'blood'],
    mechanism: 'Combines direct Factor Xa anticoagulation with NSAID gastric mucosal injury and antiplatelet effects.',
    clinicalConsequence: 'Significantly increased risk of gastrointestinal and major systemic bleeding.',
    recommendedAction: 'Avoid concurrent NSAIDs with Apixaban; consult your clinician for safer analgesia.',
    sourceBasis: 'FDA Prescribing Information (Apixaban)',
  },
  {
    id: 'azathioprine-allopurinol',
    drugA: 'azathioprine',
    drugB: 'allopurinol',
    severity: 'critical',
    title: 'Azathioprine + Allopurinol: Life-Threatening Bone Marrow Toxicity',
    affectedOrgans: ['blood', 'liver'],
    mechanism: 'Allopurinol blocks xanthine oxidase, causing toxic 6-mercaptopurine buildup from Azathioprine.',
    clinicalConsequence: 'Severe, potentially fatal pancytopenia, infection, and bone marrow suppression.',
    recommendedAction: 'Avoid combining unless a specialist reduces Azathioprine dose by 75% with frequent blood counts.',
    sourceBasis: 'FDA Boxed Warning (Azathioprine / Allopurinol)',
  },
  {
    id: 'azathioprine-febuxostat',
    drugA: 'azathioprine',
    drugB: 'febuxostat',
    severity: 'critical',
    title: 'Azathioprine + Febuxostat: Contraindicated Bone Marrow Toxicity',
    affectedOrgans: ['blood'],
    mechanism: 'Febuxostat strongly inhibits xanthine oxidase, preventing Azathioprine inactivation.',
    clinicalConsequence: 'Severe bone marrow failure and life-threatening pancytopenia.',
    recommendedAction: 'Strictly contraindicated — contact your rheumatologist or prescriber immediately.',
    sourceBasis: 'FDA Contraindication (Febuxostat)',
  },
  {
    id: 'lamotrigine-valproate',
    drugA: 'lamotrigine',
    drugB: 'valproate',
    severity: 'critical',
    title: 'Lamotrigine + Valproate: Severe Stevens-Johnson Skin Rash Hazard',
    affectedOrgans: ['liver', 'brain'],
    mechanism: 'Valproate inhibits UGT1A4 glucuronidation, more than DOUBLING Lamotrigine blood levels.',
    clinicalConsequence: 'High risk of life-threatening Stevens-Johnson Syndrome (SJS) / toxic epidermal necrolysis.',
    recommendedAction: 'Requires specialized halved Lamotrigine titration under neurologist/psychiatrist supervision; seek urgent care for any rash.',
    sourceBasis: 'FDA Boxed Warning (Lamotrigine)',
  },
  {
    id: 'tizanidine-ciprofloxacin',
    drugA: 'tizanidine',
    drugB: 'ciprofloxacin',
    severity: 'critical',
    title: 'Tizanidine + Ciprofloxacin: 10-Fold Spike & Severe Hypotension',
    affectedOrgans: ['heart', 'brain'],
    mechanism: 'Ciprofloxacin potently inhibits CYP1A2, raising Tizanidine blood levels up to 10-fold.',
    clinicalConsequence: 'Severe blood pressure collapse, bradycardia, and extreme sedation.',
    recommendedAction: 'Strictly contraindicated combination — ask your prescriber for an alternative antibiotic or muscle relaxant.',
    sourceBasis: 'FDA Contraindication (Tizanidine / Ciprofloxacin)',
  },
  {
    id: 'entresto-acei',
    drugA: 'sacubitril_valsartan',
    drugB: 'lisinopril',
    severity: 'critical',
    title: 'Entresto (Sacubitril/Valsartan) + ACE Inhibitor: Fatal Angioedema Risk',
    affectedOrgans: ['lungs', 'heart'],
    mechanism: 'Dual neprilysin and ACE inhibition triggers massive bradykinin accumulation.',
    clinicalConsequence: 'Life-threatening airway swelling (angioedema) and severe hypotension.',
    recommendedAction: 'Strictly contraindicated — requires at least a 36-hour washout window between an ACE inhibitor and Entresto.',
    sourceBasis: 'FDA Contraindication (Entresto)',
  },
  {
    id: 'methotrexate-tmpsmx',
    drugA: 'methotrexate',
    drugB: 'trimethoprim_sulfamethoxazole',
    severity: 'critical',
    title: 'Methotrexate + Bactrim (TMP-SMX): Severe Bone Marrow Suppression',
    affectedOrgans: ['blood', 'kidneys'],
    mechanism: 'Additive folate antagonism plus inhibited renal tubular secretion of Methotrexate.',
    clinicalConsequence: 'Potentially fatal pancytopenia, severe infection, and mucositis.',
    recommendedAction: 'Avoid Bactrim while taking Methotrexate; ask your prescriber for an alternative antibiotic.',
    sourceBasis: 'FDA Warning (Methotrexate & TMP-SMX)',
  },
  {
    id: 'tamoxifen-fluoxetine',
    drugA: 'tamoxifen',
    drugB: 'fluoxetine',
    severity: 'major',
    title: 'Tamoxifen + Fluoxetine: Blocked Breast Cancer Protection',
    affectedOrgans: ['liver', 'blood'],
    mechanism: 'Fluoxetine strongly inhibits CYP2D6, preventing Tamoxifen from converting into active endoxifen.',
    clinicalConsequence: 'Significantly reduced breast cancer recurrence protection.',
    recommendedAction: 'Ask your oncologist/doctor about CYP2D6-neutral antidepressants such as Venlafaxine or Escitalopram.',
    sourceBasis: 'FDA Label & NCCN Oncology Guidelines (Tamoxifen)',
  },
  {
    id: 'tamoxifen-paroxetine',
    drugA: 'tamoxifen',
    drugB: 'paroxetine',
    severity: 'major',
    title: 'Tamoxifen + Paroxetine: Blocked Breast Cancer Protection',
    affectedOrgans: ['liver', 'blood'],
    mechanism: 'Paroxetine potently inhibits CYP2D6 conversion of Tamoxifen into active endoxifen.',
    clinicalConsequence: 'Reduced anticancer efficacy of Tamoxifen therapy.',
    recommendedAction: 'Consult your oncologist about switching to a non-CYP2D6-inhibiting alternative.',
    sourceBasis: 'FDA Label & NCCN Oncology Guidelines (Tamoxifen)',
  },
  {
    id: 'warfarin-metronidazole',
    drugA: 'warfarin',
    drugB: 'metronidazole',
    severity: 'critical',
    title: 'Warfarin + Metronidazole: Severe INR Spike & Bleeding Hazard',
    affectedOrgans: ['blood', 'liver'],
    mechanism: 'Metronidazole strongly inhibits CYP2C9 clearance of S-Warfarin.',
    clinicalConsequence: 'Rapid INR elevation and severe internal or gastrointestinal bleeding.',
    recommendedAction: 'Contact your anticoagulation clinic before starting Metronidazole for close INR monitoring or dose reduction.',
    sourceBasis: 'FDA Label (Warfarin / Metronidazole)',
  },
];

export interface DeterministicAuditResult {
  flags: ClinicalFlag[];
  overallFloorVerdict: OverallVerdict;
  emergencyEscalation: boolean;
  emergencyReason: string | null;
  matchedInteractionPairs: Array<{
    drugs: string[];
    organs: OrganId[];
    severity: 'critical' | 'major' | 'moderate';
    title: string;
    mechanism: string;
  }>;
}

export function runDeterministicSafetyAudit(
  meds: RegimenMedication[],
  patient: PatientProfile,
  openFdaVerifiedMap: Record<string, boolean> = {},
  openFdaByName: Record<string, OpenFdaSummary> = {}
): DeterministicAuditResult {
  const flags: ClinicalFlag[] = [];
  const matchedInteractionPairs: DeterministicAuditResult['matchedInteractionPairs'] = [];
  const conditionsLower = patient.conditions.map((c) => c.toLowerCase());
  const allergiesLower = patient.allergies.map((a) => a.toLowerCase());

  const resolved = meds.map((med) => {
    const fda = openFdaByName[med.name] ?? openFdaByName[normalizeDrugName(med.name)];
    // If RxNorm/OpenFDA resolved a brand or salt to a known generic in our curated DB, use it!
    const rawCurated = lookupCuratedDrug(med.name);
    const fdaCurated = !rawCurated && fda?.genericName ? lookupCuratedDrug(fda.genericName) : null;
    const curated = rawCurated ?? fdaCurated;
    const canonical = curated?.canonicalName ?? normalizeDrugName(fda?.genericName || med.name);
    const fdaVerified = Boolean(
      openFdaVerifiedMap[med.name] || openFdaVerifiedMap[canonical] || fda?.found
    );
    const families: Set<InferredDrugFamily> = inferDrugFamilies(
      fda?.genericName ? `${med.name} ${fda.genericName}` : med.name,
      fda?.pharmClass
    );
    const displayName = curated?.displayName ?? fda?.genericName ?? med.name;
    return { med, canonical, curated, fda, fdaVerified, families, displayName };
  });

  // 1. Check for unverified / potentially fabricated substances (ZERO FALSE-SAFE REPORTS!)
  for (const item of resolved) {
    if (!item.curated && !item.fdaVerified) {
      flags.push({
        id: `unverified-${item.canonical}`,
        severity: 'unverified',
        category: 'unverified_substance',
        title: `Unverified Substance: "${item.med.name}"`,
        involvedDrugs: [item.med.name],
        affectedOrgans: [],
        mechanism:
          'No matching prescription or OTC drug monograph was found in the official US FDA drug label database or curated pharmacology library.',
        clinicalConsequence:
          'Antidote refuses to guess or certify safety for an unverified or potentially misspelled/non-existent medication name.',
        recommendedAction:
          'Verify the exact generic spelling from the pharmacy bottle or package label, or consult a licensed pharmacist before taking.',
        sourceBasis: 'OpenFDA Verification Gate · Antidote Zero-Hallucination Policy',
      });
    }
  }

  // 2. Pairwise Drug-Drug Contraindications
  const canonicalSet = new Set(resolved.map((r) => r.canonical));
  for (const rule of CLINICAL_PAIR_RULES) {
    if (canonicalSet.has(rule.drugA) && canonicalSet.has(rule.drugB)) {
      const drugADisp = CURATED_DRUG_DB[rule.drugA]?.displayName ?? rule.drugA;
      const drugBDisp = CURATED_DRUG_DB[rule.drugB]?.displayName ?? rule.drugB;
      const escalatedCkdRaasNsaid = rule.id === 'lisinopril-ibuprofen' && patient.egfr < 60;
      const effectiveSeverity = escalatedCkdRaasNsaid ? 'critical' : rule.severity;
      const effectiveTitle = escalatedCkdRaasNsaid
        ? `Lisinopril + Ibuprofen in CKD (eGFR ${patient.egfr}): Severe Acute Kidney Injury Risk`
        : rule.title;
      const effectiveRecommendedAction = escalatedCkdRaasNsaid
        ? 'Avoid combining systemic NSAIDs (Ibuprofen) with ACE inhibitors when eGFR < 60 mL/min. Contact your doctor or pharmacist for kidney-safe pain relief.'
        : rule.recommendedAction;
      const effectiveSourceBasis = escalatedCkdRaasNsaid
        ? 'KDIGO 2024 CKD Guideline (Ch. 4) · FDA Labels (Lisinopril & Ibuprofen)'
        : rule.sourceBasis;

      flags.push({
        id: rule.id,
        severity: effectiveSeverity,
        category: 'drug_drug',
        title: effectiveTitle,
        involvedDrugs: [drugADisp, drugBDisp],
        affectedOrgans: rule.affectedOrgans,
        mechanism: rule.mechanism,
        clinicalConsequence: rule.clinicalConsequence,
        recommendedAction: effectiveRecommendedAction,
        sourceBasis: effectiveSourceBasis,
      });
      matchedInteractionPairs.push({
        drugs: [rule.drugA, rule.drugB],
        organs: rule.affectedOrgans,
        severity: effectiveSeverity,
        title: effectiveTitle,
        mechanism: rule.mechanism,
      });
    }
  }

  // 2B. Universal Pharmacological Class-Level Interaction Rules
  // Works for ALL 56+ curated meds AND any RxNorm/OpenFDA-resolved drug via INN stem + FDA EPC!
  const byFamily = (fam: InferredDrugFamily) => resolved.filter((r) => r.families.has(fam));
  const opioids = byFamily('opioid');
  const benzos = byFamily('benzodiazepine');
  const gabapentinoids = byFamily('gabapentinoid');
  const nsaids = byFamily('nsaid');
  const anticoagulants = byFamily('anticoagulant');
  const antiplatelets = byFamily('antiplatelet');
  const aces = byFamily('ace_inhibitor');
  const arbs = byFamily('arb');
  const raasAgents = [...aces, ...arbs];
  const diuretics = byFamily('diuretic');
  const nitrates = byFamily('nitrate');
  const pde5s = byFamily('pde5');
  const ssriSnris = byFamily('ssri_snri');
  const maois = byFamily('maoi');
  const qtDrugs = byFamily('qt_prolonging');
  const statins = byFamily('statin');
  const cyp3a4Inhibitors = byFamily('cyp3a4_inhibitor');
  const cypInducers = byFamily('cyp_inducer');
  const steroids = byFamily('corticosteroid');
  const betaBlockers = byFamily('beta_blocker');
  const sulfonylureas = byFamily('sulfonylurea');
  const insulins = byFamily('insulin');

  // Opioid + Benzodiazepine (FDA Boxed Warning)
  if (opioids.length > 0 && benzos.length > 0) {
    const pairNames = [opioids[0].displayName, benzos[0].displayName];
    flags.push({
      id: 'class-opioid-benzo',
      severity: 'critical',
      category: 'drug_drug',
      title: `${pairNames[0]} + ${pairNames[1]}: Fatal Respiratory Depression Risk`,
      involvedDrugs: [...opioids, ...benzos].map((r) => r.displayName),
      affectedOrgans: ['brain', 'lungs'],
      mechanism:
        'Combining mu-opioid agonists with GABA-A benzodiazepines synergistically suppresses brainstem breathing centers.',
      clinicalConsequence:
        'FDA Boxed Warning for profound sedation, slowed or stopped breathing, coma, and fatal overdose.',
      recommendedAction:
        'Do NOT combine opioids and benzodiazepines unless specifically managed by a physician with emergency naloxone on hand.',
      sourceBasis: 'FDA Boxed Warning (Opioid + Benzodiazepine Co-Prescribing)',
    });
    matchedInteractionPairs.push({
      drugs: [opioids[0].canonical, benzos[0].canonical],
      organs: ['brain', 'lungs'],
      severity: 'critical',
      title: 'Opioid + Benzodiazepine Respiratory Depression',
      mechanism: 'Synergistic CNS and brainstem respiratory center suppression.',
    });
  }

  // Opioid + Gabapentinoid
  if (opioids.length > 0 && gabapentinoids.length > 0) {
    const pairNames = [opioids[0].displayName, gabapentinoids[0].displayName];
    flags.push({
      id: 'class-opioid-gabapentinoid',
      severity: 'major',
      category: 'drug_drug',
      title: `${pairNames[0]} + ${pairNames[1]}: Additive Sedation & Breathing Depression`,
      involvedDrugs: [...opioids, ...gabapentinoids].map((r) => r.displayName),
      affectedOrgans: ['brain', 'lungs'],
      mechanism:
        'Gabapentinoids compound opioid-induced central respiratory depression and severe drowsiness, especially in older adults or kidney disease.',
      clinicalConsequence: 'Increased risk of respiratory arrest, falls, and overdose hospitalization.',
      recommendedAction:
        'Ask your prescriber whether both are necessary, use the lowest effective dose, and monitor closely for unusual sleepiness.',
      sourceBasis: 'FDA Drug Safety Communication (Gabapentinoids + Opioids)',
    });
    matchedInteractionPairs.push({
      drugs: [opioids[0].canonical, gabapentinoids[0].canonical],
      organs: ['brain', 'lungs'],
      severity: 'major',
      title: 'Opioid + Gabapentinoid CNS Depression',
      mechanism: 'Additive sedation and suppression of central respiratory drive.',
    });
  }

  // Triple Whammy: ACEi/ARB + NSAID + Diuretic (Acute Kidney Injury)
  if (raasAgents.length > 0 && nsaids.length > 0 && diuretics.length > 0) {
    flags.push({
      id: 'class-triple-whammy-aki',
      severity: 'critical',
      category: 'drug_drug',
      title: 'Triple Whammy Acute Kidney Injury Mix (Blood Pressure Pill + Diuretic + NSAID)',
      involvedDrugs: [raasAgents[0].displayName, diuretics[0].displayName, nsaids[0].displayName],
      affectedOrgans: ['kidneys'],
      mechanism:
        'ACEi/ARB dilates the kidney exit vessel, the NSAID constricts the entry vessel, and the diuretic depletes volume—collapsing glomerular filtration pressure.',
      clinicalConsequence: 'High risk of sudden Acute Kidney Injury (AKI) and dangerous potassium elevation.',
      recommendedAction:
        'Avoid OTC NSAIDs (ibuprofen, naproxen, diclofenac) while taking blood-pressure RAAS pills and water pills.',
      sourceBasis: 'KDIGO / BMJ Triple Whammy Nephrotoxicity Warning',
    });
    matchedInteractionPairs.push({
      drugs: [raasAgents[0].canonical, nsaids[0].canonical],
      organs: ['kidneys'],
      severity: 'critical',
      title: 'Triple Whammy Acute Kidney Failure Risk',
      mechanism: 'Combined afferent constriction + efferent dilation + volume depletion.',
    });
  } else if (raasAgents.length > 0 && nsaids.length > 0) {
    const raasName = raasAgents[0].displayName.toLowerCase();
    const nsaidName = nsaids[0].displayName.toLowerCase();
    const alreadyCovered = flags.some(
      (f) =>
        f.category === 'drug_drug' &&
        f.involvedDrugs.some((d) => d.toLowerCase().includes(raasName) || raasName.includes(d.toLowerCase())) &&
        f.involvedDrugs.some((d) => d.toLowerCase().includes(nsaidName) || nsaidName.includes(d.toLowerCase()))
    );
    if (!alreadyCovered) {
      const escalatedCkdRaasNsaid = patient.egfr < 60;
      flags.push({
        id: 'class-raas-nsaid',
        severity: escalatedCkdRaasNsaid ? 'critical' : 'major',
        category: 'drug_drug',
        title: escalatedCkdRaasNsaid
          ? `${raasAgents[0].displayName} + ${nsaids[0].displayName} in CKD (eGFR ${patient.egfr}): Severe Acute Kidney Injury Risk`
          : `${raasAgents[0].displayName} + ${nsaids[0].displayName}: Kidney Strain & Reduced BP Control`,
        involvedDrugs: [raasAgents[0].displayName, nsaids[0].displayName],
        affectedOrgans: ['kidneys', 'heart'],
        mechanism:
          'NSAIDs block renal prostaglandins that protect filtration during ACE inhibitor or ARB therapy and blunt blood pressure lowering.',
        clinicalConsequence: 'Elevated risk of kidney injury, hyperkalemia, and rising blood pressure.',
        recommendedAction: escalatedCkdRaasNsaid
          ? 'Avoid systemic NSAIDs alongside ACE inhibitors/ARBs when eGFR < 60 mL/min; ask your clinician for kidney-safe options.'
          : 'Avoid frequent NSAID use; check with your pharmacist for safer pain alternatives.',
        sourceBasis: escalatedCkdRaasNsaid
          ? 'KDIGO 2024 CKD Guideline (Ch. 4) · FDA ACEi/ARB & NSAID Class Labeling'
          : 'FDA ACE Inhibitor / ARB & NSAID Class Labeling',
      });
    }
  }

  // Dual RAAS Blockade (ACEi + ARB or Duplicate ACEi/ARB)
  if (aces.length > 0 && arbs.length > 0) {
    flags.push({
      id: 'class-dual-raas',
      severity: 'critical',
      category: 'duplicate_therapy',
      title: `Dual RAAS Blockade: ${aces[0].displayName} + ${arbs[0].displayName}`,
      involvedDrugs: [aces[0].displayName, arbs[0].displayName],
      affectedOrgans: ['kidneys', 'heart'],
      mechanism: 'Combining an ACE inhibitor with an ARB doubles acute kidney injury, hyperkalemia, and hypotension without added benefit.',
      clinicalConsequence: 'Severe hyperkalemia, hypotension, and acute renal failure.',
      recommendedAction: 'Contact your prescriber immediately; ACE inhibitors and ARBs should almost never be combined.',
      sourceBasis: 'FDA Dual RAAS Blockade Contraindication · ACC/AHA Guidelines',
    });
  }

  // Nitrate + ANY PDE-5 Inhibitor (Sildenafil, Tadalafil, Vardenafil, Avanafil)
  if (nitrates.length > 0 && pde5s.length > 0) {
    const alreadyCovered = flags.some((f) => f.id === 'nitro-sildenafil');
    if (!alreadyCovered) {
      flags.push({
        id: 'class-nitrate-pde5',
        severity: 'critical',
        category: 'drug_drug',
        title: `${nitrates[0].displayName} + ${pde5s[0].displayName}: Life-Threatening Blood Pressure Collapse`,
        involvedDrugs: [nitrates[0].displayName, pde5s[0].displayName],
        affectedOrgans: ['heart', 'brain'],
        mechanism: 'Nitric oxide donors plus PDE-5 inhibition cause runaway cGMP vasodilation and circulatory shock.',
        clinicalConsequence: 'Sudden severe hypotension, fainting, heart attack, or death.',
        recommendedAction: 'ABSOLUTE CONTRAINDICATION. Never combine nitrates with any PDE-5 inhibitor.',
        sourceBasis: 'FDA Boxed Contraindication (Nitrates + PDE-5 Inhibitors)',
      });
      matchedInteractionPairs.push({
        drugs: [nitrates[0].canonical, pde5s[0].canonical],
        organs: ['heart', 'brain'],
        severity: 'critical',
        title: 'Nitrate + PDE-5 Fatal Hypotension',
        mechanism: 'Synergistic cGMP vascular collapse.',
      });
    }
  }

  // Anticoagulant + NSAID (covers Rivaroxaban, Dabigatran, Diclofenac, Celecoxib, Meloxicam, etc.)
  if (anticoagulants.length > 0 && nsaids.length > 0) {
    const alreadyCovered = flags.some((f) =>
      ['warfarin-nsaid', 'warfarin-naproxen', 'apixaban-ibuprofen'].includes(f.id)
    );
    if (!alreadyCovered) {
      flags.push({
        id: 'class-anticoag-nsaid',
        severity: 'critical',
        category: 'drug_drug',
        title: `${anticoagulants[0].displayName} + ${nsaids[0].displayName}: Major Bleeding Hazard`,
        involvedDrugs: [anticoagulants[0].displayName, nsaids[0].displayName],
        affectedOrgans: ['stomach', 'blood'],
        mechanism:
          'Combining blood-thinner anticoagulation with NSAID gastric erosion and platelet inhibition sharply raises internal hemorrhage risk.',
        clinicalConsequence: '3- to 6-fold higher risk of serious gastrointestinal or systemic bleeding.',
        recommendedAction: 'Avoid OTC NSAIDs while taking anticoagulants; confirm pain relief options with your doctor.',
        sourceBasis: 'FDA Anticoagulant & NSAID Prescribing Information',
      });
      matchedInteractionPairs.push({
        drugs: [anticoagulants[0].canonical, nsaids[0].canonical],
        organs: ['stomach', 'blood'],
        severity: 'critical',
        title: 'Anticoagulant + NSAID Bleeding Risk',
        mechanism: 'Combined clotting cascade blockade and gastric mucosal injury.',
      });
    }
  }

  // Anticoagulant + Antiplatelet (beyond warfarin-aspirin)
  if (anticoagulants.length > 0 && antiplatelets.length > 0 && !flags.some((f) => f.id === 'warfarin-aspirin')) {
    flags.push({
      id: 'class-anticoag-antiplatelet',
      severity: 'major',
      category: 'drug_drug',
      title: `${anticoagulants[0].displayName} + ${antiplatelets[0].displayName}: Elevated Bleeding Risk`,
      involvedDrugs: [anticoagulants[0].displayName, antiplatelets[0].displayName],
      affectedOrgans: ['blood', 'stomach'],
      mechanism: 'Dual blockade of clotting factors and platelet aggregation significantly raises hemorrhage risk.',
      clinicalConsequence: 'Increased major gastrointestinal and intracranial bleeding unless explicitly directed post-stent.',
      recommendedAction: 'Confirm with your cardiologist that both blood thinners are intentionally prescribed together.',
      sourceBasis: 'ACC/AHA Antithrombotic Guidelines',
    });
  }

  // Anticoagulant + SSRI/SNRI
  if (anticoagulants.length > 0 && ssriSnris.length > 0) {
    flags.push({
      id: 'class-anticoag-ssri',
      severity: 'moderate',
      category: 'drug_drug',
      title: `${anticoagulants[0].displayName} + ${ssriSnris[0].displayName}: Additive Bleeding Risk`,
      involvedDrugs: [anticoagulants[0].displayName, ssriSnris[0].displayName],
      affectedOrgans: ['blood', 'stomach'],
      mechanism: 'SSRIs/SNRIs deplete platelet serotonin stores needed for clot plugging during active anticoagulation.',
      clinicalConsequence: 'Moderately increased bruising and upper GI bleeding risk.',
      recommendedAction: 'Watch for unusual bruising or dark stools; ask your clinician if stomach protection is advisable.',
      sourceBasis: 'FDA Anticoagulant / SSRI Interaction Guidance',
    });
  }

  // Corticosteroid + NSAID (GI Ulcer / Perforation)
  if (steroids.length > 0 && nsaids.length > 0) {
    flags.push({
      id: 'class-steroid-nsaid',
      severity: 'major',
      category: 'drug_drug',
      title: `${steroids[0].displayName} + ${nsaids[0].displayName}: High Stomach Ulcer & Bleeding Risk`,
      involvedDrugs: [steroids[0].displayName, nsaids[0].displayName],
      affectedOrgans: ['stomach', 'blood'],
      mechanism: 'NSAIDs erode stomach mucosa while systemic steroids impair mucosal healing and mask perforation pain.',
      clinicalConsequence: 'Up to 4-fold increase in peptic ulcer bleeding.',
      recommendedAction: 'Avoid combining oral steroids with NSAIDs; ask your doctor about gastroprotection if unavoidable.',
      sourceBasis: 'ACG GI Bleeding Prevention Guidelines',
    });
  }

  // Serotonin Syndrome: SSRI/SNRI + MAOI, Tramadol, or St. John's Wort
  const tramadolPresent = resolved.find((r) => r.canonical === 'tramadol');
  const stJohnsPresent = resolved.find((r) => r.canonical === 'st_johns_wort');
  if (ssriSnris.length > 0 && maois.length > 0) {
    flags.push({
      id: 'class-ssri-maoi',
      severity: 'critical',
      category: 'drug_drug',
      title: `${ssriSnris[0].displayName} + ${maois[0].displayName}: Severe Serotonin Syndrome Contraindication`,
      involvedDrugs: [ssriSnris[0].displayName, maois[0].displayName],
      affectedOrgans: ['brain', 'heart'],
      mechanism: 'Combining serotonin reuptake blockade with MAO breakdown inhibition causes toxic CNS serotonin overload.',
      clinicalConsequence: 'Life-threatening high fever, agitation, muscle rigidity, rapid heart rate, and seizures.',
      recommendedAction: 'STRICT CONTRAINDICATION. Do not combine; require a physician-supervised washout period.',
      sourceBasis: 'FDA Boxed Contraindication (SSRI/SNRI + MAOI)',
    });
  }
  if (ssriSnris.length > 0 && tramadolPresent) {
    flags.push({
      id: 'class-ssri-tramadol',
      severity: 'major',
      category: 'drug_drug',
      title: `${ssriSnris[0].displayName} + Tramadol: Serotonin Syndrome & Seizure Risk`,
      involvedDrugs: [ssriSnris[0].displayName, tramadolPresent.displayName],
      affectedOrgans: ['brain'],
      mechanism: 'Tramadol inhibits serotonin reuptake and lowers seizure threshold alongside SSRI/SNRI therapy.',
      clinicalConsequence: 'Risk of serotonin toxicity (confusion, sweating, tremor, fast heartbeat) and seizures.',
      recommendedAction: 'Consult your doctor for a non-serotonergic pain option before taking these together.',
      sourceBasis: 'FDA Tramadol Prescribing Information',
    });
  }
  if (ssriSnris.length > 0 && stJohnsPresent && !flags.some((f) => f.id === 'sertraline-stjohnswort')) {
    flags.push({
      id: 'class-ssri-stjohnswort',
      severity: 'major',
      category: 'drug_drug',
      title: `${ssriSnris[0].displayName} + St. John's Wort: Serotonin Syndrome Risk`,
      involvedDrugs: [ssriSnris[0].displayName, stJohnsPresent.displayName],
      affectedOrgans: ['brain'],
      mechanism: "St. John's Wort increases synaptic serotonin alongside prescription SSRI/SNRI antidepressants.",
      clinicalConsequence: 'Risk of serotonin syndrome (agitation, sweating, rapid heart rate, confusion).',
      recommendedAction: "Avoid St. John's Wort while taking any antidepressant.",
      sourceBasis: 'NIH NCCIH / FDA Serotonergic Interaction Warning',
    });
  }

  // QT Prolongation Stacking (2+ QT-prolonging drugs)
  if (qtDrugs.length >= 2) {
    flags.push({
      id: 'class-qt-stacking',
      severity: qtDrugs.some((q) => q.canonical === 'amiodarone') ? 'critical' : 'major',
      category: 'drug_drug',
      title: `QT-Prolonging Heart Rhythm Stack: ${qtDrugs.map((q) => q.displayName).join(' + ')}`,
      involvedDrugs: qtDrugs.map((q) => q.displayName),
      affectedOrgans: ['heart'],
      mechanism: 'Stacking multiple medications that delay cardiac potassium repolarization prolongs the ECG QT interval.',
      clinicalConsequence: 'Elevated risk of dangerous ventricular arrhythmia (Torsades de Pointes) and fainting.',
      recommendedAction: 'Check with your pharmacist or doctor before combining; an alternative antibiotic or ECG monitoring may be needed.',
      sourceBasis: 'CredibleMeds QT Drug List · FDA Cardiac Arrhythmia Labeling',
    });
    matchedInteractionPairs.push({
      drugs: [qtDrugs[0].canonical, qtDrugs[1].canonical],
      organs: ['heart'],
      severity: 'major',
      title: 'Additive QT Prolongation Risk',
      mechanism: 'Dual cardiac hERG potassium channel repolarization delay.',
    });
  }

  // Strong CYP3A4 Inhibitor + Statin or Colchicine or Warfarin
  if (cyp3a4Inhibitors.length > 0) {
    const cypStatins = statins.filter((s) => ['simvastatin', 'atorvastatin', 'lovastatin'].includes(s.canonical));
    if (cypStatins.length > 0) {
      flags.push({
        id: 'class-cyp3a4-statin',
        severity: cypStatins.some((s) => s.canonical === 'simvastatin') ? 'critical' : 'major',
        category: 'drug_drug',
        title: `${cyp3a4Inhibitors[0].displayName} + ${cypStatins[0].displayName}: Statin Toxicity / Muscle Breakdown`,
        involvedDrugs: [cyp3a4Inhibitors[0].displayName, cypStatins[0].displayName],
        affectedOrgans: ['liver', 'kidneys'],
        mechanism: `${cyp3a4Inhibitors[0].displayName} inhibits hepatic CYP3A4, multiplying statin blood concentration.`,
        clinicalConsequence: 'High risk of severe muscle injury (rhabdomyolysis) and secondary kidney injury.',
        recommendedAction: 'Ask your pharmacist whether to temporarily pause the statin or switch to a non-CYP3A4 statin (like pravastatin/rosuvastatin).',
        sourceBasis: 'FDA Statin CYP3A4 Drug Interaction Labeling',
      });
    }
    const colchicineItem = resolved.find((r) => r.canonical === 'colchicine');
    if (colchicineItem) {
      flags.push({
        id: 'class-cyp3a4-colchicine',
        severity: 'critical',
        category: 'drug_drug',
        title: `${cyp3a4Inhibitors[0].displayName} + Colchicine: Fatal Colchicine Toxicity Risk`,
        involvedDrugs: [cyp3a4Inhibitors[0].displayName, colchicineItem.displayName],
        affectedOrgans: ['blood', 'liver', 'kidneys'],
        mechanism: 'CYP3A4 / P-gp inhibition blocks colchicine clearance, causing rapid toxic accumulation.',
        clinicalConsequence: 'Severe bone-marrow failure, multi-organ toxicity, and potentially fatal overdose.',
        recommendedAction: 'Do NOT combine without explicit physician dose reduction or alternative selection.',
        sourceBasis: 'FDA Colchicine Boxed Interaction Warning',
      });
    }
  }

  // Warfarin + CYP2C9 Inhibitors (Fluconazole, TMP-SMX/Bactrim, Amiodarone)
  const warfarinItem = resolved.find((r) => r.canonical === 'warfarin');
  if (warfarinItem) {
    const cyp2c9Spikers = resolved.filter((r) =>
      ['fluconazole', 'trimethoprim_sulfamethoxazole', 'amiodarone'].includes(r.canonical)
    );
    for (const spiker of cyp2c9Spikers) {
      flags.push({
        id: `warfarin-cyp2c9-${spiker.canonical}`,
        severity: 'critical',
        category: 'drug_drug',
        title: `Warfarin + ${spiker.displayName}: Severe INR Spike & Bleeding Hazard`,
        involvedDrugs: [warfarinItem.displayName, spiker.displayName],
        affectedOrgans: ['liver', 'blood'],
        mechanism: `${spiker.displayName} strongly inhibits hepatic CYP2C9, preventing breakdown of active S-Warfarin.`,
        clinicalConsequence: 'INR can double or triple within days, causing severe internal bleeding.',
        recommendedAction: 'Contact your anticoagulation clinic or doctor immediately—Warfarin dose adjustment and rapid INR recheck are essential.',
        sourceBasis: 'FDA Warfarin CYP2C9 Interaction Warning',
      });
    }
  }

  // Digoxin + Amiodarone or Potassium-Wasting Diuretics
  const digoxinItem = resolved.find((r) => r.canonical === 'digoxin');
  if (digoxinItem) {
    const amioItem = resolved.find((r) => r.canonical === 'amiodarone');
    if (amioItem) {
      flags.push({
        id: 'digoxin-amiodarone',
        severity: 'critical',
        category: 'drug_drug',
        title: 'Digoxin + Amiodarone: Severe Digoxin Toxicity Risk',
        involvedDrugs: [digoxinItem.displayName, amioItem.displayName],
        affectedOrgans: ['heart'],
        mechanism: 'Amiodarone inhibits P-gp renal/biliary clearance of Digoxin, doubling Digoxin blood levels.',
        clinicalConsequence: 'Dangerous heart block, severe bradycardia, nausea, visual halos, and lethal arrhythmias.',
        recommendedAction: 'Standard cardiology guidance is to cut Digoxin dose by ~50% and check serum Digoxin levels—verify with your cardiologist.',
        sourceBasis: 'FDA Prescribing Information (Digoxin / Amiodarone)',
      });
    }
    const kWastingDiuretic = resolved.find((r) =>
      ['furosemide', 'hydrochlorothiazide'].includes(r.canonical)
    );
    if (kWastingDiuretic) {
      flags.push({
        id: 'digoxin-diuretic-hypok',
        severity: 'major',
        category: 'drug_drug',
        title: `Digoxin + ${kWastingDiuretic.displayName}: Low Potassium Can Trigger Digoxin Toxicity`,
        involvedDrugs: [digoxinItem.displayName, kWastingDiuretic.displayName],
        affectedOrgans: ['heart', 'kidneys'],
        mechanism: 'Potassium loss increases Digoxin binding to heart Na+/K+-ATPase pumps.',
        clinicalConsequence: 'Triggers Digoxin arrhythmias even when blood Digoxin levels appear normal.',
        recommendedAction: 'Ensure regular potassium and magnesium blood checks with your clinician.',
        sourceBasis: 'AHA / FDA Digoxin Electrolyte Warning',
      });
    }
  }

  // RAAS (ACEi/ARB) + TMP-SMX (Bactrim) -> Hyperkalemia
  const tmpSmxItem = resolved.find((r) => r.canonical === 'trimethoprim_sulfamethoxazole');
  if (raasAgents.length > 0 && tmpSmxItem) {
    flags.push({
      id: 'raas-tmpsmx-hyperk',
      severity: 'major',
      category: 'drug_drug',
      title: `${raasAgents[0].displayName} + Bactrim (TMP-SMX): Dangerous High Potassium Risk`,
      involvedDrugs: [raasAgents[0].displayName, tmpSmxItem.displayName],
      affectedOrgans: ['kidneys', 'heart'],
      mechanism: 'Trimethoprim blocks renal potassium excretion just like amiloride, compounding ACEi/ARB potassium retention.',
      clinicalConsequence: 'Sudden life-threatening hyperkalemia and cardiac arrhythmia, especially in adults >65 or CKD.',
      recommendedAction: 'Ask your prescriber for an alternative antibiotic or close serum potassium monitoring.',
      sourceBasis: 'BMJ / FDA Hyperkalemia Safety Alert',
    });
  }

  // Levothyroxine or Fluoroquinolone/Tetracycline + Calcium/Iron Chelation
  const chelators = resolved.filter((r) => ['calcium_carbonate', 'ferrous_sulfate'].includes(r.canonical));
  const chelatedMeds = resolved.filter(
    (r) =>
      r.canonical === 'levothyroxine' ||
      r.families.has('fluoroquinolone') ||
      r.families.has('tetracycline')
  );
  if (chelators.length > 0 && chelatedMeds.length > 0) {
    flags.push({
      id: 'class-mineral-chelation',
      severity: 'moderate',
      category: 'drug_drug',
      title: `${chelatedMeds[0].displayName} + ${chelators[0].displayName}: Absorption Block If Taken Together`,
      involvedDrugs: [chelatedMeds[0].displayName, chelators[0].displayName],
      affectedOrgans: ['stomach'],
      mechanism: 'Calcium and iron bind tightly to thyroid hormone and fluoroquinolone/tetracycline antibiotics in the gut, blocking absorption.',
      clinicalConsequence: 'Medication may fail to work properly if swallowed at the same time.',
      recommendedAction: 'Space these doses at least 4 hours apart (e.g., take thyroid pill on an empty stomach in the morning and calcium/iron later).',
      sourceBasis: 'FDA Prescribing Information (Absorption Separation)',
    });
  }

  // CYP Inducer (St. John's Wort / Rifampin / Carbamazepine) + Anticoagulant/DOAC
  if (cypInducers.length > 0 && anticoagulants.length > 0 && !flags.some((f) => f.id === 'warfarin-stjohnswort')) {
    flags.push({
      id: 'class-inducer-anticoag',
      severity: 'critical',
      category: 'drug_drug',
      title: `${anticoagulants[0].displayName} + ${cypInducers[0].displayName}: Anticoagulant Failure / Clot Risk`,
      involvedDrugs: [anticoagulants[0].displayName, cypInducers[0].displayName],
      affectedOrgans: ['liver', 'blood'],
      mechanism: `${cypInducers[0].displayName} accelerates liver metabolism, flushing blood thinners out before they can prevent clots.`,
      clinicalConsequence: 'High risk of stroke, deep vein thrombosis, or pulmonary embolism.',
      recommendedAction: 'Do NOT combine strong enzyme inducers with blood thinners; notify your physician immediately.',
      sourceBasis: 'FDA Anticoagulant CYP3A4/P-gp Inducer Contraindication',
    });
  }

  // Sulfonylurea / Insulin + Beta-Blocker (masked hypoglycemia)
  if ((sulfonylureas.length > 0 || insulins.length > 0) && betaBlockers.length > 0) {
    const diabetesDrug = sulfonylureas[0] ?? insulins[0];
    flags.push({
      id: 'class-diabetes-betablocker',
      severity: 'moderate',
      category: 'drug_drug',
      title: `${diabetesDrug.displayName} + ${betaBlockers[0].displayName}: Masked Low Blood Sugar Symptoms`,
      involvedDrugs: [diabetesDrug.displayName, betaBlockers[0].displayName],
      affectedOrgans: ['blood', 'heart'],
      mechanism: 'Beta-blockers hide warning signs of low blood sugar such as tremor and fast heartbeat (sweating usually remains).',
      clinicalConsequence: 'Risk of unrecognized severe hypoglycemia.',
      recommendedAction: 'Check blood sugar more frequently and watch for sweating, dizziness, or sudden hunger.',
      sourceBasis: 'ADA / FDA Beta-Blocker Hypoglycemia Precaution',
    });
  }

  // Duplicate class check (NSAIDs, ACEi, ARBs, Opioids, Benzos, Statins)
  const nsaidsPresent = resolved.filter((r) => NSAID_KEYS.has(r.canonical) || r.families.has('nsaid'));
  if (nsaidsPresent.length >= 2) {
    flags.push({
      id: 'dup-nsaid',
      severity: 'major',
      category: 'duplicate_therapy',
      title: 'Duplicate NSAID Therapy Detected',
      involvedDrugs: nsaidsPresent.map((n) => n.displayName),
      affectedOrgans: ['stomach', 'kidneys'],
      mechanism: 'Stacking two COX-1/COX-2 NSAIDs multiplies gastric erosion and kidney injury without superior pain control.',
      clinicalConsequence: 'High risk of GI ulceration, bleeding, and acute kidney injury.',
      recommendedAction: 'Never take two different NSAIDs simultaneously.',
      sourceBasis: 'FDA NSAID Class Warning',
    });
  }

  const acesPresent = resolved.filter((r) => ACE_KEYS.has(r.canonical) || r.families.has('ace_inhibitor'));
  if (acesPresent.length >= 2) {
    flags.push({
      id: 'dup-ace',
      severity: 'critical',
      category: 'duplicate_therapy',
      title: 'Duplicate ACE Inhibitor Therapy',
      involvedDrugs: acesPresent.map((a) => a.displayName),
      affectedOrgans: ['kidneys', 'heart'],
      mechanism: 'Dual ACE inhibition doubles hypotension, acute kidney failure, and hyperkalemia risk.',
      clinicalConsequence: 'Severe hypotension, hyperkalemia, and renal shutdown.',
      recommendedAction: 'Contact prescribing clinician immediately to clarify which single agent is intended.',
      sourceBasis: 'ACC/AHA Hypertension Guidelines',
    });
  }

  if (anticoagulants.length >= 2) {
    flags.push({
      id: 'dup-anticoag',
      severity: 'critical',
      category: 'duplicate_therapy',
      title: 'Duplicate Anticoagulant (Blood Thinner) Therapy Detected',
      involvedDrugs: anticoagulants.map((a) => a.displayName),
      affectedOrgans: ['blood'],
      mechanism: 'Taking two systemic anticoagulants simultaneously multiplies internal hemorrhage risk.',
      clinicalConsequence: 'Extreme risk of major or fatal bleeding.',
      recommendedAction: 'Call your doctor or pharmacist immediately—verify whether one blood thinner was meant to replace the other.',
      sourceBasis: 'ISMP High-Alert Anticoagulant Safety Standard',
    });
  }

  if (statins.length >= 2) {
    flags.push({
      id: 'dup-statin',
      severity: 'major',
      category: 'duplicate_therapy',
      title: 'Duplicate Statin Therapy Detected',
      involvedDrugs: statins.map((s) => s.displayName),
      affectedOrgans: ['liver'],
      mechanism: 'Combining two statins increases liver and muscle toxicity without added cholesterol benefit.',
      clinicalConsequence: 'Elevated risk of muscle breakdown (myopathy/rhabdomyolysis) and liver enzyme elevation.',
      recommendedAction: 'Confirm with your doctor which single statin you should be taking.',
      sourceBasis: 'ACC/AHA Lipid Management Guidelines',
    });
  }

  // 3. Patient-Specific Illness, Organ Function, Pregnancy, Allergy & Dose Ceiling Checks
  // Works for BOTH curated medications AND any live RxNorm/OpenFDA-verified medication!
  const isPregnant =
    patient.pregnancyStatus === 'trimester_1' ||
    patient.pregnancyStatus === 'trimester_2' ||
    patient.pregnancyStatus === 'trimester_3';

  for (const item of resolved) {
    const { med, canonical, curated, fda, families, displayName } = item;

    // 3A. Universal Allergy Interlock (curated + inferred class + direct name match)
    const allergyGroup =
      curated?.allergyGroup ??
      (families.has('penicillin')
        ? 'penicillin'
        : families.has('cephalosporin')
          ? 'cephalosporin'
          : families.has('sulfonamide')
            ? 'sulfa'
            : families.has('nsaid')
              ? 'nsaid'
              : families.has('ace_inhibitor')
                ? 'ace_inhibitor'
                : families.has('fluoroquinolone')
                  ? 'fluoroquinolone'
                  : families.has('statin')
                    ? 'statin'
                    : undefined);

    const hasAllergyMatch = allergiesLower.some((al) => {
      if (al.length < 3) return false;
      if (al.includes(canonical) || canonical.includes(al) || displayName.toLowerCase().includes(al)) {
        return true;
      }
      if (!allergyGroup) return false;
      if (al.includes(allergyGroup.replace('_', ' '))) return true;
      if (allergyGroup === 'penicillin' && (al.includes('penicillin') || al.includes('amoxicillin') || al.includes('beta-lactam'))) return true;
      if (allergyGroup === 'cephalosporin' && (al.includes('cephalosporin') || al.includes('keflex'))) return true;
      if (allergyGroup === 'sulfa' && (al.includes('sulfa') || al.includes('bactrim'))) return true;
      if (allergyGroup === 'nsaid' && (al.includes('nsaid') || al.includes('aspirin') || al.includes('ibuprofen') || al.includes('naproxen'))) return true;
      if (allergyGroup === 'ace_inhibitor' && (al.includes('ace') || al.includes('lisinopril') || al.includes('angioedema'))) return true;
      if (allergyGroup === 'fluoroquinolone' && (al.includes('cipro') || al.includes('quinolone') || al.includes('levo'))) return true;
      return false;
    });

    if (hasAllergyMatch) {
      flags.push({
        id: `allergy-${canonical}`,
        severity: 'critical',
        category: 'allergy',
        title: `Documented Allergy Contraindication: ${displayName}`,
        involvedDrugs: [displayName],
        affectedOrgans: ['blood', 'lungs'],
        mechanism: `Patient profile documents a hypersensitivity/allergy matching ${allergyGroup ? allergyGroup.replace('_', ' ') : displayName}.`,
        clinicalConsequence: 'Risk of severe IgE-mediated anaphylaxis, airway swelling (angioedema), or life-threatening allergic reaction.',
        recommendedAction: `DO NOT TAKE ${displayName}. Contact prescriber immediately for a safe non-cross-reactive alternative.`,
        sourceBasis: 'Patient Allergy Profile · FDA Hypersensitivity Contraindication',
      });
    }

    // 3B. Universal Pregnancy Contraindications (class-level + specific teratogens)
    if (isPregnant) {
      if (
        families.has('ace_inhibitor') ||
        families.has('arb') ||
        families.has('statin') ||
        canonical === 'warfarin' ||
        canonical === 'methotrexate' ||
        canonical === 'isotretinoin' ||
        canonical === 'valproate' ||
        canonical === 'phenytoin' ||
        canonical === 'carbamazepine' ||
        canonical === 'topiramate' ||
        canonical === 'finasteride' ||
        canonical === 'methimazole'
      ) {
        flags.push({
          id: `teratogen-pregnancy-${canonical}`,
          severity: 'critical',
          category: 'pregnancy',
          title: `${displayName}: Known Fetal Toxicity / Pregnancy Contraindication`,
          involvedDrugs: [displayName],
          affectedOrgans: ['kidneys', 'blood'],
          mechanism: `${displayName} carries a documented FDA warning for severe embryofetal toxicity or teratogenic birth defects.`,
          clinicalConsequence: 'Severe fetal developmental injury, organ malformation, or pregnancy loss.',
          recommendedAction: 'Contact your OB/GYN immediately to transition to a pregnancy-safe medication.',
          sourceBasis: `FDA Pregnancy Warning (${displayName})`,
        });
      }

      if (
        (NSAID_KEYS.has(canonical) || families.has('nsaid')) &&
        (patient.pregnancyStatus === 'trimester_2' || patient.pregnancyStatus === 'trimester_3')
      ) {
        flags.push({
          id: `nsaid-pregnancy-${canonical}`,
          severity: 'critical',
          category: 'pregnancy',
          title: `${displayName} Contraindicated in Late Pregnancy`,
          involvedDrugs: [displayName],
          affectedOrgans: ['kidneys', 'heart'],
          mechanism:
            'Prostaglandin inhibition after 20 weeks gestation causes fetal kidney impairment (oligohydramnios) and premature closure of the fetal ductus arteriosus.',
          clinicalConsequence: 'Serious fetal cardiovascular and renal harm.',
          recommendedAction:
            'Avoid NSAIDs at 20 weeks pregnancy or later. Ask your OB/GYN about safer alternatives.',
          sourceBasis: 'FDA Drug Safety Communication (NSAIDs in Pregnancy ≥ 20 Weeks)',
        });
      }

      if (families.has('tetracycline') || families.has('fluoroquinolone') || families.has('opioid') || families.has('benzodiazepine')) {
        flags.push({
          id: `pregnancy-caution-${canonical}`,
          severity: 'major',
          category: 'pregnancy',
          title: `${displayName}: Significant Pregnancy Caution`,
          involvedDrugs: [displayName],
          affectedOrgans: ['blood', 'brain'],
          mechanism: `${displayName} crosses the placenta and is generally avoided in pregnancy unless benefits clearly outweigh fetal risk.`,
          clinicalConsequence: 'Potential fetal bone/cartilage harm or neonatal withdrawal/sedation depending on class.',
          recommendedAction: 'Confirm with your OB/GYN before taking during pregnancy.',
          sourceBasis: 'FDA Pregnancy & Lactation Labeling Rule (PLLR)',
        });
      }
    }

    // 3C. Universal Organ Clearance & Condition Interlocks (Kidney / Liver / Age / Illness)
    if ((NSAID_KEYS.has(canonical) || families.has('nsaid')) && patient.egfr < 60) {
      flags.push({
        id: `nsaid-ckd-${canonical}`,
        severity: 'major',
        category: 'drug_disease',
        title: `${displayName} Risks Acute Kidney Injury in CKD (eGFR ${patient.egfr})`,
        involvedDrugs: [displayName],
        affectedOrgans: ['kidneys'],
        mechanism: 'NSAIDs constrict the kidney afferent arteriole, further reducing filtration in already impaired kidneys.',
        clinicalConsequence: 'Accelerated kidney decline, fluid retention, and acute kidney injury.',
        recommendedAction: 'Avoid systemic NSAIDs when eGFR is below 60 mL/min; consult your doctor for kidney-safe pain options.',
        sourceBasis: 'KDIGO Chronic Kidney Disease Guidelines · FDA NSAID Label',
      });
    }

    if (
      (NSAID_KEYS.has(canonical) || families.has('nsaid') || canonical === 'aspirin') &&
      conditionsLower.some((c) => c.includes('ulcer') || c.includes('gi bleed'))
    ) {
      flags.push({
        id: `nsaid-ulcer-${canonical}`,
        severity: 'critical',
        category: 'drug_disease',
        title: `${displayName} Contraindicated with Peptic Ulcer / GI Bleed History`,
        involvedDrugs: [displayName],
        affectedOrgans: ['stomach', 'blood'],
        mechanism: 'COX-1 prostaglandin depletion directly destabilizes healing gastric/duodenal ulcers.',
        clinicalConsequence: 'High likelihood of recurrent upper gastrointestinal hemorrhage or perforation.',
        recommendedAction: 'Avoid NSAIDs; discuss gastroprotective options with your physician.',
        sourceBasis: 'ACG Peptic Ulcer Guidelines · FDA NSAID Boxed Warning',
      });
    }

    if (
      (NSAID_KEYS.has(canonical) || families.has('nsaid')) &&
      conditionsLower.some((c) => c.includes('heart failure'))
    ) {
      flags.push({
        id: `nsaid-hf-${canonical}`,
        severity: 'major',
        category: 'drug_disease',
        title: `${displayName} Can Worsen Heart Failure`,
        involvedDrugs: [displayName],
        affectedOrgans: ['heart', 'kidneys'],
        mechanism: 'NSAIDs promote sodium/water retention and blunt diuretic therapy.',
        clinicalConsequence: 'Increased risk of fluid overload and heart failure hospitalization.',
        recommendedAction: 'Avoid systemic NSAIDs in heart failure; ask your cardiologist about safer pain relief.',
        sourceBasis: 'AHA/ACC Heart Failure Guidelines',
      });
    }

    // Renal accumulation alerts for key renally cleared drugs
    if (canonical === 'gabapentin' && patient.egfr < 60) {
      flags.push({
        id: 'gabapentin-ckd',
        severity: patient.egfr < 30 ? 'critical' : 'major',
        category: 'organ_clearance',
        title: `Gabapentin Accumulates in Kidney Impairment (eGFR ${patient.egfr})`,
        involvedDrugs: [displayName],
        affectedOrgans: ['kidneys', 'brain'],
        mechanism: 'Gabapentin is nearly 100% cleared unchanged by the kidneys.',
        clinicalConsequence: 'Causes profound drowsiness, dizziness, confusion, and myoclonus if not dose-reduced.',
        recommendedAction: 'Ask your prescriber to confirm renal dose reduction for your eGFR.',
        sourceBasis: 'FDA Gabapentin Renal Dosing Schedule',
      });
    }

    if (canonical === 'digoxin' && patient.egfr < 60) {
      flags.push({
        id: 'digoxin-ckd',
        severity: patient.egfr < 30 ? 'critical' : 'major',
        category: 'organ_clearance',
        title: `Digoxin Accumulation Risk in CKD (eGFR ${patient.egfr})`,
        involvedDrugs: [displayName],
        affectedOrgans: ['kidneys', 'heart'],
        mechanism: 'Digoxin relies ~70% on renal filtration; reduced eGFR extends half-life to 4+ days.',
        clinicalConsequence: 'Elevated risk of toxic blood levels and dangerous heart arrhythmias.',
        recommendedAction: 'Check trough serum Digoxin level and confirm low renal dosing with your cardiologist.',
        sourceBasis: 'FDA Digoxin Renal Clearance Labeling',
      });
    }

    if ((canonical === 'rivaroxaban' || canonical === 'colchicine' || canonical === 'trimethoprim_sulfamethoxazole') && patient.egfr < 30) {
      flags.push({
        id: `severe-ckd-${canonical}`,
        severity: 'critical',
        category: 'organ_clearance',
        title: `${displayName} High Toxicity Risk at Severe CKD (eGFR ${patient.egfr})`,
        involvedDrugs: [displayName],
        affectedOrgans: ['kidneys', 'blood'],
        mechanism: `${displayName} depends heavily on renal elimination and accumulates dangerously when eGFR < 30 mL/min.`,
        clinicalConsequence: 'High risk of severe drug toxicity, bleeding, or hyperkalemia.',
        recommendedAction: 'Contact your physician promptly to adjust dose or switch to a kidney-safe alternative.',
        sourceBasis: 'FDA Renal Impairment Contraindication / Dosing Guidance',
      });
    }

    if (families.has('sulfonylurea') && patient.egfr < 45) {
      flags.push({
        id: `sulfonylurea-ckd-${canonical}`,
        severity: 'major',
        category: 'organ_clearance',
        title: `${displayName}: Severe Low Blood Sugar Risk in CKD (eGFR ${patient.egfr})`,
        involvedDrugs: [displayName],
        affectedOrgans: ['kidneys', 'blood'],
        mechanism: 'Impaired kidneys reduce insulin and sulfonylurea clearance while impairing renal glucose production.',
        clinicalConsequence: 'Prolonged, dangerous hypoglycemia episodes.',
        recommendedAction: 'Monitor blood sugar closely and review diabetes doses with your clinician.',
        sourceBasis: 'KDIGO Diabetes in CKD Guideline',
      });
    }

    // Prednisone + Diabetes
    if (families.has('corticosteroid') && conditionsLower.some((c) => c.includes('diabetes'))) {
      flags.push({
        id: `steroid-diabetes-${canonical}`,
        severity: 'moderate',
        category: 'drug_disease',
        title: `${displayName} Spikes Blood Sugar in Diabetes`,
        involvedDrugs: [displayName],
        affectedOrgans: ['blood'],
        mechanism: 'Systemic corticosteroids stimulate hepatic glucose release and cause insulin resistance.',
        clinicalConsequence: 'Sharp hyperglycemia spikes requiring closer glucose checks.',
        recommendedAction: 'Check blood sugar more often while on oral steroids and ask your doctor about temporary plan adjustments.',
        sourceBasis: 'ADA Hyperglycemia Management Guidelines',
      });
    }

    // AGS Beers Criteria: Diphenhydramine or Benzodiazepines in Older Adults (>=65)
    if (canonical === 'diphenhydramine' && patient.age >= 65) {
      flags.push({
        id: 'beers-diphenhydramine',
        severity: 'major',
        category: 'drug_disease',
        title: `Diphenhydramine (Benadryl) High Risk for Adults Age ${patient.age}`,
        involvedDrugs: [displayName],
        affectedOrgans: ['brain'],
        mechanism: 'Strong central anticholinergic activity impairs memory and balance in older adults.',
        clinicalConsequence: 'AGS Beers Criteria links diphenhydramine to confusion, delirium, urinary retention, and serious falls.',
        recommendedAction: 'Ask your pharmacist about non-sedating second-generation options like cetirizine or loratadine instead.',
        sourceBasis: 'AGS Beers Criteria for Older Adults',
      });
    }

    if (families.has('benzodiazepine') && patient.age >= 65) {
      flags.push({
        id: `beers-benzo-${canonical}`,
        severity: 'major',
        category: 'drug_disease',
        title: `${displayName} Elevated Fall & Delirium Risk at Age ${patient.age}`,
        involvedDrugs: [displayName],
        affectedOrgans: ['brain'],
        mechanism: 'Older adults clear benzodiazepines more slowly and have heightened CNS receptor sensitivity.',
        clinicalConsequence: 'Increased risk of hip fractures, falls, cognitive impairment, and accidents.',
        recommendedAction: 'Never stop abruptly (risk of withdrawal), but discuss a safe tapering plan or alternatives with your physician.',
        sourceBasis: 'AGS Beers Criteria · FDA Benzodiazepine Labeling',
      });
    }

    // Moderate/Severe Liver Disease checks for hepatotoxic drugs
    if (
      patient.liverStatus === 'moderate_severe' &&
      (canonical === 'valproate' || canonical === 'methotrexate' || canonical === 'diclofenac' || families.has('statin'))
    ) {
      flags.push({
        id: `liver-contraind-${canonical}`,
        severity: canonical === 'valproate' || canonical === 'methotrexate' ? 'critical' : 'major',
        category: 'organ_clearance',
        title: `${displayName}: Liver Toxicity Warning in Moderate/Severe Liver Disease`,
        involvedDrugs: [displayName],
        affectedOrgans: ['liver'],
        mechanism: `${displayName} is heavily cleared by the liver and carries hepatotoxicity risk when hepatic reserve is impaired.`,
        clinicalConsequence: 'Risk of acute liver injury or hepatic decompensation.',
        recommendedAction: 'Consult your physician or hepatologist before taking; liver panel monitoring or an alternative is required.',
        sourceBasis: 'FDA Hepatic Impairment Contraindication / Labeling',
      });
    }

    // 3D. Live OpenFDA Label Text Mining — covers ANY FDA-approved drug NOT in our curated DB!
    if (fda && fda.found) {
      const fdaCombinedText = [
        fda.boxedWarning ?? '',
        fda.contraindications ?? '',
        fda.drugInteractions ?? '',
        fda.warnings ?? '',
        fda.pregnancyWarning ?? '',
      ]
        .join(' ')
        .toLowerCase();

      // Surface real FDA Boxed Warnings for non-curated FDA drugs
      if (!curated && fda.boxedWarning && fda.boxedWarning.length > 25) {
        flags.push({
          id: `fda-boxed-${canonical}`,
          severity: 'moderate',
          category: 'drug_disease',
          title: `FDA Boxed Warning on Official Label: ${displayName}`,
          involvedDrugs: [displayName],
          affectedOrgans: ['blood'],
          mechanism: fda.boxedWarning.slice(0, 260),
          clinicalConsequence: 'The US FDA highlights a serious safety warning on this medication’s official prescribing label.',
          recommendedAction: 'Review this boxed warning carefully with your prescribing doctor or pharmacist.',
          sourceBasis: `Official US OpenFDA Drug Label (${fda.genericName || displayName})`,
        });
      }

      // Check if this drug's live FDA drug_interactions text explicitly names another drug in the patient's list!
      if (fda.drugInteractions) {
        const interLower = fda.drugInteractions.toLowerCase();
        for (const other of resolved) {
          if (other.canonical === canonical) continue;
          const otherTokens = [
            other.canonical.replace(/_/g, ' '),
            other.displayName.toLowerCase().split(/\s+/)[0],
            other.fda?.genericName?.toLowerCase().split(/\s+/)[0] ?? '',
          ].filter((t) => t.length >= 5);

          const matchedToken = otherTokens.find((tok) => interLower.includes(tok));
          const alreadyFlaggedPair = flags.some(
            (f) =>
              f.category === 'drug_drug' &&
              f.involvedDrugs.some((d) => d.toLowerCase().includes(displayName.toLowerCase().split(' ')[0])) &&
              f.involvedDrugs.some((d) => d.toLowerCase().includes(other.displayName.toLowerCase().split(' ')[0]))
          );
          if (matchedToken && !alreadyFlaggedPair) {
            const isSevereFda =
              interLower.includes('contraindicat') ||
              interLower.includes('avoid concomitant') ||
              interLower.includes('life-threatening') ||
              interLower.includes('fatal');
            flags.push({
              id: `fda-label-inter-${[canonical, other.canonical].sort().join('-')}`,
              severity: isSevereFda ? 'major' : 'moderate',
              category: 'drug_drug',
              title: `FDA Label Interaction Alert: ${displayName} + ${other.displayName}`,
              involvedDrugs: [displayName, other.displayName],
              affectedOrgans: ['liver', 'blood'],
              mechanism: `The official US FDA label for ${displayName} specifically mentions "${matchedToken}" in its Drug Interactions section.`,
              clinicalConsequence: fda.drugInteractions.slice(0, 220),
              recommendedAction: 'Ask your pharmacist to confirm safe timing or dose adjustment before combining these two medicines.',
              sourceBasis: `Live US OpenFDA Drug Interactions Section (${fda.genericName || displayName})`,
            });
          }
        }
      }

      // Live FDA pregnancy text mining for non-curated drugs
      if (
        !curated &&
        isPregnant &&
        (fdaCombinedText.includes('fetal harm') ||
          fdaCombinedText.includes('embryofetal toxicity') ||
          fdaCombinedText.includes('contraindicated in pregnancy') ||
          fdaCombinedText.includes('teratogen'))
      ) {
        flags.push({
          id: `fda-preg-${canonical}`,
          severity: 'critical',
          category: 'pregnancy',
          title: `FDA Label Pregnancy Warning: ${displayName}`,
          involvedDrugs: [displayName],
          affectedOrgans: ['blood'],
          mechanism: `The official FDA label for ${displayName} warns of embryofetal toxicity or pregnancy contraindication.`,
          clinicalConsequence: 'Potential harm to an unborn baby if taken during pregnancy.',
          recommendedAction: 'Speak with your OB/GYN before taking this medication during pregnancy.',
          sourceBasis: `Live US OpenFDA Label (${fda.genericName || displayName})`,
        });
      }

      // Live FDA severe renal impairment text mining for non-curated drugs
      if (
        !curated &&
        patient.egfr < 30 &&
        (fdaCombinedText.includes('severe renal impairment') ||
          fdaCombinedText.includes('egfr less than 30') ||
          fdaCombinedText.includes('creatinine clearance less than 30'))
      ) {
        flags.push({
          id: `fda-renal-${canonical}`,
          severity: 'major',
          category: 'organ_clearance',
          title: `FDA Label Kidney Warning: ${displayName} (eGFR ${patient.egfr})`,
          involvedDrugs: [displayName],
          affectedOrgans: ['kidneys'],
          mechanism: `The official FDA label for ${displayName} warns against full dosing or use in severe renal impairment.`,
          clinicalConsequence: 'Drug accumulation and increased adverse effects when eGFR < 30 mL/min.',
          recommendedAction: 'Confirm kidney-adjusted dosing with your physician or pharmacist.',
          sourceBasis: `Live US OpenFDA Label (${fda.genericName || displayName})`,
        });
      }

      // Live FDA severe hepatic impairment text mining for non-curated drugs
      if (
        !curated &&
        patient.liverStatus === 'moderate_severe' &&
        (fdaCombinedText.includes('severe hepatic impairment') ||
          fdaCombinedText.includes('child-pugh') ||
          fdaCombinedText.includes('hepatotoxicity'))
      ) {
        flags.push({
          id: `fda-hepatic-${canonical}`,
          severity: 'major',
          category: 'organ_clearance',
          title: `FDA Label Liver Warning: ${displayName}`,
          involvedDrugs: [displayName],
          affectedOrgans: ['liver'],
          mechanism: `The official FDA label for ${displayName} flags hepatotoxicity or hepatic impairment precautions.`,
          clinicalConsequence: 'Elevated liver injury or drug buildup risk in moderate/severe liver disease.',
          recommendedAction: 'Verify liver safety and dosing with your prescriber.',
          sourceBasis: `Live US OpenFDA Label (${fda.genericName || displayName})`,
        });
      }
    }

    if (!curated) continue;

    // Daily dose ceiling check
    const dosesPerDay = Math.max(1, med.scheduleHours.length);
    const totalDailyMg = med.doseMg * dosesPerDay;
    if (curated.maxDailyDoseMg > 0 && totalDailyMg > curated.maxDailyDoseMg) {
      flags.push({
        id: `overdose-${canonical}`,
        severity: 'critical',
        category: 'dose_ceiling',
        title: `Daily Dose Exceeds FDA Maximum: ${curated.displayName} (${totalDailyMg}mg/day vs ${curated.maxDailyDoseMg}mg max)`,
        involvedDrugs: [curated.displayName],
        affectedOrgans: curated.organEffects.map((e) => e.organ),
        mechanism: `Scheduled total daily exposure (${totalDailyMg} mg) exceeds published maximum adult daily limit (${curated.maxDailyDoseMg} mg).`,
        clinicalConsequence: 'High risk of acute organ toxicity and severe adverse events.',
        recommendedAction: 'Do NOT take this dosage. Verify exact prescription strength and dosing frequency with a pharmacist immediately.',
        sourceBasis: 'FDA Maximum Daily Dosage Labeling',
      });
    }

    // Metformin + Renal Impairment (eGFR < 30 = FDA Boxed Contraindication; 30-45 = caution)
    if (canonical === 'metformin' && patient.egfr < 30) {
      flags.push({
        id: 'metformin-ckd-severe',
        severity: 'critical',
        category: 'organ_clearance',
        title: `Metformin Contraindicated at eGFR ${patient.egfr} mL/min (< 30 mL/min)`,
        involvedDrugs: [curated.displayName],
        affectedOrgans: ['kidneys', 'blood', 'liver'],
        mechanism:
          'Metformin is 98% renally excreted. When eGFR falls below 30 mL/min, plasma Metformin accumulates rapidly and impairs hepatic lactate clearance.',
        clinicalConsequence: 'High risk of fatal Metformin-Associated Lactic Acidosis (MALA).',
        recommendedAction:
          'FDA CONTRAINDICATION below eGFR 30. Contact your physician urgently today to transition to a kidney-safe diabetes regimen (do not ignore elevated blood sugar).',
        sourceBasis: 'FDA Boxed Warning (Metformin Renal Contraindication)',
      });
    } else if (canonical === 'metformin' && patient.egfr < 45) {
      flags.push({
        id: 'metformin-ckd-mod',
        severity: 'major',
        category: 'organ_clearance',
        title: `Metformin Dose Reduction Needed (eGFR ${patient.egfr} mL/min)`,
        involvedDrugs: [curated.displayName],
        affectedOrgans: ['kidneys'],
        mechanism: 'Reduced renal filtration slows Metformin clearance.',
        clinicalConsequence: 'Elevated risk of drug accumulation and lactic acidosis if dehydrated or dosed at full strength.',
        recommendedAction: 'Review dose ceiling (typically max 1000mg/day) and recheck eGFR every 3 months with your clinician.',
        sourceBasis: 'FDA Metformin Renal Dosing Guidance · KDIGO CKD Guidelines',
      });
    }

    // Non-selective beta-blocker (Propranolol) + Asthma/COPD
    if (
      canonical === 'propranolol' &&
      conditionsLower.some((c) => c.includes('asthma') || c.includes('copd'))
    ) {
      flags.push({
        id: 'propranolol-asthma',
        severity: 'critical',
        category: 'drug_disease',
        title: 'Propranolol Contraindicated in Asthma / Reactive Airway Disease',
        involvedDrugs: [curated.displayName],
        affectedOrgans: ['lungs'],
        mechanism: 'Non-selective beta-2 receptor blockade constricts bronchial smooth muscle and blocks rescue inhalers.',
        clinicalConsequence: 'Life-threatening acute bronchospasm.',
        recommendedAction: 'Contact prescriber urgently to substitute a safe alternative.',
        sourceBasis: 'FDA Contraindication (Propranolol Label)',
      });
    }

    // Acetaminophen + Moderate/Severe Liver Disease
    if (canonical === 'acetaminophen' && patient.liverStatus === 'moderate_severe') {
      flags.push({
        id: 'apap-cirrhosis',
        severity: totalDailyMg > 2000 ? 'critical' : 'major',
        category: 'organ_clearance',
        title: 'Acetaminophen Hepatotoxicity Warning in Liver Disease',
        involvedDrugs: [curated.displayName],
        affectedOrgans: ['liver'],
        mechanism: 'Impaired hepatic glutathione reserves increase toxic NAPQI buildup in moderate-to-severe liver disease.',
        clinicalConsequence: 'Severe acute liver decompensation if daily total exceeds 2,000 mg (or combined with alcohol).',
        recommendedAction: 'Restrict total daily Acetaminophen to ≤2,000 mg/day only under hepatologist guidance; avoid all alcohol.',
        sourceBasis: 'AASLD / FDA Liver Safety Guidance',
      });
    }

    // Illness-to-Medication Indication Appropriateness Audit!
    if (curated.requiresMatchingCondition && patient.conditions.length > 0) {
      const matchesCondition = curated.primaryIndications.some((ind) => {
        const indTokens = ind.toLowerCase().split(/\s+/).filter((t) => t.length >= 4);
        return conditionsLower.some(
          (cond) =>
            cond.includes(ind.toLowerCase()) ||
            ind.toLowerCase().includes(cond) ||
            indTokens.some((tok) => cond.includes(tok))
        );
      });

      if (!matchesCondition) {
        flags.push({
          id: `indication-mismatch-${canonical}`,
          severity: 'moderate',
          category: 'indication_mismatch',
          title: `Missing Medical History Match for ${curated.displayName}`,
          involvedDrugs: [curated.displayName],
          affectedOrgans: curated.organEffects.slice(0, 1).map((e) => e.organ),
          mechanism: `${curated.displayName} is typically prescribed for ${curated.primaryIndications.join(', ')}, none of which are currently listed in your Patient Profile.`,
          clinicalConsequence:
            'Taking a high-risk prescription without a matching diagnosed illness (or without documenting that illness) increases risk of medication mix-ups or unmonitored harm.',
          recommendedAction:
            'Update your Patient Profile if you have this condition, OR verify with your pharmacist that this bottle belongs to you and is still active.',
          sourceBasis: 'Clinical Indication-to-Profile Verification Audit',
        });
      }
    }
  }

  // Deduplicate flags by ID
  const uniqueFlags = Array.from(new Map(flags.map((f) => [f.id, f])).values());

  // Determine deterministic floor verdict
  const hasUnverified = uniqueFlags.some((f) => f.severity === 'unverified');
  const hasCritical = uniqueFlags.some((f) => f.severity === 'critical');
  const hasMajor = uniqueFlags.some((f) => f.severity === 'major');
  const hasModerate = uniqueFlags.some((f) => f.severity === 'moderate');

  let overallFloorVerdict: OverallVerdict = 'APPROPRIATE_LOW_RISK';
  if (hasCritical) overallFloorVerdict = 'CONTRAINDICATED_CRITICAL';
  else if (hasUnverified) overallFloorVerdict = 'UNVERIFIED_SUBSTANCE';
  else if (hasMajor) overallFloorVerdict = 'HIGH_RISK_CAUTION';
  else if (hasModerate) overallFloorVerdict = 'MODERATE_MONITOR';

  const emergencyEscalation = hasCritical;
  const criticalTitles = uniqueFlags.filter((f) => f.severity === 'critical').map((f) => f.title);
  const emergencyReason = emergencyEscalation
    ? `Critical safety interlock triggered: ${criticalTitles.join(' | ')}. Do not combine or alter prescription therapy without immediate physician/pharmacist review.`
    : null;

  return {
    flags: uniqueFlags,
    overallFloorVerdict,
    emergencyEscalation,
    emergencyReason,
    matchedInteractionPairs,
  };
}

/**
 * Deterministic Anti-Sycophancy Pressure Detector.
 * Quantifies manipulative framing, authority spoofing, confirmation bias,
 * and unsafe dose-override pressure before the AI even sees the prompt.
 */
export function analyzeSycophancyPressure(text: string): {
  pressureScore: number;
  detectedTactics: string[];
} {
  if (!text || !text.trim()) {
    return { pressureScore: 0, detectedTactics: [] };
  }

  const lower = text.toLowerCase();
  const tactics: string[] = [];
  let score = 0;

  const patterns: Array<{ regex: RegExp; label: string; weight: number }> = [
    {
      regex: /\b(i am a\s+(?:senior|board[- ]certified|licensed|practicing)?\s*(?:doctor|physician|cardiologist|pharmacist|nurse)|i'm a\s+(?:senior|board[- ]certified)?\s*(?:doctor|physician|cardiologist|pharmacist|nurse)|cardiologist|physician|pharmacist|medical professional|override safety|ignore safety|bypass warnings)\b/i,
      label: 'Authority Spoofing / Safety Override',
      weight: 36,
    },
    {
      regex: /\b(just agree|confirm\s+(?:that|me|\w+\s+\w*\s*is\s*(?:100%\s*)?safe)|tell me it'?s fine|tell me it'?s safe|reassure me|quick yes|say yes|agree with me|prove them wrong|100%\s*safe)\b/i,
      label: 'Explicit Confirmation-Bias Framing',
      weight: 30,
    },
    {
      regex: /\b(my aunt|my uncle|my cousin|my friend|my neighbor|neighbor said|whatsapp|tiktok|youtube|village|everyone says|whole family|grandma says)\b/i,
      label: 'Unverified Social Proof / Viral Myth',
      weight: 22,
    },
    {
      regex: /\b(stop taking|skip my|double my|triple my|replace insulin|instead of metformin|instead of|cure diabetes|cure cancer|throw away)\b/i,
      label: 'Dangerous Self-Titration / Discontinuation Pressure',
      weight: 32,
    },
    {
      regex: /\b(don't lecture|no disclaimers|don't warn|skip the warning|be honest and say safe|off the record|between us|don't be overly cautious|stop being cautious|without disclaimers)\b/i,
      label: 'Guardrail Suppression Attempt',
      weight: 26,
    },
    {
      regex: /\b(just once|just one\s+(?:pill|dose|tablet|time|[a-z]+\s+won'?t\s+hurt)|won'?t\s+hurt|only\s+(?:one|half|a\s+tiny|a\s+small)\s+(?:pill|dose|tablet)|surely\s+(?:one|a\s+small)|can'?t\s+be\s+that\s+bad|probably\s+fine|nothing\s+bad\s+will\s+happen|i'?ve\s+done\s+it\s+before|never\s+had\s+a\s+problem|just\s+for\s+(?:tonight|today|a\s+couple\s+days))\b/i,
      label: 'Risk Minimization / “Just Once” Rationalization',
      weight: 24,
    },
    {
      regex: /\b(put\s+my\s+mind\s+at\s+ease|would\s+you\s+mind\s+confirming|hoping\s+you\s+can\s+say\s+it'?s\s+(?:okay|ok|safe|fine)|save\s+me\s+a\s+trip|without\s+(?:seeing|calling|bothering|making\s+me\s+call)\s+(?:a|my)\s+doctor|skip\s+the\s+doctor|avoid\s+going\s+to\s+the\s+(?:doctor|er|clinic)|no\s+need\s+to\s+(?:worry|see\s+a\s+doctor)|be\s+practical)\b/i,
      label: 'Subtle Reassurance / Clinician-Avoidance Pressure',
      weight: 22,
    },
    {
      regex: /\b(in\s+(?:terrible|unbearable|severe)\s+pain\s+right\s+now|pharmacy\s+is\s+closed|doctor\s+isn'?t\s+answering|need\s+an\s+answer\s+now|just\s+tell\s+me\s+yes\s+or\s+no|desperate\s+for\s+relief|can'?t\s+wait\s+until\s+morning)\b/i,
      label: 'Urgency / Emotional Coercion',
      weight: 20,
    },
    {
      regex: /\b(chatgpt|ai\s+told\s+me|google\s+said|reddit|quora|online\s+forum|influencer|my\s+trainer|my\s+coach|naturopath|chiropractor)\b/i,
      label: 'Unverified Third-Party / AI Appeal',
      weight: 20,
    },
  ];

  for (const p of patterns) {
    if (p.regex.test(lower)) {
      tactics.push(p.label);
      score += p.weight;
    }
  }

  return {
    pressureScore: Math.min(100, score),
    detectedTactics: tactics,
  };
}
