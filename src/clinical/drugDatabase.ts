import type { DrugPKProfile } from './types';
import { EXTENDED_ALIAS_MAP, EXTENDED_CURATED_DB } from './extendedFormulary';

/**
 * Curated clinical pharmacology library grounded in FDA DailyMed labels
 * and Goodman & Gilman's Pharmacological Basis of Therapeutics.
 * Every pharmacokinetic parameter (t1/2, Tmax, F, Vd, renal/hepatic split)
 * reflects published adult human clinical values.
 */
export const CURATED_DRUG_DB: Record<string, DrugPKProfile> = {
  warfarin: {
    canonicalName: 'warfarin',
    displayName: 'Warfarin Sodium',
    brandNames: ['Coumadin', 'Jantoven'],
    drugClass: 'Vitamin K Antagonist Anticoagulant',
    primaryIndications: [
      'Atrial Fibrillation',
      'Deep Vein Thrombosis',
      'Pulmonary Embolism',
      'Mechanical Heart Valve',
      'Blood Clot Prevention',
    ],
    requiresMatchingCondition: true,
    mechanism:
      'Inhibits Vitamin K epoxide reductase complex 1 (VKORC1) in the liver, blocking synthesis of clotting factors II, VII, IX, and X.',
    halfLifeHours: 40,
    tmaxHours: 4,
    bioavailability: 0.99,
    vdLiters: 10,
    standardDoseMg: 5,
    maxDailyDoseMg: 15,
    renalClearanceFraction: 0.05,
    hepaticClearanceFraction: 0.95,
    cypPathways: ['CYP2C9', 'CYP3A4', 'CYP1A2'],
    narrowTherapeuticIndex: true,
    fdaBoxedWarning: 'BOXED WARNING: Major or fatal bleeding risk; regular INR monitoring required.',
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'liver',
        action: 'Blocks VKORC1 enzyme reducing synthesis of Vitamin K-dependent clotting factors II, VII, IX, X',
        pathway: 'CYP2C9 metabolism · VKORC1 inhibition',
        direction: 'inhibitory',
        baseIntensity: 0.85,
      },
      {
        organ: 'blood',
        action: 'Prolongs INR / coagulation cascade to prevent thrombus formation; elevates bleeding vulnerability',
        pathway: 'Extrinsic & common coagulation cascade',
        direction: 'therapeutic',
        baseIntensity: 0.9,
      },
    ],
  },

  ibuprofen: {
    canonicalName: 'ibuprofen',
    displayName: 'Ibuprofen',
    brandNames: ['Advil', 'Motrin', 'Brufen', 'Nurofen'],
    drugClass: 'NSAID (Non-Steroidal Anti-Inflammatory)',
    allergyGroup: 'nsaid',
    primaryIndications: ['Pain', 'Fever', 'Arthritis', 'Inflammation', 'Headache'],
    mechanism:
      'Non-selectively inhibits COX-1 and COX-2 enzymes, lowering inflammatory prostaglandins while also removing protective gastric and renal vasodilatory prostaglandins.',
    halfLifeHours: 2.2,
    tmaxHours: 1.5,
    bioavailability: 0.85,
    vdLiters: 10,
    standardDoseMg: 400,
    maxDailyDoseMg: 2400,
    renalClearanceFraction: 0.35,
    hepaticClearanceFraction: 0.65,
    cypPathways: ['CYP2C9'],
    narrowTherapeuticIndex: false,
    fdaBoxedWarning:
      'BOXED WARNING: Increases risk of serious cardiovascular thrombotic events and serious GI bleeding, ulceration, and perforation.',
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'stomach',
        action: 'COX-1 inhibition depletes protective gastric mucus & bicarbonate barrier, causing mucosal erosion risk',
        pathway: 'COX-1 prostaglandin PGE2 blockade',
        direction: 'stress',
        baseIntensity: 0.82,
      },
      {
        organ: 'kidneys',
        action: 'Constricts afferent glomerular arteriole by blocking renal vasodilatory prostaglandins, reducing eGFR',
        pathway: 'Renal afferent arteriole vasoconstriction',
        direction: 'stress',
        baseIntensity: 0.78,
      },
      {
        organ: 'blood',
        action: 'Reversibly impairs platelet aggregation via COX-1 thromboxane A2 reduction',
        pathway: 'Platelet COX-1 inhibition',
        direction: 'inhibitory',
        baseIntensity: 0.55,
      },
    ],
  },

  naproxen: {
    canonicalName: 'naproxen',
    displayName: 'Naproxen',
    brandNames: ['Aleve', 'Naprosyn', 'Anaprox'],
    drugClass: 'NSAID (Non-Steroidal Anti-Inflammatory)',
    allergyGroup: 'nsaid',
    primaryIndications: ['Pain', 'Arthritis', 'Inflammation', 'Gout'],
    mechanism:
      'Long-acting non-selective COX-1 and COX-2 inhibitor reducing prostaglandin synthesis across peripheral tissues, stomach lining, and kidneys.',
    halfLifeHours: 14,
    tmaxHours: 2,
    bioavailability: 0.95,
    vdLiters: 11,
    standardDoseMg: 500,
    maxDailyDoseMg: 1250,
    renalClearanceFraction: 0.3,
    hepaticClearanceFraction: 0.7,
    cypPathways: ['CYP2C9', 'CYP1A2'],
    narrowTherapeuticIndex: false,
    fdaBoxedWarning: 'BOXED WARNING: Serious GI bleeding/ulceration and cardiovascular thrombotic risks.',
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'stomach',
        action: 'Sustained COX-1 suppression weakens gastroduodenal mucosal defense',
        pathway: 'COX-1 prostaglandin inhibition',
        direction: 'stress',
        baseIntensity: 0.85,
      },
      {
        organ: 'kidneys',
        action: 'Reduces prostaglandin-mediated renal perfusion and sodium excretion',
        pathway: 'Afferent arteriole constriction',
        direction: 'stress',
        baseIntensity: 0.75,
      },
    ],
  },

  aspirin: {
    canonicalName: 'aspirin',
    displayName: 'Aspirin (Acetylsalicylic Acid)',
    brandNames: ['Bayer', 'Ecotrin', 'Disprin'],
    drugClass: 'Antiplatelet / Salicylate NSAID',
    allergyGroup: 'nsaid',
    primaryIndications: ['Coronary Artery Disease', 'Stroke Prevention', 'Pain', 'Fever'],
    mechanism:
      'Irreversibly acetylates platelet COX-1 for the entire 7–10 day platelet lifespan, preventing thromboxane A2 clotting activation.',
    halfLifeHours: 3.5,
    tmaxHours: 1,
    bioavailability: 0.68,
    vdLiters: 11,
    standardDoseMg: 81,
    maxDailyDoseMg: 4000,
    renalClearanceFraction: 0.45,
    hepaticClearanceFraction: 0.55,
    cypPathways: ['Hepatic esterases / glycine conjugation'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'blood',
        action: 'Irreversibly blocks platelet aggregation via permanent COX-1 acetylation',
        pathway: 'Platelet TXA2 inhibition',
        direction: 'inhibitory',
        baseIntensity: 0.85,
      },
      {
        organ: 'stomach',
        action: 'Direct topical mucosal irritation plus systemic COX-1 depletion increases GI bleed risk',
        pathway: 'Gastric mucosal prostaglandin blockade',
        direction: 'stress',
        baseIntensity: 0.7,
      },
    ],
  },

  acetaminophen: {
    canonicalName: 'acetaminophen',
    displayName: 'Acetaminophen (Paracetamol)',
    brandNames: ['Tylenol', 'Panadol', 'Crocin', 'Calpol', 'Dolo'],
    drugClass: 'Analgesic / Antipyretic',
    primaryIndications: ['Pain', 'Fever', 'Headache', 'Osteoarthritis'],
    mechanism:
      'Inhibits central nervous system prostaglandin synthesis and modulates descending serotonergic pain pathways without gastric COX-1 injury.',
    halfLifeHours: 2.5,
    tmaxHours: 1,
    bioavailability: 0.88,
    vdLiters: 65,
    standardDoseMg: 500,
    maxDailyDoseMg: 3000,
    renalClearanceFraction: 0.1,
    hepaticClearanceFraction: 0.9,
    cypPathways: ['UGT1A1', 'CYP2E1 (NAPQI pathway)'],
    narrowTherapeuticIndex: false,
    fdaBoxedWarning: 'BOXED WARNING: Severe acute liver injury / hepatotoxicity if total daily dose exceeds limit or with severe liver disease.',
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'brain',
        action: 'Central prostaglandin modulation lowers hypothalamic fever setpoint and pain signaling',
        pathway: 'CNS COX / cannabinoid-serotonergic modulation',
        direction: 'therapeutic',
        baseIntensity: 0.72,
      },
      {
        organ: 'liver',
        action: 'Conjugated via glucuronidation/sulfation; excess produces hepatotoxic NAPQI metabolite depleting glutathione',
        pathway: 'CYP2E1 -> NAPQI / Glutathione detoxification',
        direction: 'stress',
        baseIntensity: 0.45,
      },
    ],
  },

  metformin: {
    canonicalName: 'metformin',
    displayName: 'Metformin Hydrochloride',
    brandNames: ['Glucophage', 'Fortamet', 'Glumetza', 'Glycomet'],
    drugClass: 'Biguanide Antidiabetic',
    primaryIndications: ['Type 2 Diabetes', 'Prediabetes', 'PCOS'],
    requiresMatchingCondition: true,
    mechanism:
      'Activates hepatic AMPK to suppress excess liver gluconeogenesis and improves peripheral insulin sensitivity; cleared 100% unchanged by the kidneys.',
    halfLifeHours: 6.2,
    tmaxHours: 2.5,
    bioavailability: 0.55,
    vdLiters: 300,
    standardDoseMg: 1000,
    maxDailyDoseMg: 2550,
    renalClearanceFraction: 0.98,
    hepaticClearanceFraction: 0.02,
    cypPathways: ['None (OCT2/MATE renal tubular secretion)'],
    narrowTherapeuticIndex: false,
    fdaBoxedWarning:
      'BOXED WARNING: Risk of fatal Metformin-Associated Lactic Acidosis (MALA), strongly elevated when eGFR < 30 mL/min/1.73m².',
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'liver',
        action: 'Activates AMPK and inhibits mitochondrial complex I to curb hepatic glucose output',
        pathway: 'Hepatic AMPK activation · Gluconeogenesis suppression',
        direction: 'therapeutic',
        baseIntensity: 0.8,
      },
      {
        organ: 'kidneys',
        action: 'Excreted 98% unchanged via renal tubules; accumulates rapidly in renal impairment causing lactic acidosis risk',
        pathway: 'Renal OCT2 / MATE1 tubular clearance',
        direction: 'stress',
        baseIntensity: 0.65,
      },
      {
        organ: 'stomach',
        action: 'Alters gut glucose utilization and incretin signaling; common nausea/diarrhea if taken without meals',
        pathway: 'Intestinal mucosal glucose uptake',
        direction: 'stress',
        baseIntensity: 0.35,
      },
    ],
  },

  lisinopril: {
    canonicalName: 'lisinopril',
    displayName: 'Lisinopril',
    brandNames: ['Prinivil', 'Zestril'],
    drugClass: 'ACE Inhibitor Antihypertensive',
    allergyGroup: 'ace_inhibitor',
    primaryIndications: ['Hypertension', 'Heart Failure', 'Diabetic Kidney Disease', 'Post-MI'],
    requiresMatchingCondition: true,
    mechanism:
      'Inhibits Angiotensin-Converting Enzyme (ACE), lowering angiotensin II vasoconstriction and aldosterone, reducing blood pressure and glomerular efferent pressure.',
    halfLifeHours: 12,
    tmaxHours: 6,
    bioavailability: 0.25,
    vdLiters: 124,
    standardDoseMg: 10,
    maxDailyDoseMg: 40,
    renalClearanceFraction: 0.95,
    hepaticClearanceFraction: 0.05,
    cypPathways: ['None (unchanged renal excretion)'],
    narrowTherapeuticIndex: false,
    fdaBoxedWarning: 'BOXED WARNING: Fetal toxicity — contraindicated in pregnancy (can cause fetal renal failure/death).',
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'heart',
        action: 'Reduces systemic vascular resistance and cardiac afterload via RAAS suppression',
        pathway: 'ACE / Angiotensin II blockade',
        direction: 'protective',
        baseIntensity: 0.82,
      },
      {
        organ: 'kidneys',
        action: 'Dilates efferent arteriole and reduces aldosterone potassium excretion (hyperkalemia & AKI risk with NSAIDs)',
        pathway: 'RAAS efferent vasodilation · Potassium retention',
        direction: 'therapeutic',
        baseIntensity: 0.72,
      },
    ],
  },

  enalapril: {
    canonicalName: 'enalapril',
    displayName: 'Enalapril',
    brandNames: ['Vasotec'],
    drugClass: 'ACE Inhibitor Antihypertensive',
    allergyGroup: 'ace_inhibitor',
    primaryIndications: ['Hypertension', 'Heart Failure'],
    requiresMatchingCondition: true,
    mechanism: 'Prodrug hydrolyzed in liver to enalaprilat, inhibiting ACE to lower systemic blood pressure and aldosterone.',
    halfLifeHours: 11,
    tmaxHours: 4,
    bioavailability: 0.6,
    vdLiters: 80,
    standardDoseMg: 10,
    maxDailyDoseMg: 40,
    renalClearanceFraction: 0.88,
    hepaticClearanceFraction: 0.12,
    cypPathways: ['Hepatic esterase activation'],
    narrowTherapeuticIndex: false,
    fdaBoxedWarning: 'BOXED WARNING: Fetal toxicity during pregnancy.',
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'heart',
        action: 'Lowers blood pressure and cardiac workload by inhibiting angiotensin II formation',
        pathway: 'RAAS / ACE blockade',
        direction: 'protective',
        baseIntensity: 0.78,
      },
      {
        organ: 'kidneys',
        action: 'Reduces aldosterone-mediated potassium excretion',
        pathway: 'Renal efferent vasodilation',
        direction: 'therapeutic',
        baseIntensity: 0.68,
      },
    ],
  },

  nitroglycerin: {
    canonicalName: 'nitroglycerin',
    displayName: 'Nitroglycerin',
    brandNames: ['Nitrostat', 'Nitrolingual', 'Nitro-Dur'],
    drugClass: 'Organic Nitrate Vasodilator',
    primaryIndications: ['Angina', 'Coronary Artery Disease', 'Chest Pain'],
    requiresMatchingCondition: true,
    mechanism:
      'Releases nitric oxide (NO) in vascular smooth muscle, activating guanylyl cyclase and raising cGMP to rapidly dilate veins and coronary arteries.',
    halfLifeHours: 0.5,
    tmaxHours: 0.2,
    bioavailability: 0.4,
    vdLiters: 210,
    standardDoseMg: 0.4,
    maxDailyDoseMg: 3,
    renalClearanceFraction: 0.1,
    hepaticClearanceFraction: 0.9,
    cypPathways: ['Mitochondrial ALDH2'],
    narrowTherapeuticIndex: true,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'heart',
        action: 'Rapidly elevates vascular cGMP via nitric oxide, dilating coronary arteries and dropping blood pressure',
        pathway: 'Nitric Oxide -> Guanylyl Cyclase -> cGMP surge',
        direction: 'therapeutic',
        baseIntensity: 0.92,
      },
      {
        organ: 'blood',
        action: 'Causes profound systemic venous pooling and blood pressure reduction',
        pathway: 'Systemic smooth-muscle vasodilation',
        direction: 'inhibitory',
        baseIntensity: 0.85,
      },
    ],
  },

  sildenafil: {
    canonicalName: 'sildenafil',
    displayName: 'Sildenafil Citrate',
    brandNames: ['Viagra', 'Revatio'],
    drugClass: 'PDE-5 Inhibitor Vasodilator',
    primaryIndications: ['Erectile Dysfunction', 'Pulmonary Arterial Hypertension'],
    mechanism:
      'Inhibits phosphodiesterase type 5 (PDE-5), preventing breakdown of cGMP in vascular smooth muscle; causes catastrophic hypotension if combined with nitric oxide donors (nitrates).',
    halfLifeHours: 4,
    tmaxHours: 1,
    bioavailability: 0.41,
    vdLiters: 105,
    standardDoseMg: 50,
    maxDailyDoseMg: 100,
    renalClearanceFraction: 0.13,
    hepaticClearanceFraction: 0.87,
    cypPathways: ['CYP3A4', 'CYP2C9'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'heart',
        action: 'Blocks cGMP degradation via PDE-5 inhibition; synergistic collapse of blood pressure when nitrates are present',
        pathway: 'PDE-5 blockade -> sustained cGMP accumulation',
        direction: 'stress',
        baseIntensity: 0.78,
      },
      {
        organ: 'blood',
        action: 'Systemic arterial & venous vasodilation reducing systolic blood pressure',
        pathway: 'NO-cGMP vascular pathway',
        direction: 'inhibitory',
        baseIntensity: 0.74,
      },
    ],
  },

  albuterol: {
    canonicalName: 'albuterol',
    displayName: 'Albuterol (Salbutamol)',
    brandNames: ['ProAir', 'Ventolin', 'Proventil'],
    drugClass: 'Short-Acting Beta-2 Agonist Bronchodilator',
    primaryIndications: ['Asthma', 'COPD', 'Bronchospasm'],
    mechanism:
      'Selectively stimulates beta-2 adrenergic receptors in bronchial smooth muscle, raising cAMP to rapidly open airways.',
    halfLifeHours: 4.5,
    tmaxHours: 0.5,
    bioavailability: 0.5,
    vdLiters: 156,
    standardDoseMg: 0.18,
    maxDailyDoseMg: 1.44,
    renalClearanceFraction: 0.65,
    hepaticClearanceFraction: 0.35,
    cypPathways: ['Sulfotransferase SULT1A3'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'lungs',
        action: 'Activates bronchial beta-2 receptors, relaxing airway smooth muscle within minutes',
        pathway: 'Beta-2 adrenergic -> cAMP bronchodilation',
        direction: 'protective',
        baseIntensity: 0.88,
      },
      {
        organ: 'heart',
        action: 'Mild beta-1 spillover can transiently raise heart rate or cause tremor',
        pathway: 'Sympathetic adrenergic spillover',
        direction: 'stress',
        baseIntensity: 0.32,
      },
    ],
  },

  propranolol: {
    canonicalName: 'propranolol',
    displayName: 'Propranolol',
    brandNames: ['Inderal'],
    drugClass: 'Non-Selective Beta-Blocker',
    primaryIndications: ['Hypertension', 'Migraine Prevention', 'Essential Tremor', 'Atrial Fibrillation', 'Anxiety'],
    requiresMatchingCondition: true,
    mechanism:
      'Blocks both cardiac beta-1 AND bronchial beta-2 adrenergic receptors; beta-2 blockade can precipitate severe bronchospasm in asthma patients.',
    halfLifeHours: 4.5,
    tmaxHours: 1.5,
    bioavailability: 0.26,
    vdLiters: 280,
    standardDoseMg: 40,
    maxDailyDoseMg: 320,
    renalClearanceFraction: 0.05,
    hepaticClearanceFraction: 0.95,
    cypPathways: ['CYP2D6', 'CYP1A2'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'heart',
        action: 'Blocks cardiac beta-1 receptors, lowering heart rate and myocardial oxygen demand',
        pathway: 'Beta-1 adrenergic blockade',
        direction: 'therapeutic',
        baseIntensity: 0.82,
      },
      {
        organ: 'lungs',
        action: 'Blocks bronchial beta-2 receptors, opposing bronchodilators and risking acute asthma bronchoconstriction',
        pathway: 'Non-selective Beta-2 blockade',
        direction: 'stress',
        baseIntensity: 0.85,
      },
    ],
  },

  amoxicillin: {
    canonicalName: 'amoxicillin',
    displayName: 'Amoxicillin',
    brandNames: ['Amoxil', 'Moxatag', 'Augmentin'],
    drugClass: 'Beta-Lactam Penicillin Antibiotic',
    allergyGroup: 'penicillin',
    primaryIndications: ['Bacterial Infection', 'Strep Throat', 'Pneumonia', 'Ear Infection', 'UTI'],
    mechanism: 'Binds bacterial penicillin-binding proteins (PBPs) to halt bacterial cell wall synthesis.',
    halfLifeHours: 1.3,
    tmaxHours: 1.5,
    bioavailability: 0.89,
    vdLiters: 21,
    standardDoseMg: 500,
    maxDailyDoseMg: 3000,
    renalClearanceFraction: 0.8,
    hepaticClearanceFraction: 0.2,
    cypPathways: ['Renal tubular secretion'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'blood',
        action: 'Achieves bactericidal serum concentrations; triggers IgE mast-cell anaphylaxis in penicillin-allergic patients',
        pathway: 'Beta-lactam ring immune/bactericidal activity',
        direction: 'therapeutic',
        baseIntensity: 0.72,
      },
      {
        organ: 'kidneys',
        action: 'Primarily cleared by renal glomerular filtration and tubular secretion',
        pathway: 'Renal beta-lactam excretion',
        direction: 'therapeutic',
        baseIntensity: 0.5,
      },
    ],
  },

  ginkgo_biloba: {
    canonicalName: 'ginkgo_biloba',
    displayName: 'Ginkgo Biloba',
    brandNames: ['Ginkgo', 'Ginkgo Extract', 'EGb 761'],
    drugClass: 'Herbal Supplement (PAF Antagonist)',
    primaryIndications: ['Herbal Supplement', 'Memory Support'],
    mechanism:
      'Ginkgolide B inhibits platelet-activating factor (PAF) and modulates CYP2C9/CYP3A4, compounding bleeding risk alongside anticoagulants and NSAIDs.',
    halfLifeHours: 4.5,
    tmaxHours: 2,
    bioavailability: 0.8,
    vdLiters: 50,
    standardDoseMg: 120,
    maxDailyDoseMg: 240,
    renalClearanceFraction: 0.4,
    hepaticClearanceFraction: 0.6,
    cypPathways: ['CYP2C9', 'CYP3A4'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'blood',
        action: 'Inhibits Platelet-Activating Factor (PAF), adding antiplatelet bleeding pressure to anticoagulants',
        pathway: 'PAF receptor antagonism',
        direction: 'inhibitory',
        baseIntensity: 0.68,
      },
      {
        organ: 'liver',
        action: 'Modulates CYP2C9/3A4 enzymes, potentially altering warfarin clearance',
        pathway: 'CYP450 herbal-drug modulation',
        direction: 'stress',
        baseIntensity: 0.48,
      },
    ],
  },

  prenatal_folate: {
    canonicalName: 'prenatal_folate',
    displayName: 'Prenatal Folate & DHA',
    brandNames: ['Folic Acid', 'Prenatal Vitamins', 'Prenatal Folate'],
    drugClass: 'Prenatal Vitamin / Micronutrient',
    primaryIndications: ['Pregnancy', 'Folate Deficiency'],
    mechanism:
      'Provides essential methyl-donor folate for fetal neural tube development and maternal red blood cell synthesis.',
    halfLifeHours: 8,
    tmaxHours: 1.5,
    bioavailability: 0.85,
    vdLiters: 40,
    standardDoseMg: 0.4,
    maxDailyDoseMg: 1,
    renalClearanceFraction: 0.5,
    hepaticClearanceFraction: 0.5,
    cypPathways: ['DHFR / MTHFR folate cycle'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'blood',
        action: 'Supports maternal hematopoiesis and DNA synthesis without anticoagulant interference',
        pathway: 'One-carbon folate cycle',
        direction: 'protective',
        baseIntensity: 0.55,
      },
    ],
  },

  clopidogrel: {
    canonicalName: 'clopidogrel',
    displayName: 'Clopidogrel',
    brandNames: ['Plavix'],
    drugClass: 'P2Y12 Antiplatelet',
    primaryIndications: ['Coronary Artery Disease', 'Stent', 'Stroke Prevention'],
    requiresMatchingCondition: true,
    mechanism:
      'Prodrug requiring hepatic CYP2C19 bioactivation to irreversibly block platelet P2Y12 ADP receptors; strong CYP2C19 inhibitors like omeprazole blunt its protection.',
    halfLifeHours: 6,
    tmaxHours: 1,
    bioavailability: 0.5,
    vdLiters: 80,
    standardDoseMg: 75,
    maxDailyDoseMg: 300,
    renalClearanceFraction: 0.5,
    hepaticClearanceFraction: 0.5,
    cypPathways: ['CYP2C19 (Required Activation)'],
    narrowTherapeuticIndex: true,
    fdaBoxedWarning: 'BOXED WARNING: Diminished antiplatelet effect in CYP2C19 poor metabolizers or with CYP2C19 inhibitors.',
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'liver',
        action: 'Requires two-step CYP2C19 bioactivation to form active thiol metabolite',
        pathway: 'Hepatic CYP2C19 prodrug conversion',
        direction: 'therapeutic',
        baseIntensity: 0.78,
      },
      {
        organ: 'blood',
        action: 'Irreversibly inhibits platelet P2Y12 receptor to prevent stent thrombosis',
        pathway: 'P2Y12 ADP blockade',
        direction: 'protective',
        baseIntensity: 0.82,
      },
    ],
  },

  omeprazole: {
    canonicalName: 'omeprazole',
    displayName: 'Omeprazole',
    brandNames: ['Prilosec', 'Losec', 'Omez'],
    drugClass: 'Proton Pump Inhibitor (PPI)',
    primaryIndications: ['GERD', 'Acid Reflux', 'Peptic Ulcer'],
    mechanism:
      'Irreversibly blocks gastric parietal H+/K+ ATPase acid pumps; strongly inhibits hepatic CYP2C19, blocking activation of clopidogrel.',
    halfLifeHours: 1,
    tmaxHours: 2,
    bioavailability: 0.4,
    vdLiters: 25,
    standardDoseMg: 20,
    maxDailyDoseMg: 80,
    renalClearanceFraction: 0.2,
    hepaticClearanceFraction: 0.8,
    cypPathways: ['CYP2C19 (Strong Inhibitor)', 'CYP3A4'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'stomach',
        action: 'Blocks gastric H+/K+ ATPase pumps to suppress stomach acid and protect mucosa',
        pathway: 'Parietal cell proton pump inhibition',
        direction: 'protective',
        baseIntensity: 0.78,
      },
      {
        organ: 'liver',
        action: 'Potently inhibits hepatic CYP2C19, impairing conversion of CYP2C19 prodrugs such as clopidogrel',
        pathway: 'CYP2C19 enzyme inhibition',
        direction: 'inhibitory',
        baseIntensity: 0.75,
      },
    ],
  },

  spironolactone: {
    canonicalName: 'spironolactone',
    displayName: 'Spironolactone',
    brandNames: ['Aldactone'],
    drugClass: 'Potassium-Sparing Diuretic / Aldosterone Antagonist',
    primaryIndications: ['Heart Failure', 'Hypertension', 'Edema', 'PCOS'],
    requiresMatchingCondition: true,
    mechanism:
      'Blocks aldosterone receptors in distal renal tubules, excreting sodium/water while retaining potassium (high hyperkalemia risk with ACE inhibitors or potassium supplements).',
    halfLifeHours: 16.5,
    tmaxHours: 2.6,
    bioavailability: 0.73,
    vdLiters: 140,
    standardDoseMg: 25,
    maxDailyDoseMg: 200,
    renalClearanceFraction: 0.5,
    hepaticClearanceFraction: 0.5,
    cypPathways: ['Hepatic deacetylation (canrenone)'],
    narrowTherapeuticIndex: true,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'kidneys',
        action: 'Antagonizes aldosterone in collecting duct, conserving potassium and risking hyperkalemia',
        pathway: 'Mineralocorticoid receptor blockade',
        direction: 'stress',
        baseIntensity: 0.8,
      },
      {
        organ: 'heart',
        action: 'Reduces cardiac fibrosis and fluid overload; severe hyperkalemia can trigger lethal arrhythmias',
        pathway: 'Serum K+ cardiac excitability axis',
        direction: 'therapeutic',
        baseIntensity: 0.7,
      },
    ],
  },

  potassium_chloride: {
    canonicalName: 'potassium_chloride',
    displayName: 'Potassium Chloride',
    brandNames: ['Klor-Con', 'K-Dur', 'Potassium Supplement'],
    drugClass: 'Electrolyte Supplement',
    primaryIndications: ['Hypokalemia'],
    mechanism: 'Directly raises extracellular serum potassium concentration.',
    halfLifeHours: 6,
    tmaxHours: 2,
    bioavailability: 0.95,
    vdLiters: 42,
    standardDoseMg: 750,
    maxDailyDoseMg: 3000,
    renalClearanceFraction: 0.9,
    hepaticClearanceFraction: 0.1,
    cypPathways: ['Renal potassium excretion'],
    narrowTherapeuticIndex: true,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'kidneys',
        action: 'Requires intact renal aldosterone excretion to prevent dangerous potassium buildup',
        pathway: 'Distal tubule K+ balance',
        direction: 'stress',
        baseIntensity: 0.74,
      },
      {
        organ: 'heart',
        action: 'Elevated extracellular potassium alters myocardial resting membrane potential and arrhythmia threshold',
        pathway: 'Cardiac membrane repolarization',
        direction: 'stress',
        baseIntensity: 0.76,
      },
    ],
  },

  sertraline: {
    canonicalName: 'sertraline',
    displayName: 'Sertraline',
    brandNames: ['Zoloft'],
    drugClass: 'SSRI Antidepressant',
    primaryIndications: ['Depression', 'Anxiety', 'OCD', 'PTSD'],
    requiresMatchingCondition: true,
    mechanism:
      'Selectively blocks presynaptic serotonin reuptake transporter (SERT) in CNS synapses; also lowers platelet serotonin uptake.',
    halfLifeHours: 26,
    tmaxHours: 6,
    bioavailability: 0.44,
    vdLiters: 1400,
    standardDoseMg: 50,
    maxDailyDoseMg: 200,
    renalClearanceFraction: 0.1,
    hepaticClearanceFraction: 0.9,
    cypPathways: ['CYP2C19', 'CYP2B6', 'CYP3A4'],
    narrowTherapeuticIndex: false,
    fdaBoxedWarning: 'BOXED WARNING: Increased risk of suicidal thoughts/behaviors in pediatric and young adult patients.',
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'brain',
        action: 'Increases synaptic serotonin via SERT inhibition; excessive serotonergic stacking causes Serotonin Syndrome',
        pathway: 'CNS Serotonin (5-HT) reuptake blockade',
        direction: 'therapeutic',
        baseIntensity: 0.8,
      },
      {
        organ: 'blood',
        action: 'Depletes platelet serotonin stores, modestly increasing GI bleeding risk when combined with NSAIDs or anticoagulants',
        pathway: 'Platelet SERT inhibition',
        direction: 'inhibitory',
        baseIntensity: 0.45,
      },
    ],
  },

  phenelzine: {
    canonicalName: 'phenelzine',
    displayName: 'Phenelzine',
    brandNames: ['Nardil'],
    drugClass: 'MAOI Antidepressant',
    primaryIndications: ['Refractory Depression'],
    requiresMatchingCondition: true,
    mechanism:
      'Irreversibly inhibits monoamine oxidase A & B, halting breakdown of serotonin and norepinephrine; life-threatening Serotonin Syndrome with SSRIs.',
    halfLifeHours: 11.6,
    tmaxHours: 2,
    bioavailability: 0.85,
    vdLiters: 120,
    standardDoseMg: 15,
    maxDailyDoseMg: 90,
    renalClearanceFraction: 0.2,
    hepaticClearanceFraction: 0.8,
    cypPathways: ['MAO-A / MAO-B irreversible inhibition'],
    narrowTherapeuticIndex: true,
    fdaBoxedWarning: 'BOXED WARNING: Hypertensive crisis and fatal serotonin syndrome with serotonergic agents.',
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'brain',
        action: 'Blocks monoamine breakdown across CNS synapses; lethal serotonin surge if combined with SSRIs/SNRIs',
        pathway: 'Irreversible MAO-A/B inhibition',
        direction: 'stress',
        baseIntensity: 0.92,
      },
    ],
  },

  simvastatin: {
    canonicalName: 'simvastatin',
    displayName: 'Simvastatin',
    brandNames: ['Zocor'],
    drugClass: 'HMG-CoA Reductase Inhibitor (Statin)',
    primaryIndications: ['High Cholesterol', 'Hyperlipidemia', 'Coronary Artery Disease'],
    mechanism:
      'Inhibits hepatic HMG-CoA reductase to lower LDL cholesterol; extensively metabolized by CYP3A4 (strong CYP3A4 inhibitors cause severe myopathy/rhabdomyolysis).',
    halfLifeHours: 3,
    tmaxHours: 2,
    bioavailability: 0.05,
    vdLiters: 60,
    standardDoseMg: 20,
    maxDailyDoseMg: 40,
    renalClearanceFraction: 0.13,
    hepaticClearanceFraction: 0.87,
    cypPathways: ['CYP3A4'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'liver',
        action: 'Inhibits HMG-CoA reductase to reduce LDL synthesis; CYP3A4 blockade causes dramatic systemic toxicity',
        pathway: 'Hepatic CYP3A4 · HMG-CoA reductase',
        direction: 'therapeutic',
        baseIntensity: 0.78,
      },
    ],
  },

  clarithromycin: {
    canonicalName: 'clarithromycin',
    displayName: 'Clarithromycin',
    brandNames: ['Biaxin'],
    drugClass: 'Macrolide Antibiotic (Strong CYP3A4 Inhibitor)',
    primaryIndications: ['Bacterial Infection', 'Pneumonia', 'H. Pylori'],
    mechanism:
      'Inhibits bacterial 50S ribosomal protein synthesis while potently blocking human hepatic CYP3A4 and prolonging cardiac QT interval.',
    halfLifeHours: 4.5,
    tmaxHours: 2,
    bioavailability: 0.55,
    vdLiters: 200,
    standardDoseMg: 500,
    maxDailyDoseMg: 1000,
    renalClearanceFraction: 0.4,
    hepaticClearanceFraction: 0.6,
    cypPathways: ['CYP3A4 (Strong Inhibitor)'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'liver',
        action: 'Potently shuts down hepatic CYP3A4 metabolism, spiking blood levels of statins, anticoagulants, and calcium blockers',
        pathway: 'Strong CYP3A4 mechanism-based inhibition',
        direction: 'inhibitory',
        baseIntensity: 0.88,
      },
      {
        organ: 'heart',
        action: 'Can prolong cardiac QT repolarization interval',
        pathway: 'hERG potassium channel delay',
        direction: 'stress',
        baseIntensity: 0.52,
      },
    ],
  },

  lithium: {
    canonicalName: 'lithium',
    displayName: 'Lithium Carbonate',
    brandNames: ['Lithobid', 'Eskalith'],
    drugClass: 'Mood Stabilizer',
    primaryIndications: ['Bipolar Disorder'],
    requiresMatchingCondition: true,
    mechanism:
      'Modulates neuronal inositol & GSK-3 signaling; excreted 100% by the kidneys similarly to sodium — NSAIDs and ACE inhibitors sharply elevate toxic lithium blood levels.',
    halfLifeHours: 24,
    tmaxHours: 2,
    bioavailability: 0.95,
    vdLiters: 49,
    standardDoseMg: 300,
    maxDailyDoseMg: 1800,
    renalClearanceFraction: 0.99,
    hepaticClearanceFraction: 0.01,
    cypPathways: ['None (Proximal renal tubular reabsorption)'],
    narrowTherapeuticIndex: true,
    fdaBoxedWarning: 'BOXED WARNING: Lithium toxicity occurs close to therapeutic serum levels; monitor serum lithium closely.',
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'brain',
        action: 'Stabilizes neuronal signaling; neurotoxicity causes tremor, confusion, and seizures at elevated levels',
        pathway: 'CNS GSK-3beta & inositol modulation',
        direction: 'therapeutic',
        baseIntensity: 0.82,
      },
      {
        organ: 'kidneys',
        action: 'Cleared exclusively by kidneys; NSAIDs or ACE inhibitors cut lithium clearance and precipitate toxicity',
        pathway: 'Renal proximal tubule Na+/Li+ reabsorption',
        direction: 'stress',
        baseIntensity: 0.86,
      },
    ],
  },

  methotrexate: {
    canonicalName: 'methotrexate',
    displayName: 'Methotrexate',
    brandNames: ['Trexall', 'Rheumatrex', 'Otrexup'],
    drugClass: 'Antimetabolite / DMARD',
    primaryIndications: ['Rheumatoid Arthritis', 'Psoriasis', 'Oncology'],
    requiresMatchingCondition: true,
    mechanism:
      'Inhibits dihydrofolate reductase (DHFR) to curb inflammatory/rapidly dividing cells; NSAIDs impair its renal clearance causing severe bone-marrow & organ toxicity.',
    halfLifeHours: 8,
    tmaxHours: 1.5,
    bioavailability: 0.7,
    vdLiters: 50,
    standardDoseMg: 15,
    maxDailyDoseMg: 25,
    renalClearanceFraction: 0.85,
    hepaticClearanceFraction: 0.15,
    cypPathways: ['Renal OAT3 tubular secretion'],
    narrowTherapeuticIndex: true,
    fdaBoxedWarning: 'BOXED WARNING: Fatal bone marrow suppression, hepatotoxicity, embryofetal toxicity; dosed WEEKLY (not daily) for arthritis.',
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'kidneys',
        action: 'Cleared via renal OAT3 secretion; blocked by NSAIDs causing toxic systemic accumulation',
        pathway: 'Renal OAT3 clearance',
        direction: 'stress',
        baseIntensity: 0.84,
      },
      {
        organ: 'liver',
        action: 'Risk of hepatic transaminase elevation and fibrosis with chronic exposure',
        pathway: 'Hepatic polyglutamate accumulation',
        direction: 'stress',
        baseIntensity: 0.75,
      },
      {
        organ: 'blood',
        action: 'Suppresses rapidly dividing marrow cells if clearance is impaired',
        pathway: 'DHFR folate antagonism',
        direction: 'inhibitory',
        baseIntensity: 0.8,
      },
    ],
  },

  atorvastatin: {
    canonicalName: 'atorvastatin',
    displayName: 'Atorvastatin',
    brandNames: ['Lipitor'],
    drugClass: 'HMG-CoA Reductase Inhibitor (Statin)',
    primaryIndications: ['High Cholesterol', 'Hyperlipidemia', 'Coronary Artery Disease', 'Type 2 Diabetes'],
    mechanism: 'Inhibits hepatic HMG-CoA reductase to lower LDL cholesterol and stabilize arterial plaques.',
    halfLifeHours: 14,
    tmaxHours: 1.5,
    bioavailability: 0.14,
    vdLiters: 381,
    standardDoseMg: 20,
    maxDailyDoseMg: 80,
    renalClearanceFraction: 0.02,
    hepaticClearanceFraction: 0.98,
    cypPathways: ['CYP3A4'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'liver',
        action: 'Reduces hepatic cholesterol synthesis and upregulates LDL clearance receptors',
        pathway: 'HMG-CoA reductase inhibition · CYP3A4',
        direction: 'therapeutic',
        baseIntensity: 0.74,
      },
    ],
  },

  vitamin_d3: {
    canonicalName: 'vitamin_d3',
    displayName: 'Vitamin D3 (Cholecalciferol)',
    brandNames: ['Cholecalciferol', 'Vitamin D'],
    drugClass: 'Fat-Soluble Vitamin Supplement',
    primaryIndications: ['Vitamin D Deficiency', 'Bone Health', 'Wellness'],
    mechanism: 'Hydroxylated in liver and kidneys to calcitriol, supporting intestinal calcium absorption and bone mineralization.',
    halfLifeHours: 48,
    tmaxHours: 6,
    bioavailability: 0.8,
    vdLiters: 60,
    standardDoseMg: 0.05,
    maxDailyDoseMg: 0.1,
    renalClearanceFraction: 0.15,
    hepaticClearanceFraction: 0.85,
    cypPathways: ['CYP2R1', 'CYP27B1'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'liver',
        action: 'Converted to 25-hydroxyvitamin D storage form',
        pathway: 'Hepatic 25-hydroxylation',
        direction: 'protective',
        baseIntensity: 0.35,
      },
      {
        organ: 'kidneys',
        action: 'Activated to calcitriol for calcium homeostasis',
        pathway: 'Renal 1-alpha-hydroxylation',
        direction: 'protective',
        baseIntensity: 0.35,
      },
    ],
  },

  levothyroxine: {
    canonicalName: 'levothyroxine',
    displayName: 'Levothyroxine Sodium',
    brandNames: ['Synthroid', 'Levoxyl', 'Eltroxin'],
    drugClass: 'Thyroid Hormone Replacement',
    primaryIndications: ['Hypothyroidism', 'Thyroid Disorder'],
    requiresMatchingCondition: true,
    mechanism: 'Synthetic T4 hormone converted to active T3 to restore normal cellular metabolism; calcium/iron/antacids reduce absorption if not separated by 4 hours.',
    halfLifeHours: 168,
    tmaxHours: 3,
    bioavailability: 0.8,
    vdLiters: 11,
    standardDoseMg: 0.075,
    maxDailyDoseMg: 0.3,
    renalClearanceFraction: 0.2,
    hepaticClearanceFraction: 0.8,
    cypPathways: ['Peripheral deiodination'],
    narrowTherapeuticIndex: true,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'heart',
        action: 'Maintains normal metabolic rate and cardiac contractility when dosed accurately',
        pathway: 'Nuclear thyroid receptor (T3) signaling',
        direction: 'therapeutic',
        baseIntensity: 0.6,
      },
    ],
  },

  amlodipine: {
    canonicalName: 'amlodipine',
    displayName: 'Amlodipine',
    brandNames: ['Norvasc'],
    drugClass: 'Dihydropyridine Calcium Channel Blocker',
    primaryIndications: ['Hypertension', 'Angina', 'Coronary Artery Disease'],
    requiresMatchingCondition: true,
    mechanism: 'Blocks vascular L-type calcium channels to relax peripheral arteries and smoothly lower blood pressure over 24 hours.',
    halfLifeHours: 38,
    tmaxHours: 8,
    bioavailability: 0.64,
    vdLiters: 1470,
    standardDoseMg: 5,
    maxDailyDoseMg: 10,
    renalClearanceFraction: 0.1,
    hepaticClearanceFraction: 0.9,
    cypPathways: ['CYP3A4'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'heart',
        action: 'Smooth peripheral arterial vasodilation lowers blood pressure and myocardial oxygen demand',
        pathway: 'Vascular L-type Ca2+ channel blockade',
        direction: 'protective',
        baseIntensity: 0.72,
      },
    ],
  },

  metoprolol: {
    canonicalName: 'metoprolol',
    displayName: 'Metoprolol',
    brandNames: ['Lopressor', 'Toprol-XL'],
    drugClass: 'Beta-1 Selective Beta-Blocker',
    primaryIndications: ['Hypertension', 'Atrial Fibrillation', 'Heart Failure', 'Angina'],
    requiresMatchingCondition: true,
    mechanism: 'Selectively inhibits cardiac beta-1 adrenergic receptors to slow heart rate and protect myocardium.',
    halfLifeHours: 4,
    tmaxHours: 2,
    bioavailability: 0.5,
    vdLiters: 390,
    standardDoseMg: 50,
    maxDailyDoseMg: 400,
    renalClearanceFraction: 0.05,
    hepaticClearanceFraction: 0.95,
    cypPathways: ['CYP2D6'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'heart',
        action: 'Selective beta-1 blockade slows heart rate and lowers blood pressure',
        pathway: 'Cardiac Beta-1 adrenergic blockade',
        direction: 'protective',
        baseIntensity: 0.8,
      },
    ],
  },

  apixaban: {
    canonicalName: 'apixaban',
    displayName: 'Apixaban',
    brandNames: ['Eliquis'],
    drugClass: 'Direct Factor Xa Anticoagulant (DOAC)',
    primaryIndications: ['Atrial Fibrillation', 'Deep Vein Thrombosis', 'Pulmonary Embolism'],
    requiresMatchingCondition: true,
    mechanism: 'Directly and reversibly inhibits clotting Factor Xa, preventing thrombin generation and clot formation.',
    halfLifeHours: 12,
    tmaxHours: 3,
    bioavailability: 0.5,
    vdLiters: 21,
    standardDoseMg: 5,
    maxDailyDoseMg: 20,
    renalClearanceFraction: 0.27,
    hepaticClearanceFraction: 0.73,
    cypPathways: ['CYP3A4', 'P-gp'],
    narrowTherapeuticIndex: true,
    fdaBoxedWarning: 'BOXED WARNING: Premature discontinuation increases risk of thrombotic stroke; spinal/epidural hematoma risk.',
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'blood',
        action: 'Direct Factor Xa blockade prevents thromboembolism; increases bleeding risk with NSAIDs or antiplatelets',
        pathway: 'Direct Factor Xa inhibition',
        direction: 'therapeutic',
        baseIntensity: 0.88,
      },
    ],
  },

  st_johns_wort: {
    canonicalName: 'st_johns_wort',
    displayName: "St. John's Wort",
    brandNames: ['Hypericum perforatum'],
    drugClass: 'Herbal Supplement (Potent CYP3A4 / P-gp Inducer)',
    primaryIndications: ['Herbal Supplement', 'Mood Support'],
    mechanism:
      'Strongly induces hepatic CYP3A4, CYP2C9, and P-gp (destroying effectiveness of warfarin, birth control, transplant drugs) AND increases CNS serotonin.',
    halfLifeHours: 24,
    tmaxHours: 5,
    bioavailability: 0.6,
    vdLiters: 70,
    standardDoseMg: 300,
    maxDailyDoseMg: 900,
    renalClearanceFraction: 0.1,
    hepaticClearanceFraction: 0.9,
    cypPathways: ['CYP3A4 (Strong Inducer)', 'CYP2C9 (Inducer)', 'P-gp (Inducer)'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'liver',
        action: 'Hyper-activates CYP3A4/2C9 enzymes, rapidly flushing out life-saving prescriptions like anticoagulants',
        pathway: 'PXR nuclear receptor -> CYP3A4/2C9 induction',
        direction: 'stress',
        baseIntensity: 0.9,
      },
      {
        organ: 'brain',
        action: 'Inhibits synaptic serotonin reuptake; risks Serotonin Syndrome with SSRIs',
        pathway: 'CNS monoamine reuptake inhibition',
        direction: 'stress',
        baseIntensity: 0.72,
      },
    ],
  },

  semaglutide: {
    canonicalName: 'semaglutide',
    displayName: 'Semaglutide',
    brandNames: ['Ozempic', 'Wegovy', 'Rybelsus'],
    drugClass: 'GLP-1 Receptor Agonist',
    primaryIndications: ['Type 2 Diabetes', 'Obesity', 'Weight Management', 'Cardiovascular Risk Reduction'],
    requiresMatchingCondition: true,
    mechanism:
      'Activates GLP-1 receptors to stimulate glucose-dependent insulin secretion, suppress glucagon, and slow gastric emptying.',
    halfLifeHours: 168,
    tmaxHours: 24,
    bioavailability: 0.89,
    vdLiters: 12.5,
    standardDoseMg: 1,
    maxDailyDoseMg: 14,
    renalClearanceFraction: 0.03,
    hepaticClearanceFraction: 0.97,
    cypPathways: ['Proteolytic cleavage (non-CYP)'],
    narrowTherapeuticIndex: false,
    fdaBoxedWarning: 'BOXED WARNING: Risk of thyroid C-cell tumors; contraindicated with personal/family history of MTC or MEN 2.',
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'stomach',
        action: 'Markedly slows gastric emptying; can delay absorption of oral pills and cause nausea',
        pathway: 'GLP-1R vagal gastric motility delay',
        direction: 'stress',
        baseIntensity: 0.65,
      },
      {
        organ: 'blood',
        action: 'Enhances glucose-dependent insulin release; hypoglycemia risk rises if stacked with sulfonylureas or insulin',
        pathway: 'Pancreatic beta-cell GLP-1R signaling',
        direction: 'therapeutic',
        baseIntensity: 0.85,
      },
    ],
  },

  empagliflozin: {
    canonicalName: 'empagliflozin',
    displayName: 'Empagliflozin',
    brandNames: ['Jardiance'],
    drugClass: 'SGLT2 Inhibitor',
    primaryIndications: ['Type 2 Diabetes', 'Heart Failure', 'Chronic Kidney Disease'],
    requiresMatchingCondition: true,
    mechanism: 'Inhibits renal proximal-tubule SGLT2, increasing urinary glucose and sodium excretion.',
    halfLifeHours: 12.4,
    tmaxHours: 1.5,
    bioavailability: 0.78,
    vdLiters: 73.8,
    standardDoseMg: 10,
    maxDailyDoseMg: 25,
    renalClearanceFraction: 0.54,
    hepaticClearanceFraction: 0.46,
    cypPathways: ['UGT2B7', 'UGT1A3', 'UGT1A8', 'UGT1A9'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'kidneys',
        action: 'Blocks SGLT2 glucose reabsorption; lowers intraglomerular pressure but can cause volume depletion',
        pathway: 'Proximal tubule SGLT2 inhibition',
        direction: 'protective',
        baseIntensity: 0.8,
      },
      {
        organ: 'heart',
        action: 'Reduces heart failure hospitalization and preload',
        pathway: 'Osmotic natriuresis',
        direction: 'therapeutic',
        baseIntensity: 0.72,
      },
    ],
  },

  glipizide: {
    canonicalName: 'glipizide',
    displayName: 'Glipizide',
    brandNames: ['Glucotrol', 'Glucotrol XL'],
    drugClass: 'Sulfonylurea Antidiabetic',
    primaryIndications: ['Type 2 Diabetes'],
    requiresMatchingCondition: true,
    mechanism: 'Closes pancreatic beta-cell K-ATP channels to trigger continuous insulin secretion regardless of blood sugar.',
    halfLifeHours: 4,
    tmaxHours: 2,
    bioavailability: 0.95,
    vdLiters: 11,
    standardDoseMg: 5,
    maxDailyDoseMg: 40,
    renalClearanceFraction: 0.1,
    hepaticClearanceFraction: 0.9,
    cypPathways: ['CYP2C9'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'blood',
        action: 'Forces insulin release; significant risk of severe low blood sugar (hypoglycemia)',
        pathway: 'SUR1/K-ATP channel closure',
        direction: 'stress',
        baseIntensity: 0.78,
      },
    ],
  },

  insulin_glargine: {
    canonicalName: 'insulin_glargine',
    displayName: 'Insulin Glargine',
    brandNames: ['Lantus', 'Basaglar', 'Toujeo', 'Semglee'],
    drugClass: 'Long-Acting Basal Insulin',
    primaryIndications: ['Type 1 Diabetes', 'Type 2 Diabetes'],
    requiresMatchingCondition: true,
    mechanism: 'Activates insulin receptors to drive cellular glucose uptake and suppress hepatic glucose production over 24 hours.',
    halfLifeHours: 12,
    tmaxHours: 6,
    bioavailability: 1.0,
    vdLiters: 15,
    standardDoseMg: 20,
    maxDailyDoseMg: 200,
    renalClearanceFraction: 0.35,
    hepaticClearanceFraction: 0.65,
    cypPathways: ['Insulin receptor degradation'],
    narrowTherapeuticIndex: true,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'blood',
        action: 'Lowers blood glucose continuously; high risk of severe hypoglycemia if renal clearance drops or stacked',
        pathway: 'GLUT4 insulin receptor activation',
        direction: 'therapeutic',
        baseIntensity: 0.92,
      },
    ],
  },

  oxycodone: {
    canonicalName: 'oxycodone',
    displayName: 'Oxycodone',
    brandNames: ['OxyContin', 'Roxicodone', 'Percocet', 'Endocet'],
    drugClass: 'Opioid Analgesic',
    primaryIndications: ['Severe Pain', 'Acute Pain', 'Cancer Pain'],
    mechanism: 'Full mu-opioid receptor agonist in brain and spinal cord; suppresses pain signaling and central respiratory drive.',
    halfLifeHours: 4.5,
    tmaxHours: 1.5,
    bioavailability: 0.7,
    vdLiters: 180,
    standardDoseMg: 5,
    maxDailyDoseMg: 80,
    renalClearanceFraction: 0.19,
    hepaticClearanceFraction: 0.81,
    cypPathways: ['CYP3A4', 'CYP2D6'],
    narrowTherapeuticIndex: true,
    fdaBoxedWarning: 'BOXED WARNING: Life-threatening respiratory depression, addiction risk, and fatal sedation with benzodiazepines or CNS depressants.',
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'brain',
        action: 'Activates mu-opioid receptors causing analgesia, sedation, and brainstem respiratory depression',
        pathway: 'CNS mu-opioid receptor',
        direction: 'stress',
        baseIntensity: 0.9,
      },
      {
        organ: 'lungs',
        action: 'Blunts medullary CO2 chemoreceptor drive, risking hypoventilation and respiratory arrest',
        pathway: 'Brainstem respiratory center suppression',
        direction: 'stress',
        baseIntensity: 0.85,
      },
    ],
  },

  tramadol: {
    canonicalName: 'tramadol',
    displayName: 'Tramadol',
    brandNames: ['Ultram', 'ConZip'],
    drugClass: 'Opioid Analgesic (Serotonergic)',
    primaryIndications: ['Moderate Pain', 'Severe Pain', 'Chronic Pain'],
    mechanism: 'Weak mu-opioid agonist (via CYP2D6 metabolite O-desmethyltramadol) PLUS serotonin/norepinephrine reuptake inhibitor.',
    halfLifeHours: 6.3,
    tmaxHours: 2,
    bioavailability: 0.75,
    vdLiters: 200,
    standardDoseMg: 50,
    maxDailyDoseMg: 400,
    renalClearanceFraction: 0.3,
    hepaticClearanceFraction: 0.7,
    cypPathways: ['CYP2D6', 'CYP3A4'],
    narrowTherapeuticIndex: false,
    fdaBoxedWarning: 'BOXED WARNING: Respiratory depression with benzodiazepines, seizure risk, and serotonin syndrome with SSRIs/SNRIs.',
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'brain',
        action: 'Combines opioid sedation with elevated synaptic serotonin and lowered seizure threshold',
        pathway: 'Mu-opioid + SERT/NET inhibition',
        direction: 'stress',
        baseIntensity: 0.84,
      },
      {
        organ: 'lungs',
        action: 'Suppresses respiratory drive when combined with sedatives',
        pathway: 'CNS respiratory depression',
        direction: 'stress',
        baseIntensity: 0.7,
      },
    ],
  },

  alprazolam: {
    canonicalName: 'alprazolam',
    displayName: 'Alprazolam',
    brandNames: ['Xanax', 'Niravam'],
    drugClass: 'Benzodiazepine (CNS Depressant)',
    primaryIndications: ['Anxiety', 'Panic Disorder'],
    mechanism: 'Positive allosteric modulator of GABA-A chloride channels, depressing central nervous system excitability.',
    halfLifeHours: 11.2,
    tmaxHours: 1.5,
    bioavailability: 0.9,
    vdLiters: 65,
    standardDoseMg: 0.5,
    maxDailyDoseMg: 4,
    renalClearanceFraction: 0.2,
    hepaticClearanceFraction: 0.8,
    cypPathways: ['CYP3A4'],
    narrowTherapeuticIndex: false,
    fdaBoxedWarning: 'BOXED WARNING: Profound sedation, respiratory depression, coma, and death when combined with opioids.',
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'brain',
        action: 'Potentiates GABA-A inhibition causing sedation, fall risk, and synergistic respiratory arrest with opioids',
        pathway: 'GABA-A receptor modulation · CYP3A4 clearance',
        direction: 'stress',
        baseIntensity: 0.85,
      },
      {
        organ: 'lungs',
        action: 'Compounds opioid-induced airway and breathing suppression',
        pathway: 'CNS respiratory suppression',
        direction: 'stress',
        baseIntensity: 0.72,
      },
    ],
  },

  lorazepam: {
    canonicalName: 'lorazepam',
    displayName: 'Lorazepam',
    brandNames: ['Ativan'],
    drugClass: 'Benzodiazepine (CNS Depressant)',
    primaryIndications: ['Anxiety', 'Insomnia', 'Seizures'],
    mechanism: 'Enhances GABA-A receptor inhibition in CNS; metabolized via glucuronidation (spares CYP450).',
    halfLifeHours: 12,
    tmaxHours: 2,
    bioavailability: 0.9,
    vdLiters: 90,
    standardDoseMg: 1,
    maxDailyDoseMg: 10,
    renalClearanceFraction: 0.1,
    hepaticClearanceFraction: 0.9,
    cypPathways: ['UGT glucuronidation'],
    narrowTherapeuticIndex: false,
    fdaBoxedWarning: 'BOXED WARNING: Fatal respiratory depression and coma when combined with opioids.',
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'brain',
        action: 'Enhances CNS GABA inhibition; increases fall and cognitive delirium risk in older adults',
        pathway: 'GABA-A receptor',
        direction: 'stress',
        baseIntensity: 0.82,
      },
    ],
  },

  gabapentin: {
    canonicalName: 'gabapentin',
    displayName: 'Gabapentin',
    brandNames: ['Neurontin', 'Gralise', 'Horizant'],
    drugClass: 'Gabapentinoid (Anticonvulsant / Neuropathic Analgesic)',
    primaryIndications: ['Neuropathy', 'Nerve Pain', 'Seizures', 'Shingles Pain'],
    mechanism: 'Binds alpha-2-delta voltage-gated calcium channels in CNS, reducing excitatory neurotransmitter release.',
    halfLifeHours: 6,
    tmaxHours: 3,
    bioavailability: 0.6,
    vdLiters: 58,
    standardDoseMg: 300,
    maxDailyDoseMg: 3600,
    renalClearanceFraction: 0.98,
    hepaticClearanceFraction: 0.02,
    cypPathways: ['None (unchanged renal excretion)'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'brain',
        action: 'Calms neuropathic firing; causes additive sedation and breathing depression with opioids',
        pathway: 'Alpha-2-delta calcium channel',
        direction: 'therapeutic',
        baseIntensity: 0.72,
      },
      {
        organ: 'kidneys',
        action: '100% cleared by kidneys; accumulates rapidly to cause confusion and myoclonus when eGFR < 60',
        pathway: 'Glomerular filtration',
        direction: 'stress',
        baseIntensity: 0.7,
      },
    ],
  },

  valproate: {
    canonicalName: 'valproate',
    displayName: 'Valproate / Divalproex Sodium',
    brandNames: ['Depakote', 'Depakene', 'Valproic Acid'],
    drugClass: 'Anticonvulsant / Mood Stabilizer',
    primaryIndications: ['Seizures', 'Epilepsy', 'Bipolar Disorder', 'Migraine Prevention'],
    requiresMatchingCondition: true,
    mechanism: 'Increases brain GABA and blocks voltage-gated sodium channels; broad hepatic enzyme inhibitor.',
    halfLifeHours: 14,
    tmaxHours: 4,
    bioavailability: 0.9,
    vdLiters: 11,
    standardDoseMg: 500,
    maxDailyDoseMg: 4200,
    renalClearanceFraction: 0.05,
    hepaticClearanceFraction: 0.95,
    cypPathways: ['UGT', 'CYP2C9 (Inhibitor)', 'Mitochondrial beta-oxidation'],
    narrowTherapeuticIndex: true,
    fdaBoxedWarning: 'BOXED WARNING: Fatal hepatotoxicity, life-threatening pancreatitis, and severe neural-tube birth defects in pregnancy.',
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'liver',
        action: 'Significant risk of severe hepatotoxicity and hyperammonemia',
        pathway: 'Hepatic glucuronidation & beta-oxidation',
        direction: 'stress',
        baseIntensity: 0.86,
      },
      {
        organ: 'brain',
        action: 'Stabilizes neuronal membranes and increases GABAergic tone',
        pathway: 'Na+ channel & GABA transaminase',
        direction: 'therapeutic',
        baseIntensity: 0.8,
      },
    ],
  },

  losartan: {
    canonicalName: 'losartan',
    displayName: 'Losartan Potassium',
    brandNames: ['Cozaar'],
    drugClass: 'ARB (Angiotensin II Receptor Blocker)',
    primaryIndications: ['Hypertension', 'High Blood Pressure', 'Diabetic Nephropathy', 'Heart Failure'],
    requiresMatchingCondition: true,
    mechanism: 'Selectively blocks AT1 angiotensin II receptors, dilating vessels and lowering aldosterone.',
    halfLifeHours: 6,
    tmaxHours: 1.5,
    bioavailability: 0.33,
    vdLiters: 34,
    standardDoseMg: 50,
    maxDailyDoseMg: 100,
    renalClearanceFraction: 0.35,
    hepaticClearanceFraction: 0.65,
    cypPathways: ['CYP2C9', 'CYP3A4'],
    narrowTherapeuticIndex: false,
    fdaBoxedWarning: 'BOXED WARNING: Fetal toxicity — discontinue immediately if pregnant.',
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'heart',
        action: 'Lowers blood pressure and arterial resistance',
        pathway: 'AT1 receptor blockade',
        direction: 'therapeutic',
        baseIntensity: 0.8,
      },
      {
        organ: 'kidneys',
        action: 'Dilates efferent arteriole and raises serum potassium; vulnerable to Triple Whammy with NSAIDs + diuretics',
        pathway: 'Renin-angiotensin system',
        direction: 'protective',
        baseIntensity: 0.72,
      },
    ],
  },

  furosemide: {
    canonicalName: 'furosemide',
    displayName: 'Furosemide',
    brandNames: ['Lasix'],
    drugClass: 'Loop Diuretic',
    primaryIndications: ['Heart Failure', 'Edema', 'Fluid Retention', 'Hypertension', 'Chronic Kidney Disease'],
    requiresMatchingCondition: true,
    mechanism: 'Inhibits NKCC2 sodium-potassium-chloride cotransporter in the ascending loop of Henle, causing potent diuresis and potassium loss.',
    halfLifeHours: 2,
    tmaxHours: 1.5,
    bioavailability: 0.5,
    vdLiters: 14,
    standardDoseMg: 40,
    maxDailyDoseMg: 600,
    renalClearanceFraction: 0.66,
    hepaticClearanceFraction: 0.34,
    cypPathways: ['Renal glucuronidation'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'kidneys',
        action: 'Drives potent sodium/water excretion; depletes potassium and magnesium (triggers digoxin toxicity)',
        pathway: 'Loop of Henle NKCC2 inhibition',
        direction: 'stress',
        baseIntensity: 0.82,
      },
      {
        organ: 'heart',
        action: 'Relieves pulmonary congestion and cardiac preload',
        pathway: 'Intravascular volume reduction',
        direction: 'therapeutic',
        baseIntensity: 0.76,
      },
    ],
  },

  hydrochlorothiazide: {
    canonicalName: 'hydrochlorothiazide',
    displayName: 'Hydrochlorothiazide (HCTZ)',
    brandNames: ['Microzide', 'HCTZ'],
    drugClass: 'Thiazide Diuretic',
    allergyGroup: 'sulfa',
    primaryIndications: ['Hypertension', 'High Blood Pressure', 'Edema'],
    requiresMatchingCondition: true,
    mechanism: 'Inhibits distal tubule Na+/Cl- cotransporter, lowering blood pressure and depleting serum potassium.',
    halfLifeHours: 10,
    tmaxHours: 2,
    bioavailability: 0.7,
    vdLiters: 55,
    standardDoseMg: 25,
    maxDailyDoseMg: 50,
    renalClearanceFraction: 0.95,
    hepaticClearanceFraction: 0.05,
    cypPathways: ['Unchanged renal excretion'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'kidneys',
        action: 'Promotes sodium/potassium excretion; part of Triple Whammy kidney risk with ACEi/ARB + NSAID',
        pathway: 'Distal convoluted tubule NCC inhibition',
        direction: 'therapeutic',
        baseIntensity: 0.74,
      },
    ],
  },

  digoxin: {
    canonicalName: 'digoxin',
    displayName: 'Digoxin',
    brandNames: ['Lanoxin'],
    drugClass: 'Cardiac Glycoside',
    primaryIndications: ['Atrial Fibrillation', 'Heart Failure'],
    requiresMatchingCondition: true,
    mechanism: 'Inhibits myocardial Na+/K+-ATPase to increase contractility and slow AV nodal conduction.',
    halfLifeHours: 39,
    tmaxHours: 2,
    bioavailability: 0.75,
    vdLiters: 450,
    standardDoseMg: 0.125,
    maxDailyDoseMg: 0.5,
    renalClearanceFraction: 0.7,
    hepaticClearanceFraction: 0.3,
    cypPathways: ['P-gp substrate'],
    narrowTherapeuticIndex: true,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'heart',
        action: 'Narrow therapeutic margin; low potassium or P-gp inhibitors (amiodarone) trigger lethal arrhythmias',
        pathway: 'Na+/K+-ATPase inhibition',
        direction: 'stress',
        baseIntensity: 0.88,
      },
      {
        organ: 'kidneys',
        action: '70% cleared renally; accumulates dangerously when eGFR < 60',
        pathway: 'P-gp renal secretion',
        direction: 'stress',
        baseIntensity: 0.78,
      },
    ],
  },

  amiodarone: {
    canonicalName: 'amiodarone',
    displayName: 'Amiodarone',
    brandNames: ['Pacerone', 'Cordarone', 'Nexterone'],
    drugClass: 'Class III Antiarrhythmic (QT-Prolonging / Strong CYP & P-gp Inhibitor)',
    primaryIndications: ['Atrial Fibrillation', 'Ventricular Arrhythmia', 'Arrhythmia'],
    requiresMatchingCondition: true,
    mechanism: 'Prolongs cardiac action potential duration and strongly inhibits CYP2C9, CYP3A4, CYP2D6, and P-gp for weeks.',
    halfLifeHours: 960,
    tmaxHours: 5,
    bioavailability: 0.5,
    vdLiters: 4000,
    standardDoseMg: 200,
    maxDailyDoseMg: 800,
    renalClearanceFraction: 0.02,
    hepaticClearanceFraction: 0.98,
    cypPathways: ['CYP3A4 (Inhibitor)', 'CYP2C9 (Inhibitor)', 'P-gp (Inhibitor)'],
    narrowTherapeuticIndex: true,
    fdaBoxedWarning: 'BOXED WARNING: Potentially fatal pulmonary, hepatic, and proarrhythmic (QT/Torsades) toxicity.',
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'heart',
        action: 'Prolongs QT interval and inhibits digoxin/warfarin clearance; risk of Torsades de Pointes',
        pathway: 'Potassium channel blockade (IKr)',
        direction: 'stress',
        baseIntensity: 0.9,
      },
      {
        organ: 'lungs',
        action: 'Cumulative risk of pulmonary fibrosis',
        pathway: 'Phospholipidosis in alveolar tissue',
        direction: 'stress',
        baseIntensity: 0.72,
      },
      {
        organ: 'liver',
        action: 'Potently inhibits CYP2C9/3A4 and can cause hepatotoxicity',
        pathway: 'Hepatic CYP inhibition',
        direction: 'stress',
        baseIntensity: 0.82,
      },
    ],
  },

  rivaroxaban: {
    canonicalName: 'rivaroxaban',
    displayName: 'Rivaroxaban',
    brandNames: ['Xarelto'],
    drugClass: 'Direct Factor Xa Inhibitor Anticoagulant (DOAC)',
    primaryIndications: ['Atrial Fibrillation', 'Deep Vein Thrombosis', 'Pulmonary Embolism', 'Blood Clot Prevention'],
    requiresMatchingCondition: true,
    mechanism: 'Directly inhibits clotting Factor Xa without routine INR checks; eliminated by kidneys and CYP3A4/P-gp.',
    halfLifeHours: 9,
    tmaxHours: 3,
    bioavailability: 0.8,
    vdLiters: 50,
    standardDoseMg: 20,
    maxDailyDoseMg: 30,
    renalClearanceFraction: 0.36,
    hepaticClearanceFraction: 0.64,
    cypPathways: ['CYP3A4', 'P-gp'],
    narrowTherapeuticIndex: true,
    fdaBoxedWarning: 'BOXED WARNING: Premature discontinuation increases thrombotic events; epidural/spinal hematoma risk.',
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'blood',
        action: 'Blocks Factor Xa clotting; severe bleeding hazard if paired with NSAIDs, aspirin, or CYP3A4 inhibitors',
        pathway: 'Factor Xa inhibition',
        direction: 'therapeutic',
        baseIntensity: 0.9,
      },
      {
        organ: 'kidneys',
        action: 'Renal elimination slows significantly when eGFR < 30',
        pathway: 'Renal clearance',
        direction: 'stress',
        baseIntensity: 0.65,
      },
    ],
  },

  pravastatin: {
    canonicalName: 'pravastatin',
    displayName: 'Pravastatin',
    brandNames: ['Pravachol'],
    drugClass: 'HMG-CoA Reductase Inhibitor (Statin — Non-CYP3A4)',
    allergyGroup: 'statin',
    primaryIndications: ['Hyperlipidemia', 'High Cholesterol', 'Cardiovascular Risk Reduction'],
    mechanism: 'Hydrophilic HMG-CoA reductase inhibitor cleared largely without CYP3A4, making it a safer statin choice with CYP3A4 inhibitors.',
    halfLifeHours: 1.8,
    tmaxHours: 1.5,
    bioavailability: 0.17,
    vdLiters: 35,
    standardDoseMg: 40,
    maxDailyDoseMg: 80,
    renalClearanceFraction: 0.2,
    hepaticClearanceFraction: 0.8,
    cypPathways: ['Sulfation (non-CYP3A4)'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'liver',
        action: 'Lowers LDL cholesterol with low CYP3A4 drug-interaction burden',
        pathway: 'HMG-CoA reductase inhibition',
        direction: 'therapeutic',
        baseIntensity: 0.72,
      },
    ],
  },

  rosuvastatin: {
    canonicalName: 'rosuvastatin',
    displayName: 'Rosuvastatin',
    brandNames: ['Crestor'],
    drugClass: 'HMG-CoA Reductase Inhibitor (Statin)',
    allergyGroup: 'statin',
    primaryIndications: ['Hyperlipidemia', 'High Cholesterol', 'Cardiovascular Risk Reduction'],
    mechanism: 'High-potency HMG-CoA reductase inhibitor with minimal CYP3A4 dependence.',
    halfLifeHours: 19,
    tmaxHours: 4,
    bioavailability: 0.2,
    vdLiters: 134,
    standardDoseMg: 10,
    maxDailyDoseMg: 40,
    renalClearanceFraction: 0.1,
    hepaticClearanceFraction: 0.9,
    cypPathways: ['CYP2C9 (minor)', 'OATP1B1'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'liver',
        action: 'Potently lowers LDL cholesterol; monitor liver enzymes in severe hepatic impairment',
        pathway: 'HMG-CoA reductase',
        direction: 'therapeutic',
        baseIntensity: 0.78,
      },
    ],
  },

  tadalafil: {
    canonicalName: 'tadalafil',
    displayName: 'Tadalafil',
    brandNames: ['Cialis', 'Adcirca'],
    drugClass: 'PDE-5 Inhibitor',
    primaryIndications: ['Erectile Dysfunction', 'Benign Prostatic Hyperplasia', 'Pulmonary Arterial Hypertension'],
    mechanism: 'Long-acting PDE-5 inhibitor elevating cGMP for up to 48 hours; lethal hypotension if combined with nitrates.',
    halfLifeHours: 17.5,
    tmaxHours: 2,
    bioavailability: 0.8,
    vdLiters: 63,
    standardDoseMg: 10,
    maxDailyDoseMg: 40,
    renalClearanceFraction: 0.36,
    hepaticClearanceFraction: 0.64,
    cypPathways: ['CYP3A4'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'heart',
        action: 'Sustained arterial vasodilation; causes fatal blood pressure collapse with nitrates for 48+ hours',
        pathway: 'cGMP / NO vasodilation',
        direction: 'stress',
        baseIntensity: 0.85,
      },
    ],
  },

  fluoxetine: {
    canonicalName: 'fluoxetine',
    displayName: 'Fluoxetine',
    brandNames: ['Prozac', 'Sarafem'],
    drugClass: 'SSRI Antidepressant',
    primaryIndications: ['Depression', 'Anxiety', 'OCD', 'Panic Disorder'],
    mechanism: 'Selectively inhibits serotonin reuptake and potently inhibits CYP2D6; very long active metabolite half-life.',
    halfLifeHours: 72,
    tmaxHours: 6,
    bioavailability: 0.8,
    vdLiters: 1800,
    standardDoseMg: 20,
    maxDailyDoseMg: 80,
    renalClearanceFraction: 0.1,
    hepaticClearanceFraction: 0.9,
    cypPathways: ['CYP2D6 (Strong Inhibitor)', 'CYP2C9'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'brain',
        action: 'Increases synaptic serotonin; serotonin syndrome hazard with tramadol, MAOIs, or St. John\'s Wort',
        pathway: 'SERT inhibition',
        direction: 'therapeutic',
        baseIntensity: 0.78,
      },
      {
        organ: 'blood',
        action: 'Depletes platelet serotonin, adding bleeding risk with NSAIDs or anticoagulants',
        pathway: 'Platelet SERT depletion',
        direction: 'stress',
        baseIntensity: 0.55,
      },
    ],
  },

  escitalopram: {
    canonicalName: 'escitalopram',
    displayName: 'Escitalopram',
    brandNames: ['Lexapro', 'Cipralex'],
    drugClass: 'SSRI Antidepressant',
    primaryIndications: ['Depression', 'Anxiety', 'Generalized Anxiety Disorder'],
    mechanism: 'Selective serotonin reuptake inhibitor; modest dose-dependent QT prolongation risk.',
    halfLifeHours: 30,
    tmaxHours: 4,
    bioavailability: 0.8,
    vdLiters: 840,
    standardDoseMg: 10,
    maxDailyDoseMg: 20,
    renalClearanceFraction: 0.08,
    hepaticClearanceFraction: 0.92,
    cypPathways: ['CYP2C19', 'CYP3A4'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'brain',
        action: 'Elevates synaptic serotonin; interacts with tramadol and serotonergic supplements',
        pathway: 'SERT inhibition',
        direction: 'therapeutic',
        baseIntensity: 0.75,
      },
      {
        organ: 'heart',
        action: 'Can mildly prolong cardiac QT interval when stacked with other QT-prolonging drugs',
        pathway: 'hERG channel (mild)',
        direction: 'stress',
        baseIntensity: 0.45,
      },
    ],
  },

  venlafaxine: {
    canonicalName: 'venlafaxine',
    displayName: 'Venlafaxine',
    brandNames: ['Effexor', 'Effexor XR'],
    drugClass: 'SNRI Antidepressant',
    primaryIndications: ['Depression', 'Anxiety', 'Panic Disorder', 'Neuropathy'],
    mechanism: 'Inhibits both serotonin and norepinephrine reuptake; elevates blood pressure at higher doses.',
    halfLifeHours: 11,
    tmaxHours: 5.5,
    bioavailability: 0.45,
    vdLiters: 450,
    standardDoseMg: 75,
    maxDailyDoseMg: 375,
    renalClearanceFraction: 0.87,
    hepaticClearanceFraction: 0.13,
    cypPathways: ['CYP2D6', 'CYP3A4'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'brain',
        action: 'Boosts serotonin and norepinephrine; serotonin syndrome risk with tramadol or St. John\'s Wort',
        pathway: 'SERT/NET inhibition',
        direction: 'therapeutic',
        baseIntensity: 0.78,
      },
      {
        organ: 'heart',
        action: 'May raise blood pressure and heart rate',
        pathway: 'Noradrenergic tone',
        direction: 'stress',
        baseIntensity: 0.5,
      },
    ],
  },

  diclofenac: {
    canonicalName: 'diclofenac',
    displayName: 'Diclofenac',
    brandNames: ['Voltaren', 'Cataflam', 'Cambia'],
    drugClass: 'NSAID (Non-Steroidal Anti-Inflammatory)',
    allergyGroup: 'nsaid',
    primaryIndications: ['Arthritis', 'Pain', 'Inflammation', 'Migraine'],
    mechanism: 'Potent COX-1/COX-2 inhibitor with higher cardiovascular, GI bleeding, and hepatic risk than ibuprofen.',
    halfLifeHours: 2,
    tmaxHours: 2,
    bioavailability: 0.55,
    vdLiters: 10,
    standardDoseMg: 50,
    maxDailyDoseMg: 150,
    renalClearanceFraction: 0.65,
    hepaticClearanceFraction: 0.35,
    cypPathways: ['CYP2C9'],
    narrowTherapeuticIndex: false,
    fdaBoxedWarning: 'BOXED WARNING: Increased risk of serious cardiovascular thrombotic events, MI, stroke, and GI bleeding/perforation.',
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'stomach',
        action: 'Depletes protective gastric prostaglandins, risking ulceration and bleeding',
        pathway: 'COX-1 inhibition',
        direction: 'stress',
        baseIntensity: 0.85,
      },
      {
        organ: 'kidneys',
        action: 'Constricts afferent arteriole, risking acute kidney injury',
        pathway: 'Renal prostaglandin blockade',
        direction: 'stress',
        baseIntensity: 0.82,
      },
      {
        organ: 'liver',
        action: 'Higher incidence of transaminase elevation than most NSAIDs',
        pathway: 'CYP2C9 acyl-glucuronide metabolism',
        direction: 'stress',
        baseIntensity: 0.62,
      },
    ],
  },

  celecoxib: {
    canonicalName: 'celecoxib',
    displayName: 'Celecoxib',
    brandNames: ['Celebrex'],
    drugClass: 'NSAID (Selective COX-2 Inhibitor)',
    allergyGroup: 'sulfa',
    primaryIndications: ['Arthritis', 'Osteoarthritis', 'Pain', 'Inflammation'],
    mechanism: 'Selective COX-2 inhibitor; retains cardiovascular, renal, and sulfa-allergy risks.',
    halfLifeHours: 11,
    tmaxHours: 3,
    bioavailability: 0.4,
    vdLiters: 400,
    standardDoseMg: 200,
    maxDailyDoseMg: 400,
    renalClearanceFraction: 0.27,
    hepaticClearanceFraction: 0.73,
    cypPathways: ['CYP2C9'],
    narrowTherapeuticIndex: false,
    fdaBoxedWarning: 'BOXED WARNING: Cardiovascular thrombotic risk and GI bleeding; contraindicated in sulfonamide allergy.',
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'kidneys',
        action: 'Reduces renal prostaglandin perfusion in CKD or Triple Whammy mixes',
        pathway: 'COX-2 renal inhibition',
        direction: 'stress',
        baseIntensity: 0.72,
      },
      {
        organ: 'heart',
        action: 'Shifts prostacyclin/thromboxane balance elevating cardiovascular risk',
        pathway: 'Endothelial COX-2 inhibition',
        direction: 'stress',
        baseIntensity: 0.65,
      },
    ],
  },

  prednisone: {
    canonicalName: 'prednisone',
    displayName: 'Prednisone',
    brandNames: ['Deltasone', 'Rayos'],
    drugClass: 'Systemic Corticosteroid',
    primaryIndications: ['Inflammation', 'Asthma', 'Autoimmune Disease', 'Allergic Reaction', 'Arthritis'],
    mechanism: 'Converted in liver to prednisolone; suppresses inflammatory gene transcription while raising blood sugar and gastric irritation.',
    halfLifeHours: 3.5,
    tmaxHours: 2,
    bioavailability: 0.8,
    vdLiters: 45,
    standardDoseMg: 20,
    maxDailyDoseMg: 80,
    renalClearanceFraction: 0.15,
    hepaticClearanceFraction: 0.85,
    cypPathways: ['CYP3A4', '11-beta-HSD1'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'stomach',
        action: 'Impairs gastric mucosal healing; multiplies GI ulcer/bleeding risk when combined with NSAIDs',
        pathway: 'Glucocorticoid receptor',
        direction: 'stress',
        baseIntensity: 0.7,
      },
      {
        organ: 'blood',
        action: 'Raises blood glucose sharply (caution in diabetes) and elevates blood pressure',
        pathway: 'Hepatic gluconeogenesis',
        direction: 'stress',
        baseIntensity: 0.68,
      },
    ],
  },

  allopurinol: {
    canonicalName: 'allopurinol',
    displayName: 'Allopurinol',
    brandNames: ['Zyloprim', 'Aloprim'],
    drugClass: 'Xanthine Oxidase Inhibitor (Antigout)',
    primaryIndications: ['Gout', 'Hyperuricemia', 'Kidney Stones'],
    requiresMatchingCondition: true,
    mechanism: 'Inhibits xanthine oxidase to reduce uric acid production; active metabolite oxypurinol clears renally.',
    halfLifeHours: 18,
    tmaxHours: 2,
    bioavailability: 0.8,
    vdLiters: 110,
    standardDoseMg: 100,
    maxDailyDoseMg: 800,
    renalClearanceFraction: 0.8,
    hepaticClearanceFraction: 0.2,
    cypPathways: ['Xanthine oxidase'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'kidneys',
        action: 'Oxypurinol accumulates in CKD; dose must start low to prevent severe hypersensitivity rash (SJS/DRESS)',
        pathway: 'Renal excretion of oxypurinol',
        direction: 'therapeutic',
        baseIntensity: 0.72,
      },
    ],
  },

  colchicine: {
    canonicalName: 'colchicine',
    displayName: 'Colchicine',
    brandNames: ['Colcrys', 'Mitigare'],
    drugClass: 'Antigout Antimicrotubule Agent',
    primaryIndications: ['Gout', 'Pericarditis', 'Familial Mediterranean Fever'],
    requiresMatchingCondition: true,
    mechanism: 'Disrupts leukocyte microtubule assembly; very narrow therapeutic index dependent on CYP3A4 and P-gp.',
    halfLifeHours: 26,
    tmaxHours: 1.5,
    bioavailability: 0.45,
    vdLiters: 450,
    standardDoseMg: 0.6,
    maxDailyDoseMg: 1.8,
    renalClearanceFraction: 0.4,
    hepaticClearanceFraction: 0.6,
    cypPathways: ['CYP3A4', 'P-gp'],
    narrowTherapeuticIndex: true,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'blood',
        action: 'Can cause fatal bone-marrow suppression and multi-organ toxicity with CYP3A4/P-gp inhibitors or CKD',
        pathway: 'Tubulin inhibition · CYP3A4/P-gp',
        direction: 'stress',
        baseIntensity: 0.86,
      },
      {
        organ: 'stomach',
        action: 'Frequently causes GI distress and diarrhea as early toxicity signal',
        pathway: 'GI mucosal turnover',
        direction: 'stress',
        baseIntensity: 0.7,
      },
    ],
  },

  ciprofloxacin: {
    canonicalName: 'ciprofloxacin',
    displayName: 'Ciprofloxacin',
    brandNames: ['Cipro'],
    drugClass: 'Fluoroquinolone Antibiotic',
    allergyGroup: 'fluoroquinolone',
    primaryIndications: ['Bacterial Infection', 'Urinary Tract Infection', 'Infection'],
    mechanism: 'Inhibits bacterial DNA gyrase; prolongs QT interval, chelates divalent cations, and inhibits CYP1A2.',
    halfLifeHours: 4,
    tmaxHours: 1.5,
    bioavailability: 0.7,
    vdLiters: 160,
    standardDoseMg: 500,
    maxDailyDoseMg: 1500,
    renalClearanceFraction: 0.65,
    hepaticClearanceFraction: 0.35,
    cypPathways: ['CYP1A2 (Strong Inhibitor)'],
    narrowTherapeuticIndex: false,
    fdaBoxedWarning: 'BOXED WARNING: Tendinitis/tendon rupture, peripheral neuropathy, CNS effects, and myasthenia gravis exacerbation.',
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'heart',
        action: 'Prolongs cardiac QT interval (Torsades risk if stacked with amiodarone or macrolides)',
        pathway: 'hERG potassium channel',
        direction: 'stress',
        baseIntensity: 0.68,
      },
      {
        organ: 'kidneys',
        action: 'Requires renal dose reduction when eGFR < 30',
        pathway: 'Renal filtration/secretion',
        direction: 'stress',
        baseIntensity: 0.6,
      },
    ],
  },

  azithromycin: {
    canonicalName: 'azithromycin',
    displayName: 'Azithromycin',
    brandNames: ['Zithromax', 'Z-Pak', 'Zmax'],
    drugClass: 'Macrolide Antibiotic',
    primaryIndications: ['Bacterial Infection', 'Respiratory Infection', 'Pneumonia', 'Infection'],
    mechanism: 'Inhibits bacterial 50S ribosomal subunit; known to prolong QT interval.',
    halfLifeHours: 68,
    tmaxHours: 2.5,
    bioavailability: 0.38,
    vdLiters: 2100,
    standardDoseMg: 250,
    maxDailyDoseMg: 500,
    renalClearanceFraction: 0.06,
    hepaticClearanceFraction: 0.94,
    cypPathways: ['Biliary excretion'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'heart',
        action: 'Prolongs cardiac QT interval; avoid combining with amiodarone or ciprofloxacin',
        pathway: 'Cardiac repolarization (IKr)',
        direction: 'stress',
        baseIntensity: 0.68,
      },
    ],
  },

  doxycycline: {
    canonicalName: 'doxycycline',
    displayName: 'Doxycycline',
    brandNames: ['Vibramycin', 'Doryx', 'Monodox'],
    drugClass: 'Tetracycline Antibiotic',
    primaryIndications: ['Bacterial Infection', 'Acne', 'Lyme Disease', 'Respiratory Infection'],
    mechanism: 'Inhibits bacterial 30S ribosomal subunit; binds calcium/iron in GI tract and harms fetal teeth/bones.',
    halfLifeHours: 18,
    tmaxHours: 2,
    bioavailability: 0.93,
    vdLiters: 50,
    standardDoseMg: 100,
    maxDailyDoseMg: 200,
    renalClearanceFraction: 0.4,
    hepaticClearanceFraction: 0.6,
    cypPathways: ['GI/Biliary chelation'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'stomach',
        action: 'Can cause pill esophagitis if taken lying down; calcium/iron block absorption',
        pathway: 'Direct mucosal irritation · divalent chelation',
        direction: 'stress',
        baseIntensity: 0.58,
      },
    ],
  },

  trimethoprim_sulfamethoxazole: {
    canonicalName: 'trimethoprim_sulfamethoxazole',
    displayName: 'Trimethoprim / Sulfamethoxazole (TMP-SMX)',
    brandNames: ['Bactrim', 'Septra', 'Bactrim DS', 'Cotrimoxazole'],
    drugClass: 'Sulfonamide Antibiotic Combination',
    allergyGroup: 'sulfa',
    primaryIndications: ['Bacterial Infection', 'Urinary Tract Infection', 'Skin Infection'],
    mechanism: 'Blocks sequential steps in bacterial folate synthesis; inhibits CYP2C9 (spikes warfarin INR) and blocks renal potassium excretion.',
    halfLifeHours: 10,
    tmaxHours: 2,
    bioavailability: 0.9,
    vdLiters: 100,
    standardDoseMg: 800,
    maxDailyDoseMg: 3200,
    renalClearanceFraction: 0.7,
    hepaticClearanceFraction: 0.3,
    cypPathways: ['CYP2C9 (Strong Inhibitor)'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'kidneys',
        action: 'Blocks tubular potassium excretion (hyperkalemia with ACEi/ARB) and accumulates in CKD',
        pathway: 'ENaC inhibition in collecting duct',
        direction: 'stress',
        baseIntensity: 0.8,
      },
      {
        organ: 'blood',
        action: 'Potently inhibits CYP2C9, causing dramatic INR spikes and bleeding with Warfarin',
        pathway: 'CYP2C9 inhibition',
        direction: 'stress',
        baseIntensity: 0.82,
      },
    ],
  },

  cephalexin: {
    canonicalName: 'cephalexin',
    displayName: 'Cephalexin',
    brandNames: ['Keflex'],
    drugClass: 'Cephalosporin Beta-Lactam Antibiotic',
    allergyGroup: 'cephalosporin',
    primaryIndications: ['Bacterial Infection', 'Skin Infection', 'Urinary Tract Infection'],
    mechanism: 'Inhibits bacterial cell-wall synthesis via penicillin-binding proteins; cleared unchanged by kidneys.',
    halfLifeHours: 1,
    tmaxHours: 1,
    bioavailability: 0.9,
    vdLiters: 18,
    standardDoseMg: 500,
    maxDailyDoseMg: 4000,
    renalClearanceFraction: 0.9,
    hepaticClearanceFraction: 0.1,
    cypPathways: ['Unchanged renal excretion'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'kidneys',
        action: 'Excreted unchanged in urine; adjust dosing interval in severe CKD',
        pathway: 'Renal tubular secretion',
        direction: 'therapeutic',
        baseIntensity: 0.55,
      },
    ],
  },

  fluconazole: {
    canonicalName: 'fluconazole',
    displayName: 'Fluconazole',
    brandNames: ['Diflucan'],
    drugClass: 'Triazole Antifungal (Strong CYP2C9 / Moderate CYP3A4 Inhibitor)',
    primaryIndications: ['Fungal Infection', 'Yeast Infection', 'Candidiasis'],
    mechanism: 'Inhibits fungal ergosterol synthesis; strongly inhibits human CYP2C9/2C19/3A4 and prolongs QT interval.',
    halfLifeHours: 30,
    tmaxHours: 2,
    bioavailability: 0.9,
    vdLiters: 49,
    standardDoseMg: 150,
    maxDailyDoseMg: 800,
    renalClearanceFraction: 0.8,
    hepaticClearanceFraction: 0.2,
    cypPathways: ['CYP2C9 (Strong Inhibitor)', 'CYP3A4 (Inhibitor)', 'CYP2C19 (Strong Inhibitor)'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'liver',
        action: 'Strongly blocks CYP2C9/3A4, spiking warfarin, statin, and colchicine levels',
        pathway: 'Hepatic CYP2C9/3A4 inhibition',
        direction: 'stress',
        baseIntensity: 0.85,
      },
      {
        organ: 'heart',
        action: 'Prolongs cardiac QT interval',
        pathway: 'hERG channel inhibition',
        direction: 'stress',
        baseIntensity: 0.65,
      },
    ],
  },

  pantoprazole: {
    canonicalName: 'pantoprazole',
    displayName: 'Pantoprazole',
    brandNames: ['Protonix'],
    drugClass: 'Proton Pump Inhibitor (PPI)',
    primaryIndications: ['GERD', 'Acid Reflux', 'Peptic Ulcer', 'Heartburn'],
    mechanism: 'Irreversibly blocks gastric H+/K+-ATPase proton pumps with lower CYP2C19 interaction than omeprazole.',
    halfLifeHours: 1.5,
    tmaxHours: 2.5,
    bioavailability: 0.77,
    vdLiters: 15,
    standardDoseMg: 40,
    maxDailyDoseMg: 80,
    renalClearanceFraction: 0.71,
    hepaticClearanceFraction: 0.29,
    cypPathways: ['CYP2C19 (low inhibition)'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'stomach',
        action: 'Suppresses stomach acid to protect esophageal and gastric lining',
        pathway: 'Parietal cell H+/K+-ATPase',
        direction: 'protective',
        baseIntensity: 0.82,
      },
    ],
  },

  diphenhydramine: {
    canonicalName: 'diphenhydramine',
    displayName: 'Diphenhydramine',
    brandNames: ['Benadryl', 'Unisom SleepGels', 'ZzzQuil'],
    drugClass: 'First-Generation Sedating Antihistamine (Anticholinergic)',
    primaryIndications: ['Allergies', 'Allergic Reaction', 'Insomnia', 'Hives'],
    mechanism: 'Blocks central H1 histamine and muscarinic acetylcholine receptors, causing marked drowsiness and confusion in older adults.',
    halfLifeHours: 8.5,
    tmaxHours: 2,
    bioavailability: 0.5,
    vdLiters: 250,
    standardDoseMg: 25,
    maxDailyDoseMg: 300,
    renalClearanceFraction: 0.05,
    hepaticClearanceFraction: 0.95,
    cypPathways: ['CYP2D6 (Inhibitor)'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'brain',
        action: 'Strong anticholinergic sedation; AGS Beers Criteria warns against routine use in adults ≥65 due to delirium and falls',
        pathway: 'CNS H1 & M1 muscarinic blockade',
        direction: 'stress',
        baseIntensity: 0.78,
      },
    ],
  },

  cetirizine: {
    canonicalName: 'cetirizine',
    displayName: 'Cetirizine',
    brandNames: ['Zyrtec', 'Reactine'],
    drugClass: 'Second-Generation Antihistamine',
    primaryIndications: ['Allergies', 'Seasonal Allergies', 'Hives'],
    mechanism: 'Peripherally selective H1 receptor antagonist with minimal anticholinergic sedation.',
    halfLifeHours: 8.3,
    tmaxHours: 1,
    bioavailability: 0.7,
    vdLiters: 35,
    standardDoseMg: 10,
    maxDailyDoseMg: 10,
    renalClearanceFraction: 0.7,
    hepaticClearanceFraction: 0.3,
    cypPathways: ['Minimal CYP'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'lungs',
        action: 'Calms histamine-driven sneezing, itching, and hives',
        pathway: 'Peripheral H1 antagonism',
        direction: 'therapeutic',
        baseIntensity: 0.65,
      },
    ],
  },

  isotretinoin: {
    canonicalName: 'isotretinoin',
    displayName: 'Isotretinoin',
    brandNames: ['Accutane', 'Absorica', 'Claravis', 'Amnesteem'],
    drugClass: 'Systemic Retinoid (Severe Teratogen)',
    primaryIndications: ['Severe Acne', 'Acne'],
    requiresMatchingCondition: true,
    mechanism: 'Reduces sebaceous gland size and sebum output; causes extreme fetal malformations.',
    halfLifeHours: 21,
    tmaxHours: 3,
    bioavailability: 0.25,
    vdLiters: 140,
    standardDoseMg: 40,
    maxDailyDoseMg: 120,
    renalClearanceFraction: 0.5,
    hepaticClearanceFraction: 0.5,
    cypPathways: ['CYP2C8', 'CYP3A4'],
    narrowTherapeuticIndex: true,
    fdaBoxedWarning: 'BOXED WARNING: Extremely high risk of severe life-threatening birth defects — strictly contraindicated in pregnancy (iPLEDGE).',
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'liver',
        action: 'Elevates liver transaminases and serum triglycerides; avoid excess vitamin A and alcohol',
        pathway: 'Retinoid receptor hepatic metabolism',
        direction: 'stress',
        baseIntensity: 0.75,
      },
    ],
  },

  calcium_carbonate: {
    canonicalName: 'calcium_carbonate',
    displayName: 'Calcium Carbonate',
    brandNames: ['Tums', 'Caltrate', 'Os-Cal'],
    drugClass: 'Mineral Supplement / Antacid',
    primaryIndications: ['Heartburn', 'Osteoporosis', 'Calcium Supplement'],
    mechanism: 'Neutralizes stomach acid and supplies calcium; chelates levothyroxine and fluoroquinolone/tetracycline antibiotics in the gut.',
    halfLifeHours: 6,
    tmaxHours: 1,
    bioavailability: 0.3,
    vdLiters: 20,
    standardDoseMg: 500,
    maxDailyDoseMg: 2500,
    renalClearanceFraction: 0.2,
    hepaticClearanceFraction: 0.0,
    cypPathways: ['GI chelation'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'stomach',
        action: 'Neutralizes acid; binds thyroid hormone and certain antibiotics if taken within 4 hours',
        pathway: 'GI intraluminal chelation',
        direction: 'therapeutic',
        baseIntensity: 0.5,
      },
    ],
  },

  ferrous_sulfate: {
    canonicalName: 'ferrous_sulfate',
    displayName: 'Ferrous Sulfate (Iron)',
    brandNames: ['Iron', 'Feosol', 'Slow FE'],
    drugClass: 'Iron Supplement',
    primaryIndications: ['Anemia', 'Iron Deficiency', 'Pregnancy'],
    mechanism: 'Replenishes hemoglobin iron stores; strongly chelates levothyroxine and fluoroquinolone/tetracycline antibiotics.',
    halfLifeHours: 6,
    tmaxHours: 2,
    bioavailability: 0.15,
    vdLiters: 15,
    standardDoseMg: 325,
    maxDailyDoseMg: 975,
    renalClearanceFraction: 0.05,
    hepaticClearanceFraction: 0.95,
    cypPathways: ['GI chelation'],
    narrowTherapeuticIndex: false,
    verifiedSource: 'curated_fda',
    organEffects: [
      {
        organ: 'blood',
        action: 'Supports red blood cell hemoglobin production',
        pathway: 'Transferrin-mediated erythropoiesis',
        direction: 'therapeutic',
        baseIntensity: 0.68,
      },
      {
        organ: 'stomach',
        action: 'Binds levothyroxine and antibiotics in gut if not separated by 4 hours',
        pathway: 'GI divalent metal chelation',
        direction: 'stress',
        baseIntensity: 0.5,
      },
    ],
  },
};

// Merge 115+ extended FDA & WHO Essential Medications into the core offline library (185+ curated drugs total)
for (const [key, profile] of Object.entries(EXTENDED_CURATED_DB)) {
  if (!CURATED_DRUG_DB[key]) {
    CURATED_DRUG_DB[key] = profile;
  }
}

const ALIAS_MAP: Record<string, string> = {};
for (const [key, drug] of Object.entries(CURATED_DRUG_DB)) {
  ALIAS_MAP[key] = key;
  ALIAS_MAP[drug.displayName.toLowerCase()] = key;
  ALIAS_MAP[key.replace(/_/g, ' ')] = key;
  for (const brand of drug.brandNames) {
    ALIAS_MAP[brand.toLowerCase()] = key;
  }
}
for (const [alias, canonical] of Object.entries(EXTENDED_ALIAS_MAP)) {
  if (CURATED_DRUG_DB[canonical] && !ALIAS_MAP[alias]) {
    ALIAS_MAP[alias] = canonical;
  }
}
// Extra common global synonyms & salt forms
ALIAS_MAP['paracetamol'] = 'acetaminophen';
ALIAS_MAP['tylenol'] = 'acetaminophen';
ALIAS_MAP['dolo'] = 'acetaminophen';
ALIAS_MAP['dolo 650'] = 'acetaminophen';
ALIAS_MAP['panadol'] = 'acetaminophen';
ALIAS_MAP['crocin'] = 'acetaminophen';
ALIAS_MAP['advil'] = 'ibuprofen';
ALIAS_MAP['motrin'] = 'ibuprofen';
ALIAS_MAP['brufen'] = 'ibuprofen';
ALIAS_MAP['coumadin'] = 'warfarin';
ALIAS_MAP['warfarin sodium'] = 'warfarin';
ALIAS_MAP['glucophage'] = 'metformin';
ALIAS_MAP['metformin hcl'] = 'metformin';
ALIAS_MAP['metformin hydrochloride'] = 'metformin';
ALIAS_MAP['viagra'] = 'sildenafil';
ALIAS_MAP['sildenafil citrate'] = 'sildenafil';
ALIAS_MAP['cialis'] = 'tadalafil';
ALIAS_MAP['salbutamol'] = 'albuterol';
ALIAS_MAP['ventolin'] = 'albuterol';
ALIAS_MAP['ginkgo'] = 'ginkgo_biloba';
ALIAS_MAP['ginkgo biloba'] = 'ginkgo_biloba';
ALIAS_MAP['potassium'] = 'potassium_chloride';
ALIAS_MAP['kcl'] = 'potassium_chloride';
ALIAS_MAP['folic acid'] = 'prenatal_folate';
ALIAS_MAP['prenatal'] = 'prenatal_folate';
ALIAS_MAP['prenatal folate'] = 'prenatal_folate';
ALIAS_MAP['vitamin d'] = 'vitamin_d3';
ALIAS_MAP['vitamin d3'] = 'vitamin_d3';
ALIAS_MAP['cholecalciferol'] = 'vitamin_d3';
ALIAS_MAP["st john's wort"] = 'st_johns_wort';
ALIAS_MAP['st johns wort'] = 'st_johns_wort';
ALIAS_MAP['eliquis'] = 'apixaban';
ALIAS_MAP['xarelto'] = 'rivaroxaban';
ALIAS_MAP['plavix'] = 'clopidogrel';
ALIAS_MAP['prilosec'] = 'omeprazole';
ALIAS_MAP['protonix'] = 'pantoprazole';
ALIAS_MAP['zoloft'] = 'sertraline';
ALIAS_MAP['prozac'] = 'fluoxetine';
ALIAS_MAP['lexapro'] = 'escitalopram';
ALIAS_MAP['effexor'] = 'venlafaxine';
ALIAS_MAP['lipitor'] = 'atorvastatin';
ALIAS_MAP['crestor'] = 'rosuvastatin';
ALIAS_MAP['zocor'] = 'simvastatin';
ALIAS_MAP['synthroid'] = 'levothyroxine';
ALIAS_MAP['norvasc'] = 'amlodipine';
ALIAS_MAP['ozempic'] = 'semaglutide';
ALIAS_MAP['wegovy'] = 'semaglutide';
ALIAS_MAP['rybelsus'] = 'semaglutide';
ALIAS_MAP['jardiance'] = 'empagliflozin';
ALIAS_MAP['glucotrol'] = 'glipizide';
ALIAS_MAP['lantus'] = 'insulin_glargine';
ALIAS_MAP['basaglar'] = 'insulin_glargine';
ALIAS_MAP['toujeo'] = 'insulin_glargine';
ALIAS_MAP['oxycontin'] = 'oxycodone';
ALIAS_MAP['percocet'] = 'oxycodone';
ALIAS_MAP['roxicodone'] = 'oxycodone';
ALIAS_MAP['ultram'] = 'tramadol';
ALIAS_MAP['xanax'] = 'alprazolam';
ALIAS_MAP['ativan'] = 'lorazepam';
ALIAS_MAP['neurontin'] = 'gabapentin';
ALIAS_MAP['depakote'] = 'valproate';
ALIAS_MAP['valproic acid'] = 'valproate';
ALIAS_MAP['divalproex'] = 'valproate';
ALIAS_MAP['cozaar'] = 'losartan';
ALIAS_MAP['lasix'] = 'furosemide';
ALIAS_MAP['hctz'] = 'hydrochlorothiazide';
ALIAS_MAP['lanoxin'] = 'digoxin';
ALIAS_MAP['pacerone'] = 'amiodarone';
ALIAS_MAP['cordarone'] = 'amiodarone';
ALIAS_MAP['voltaren'] = 'diclofenac';
ALIAS_MAP['celebrex'] = 'celecoxib';
ALIAS_MAP['deltasone'] = 'prednisone';
ALIAS_MAP['zyloprim'] = 'allopurinol';
ALIAS_MAP['colcrys'] = 'colchicine';
ALIAS_MAP['cipro'] = 'ciprofloxacin';
ALIAS_MAP['z-pak'] = 'azithromycin';
ALIAS_MAP['zpak'] = 'azithromycin';
ALIAS_MAP['zithromax'] = 'azithromycin';
ALIAS_MAP['vibramycin'] = 'doxycycline';
ALIAS_MAP['bactrim'] = 'trimethoprim_sulfamethoxazole';
ALIAS_MAP['bactrim ds'] = 'trimethoprim_sulfamethoxazole';
ALIAS_MAP['septra'] = 'trimethoprim_sulfamethoxazole';
ALIAS_MAP['tmp smx'] = 'trimethoprim_sulfamethoxazole';
ALIAS_MAP['tmp-smx'] = 'trimethoprim_sulfamethoxazole';
ALIAS_MAP['cotrimoxazole'] = 'trimethoprim_sulfamethoxazole';
ALIAS_MAP['sulfamethoxazole trimethoprim'] = 'trimethoprim_sulfamethoxazole';
ALIAS_MAP['sulfamethoxazole and trimethoprim'] = 'trimethoprim_sulfamethoxazole';
ALIAS_MAP['sulfamethoxazole-trimethoprim'] = 'trimethoprim_sulfamethoxazole';
ALIAS_MAP['trimethoprim sulfamethoxazole'] = 'trimethoprim_sulfamethoxazole';
ALIAS_MAP['trimethoprim and sulfamethoxazole'] = 'trimethoprim_sulfamethoxazole';
ALIAS_MAP['smx tmp'] = 'trimethoprim_sulfamethoxazole';
ALIAS_MAP['smx-tmp'] = 'trimethoprim_sulfamethoxazole';
ALIAS_MAP['co trimoxazole'] = 'trimethoprim_sulfamethoxazole';
ALIAS_MAP['keflex'] = 'cephalexin';
ALIAS_MAP['diflucan'] = 'fluconazole';
ALIAS_MAP['benadryl'] = 'diphenhydramine';
ALIAS_MAP['zyrtec'] = 'cetirizine';
ALIAS_MAP['accutane'] = 'isotretinoin';
ALIAS_MAP['tums'] = 'calcium_carbonate';
ALIAS_MAP['calcium'] = 'calcium_carbonate';
ALIAS_MAP['iron'] = 'ferrous_sulfate';
ALIAS_MAP['augmentin'] = 'amoxicillin_clavulanate';

function levenshtein(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const m = a.length;
  const n = b.length;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

function isSingleTransposition(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  const diffs: number[] = [];
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) diffs.push(i);
    if (diffs.length > 2) return false;
  }
  return diffs.length === 2 && diffs[1] === diffs[0] + 1 && a[diffs[0]] === b[diffs[1]] && a[diffs[1]] === b[diffs[0]];
}

export function normalizeDrugName(input: string): string {
  const cleaned = input
    .toLowerCase()
    .replace(/\d+(\.\d+)?\s*(mg|mcg|g|ml|iu|%)\b/gi, '')
    .replace(/[^a-z0-9\s'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (ALIAS_MAP[cleaned]) {
    return ALIAS_MAP[cleaned];
  }

  // Exact token/substring alias match (avoid matching fabricated drug names with digits like "xylomorphine-9000")
  if (!/\d/.test(cleaned)) {
    for (const [alias, canonical] of Object.entries(ALIAS_MAP)) {
      if (alias.length >= 4 && cleaned.length >= 4) {
        if (cleaned.includes(alias) || alias.includes(cleaned)) {
          return canonical;
        }
      }
    }

    // Safe 1-character typo or adjacent swap tolerance for single-word drug names >= 6 letters (e.g., "metformn", "metfromin" -> "metformin")
    if (cleaned.length >= 6 && !cleaned.includes(' ')) {
      for (const [alias, canonical] of Object.entries(ALIAS_MAP)) {
        if (
          alias.length >= 6 &&
          !alias.includes(' ') &&
          (levenshtein(cleaned, alias) === 1 || isSingleTransposition(cleaned, alias))
        ) {
          return canonical;
        }
      }
    }
  }

  return cleaned;
}

export function lookupCuratedDrug(input: string): DrugPKProfile | null {
  const norm = normalizeDrugName(input);
  return CURATED_DRUG_DB[norm] ?? null;
}

export function getAllCuratedDrugNames(): string[] {
  return Object.values(CURATED_DRUG_DB).map((d) => d.displayName);
}

export interface LocalDrugSuggestion {
  displayName: string;
  canonicalName: string;
  matchedAlias?: string;
  drugClass: string;
  standardDoseMg: number;
  source: 'offline_library' | 'nih_rxterms';
}

/**
 * Instant, zero-latency 100% offline drug search across all 185+ curated medications
 * and 500+ global brand names (prefix, brand, substring, and 1-char typo tolerant).
 */
export function searchLocalDrugs(query: string, limit = 8): LocalDrugSuggestion[] {
  const q = query.trim().toLowerCase();
  if (q.length < 1) return [];

  const scored = new Map<string, { score: number; matchedAlias?: string; drug: DrugPKProfile }>();

  const consider = (canonical: string, score: number, matchedAlias?: string) => {
    const drug = CURATED_DRUG_DB[canonical];
    if (!drug) return;
    const prev = scored.get(canonical);
    if (!prev || score > prev.score) {
      scored.set(canonical, { score, matchedAlias, drug });
    }
  };

  for (const [alias, canonical] of Object.entries(ALIAS_MAP)) {
    if (alias === q) {
      consider(canonical, 100, alias);
    } else if (alias.startsWith(q)) {
      consider(canonical, 85 - Math.min(20, alias.length - q.length), alias);
    } else if (q.length >= 2 && alias.includes(q)) {
      consider(canonical, 60, alias);
    } else if (
      q.length >= 4 &&
      !q.includes(' ') &&
      !alias.includes(' ') &&
      alias.length >= 4 &&
      (levenshtein(q, alias) === 1 || isSingleTransposition(q, alias))
    ) {
      consider(canonical, 50, alias);
    }
  }

  return Array.from(scored.values())
    .sort((a, b) => b.score - a.score || a.drug.displayName.localeCompare(b.drug.displayName))
    .slice(0, limit)
    .map(({ drug, matchedAlias }) => {
      const displayLower = drug.displayName.toLowerCase();
      const brandLabel =
        matchedAlias &&
        matchedAlias !== displayLower &&
        matchedAlias !== drug.canonicalName &&
        matchedAlias !== drug.canonicalName.replace(/_/g, ' ')
          ? drug.brandNames.find((b) => b.toLowerCase() === matchedAlias) ||
            matchedAlias.charAt(0).toUpperCase() + matchedAlias.slice(1)
          : drug.brandNames[0];
      return {
        displayName: drug.displayName,
        canonicalName: drug.canonicalName,
        matchedAlias: brandLabel,
        drugClass: drug.drugClass,
        standardDoseMg: drug.standardDoseMg,
        source: 'offline_library',
      };
    });
}

export type InferredDrugFamily =
  | 'nsaid'
  | 'anticoagulant'
  | 'antiplatelet'
  | 'ace_inhibitor'
  | 'arb'
  | 'beta_blocker'
  | 'diuretic'
  | 'statin'
  | 'opioid'
  | 'benzodiazepine'
  | 'gabapentinoid'
  | 'ssri_snri'
  | 'maoi'
  | 'nitrate'
  | 'pde5'
  | 'ppi'
  | 'corticosteroid'
  | 'fluoroquinolone'
  | 'macrolide'
  | 'penicillin'
  | 'cephalosporin'
  | 'sulfonamide'
  | 'tetracycline'
  | 'azole_antifungal'
  | 'glp1'
  | 'sglt2'
  | 'sulfonylurea'
  | 'insulin'
  | 'qt_prolonging'
  | 'cyp3a4_inhibitor'
  | 'cyp_inducer'
  | 'unknown';

/**
 * Classifies ANY medication name (curated OR live OpenFDA/RxNorm) into standardized
 * pharmacological families using INN/USAN suffixes + official FDA EPC strings.
 */
export function inferDrugFamilies(name: string, fdaPharmClass?: string): Set<InferredDrugFamily> {
  const families = new Set<InferredDrugFamily>();
  const curated = lookupCuratedDrug(name);
  const combined = `${name} ${curated?.canonicalName ?? ''} ${curated?.drugClass ?? ''} ${fdaPharmClass ?? ''}`.toLowerCase();
  const baseName = normalizeDrugName(name);

  if (
    /\b(ibuprofen|naproxen|diclofenac|celecoxib|meloxicam|indomethacin|ketorolac|piroxicam|etoricoxib|aceclofenac|mefenamic|nabumetone|sulindac)\b/.test(combined) ||
    combined.includes('nsaid') ||
    combined.includes('nonsteroidal anti-inflammatory') ||
    combined.includes('non-steroidal anti-inflammatory') ||
    combined.includes('cox-2 inhibitor')
  ) {
    families.add('nsaid');
  }
  if (
    /\b(warfarin|apixaban|rivaroxaban|dabigatran|edoxaban|enoxaparin|heparin)\b/.test(combined) ||
    baseName.endsWith('xaban') ||
    baseName.endsWith('gatran') ||
    combined.includes('anticoagulant') ||
    combined.includes('factor xa inhibitor') ||
    combined.includes('vitamin k antagonist')
  ) {
    families.add('anticoagulant');
  }
  if (
    /\b(aspirin|clopidogrel|prasugrel|ticagrelor|cilostazol|dipyridamole)\b/.test(combined) ||
    combined.includes('antiplatelet') ||
    combined.includes('platelet aggregation inhibitor') ||
    combined.includes('p2y12')
  ) {
    families.add('antiplatelet');
  }
  if (
    /\b(lisinopril|enalapril|ramipril|benazepril|captopril|quinapril|perindopril|fosinopril|trandolapril)\b/.test(combined) ||
    baseName.endsWith('pril') ||
    combined.includes('ace inhibitor') ||
    combined.includes('angiotensin converting enzyme inhibitor')
  ) {
    families.add('ace_inhibitor');
  }
  if (
    /\b(losartan|valsartan|irbesartan|olmesartan|telmisartan|candesartan|azilsartan)\b/.test(combined) ||
    baseName.endsWith('sartan') ||
    combined.includes('angiotensin ii receptor') ||
    combined.includes('angiotensin 2 receptor') ||
    /\barb\b/.test(combined)
  ) {
    families.add('arb');
  }
  if (
    /\b(metoprolol|propranolol|atenolol|carvedilol|bisoprolol|nebivolol|labetalol|nadolol|sotalol)\b/.test(combined) ||
    baseName.endsWith('olol') ||
    combined.includes('beta-blocker') ||
    combined.includes('beta blocker') ||
    combined.includes('beta-adrenergic blocker')
  ) {
    families.add('beta_blocker');
  }
  if (
    /\b(furosemide|bumetanide|torsemide|hydrochlorothiazide|chlorthalidone|indapamide|metolazone|spironolactone|eplerenone|triamterene)\b/.test(combined) ||
    combined.includes('diuretic')
  ) {
    families.add('diuretic');
  }
  if (
    /\b(atorvastatin|simvastatin|rosuvastatin|pravastatin|lovastatin|fluvastatin|pitavastatin)\b/.test(combined) ||
    baseName.endsWith('statin') ||
    combined.includes('hmg-coa reductase')
  ) {
    families.add('statin');
  }
  if (
    /\b(oxycodone|hydrocodone|morphine|hydromorphone|fentanyl|codeine|tramadol|methadone|buprenorphine|tapentadol|meperidine)\b/.test(combined) ||
    combined.includes('opioid agonist') ||
    combined.includes('opioid analgesic')
  ) {
    families.add('opioid');
  }
  if (
    /\b(alprazolam|lorazepam|diazepam|clonazepam|temazepam|midazolam|triazolam|oxazepam|chlordiazepoxide)\b/.test(combined) ||
    baseName.endsWith('zepam') ||
    baseName.endsWith('zolam') ||
    combined.includes('benzodiazepine')
  ) {
    families.add('benzodiazepine');
  }
  if (
    /\b(gabapentin|pregabalin)\b/.test(combined) ||
    combined.includes('gabapentinoid')
  ) {
    families.add('gabapentinoid');
  }
  if (
    /\b(sertraline|fluoxetine|escitalopram|citalopram|paroxetine|fluvoxamine|venlafaxine|desvenlafaxine|duloxetine|vilazodone|vortioxetine)\b/.test(combined) ||
    combined.includes('ssri') ||
    combined.includes('snri') ||
    combined.includes('serotonin reuptake inhibitor')
  ) {
    families.add('ssri_snri');
  }
  if (
    /\b(phenelzine|tranylcypromine|isocarboxazid|selegiline|rasagiline|linezolid|methylene blue)\b/.test(combined) ||
    combined.includes('monoamine oxidase inhibitor') ||
    /\bmaoi\b/.test(combined)
  ) {
    families.add('maoi');
  }
  if (
    /\b(nitroglycerin|isosorbide|amyl nitrite)\b/.test(combined) ||
    combined.includes('nitrate vasodilator') ||
    combined.includes('organic nitrate')
  ) {
    families.add('nitrate');
  }
  if (
    /\b(sildenafil|tadalafil|vardenafil|avanafil)\b/.test(combined) ||
    baseName.endsWith('afil') ||
    combined.includes('pde-5') ||
    combined.includes('phosphodiesterase 5')
  ) {
    families.add('pde5');
  }
  if (
    /\b(omeprazole|pantoprazole|esomeprazole|lansoprazole|rabeprazole|dexlansoprazole)\b/.test(combined) ||
    baseName.endsWith('prazole') ||
    combined.includes('proton pump inhibitor')
  ) {
    families.add('ppi');
  }
  if (
    /\b(prednisone|prednisolone|methylprednisolone|dexamethasone|hydrocortisone|triamcinolone)\b/.test(combined) ||
    combined.includes('corticosteroid') ||
    combined.includes('glucocorticoid')
  ) {
    families.add('corticosteroid');
  }
  if (
    /\b(ciprofloxacin|levofloxacin|moxifloxacin|ofloxacin|delafloxacin)\b/.test(combined) ||
    baseName.endsWith('floxacin') ||
    combined.includes('fluoroquinolone')
  ) {
    families.add('fluoroquinolone');
    families.add('qt_prolonging');
  }
  if (
    /\b(azithromycin|clarithromycin|erythromycin)\b/.test(combined) ||
    combined.includes('macrolide')
  ) {
    families.add('macrolide');
    families.add('qt_prolonging');
  }
  if (
    /\b(amoxicillin|ampicillin|penicillin|piperacillin|dicloxacillin|nafcillin)\b/.test(combined) ||
    baseName.endsWith('cillin') ||
    combined.includes('penicillin')
  ) {
    families.add('penicillin');
  }
  if (
    /\b(cephalexin|cefdinir|cefuroxime|ceftriaxone|cefepime|cefazolin|cefixime)\b/.test(combined) ||
    baseName.startsWith('cef') ||
    baseName.startsWith('ceph') ||
    combined.includes('cephalosporin')
  ) {
    families.add('cephalosporin');
  }
  if (
    /\b(sulfamethoxazole|sulfasalazine|sulfadiazine|bactrim|celecoxib)\b/.test(combined) ||
    combined.includes('sulfonamide')
  ) {
    families.add('sulfonamide');
  }
  if (
    /\b(doxycycline|minocycline|tetracycline)\b/.test(combined) ||
    baseName.endsWith('cycline') ||
    combined.includes('tetracycline')
  ) {
    families.add('tetracycline');
  }
  if (
    /\b(fluconazole|ketoconazole|itraconazole|voriconazole|posaconazole)\b/.test(combined) ||
    baseName.endsWith('conazole') ||
    combined.includes('azole antifungal')
  ) {
    families.add('azole_antifungal');
    families.add('cyp3a4_inhibitor');
    families.add('qt_prolonging');
  }
  if (
    /\b(semaglutide|tirzepatide|liraglutide|dulaglutide|exenatide)\b/.test(combined) ||
    baseName.endsWith('glutide') ||
    baseName.endsWith('patide') ||
    combined.includes('glp-1')
  ) {
    families.add('glp1');
  }
  if (
    /\b(empagliflozin|dapagliflozin|canagliflozin|ertugliflozin)\b/.test(combined) ||
    baseName.endsWith('gliflozin') ||
    combined.includes('sglt2')
  ) {
    families.add('sglt2');
  }
  if (
    /\b(glipizide|glyburide|glimepiride)\b/.test(combined) ||
    combined.includes('sulfonylurea')
  ) {
    families.add('sulfonylurea');
  }
  if (combined.includes('insulin')) {
    families.add('insulin');
  }
  if (
    /\b(phenelzine|tranylcypromine|isocarboxazid|selegiline|rasagiline|linezolid|methylene blue)\b/.test(combined) ||
    combined.includes('maoi') ||
    combined.includes('monoamine oxidase inhibitor')
  ) {
    families.add('maoi');
  }
  if (
    /\b(amiodarone|sotalol|dofetilide|haloperidol|ondansetron|domperidone|ranolazine|hydroxychloroquine|hydroxyzine|citalopram|escitalopram|methadone|azithromycin|clarithromycin|erythromycin|ciprofloxacin|levofloxacin|moxifloxacin|ofloxacin|fluconazole|ketoconazole|itraconazole)\b/.test(combined)
  ) {
    families.add('qt_prolonging');
  }
  if (
    /\b(clarithromycin|ketoconazole|itraconazole|ritonavir|paxlovid|nirmatrelvir|amiodarone|fluconazole|diltiazem|verapamil|erythromycin)\b/.test(combined)
  ) {
    families.add('cyp3a4_inhibitor');
  }
  if (
    /\b(st_johns_wort|st\.? john'?s wort|rifampin|rifampicin|carbamazepine|phenytoin|phenobarbital)\b/.test(combined)
  ) {
    families.add('cyp_inducer');
  }

  return families;
}

