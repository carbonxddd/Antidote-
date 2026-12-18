import {
  CURATED_DRUG_DB,
  lookupCuratedDrug,
  normalizeDrugName,
} from './drugDatabase';
import { runDeterministicSafetyAudit } from './safetyEngine';
import type {
  DrugPKProfile,
  ImageScanResponse,
  PatientProfile,
  RegimenMedication,
  SpatialDetection,
} from './types';

export interface OcrWordToken {
  text: string;
  bbox: { x0: number; y0: number; x1: number; y1: number };
  confidence?: number;
}

interface VocabularyEntry {
  term: string;
  profile: DrugPKProfile;
}

let cachedVocab: VocabularyEntry[] | null = null;

function getDrugVocabulary(): VocabularyEntry[] {
  if (cachedVocab) return cachedVocab;
  const seen = new Set<string>();
  const entries: VocabularyEntry[] = [];

  for (const profile of Object.values(CURATED_DRUG_DB)) {
    const rawTerms = [
      profile.displayName,
      profile.canonicalName.replace(/_/g, ' '),
      ...profile.brandNames,
    ];
    for (const raw of rawTerms) {
      const cleaned = raw
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (cleaned.length < 4) continue;
      const key = `${cleaned}|${profile.canonicalName}`;
      if (!seen.has(key)) {
        seen.add(key);
        entries.push({ term: cleaned, profile });
      }
      // Also index first distinct word of multi-word names like "Warfarin Sodium" -> "warfarin"
      const firstWord = cleaned.split(' ')[0];
      if (firstWord && firstWord.length >= 5) {
        const fwKey = `${firstWord}|${profile.canonicalName}`;
        if (!seen.has(fwKey)) {
          seen.add(fwKey);
          entries.push({ term: firstWord, profile });
        }
      }
    }
  }

  cachedVocab = entries;
  return entries;
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev: number[] = Array.from({ length: n + 1 }, () => 0);
  let curr: number[] = Array.from({ length: n + 1 }, () => 0);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

const STOP_WORDS = new Set([
  'tablet',
  'tablets',
  'capsule',
  'capsules',
  'daily',
  'twice',
  'every',
  'hours',
  'mouth',
  'take',
  'oral',
  'refill',
  'refills',
  'pharmacy',
  'doctor',
  'patient',
  'prescription',
  'strength',
  'warning',
  'before',
  'after',
  'meals',
  'water',
  'blood',
  'pressure',
  'store',
  'room',
  'keep',
  'children',
  'normal',
  'range',
  'result',
  'results',
  'units',
  'report',
  'panel',
  'serum',
  'sodium',
  'potassium',
  'calcium',
  'iron',
]);

function normalizeOcrWord(raw: string): string {
  // Repair common OCR digit-for-letter confusions inside alphabetic drug words
  const stripped = raw.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, '');
  if (!stripped || /^\d+(\.\d+)?$/.test(stripped)) return '';
  return stripped
    .replace(/0/g, 'o')
    .replace(/1/g, 'l')
    .replace(/5/g, 's')
    .toLowerCase();
}

function matchCuratedDrugFromOcr(tokenText: string): DrugPKProfile | null {
  const cleaned = normalizeOcrWord(tokenText);
  if (cleaned.length < 4 || STOP_WORDS.has(cleaned)) return null;

  const direct = lookupCuratedDrug(cleaned);
  if (direct) return direct;

  // Fuzzy match for realistic pill-bottle OCR imperfections (including ri->n, rn->m merges)
  if (cleaned.length < 5) return null;

  let best: { profile: DrugPKProfile; dist: number } | null = null;
  for (const entry of getDrugVocabulary()) {
    if (entry.term.includes(' ')) continue;
    const maxLen = Math.max(cleaned.length, entry.term.length);
    const maxDist = maxLen >= 8 ? 2 : maxLen >= 6 ? 1 : 0;
    if (maxDist === 0) continue;
    if (Math.abs(entry.term.length - cleaned.length) > maxDist) continue;
    if (entry.term[0] !== cleaned[0]) continue;
    const dist = levenshtein(cleaned, entry.term);
    if (dist <= maxDist && (!best || dist < best.dist)) {
      best = { profile: entry.profile, dist };
      if (dist === 1) break;
    }
  }

  return best?.profile ?? null;
}

function parseDoseNearIndex(words: OcrWordToken[], idx: number): number | null {
  // Always check forward first (e.g., "Ibuprofen 400 mg") before checking before the drug name
  const forwardTokens = words
    .slice(idx, Math.min(words.length, idx + 4))
    .map((w) => w.text)
    .join(' ');
  const backwardTokens = words
    .slice(Math.max(0, idx - 2), idx + 1)
    .map((w) => w.text)
    .join(' ');

  const match =
    forwardTokens.match(/(\d+(?:\.\d+)?)\s*(mg|mcg|ug|g)\b/i) ??
    backwardTokens.match(/(\d+(?:\.\d+)?)\s*(mg|mcg|ug|g)\b/i);
  if (!match) return null;
  const val = Number(match[1]);
  if (!Number.isFinite(val) || val <= 0) return null;
  const unit = match[2].toLowerCase();
  if (unit === 'mcg' || unit === 'ug') return Number((val / 1000).toFixed(4));
  if (unit === 'g') return Math.round(val * 1000);
  return val;
}

function clampBox(
  bbox: { x0: number; y0: number; x1: number; y1: number },
  imgW: number,
  imgH: number
): [number, number, number, number] {
  const w = Math.max(1, imgW);
  const h = Math.max(1, imgH);
  const ymin = Math.max(0, Math.min(960, Math.round((bbox.y0 / h) * 1000) - 12));
  const xmin = Math.max(0, Math.min(960, Math.round((bbox.x0 / w) * 1000) - 12));
  const ymax = Math.max(ymin + 36, Math.min(1000, Math.round((bbox.y1 / h) * 1000) + 12));
  const xmax = Math.max(xmin + 60, Math.min(1000, Math.round((bbox.x1 / w) * 1000) + 12));
  return [ymin, xmin, ymax, xmax];
}

function mergeBboxes(
  a: { x0: number; y0: number; x1: number; y1: number },
  b: { x0: number; y0: number; x1: number; y1: number }
) {
  return {
    x0: Math.min(a.x0, b.x0),
    y0: Math.min(a.y0, b.y0),
    x1: Math.max(a.x1, b.x1),
    y1: Math.max(a.y1, b.y1),
  };
}

/**
 * Pure, deterministic local clinical OCR parser.
 * Converts on-device OCR word tokens + pixel bounding boxes into extracted medications,
 * critical lab markers (eGFR, Creatinine, INR, Potassium, HbA1c), spatial bounding boxes,
 * and immediate clinical interaction arcs — 100% locally with zero external AI calls.
 */
export function parseClinicalOcrWords(
  words: OcrWordToken[],
  imageWidth: number,
  imageHeight: number,
  patientProfile?: PatientProfile
): ImageScanResponse {
  const foundMeds = new Map<
    string,
    {
      profile: DrugPKProfile;
      doseMg: number;
      bbox: { x0: number; y0: number; x1: number; y1: number };
    }
  >();

  for (let i = 0; i < words.length; i++) {
    const token = words[i];
    const next = words[i + 1];

    // Try 2-word phrase first (e.g., "Calcium Carbonate", "Vitamin D3") only when token starts with a real word
    let matched: DrugPKProfile | null = null;
    let spanBox = token.bbox;
    const tokAlpha = token.text.replace(/[^a-zA-Z]/g, '').toLowerCase();
    const nextAlpha = next ? next.text.replace(/[^a-zA-Z]/g, '').toLowerCase() : '';
    const isUnitToken = /^(mg|mcg|ug|ml|iu|g|tab|tabs|cap|caps|po|qd|bid|tid|prn)$/.test(tokAlpha);
    if (next && tokAlpha.length >= 2 && nextAlpha.length >= 2 && !isUnitToken) {
      const twoWord = `${token.text} ${next.text}`
        .replace(/[^a-zA-Z0-9\s-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const twoWordHit = twoWord.length >= 6 ? lookupCuratedDrug(twoWord) : null;
      if (twoWordHit) {
        matched = twoWordHit;
        spanBox = mergeBboxes(token.bbox, next.bbox);
      }
    }

    if (!matched) {
      matched = matchCuratedDrugFromOcr(token.text);
    }

    if (matched && !foundMeds.has(matched.canonicalName)) {
      const parsedDose = parseDoseNearIndex(words, i);
      foundMeds.set(matched.canonicalName, {
        profile: matched,
        doseMg: parsedDose ?? matched.standardDoseMg,
        bbox: spanBox,
      });
    }
  }

  // Extract key clinical lab values (eGFR, Creatinine, INR, HbA1c, Potassium)
  const extractedLabFindings: ImageScanResponse['extractedLabFindings'] = [];
  const labDetections: SpatialDetection[] = [];

  for (let i = 0; i < words.length; i++) {
    const clean = words[i].text.toLowerCase().replace(/[^a-z0-9]/g, '');
    const lookAhead = words
      .slice(i, Math.min(words.length, i + 4))
      .map((w) => w.text)
      .join(' ');

    const tryLab = (
      marker: string,
      regex: RegExp,
      unit: string,
      classify: (n: number) => {
        flag: 'low' | 'normal' | 'high';
        riskLevel: 'critical' | 'caution' | 'info';
        isEgfr?: boolean;
      }
    ) => {
      if (extractedLabFindings.some((l) => l.marker === marker)) return;
      const m = lookAhead.match(regex);
      if (!m) return;
      const num = Number(m[1]);
      if (!Number.isFinite(num) || num <= 0) return;
      const { flag, riskLevel, isEgfr } = classify(num);
      extractedLabFindings.push({
        marker,
        value: `${num}${unit ? ` ${unit}` : ''}`,
        flag,
        ...(isEgfr ? { egfrDetected: num } : {}),
      });
      const endTok = words[Math.min(words.length - 1, i + 2)];
      labDetections.push({
        id: `lab-${marker.toLowerCase()}`,
        label: `${marker}: ${num}${unit ? ` ${unit}` : ''}`,
        category: 'lab_value',
        detail:
          riskLevel === 'critical'
            ? `Critical ${marker} value detected locally from lab sheet.`
            : flag === 'low' || flag === 'high'
            ? `Abnormal ${marker} value detected locally.`
            : `${marker} within typical reference range.`,
        box2d: clampBox(mergeBboxes(words[i].bbox, endTok.bbox), imageWidth, imageHeight),
        riskLevel,
      });
    };

    if (clean.includes('egfr') || clean === 'gfr') {
      tryLab('eGFR', /(?:e?gfr)[^0-9]{0,12}(\d{1,3})/i, 'mL/min', (n) => ({
        flag: n < 60 ? 'low' : 'normal',
        riskLevel: n < 30 ? 'critical' : n < 60 ? 'caution' : 'info',
        isEgfr: true,
      }));
    } else if (clean.startsWith('creat')) {
      tryLab('Creatinine', /creat[a-z]*[^0-9]{0,12}(\d+(?:\.\d+)?)/i, 'mg/dL', (n) => ({
        flag: n > 1.3 ? 'high' : 'normal',
        riskLevel: n >= 2.5 ? 'critical' : n > 1.3 ? 'caution' : 'info',
      }));
    } else if (clean === 'inr') {
      tryLab('INR', /\binr\b[^0-9]{0,10}(\d+(?:\.\d+)?)/i, '', (n) => ({
        flag: n > 3.0 ? 'high' : 'normal',
        riskLevel: n >= 4.0 ? 'critical' : n > 3.0 ? 'caution' : 'info',
      }));
    } else if (clean.includes('hba1c') || clean === 'a1c') {
      tryLab('HbA1c', /(?:hb)?a1c[^0-9]{0,10}(\d+(?:\.\d+)?)/i, '%', (n) => ({
        flag: n >= 6.5 ? 'high' : 'normal',
        riskLevel: n >= 9.0 ? 'caution' : 'info',
      }));
    } else if (clean === 'potassium' || clean === 'k') {
      tryLab('Potassium', /(?:potassium|\bk\b)[^0-9]{0,10}(\d+(?:\.\d+)?)/i, 'mEq/L', (n) => ({
        flag: n > 5.0 ? 'high' : n < 3.5 ? 'low' : 'normal',
        riskLevel: n >= 5.5 || n <= 3.0 ? 'critical' : n > 5.0 || n < 3.5 ? 'caution' : 'info',
      }));
    }
  }

  const extractedMedications: ImageScanResponse['extractedMedications'] = Array.from(
    foundMeds.values()
  ).map((entry) => ({
    name: entry.profile.displayName,
    doseMg: entry.doseMg,
    scheduleHours: [8],
  }));

  // Run immediate local deterministic audit to color bounding boxes & draw interaction arcs
  const regMeds: RegimenMedication[] = extractedMedications.map((m, idx) => ({
    id: `ocr-med-${idx}`,
    name: m.name,
    doseMg: m.doseMg,
    scheduleHours: m.scheduleHours,
  }));

  const egfrOverride = extractedLabFindings.find((l) => typeof l.egfrDetected === 'number')?.egfrDetected;
  const auditPatient: PatientProfile = {
    name: '',
    age: patientProfile?.age ?? 50,
    sex: patientProfile?.sex ?? 'other',
    weightKg: patientProfile?.weightKg ?? 72,
    pregnancyStatus: patientProfile?.pregnancyStatus ?? 'none',
    egfr: egfrOverride ?? patientProfile?.egfr ?? 85,
    liverStatus: patientProfile?.liverStatus ?? 'normal',
    conditions: patientProfile?.conditions ?? [],
    allergies: patientProfile?.allergies ?? [],
    standingMeds: patientProfile?.standingMeds ?? [],
    language: patientProfile?.language ?? 'English',
    lowLiteracyMode: false,
  };

  const audit =
    regMeds.length > 0 ? runDeterministicSafetyAudit(regMeds, auditPatient) : null;

  const medDetections: SpatialDetection[] = Array.from(foundMeds.values()).map((entry) => {
    const canon = entry.profile.canonicalName;
    const relatedFlags =
      audit?.flags.filter((f) =>
        f.involvedDrugs.some((d) => normalizeDrugName(d) === canon)
      ) ?? [];
    const hasCritical = relatedFlags.some((f) => f.severity === 'critical');
    const hasMajor = relatedFlags.some((f) => f.severity === 'major' || f.severity === 'moderate');
    return {
      id: `med-${canon}`,
      label: `${entry.profile.displayName} ${entry.doseMg} mg`,
      normalizedDrugName: canon,
      category: 'medication',
      detail: relatedFlags[0]?.title ?? `${entry.profile.drugClass} · Identified locally on device`,
      doseMg: entry.doseMg,
      box2d: clampBox(entry.bbox, imageWidth, imageHeight),
      riskLevel: hasCritical ? 'critical' : hasMajor ? 'caution' : 'info',
    };
  });

  const interactionArcs: ImageScanResponse['interactionArcs'] = [];
  const seenPairs = new Set<string>();
  for (const flag of audit?.flags ?? []) {
    if (flag.involvedDrugs.length < 2) continue;
    const c1 = normalizeDrugName(flag.involvedDrugs[0]);
    const c2 = normalizeDrugName(flag.involvedDrugs[1]);
    const det1 = medDetections.find((d) => d.normalizedDrugName === c1);
    const det2 = medDetections.find((d) => d.normalizedDrugName === c2);
    if (!det1 || !det2 || det1.id === det2.id) continue;
    const key = [det1.id, det2.id].sort().join('|');
    if (seenPairs.has(key)) continue;
    seenPairs.add(key);
    interactionArcs.push({
      fromId: det1.id,
      toId: det2.id,
      label: flag.title.split(':')[0],
      severity: flag.severity === 'critical' ? 'critical' : 'major',
    });
  }

  const detections = [...medDetections, ...labDetections];

  const clinicalNotes =
    extractedMedications.length > 0 || extractedLabFindings.length > 0
      ? `Local on-device OCR read ${extractedMedications.length} medicine(s) and ${extractedLabFindings.length} lab marker(s) without sending your photo off your device.`
      : 'Local on-device OCR finished, but no clear medicine names were legible in this photo. Try a sharper, well-lit close-up of the printed label or type the medicine name above.';

  return {
    extractedMedications,
    extractedLabFindings,
    detections,
    interactionArcs,
    clinicalNotes,
  };
}

function loadImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () =>
      resolve({
        width: img.naturalWidth || img.width || 1000,
        height: img.naturalHeight || img.height || 750,
      });
    img.onerror = () => resolve({ width: 1000, height: 750 });
    img.src = dataUrl;
  });
}

/**
 * Runs 100% on-device OCR (Tesseract.js WASM) directly in the browser so prescription
 * and pill-bottle photos NEVER leave the user's device.
 */
export async function runLocalImageScan(
  imageDataUrl: string,
  patientProfile?: PatientProfile
): Promise<ImageScanResponse> {
  const { width, height } = await loadImageDimensions(imageDataUrl);
  const Tesseract = await import('tesseract.js');

  const result = await Tesseract.recognize(imageDataUrl, 'eng', {
    workerPath: '/tesseract/worker.min.js',
    corePath: '/tesseract/core',
    langPath: '/tesseract/lang',
    workerBlobURL: false,
    gzip: true,
    logger: () => {
      // keep console clean
    },
  });

  const words: OcrWordToken[] = [];
  const data = result.data as unknown as {
    words?: Array<{ text?: string; bbox?: { x0: number; y0: number; x1: number; y1: number }; confidence?: number }>;
    blocks?: Array<{
      paragraphs?: Array<{
        lines?: Array<{
          words?: Array<{ text?: string; bbox?: { x0: number; y0: number; x1: number; y1: number }; confidence?: number }>;
        }>;
      }>;
    }>;
    text?: string;
  };

  if (Array.isArray(data.blocks) && data.blocks.length > 0) {
    for (const block of data.blocks) {
      for (const para of block.paragraphs ?? []) {
        for (const line of para.lines ?? []) {
          for (const w of line.words ?? []) {
            if (w.text && w.bbox) {
              words.push({ text: w.text, bbox: w.bbox, confidence: w.confidence });
            }
          }
        }
      }
    }
  } else if (Array.isArray(data.words) && data.words.length > 0) {
    for (const w of data.words) {
      if (w.text && w.bbox) {
        words.push({ text: w.text, bbox: w.bbox, confidence: w.confidence });
      }
    }
  } else if (typeof data.text === 'string' && data.text.trim()) {
    // Fallback synthetic layout if word-level boxes are absent
    const rawTokens = data.text.split(/\s+/).filter(Boolean);
    rawTokens.forEach((tok, idx) => {
      const col = idx % 6;
      const row = Math.floor(idx / 6);
      words.push({
        text: tok,
        bbox: {
          x0: (col / 6) * width,
          y0: Math.min(height - 40, (row / 8) * height),
          x1: ((col + 1) / 6) * width,
          y1: Math.min(height, ((row + 1) / 8) * height),
        },
      });
    });
  }

  return parseClinicalOcrWords(words, width, height, patientProfile);
}
