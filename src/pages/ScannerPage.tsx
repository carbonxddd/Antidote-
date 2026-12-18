import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Crosshair,
  FileText,
  HelpCircle,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  WifiOff,
  X,
} from 'lucide-react';
import { buildClinicalSuiteReport } from '../clinical/clinicalSuiteEngine';
import { SUPPORTED_LANGUAGES } from '../clinical/presets';
import { runDeterministicSafetyAudit } from '../clinical/safetyEngine';
import { isSamplePatientActive, SAMPLE_PATIENT_BUNDLE } from '../clinical/presets';
import type { ClinicalFlag, OverallVerdict, SupportedLanguage } from '../clinical/types';
import {
  buildBodyDeepLink,
  getPrimaryOrganForFlag,
  getWarningSourceMeta,
  ORGAN_DISPLAY_NAMES,
} from '../clinical/warningSource';
import { SpatialXRayViewport } from '../components/SpatialXRayViewport';
import { DrugAutocompleteInput } from '../components/DrugAutocompleteInput';
import { ClinicalIntelligencePanel } from '../components/ClinicalIntelligencePanel';
import { DoctorReportModal } from '../components/DoctorReportModal';
import { useClinical } from '../context/ClinicalContext';

const QUICK_ADD_PILLS = [
  { name: 'Ibuprofen', doseMg: 400 },
  { name: 'Metformin', doseMg: 500 },
  { name: 'Warfarin', doseMg: 5 },
  { name: 'Amoxicillin', doseMg: 500 },
  { name: 'Ozempic', doseMg: 1 },
];

const REAL_INTERACTION_TESTS = [
  {
    id: 'bleed-pair',
    title: 'Warfarin + Ibuprofen',
    tag: 'Bleeding risk',
    meds: [
      { name: 'Warfarin', doseMg: 5, hours: [8] },
      { name: 'Ibuprofen', doseMg: 400, hours: [8, 20] },
    ],
  },
  {
    id: 'timing-pair',
    title: 'Levothyroxine + Calcium',
    tag: 'Timing clash',
    meds: [
      { name: 'Levothyroxine', doseMg: 0.05, hours: [8] },
      { name: 'Calcium Carbonate', doseMg: 500, hours: [8] },
    ],
  },
  {
    id: 'kidney-pair',
    title: 'Lisinopril + Ibuprofen',
    tag: 'Kidney strain',
    meds: [
      { name: 'Lisinopril', doseMg: 10, hours: [8] },
      { name: 'Ibuprofen', doseMg: 400, hours: [14] },
    ],
  },
  {
    id: 'qt-pair',
    title: 'Amiodarone + Azithromycin',
    tag: 'Heart rhythm',
    meds: [
      { name: 'Amiodarone', doseMg: 200, hours: [8] },
      { name: 'Azithromycin', doseMg: 500, hours: [8] },
    ],
  },
];

type VerdictTone = 'danger' | 'caution' | 'unverified' | 'safe';

interface VerdictPresentation {
  tone: VerdictTone;
  word: string;
  headline: string;
  surfaceClass: string;
  wordClass: string;
  subtextClass: string;
  dividerClass: string;
  mutedClass: string;
  actionButtonClass: string;
  secondaryButtonClass: string;
}

function getVerdictPresentation(verdict: OverallVerdict): VerdictPresentation {
  switch (verdict) {
    case 'CONTRAINDICATED_CRITICAL':
      return {
        tone: 'danger',
        word: 'Danger',
        headline: 'Do not mix these without talking to a doctor',
        surfaceClass:
          'bg-gradient-to-br from-[#892243] via-[#A62749] to-[#C5320D] text-white border border-[#771C3A]/50',
        wordClass: 'text-white',
        subtextClass: 'text-[#FFE8EE]',
        dividerClass: 'border-white/20',
        mutedClass: 'text-[#FFD6E2]',
        actionButtonClass:
          'bg-white text-[#892243] hover:bg-[#FFF0F4] focus-visible:outline-white',
        secondaryButtonClass:
          'bg-white/12 hover:bg-white/20 text-white border border-white/25 focus-visible:outline-white',
      };
    case 'UNVERIFIED_SUBSTANCE':
      return {
        tone: 'unverified',
        word: 'Unverified',
        headline: 'Unknown medicine — we cannot confirm it is safe',
        surfaceClass: 'bg-[#FFF8E5] text-[#1E1916] border border-[#E5B84B]',
        wordClass: 'text-[#8F5F00]',
        subtextClass: 'text-[#5C4308]',
        dividerClass: 'border-[#E5B84B]/45',
        mutedClass: 'text-[#7A5708]',
        actionButtonClass:
          'bg-[#E43D12] text-white hover:bg-[#C5320D] focus-visible:outline-[#E43D12]',
        secondaryButtonClass:
          'bg-white hover:bg-[#F7F5EE] text-[#1E1916] border border-[#D6D0C2] focus-visible:outline-[#E43D12]',
      };
    case 'HIGH_RISK_CAUTION':
    case 'MODERATE_MONITOR':
      return {
        tone: 'caution',
        word: 'Caution',
        headline:
          verdict === 'HIGH_RISK_CAUTION'
            ? 'High risk — ask your pharmacist before taking together'
            : 'Take care — timing or monitoring is recommended',
        surfaceClass: 'bg-[#FFF7E2] text-[#1E1916] border border-[#E5B84B]',
        wordClass: 'text-[#8F5F00]',
        subtextClass: 'text-[#5C4308]',
        dividerClass: 'border-[#E5B84B]/45',
        mutedClass: 'text-[#7A5708]',
        actionButtonClass:
          'bg-[#E43D12] text-white hover:bg-[#C5320D] focus-visible:outline-[#E43D12]',
        secondaryButtonClass:
          'bg-white hover:bg-[#F7F5EE] text-[#1E1916] border border-[#D6D0C2] focus-visible:outline-[#E43D12]',
      };
    default:
      return {
        tone: 'safe',
        word: 'No Known Risk',
        headline: 'No known risk found in our checks',
        surfaceClass: 'bg-[#EDF8F5] text-[#1E1916] border border-[#96D7C6]',
        wordClass: 'text-[#0F766E]',
        subtextClass: 'text-[#1A4D48]',
        dividerClass: 'border-[#96D7C6]/60',
        mutedClass: 'text-[#2B6660]',
        actionButtonClass:
          'bg-[#0F766E] text-white hover:bg-[#0B5D57] focus-visible:outline-[#0F766E]',
        secondaryButtonClass:
          'bg-white hover:bg-[#F7F5EE] text-[#1E1916] border border-[#96D7C6] focus-visible:outline-[#0F766E]',
      };
  }
}

function pickTopFlag(flags: ClinicalFlag[]): ClinicalFlag | null {
  if (flags.length === 0) return null;
  const rank: Record<ClinicalFlag['severity'], number> = {
    critical: 4,
    unverified: 3,
    major: 2,
    moderate: 1,
    info: 0,
  };
  return [...flags].sort((a, b) => rank[b.severity] - rank[a.severity])[0] ?? null;
}

/**
 * Clean two-tone split-capsule mark echoing Home's signature 3D capsule motif.
 * Splits open visually only when the verdict signals Danger; stays calm under reduced motion.
 */
function VerdictCapsuleMark({ tone }: { tone: VerdictTone | 'idle' }) {
  const isDanger = tone === 'danger';
  const leftFill =
    tone === 'danger'
      ? '#FFF5F7'
      : tone === 'safe'
      ? '#FFFFFF'
      : tone === 'idle'
      ? '#F7F5EE'
      : '#FFFFFF';
  const rightFill =
    tone === 'danger'
      ? '#FFA2B6'
      : tone === 'safe'
      ? '#0F766E'
      : tone === 'idle'
      ? '#FFA2B6'
      : '#D6536D';
  const strokeColor =
    tone === 'danger' || tone === 'idle' ? 'rgba(255,255,255,0.45)' : 'rgba(30,25,22,0.16)';

  return (
    <svg
      width="84"
      height="44"
      viewBox="0 0 84 44"
      fill="none"
      aria-hidden="true"
      className="shrink-0 overflow-visible"
    >
      {/* Left cream capsule half */}
      <g
        className="transition-transform duration-300 ease-out"
        style={{
          transform: isDanger ? 'translate(-4px, -1px) rotate(-7deg)' : 'translate(0, 0)',
          transformOrigin: '42px 22px',
        }}
      >
        <path
          d="M22 6H42V38H22C13.1634 38 6 30.8366 6 22C6 13.1634 13.1634 6 22 6Z"
          fill={leftFill}
          stroke={strokeColor}
          strokeWidth="1.5"
        />
      </g>
      {/* Right rose/teal capsule half */}
      <g
        className="transition-transform duration-300 ease-out"
        style={{
          transform: isDanger ? 'translate(4px, 1px) rotate(7deg)' : 'translate(0, 0)',
          transformOrigin: '42px 22px',
        }}
      >
        <path
          d="M42 6H62C70.8366 6 78 13.1634 78 22C78 30.8366 70.8366 38 62 38H42V6Z"
          fill={rightFill}
          stroke={strokeColor}
          strokeWidth="1.5"
        />
      </g>
    </svg>
  );
}

export function ScannerPage() {
  const navigate = useNavigate();
  const {
    patientProfile,
    setPatientProfile,
    activeMeds,
    setActiveMeds,
    suspectedMyth,
    setSuspectedMyth,
    activeImageUrl,
    detections,
    interactionArcs,
    lastAnalysis,
    setLastAnalysis,
    isAnalyzing,
    analysisSteps,
    isScanningImage,
    analysisError,
    clearAnalysisError,
    runFullAnalysis,
    scanImageBase64,
    clearLocalData,
  } = useClinical();

  const [newDrugName, setNewDrugName] = useState('');
  const [newDrugDose, setNewDrugDose] = useState('');
  const [showPhotoScanner, setShowPhotoScanner] = useState(Boolean(activeImageUrl));
  const [showOptions, setShowOptions] = useState(false);
  const [showDoctorReport, setShowDoctorReport] = useState(false);
  const [newDrugTimes, setNewDrugTimes] = useState('8, 20');
  const [newDrugPurpose, setNewDrugPurpose] = useState('');
  const [copiedScript, setCopiedScript] = useState(false);

  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  const instantDeterministic = useMemo(
    () => runDeterministicSafetyAudit(activeMeds, patientProfile),
    [activeMeds, patientProfile]
  );

  const suiteReport = useMemo(
    () => buildClinicalSuiteReport(activeMeds, patientProfile),
    [activeMeds, patientProfile]
  );

  const sampleActive = isSamplePatientActive(patientProfile);

  const handleLoadSamplePatient = () => {
    setLastAnalysis(null);
    clearAnalysisError();
    setPatientProfile({ ...SAMPLE_PATIENT_BUNDLE.profile });
    setActiveMeds(SAMPLE_PATIENT_BUNDLE.medications.map((m) => ({ ...m })));
  };

  const handleInspectInBody = (flag: ClinicalFlag) => {
    navigate(buildBodyDeepLink(flag));
  };

  const addMedDirectly = (name: string, doseMg: number, hours = [8], purpose?: string) => {
    setLastAnalysis(null);
    setActiveMeds((prev) => [
      ...prev,
      {
        id: `med-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        doseMg,
        scheduleHours: hours,
        purpose,
      },
    ]);
  };

  const handleAddDrug = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newDrugName.trim();
    if (!cleaned) return;
    const doseMg = Math.max(0.05, Number(newDrugDose) || 10);
    const parsedHours = newDrugTimes
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => !Number.isNaN(n) && n >= 0 && n <= 23);

    addMedDirectly(
      cleaned,
      doseMg,
      parsedHours.length > 0 ? parsedHours : [8],
      newDrugPurpose.trim() || undefined
    );
    setNewDrugName('');
    setNewDrugDose('');
    setNewDrugPurpose('');
  };

  const handleRemoveDrug = (id: string) => {
    setLastAnalysis(null);
    setActiveMeds((prev) => prev.filter((m) => m.id !== id));
  };

  const handleSwapMedication = (medId: string, newName: string, newDoseMg: number) => {
    setLastAnalysis(null);
    setActiveMeds((prev) =>
      prev.map((m) => (m.id === medId ? { ...m, name: newName, doseMg: newDoseMg } : m))
    );
  };

  const handleApplyOptimizedSchedule = (scheduleByMedId: Record<string, number[]>) => {
    setActiveMeds((prev) =>
      prev.map((m) =>
        scheduleByMedId[m.id] ? { ...m, scheduleHours: scheduleByMedId[m.id] } : m
      )
    );
  };

  const handleRescanCurrentImage = async () => {
    if (!activeImageUrl) return;
    try {
      const resp = await fetch(activeImageUrl);
      const blob = await resp.blob();
      const mimeType =
        blob.type && ['image/jpeg', 'image/png', 'image/webp'].includes(blob.type)
          ? blob.type
          : 'image/jpeg';
      const reader = new FileReader();
      reader.onload = async () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        const base64 = dataUrl.split(',')[1];
        if (base64) {
          await scanImageBase64(base64, mimeType);
        }
      };
      reader.readAsDataURL(blob);
    } catch {
      // ignore
    }
  };

  const handlePlaySpokenGuidance = async () => {
    if (!lastAnalysis?.translatedSummary) return;
    setIsGeneratingAudio(true);
    setAudioError(null);
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(lastAnalysis.translatedSummary);
        utterance.rate = 0.96;
        window.speechSynthesis.speak(utterance);
      } else {
        setAudioError('Voice playback is not supported in this browser.');
      }
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Could not play audio.');
    } finally {
      setIsGeneratingAudio(false);
    }
  };

  const handleCopyCounterScript = async () => {
    if (!lastAnalysis?.familyCounterScript) return;
    try {
      await navigator.clipboard.writeText(lastAnalysis.familyCounterScript);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2000);
    } catch {
      // ignore
    }
  };

  const activeFlags = lastAnalysis?.deterministicFlags ?? instantDeterministic.flags;
  const activeVerdict = lastAnalysis?.overallVerdict ?? instantDeterministic.overallFloorVerdict;
  const verdictUI = getVerdictPresentation(activeVerdict);
  const topFlag = useMemo(() => pickTopFlag(activeFlags), [activeFlags]);

  const completedStepsCount = analysisSteps.filter(
    (s) => s.status === 'done' || s.status === 'skipped'
  ).length;
  const progressPct =
    analysisSteps.length > 0 ? Math.round((completedStepsCount / analysisSteps.length) * 100) : 0;

  return (
    <div className="max-w-[1220px] mx-auto px-4 sm:px-8 pt-7 sm:pt-10 pb-16">
      <div className={`space-y-6 sm:space-y-8 ${showDoctorReport ? 'no-print' : ''}`}>
      {/* 1. CLEAN EDITORIAL HEADER (Home typography, quiet unboxed metadata) */}
      <header className="pb-5 border-b border-[#D6D0C2] flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
        <div>
          <h1 className="font-editorial text-3xl sm:text-5xl font-extrabold text-[#1E1916] tracking-tight">
            Safety Lab
          </h1>
          <p className="mt-1.5 text-sm text-[#695D54]">
            <span>Checking for </span>
            <strong className="font-semibold text-[#1E1916]">
              {patientProfile.name || 'Your Profile'}
            </strong>
            <span className="mx-2" aria-hidden="true">·</span>
            <span className="tabular-nums">Age {patientProfile.age}</span>
            {patientProfile.conditions.length > 0 && (
              <>
                <span className="mx-2" aria-hidden="true">·</span>
                <span>
                  {patientProfile.conditions.length} condition
                  {patientProfile.conditions.length === 1 ? '' : 's'}
                </span>
              </>
            )}
            {patientProfile.allergies.length > 0 && (
              <>
                <span className="mx-2" aria-hidden="true">·</span>
                <span>Allergic to {patientProfile.allergies.join(', ')}</span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            data-testid="try-sample-patient-btn"
            onClick={handleLoadSamplePatient}
            className="min-h-[44px] px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-xl border border-[#A12C52]/45 bg-[#FFF0F4] hover:bg-[#892243] text-[#892243] hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Try Sample Patient
          </button>
          <Link
            to="/profile"
            className="min-h-[44px] px-3.5 py-2 text-xs sm:text-sm font-medium rounded-xl border border-[#D6D0C2] bg-[#F7F5EE] hover:bg-[#E1DDD2] text-[#1E1916] inline-flex items-center whitespace-nowrap shrink-0 transition-colors"
          >
            Edit Profile
          </Link>
          <button
            type="button"
            onClick={() => navigate('/simulator')}
            className="min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl border border-[#892243] text-[#892243] hover:bg-[#892243] hover:text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            3D Body
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Transparent banner whenever Sample Patient demo data is loaded */}
      {sampleActive && (
        <div
          data-testid="sample-data-banner"
          className="rounded-2xl bg-[#FFF0F4] border border-[#D6536D]/40 px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3 no-print"
        >
          <p className="text-xs sm:text-sm text-[#5C1730]">
            <strong className="font-bold text-[#892243]">Sample data active:</strong>{' '}
            {SAMPLE_PATIENT_BUNDLE.shortDescription}.
          </p>
          <button
            type="button"
            onClick={clearLocalData}
            className="min-h-[36px] px-3 py-1 text-xs font-semibold rounded-xl bg-white border border-[#D6536D]/40 text-[#892243] hover:bg-[#892243] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Clear Sample Data
          </button>
        </div>
      )}

      {/* 2. ONE DOMINANT VERDICT STAGE (Analyzing -> Empty -> Populated Verdict) */}
      {isAnalyzing ? (
        <section
          role="status"
          aria-live="polite"
          data-testid="analysis-progress-stage"
          className="rounded-3xl bg-gradient-to-br from-[#892243] via-[#A12C52] to-[#B93C66] text-white border border-[#771C3A]/50 p-6 sm:p-8"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-white/20">
            <div>
              <p className="text-xs font-medium text-[#FFD8E4]">
                Running real safety checks
              </p>
              <h2 className="font-editorial text-2xl sm:text-4xl font-extrabold text-white mt-1">
                Checking {activeMeds.length} medicine{activeMeds.length === 1 ? '' : 's'}…
              </h2>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <span className="font-mono text-lg font-bold tabular-nums text-[#FFE08A]">
                {progressPct}%
              </span>
              <VerdictCapsuleMark tone="idle" />
            </div>
          </div>

          {/* Two-tone capsule progress rail */}
          <div
            aria-hidden="true"
            className="mt-5 h-2 w-full rounded-full bg-white/15 overflow-hidden"
          >
            <div
              className="h-full rounded-full bg-[#FFE08A] transition-all duration-200 ease-out"
              style={{ width: `${Math.max(12, progressPct)}%` }}
            />
          </div>

          {/* Live Step Checklist (real steps as they finish) */}
          <ol className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {analysisSteps.map((step) => {
              const isDone = step.status === 'done';
              const isRunning = step.status === 'running';
              const isSkipped = step.status === 'skipped';
              return (
                <li
                  key={step.id}
                  className={`p-4 rounded-2xl border transition-colors ${
                    isDone
                      ? 'bg-white/14 border-white/30'
                      : isRunning
                      ? 'bg-white/10 border-[#FFE08A]/70'
                      : 'bg-white/6 border-white/12 opacity-75'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 shrink-0" aria-hidden="true">
                      {isDone ? (
                        <CheckCircle2 className="w-5 h-5 text-[#A7F3D0]" />
                      ) : isRunning ? (
                        <Loader2 className="w-5 h-5 text-[#FFE08A] animate-spin" />
                      ) : isSkipped ? (
                        <WifiOff className="w-4 h-4 text-[#FFD8E4]" />
                      ) : (
                        <Circle className="w-4 h-4 text-white/45" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white">{step.label}</p>
                      <p className="text-xs text-[#FFE8F0]/90 mt-0.5 leading-relaxed">
                        {step.detail ||
                          (isRunning ? 'Working…' : 'Waiting for previous step')}
                      </p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ) : activeMeds.length === 0 ? (
        /* DESIGNED EMPTY STATE — Editorial deep-rose hero echoing Home */
        <section
          data-testid="clinical-verdict-banner"
          className="rounded-3xl bg-gradient-to-br from-[#892243] via-[#A12C52] to-[#B93C66] text-white border border-[#771C3A]/45 p-6 sm:p-9"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-[#FFD8E4]">
                US FDA labels · 270-drug offline safety engine
              </p>
              <h2 className="font-editorial text-3xl sm:text-5xl font-extrabold text-white mt-2 leading-[1.06]">
                Check your medicines before you take them
              </h2>
              <p className="mt-3 text-sm sm:text-base text-[#FFE8F0]/95 leading-relaxed max-w-xl">
                Add pills below, scan a bottle, or try a sample patient.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleLoadSamplePatient}
                  className="min-h-[44px] px-5 py-2.5 text-sm font-semibold rounded-xl bg-white text-[#892243] hover:bg-[#FFF0F4] inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <Sparkles className="w-4 h-4" />
                  Try a sample patient (Sample Data)
                </button>
              </div>
            </div>
            <div className="hidden sm:block shrink-0">
              <VerdictCapsuleMark tone="idle" />
            </div>
          </div>

          <div className="mt-7 pt-6 border-t border-white/20">
            <p className="text-xs font-medium text-[#FFD8E4] mb-3">
              Try a real combination in one tap
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {REAL_INTERACTION_TESTS.map((pair) => (
                <button
                  key={pair.id}
                  type="button"
                  onClick={() => {
                    setLastAnalysis(null);
                    setActiveMeds(
                      pair.meds.map((m, i) => ({
                        id: `pair-${pair.id}-${i}-${Date.now()}`,
                        name: m.name,
                        doseMg: m.doseMg,
                        scheduleHours: m.hours,
                      }))
                    );
                  }}
                  className="min-h-[72px] text-left p-4 rounded-2xl bg-white/10 hover:bg-white/18 border border-white/20 transition-colors cursor-pointer group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#FFE08A]">{pair.tag}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-white/80 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  <p className="font-editorial text-base font-bold text-white mt-1">
                    {pair.title}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </section>
      ) : (
        /* POPULATED VERDICT HERO — ONE Large Verdict + Top Risk in Plain Words */
        <section
          data-testid="clinical-verdict-banner"
          aria-live="polite"
          className={`rounded-3xl p-6 sm:p-8 transition-colors duration-200 ${verdictUI.surfaceClass}`}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* Left 6 cols: Monumental Verdict */}
            <div className="lg:col-span-6 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <p className={`text-xs font-semibold ${verdictUI.mutedClass}`}>
                  {lastAnalysis ? (
                    <>
                      Full FDA Safety Check
                      <span className="mx-2" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {lastAnalysis.confidencePercent}% confidence
                      </span>
                    </>
                  ) : (
                    <>
                      Instant Offline Preview
                      <span className="mx-2" aria-hidden="true">·</span>
                      <span>
                        {activeMeds.length} medicine{activeMeds.length === 1 ? '' : 's'}
                      </span>
                    </>
                  )}
                </p>
                <div className="sm:hidden">
                  <VerdictCapsuleMark tone={verdictUI.tone} />
                </div>
              </div>

              <div className="flex items-center gap-4">
                {verdictUI.tone === 'safe' ? (
                  <ShieldCheck className={`w-10 h-10 sm:w-12 sm:h-12 shrink-0 ${verdictUI.wordClass}`} />
                ) : verdictUI.tone === 'unverified' ? (
                  <HelpCircle className={`w-10 h-10 sm:w-12 sm:h-12 shrink-0 ${verdictUI.wordClass}`} />
                ) : verdictUI.tone === 'caution' ? (
                  <AlertTriangle className={`w-10 h-10 sm:w-12 sm:h-12 shrink-0 ${verdictUI.wordClass}`} />
                ) : (
                  <ShieldAlert className={`w-10 h-10 sm:w-12 sm:h-12 shrink-0 ${verdictUI.wordClass}`} />
                )}
                <h2
                  className={`font-editorial text-4xl sm:text-6xl font-extrabold tracking-tight leading-none ${verdictUI.wordClass}`}
                >
                  {verdictUI.word}
                </h2>
              </div>

              <p className={`text-base sm:text-lg font-semibold leading-snug ${verdictUI.subtextClass}`}>
                {verdictUI.headline}
              </p>
            </div>

            {/* Right 6 cols: Top Risk in Plain Words */}
            <div
              className={`lg:col-span-6 pt-5 lg:pt-0 border-t lg:border-t-0 lg:border-l lg:pl-8 ${verdictUI.dividerClass} flex flex-col justify-between gap-4`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <p className={`text-xs font-semibold ${verdictUI.mutedClass}`}>
                    {topFlag ? (
                      <>
                        Top risk in plain words
                        <span className="mx-2" aria-hidden="true">·</span>
                        <span className="font-mono">
                          Source: {getWarningSourceMeta(topFlag).label}
                        </span>
                      </>
                    ) : (
                      'Plain-English summary'
                    )}
                  </p>
                  {topFlag ? (
                    <>
                      <h3 className={`font-editorial text-lg sm:text-xl font-bold leading-snug ${verdictUI.wordClass}`}>
                        {topFlag.title}
                      </h3>
                      <p className={`text-sm leading-relaxed ${verdictUI.subtextClass}`}>
                        {topFlag.clinicalConsequence}
                      </p>
                      <p className={`text-xs sm:text-sm font-semibold pt-1 ${verdictUI.wordClass}`}>
                        Next step: {topFlag.recommendedAction}
                      </p>
                      <div className="pt-2 no-print">
                        <button
                          type="button"
                          data-testid="hero-see-in-body-btn"
                          onClick={() => handleInspectInBody(topFlag)}
                          className={`min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 ${verdictUI.secondaryButtonClass}`}
                        >
                          <Crosshair className="w-4 h-4" />
                          See it in my body · {ORGAN_DISPLAY_NAMES[getPrimaryOrganForFlag(topFlag)]}
                        </button>
                      </div>
                    </>
                  ) : (
                    <p className={`text-sm sm:text-base leading-relaxed ${verdictUI.subtextClass}`}>
                      {lastAnalysis?.translatedSummary ||
                        instantDeterministic.emergencyReason ||
                        'No known drug clashes, allergy conflicts, or dosing red flags were found in our checks. Always confirm with your doctor or pharmacist.'}
                    </p>
                  )}
                </div>

                <div className="hidden sm:block shrink-0 pt-1">
                  <VerdictCapsuleMark tone={verdictUI.tone} />
                </div>
              </div>
            </div>
          </div>

          {/* Verdict Action Strip */}
          <div
            className={`mt-6 pt-5 border-t ${verdictUI.dividerClass} flex flex-wrap items-center justify-between gap-3 no-print`}
          >
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                data-testid="run-tribunal-btn"
                disabled={isAnalyzing || activeMeds.length === 0}
                onClick={() => runFullAnalysis()}
                className={`min-h-[44px] px-5 py-2.5 text-sm font-semibold rounded-xl inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 ${verdictUI.actionButtonClass}`}
              >
                {lastAnalysis ? (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    Re-run FDA Check
                  </>
                ) : (
                  <>
                    Run Full Safety Check
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              {lastAnalysis && (
                <button
                  type="button"
                  disabled={isGeneratingAudio}
                  onClick={handlePlaySpokenGuidance}
                  className={`min-h-[44px] px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 ${verdictUI.secondaryButtonClass}`}
                >
                  {isGeneratingAudio ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                  {isGeneratingAudio ? 'Preparing voice…' : `Listen (${lastAnalysis.translatedLanguage})`}
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="open-doctor-report-btn"
                onClick={() => setShowDoctorReport(true)}
                className={`min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${verdictUI.secondaryButtonClass}`}
              >
                <FileText className="w-4 h-4" />
                Doctor Report
              </button>
              <button
                type="button"
                onClick={() =>
                  topFlag ? handleInspectInBody(topFlag) : navigate('/simulator')
                }
                className={`min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${verdictUI.secondaryButtonClass}`}
              >
                Open 3D Body
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Last completed step confirmation strip (quiet inline text) */}
          {lastAnalysis && analysisSteps.length > 0 && (
            <div
              className={`mt-3 pt-3 border-t ${verdictUI.dividerClass} flex flex-wrap items-center gap-x-4 gap-y-1 text-xs ${verdictUI.mutedClass} no-print`}
            >
              {analysisSteps.map((step) => (
                <span key={step.id} className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>{step.label}</span>
                </span>
              ))}
            </div>
          )}
        </section>
      )}

      {/* DESIGNED ERROR STATE */}
      {analysisError && (
        <div
          role="alert"
          className="rounded-2xl bg-[#FFF1EE] border border-[#E43D12]/40 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#C5320D] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-[#C5320D]">Could not complete live check</p>
              <p className="text-xs sm:text-sm text-[#1E1916] mt-0.5">{analysisError}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {activeMeds.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => runFullAnalysis()}
                  className="min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-xl bg-[#E43D12] hover:bg-[#C5320D] text-white cursor-pointer whitespace-nowrap"
                >
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => runFullAnalysis({ forceOffline: true })}
                  className="min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#D6D0C2] bg-white hover:bg-[#F7F5EE] text-[#1E1916] cursor-pointer whitespace-nowrap"
                >
                  Run Offline
                </button>
              </>
            )}
            <button
              type="button"
              onClick={clearAnalysisError}
              aria-label="Dismiss error"
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-[#695D54] hover:text-[#1E1916] hover:bg-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 3. MEDICINE CAPSULE BAR & PHOTO SCANNER DRAWER */}
      <section
        aria-label="Medicines in this check"
        className="rounded-3xl bg-[#F7F5EE] border border-[#D6D0C2] p-5 sm:p-7 space-y-5 no-print"
      >
        {/* Top Row: Two-Tone Split Capsule Tray for Active Medicines */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-baseline gap-3">
            <h2 className="font-editorial text-lg sm:text-xl font-bold text-[#1E1916]">
              Your Medicines
            </h2>
            <span className="text-xs font-mono tabular-nums text-[#695D54]">
              {activeMeds.length} listed
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPhotoScanner((v) => !v)}
              aria-expanded={showPhotoScanner}
              className={`min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-xl border inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A12C52] ${
                showPhotoScanner
                  ? 'bg-[#A12C52] text-white border-[#A12C52]'
                  : 'bg-white text-[#1E1916] border-[#D6D0C2] hover:border-[#A12C52] hover:text-[#892243]'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              {showPhotoScanner ? 'Hide Bottle Scanner' : 'Scan Pill Photo'}
              {detections.length > 0 && (
                <span className="font-mono tabular-nums opacity-85">({detections.length})</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowOptions((v) => !v)}
              aria-expanded={showOptions}
              className={`min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-xl border inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E43D12] ${
                showOptions
                  ? 'bg-[#EBE9E1] text-[#1E1916] border-[#695D54]'
                  : 'bg-white text-[#695D54] border-[#D6D0C2] hover:text-[#1E1916]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Timing, Myth &amp; Language
              {showOptions ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Active Medicines rendered as tactile Two-Tone Split Capsules (Home motif) */}
        {activeMeds.length > 0 && (
          <ul className="flex flex-wrap gap-2.5" aria-label="Added medicines">
            {activeMeds.map((med) => (
              <li
                key={med.id}
                className="inline-flex items-stretch rounded-full border border-[#D6D0C2] overflow-hidden bg-white shadow-2xs max-w-full"
              >
                <span className="px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#1E1916] truncate max-w-[180px] sm:max-w-[240px]">
                  {med.name}
                </span>
                <span className="px-2.5 py-2 bg-[#FFF0F4] border-l border-[#F3C6D3] font-mono text-xs tabular-nums text-[#892243] inline-flex items-center">
                  {med.doseMg} mg
                </span>
                <button
                  type="button"
                  onClick={() => handleRemoveDrug(med.id)}
                  aria-label={`Remove ${med.name} from review`}
                  className="min-w-[36px] min-h-[36px] px-2 bg-[#FFF0F4] hover:bg-[#E43D12] text-[#892243] hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#E43D12]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {/* Single-Row Add Medicine Input + Quick-Add */}
        <form onSubmit={handleAddDrug} className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="flex-1 min-w-0">
              <label htmlFor="add-drug-name" className="sr-only">
                Medicine name
              </label>
              <DrugAutocompleteInput
                id="add-drug-name"
                value={newDrugName}
                onChange={setNewDrugName}
                excludeNames={activeMeds.map((m) => m.name)}
                clearOnSelect
                actionLabel="+ Add"
                onSelectSuggestion={(item) => {
                  const dose = item.standardDoseMg > 0 ? item.standardDoseMg : Math.max(0.05, Number(newDrugDose) || 10);
                  const parsedHours = newDrugTimes
                    .split(',')
                    .map((s) => Number(s.trim()))
                    .filter((n) => !Number.isNaN(n) && n >= 0 && n <= 23);
                  addMedDirectly(
                    item.displayName,
                    dose,
                    parsedHours.length > 0 ? parsedHours : [8],
                    newDrugPurpose.trim() || undefined
                  );
                  if (item.standardDoseMg > 0) {
                    setNewDrugDose(String(item.standardDoseMg));
                  }
                }}
                onAddCustom={(rawName) => {
                  const dose = Math.max(0.05, Number(newDrugDose) || 10);
                  addMedDirectly(rawName, dose, [8], newDrugPurpose.trim() || undefined);
                }}
                showSearchIcon
                placeholder="Type a medicine or brand name…"
                inputClassName="w-full h-11 pl-10 pr-4 text-sm bg-white border border-[#D6D0C2] rounded-xl text-[#1E1916] placeholder:text-[#8E8176] focus:outline-none focus:border-[#E43D12] focus:ring-2 focus:ring-[#E43D12]/15"
              />
            </div>

            <div className="flex gap-2.5">
              <div className="w-28 shrink-0">
                <label htmlFor="add-drug-dose" className="sr-only">
                  Dose in mg (optional)
                </label>
                <div className="relative">
                  <input
                    id="add-drug-dose"
                    type="number"
                    step="any"
                    min={0.01}
                    value={newDrugDose}
                    onChange={(e) => setNewDrugDose(e.target.value)}
                    placeholder="Dose"
                    className="w-full min-h-[44px] h-11 pl-3 pr-9 text-sm font-mono tabular-nums bg-white border border-[#D6D0C2] rounded-xl text-[#1E1916] placeholder:text-[#695D54] focus:outline-none focus:border-[#A82705]"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-[#574C44]"
                  >
                    mg
                  </span>
                </div>
              </div>

              <button
                type="submit"
                className="flex-1 sm:flex-none min-h-[44px] h-11 px-4 text-sm font-semibold rounded-xl bg-[#892243] hover:bg-[#701936] text-white inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <span className="text-xs font-medium text-[#574C44]">Quick add:</span>
            {QUICK_ADD_PILLS.map((pill) => (
              <button
                key={pill.name}
                type="button"
                onClick={() => addMedDirectly(pill.name, pill.doseMg)}
                className="min-h-[44px] px-3 py-1.5 text-xs font-semibold rounded-xl bg-white border border-[#D6D0C2] text-[#1E1916] hover:border-[#892243] hover:text-[#892243] transition-colors cursor-pointer whitespace-nowrap"
              >
                + {pill.name}
              </button>
            ))}
          </div>

          {/* Expandable Timing, Myth & Language Options */}
          {showOptions && (
            <div className="pt-4 mt-2 border-t border-[#E1DDD2] grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-3">
                <label htmlFor="add-drug-hours" className="block text-xs font-medium text-[#1E1916] mb-1">
                  Hours taken (e.g. 8, 20)
                </label>
                <input
                  id="add-drug-hours"
                  type="text"
                  value={newDrugTimes}
                  onChange={(e) => setNewDrugTimes(e.target.value)}
                  className="w-full h-10 px-3 text-xs font-mono bg-white border border-[#D6D0C2] rounded-xl text-[#1E1916] focus:outline-none focus:border-[#E43D12]"
                />
              </div>

              <div className="md:col-span-3">
                <label htmlFor="add-drug-purpose" className="block text-xs font-medium text-[#1E1916] mb-1">
                  Taken for (optional)
                </label>
                <input
                  id="add-drug-purpose"
                  type="text"
                  value={newDrugPurpose}
                  onChange={(e) => setNewDrugPurpose(e.target.value)}
                  placeholder="e.g., Pain or blood pressure"
                  className="w-full h-10 px-3 text-xs bg-white border border-[#D6D0C2] rounded-xl text-[#1E1916] focus:outline-none focus:border-[#E43D12]"
                />
              </div>

              <div className="md:col-span-3">
                <label htmlFor="tribunal-language" className="block text-xs font-medium text-[#1E1916] mb-1">
                  Summary &amp; voice language
                </label>
                <select
                  id="tribunal-language"
                  value={patientProfile.language}
                  onChange={(e) =>
                    setPatientProfile((p) => ({
                      ...p,
                      language: e.target.value as SupportedLanguage,
                    }))
                  }
                  className="w-full h-10 px-3 text-xs font-medium bg-white border border-[#D6D0C2] rounded-xl text-[#1E1916] focus:outline-none focus:border-[#E43D12]"
                >
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-12">
                <label htmlFor="suspected-myth-input" className="block text-xs font-medium text-[#1E1916] mb-1">
                  Heard a tip or myth? Paste it here to verify (optional)
                </label>
                <textarea
                  id="suspected-myth-input"
                  rows={2}
                  value={suspectedMyth}
                  onChange={(e) => setSuspectedMyth(e.target.value)}
                  placeholder="e.g., “My neighbor said herbal pills don’t mix badly with blood thinners.”"
                  className="w-full p-3 text-xs sm:text-sm bg-white border border-[#D6D0C2] rounded-xl text-[#1E1916] focus:outline-none focus:border-[#E43D12]"
                />
              </div>
            </div>
          )}
        </form>

        {/* Expandable Spatial Photo X-Ray Scanner */}
        {showPhotoScanner && (
          <div className="pt-4 border-t border-[#E1DDD2]">
            <SpatialXRayViewport
              imageUrl={activeImageUrl}
              detections={detections}
              interactionArcs={interactionArcs}
              isScanning={isScanningImage}
              onUploadAndScan={async (base64, mimeType, previewUrl) => {
                await scanImageBase64(base64, mimeType, previewUrl);
              }}
              onRescanCurrentImage={handleRescanCurrentImage}
            />
          </div>
        )}
      </section>

      {/* 4. TABBED CLINICAL WORKBENCH (Alerts, Matrix, Schedule, Food, Burden & Swaps, FDA Sources, Accuracy Test) */}
      <ClinicalIntelligencePanel
        medications={activeMeds}
        patient={patientProfile}
        lastAnalysis={lastAnalysis}
        activeFlags={activeFlags}
        isAnalyzing={isAnalyzing}
        onRunFullAnalysis={() => runFullAnalysis()}
        onSwapMedication={handleSwapMedication}
        onApplySchedule={handleApplyOptimizedSchedule}
        onInspectInBody={handleInspectInBody}
        onOpenDoctorReport={() => setShowDoctorReport(true)}
        onPlayVoice={handlePlaySpokenGuidance}
        isGeneratingAudio={isGeneratingAudio}
        audioError={audioError}
        onCopyScript={handleCopyCounterScript}
        copiedScript={copiedScript}
      />

      {/* 5. TRANSPARENT MEDICAL DISCLAIMER & DATA PRIVACY DISCLOSURE */}
      <aside
        aria-label="Medical disclaimer and privacy notice"
        className="pt-4 border-t border-[#D6D0C2] grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-[#695D54] leading-relaxed no-print"
      >
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-[#A12C52] shrink-0 mt-0.5" />
          <p>
            <strong className="text-[#1E1916]">Medical Disclaimer:</strong> Educational safety
            check only — not medical advice. Talk to your doctor or pharmacist before changing doses.
          </p>
        </div>
        <div className="flex items-start gap-2.5">
          <Lock className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />
          <p>
            <strong className="text-[#1E1916]">Privacy-First Local &amp; Verified Checks:</strong>{' '}
            Your profile stays on this device (with 1-click JSON backup). Safety checks and OCR run
            locally first; online checks query public US FDA &amp; NIH labels without sending your
            personal name.
          </p>
        </div>
      </aside>
      </div>

      {/* ONE-PAGE DOCTOR / PHARMACIST REPORT MODAL */}
      <DoctorReportModal
        isOpen={showDoctorReport}
        onClose={() => setShowDoctorReport(false)}
        patient={patientProfile}
        medications={activeMeds}
        verdict={activeVerdict}
        flags={activeFlags}
        suiteReport={suiteReport}
        lastAnalysis={lastAnalysis}
      />
    </div>
  );
}
