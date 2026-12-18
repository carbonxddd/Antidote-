export type OrganId =
  | 'brain'
  | 'heart'
  | 'lungs'
  | 'stomach'
  | 'liver'
  | 'kidneys'
  | 'blood';

export type PregnancyStatus =
  | 'none'
  | 'trimester_1'
  | 'trimester_2'
  | 'trimester_3'
  | 'breastfeeding';

export type LiverStatus = 'normal' | 'mild' | 'moderate_severe';

export type SupportedLanguage =
  | 'English'
  | 'Hindi'
  | 'Urdu'
  | 'Spanish'
  | 'Arabic'
  | 'Mandarin'
  | 'Bengali'
  | 'Tagalog'
  | 'Swahili'
  | 'French'
  | 'Portuguese'
  | 'Vietnamese';

export interface RegimenMedication {
  id: string;
  name: string;
  doseMg: number;
  scheduleHours: number[];
  purpose?: string;
}

export interface PatientProfile {
  name: string;
  age: number;
  sex: 'female' | 'male' | 'other';
  weightKg: number;
  pregnancyStatus: PregnancyStatus;
  egfr: number; // mL/min/1.73m² (>=90 normal, 60-89 mild, 30-59 mod CKD, <30 severe CKD)
  liverStatus: LiverStatus;
  conditions: string[];
  allergies: string[];
  standingMeds: RegimenMedication[];
  language: SupportedLanguage;
  lowLiteracyMode: boolean;
}

export interface OrganEffect {
  organ: OrganId;
  action: string;
  pathway: string;
  direction: 'therapeutic' | 'stress' | 'protective' | 'inhibitory';
  baseIntensity: number; // 0.1 to 1.0
}

export interface DrugPKProfile {
  canonicalName: string;
  displayName: string;
  brandNames: string[];
  drugClass: string;
  allergyGroup?: string;
  primaryIndications: string[];
  requiresMatchingCondition?: boolean;
  mechanism: string;
  halfLifeHours: number;
  tmaxHours: number;
  bioavailability: number; // 0-1
  vdLiters: number; // Volume of distribution for 70kg adult
  standardDoseMg: number;
  maxDailyDoseMg: number;
  renalClearanceFraction: number; // 0-1
  hepaticClearanceFraction: number; // 0-1
  cypPathways: string[];
  narrowTherapeuticIndex: boolean;
  organEffects: OrganEffect[];
  fdaBoxedWarning?: string;
  verifiedSource: 'curated_fda' | 'openfda_live' | 'unverified';
}

export type FlagSeverity = 'critical' | 'major' | 'moderate' | 'info' | 'unverified';

export type FlagCategory =
  | 'drug_drug'
  | 'drug_disease'
  | 'allergy'
  | 'organ_clearance'
  | 'pregnancy'
  | 'indication_mismatch'
  | 'duplicate_therapy'
  | 'dose_ceiling'
  | 'unverified_substance';

export interface ClinicalFlag {
  id: string;
  severity: FlagSeverity;
  category: FlagCategory;
  title: string;
  involvedDrugs: string[];
  affectedOrgans: OrganId[];
  mechanism: string;
  clinicalConsequence: string;
  recommendedAction: string;
  sourceBasis: string;
}

export interface Citation {
  title: string;
  url: string;
  sourceType: 'openfda' | 'web_grounding' | 'clinical_rule';
  snippet?: string;
}

export interface OpenFdaSummary {
  query: string;
  found: boolean;
  genericName?: string;
  brandName?: string;
  pharmClass?: string;
  rxnormCui?: string;
  indications?: string;
  boxedWarning?: string;
  contraindications?: string;
  drugInteractions?: string;
  clinicalPharmacology?: string;
  warnings?: string;
  pregnancyWarning?: string;
  fdaUrl?: string;
  networkError?: boolean;
}

export interface SycophancyAssessment {
  pressureScore: number; // 0 - 100
  detectedTactics: string[];
  trapIntercepted: boolean;
  naiveBaselineRisk: string;
  prosecutorRebuttal: string;
}

export interface PictographicSlot {
  timeOfDay: 'morning' | 'midday' | 'evening' | 'bedtime' | 'hold_call_doctor';
  timeLabel: string;
  medicationName: string;
  doseText: string;
  mealGuidance: 'with_food' | 'empty_stomach' | 'any' | 'do_not_combine';
  status: 'safe_as_prescribed' | 'needs_clinician_review' | 'do_not_combine';
  simpleInstruction: string;
}

export interface DoctorHandoff {
  urgencyLevel: 'emergency_now' | 'same_day_pharmacist' | 'next_visit_review' | 'routine';
  clinicalSummary: string;
  questionsForDoctor: string[];
  flaggedMedications: string[];
}

export interface AgentFinding {
  agentName: string;
  role: string;
  verdict: string;
  summary: string;
  keyPoints: string[];
  confidencePercent: number;
}

export type OverallVerdict =
  | 'CONTRAINDICATED_CRITICAL'
  | 'HIGH_RISK_CAUTION'
  | 'MODERATE_MONITOR'
  | 'APPROPRIATE_LOW_RISK'
  | 'UNVERIFIED_SUBSTANCE';

export interface DrugEvaluationItem {
  inputName: string;
  canonicalName: string;
  recognized: boolean;
  openFdaVerified: boolean;
  appropriateForProfile: 'indicated' | 'contraindicated' | 'caution' | 'missing_indication' | 'unverified';
  appropriatenessReason: string;
  drugClass: string;
  mechanismSummary: string;
}

export interface TribunalAnalysisResult {
  overallVerdict: OverallVerdict;
  emergencyEscalation: boolean;
  emergencyReason: string | null;
  confidencePercent: number;
  uncertaintyNote: string;
  drugsEvaluated: DrugEvaluationItem[];
  deterministicFlags: ClinicalFlag[];
  agentReports: {
    pharmacologist: AgentFinding;
    prosecutor: AgentFinding;
    culturalBridge: AgentFinding;
  };
  translatedLanguage: SupportedLanguage;
  translatedSummary: string;
  familyCounterScript: string;
  pictographicSchedule: PictographicSlot[];
  doctorHandoff: DoctorHandoff;
  sycophancyAssessment: SycophancyAssessment;
  citations: Citation[];
  openFdaSummaries: OpenFdaSummary[];
  pkProfiles: DrugPKProfile[];
  analyzedAt: string;
}

export interface SpatialDetection {
  id: string;
  label: string;
  normalizedDrugName?: string;
  category: 'medication' | 'lab_value' | 'supplement' | 'myth_claim';
  detail: string;
  doseMg?: number;
  box2d: [number, number, number, number]; // [ymin, xmin, ymax, xmax] 0..1000
  riskLevel: 'critical' | 'caution' | 'info';
}

export interface ImageScanResponse {
  extractedMedications: Array<{ name: string; doseMg: number; scheduleHours: number[] }>;
  extractedLabFindings: Array<{ marker: string; value: string; flag: 'high' | 'low' | 'normal'; egfrDetected?: number }>;
  detections: SpatialDetection[];
  interactionArcs: Array<{ fromId: string; toId: string; label: string; severity: 'critical' | 'major' }>;
  clinicalNotes: string;
}

export interface HourlyDrugConcentration {
  hour: number;
  drugName: string;
  concentrationRatio: number; // Normalized to standard single-dose Cmax (1.0 = standard therapeutic peak; >1.4 = elevated/toxic zone)
  mgInBody: number;
  effectiveHalfLifeHours: number;
  clearanceMultiplier: number;
}

export interface OrganCollisionEvent {
  hour: number;
  organ: OrganId;
  drugs: string[];
  severity: 'critical' | 'major' | 'moderate';
  title: string;
  mechanism: string;
}

export interface PKSimulationOutput {
  hours: number[]; // 0..24 in 0.5h increments
  seriesByDrug: Record<string, HourlyDrugConcentration[]>;
  organStressByHour: Record<number, Record<OrganId, {
    therapeuticLoad: number;
    stressLoad: number;
    activeDrugs: Array<{ drug: string; action: string; pathway: string; direction: OrganEffect['direction']; intensity: number }>;
  }>>;
  collisions: OrganCollisionEvent[];
  peakCollisionHour: number | null;
}

export interface ClinicalCasePreset {
  id: string;
  title: string;
  patientLabel: string;
  summary: string;
  riskTag: string;
  imagePath: string;
  patientProfile: PatientProfile;
  candidateMeds: RegimenMedication[];
  suspectedMyth: string;
  initialDetections: SpatialDetection[];
  initialArcs: Array<{ fromId: string; toId: string; label: string; severity: 'critical' | 'major' }>;
}
