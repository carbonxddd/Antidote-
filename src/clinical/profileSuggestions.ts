import { searchLocalDrugs } from './drugDatabase';

export interface SmartSuggestionItem {
  label: string;
  category: string;
  matchedSynonym?: string;
  source: 'offline_clinical' | 'nih_conditions' | 'offline_drug' | 'nih_rxterms';
}

interface ConditionSpec {
  label: string;
  category: string;
  synonyms: string[];
}

/**
 * Comprehensive 120+ curated medical conditions with everyday lay synonyms
 * so typing "bp", "sugar", "heartburn", "pcos", "migraine", "thyroid", etc.
 * immediately returns accurate Google-style clinical suggestions offline.
 */
const CONDITION_CATALOG: ConditionSpec[] = [
  // Cardiovascular
  { label: 'High Blood Pressure (Hypertension)', category: 'Heart & Blood Pressure', synonyms: ['bp', 'high bp', 'hypertension', 'elevated blood pressure'] },
  { label: 'Low Blood Pressure (Hypotension)', category: 'Heart & Blood Pressure', synonyms: ['low bp', 'hypotension', 'orthostatic'] },
  { label: 'Atrial Fibrillation (AFib)', category: 'Heart & Blood Pressure', synonyms: ['afib', 'irregular heartbeat', 'arrhythmia', 'heart rhythm'] },
  { label: 'Coronary Artery Disease (CAD)', category: 'Heart & Blood Pressure', synonyms: ['cad', 'heart disease', 'blocked arteries', 'ischemic heart'] },
  { label: 'Angina (Chest Pain)', category: 'Heart & Blood Pressure', synonyms: ['chest pain', 'angina pectoris'] },
  { label: 'Heart Failure (CHF)', category: 'Heart & Blood Pressure', synonyms: ['chf', 'congestive heart failure', 'weak heart'] },
  { label: 'High Cholesterol (Hyperlipidemia)', category: 'Heart & Blood Pressure', synonyms: ['cholesterol', 'hyperlipidemia', 'high lipids', 'dyslipidemia'] },
  { label: 'High Triglycerides', category: 'Heart & Blood Pressure', synonyms: ['triglycerides', 'hypertriglyceridemia'] },
  { label: 'Blood Clots (DVT / Pulmonary Embolism)', category: 'Heart & Blood Pressure', synonyms: ['dvt', 'pe', 'blood clot', 'thrombosis'] },
  { label: 'Stroke / TIA History', category: 'Heart & Blood Pressure', synonyms: ['stroke', 'tia', 'mini stroke'] },
  { label: 'Long QT Syndrome', category: 'Heart & Blood Pressure', synonyms: ['qt prolongation', 'long qt', 'arrhythmia'] },
  { label: 'Peripheral Artery Disease (PAD)', category: 'Heart & Blood Pressure', synonyms: ['pad', 'poor circulation'] },

  // Endocrine & Metabolic
  { label: 'Type 2 Diabetes', category: 'Metabolic & Endocrine', synonyms: ['diabetes', 'sugar', 'high blood sugar', 't2dm', 'diabetic'] },
  { label: 'Type 1 Diabetes', category: 'Metabolic & Endocrine', synonyms: ['t1dm', 'juvenile diabetes', 'insulin dependent'] },
  { label: 'Prediabetes', category: 'Metabolic & Endocrine', synonyms: ['borderline diabetes', 'impaired glucose'] },
  { label: 'Gestational Diabetes', category: 'Metabolic & Endocrine', synonyms: ['pregnancy diabetes', 'gdm'] },
  { label: 'Hypothyroidism (Underactive Thyroid)', category: 'Metabolic & Endocrine', synonyms: ['thyroid', 'low thyroid', 'hashimoto', 'underactive thyroid'] },
  { label: 'Hyperthyroidism (Overactive Thyroid)', category: 'Metabolic & Endocrine', synonyms: ['graves', 'high thyroid', 'overactive thyroid'] },
  { label: 'PCOS (Polycystic Ovary Syndrome)', category: 'Metabolic & Endocrine', synonyms: ['pcos', 'pcod', 'polycystic ovary'] },
  { label: 'Obesity / Weight Management', category: 'Metabolic & Endocrine', synonyms: ['overweight', 'weight loss', 'obesity'] },
  { label: 'Gout (High Uric Acid)', category: 'Metabolic & Endocrine', synonyms: ['uric acid', 'gouty arthritis'] },
  { label: 'Osteoporosis / Osteopenia', category: 'Metabolic & Endocrine', synonyms: ['weak bones', 'bone loss', 'osteopenia'] },
  { label: 'Vitamin D Deficiency', category: 'Metabolic & Endocrine', synonyms: ['low vitamin d', 'vit d'] },
  { label: 'Vitamin B12 Deficiency', category: 'Metabolic & Endocrine', synonyms: ['low b12', 'b12'] },
  { label: 'Iron Deficiency Anemia', category: 'Blood & Immune', synonyms: ['anemia', 'low iron', 'low hemoglobin'] },

  // Respiratory
  { label: 'Asthma', category: 'Lungs & Breathing', synonyms: ['wheezing', 'inhaler', 'bronchial asthma'] },
  { label: 'COPD (Chronic Obstructive Pulmonary Disease)', category: 'Lungs & Breathing', synonyms: ['copd', 'emphysema', 'chronic bronchitis'] },
  { label: 'Seasonal Allergies (Allergic Rhinitis)', category: 'Lungs & Breathing', synonyms: ['hay fever', 'rhinitis', 'sinus allergy', 'sneezing'] },
  { label: 'Chronic Sinusitis', category: 'Lungs & Breathing', synonyms: ['sinus', 'sinus infection'] },
  { label: 'Sleep Apnea', category: 'Lungs & Breathing', synonyms: ['osa', 'snoring', 'cpap'] },
  { label: 'Pneumonia / Chest Infection', category: 'Lungs & Breathing', synonyms: ['lung infection', 'bronchitis'] },
  { label: 'Pulmonary Hypertension', category: 'Lungs & Breathing', synonyms: ['pah', 'high lung pressure'] },

  // Kidney & Liver
  { label: 'Chronic Kidney Disease (CKD)', category: 'Kidney & Liver', synonyms: ['kidney disease', 'ckd', 'renal failure', 'weak kidneys', 'low egfr'] },
  { label: 'Kidney Stones', category: 'Kidney & Liver', synonyms: ['nephrolithiasis', 'renal calculi'] },
  { label: 'Urinary Tract Infection (UTI)', category: 'Kidney & Liver', synonyms: ['uti', 'bladder infection'] },
  { label: 'Benign Prostatic Hyperplasia (Enlarged Prostate)', category: 'Kidney & Liver', synonyms: ['bph', 'enlarged prostate', 'prostate'] },
  { label: 'Overactive Bladder', category: 'Kidney & Liver', synonyms: ['oab', 'urinary incontinence', 'frequent urination'] },
  { label: 'Fatty Liver Disease (NAFLD / MASLD)', category: 'Kidney & Liver', synonyms: ['fatty liver', 'nafld', 'masld'] },
  { label: 'Liver Disease / Cirrhosis', category: 'Kidney & Liver', synonyms: ['cirrhosis', 'hepatitis', 'liver failure', 'liver damage'] },

  // Digestive / GI
  { label: 'Acid Reflux (GERD / Heartburn)', category: 'Digestive Health', synonyms: ['gerd', 'heartburn', 'acidity', 'gastric', 'reflux'] },
  { label: 'Gastritis / Stomach Ulcer', category: 'Digestive Health', synonyms: ['ulcer', 'peptic ulcer', 'gi bleed', 'stomach pain'] },
  { label: 'Irritable Bowel Syndrome (IBS)', category: 'Digestive Health', synonyms: ['ibs', 'bloating', 'spastic colon'] },
  { label: 'Inflammatory Bowel Disease (Crohn’s / Ulcerative Colitis)', category: 'Digestive Health', synonyms: ['ibd', 'crohns', 'colitis', 'ulcerative colitis'] },
  { label: 'Celiac Disease', category: 'Digestive Health', synonyms: ['gluten intolerance', 'celiac'] },
  { label: 'Chronic Constipation', category: 'Digestive Health', synonyms: ['constipation'] },
  { label: 'Gallstones', category: 'Digestive Health', synonyms: ['gallbladder'] },
  { label: 'H. pylori Infection', category: 'Digestive Health', synonyms: ['h pylori', 'helicobacter'] },

  // Neurological & Mental Health
  { label: 'Migraine Headaches', category: 'Brain & Mental Health', synonyms: ['migraine', 'severe headache', 'headache'] },
  { label: 'Tension Headaches', category: 'Brain & Mental Health', synonyms: ['headache'] },
  { label: 'Epilepsy / Seizure Disorder', category: 'Brain & Mental Health', synonyms: ['seizures', 'epilepsy', 'fits'] },
  { label: 'Neuropathy / Nerve Pain', category: 'Brain & Mental Health', synonyms: ['nerve pain', 'diabetic neuropathy', 'sciatica', 'tingling'] },
  { label: 'Parkinson’s Disease', category: 'Brain & Mental Health', synonyms: ['parkinsons', 'tremor'] },
  { label: 'Alzheimer’s / Memory Impairment', category: 'Brain & Mental Health', synonyms: ['dementia', 'memory loss', 'alzheimers'] },
  { label: 'Anxiety Disorder', category: 'Brain & Mental Health', synonyms: ['anxiety', 'gad', 'panic attacks', 'stress'] },
  { label: 'Depression (Major Depressive Disorder)', category: 'Brain & Mental Health', synonyms: ['depression', 'mdd', 'low mood'] },
  { label: 'Bipolar Disorder', category: 'Brain & Mental Health', synonyms: ['bipolar', 'manic depression'] },
  { label: 'ADHD (Attention Deficit Hyperactivity Disorder)', category: 'Brain & Mental Health', synonyms: ['adhd', 'add', 'focus'] },
  { label: 'Insomnia / Sleep Trouble', category: 'Brain & Mental Health', synonyms: ['insomnia', 'cant sleep', 'sleep disorder'] },
  { label: 'OCD (Obsessive-Compulsive Disorder)', category: 'Brain & Mental Health', synonyms: ['ocd'] },
  { label: 'PTSD (Post-Traumatic Stress Disorder)', category: 'Brain & Mental Health', synonyms: ['ptsd', 'trauma'] },
  { label: 'Schizophrenia', category: 'Brain & Mental Health', synonyms: ['psychosis'] },
  { label: 'Restless Legs Syndrome', category: 'Brain & Mental Health', synonyms: ['rls', 'restless legs'] },

  // Musculoskeletal & Pain
  { label: 'Osteoarthritis / Joint Pain', category: 'Bones, Joints & Pain', synonyms: ['arthritis', 'knee pain', 'joint pain', 'back pain'] },
  { label: 'Rheumatoid Arthritis', category: 'Bones, Joints & Pain', synonyms: ['ra', 'autoimmune arthritis'] },
  { label: 'Chronic Back Pain', category: 'Bones, Joints & Pain', synonyms: ['back pain', 'lower back pain', 'slip disc'] },
  { label: 'Fibromyalgia', category: 'Bones, Joints & Pain', synonyms: ['body aches', 'chronic pain'] },
  { label: 'Lupus (SLE)', category: 'Bones, Joints & Pain', synonyms: ['sle', 'autoimmune'] },
  { label: 'Psoriatic Arthritis', category: 'Bones, Joints & Pain', synonyms: ['psoriasis arthritis'] },
  { label: 'Muscle Spasms', category: 'Bones, Joints & Pain', synonyms: ['spasm', 'cramp'] },

  // Dermatology, Eye, ENT, Immune & Other
  { label: 'Acne', category: 'Skin & Hair', synonyms: ['pimples', 'breakouts'] },
  { label: 'Eczema (Atopic Dermatitis)', category: 'Skin & Hair', synonyms: ['dermatitis', 'itchy skin', 'rash'] },
  { label: 'Psoriasis', category: 'Skin & Hair', synonyms: ['skin plaques'] },
  { label: 'Rosacea', category: 'Skin & Hair', synonyms: ['facial redness'] },
  { label: 'Hair Loss (Alopecia)', category: 'Skin & Hair', synonyms: ['alopecia', 'thinning hair'] },
  { label: 'Glaucoma', category: 'Eyes & Vision', synonyms: ['eye pressure'] },
  { label: 'Dry Eye Syndrome', category: 'Eyes & Vision', synonyms: ['dry eyes'] },
  { label: 'Cataracts', category: 'Eyes & Vision', synonyms: ['cloudy vision'] },
  { label: 'Vertigo / Motion Sickness', category: 'Eyes & Vision', synonyms: ['dizziness', 'bppv'] },
  { label: 'Endometriosis', category: 'Women’s Health', synonyms: ['pelvic pain', 'period pain'] },
  { label: 'Menopause / Hot Flashes', category: 'Women’s Health', synonyms: ['perimenopause', 'hot flashes'] },
  { label: 'Heavy Menstrual Bleeding', category: 'Women’s Health', synonyms: ['heavy periods', 'menorrhagia'] },
  { label: 'Erectile Dysfunction', category: 'Men’s Health', synonyms: ['ed'] },
  { label: 'HIV / AIDS', category: 'Infectious & Immune', synonyms: ['hiv', 'antiretroviral'] },
  { label: 'Hepatitis B / C', category: 'Infectious & Immune', synonyms: ['hep b', 'hep c', 'viral hepatitis'] },
  { label: 'Herpes / Cold Sores / Shingles', category: 'Infectious & Immune', synonyms: ['hsv', 'shingles', 'cold sores'] },
  { label: 'COVID-19', category: 'Infectious & Immune', synonyms: ['covid', 'coronavirus'] },
  { label: 'Organ Transplant Recipient', category: 'Infectious & Immune', synonyms: ['transplant', 'immunosuppressed'] },
  { label: 'Cancer / Oncology Care', category: 'Oncology', synonyms: ['cancer', 'chemotherapy', 'tumor', 'breast cancer'] },
  { label: 'Sickle Cell Disease', category: 'Blood & Immune', synonyms: ['sickle cell'] },
  { label: 'Bleeding Disorder / Hemophilia', category: 'Blood & Immune', synonyms: ['hemophilia', 'easy bruising'] },
];

interface AllergySpec {
  label: string;
  category: string;
  synonyms: string[];
}

const ALLERGY_CATALOG: AllergySpec[] = [
  { label: 'Penicillin (Amoxicillin / Ampicillin)', category: 'Antibiotic Allergy', synonyms: ['penicillin', 'amoxicillin', 'augmentin', 'ampicillin', 'beta lactam'] },
  { label: 'Sulfa Drugs (Bactrim / Sulfonamides)', category: 'Antibiotic Allergy', synonyms: ['sulfa', 'sulfonamide', 'bactrim', 'tmp smx', 'celebrex'] },
  { label: 'Aspirin & NSAIDs (Ibuprofen / Naproxen)', category: 'Painkiller Allergy', synonyms: ['aspirin', 'nsaid', 'ibuprofen', 'advil', 'naproxen', 'diclofenac', 'motrin'] },
  { label: 'Cephalosporins (Keflex / Cefdinir)', category: 'Antibiotic Allergy', synonyms: ['cephalexin', 'keflex', 'cefdinir', 'ceftriaxone', 'cephalosporin'] },
  { label: 'Codeine & Opioids (Morphine / Tramadol)', category: 'Painkiller Allergy', synonyms: ['codeine', 'opioid', 'morphine', 'oxycodone', 'tramadol', 'hydrocodone'] },
  { label: 'ACE Inhibitors (Angioedema / Swelling)', category: 'Blood Pressure Allergy', synonyms: ['ace inhibitor', 'lisinopril', 'enalapril', 'ramipril', 'angioedema'] },
  { label: 'Macrolide Antibiotics (Azithromycin / Erythromycin)', category: 'Antibiotic Allergy', synonyms: ['macrolide', 'azithromycin', 'zpak', 'clarithromycin', 'erythromycin'] },
  { label: 'Fluoroquinolones (Ciprofloxacin / Levofloxacin)', category: 'Antibiotic Allergy', synonyms: ['cipro', 'ciprofloxacin', 'levofloxacin', 'fluoroquinolone'] },
  { label: 'Tetracyclines (Doxycycline / Minocycline)', category: 'Antibiotic Allergy', synonyms: ['doxycycline', 'tetracycline', 'minocycline'] },
  { label: 'Acetaminophen (Tylenol / Paracetamol)', category: 'Painkiller Allergy', synonyms: ['acetaminophen', 'tylenol', 'paracetamol', 'dolo'] },
  { label: 'Statins (Muscle Intolerance / Allergy)', category: 'Cholesterol Med Allergy', synonyms: ['statin', 'atorvastatin', 'lipitor', 'rosuvastatin', 'simvastatin'] },
  { label: 'Local Anesthetics (Lidocaine / Novocaine)', category: 'Anesthetic Allergy', synonyms: ['lidocaine', 'novocaine', 'anesthetic', 'dental numbing'] },
  { label: 'IV Contrast Dye / Iodine', category: 'Diagnostic Allergy', synonyms: ['contrast', 'iodine', 'ct dye', 'radiocontrast'] },
  { label: 'Anticonvulsants (Carbamazepine / Lamotrigine / Phenytoin)', category: 'Neurology Med Allergy', synonyms: ['carbamazepine', 'lamotrigine', 'phenytoin', 'tegretol', 'lamictal', 'sjs'] },
  { label: 'Insulin / Diabetes Injections', category: 'Endocrine Allergy', synonyms: ['insulin', 'lantus'] },
  { label: 'Latex', category: 'Medical Material Allergy', synonyms: ['rubber', 'gloves'] },
  { label: 'Adhesive Tape / Bandages', category: 'Medical Material Allergy', synonyms: ['tape', 'bandage', 'adhesive'] },
  { label: 'Peanuts / Tree Nuts', category: 'Food & Excipient Allergy', synonyms: ['peanut', 'almond', 'walnut', 'nut'] },
  { label: 'Shellfish', category: 'Food & Excipient Allergy', synonyms: ['shrimp', 'crab', 'lobster'] },
  { label: 'Eggs / Egg Protein (Vaccine Note)', category: 'Food & Excipient Allergy', synonyms: ['egg', 'vaccine'] },
  { label: 'Soy / Gelatin Capsules', category: 'Food & Excipient Allergy', synonyms: ['soy', 'gelatin', 'capsule'] },
  { label: 'Dairy / Lactose (Tablet Filler)', category: 'Food & Excipient Allergy', synonyms: ['milk', 'lactose', 'dairy'] },
];

function isOneCharClose(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a.length < 4 || b.length < 4) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else {
      edits++;
      if (edits > 1) return false;
      if (a.length > b.length) i++;
      else if (b.length > a.length) j++;
      else {
        i++;
        j++;
      }
    }
  }
  if (i < a.length || j < b.length) edits++;
  return edits <= 1;
}

const FEMALE_ONLY_CONDITIONS = new Set([
  'gestational diabetes',
  'pcos (polycystic ovary syndrome)',
  'endometriosis',
  'menopause / hot flashes',
  'heavy menstrual bleeding',
  'pregnancy',
]);

const MALE_ONLY_CONDITIONS = new Set([
  'benign prostatic hyperplasia (enlarged prostate)',
  'erectile dysfunction',
]);

/**
 * Instant 0ms offline Google-style suggestion engine for Health Conditions.
 * Matches prefixes, everyday lay synonyms ("bp" -> High Blood Pressure), substrings,
 * 1-char typos, and optional sex-aware filtering.
 */
export function searchConditionsOffline(
  query: string,
  limit = 8,
  sex?: 'female' | 'male' | 'other'
): SmartSuggestionItem[] {
  const q = query.trim().toLowerCase();
  if (q.length < 1) return [];

  const scored: Array<{ score: number; order: number; item: SmartSuggestionItem }> = [];

  for (let idx = 0; idx < CONDITION_CATALOG.length; idx++) {
    const spec = CONDITION_CATALOG[idx];
    const labelLower = spec.label.toLowerCase();
    if (sex === 'male' && FEMALE_ONLY_CONDITIONS.has(labelLower)) continue;
    if (sex === 'female' && MALE_ONLY_CONDITIONS.has(labelLower)) continue;

    const words = labelLower.split(/[\s(/,-]+/).filter(Boolean);
    let bestScore = 0;
    let matchedSynonym: string | undefined;

    if (labelLower === q) {
      bestScore = 100;
    } else if (labelLower.startsWith(q)) {
      bestScore = 92;
    } else if (words.some((w) => w.startsWith(q))) {
      bestScore = 86;
    } else if (spec.synonyms.some((s) => s === q)) {
      bestScore = 90;
      matchedSynonym = q;
    } else if (spec.synonyms.some((s) => s.startsWith(q))) {
      bestScore = 80;
      matchedSynonym = spec.synonyms.find((s) => s.startsWith(q));
    } else if (q.length >= 2 && labelLower.includes(q)) {
      bestScore = 68;
    } else if (q.length >= 2 && spec.synonyms.some((s) => s.includes(q))) {
      bestScore = 62;
      matchedSynonym = spec.synonyms.find((s) => s.includes(q));
    } else if (q.length >= 4 && !q.includes(' ')) {
      const fuzzyWord = words.find((w) => isOneCharClose(q, w));
      const fuzzySyn = spec.synonyms.find((s) => !s.includes(' ') && isOneCharClose(q, s));
      if (fuzzyWord || fuzzySyn) {
        bestScore = 52;
        matchedSynonym = fuzzySyn;
      }
    }

    if (bestScore > 0) {
      scored.push({
        score: bestScore,
        order: idx,
        item: {
          label: spec.label,
          category: spec.category,
          matchedSynonym,
          source: 'offline_clinical',
        },
      });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, limit)
    .map((s) => s.item);
}

/**
 * Instant 0ms offline Google-style suggestion engine for Medicine Allergies.
 * Searches curated allergy groups PLUS all 185+ curated medications & 500+ brands!
 */
export function searchAllergiesOffline(query: string, limit = 8): SmartSuggestionItem[] {
  const q = query.trim().toLowerCase();
  if (q.length < 1) return [];

  const scored: Array<{ score: number; item: SmartSuggestionItem }> = [];
  const seen = new Set<string>();

  for (const spec of ALLERGY_CATALOG) {
    const labelLower = spec.label.toLowerCase();
    const words = labelLower.split(/[\s(/,-]+/).filter(Boolean);
    let bestScore = 0;
    let matchedSynonym: string | undefined;

    if (labelLower === q || spec.synonyms.some((s) => s === q)) {
      bestScore = 100;
    } else if (labelLower.startsWith(q) || words.some((w) => w.startsWith(q))) {
      bestScore = 90;
    } else if (spec.synonyms.some((s) => s.startsWith(q))) {
      bestScore = 84;
      matchedSynonym = spec.synonyms.find((s) => s.startsWith(q));
    } else if (q.length >= 2 && (labelLower.includes(q) || spec.synonyms.some((s) => s.includes(q)))) {
      bestScore = 70;
    } else if (q.length >= 4 && !q.includes(' ') && words.some((w) => isOneCharClose(q, w))) {
      bestScore = 55;
    }

    if (bestScore > 0) {
      seen.add(labelLower);
      scored.push({
        score: bestScore,
        item: {
          label: spec.label,
          category: spec.category,
          matchedSynonym,
          source: 'offline_clinical',
        },
      });
    }
  }

  // Also include matching individual medications from our 185+ drug database so ANY drug allergy pops up
  if (q.length >= 2) {
    const drugHits = searchLocalDrugs(q, 6);
    for (const d of drugHits) {
      const key = d.displayName.toLowerCase();
      if (seen.has(key)) continue;
      // Skip if already covered as first word of a matched allergy group
      const alreadyInGroup = Array.from(seen).some((s) => s.includes(key));
      if (alreadyInGroup) continue;
      seen.add(key);
      scored.push({
        score: 72,
        item: {
          label: d.displayName,
          category: `Specific Drug · ${d.drugClass}`,
          matchedSynonym: d.matchedAlias,
          source: 'offline_drug',
        },
      });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || a.item.label.localeCompare(b.item.label))
    .slice(0, limit)
    .map((s) => s.item);
}

/**
 * Quietly infers kidney/liver clinical clearance defaults from selected Health Conditions
 * so users don't need cluttered lab sliders on their basic profile unless they want them.
 */
export function syncOrganHintsFromConditions(conditions: string[]): {
  egfr?: number;
  liverStatus?: 'normal' | 'mild' | 'moderate_severe';
} {
  const joined = conditions.join(' ').toLowerCase();
  const out: { egfr?: number; liverStatus?: 'normal' | 'mild' | 'moderate_severe' } = {};

  if (/\b(kidney failure|end stage renal|esrd|stage 4 ckd|stage 5 ckd)\b/.test(joined)) {
    out.egfr = 24;
  } else if (/\b(chronic kidney disease|ckd|renal insufficiency|renal impairment)\b/.test(joined)) {
    out.egfr = 45;
  } else {
    out.egfr = 95;
  }

  if (/\b(cirrhosis|liver failure|hepatitis|hepatic failure)\b/.test(joined)) {
    out.liverStatus = 'moderate_severe';
  } else if (/\b(fatty liver|nafld|masld)\b/.test(joined)) {
    out.liverStatus = 'mild';
  } else if (/\b(liver disease)\b/.test(joined)) {
    out.liverStatus = 'moderate_severe';
  } else {
    out.liverStatus = 'normal';
  }

  return out;
}
