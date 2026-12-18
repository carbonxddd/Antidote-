import React, { Component, Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Info,
  Maximize2,
  Moon,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  ZoomIn,
} from 'lucide-react';
import { lookupCuratedDrug, normalizeDrugName } from '../clinical/drugDatabase';
import { simulateRegimenPK } from '../clinical/pkEngine';
import { runDeterministicSafetyAudit } from '../clinical/safetyEngine';
import type { DrugPKProfile, LiverStatus, OrganId } from '../clinical/types';
import { useClinical } from '../context/ClinicalContext';

const BodyAtlas3D = lazy(() =>
  import('../components/anatomy3d/BodyAtlas3D').then((m) => ({ default: m.BodyAtlas3D }))
);

// High-contrast accessible palette on light porcelain surface (all >= 4.5:1 against white)
const DRUG_LINE_COLORS = ['#892243', '#C9320C', '#0B6E66', '#9A5B04', '#4338CA', '#1D4ED8'];

const ORGAN_ORDER: OrganId[] = ['brain', 'heart', 'lungs', 'stomach', 'liver', 'kidneys', 'blood'];

const QUICK_SIM_COMBOS = [
  {
    id: 'sim-bleed',
    label: 'Warfarin + Ibuprofen',
    hint: 'Stomach & Blood clash',
    meds: [
      { name: 'Warfarin', doseMg: 5, scheduleHours: [8] },
      { name: 'Ibuprofen', doseMg: 400, scheduleHours: [8, 20] },
    ],
  },
  {
    id: 'sim-kidney',
    label: 'Lisinopril + Ibuprofen',
    hint: 'Kidney filtration load',
    meds: [
      { name: 'Lisinopril', doseMg: 10, scheduleHours: [8] },
      { name: 'Ibuprofen', doseMg: 400, scheduleHours: [14] },
    ],
  },
  {
    id: 'sim-metformin',
    label: 'Metformin 500mg',
    hint: 'Liver & Kidney curve',
    meds: [{ name: 'Metformin', doseMg: 500, scheduleHours: [8, 20] }],
  },
  {
    id: 'sim-qt',
    label: 'Amiodarone + Azithromycin',
    hint: 'Heart rhythm overlap',
    meds: [
      { name: 'Amiodarone', doseMg: 200, scheduleHours: [8] },
      { name: 'Azithromycin', doseMg: 500, scheduleHours: [8] },
    ],
  },
];

const ORGAN_TITLES: Record<OrganId, string> = {
  brain: 'Brain',
  heart: 'Heart',
  lungs: 'Lungs',
  stomach: 'Stomach',
  liver: 'Liver',
  kidneys: 'Kidneys',
  blood: 'Bloodstream',
};

const ORGAN_PLAIN_NOTE: Record<OrganId, string> = {
  brain: 'Controls mood, sleep, alertness, and pain signals.',
  heart: 'Pumps blood and keeps your heartbeat steady.',
  lungs: 'Brings in oxygen and keeps airways open.',
  stomach: 'Breaks down pills and protects your stomach lining.',
  liver: 'Processes most medicines before they leave your body.',
  kidneys: 'Filters medicines and waste out of your blood.',
  blood: 'Carries medicine to every organ and controls clotting.',
};

const TIME_PRESETS = [
  { label: 'Morning', hour: 8, icon: Sunrise },
  { label: 'Peak', hour: 14, icon: Sun },
  { label: 'Evening', hour: 20, icon: Sunset },
  { label: 'Night', hour: 23, icon: Moon },
];

const LIVER_BTNS: { value: LiverStatus; label: string }[] = [
  { value: 'normal', label: 'Healthy' },
  { value: 'mild', label: 'Slow' },
  { value: 'moderate_severe', label: 'Weak' },
];

function isValidOrganId(value: string | null): value is OrganId {
  return Boolean(value && (ORGAN_ORDER as string[]).includes(value));
}

function formatClock(hour: number): string {
  const whole = Math.floor(hour);
  const mins = hour % 1 === 0.5 ? '30' : '00';
  return `${String(whole).padStart(2, '0')}:${mins}`;
}

interface DayNightTheme {
  phase: string;
  barClass: string;
  isLight: boolean;
  Icon: typeof Sun;
}

function getDayNightTheme(hour: number): DayNightTheme {
  if (hour >= 5 && hour < 9) {
    return {
      phase: 'Dawn',
      barClass:
        'bg-gradient-to-r from-[#731C3A] via-[#9E2B50] to-[#C25449] text-white border border-[#892243]/30',
      isLight: false,
      Icon: Sunrise,
    };
  }
  if (hour >= 9 && hour < 17) {
    return {
      phase: 'Daylight',
      barClass:
        'bg-gradient-to-r from-[#F7F2EA] via-[#F7E8E4] to-[#F2DAE0] text-[#1E1916] border border-[#D6D0C2]',
      isLight: true,
      Icon: Sun,
    };
  }
  if (hour >= 17 && hour < 21.5) {
    return {
      phase: 'Sunset',
      barClass:
        'bg-gradient-to-r from-[#892243] via-[#A12C52] to-[#C4462A] text-white border border-[#892243]/30',
      isLight: false,
      Icon: Sunset,
    };
  }
  return {
    phase: 'Night',
    barClass:
      'bg-gradient-to-r from-[#2E1328] via-[#4C1A38] to-[#6E2147] text-white border border-[#6E2147]/40',
    isLight: false,
    Icon: Moon,
  };
}

class AtlasErrorBoundary extends Component<
  { children: React.ReactNode; fallback: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

export function SimulatorPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { activeMeds, setActiveMeds, patientProfile, lastAnalysis } = useClinical();

  const deepLinkOrganParam = searchParams.get('organ');
  const deepLinkOrgan = isValidOrganId(deepLinkOrganParam) ? deepLinkOrganParam : null;
  const deepLinkZoom = searchParams.get('zoom') === '1';
  const deepLinkPeak = searchParams.get('peak') === '1';
  const deepLinkWarningTitle = searchParams.get('title');
  const appliedDeepLinkKeyRef = useRef<string | null>(null);

  const [currentHour, setCurrentHour] = useState<number>(14);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<number>(1);
  const [selectedOrgan, setSelectedOrgan] = useState<OrganId>(deepLinkOrgan ?? 'stomach');
  const [zoomedOrgan, setZoomedOrgan] = useState<OrganId | null>(
    deepLinkOrgan && deepLinkZoom ? deepLinkOrgan : null
  );
  const [showWhatIf, setShowWhatIf] = useState<boolean>(false);
  const [showCurves, setShowCurves] = useState<boolean>(true);
  const [showLoadInfo, setShowLoadInfo] = useState<boolean>(false);
  const [hiddenDrugs, setHiddenDrugs] = useState<Record<string, boolean>>({});
  const [hoverHour, setHoverHour] = useState<number | null>(null);

  const [simEgfr, setSimEgfr] = useState<number>(patientProfile.egfr);
  const [simLiver, setSimLiver] = useState<LiverStatus>(patientProfile.liverStatus);

  useEffect(() => {
    setSimEgfr(patientProfile.egfr);
    setSimLiver(patientProfile.liverStatus);
  }, [patientProfile.egfr, patientProfile.liverStatus]);

  const resolvedPairs = useMemo(() => {
    const dynamicMap = new Map<string, DrugPKProfile>();
    for (const pk of lastAnalysis?.pkProfiles ?? []) {
      dynamicMap.set(pk.canonicalName, pk);
    }

    const pairs: Array<{ med: (typeof activeMeds)[number]; pk: DrugPKProfile }> = [];
    for (const med of activeMeds) {
      const norm = normalizeDrugName(med.name);
      const curated = lookupCuratedDrug(med.name);
      const dyn = dynamicMap.get(norm);
      if (curated) {
        pairs.push({ med, pk: curated });
      } else if (dyn) {
        pairs.push({ med, pk: dyn });
      }
    }
    return pairs;
  }, [activeMeds, lastAnalysis]);

  const unsimulatedMeds = useMemo(() => {
    const resolvedIds = new Set(resolvedPairs.map((p) => p.med.id));
    return activeMeds.filter((m) => !resolvedIds.has(m.id));
  }, [activeMeds, resolvedPairs]);

  const simPatient = useMemo(
    () => ({ ...patientProfile, egfr: simEgfr, liverStatus: simLiver }),
    [patientProfile, simEgfr, simLiver]
  );

  const detAudit = useMemo(
    () => runDeterministicSafetyAudit(activeMeds, simPatient),
    [activeMeds, simPatient]
  );

  const simOutput = useMemo(
    () => simulateRegimenPK(resolvedPairs, simPatient, detAudit.matchedInteractionPairs),
    [resolvedPairs, simPatient, detAudit.matchedInteractionPairs]
  );

  useEffect(() => {
    if (!deepLinkOrgan) return;
    const key = `${deepLinkOrgan}|${deepLinkZoom}|${deepLinkPeak}|${deepLinkWarningTitle ?? ''}`;
    if (appliedDeepLinkKeyRef.current === key) return;
    appliedDeepLinkKeyRef.current = key;

    setSelectedOrgan(deepLinkOrgan);
    if (deepLinkZoom) {
      setZoomedOrgan(deepLinkOrgan);
    }
    if (deepLinkPeak) {
      let bestHour: number | null = null;
      let bestScore = -1;
      for (const h of simOutput.hours) {
        const snap = simOutput.organStressByHour[h]?.[deepLinkOrgan];
        if (!snap) continue;
        const daytimeBonus = h >= 8 && h <= 22 ? 0.5 : 0;
        const score = snap.stressLoad * 2 + snap.therapeuticLoad + daytimeBonus;
        if (score > bestScore) {
          bestScore = score;
          bestHour = h;
        }
      }
      const targetHour =
        bestScore > 0 && bestHour !== null ? bestHour : simOutput.peakCollisionHour ?? 10;
      setIsPlaying(false);
      setCurrentHour(targetHour);
    }
  }, [deepLinkOrgan, deepLinkZoom, deepLinkPeak, deepLinkWarningTitle, simOutput]);

  useEffect(() => {
    if (deepLinkOrgan && deepLinkPeak) return;
    if (simOutput.peakCollisionHour !== null) {
      setCurrentHour(simOutput.peakCollisionHour);
    }
  }, [simOutput.peakCollisionHour, deepLinkOrgan, deepLinkPeak]);

  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setCurrentHour((h) => {
        const next = h + 0.5;
        return next > 24 ? 0 : next;
      });
    }, Math.round(450 / speed));
    return () => clearInterval(interval);
  }, [isPlaying, speed]);

  const snappedHour = Math.round(currentHour * 2) / 2;
  const dayNight = getDayNightTheme(snappedHour);
  const PhaseIcon = dayNight.Icon;

  const organSnapshot =
    simOutput.organStressByHour[snappedHour]?.[selectedOrgan] ?? {
      therapeuticLoad: 0,
      stressLoad: 0,
      activeDrugs: [],
    };

  const activeCollisions = useMemo(() => {
    const whole = Math.round(currentHour);
    return simOutput.collisions.filter((c) => Math.abs(c.hour - whole) <= 1);
  }, [simOutput.collisions, currentHour]);

  const selectedOrganCollisions = useMemo(
    () => activeCollisions.filter((c) => c.organ === selectedOrgan),
    [activeCollisions, selectedOrgan]
  );

  const collisionHours = useMemo(
    () => Array.from(new Set(simOutput.collisions.map((c) => c.hour))).sort((a, b) => a - b),
    [simOutput.collisions]
  );

  // Selecting an organ from either panel or 3D always syncs selection and smoothly auto-focuses the camera
  const handleSelectOrgan = (organ: OrganId, zoomIn = true) => {
    setSelectedOrgan(organ);
    if (zoomIn) {
      setZoomedOrgan(organ);
    }
  };

  const toggleDrugCurve = (canonicalName: string) => {
    setHiddenDrugs((prev) => ({ ...prev, [canonicalName]: !prev[canonicalName] }));
  };

  // SVG 24-hour PK chart geometry (light surface, generous margins for Y-axis title & direct end labels)
  const chartWidth = 980;
  const chartHeight = 250;
  const padLeft = 74;
  const padRight = 132;
  const padTop = 26;
  const padBottom = 42;
  const innerW = chartWidth - padLeft - padRight;
  const innerH = chartHeight - padTop - padBottom;
  const maxYRatio = 2.4;

  const xForHour = (h: number) => padLeft + (h / 24) * innerW;
  const yForRatio = (r: number) =>
    padTop + innerH - (Math.min(maxYRatio, Math.max(0, r)) / maxYRatio) * innerH;

  // Collision-avoided direct line labels at x = 24h
  const directEndLabels = useMemo(() => {
    const raw = resolvedPairs
      .map(({ pk }, idx) => {
        if (hiddenDrugs[pk.canonicalName]) return null;
        const pts = simOutput.seriesByDrug[pk.canonicalName] ?? [];
        const lastPt = pts[pts.length - 1];
        const ratio = lastPt?.concentrationRatio ?? 0;
        return {
          key: pk.canonicalName,
          label: pk.displayName,
          color: DRUG_LINE_COLORS[idx % DRUG_LINE_COLORS.length],
          rawY: yForRatio(ratio),
          y: yForRatio(ratio),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => a.rawY - b.rawY);

    const minGap = 16;
    for (let i = 1; i < raw.length; i++) {
      if (raw[i].y - raw[i - 1].y < minGap) {
        raw[i].y = raw[i - 1].y + minGap;
      }
    }
    const maxY = chartHeight - padBottom - 4;
    for (let i = raw.length - 1; i >= 0; i--) {
      if (raw[i].y > maxY) {
        raw[i].y = maxY;
      }
      if (i > 0 && raw[i].y - raw[i - 1].y < minGap) {
        raw[i - 1].y = Math.max(padTop + 10, raw[i].y - minGap);
      }
    }
    return raw;
  }, [resolvedPairs, hiddenDrugs, simOutput.seriesByDrug]);

  const handleChartPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * chartWidth;
    const clampedX = Math.max(padLeft, Math.min(padLeft + innerW, svgX));
    const hourRaw = ((clampedX - padLeft) / innerW) * 24;
    setHoverHour(Math.round(hourRaw * 2) / 2);
  };

  const handleChartClick = () => {
    if (hoverHour !== null) {
      setIsPlaying(false);
      setCurrentHour(hoverHour);
    }
  };

  const inspectHour = hoverHour ?? snappedHour;
  const hoverReadouts = useMemo(() => {
    return resolvedPairs
      .map(({ pk }, idx) => {
        if (hiddenDrugs[pk.canonicalName]) return null;
        const pts = simOutput.seriesByDrug[pk.canonicalName] ?? [];
        const pt = pts.find((p) => p.hour === inspectHour) ?? pts[0];
        return {
          key: pk.canonicalName,
          name: pk.displayName,
          color: DRUG_LINE_COLORS[idx % DRUG_LINE_COLORS.length],
          ratio: pt?.concentrationRatio ?? 0,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [resolvedPairs, hiddenDrugs, simOutput.seriesByDrug, inspectHour]);

  const whatIfChanged =
    simEgfr !== patientProfile.egfr || simLiver !== patientProfile.liverStatus;

  const atlasFallback = (
    <div className="flex flex-col w-full h-full min-h-[520px] rounded-3xl border border-[#D6D0C2] bg-[#16181E] text-[#F4F5F7] items-center justify-center p-6 text-center">
      <p className="font-editorial text-lg font-bold text-white">2D Organ Model Summary</p>
      <p className="text-xs text-[#C4CBD6] mt-1 max-w-sm">
        Select any organ on the left to inspect estimated medication activity and relative load.
      </p>
    </div>
  );

  return (
    <div className="min-h-[calc(100dvh-64px)] bg-[#EBE9E1] text-[#1E1916]">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-5">
        {/* 1. CLEAN EDITORIAL PAGE HEADER */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate('/scanner')}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#D6D0C2] bg-[#F7F5EE] hover:border-[#A12C52] text-[#1E1916] hover:text-[#892243] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Safety Lab
            </button>

            <div className="min-w-0">
              <h1 className="font-editorial text-2xl sm:text-3xl font-extrabold text-[#1E1916] tracking-tight leading-none">
                3D Body Atlas
              </h1>
              <p className="text-xs text-[#574C44] mt-1">
                {activeMeds.length > 0
                  ? `${activeMeds.length} medicine${activeMeds.length === 1 ? '' : 's'} active · Select an organ to focus and highlight it`
                  : 'Pick a sample pair on the left or click any organ'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 text-xs text-[#574C44]">
            <span className="font-mono tabular-nums font-semibold text-[#892243]">
              {formatClock(snappedHour)}
            </span>
            <span aria-hidden="true">·</span>
            <span>{dayNight.phase}</span>
            <span aria-hidden="true">·</span>
            <span>eGFR {simEgfr}</span>
          </div>
        </header>

        {/* Deep-Link Focus Banner */}
        {deepLinkOrgan && deepLinkWarningTitle && (
          <div
            data-testid="warning-deeplink-banner"
            className="px-4 sm:px-5 py-3 rounded-2xl bg-[#FFF0F4] border border-[#D6536D]/40 flex flex-wrap items-center justify-between gap-2.5"
          >
            <div className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="text-xs font-semibold text-[#892243]">
                Focused on {ORGAN_TITLES[deepLinkOrgan]} · Peak hour{' '}
                <strong className="font-mono tabular-nums">{formatClock(snappedHour)}</strong>
              </span>
              <span className="text-xs sm:text-sm font-bold text-[#1E1916]">
                {deepLinkWarningTitle}
              </span>
            </div>
            {zoomedOrgan && (
              <button
                type="button"
                onClick={() => setZoomedOrgan(null)}
                className="min-h-[36px] text-xs font-semibold text-[#892243] hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                Reset to full body
              </button>
            )}
          </div>
        )}

        {/* Unsimulated Medicines Notice */}
        {unsimulatedMeds.length > 0 && (
          <div className="px-4 sm:px-5 py-2.5 rounded-2xl bg-[#FFF9E6] border border-[#D97706]/40 text-xs text-[#7C4D00] flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Not plotted yet:</strong> {unsimulatedMeds.map((m) => m.name).join(', ')}. Run
              a Full Check in Safety Lab to fetch their pharmacokinetic curve.
            </span>
            <button
              type="button"
              onClick={() => navigate('/scanner')}
              className="underline font-semibold cursor-pointer whitespace-nowrap min-h-[36px]"
            >
              Open Safety Lab
            </button>
          </div>
        )}

        {/* 2. MAIN TWO-COLUMN WORKSPACE: INSPECTOR ON LEFT, ENLARGED 3D BODY ON RIGHT */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <aside
            id="organ-details-drawer"
            data-testid="organ-details-drawer"
            aria-label="Organ inspector and simulation controls"
            className="lg:col-span-5 order-2 lg:order-1 bg-[#F7F5EE] border border-[#D6D0C2] rounded-3xl flex flex-col overflow-hidden"
          >
            {/* Panel Block A: Active Regimen or Quick Sample Pairs */}
            <div className="px-5 py-4 border-b border-[#E1DDD2] bg-[#FAF8F4]">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <h2 className="text-xs font-bold text-[#892243]">
                  {activeMeds.length > 0 ? 'Active Medicines' : 'Load a Sample Pair'}
                </h2>
                {activeMeds.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => navigate('/scanner')}
                    className="min-h-[36px] text-xs font-semibold text-[#892243] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    Edit in Safety Lab
                  </button>
                ) : (
                  <span className="text-xs text-[#574C44] inline-flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-[#892243]" aria-hidden="true" />
                    Sample Data
                  </span>
                )}
              </div>

              {activeMeds.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {resolvedPairs.map(({ med, pk }, idx) => (
                    <span
                      key={med.id}
                      className="inline-flex items-center gap-1.5 pl-2.5 pr-3 py-1.5 rounded-full bg-white border border-[#D6D0C2] text-xs font-medium text-[#1E1916]"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: DRUG_LINE_COLORS[idx % DRUG_LINE_COLORS.length] }}
                        aria-hidden="true"
                      />
                      <span className="max-w-[130px] truncate">{pk.displayName}</span>
                      <span className="font-mono text-[11px] text-[#574C44] tabular-nums">
                        {med.doseMg}mg
                      </span>
                    </span>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {QUICK_SIM_COMBOS.map((combo) => (
                    <button
                      key={combo.id}
                      type="button"
                      onClick={() =>
                        setActiveMeds(
                          combo.meds.map((m, i) => ({
                            id: `${combo.id}-${i}-${Date.now()}`,
                            name: m.name,
                            doseMg: m.doseMg,
                            scheduleHours: m.scheduleHours,
                          }))
                        )
                      }
                      className="min-h-[48px] text-left px-3 py-2 rounded-xl bg-white hover:bg-[#FFF0F4] border border-[#D6D0C2] hover:border-[#892243]/60 transition-colors cursor-pointer"
                    >
                      <p className="text-xs font-bold text-[#1E1916] truncate">{combo.label}</p>
                      <p className="text-[11px] text-[#574C44] truncate mt-0.5">{combo.hint}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Panel Block B: 7-Organ Selector Grid (auto-focuses camera on click) */}
            <div className="px-5 py-4 border-b border-[#E1DDD2]">
              <div className="flex items-baseline justify-between gap-2 mb-2.5">
                <h2 className="text-xs font-bold text-[#1E1916]">Select an Organ</h2>
                <span className="text-[11px] text-[#574C44]">
                  Relative load at {formatClock(snappedHour)}
                </span>
              </div>
              <div
                className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-3 gap-1.5"
                role="tablist"
                aria-label="Choose organ"
              >
                {ORGAN_ORDER.map((organ) => {
                  const snap = simOutput.organStressByHour[snappedHour]?.[organ] ?? {
                    therapeuticLoad: 0,
                    stressLoad: 0,
                    activeDrugs: [],
                  };
                  const isSelected = selectedOrgan === organ;
                  const highLoad =
                    snap.stressLoad >= 60 || activeCollisions.some((c) => c.organ === organ);
                  const displayPct = snap.stressLoad > 0 ? snap.stressLoad : snap.therapeuticLoad;

                  return (
                    <button
                      key={organ}
                      type="button"
                      role="tab"
                      data-testid={`organ-tab-${organ}`}
                      aria-selected={isSelected}
                      onClick={() => handleSelectOrgan(organ, true)}
                      className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#892243] text-white'
                          : highLoad
                          ? 'bg-[#FFF1EE] text-[#A82705] border border-[#E43D12]/40 hover:border-[#E43D12]'
                          : 'bg-white text-[#1E1916] border border-[#D6D0C2] hover:border-[#892243]/60'
                      }`}
                    >
                      <span className="truncate">{ORGAN_TITLES[organ]}</span>
                      <span
                        className={`font-mono tabular-nums text-[11px] shrink-0 ${
                          isSelected
                            ? 'text-[#FFE08A]'
                            : highLoad
                            ? 'text-[#A82705]'
                            : 'text-[#574C44]'
                        }`}
                      >
                        {displayPct}%
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Panel Block C: Selected Organ Details & Live Meters */}
            <div className="px-5 py-4 flex-1 flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-editorial text-2xl font-extrabold text-[#1E1916] tracking-tight leading-tight">
                    {ORGAN_TITLES[selectedOrgan]}
                  </h2>
                  <p className="text-xs text-[#574C44] mt-1 leading-relaxed">
                    {ORGAN_PLAIN_NOTE[selectedOrgan]}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    zoomedOrgan === selectedOrgan
                      ? setZoomedOrgan(null)
                      : setZoomedOrgan(selectedOrgan)
                  }
                  className={`min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-xl border inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    zoomedOrgan === selectedOrgan
                      ? 'bg-[#C8300B] border-[#C8300B] text-white hover:bg-[#A82705]'
                      : 'bg-white border-[#D6D0C2] text-[#892243] hover:bg-[#FFF0F4] hover:border-[#892243]/60'
                  }`}
                >
                  {zoomedOrgan === selectedOrgan ? (
                    <>
                      <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Full Body
                    </>
                  ) : (
                    <>
                      <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                      Focus Organ
                    </>
                  )}
                </button>
              </div>

              {/* Dual Progress Meters — Relative load with info popover */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-3 pb-4 border-b border-[#E1DDD2]">
                <div>
                  <div className="flex items-baseline justify-between text-xs mb-1.5">
                    <span className="font-semibold text-[#1E1916]">Medicine effect</span>
                    <span className="font-mono font-bold tabular-nums text-[#0B6E66]">
                      {organSnapshot.therapeuticLoad}%
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#E1DDD2] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0B6E66] transition-all duration-200 motion-reduce:transition-none"
                      style={{ width: `${Math.min(100, organSnapshot.therapeuticLoad)}%` }}
                    />
                  </div>
                </div>

                <div className="relative">
                  <div className="flex items-center justify-between text-xs mb-1.5 gap-1">
                    <span className="inline-flex items-center gap-1 font-semibold text-[#1E1916]">
                      Relative load
                      <button
                        type="button"
                        data-testid="relative-load-info-btn"
                        onClick={() => setShowLoadInfo((v) => !v)}
                        aria-expanded={showLoadInfo}
                        aria-label="What does Relative load mean?"
                        className="inline-flex items-center justify-center w-5 h-5 rounded-full text-[#892243] hover:bg-[#FFF0F4] cursor-pointer"
                      >
                        <Info className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </span>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        organSnapshot.stressLoad >= 65
                          ? 'text-[#A82705]'
                          : organSnapshot.stressLoad >= 35
                          ? 'text-[#8F5300]'
                          : 'text-[#1E1916]'
                      }`}
                    >
                      {organSnapshot.stressLoad}%
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#E1DDD2] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-200 motion-reduce:transition-none"
                      style={{
                        width: `${Math.min(100, organSnapshot.stressLoad)}%`,
                        backgroundColor:
                          organSnapshot.stressLoad >= 65
                            ? '#D9360D'
                            : organSnapshot.stressLoad >= 35
                            ? '#D97706'
                            : '#574C44',
                      }}
                    />
                  </div>

                  {showLoadInfo && (
                    <div
                      role="note"
                      data-testid="relative-load-popover"
                      className="mt-2 p-3 rounded-xl bg-white border border-[#D6D0C2] shadow-md text-[11px] leading-relaxed text-[#3D342E]"
                    >
                      <strong className="text-[#1E1916]">Model estimate, not a lab test:</strong>{' '}
                      Relative load (0–100%) compares how much extra processing or interaction overlap
                      your medicines place on this organ in our 1-compartment pharmacokinetic model.
                    </div>
                  )}
                </div>
              </div>

              {/* Active Drug Clash Callout */}
              {selectedOrganCollisions.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-[#FFF1EE] border border-[#E43D12]/40 text-xs text-[#8D2004]">
                  <p className="font-bold flex items-center gap-1.5 text-[#A82705]">
                    <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    Drug Clash Happening Here
                  </p>
                  {Array.from(
                    new Map(selectedOrganCollisions.map((col) => [col.title, col])).values()
                  ).map((col, idx) => (
                    <p key={idx} className="mt-1.5 leading-relaxed">
                      <strong>{col.title}:</strong> {col.mechanism}
                    </p>
                  ))}
                </div>
              )}

              {/* Per-Drug Activity Breakdown */}
              <div className="flex-1">
                {organSnapshot.activeDrugs.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#574C44]">
                      Active in {ORGAN_TITLES[selectedOrgan].toLowerCase()} at {formatClock(snappedHour)}
                    </p>
                    <div className="divide-y divide-[#E1DDD2] border-y border-[#E1DDD2]">
                      {organSnapshot.activeDrugs.map((item, idx) => (
                        <div key={`${item.drug}-${idx}`} className="py-2.5">
                          <div className="flex items-baseline justify-between gap-2">
                            <p className="text-sm font-bold text-[#1E1916]">{item.drug}</p>
                            <span
                              className={`font-mono text-xs font-bold tabular-nums ${
                                item.direction === 'stress'
                                  ? 'text-[#A82705]'
                                  : item.direction === 'inhibitory'
                                  ? 'text-[#8F5300]'
                                  : 'text-[#0B6E66]'
                              }`}
                            >
                              {item.intensity}%
                            </span>
                          </div>
                          <p className="text-xs text-[#574C44] mt-0.5 leading-relaxed">
                            {item.action}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#574C44] leading-relaxed">
                    No medicine active here at {formatClock(snappedHour)}. Scrub the timeline or pick
                    another organ.
                  </p>
                )}
              </div>
            </div>

            {/* Panel Block D: "What If?" Kidney & Liver Controls */}
            <div className="px-5 py-3.5 border-t border-[#E1DDD2] bg-[#FAF8F4]">
              <button
                type="button"
                aria-expanded={showWhatIf}
                onClick={() => setShowWhatIf((v) => !v)}
                className="w-full min-h-[44px] flex items-center justify-between gap-2 text-xs font-bold text-[#892243] cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                  “What If?” Kidney &amp; Liver Sliders
                  {whatIfChanged && (
                    <span className="font-mono text-[10px] text-[#A82705]">· Modified</span>
                  )}
                </span>
                {showWhatIf ? (
                  <ChevronUp className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4" aria-hidden="true" />
                )}
              </button>

              {showWhatIf && (
                <div className="mt-3 pt-3 border-t border-[#E1DDD2] space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] text-[#574C44]">
                      Adjust kidney or liver strength to see drug buildup change.
                    </p>
                    {whatIfChanged && (
                      <button
                        type="button"
                        onClick={() => {
                          setSimEgfr(patientProfile.egfr);
                          setSimLiver(patientProfile.liverStatus);
                        }}
                        className="min-h-[36px] text-[11px] font-semibold text-[#892243] hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <RotateCcw className="w-3 h-3" aria-hidden="true" />
                        Reset
                      </button>
                    )}
                  </div>

                  <div>
                    <div className="flex items-baseline justify-between text-xs">
                      <label htmlFor="sim-egfr-slider" className="font-semibold text-[#1E1916]">
                        Kidney Strength (eGFR)
                      </label>
                      <span className="font-mono font-bold tabular-nums text-[#A82705]">
                        {simEgfr}
                      </span>
                    </div>
                    <input
                      id="sim-egfr-slider"
                      type="range"
                      min={10}
                      max={120}
                      value={simEgfr}
                      onChange={(e) => setSimEgfr(Number(e.target.value))}
                      className="w-full mt-1.5 accent-[#E43D12] cursor-pointer"
                    />
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-[#1E1916] mb-1.5">Liver Speed</p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {LIVER_BTNS.map((b) => (
                        <button
                          key={b.value}
                          type="button"
                          aria-pressed={simLiver === b.value}
                          onClick={() => setSimLiver(b.value)}
                          className={`min-h-[44px] py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                            simLiver === b.value
                              ? 'bg-[#892243] border-[#892243] text-white'
                              : 'bg-white border-[#D6D0C2] text-[#1E1916] hover:bg-[#EBE9E1]'
                          }`}
                        >
                          {b.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </aside>

          {/* RIGHT COLUMN: Lazy-loaded 3D Anatomical Body Showcase */}
          <div className="lg:col-span-7 order-1 lg:order-2 flex flex-col min-h-[540px] lg:min-h-[700px]">
            <AtlasErrorBoundary fallback={atlasFallback}>
              <Suspense
                fallback={
                  <div className="flex-1 min-h-[540px] rounded-3xl border border-[#D6D0C2] bg-[#16181E] flex flex-col items-center justify-center p-6 text-center text-white">
                    <p className="font-editorial text-lg font-semibold">Loading 3D Body Atlas…</p>
                    <p className="text-xs text-[#C4CBD6] mt-1">
                      Preparing interactive anatomical meshes offline
                    </p>
                  </div>
                }
              >
                <BodyAtlas3D
                  fullStage
                  currentHour={currentHour}
                  simOutput={simOutput}
                  selectedOrgan={selectedOrgan}
                  zoomedOrgan={zoomedOrgan}
                  onSelectOrgan={handleSelectOrgan}
                  onResetZoom={() => setZoomedOrgan(null)}
                  activeCollisions={activeCollisions}
                />
              </Suspense>
            </AtlasErrorBoundary>
          </div>
        </div>

        {/* 3. BOTTOM FULL-WIDTH TIMELINE & LIGHT-SURFACE 24-HOUR PK CHART */}
        <div className="space-y-4">
          <section
            data-testid="day-night-timeline"
            aria-label="24-hour day to night medication timeline"
            className={`rounded-3xl px-5 py-4 transition-colors duration-300 motion-reduce:transition-none ${dayNight.barClass}`}
          >
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#C8300B] hover:bg-[#A82705] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" aria-hidden="true" /> : <Play className="w-3.5 h-3.5" aria-hidden="true" />}
                  <span>{isPlaying ? 'Pause' : 'Play 24h'}</span>
                </button>

                <div
                  className={`flex items-center rounded-xl p-0.5 border ${
                    dayNight.isLight
                      ? 'bg-white/85 border-[#D6D0C2]'
                      : 'bg-black/20 border-white/15'
                  }`}
                >
                  {[0.5, 1, 2].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSpeed(s)}
                      className={`min-h-[36px] px-2.5 text-[11px] font-mono rounded-lg cursor-pointer ${
                        speed === s
                          ? dayNight.isLight
                            ? 'bg-[#892243] text-white font-bold'
                            : 'bg-white text-[#892243] font-bold'
                          : dayNight.isLight
                          ? 'text-[#574C44] hover:text-[#1E1916]'
                          : 'text-white/85 hover:text-white'
                      }`}
                    >
                      {s}×
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <PhaseIcon
                  className={`w-4 h-4 shrink-0 ${
                    dayNight.isLight ? 'text-[#892243]' : 'text-[#FFE08A]'
                  }`}
                  aria-hidden="true"
                />
                <label
                  htmlFor="pk-hour-scrubber"
                  className="font-mono text-sm font-bold tabular-nums whitespace-nowrap"
                >
                  {formatClock(snappedHour)}
                </label>
                <span
                  className={`text-xs font-medium hidden sm:inline ${
                    dayNight.isLight ? 'text-[#574C44]' : 'text-white/90'
                  }`}
                >
                  {dayNight.phase}
                </span>
              </div>

              <div className="flex-1 min-w-[200px] flex flex-col justify-center">
                <input
                  id="pk-hour-scrubber"
                  type="range"
                  min={0}
                  max={24}
                  step={0.5}
                  value={currentHour}
                  onChange={(e) => {
                    setIsPlaying(false);
                    setCurrentHour(Number(e.target.value));
                  }}
                  aria-label="Scrub time of day across 24 hours"
                  className={`w-full cursor-pointer ${
                    dayNight.isLight ? 'accent-[#892243]' : 'accent-[#FFE08A]'
                  }`}
                />
                {collisionHours.length > 0 && (
                  <div className="relative h-2 mt-0.5 mx-1.5" aria-hidden="true">
                    {collisionHours.map((h) => (
                      <span
                        key={h}
                        title={`Drug overlap near ${formatClock(h)}`}
                        style={{ left: `${(h / 24) * 100}%` }}
                        className="absolute top-0.5 w-1.5 h-1.5 -translate-x-1/2 rounded-full bg-[#FFE08A] ring-1 ring-[#892243] pointer-events-none"
                      />
                    ))}
                  </div>
                )}
                <div className="mt-0.5 flex items-center justify-between text-[10px] font-mono opacity-85 select-none">
                  <span>00:00</span>
                  <span className="hidden sm:inline">06:00</span>
                  <span>12:00</span>
                  <span className="hidden sm:inline">18:00</span>
                  <span>24:00</span>
                </div>
              </div>

              <div
                className={`hidden md:flex items-center gap-1 rounded-xl p-1 border shrink-0 ${
                  dayNight.isLight
                    ? 'bg-white/85 border-[#D6D0C2]'
                    : 'bg-black/20 border-white/15'
                }`}
              >
                {TIME_PRESETS.map((tp) => {
                  const Icon = tp.icon;
                  const active = Math.abs(snappedHour - tp.hour) <= 0.5;
                  return (
                    <button
                      key={tp.label}
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setCurrentHour(tp.hour);
                      }}
                      className={`min-h-[36px] px-2.5 py-1 text-xs font-medium rounded-lg inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                        active
                          ? dayNight.isLight
                            ? 'bg-[#892243] text-white font-semibold'
                            : 'bg-[#FFE08A] text-[#59112A] font-semibold'
                          : dayNight.isLight
                          ? 'text-[#52463E] hover:text-[#1E1916]'
                          : 'text-white/85 hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                      {tp.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                data-testid="toggle-pk-curves-btn"
                aria-expanded={showCurves}
                onClick={() => setShowCurves((v) => !v)}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 border transition-colors ${
                  dayNight.isLight
                    ? 'bg-white/95 border-[#D6D0C2] text-[#892243] hover:bg-white'
                    : 'bg-white/15 border-white/30 text-white hover:bg-white/25'
                }`}
              >
                <Activity className="w-3.5 h-3.5" aria-hidden="true" />
                <span>24h Curves</span>
                {showCurves ? (
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          </section>

          {/* Estimated 24-Hour Drug Level Curves — Light Editorial Surface */}
          {showCurves && (
            <section
              data-testid="pk-curves-panel"
              className="rounded-3xl bg-white text-[#1E1916] px-5 sm:px-6 py-5 border border-[#D6D0C2] shadow-xs"
            >
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#E7E3D9]">
                  <div>
                    <h2 className="font-editorial text-lg sm:text-xl font-bold text-[#1E1916]">
                      Estimated Drug Levels Over 24 Hours
                    </h2>
                    <p className="text-xs text-[#574C44] mt-0.5">
                      Estimated from published half-lives (not measured blood levels). Hover or click
                      any hour to inspect.
                    </p>
                  </div>

                  {/* Interactive Legend Toggles */}
                  {resolvedPairs.length > 0 && (
                    <div
                      className="flex flex-wrap items-center gap-1.5"
                      role="group"
                      aria-label="Toggle medication curves"
                    >
                      {resolvedPairs.map(({ med, pk }, idx) => {
                        const color = DRUG_LINE_COLORS[idx % DRUG_LINE_COLORS.length];
                        const isHidden = Boolean(hiddenDrugs[pk.canonicalName]);
                        return (
                          <button
                            key={med.id}
                            type="button"
                            data-testid={`pk-legend-toggle-${pk.canonicalName}`}
                            aria-pressed={!isHidden}
                            onClick={() => toggleDrugCurve(pk.canonicalName)}
                            className={`min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                              isHidden
                                ? 'bg-[#F7F5EE] border-[#D6D0C2] text-[#7A6F67] line-through'
                                : 'bg-white border-[#D6D0C2] text-[#1E1916] hover:border-[#892243]'
                            }`}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: isHidden ? '#BDB5AA' : color }}
                              aria-hidden="true"
                            />
                            <span>{pk.displayName}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Live Hover / Cursor Readout Bar */}
                <div
                  data-testid="pk-hover-readout"
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#F7F5EE] border border-[#E7E3D9] text-xs"
                >
                  <span className="font-mono font-bold tabular-nums text-[#892243]">
                    {hoverHour !== null ? `Inspecting ${formatClock(hoverHour)}` : `Current time ${formatClock(snappedHour)}`}
                  </span>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    {hoverReadouts.length > 0 ? (
                      hoverReadouts.map((item) => (
                        <span key={item.key} className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: item.color }}
                            aria-hidden="true"
                          />
                          <span className="font-sans font-semibold text-[#1E1916]">{item.name}:</span>
                          <span className="text-[#3D342E] font-bold">{item.ratio.toFixed(2)}×</span>
                        </span>
                      ))
                    ) : (
                      <span className="text-[#574C44]">
                        {resolvedPairs.length === 0
                          ? 'Load a sample pair above to plot 24-hour curves.'
                          : 'All curves hidden — click a medicine chip above to show it.'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Light-Surface Responsive SVG Chart */}
                <div className="w-full overflow-x-auto">
                  <svg
                    viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                    className="w-full min-w-[640px] h-auto select-none cursor-crosshair"
                    role="img"
                    aria-label="Estimated 24-hour drug level graph relative to typical level"
                    onPointerMove={handleChartPointerMove}
                    onPointerLeave={() => setHoverHour(null)}
                    onClick={handleChartClick}
                  >
                    {/* Subtle elevated buildup top band (>1.4x) */}
                    <rect
                      x={padLeft}
                      y={padTop}
                      width={innerW}
                      height={yForRatio(1.4) - padTop}
                      fill="rgba(217, 119, 6, 0.08)"
                    />
                    <line
                      x1={padLeft}
                      y1={yForRatio(1.4)}
                      x2={padLeft + innerW}
                      y2={yForRatio(1.4)}
                      stroke="#B45309"
                      strokeWidth="1.25"
                      strokeDasharray="5 4"
                    />
                    <text
                      x={padLeft + innerW - 6}
                      y={padTop + 14}
                      textAnchor="end"
                      fill="#92400E"
                      fontSize="10.5"
                      fontWeight="600"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      Elevated buildup (&gt;1.4×)
                    </text>

                    {/* Typical level (1.0x) reference line */}
                    <line
                      x1={padLeft}
                      y1={yForRatio(1.0)}
                      x2={padLeft + innerW}
                      y2={yForRatio(1.0)}
                      stroke="#A89F94"
                      strokeWidth="1"
                      strokeDasharray="3 3"
                    />

                    {/* Axes frame */}
                    <line
                      x1={padLeft}
                      y1={padTop}
                      x2={padLeft}
                      y2={chartHeight - padBottom}
                      stroke="#C4BCB0"
                      strokeWidth="1"
                    />
                    <line
                      x1={padLeft}
                      y1={chartHeight - padBottom}
                      x2={padLeft + innerW}
                      y2={chartHeight - padBottom}
                      stroke="#C4BCB0"
                      strokeWidth="1"
                    />

                    {/* Y-Axis Title: Relative to typical level */}
                    <text
                      transform={`translate(18, ${padTop + innerH / 2}) rotate(-90)`}
                      textAnchor="middle"
                      fill="#574C44"
                      fontSize="11"
                      fontWeight="600"
                      fontFamily="Plus Jakarta Sans, sans-serif"
                    >
                      Relative to typical level
                    </text>

                    {/* Y-Axis Tick Labels */}
                    {[0, 1.0, 2.0].map((val) => (
                      <text
                        key={val}
                        x={padLeft - 8}
                        y={yForRatio(val) + 3.5}
                        textAnchor="end"
                        fill="#574C44"
                        fontSize="10.5"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        {val === 0 ? '0×' : `${val.toFixed(1)}×`}
                      </text>
                    ))}

                    {/* Vertical Gridlines & X-Axis Hour Labels */}
                    {[0, 4, 8, 12, 16, 20, 24].map((h) => (
                      <g key={h}>
                        <line
                          x1={xForHour(h)}
                          y1={padTop}
                          x2={xForHour(h)}
                          y2={chartHeight - padBottom}
                          stroke="#ECE8DF"
                          strokeWidth="1"
                        />
                        <text
                          x={xForHour(h)}
                          y={chartHeight - padBottom + 16}
                          textAnchor="middle"
                          fill="#574C44"
                          fontSize="10.5"
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          {String(h).padStart(2, '0')}:00
                        </text>
                      </g>
                    ))}

                    {/* X-Axis Title */}
                    <text
                      x={padLeft + innerW / 2}
                      y={chartHeight - 6}
                      textAnchor="middle"
                      fill="#574C44"
                      fontSize="11"
                      fontWeight="600"
                      fontFamily="Plus Jakarta Sans, sans-serif"
                    >
                      Time of day (24-hour clock)
                    </text>

                    {/* Non-overlapping overlap markers anchored along bottom axis */}
                    {collisionHours.map((colHour) => (
                      <g key={`col-${colHour}`}>
                        <rect
                          x={xForHour(Math.max(0, colHour - 0.45))}
                          y={chartHeight - padBottom - 7}
                          width={Math.max(8, (innerW / 24) * 0.9)}
                          height={7}
                          rx="2"
                          fill="#E43D12"
                          fillOpacity="0.8"
                        />
                      </g>
                    ))}

                    {/* Drug Concentration Curves */}
                    {resolvedPairs.map(({ pk }, idx) => {
                      if (hiddenDrugs[pk.canonicalName]) return null;
                      const pts = simOutput.seriesByDrug[pk.canonicalName] ?? [];
                      const d = pts
                        .map(
                          (p, i) =>
                            `${i === 0 ? 'M' : 'L'} ${xForHour(p.hour).toFixed(1)} ${yForRatio(p.concentrationRatio).toFixed(1)}`
                        )
                        .join(' ');
                      const color = DRUG_LINE_COLORS[idx % DRUG_LINE_COLORS.length];
                      const activePt = pts.find((p) => p.hour === inspectHour);
                      return (
                        <g key={pk.canonicalName}>
                          <path
                            d={d}
                            fill="none"
                            stroke={color}
                            strokeWidth="2.75"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          {activePt && (
                            <circle
                              cx={xForHour(activePt.hour)}
                              cy={yForRatio(activePt.concentrationRatio)}
                              r="4.5"
                              fill="#FFFFFF"
                              stroke={color}
                              strokeWidth="2.5"
                            />
                          )}
                        </g>
                      );
                    })}

                    {/* Direct End-of-Line Drug Labels (right margin) */}
                    {directEndLabels.map((lbl) => (
                      <g key={`end-${lbl.key}`}>
                        <line
                          x1={padLeft + innerW + 2}
                          y1={lbl.rawY}
                          x2={padLeft + innerW + 8}
                          y2={lbl.y}
                          stroke={lbl.color}
                          strokeWidth="1.25"
                          opacity="0.7"
                        />
                        <text
                          x={padLeft + innerW + 12}
                          y={lbl.y + 3.5}
                          fill={lbl.color}
                          fontSize="11"
                          fontWeight="700"
                          fontFamily="Plus Jakarta Sans, sans-serif"
                        >
                          {lbl.label.length > 15 ? `${lbl.label.slice(0, 14)}…` : lbl.label}
                        </text>
                      </g>
                    ))}

                    {/* Active Scrubber Vertical Marker */}
                    <line
                      x1={xForHour(snappedHour)}
                      y1={padTop}
                      x2={xForHour(snappedHour)}
                      y2={chartHeight - padBottom}
                      stroke="#892243"
                      strokeWidth="1.75"
                    />
                    <circle
                      cx={xForHour(snappedHour)}
                      cy={padTop}
                      r="4"
                      fill="#892243"
                    />

                    {/* Hover Crosshair (when hovering a different hour) */}
                    {hoverHour !== null && hoverHour !== snappedHour && (
                      <line
                        x1={xForHour(hoverHour)}
                        y1={padTop}
                        x2={xForHour(hoverHour)}
                        y2={chartHeight - padBottom}
                        stroke="#1E1916"
                        strokeWidth="1"
                        strokeDasharray="3 3"
                        opacity="0.65"
                      />
                    )}
                  </svg>
                </div>

                {collisionHours.length > 0 && (
                  <p className="text-[11px] text-[#574C44] flex items-center gap-2">
                    <span
                      className="inline-block w-3 h-2 rounded-xs bg-[#E43D12]/80"
                      aria-hidden="true"
                    />
                    Orange bars along the bottom axis mark hours with peak medication overlap.
                  </p>
                )}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
