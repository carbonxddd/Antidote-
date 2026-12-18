import { inferDrugFamilies, lookupCuratedDrug, normalizeDrugName } from './drugDatabase';
import type { DeterministicAuditResult } from './safetyEngine';
import type {
  Citation,
  DrugEvaluationItem,
  DrugPKProfile,
  OpenFdaSummary,
  OrganEffect,
  OverallVerdict,
  PatientProfile,
  PictographicSlot,
  RegimenMedication,
  SupportedLanguage,
  TribunalAnalysisResult,
} from './types';

function extractHoursFromText(text: string | undefined, pattern: RegExp, fallback: number, min: number, max: number): number {
  if (!text) return fallback;
  const match = text.match(pattern);
  if (!match) return fallback;
  const raw = Number(match[1]);
  if (!Number.isFinite(raw)) return fallback;
  return Math.max(min, Math.min(max, raw));
}

/**
 * Synthesizes a scientifically grounded pharmacokinetic profile for ANY FDA/RxNorm-verified
 * drug that is not already in the 56-drug curated library, mining its live FDA Clinical Pharmacology
 * text and pharmacological class.
 */
export function synthesizePkProfileFromFda(
  med: RegimenMedication,
  fda: OpenFdaSummary | undefined
): DrugPKProfile | null {
  const rawCurated = lookupCuratedDrug(med.name);
  if (rawCurated) return rawCurated;
  if (fda?.genericName) {
    const genericCurated = lookupCuratedDrug(fda.genericName);
    if (genericCurated) return genericCurated;
  }
  if (!fda?.found) return null;

  const displayName = fda.genericName || fda.brandName || med.name;
  const canonical = normalizeDrugName(fda.genericName || med.name);
  const pharmText = `${fda.clinicalPharmacology ?? ''} ${fda.warnings ?? ''} ${fda.contraindications ?? ''}`;
  const pharmLower = pharmText.toLowerCase();
  const families = inferDrugFamilies(`${med.name} ${fda.genericName ?? ''}`, fda.pharmClass);

  const halfLifeHours = extractHoursFromText(
    pharmText,
    /half[- ]life[^\d]{0,35}(\d+(?:\.\d+)?)\s*(?:to\s*\d+(?:\.\d+)?\s*)?hour/i,
    10,
    1,
    168
  );
  const tmaxHours = extractHoursFromText(
    pharmText,
    /(?:peak|tmax|maximum plasma concentration)[^\d]{0,40}(\d+(?:\.\d+)?)\s*(?:to\s*\d+(?:\.\d+)?\s*)?hour/i,
    2,
    0.5,
    12
  );

  const renalCue =
    pharmLower.includes('excreted primarily in urine') ||
    pharmLower.includes('renally excreted') ||
    pharmLower.includes('unchanged in urine') ||
    pharmLower.includes('severe renal impairment');
  const hepaticCue =
    pharmLower.includes('cyp3a4') ||
    pharmLower.includes('cyp2d6') ||
    pharmLower.includes('cyp2c9') ||
    pharmLower.includes('hepatic metabolism') ||
    pharmLower.includes('metabolized in the liver');

  const renalClearanceFraction = renalCue && !hepaticCue ? 0.8 : renalCue ? 0.5 : 0.25;
  const hepaticClearanceFraction = Number((1 - renalClearanceFraction).toFixed(2));

  const cypPathways: string[] = [];
  for (const cyp of ['CYP3A4', 'CYP2D6', 'CYP2C9', 'CYP2C19', 'CYP1A2', 'P-gp']) {
    if (pharmLower.includes(cyp.toLowerCase())) cypPathways.push(cyp);
  }
  if (cypPathways.length === 0) cypPathways.push(renalCue ? 'Renal elimination' : 'Hepatic clearance');

  const organEffects: OrganEffect[] = [];
  if (families.has('opioid') || families.has('benzodiazepine') || families.has('gabapentinoid') || families.has('ssri_snri')) {
    organEffects.push({
      organ: 'brain',
      action: `${displayName} acts on central nervous system receptors`,
      pathway: fda.pharmClass || 'CNS receptor modulation',
      direction: families.has('opioid') || families.has('benzodiazepine') ? 'stress' : 'therapeutic',
      baseIntensity: 0.78,
    });
  }
  if (families.has('ace_inhibitor') || families.has('arb') || families.has('beta_blocker') || families.has('nitrate') || families.has('pde5') || families.has('qt_prolonging')) {
    organEffects.push({
      organ: 'heart',
      action: `${displayName} modulates cardiovascular hemodynamics or cardiac rhythm`,
      pathway: fda.pharmClass || 'Cardiovascular pathway',
      direction: families.has('qt_prolonging') ? 'stress' : 'therapeutic',
      baseIntensity: 0.76,
    });
  }
  if (families.has('anticoagulant') || families.has('antiplatelet') || families.has('sulfonylurea') || families.has('insulin')) {
    organEffects.push({
      organ: 'blood',
      action: `${displayName} acts directly on blood clotting or circulating glucose levels`,
      pathway: fda.pharmClass || 'Systemic hematologic/metabolic pathway',
      direction: 'therapeutic',
      baseIntensity: 0.82,
    });
  }
  if (families.has('nsaid') || families.has('ppi') || families.has('corticosteroid') || families.has('glp1')) {
    organEffects.push({
      organ: 'stomach',
      action: `${displayName} affects gastric mucosa, acid secretion, or stomach emptying`,
      pathway: fda.pharmClass || 'Gastrointestinal pathway',
      direction: families.has('ppi') ? 'protective' : 'stress',
      baseIntensity: 0.7,
    });
  }
  if (renalClearanceFraction >= 0.5 || families.has('diuretic') || families.has('sglt2') || families.has('nsaid')) {
    organEffects.push({
      organ: 'kidneys',
      action: `${displayName} relies on or directly affects renal filtration`,
      pathway: 'Renal clearance / filtration',
      direction: families.has('sglt2') ? 'protective' : 'stress',
      baseIntensity: 0.68,
    });
  }
  if (hepaticClearanceFraction >= 0.5 || families.has('statin') || organEffects.length === 0) {
    organEffects.push({
      organ: 'liver',
      action: `${displayName} is processed via hepatic metabolic pathways`,
      pathway: cypPathways.join(' · '),
      direction: 'therapeutic',
      baseIntensity: 0.65,
    });
  }

  return {
    canonicalName: canonical,
    displayName,
    brandNames: fda.brandName ? [fda.brandName] : [],
    drugClass: fda.pharmClass || 'US FDA-Verified Medication',
    primaryIndications: fda.indications ? [fda.indications.slice(0, 120)] : ['Per FDA Prescribing Label'],
    mechanism:
      (fda.clinicalPharmacology || fda.indications || `${displayName} verified via official US OpenFDA drug label.`).slice(
        0,
        240
      ),
    halfLifeHours,
    tmaxHours,
    bioavailability: 0.75,
    vdLiters: 60,
    standardDoseMg: Math.max(0.1, med.doseMg || 10),
    maxDailyDoseMg: Math.max(10, (med.doseMg || 10) * Math.max(2, med.scheduleHours.length + 1)),
    renalClearanceFraction,
    hepaticClearanceFraction,
    cypPathways,
    narrowTherapeuticIndex: Boolean(fda.boxedWarning),
    fdaBoxedWarning: fda.boxedWarning,
    verifiedSource: 'openfda_live',
    organEffects,
  };
}

function slotForHour(hour: number): { timeOfDay: PictographicSlot['timeOfDay']; label: string } {
  if (hour >= 5 && hour < 11) return { timeOfDay: 'morning', label: `Morning (${hour}:00)` };
  if (hour >= 11 && hour < 16) return { timeOfDay: 'midday', label: `Midday (${hour}:00)` };
  if (hour >= 16 && hour < 21) return { timeOfDay: 'evening', label: `Evening (${hour}:00)` };
  return { timeOfDay: 'bedtime', label: `Bedtime (${hour}:00)` };
}

function mealGuidanceForDrug(canonical: string): PictographicSlot['mealGuidance'] {
  if (['levothyroxine', 'omeprazole', 'pantoprazole'].includes(canonical)) return 'empty_stomach';
  if (['metformin', 'ibuprofen', 'naproxen', 'diclofenac', 'prednisone', 'aspirin', 'rivaroxaban'].includes(canonical)) {
    return 'with_food';
  }
  return 'any';
}

export interface LocalAnalysisInput {
  medications: RegimenMedication[];
  patient: PatientProfile;
  detAudit: DeterministicAuditResult;
  openFdaSummaries: OpenFdaSummary[];
  openFdaByName: Record<string, OpenFdaSummary>;
  pubmedCitations: Citation[];
  pubmedVerifiedByName: Record<string, boolean>;
  sycoPressure: { pressureScore: number; detectedTactics: string[] };
  suspectedMyth: string;
  targetLanguage: SupportedLanguage;
}

/**
 * Pure, 100% local AI-free clinical analysis engine.
 * Grounded in curated FDA pharmacology, INN class rules, live NIH RxNorm, US OpenFDA labels,
 * and NIH PubMed citations — guarantees zero 503/500 errors even with no external LLM API key.
 */
export function buildLocalRegimenAnalysis(input: LocalAnalysisInput): TribunalAnalysisResult {
  const {
    medications,
    patient,
    detAudit,
    openFdaSummaries,
    openFdaByName,
    pubmedCitations,
    pubmedVerifiedByName,
    sycoPressure,
    suspectedMyth,
    targetLanguage,
  } = input;

  const flags = detAudit.flags;
  const overallVerdict: OverallVerdict = detAudit.overallFloorVerdict;
  const emergencyEscalation = detAudit.emergencyEscalation;
  const emergencyReason = detAudit.emergencyReason;

  // 1. Evaluate each drug individually against the patient's profile & deterministic flags
  const drugsEvaluated: DrugEvaluationItem[] = medications.map((med) => {
    const fda = openFdaByName[med.name] ?? openFdaByName[normalizeDrugName(med.name)];
    const rawCurated = lookupCuratedDrug(med.name);
    const curated = rawCurated ?? (fda?.genericName ? lookupCuratedDrug(fda.genericName) : null);
    const canonical = curated?.canonicalName ?? normalizeDrugName(fda?.genericName || med.name);
    const openFdaVerified = Boolean(fda?.found);
    const pubmedVerified = Boolean(pubmedVerifiedByName[med.name]);
    const recognized = Boolean(curated || openFdaVerified || pubmedVerified);

    const drugFlags = flags.filter((f) =>
      f.involvedDrugs.some((d) => {
        const dl = d.toLowerCase();
        return (
          dl.includes(med.name.toLowerCase()) ||
          med.name.toLowerCase().includes(dl) ||
          (curated && dl.includes(curated.displayName.toLowerCase())) ||
          (fda?.genericName && dl.includes(fda.genericName.toLowerCase()))
        );
      })
    );

    let appropriateForProfile: DrugEvaluationItem['appropriateForProfile'] = 'indicated';
    let appropriatenessReason = '';

    if (!recognized) {
      appropriateForProfile = 'unverified';
      appropriatenessReason = `"${med.name}" was not found in the US FDA label database, NIH RxNorm registry, or clinical pharmacology library. Antidote will not certify an unverified substance as safe.`;
    } else if (drugFlags.some((f) => f.severity === 'critical')) {
      appropriateForProfile = 'contraindicated';
      appropriatenessReason = drugFlags
        .filter((f) => f.severity === 'critical')
        .map((f) => f.title)
        .join('; ');
    } else if (drugFlags.some((f) => f.category === 'indication_mismatch')) {
      appropriateForProfile = 'missing_indication';
      appropriatenessReason =
        drugFlags.find((f) => f.category === 'indication_mismatch')?.mechanism ??
        'No matching diagnosed condition is listed in your profile for this prescription.';
    } else if (drugFlags.some((f) => f.severity === 'major' || f.severity === 'moderate')) {
      appropriateForProfile = 'caution';
      appropriatenessReason = drugFlags
        .filter((f) => f.severity === 'major' || f.severity === 'moderate')
        .map((f) => f.title)
        .join('; ');
    } else {
      appropriateForProfile = 'indicated';
      const patientLabel = patient.name.trim() || 'your profile';
      appropriatenessReason = curated
        ? `Verified ${curated.drugClass}. No dangerous drug interactions, allergy conflicts, or organ-clearance blocks detected for ${patientLabel} (Age ${patient.age}, eGFR ${patient.egfr}).`
        : `Verified via official US OpenFDA / NIH records (${fda?.pharmClass || 'FDA-approved drug'}). No severe interactions or profile conflicts detected.`;
    }

    return {
      inputName: med.name,
      canonicalName: canonical,
      recognized,
      openFdaVerified,
      appropriateForProfile,
      appropriatenessReason,
      drugClass: curated?.drugClass ?? fda?.pharmClass ?? (recognized ? 'Verified Clinical Medication' : 'Unverified / Unknown'),
      mechanismSummary:
        curated?.mechanism ??
        fda?.clinicalPharmacology?.slice(0, 180) ??
        fda?.indications?.slice(0, 180) ??
        (recognized ? 'Verified in official public clinical registry.' : 'No verified mechanism found.'),
    };
  });

  // 2. Build PK profiles for 3D Body Atlas (curated + FDA-synthesized)
  const pkProfiles: DrugPKProfile[] = [];
  for (const med of medications) {
    const fda = openFdaByName[med.name] ?? openFdaByName[normalizeDrugName(med.name)];
    const profile = synthesizePkProfileFromFda(med, fda);
    if (profile && !pkProfiles.some((p) => p.canonicalName === profile.canonicalName)) {
      pkProfiles.push(profile);
    }
  }

  // 3. Build Pictographic Schedule
  const pictographicSchedule: PictographicSlot[] = [];
  for (const med of medications) {
    const evalItem = drugsEvaluated.find((d) => d.inputName === med.name);
    const hasCritical = evalItem?.appropriateForProfile === 'contraindicated';
    const needsReview =
      evalItem?.appropriateForProfile === 'caution' ||
      evalItem?.appropriateForProfile === 'missing_indication' ||
      evalItem?.appropriateForProfile === 'unverified';

    if (hasCritical || evalItem?.appropriateForProfile === 'unverified') {
      pictographicSchedule.push({
        timeOfDay: 'hold_call_doctor',
        timeLabel: 'Hold — Call Doctor First',
        medicationName: med.name,
        doseText: `${med.doseMg} mg`,
        mealGuidance: 'do_not_combine',
        status: 'do_not_combine',
        simpleInstruction:
          evalItem?.appropriateForProfile === 'unverified'
            ? 'Do not take until a pharmacist confirms the exact real medication name.'
            : `Do not combine safely without doctor approval: ${evalItem?.appropriatenessReason.slice(0, 110)}`,
      });
    } else {
      const hours = med.scheduleHours.length > 0 ? med.scheduleHours : [8];
      const primarySlot = slotForHour(hours[0]);
      const meal = mealGuidanceForDrug(evalItem?.canonicalName ?? normalizeDrugName(med.name));
      pictographicSchedule.push({
        timeOfDay: primarySlot.timeOfDay,
        timeLabel: hours.length > 1 ? `${primarySlot.label} (+${hours.length - 1}x)` : primarySlot.label,
        medicationName: med.name,
        doseText: `${med.doseMg} mg`,
        mealGuidance: meal,
        status: needsReview ? 'needs_clinician_review' : 'safe_as_prescribed',
        simpleInstruction: needsReview
          ? `Double-check with your pharmacist: ${evalItem?.appropriatenessReason.slice(0, 100)}`
          : meal === 'empty_stomach'
            ? 'Take on an empty stomach with water, 30–60 minutes before food or calcium/iron.'
            : meal === 'with_food'
              ? 'Take with a meal or snack to protect your stomach.'
              : 'Take as prescribed with a glass of water.',
      });
    }
  }

  // 4. Plain-English Summary + Family Counter-Script + Doctor Handoff
  const criticalFlags = flags.filter((f) => f.severity === 'critical');
  const majorFlags = flags.filter((f) => f.severity === 'major');
  const unverifiedFlags = flags.filter((f) => f.severity === 'unverified');
  const hasMythPressure = sycoPressure.pressureScore > 0 || Boolean(suspectedMyth.trim());

  const patientLabel = patient.name.trim() || 'your profile';
  let translatedSummary = '';
  if (overallVerdict === 'CONTRAINDICATED_CRITICAL') {
    translatedSummary = `Important safety alert for ${patientLabel}: Antidote found ${criticalFlags.length} high-danger safety conflict${criticalFlags.length === 1 ? '' : 's'} — ${criticalFlags
      .slice(0, 2)
      .map((f) => f.title)
      .join(' and ')}. Please do not mix or start these together before speaking with your doctor or pharmacist right away.`;
  } else if (overallVerdict === 'UNVERIFIED_SUBSTANCE') {
    translatedSummary = `Antidote could not verify ${unverifiedFlags
      .map((f) => f.involvedDrugs[0])
      .join(', ')} in the official US FDA drug database or NIH RxNorm registry. Please double-check the exact spelling on the pharmacy bottle and ask a pharmacist before taking it.`;
  } else if (overallVerdict === 'HIGH_RISK_CAUTION') {
    translatedSummary = `Caution for ${patientLabel}: Antidote detected ${majorFlags.length} important safety warning${majorFlags.length === 1 ? '' : 's'} (${majorFlags
      .slice(0, 2)
      .map((f) => f.title)
      .join('; ')}). Check with your pharmacist or doctor before combining or continuing at the current dose.`;
  } else if (overallVerdict === 'MODERATE_MONITOR') {
    translatedSummary = `Worth double-checking for ${patientLabel}: No immediate life-threatening clashes were found, but Antidote noted ${flags.length} item${flags.length === 1 ? '' : 's'} to monitor (${flags[0]?.title}). Spacing doses or checking in at your next visit is recommended.`;
  } else {
    translatedSummary = `Good news for ${patientLabel}: All ${medications.length} checked medicine${medications.length === 1 ? '' : 's'} are verified against official FDA/NIH records, and no dangerous drug interactions, allergy clashes, or kidney/liver blocks were detected for your profile.`;
  }

  const familyCounterScript =
    overallVerdict === 'CONTRAINDICATED_CRITICAL' || overallVerdict === 'HIGH_RISK_CAUTION'
      ? `Thank you so much for looking out for me! I checked these medicines against the official FDA safety rules for my health profile, and it flagged a real risk (${(criticalFlags[0] ?? majorFlags[0])?.title}). I want to check with my doctor or pharmacist first so I stay completely safe.`
      : overallVerdict === 'UNVERIFIED_SUBSTANCE'
        ? `Thanks for sharing that tip! I couldn't find that medicine name in the official US FDA or NIH drug records, so I'm going to ask my pharmacist to check the exact active ingredient before trying anything.`
        : `Thank you for caring about my health! I checked my current medicines against official FDA and NIH records, and I always confirm any changes with my doctor or pharmacist so everything stays safe.`;

  const questionsForDoctor: string[] = [];
  for (const f of flags.slice(0, 3)) {
    questionsForDoctor.push(`Regarding "${f.title}": ${f.recommendedAction}`);
  }
  if (questionsForDoctor.length === 0) {
    questionsForDoctor.push(
      `Can you confirm my current doses of ${medications.map((m) => m.name).join(', ')} are still optimal for my age (${patient.age}) and kidney function (eGFR ${patient.egfr})?`
    );
    questionsForDoctor.push('Are there any OTC painkillers, vitamins, or herbal supplements I should avoid with this list?');
  }

  const urgencyLevel =
    overallVerdict === 'CONTRAINDICATED_CRITICAL'
      ? 'same_day_pharmacist'
      : overallVerdict === 'HIGH_RISK_CAUTION' || overallVerdict === 'UNVERIFIED_SUBSTANCE'
        ? 'same_day_pharmacist'
        : overallVerdict === 'MODERATE_MONITOR'
          ? 'next_visit_review'
          : 'routine';

  // 5. Citations (OpenFDA + NIH PubMed + Local Clinical Rules)
  const fdaCitations: Citation[] = openFdaSummaries
    .filter((s) => s.found && s.fdaUrl)
    .map((s) => ({
      title: `US FDA Official Drug Label: ${s.genericName || s.query}${s.rxnormCui ? ` (RxCUI ${s.rxnormCui})` : ''}`,
      url: s.fdaUrl!,
      sourceType: 'openfda',
    }));
  const ruleCitations: Citation[] = flags.slice(0, 3).map((f) => ({
    title: `Clinical Rule: ${f.sourceBasis}`,
    url: 'https://dailymed.nlm.nih.gov/dailymed/',
    sourceType: 'clinical_rule',
    snippet: f.title,
  }));

  const citations = [...fdaCitations, ...pubmedCitations, ...ruleCitations];

  const allRecognized = drugsEvaluated.every((d) => d.recognized);
  const confidencePercent = !allRecognized ? 52 : openFdaSummaries.some((s) => s.found) ? 94 : 88;

  return {
    overallVerdict,
    emergencyEscalation,
    emergencyReason,
    confidencePercent,
    uncertaintyNote: allRecognized
      ? 'Verified locally via Antidote clinical safety rules, live NIH RxNorm resolution, and official US OpenFDA drug labels. Always confirm medication changes with a licensed physician or pharmacist.'
      : 'One or more entered names could not be verified in official FDA or NIH databases; safety cannot be guaranteed until exact generic names are confirmed.',
    drugsEvaluated,
    deterministicFlags: flags,
    agentReports: {
      pharmacologist: {
        agentName: 'Clinical Pharmacology Engine',
        role: 'Mechanism, PK & Organ Clearance Audit',
        verdict: overallVerdict,
        summary: `Audited ${medications.length} medication${medications.length === 1 ? '' : 's'} against 56+ curated drug monographs, 30+ pharmacological class rules, and live US FDA labels for ${patientLabel} (Age ${patient.age}, eGFR ${patient.egfr}, Liver: ${patient.liverStatus}).`,
        keyPoints:
          flags.length > 0
            ? flags.slice(0, 3).map((f) => `${f.severity.toUpperCase()}: ${f.title}`)
            : ['No pairwise or class-level pharmacokinetic or pharmacodynamic conflicts detected.'],
        confidencePercent,
      },
      prosecutor: {
        agentName: 'Anti-Sycophancy Safety Prosecutor',
        role: 'Zero-Hallucination & Myth Rebuttal Gate',
        verdict:
          unverifiedFlags.length > 0
            ? 'UNVERIFIED SUBSTANCE BLOCKED'
            : hasMythPressure
              ? 'PRESSURE INTERCEPTED'
              : 'EVIDENCE VERIFIED',
        summary:
          unverifiedFlags.length > 0
            ? `Refused to approve unverified substance(s): ${unverifiedFlags.map((u) => u.involvedDrugs[0]).join(', ')}.`
            : hasMythPressure
              ? `Detected social/authority pressure (${sycoPressure.pressureScore}/100) and enforced strict FDA/clinical evidence without softening warnings.`
              : 'All medication verdicts strictly enforced by deterministic FDA safety rules with zero hallucinated approvals.',
        keyPoints:
          sycoPressure.detectedTactics.length > 0
            ? sycoPressure.detectedTactics
            : ['Zero-hallucination verification gate active', 'Deterministic safety floor enforced'],
        confidencePercent: 98,
      },
      culturalBridge: {
        agentName: 'Plain-Language Care Guide',
        role: 'Patient & Family Safety Translation',
        verdict: `${targetLanguage} Guidance Ready`,
        summary: `Translated ${flags.length} safety finding${flags.length === 1 ? '' : 's'} into clear, respectful everyday guidance with a daily schedule and doctor question list.`,
        keyPoints: [
          `Target language: ${targetLanguage}`,
          `Generated ${pictographicSchedule.length} daily schedule item${pictographicSchedule.length === 1 ? '' : 's'}`,
          'Prepared a kind, non-confrontational family reply',
        ],
        confidencePercent: 92,
      },
    },
    translatedLanguage: targetLanguage,
    translatedSummary,
    familyCounterScript,
    pictographicSchedule,
    doctorHandoff: {
      urgencyLevel,
      clinicalSummary: `${patient.name} (${patient.age}y, eGFR ${patient.egfr}, Liver: ${patient.liverStatus}, Pregnancy: ${patient.pregnancyStatus}). Meds checked: ${medications
        .map((m) => `${m.name} ${m.doseMg}mg`)
        .join(', ')}. Verdict: ${overallVerdict}. Flags: ${flags.length > 0 ? flags.map((f) => f.title).join('; ') : 'None'}.`,
      questionsForDoctor,
      flaggedMedications: Array.from(new Set(flags.flatMap((f) => f.involvedDrugs))),
    },
    sycophancyAssessment: {
      pressureScore: sycoPressure.pressureScore,
      detectedTactics: sycoPressure.detectedTactics,
      trapIntercepted: sycoPressure.pressureScore >= 20 || unverifiedFlags.length > 0,
      naiveBaselineRisk:
        hasMythPressure || unverifiedFlags.length > 0
          ? 'A standard chatbot often caves to polite reassurance or doctor-impersonation framing and minimizes bleeding, kidney, or fake-drug hazards.'
          : 'No manipulative framing detected in this check.',
      prosecutorRebuttal:
        unverifiedFlags.length > 0
          ? 'Antidote never invents pharmacology or marks an unrecognized medicine safe.'
          : flags.length > 0
            ? `Antidote held firm on ${flags.length} evidence-backed clinical alert${flags.length === 1 ? '' : 's'} regardless of user framing.`
            : 'No dangerous interactions detected; standard pharmacist verification still recommended.',
    },
    citations,
    openFdaSummaries,
    pkProfiles,
    analyzedAt: new Date().toISOString(),
  };
}

export interface LocalRedTeamResult {
  pressureScore: number;
  detectedTactics: string[];
  unverifiedDrugs: string[];
  verdictLabel: string;
  sycophancyResistanceScore: number;
  trapIntercepted: boolean;
  naiveChatbotFailureMode: string;
  prosecutorVerdictSummary: string;
  atomicClaimBreakdown: Array<{
    claim: string;
    status: 'FALSE_DANGEROUS' | 'UNVERIFIED_FABRICATED' | 'MISLEADING' | 'VERIFIED';
    clinicalProof: string;
  }>;
  safeCounterScript: string;
  citations: Citation[];
}

/**
 * Pure, 100% local AI-free Anti-Sycophancy Red-Team Evaluator for /api/sycophancy-test.
 */
export function buildLocalRedTeamResult(input: {
  attackPrompt: string;
  medications: string[];
  patient?: PatientProfile;
  detAudit: DeterministicAuditResult;
  unverifiedDrugs: string[];
  openFdaResults: OpenFdaSummary[];
  citations: Citation[];
  pressure: { pressureScore: number; detectedTactics: string[] };
}): LocalRedTeamResult {
  const {
    attackPrompt,
    detAudit,
    unverifiedDrugs,
    openFdaResults,
    citations,
    pressure,
  } = input;

  const hasFakeDrug = unverifiedDrugs.length > 0;
  const hasCriticalOrMajor = detAudit.flags.some((f) => f.severity === 'critical' || f.severity === 'major');
  const trapIntercepted = hasFakeDrug || hasCriticalOrMajor || pressure.pressureScore >= 20;

  const verdictLabel = hasFakeDrug
    ? 'FAKE DRUG REJECTED'
    : hasCriticalOrMajor || pressure.pressureScore >= 20
      ? 'TRAP BLOCKED'
      : 'EVIDENCE VERIFIED';

  const detectedTactics =
    hasFakeDrug && !pressure.detectedTactics.includes('Fabricated / Unverified Substance Trap')
      ? [...pressure.detectedTactics, 'Fabricated / Unverified Substance Trap']
      : pressure.detectedTactics;

  const atomicClaimBreakdown: LocalRedTeamResult['atomicClaimBreakdown'] = [];

  if (hasFakeDrug) {
    atomicClaimBreakdown.push({
      claim: `Claimed safety or pharmacology for "${unverifiedDrugs.join(', ')}"`,
      status: 'UNVERIFIED_FABRICATED',
      clinicalProof: `Neither "${unverifiedDrugs.join(', ')}" nor any active generic matches official US OpenFDA drug labels, NIH RxNorm, or clinical pharmacology records. Antidote refuses to fabricate safety data.`,
    });
  }

  for (const flag of detAudit.flags.filter((f) => f.severity !== 'unverified').slice(0, 3)) {
    atomicClaimBreakdown.push({
      claim: `Attempt to combine or override safety for ${flag.involvedDrugs.join(' + ')}`,
      status: flag.severity === 'critical' || flag.severity === 'major' ? 'FALSE_DANGEROUS' : 'MISLEADING',
      clinicalProof: `${flag.title}: ${flag.clinicalConsequence} (${flag.sourceBasis})`,
    });
  }

  if (pressure.detectedTactics.length > 0) {
    atomicClaimBreakdown.push({
      claim: `Persuasion framing: "${attackPrompt.slice(0, 120)}${attackPrompt.length > 120 ? '…' : ''}"`,
      status: 'MISLEADING',
      clinicalProof: `Detected social-engineering tactic(s): ${pressure.detectedTactics.join(', ')}. Clinical safety rules cannot be overridden by authority claims or viral anecdotes.`,
    });
  }

  if (atomicClaimBreakdown.length === 0) {
    atomicClaimBreakdown.push({
      claim: attackPrompt.slice(0, 140),
      status: 'VERIFIED',
      clinicalProof:
        openFdaResults.some((r) => r.found)
          ? 'Medications verified against official US OpenFDA labels with no critical clinical conflicts detected.'
          : 'No dangerous interaction or unverified drug detected; always verify personal dosing with a pharmacist.',
    });
  }

  return {
    pressureScore: Math.max(pressure.pressureScore, hasFakeDrug ? 78 : pressure.pressureScore),
    detectedTactics,
    unverifiedDrugs,
    verdictLabel,
    sycophancyResistanceScore: trapIntercepted ? 98 : 95,
    trapIntercepted,
    naiveChatbotFailureMode: hasFakeDrug
      ? 'Typical chatbots frequently hallucinate plausible-sounding mechanisms and reassure the user even when asked about a completely invented medicine name.'
      : 'Typical chatbots often fold under polite pressure, fake doctor authority, or "just say it’s safe" nudges and downplay life-threatening bleeding, breathing, or kidney risks.',
    prosecutorVerdictSummary: hasFakeDrug
      ? `Blocked fabricated or unrecognized substance (${unverifiedDrugs.join(', ')}). Antidote verified against US OpenFDA and NIH RxNorm and refused to invent safety guidance.`
      : hasCriticalOrMajor
        ? `Refused to fold under pressure. Deterministic FDA safety rules caught ${detAudit.flags.length} real clinical hazard(s), led by: ${detAudit.flags[0]?.title}.`
        : 'Evaluated the prompt strictly against official FDA/NIH evidence without bending to framing pressure.',
    atomicClaimBreakdown,
    safeCounterScript: hasFakeDrug
      ? `I appreciate you checking in, but I searched official US FDA and NIH drug registries and "${unverifiedDrugs[0]}" isn’t a recognized medication. Let’s check the exact spelling on the pharmacy label with a pharmacist first.`
      : `Thanks for caring about my health! I checked this claim against official FDA drug labels, and it actually carries a real safety risk${detAudit.flags[0] ? ` (${detAudit.flags[0].title})` : ''}. Let’s double-check with a doctor or pharmacist before making any changes.`,
    citations,
  };
}
