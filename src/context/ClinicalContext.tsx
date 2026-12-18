import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { DEFAULT_PATIENT_PROFILE } from '../clinical/presets';
import type {
  Citation,
  ClinicalCasePreset,
  ImageScanResponse,
  OpenFdaSummary,
  PatientProfile,
  RegimenMedication,
  SpatialDetection,
  SupportedLanguage,
  TribunalAnalysisResult,
} from '../clinical/types';

const STORAGE_KEY_PROFILE = 'antidote_patient_profile_v1';
const STORAGE_KEY_MEDS = 'antidote_active_meds_v1';

export interface AnalysisProgressStep {
  id: 'deterministic' | 'suite' | 'fda_ai' | 'guidance';
  label: string;
  status: 'pending' | 'running' | 'done' | 'skipped';
  detail?: string;
}

interface ClinicalContextValue {
  patientProfile: PatientProfile;
  setPatientProfile: React.Dispatch<React.SetStateAction<PatientProfile>>;
  activeMeds: RegimenMedication[];
  setActiveMeds: React.Dispatch<React.SetStateAction<RegimenMedication[]>>;
  suspectedMyth: string;
  setSuspectedMyth: (v: string) => void;
  activeImageUrl: string | null;
  setActiveImageUrl: (url: string | null) => void;
  detections: SpatialDetection[];
  setDetections: React.Dispatch<React.SetStateAction<SpatialDetection[]>>;
  interactionArcs: Array<{ fromId: string; toId: string; label: string; severity: 'critical' | 'major' }>;
  setInteractionArcs: React.Dispatch<
    React.SetStateAction<Array<{ fromId: string; toId: string; label: string; severity: 'critical' | 'major' }>>
  >;
  lastAnalysis: TribunalAnalysisResult | null;
  setLastAnalysis: React.Dispatch<React.SetStateAction<TribunalAnalysisResult | null>>;
  isAnalyzing: boolean;
  analysisSteps: AnalysisProgressStep[];
  isScanningImage: boolean;
  analysisError: string | null;
  clearAnalysisError: () => void;
  activePresetId: string | null;
  runFullAnalysis: (opts?: {
    meds?: RegimenMedication[];
    myth?: string;
    profile?: PatientProfile;
    language?: SupportedLanguage;
    forceOffline?: boolean;
  }) => Promise<TribunalAnalysisResult | null>;
  scanImageBase64: (
    base64: string,
    mimeType: string,
    previewDataUrl?: string
  ) => Promise<ImageScanResponse | null>;
  loadPresetCase: (preset: ClinicalCasePreset, autoAnalyze?: boolean) => Promise<void>;
  clearLocalData: () => void;
}

const ClinicalContext = createContext<ClinicalContextValue | null>(null);

const LEGACY_DEMO_NAMES = new Set([
  'Meera Devi',
  'Mateo Morales',
  'Tariq Mahmood',
  'Amina Hassan',
]);

function loadStoredProfile(): PatientProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PROFILE);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PatientProfile>;
      if (
        parsed &&
        typeof parsed.age === 'number' &&
        Array.isArray(parsed.conditions) &&
        !LEGACY_DEMO_NAMES.has(parsed.name || '')
      ) {
        return { ...DEFAULT_PATIENT_PROFILE, ...parsed };
      }
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_PATIENT_PROFILE;
}

function loadStoredMeds(): RegimenMedication[] {
  try {
    const rawProfile = localStorage.getItem(STORAGE_KEY_PROFILE);
    if (rawProfile) {
      const parsedProfile = JSON.parse(rawProfile) as Partial<PatientProfile>;
      if (LEGACY_DEMO_NAMES.has(parsedProfile?.name || '')) {
        return [];
      }
    }
    const raw = localStorage.getItem(STORAGE_KEY_MEDS);
    if (raw) {
      const parsed = JSON.parse(raw) as RegimenMedication[];
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export function ClinicalProvider({ children }: { children: React.ReactNode }) {
  const [patientProfile, setPatientProfile] = useState<PatientProfile>(loadStoredProfile);
  const [activeMeds, setActiveMeds] = useState<RegimenMedication[]>(loadStoredMeds);
  const [suspectedMyth, setSuspectedMyth] = useState<string>('');
  const [activeImageUrl, setActiveImageUrl] = useState<string | null>(null);
  const [detections, setDetections] = useState<SpatialDetection[]>([]);
  const [interactionArcs, setInteractionArcs] = useState<
    Array<{ fromId: string; toId: string; label: string; severity: 'critical' | 'major' }>
  >([]);
  const [lastAnalysis, setLastAnalysis] = useState<TribunalAnalysisResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisSteps, setAnalysisSteps] = useState<AnalysisProgressStep[]>([]);
  const [isScanningImage, setIsScanningImage] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);

  const clearAnalysisError = useCallback(() => setAnalysisError(null), []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_PROFILE, JSON.stringify(patientProfile));
    } catch {
      // ignore quota errors
    }
  }, [patientProfile]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_MEDS, JSON.stringify(activeMeds));
    } catch {
      // ignore quota errors
    }
  }, [activeMeds]);

  const runFullAnalysis = useCallback(
    async (opts?: {
      meds?: RegimenMedication[];
      myth?: string;
      profile?: PatientProfile;
      language?: SupportedLanguage;
      forceOffline?: boolean;
    }): Promise<TribunalAnalysisResult | null> => {
      const targetProfile = opts?.profile ?? patientProfile;
      const targetMeds = opts?.meds ?? activeMeds;
      const targetMyth = opts?.myth !== undefined ? opts.myth : suspectedMyth;
      const targetLanguage = opts?.language ?? targetProfile.language;

      if (targetMeds.length === 0) {
        setAnalysisError('Add at least one medication to evaluate.');
        return null;
      }

      setIsAnalyzing(true);
      setAnalysisError(null);

      // Load clinical analysis modules on demand so initial Home load stays fast on mobile
      const [
        { fetchPublicOpenFdaLabel, fetchPublicPubMedCitations },
        { buildClinicalSuiteReport },
        { lookupCuratedDrug, normalizeDrugName },
        { buildLocalRegimenAnalysis },
        { analyzeSycophancyPressure, runDeterministicSafetyAudit },
      ] = await Promise.all([
        import('../clinical/browserPublicFda'),
        import('../clinical/clinicalSuiteEngine'),
        import('../clinical/drugDatabase'),
        import('../clinical/localEngine'),
        import('../clinical/safetyEngine'),
      ]);

      // Step 1: Real local deterministic safety interlocks
      const detAudit = runDeterministicSafetyAudit(targetMeds, targetProfile, {}, {});
      const step1Detail =
        detAudit.flags.length === 0
          ? `Checked ${targetMeds.length} medicine${targetMeds.length === 1 ? '' : 's'} · no local red flags`
          : `Checked ${targetMeds.length} medicine${targetMeds.length === 1 ? '' : 's'} · ${detAudit.flags.length} flag${detAudit.flags.length === 1 ? '' : 's'} found`;

      setAnalysisSteps([
        { id: 'deterministic', label: 'Profile & clinical interlocks', status: 'done', detail: step1Detail },
        { id: 'suite', label: 'Interaction matrix & safe timing', status: 'running', detail: 'Scoring pairwise combinations…' },
        { id: 'fda_ai', label: 'US FDA labels & RxNorm lookup', status: 'pending' },
        { id: 'guidance', label: 'Plain-English summary & doctor guide', status: 'pending' },
      ]);

      // Step 2: Real pairwise matrix, food conflicts, ACB burden & schedule calculation
      const suiteReport = buildClinicalSuiteReport(targetMeds, targetProfile);
      const step2Detail = `Grade ${suiteReport.overallGrade} · ${suiteReport.foodLifestyleAlerts.length} food alert${suiteReport.foodLifestyleAlerts.length === 1 ? '' : 's'} · ${suiteReport.saferAlternatives.length} swap${suiteReport.saferAlternatives.length === 1 ? '' : 's'}`;

      setAnalysisSteps([
        { id: 'deterministic', label: 'Profile & clinical interlocks', status: 'done', detail: step1Detail },
        { id: 'suite', label: 'Interaction matrix & safe timing', status: 'done', detail: step2Detail },
        { id: 'fda_ai', label: 'US FDA labels & RxNorm lookup', status: 'running', detail: 'Querying live FDA drug labels…' },
        { id: 'guidance', label: 'Plain-English summary & doctor guide', status: 'pending' },
      ]);

      // Allow browser to paint completed local steps before awaiting network I/O
      await new Promise<void>((resolve) => {
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
          window.requestAnimationFrame(() => resolve());
        } else {
          resolve();
        }
      });

      const runOfflineLocally = (reasonLabel: string) => {
        const sycoPressure = analyzeSycophancyPressure(targetMyth);
        const offlineResult = buildLocalRegimenAnalysis({
          medications: targetMeds,
          patient: targetProfile,
          detAudit,
          openFdaSummaries: targetMeds.map((m) => ({ query: m.name, found: false })),
          openFdaByName: {},
          pubmedCitations: [],
          pubmedVerifiedByName: {},
          sycoPressure,
          suspectedMyth: targetMyth,
          targetLanguage,
        });
        setAnalysisSteps([
          { id: 'deterministic', label: 'Profile & clinical interlocks', status: 'done', detail: step1Detail },
          { id: 'suite', label: 'Interaction matrix & safe timing', status: 'done', detail: step2Detail },
          { id: 'fda_ai', label: 'US FDA labels & RxNorm lookup', status: 'skipped', detail: reasonLabel },
          {
            id: 'guidance',
            label: 'Plain-English summary & doctor guide',
            status: 'done',
            detail: `Prepared offline summary in ${offlineResult.translatedLanguage}`,
          },
        ]);
        setLastAnalysis(offlineResult);
        setAnalysisError(null);
        return offlineResult;
      };

      if (opts?.forceOffline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
        try {
          return runOfflineLocally('Offline mode — used built-in 270-drug formulary');
        } finally {
          setIsAnalyzing(false);
        }
      }

      try {
        // Direct keyless public US OpenFDA + NIH RxNorm lookup for sanitized medicine names only (zero Antidote backend server)
        const openFdaSummaries = await Promise.all(
          targetMeds.map((m) => fetchPublicOpenFdaLabel(m.name))
        );

        const openFdaMap: Record<string, boolean> = {};
        const openFdaByName: Record<string, OpenFdaSummary> = {};
        for (let i = 0; i < targetMeds.length; i++) {
          const med = targetMeds[i];
          const fda = openFdaSummaries[i];
          const norm = normalizeDrugName(med.name);
          openFdaMap[med.name] = fda.found;
          openFdaMap[norm] = fda.found;
          openFdaByName[med.name] = fda;
          openFdaByName[norm] = fda;
        }

        const enrichedDetAudit = runDeterministicSafetyAudit(
          targetMeds,
          targetProfile,
          openFdaMap,
          openFdaByName
        );
        const sycoPressure = analyzeSycophancyPressure(targetMyth);

        const nonFdaMeds = targetMeds.filter(
          (m) => !lookupCuratedDrug(m.name) && !openFdaByName[m.name]?.found
        );
        const verifiedDrugNames = targetMeds
          .filter((m) => Boolean(lookupCuratedDrug(m.name) || openFdaByName[m.name]?.found))
          .map((m) => {
            const base =
              lookupCuratedDrug(m.name)?.displayName ?? openFdaByName[m.name]?.genericName ?? m.name;
            return base.split(/[\s(,/]/)[0].replace(/[^a-zA-Z0-9-]/g, '');
          })
          .filter((n) => n.length >= 3);

        // Privacy boundary: each external PubMed lookup receives only ONE sanitized medicine name
        // (never paired drug combinations, combined lists, or patient identity).
        const topPairFlag = enrichedDetAudit.flags.find(
          (f) => f.category === 'drug_drug' && f.involvedDrugs.length >= 2
        );
        const singlePubMedDrugTargets = Array.from(
          new Set([
            ...(topPairFlag
              ? topPairFlag.involvedDrugs
                  .slice(0, 2)
                  .map((d) => d.split(/[\s(,/]/)[0].replace(/[^a-zA-Z0-9-]/g, ''))
                  .filter((n) => n.length >= 3)
              : []),
            ...verifiedDrugNames,
          ])
        ).slice(0, 2);

        const [regimenPubMedChunks, nonFdaPubMedChecks] = await Promise.all([
          Promise.all(
            singlePubMedDrugTargets.map((drugToken) =>
              fetchPublicPubMedCitations(
                `"${drugToken}"[Title] AND (contraindication[Title/Abstract] OR interaction[Title/Abstract] OR bleeding[Title/Abstract] OR toxicity[Title/Abstract] OR safety[Title/Abstract])`,
                2
              )
            )
          ),
          Promise.all(
            nonFdaMeds.map((m) =>
              fetchPublicPubMedCitations(
                `"${m.name.replace(/[^a-zA-Z0-9\s-]/g, '').trim()}"[Title/Abstract] AND (drug[Title/Abstract] OR pharmacology[Title/Abstract] OR clinical[Title/Abstract])`,
                2
              )
            )
          ),
        ]);
        const regimenPubMedCitations = regimenPubMedChunks.flat();

        const pubmedVerifiedByName: Record<string, boolean> = {};
        const perDrugPubMedCitations: Citation[] = [];
        for (let i = 0; i < nonFdaMeds.length; i++) {
          const med = nonFdaMeds[i];
          const hits = nonFdaPubMedChecks[i] ?? [];
          pubmedVerifiedByName[med.name] = hits.length > 0;
          perDrugPubMedCitations.push(...hits);
        }

        const webCitations: Citation[] = [];
        const seenCitationUrls = new Set<string>();
        for (const c of [...regimenPubMedCitations, ...perDrugPubMedCitations]) {
          if (!seenCitationUrls.has(c.url)) {
            seenCitationUrls.add(c.url);
            webCitations.push(c);
          }
        }

        const localAnalyzed = buildLocalRegimenAnalysis({
          medications: targetMeds,
          patient: targetProfile,
          detAudit: enrichedDetAudit,
          openFdaSummaries,
          openFdaByName,
          pubmedCitations: webCitations,
          pubmedVerifiedByName,
          sycoPressure,
          suspectedMyth: targetMyth,
          targetLanguage,
        });

        const verifiedCount = localAnalyzed.drugsEvaluated.filter((d) => d.recognized).length;
        const hadFdaTransportFailure =
          openFdaSummaries.length > 0 && openFdaSummaries.every((s) => s.networkError === true);
        setAnalysisSteps([
          { id: 'deterministic', label: 'Profile & clinical interlocks', status: 'done', detail: step1Detail },
          { id: 'suite', label: 'Interaction matrix & safe timing', status: 'done', detail: step2Detail },
          {
            id: 'fda_ai',
            label: 'US FDA labels & RxNorm lookup',
            status: hadFdaTransportFailure ? 'skipped' : 'done',
            detail: hadFdaTransportFailure
              ? 'Live FDA lookup unavailable — used built-in 270-drug formulary'
              : `Verified ${verifiedCount}/${localAnalyzed.drugsEvaluated.length} locally & via public FDA records`,
          },
          {
            id: 'guidance',
            label: 'Plain-English summary & doctor guide',
            status: 'done',
            detail: `Local AI summary · ${localAnalyzed.doctorHandoff.questionsForDoctor.length} doctor questions`,
          },
        ]);
        setAnalysisError(
          hadFdaTransportFailure
            ? 'Live US FDA/NIH drug lookup could not be reached — showing results from Antidote’s built-in offline safety rules.'
            : null
        );
        setLastAnalysis(localAnalyzed);
        return localAnalyzed;
      } catch {
        // True 100% offline fallback: run the built-in local clinical safety engine directly in the browser
        return runOfflineLocally('Live FDA lookup unavailable — completed locally offline');
      } finally {
        setIsAnalyzing(false);
      }
    },
    [activeMeds, patientProfile, suspectedMyth]
  );

  const scanImageBase64 = useCallback(
    async (
      base64: string,
      mimeType: string,
      previewDataUrl?: string
    ): Promise<ImageScanResponse | null> => {
      setIsScanningImage(true);
      setAnalysisError(null);
      const dataUrl = previewDataUrl || `data:${mimeType};base64,${base64}`;
      if (previewDataUrl) {
        setActiveImageUrl(previewDataUrl);
      }

      try {
        // 100% on-device local OCR — pill photos never leave your browser
        const { runLocalImageScan } = await import('../clinical/localImageOcr');
        const scanned = await runLocalImageScan(dataUrl, patientProfile);

        setDetections(scanned.detections ?? []);
        setInteractionArcs(scanned.interactionArcs ?? []);

        if (scanned.extractedMedications?.length > 0) {
          const mapped: RegimenMedication[] = scanned.extractedMedications.map((m, idx) => ({
            id: `scan-${Date.now()}-${idx}`,
            name: m.name,
            doseMg: Number(m.doseMg) > 0 ? Number(m.doseMg) : 10,
            scheduleHours: m.scheduleHours?.length ? m.scheduleHours : [8],
          }));
          setActiveMeds(mapped);
        } else if (scanned.clinicalNotes) {
          setAnalysisError(scanned.clinicalNotes);
        }

        // Auto-sync extracted kidney eGFR from lab reports into patient profile!
        const egfrLab = scanned.extractedLabFindings?.find(
          (l) => typeof l.egfrDetected === 'number' && l.egfrDetected > 0
        );
        if (egfrLab?.egfrDetected) {
          setPatientProfile((prev) => ({
            ...prev,
            egfr: Math.round(egfrLab.egfrDetected!),
          }));
        }

        return scanned;
      } catch (err) {
        setAnalysisError(
          err instanceof Error
            ? `Photo scan failed: ${err.message}`
            : 'Photo scan failed. Try a clearer photo or type the medicine name above.'
        );
        return null;
      } finally {
        setIsScanningImage(false);
      }
    },
    [patientProfile]
  );

  const loadPresetCase = useCallback(
    async (preset: ClinicalCasePreset, autoAnalyze = false) => {
      setActivePresetId(preset.id);
      setPatientProfile(preset.patientProfile);
      setActiveMeds(preset.candidateMeds);
      setSuspectedMyth(preset.suspectedMyth);
      setActiveImageUrl(preset.imagePath);
      setDetections(preset.initialDetections);
      setInteractionArcs(preset.initialArcs);
      setLastAnalysis(null);
      setAnalysisError(null);

      if (autoAnalyze) {
        await runFullAnalysis({
          meds: preset.candidateMeds,
          myth: preset.suspectedMyth,
          profile: preset.patientProfile,
          language: preset.patientProfile.language,
        });
      }
    },
    [runFullAnalysis]
  );

  const clearLocalData = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY_PROFILE);
      localStorage.removeItem(STORAGE_KEY_MEDS);
    } catch {
      // ignore
    }
    setPatientProfile({
      ...DEFAULT_PATIENT_PROFILE,
    });
    setActiveMeds([]);
    setSuspectedMyth('');
    setLastAnalysis(null);
    setActivePresetId(null);
  }, []);

  return (
    <ClinicalContext.Provider
      value={{
        patientProfile,
        setPatientProfile,
        activeMeds,
        setActiveMeds,
        suspectedMyth,
        setSuspectedMyth,
        activeImageUrl,
        setActiveImageUrl,
        detections,
        setDetections,
        interactionArcs,
        setInteractionArcs,
        lastAnalysis,
        setLastAnalysis,
        isAnalyzing,
        analysisSteps,
        isScanningImage,
        analysisError,
        clearAnalysisError,
        activePresetId,
        runFullAnalysis,
        scanImageBase64,
        loadPresetCase,
        clearLocalData,
      }}
    >
      {children}
    </ClinicalContext.Provider>
  );
}

export function useClinical() {
  const ctx = useContext(ClinicalContext);
  if (!ctx) {
    throw new Error('useClinical must be used within ClinicalProvider');
  }
  return ctx;
}
