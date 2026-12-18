import { DEFAULT_PATIENT_PROFILE, SUPPORTED_LANGUAGES } from '../clinical/presets';
import type {
  ClinicalFlag,
  LiverStatus,
  OverallVerdict,
  PatientProfile,
  PregnancyStatus,
  RegimenMedication,
  SupportedLanguage,
} from '../clinical/types';
import { getWarningSourceMeta } from '../clinical/warningSource';

export interface ProfileBackupPayload {
  app: 'Antidote';
  version: 1;
  exportedAt: string;
  patientProfile: PatientProfile;
  activeMeds: RegimenMedication[];
}

export type BackupParseResult =
  | { ok: true; data: { patientProfile: PatientProfile; activeMeds: RegimenMedication[]; exportedAt?: string } }
  | { ok: false; error: string };

const VALID_SEX = new Set<PatientProfile['sex']>(['female', 'male', 'other']);
const VALID_PREG = new Set<PregnancyStatus>([
  'none',
  'trimester_1',
  'trimester_2',
  'trimester_3',
  'breastfeeding',
]);
const VALID_LIVER = new Set<LiverStatus>(['normal', 'mild', 'moderate_severe']);
const VALID_LANGS = new Set<SupportedLanguage>(SUPPORTED_LANGUAGES);

function replaceControlChars(value: string): string {
  let out = '';
  for (const ch of value) {
    const code = ch.charCodeAt(0);
    out += code <= 0x1f || code === 0x7f ? ' ' : ch;
  }
  return out;
}

function sanitizeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return replaceControlChars(value).replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function sanitizeStringList(value: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    const clean = sanitizeString(item, maxLen);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

function sanitizeMedications(value: unknown, maxItems = 25): RegimenMedication[] {
  if (!Array.isArray(value)) return [];
  const out: RegimenMedication[] = [];
  for (let i = 0; i < value.length && out.length < maxItems; i++) {
    const raw = value[i] as Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object') continue;
    const name = sanitizeString(raw.name, 90);
    if (!name) continue;
    const rawDose = Number(raw.doseMg);
    const doseMg = Number.isFinite(rawDose) && rawDose > 0 ? Math.min(100000, Math.max(0.01, rawDose)) : 10;
    const rawHours = Array.isArray(raw.scheduleHours) ? raw.scheduleHours : [8];
    const hours = rawHours
      .map((h) => Math.round(Number(h)))
      .filter((h) => Number.isFinite(h) && h >= 0 && h <= 23)
      .slice(0, 6);
    const purpose = sanitizeString(raw.purpose, 100);
    out.push({
      id: sanitizeString(raw.id, 64) || `restored-${i}-${Date.now()}`,
      name,
      doseMg,
      scheduleHours: hours.length > 0 ? hours : [8],
      ...(purpose ? { purpose } : {}),
    });
  }
  return out;
}

export function buildProfileBackupPayload(
  patientProfile: PatientProfile,
  activeMeds: RegimenMedication[]
): ProfileBackupPayload {
  return {
    app: 'Antidote',
    version: 1,
    exportedAt: new Date().toISOString(),
    patientProfile,
    activeMeds,
  };
}

export function parseAndValidateProfileBackup(rawText: string): BackupParseResult {
  if (!rawText || typeof rawText !== 'string') {
    return { ok: false, error: 'Backup file is empty.' };
  }
  if (rawText.length > 250_000) {
    return { ok: false, error: 'Backup file is too large (max 250 KB).' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'This file is not valid JSON.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Invalid backup structure.' };
  }

  const record = parsed as Record<string, unknown>;
  if (record.app !== 'Antidote' || record.version !== 1) {
    return { ok: false, error: 'This does not look like an Antidote profile backup file.' };
  }

  const rawProfile = record.patientProfile as Record<string, unknown> | null;
  if (!rawProfile || typeof rawProfile !== 'object' || Array.isArray(rawProfile)) {
    return { ok: false, error: 'Backup file is missing patientProfile data.' };
  }

  const rawAge = Number(rawProfile.age);
  const age = Number.isFinite(rawAge)
    ? Math.max(1, Math.min(120, Math.round(rawAge)))
    : DEFAULT_PATIENT_PROFILE.age;

  const rawWeight = Number(rawProfile.weightKg);
  const weightKg = Number.isFinite(rawWeight)
    ? Math.max(10, Math.min(250, Math.round(rawWeight)))
    : DEFAULT_PATIENT_PROFILE.weightKg;

  const rawEgfr = Number(rawProfile.egfr);
  const egfr = Number.isFinite(rawEgfr)
    ? Math.max(5, Math.min(150, Math.round(rawEgfr)))
    : DEFAULT_PATIENT_PROFILE.egfr;

  const sex: PatientProfile['sex'] = VALID_SEX.has(rawProfile.sex as PatientProfile['sex'])
    ? (rawProfile.sex as PatientProfile['sex'])
    : DEFAULT_PATIENT_PROFILE.sex;

  const pregnancyStatus: PregnancyStatus =
    sex === 'male'
      ? 'none'
      : VALID_PREG.has(rawProfile.pregnancyStatus as PregnancyStatus)
        ? (rawProfile.pregnancyStatus as PregnancyStatus)
        : 'none';

  const liverStatus: LiverStatus = VALID_LIVER.has(rawProfile.liverStatus as LiverStatus)
    ? (rawProfile.liverStatus as LiverStatus)
    : 'normal';

  const language: SupportedLanguage = VALID_LANGS.has(rawProfile.language as SupportedLanguage)
    ? (rawProfile.language as SupportedLanguage)
    : 'English';

  const patientProfile: PatientProfile = {
    name: sanitizeString(rawProfile.name, 80),
    age,
    sex,
    weightKg,
    pregnancyStatus,
    egfr,
    liverStatus,
    conditions: sanitizeStringList(rawProfile.conditions, 25, 80),
    allergies: sanitizeStringList(rawProfile.allergies, 25, 80),
    standingMeds: sanitizeMedications(rawProfile.standingMeds, 25),
    language,
    lowLiteracyMode: Boolean(rawProfile.lowLiteracyMode),
  };

  const activeMeds = sanitizeMedications(record.activeMeds, 25);

  return {
    ok: true,
    data: {
      patientProfile,
      activeMeds,
      exportedAt: typeof record.exportedAt === 'string' ? record.exportedAt : undefined,
    },
  };
}

export function formatVerdictSummaryLabel(verdict: OverallVerdict): string {
  switch (verdict) {
    case 'CONTRAINDICATED_CRITICAL':
      return 'DANGER — Clinician Review Required';
    case 'HIGH_RISK_CAUTION':
      return 'CAUTION — High Risk Interaction';
    case 'MODERATE_MONITOR':
      return 'CAUTION — Timing or Monitoring Needed';
    case 'UNVERIFIED_SUBSTANCE':
      return 'UNVERIFIED — Confirm Exact Generic Name';
    default:
      return 'NO KNOWN RISK FOUND IN OUR CHECKS';
  }
}

export function buildDoctorReportPlainText(params: {
  generatedDate: string;
  isSample: boolean;
  verdict: OverallVerdict;
  patient: PatientProfile;
  medications: RegimenMedication[];
  flags: ClinicalFlag[];
  questions: string[];
}): string {
  const { generatedDate, isSample, verdict, patient, medications, flags, questions } = params;
  const formatHours = (hours: number[]) =>
    !hours || hours.length === 0 ? 'Daily' : hours.map((h) => `${String(h).padStart(2, '0')}:00`).join(', ');

  const lines: string[] = [
    'ANTIDOTE — ONE-PAGE DOCTOR / PHARMACIST MEDICATION REVIEW',
    `Date: ${generatedDate}${isSample ? ' [SAMPLE DEMO DATA]' : ''}`,
    `Overall Verdict: ${formatVerdictSummaryLabel(verdict)}`,
    '',
    'PATIENT CONTEXT',
    `Name: ${patient.name || 'Not provided'} | Age: ${patient.age} | Sex: ${patient.sex} | Weight: ${patient.weightKg} kg`,
    `Conditions: ${patient.conditions.length > 0 ? patient.conditions.join(', ') : 'None listed'}`,
    `Allergies: ${patient.allergies.length > 0 ? patient.allergies.join(', ') : 'None listed'}`,
    `Kidney eGFR estimate: ${patient.egfr} mL/min | Liver status: ${patient.liverStatus}`,
    '',
    `ACTIVE MEDICINES (${medications.length})`,
    ...medications.map(
      (m, i) =>
        `${i + 1}. ${m.name} — ${m.doseMg} mg (${formatHours(m.scheduleHours)})${m.purpose ? ` · ${m.purpose}` : ''}`
    ),
    '',
    `DETECTED SAFETY WARNINGS (${flags.length})`,
    ...(flags.length === 0
      ? ['None detected by built-in rules or FDA label review.']
      : flags.map((f, i) => {
          const src = getWarningSourceMeta(f);
          return `${i + 1}. [${f.severity.toUpperCase()} | Source: ${src.label}] ${f.title}\n   Risk: ${f.clinicalConsequence}\n   Action: ${f.recommendedAction}`;
        })),
    '',
    'QUESTIONS FOR MY DOCTOR OR PHARMACIST',
    ...questions.map((q, i) => `${i + 1}. ${q}`),
    '',
    'DISCLAIMER: Educational safety summary only — not medical advice. Do not start, stop, or change doses without clinician guidance.',
  ];

  return lines.join('\n');
}
