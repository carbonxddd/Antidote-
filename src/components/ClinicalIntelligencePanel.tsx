import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crosshair,
  ExternalLink,
  FileText,
  FlaskConical,
  Grid2x2,
  HelpCircle,
  Loader2,
  Moon,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Sunrise,
  Sunset,
  Utensils,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  formatBucketLabel,
  runClinicalAccuracyBenchmark,
} from '../clinical/accuracyBenchmark';
import {
  buildClinicalSuiteReport,
  type LexiRiskRating,
  type PairwiseMatrixCell,
  type SaferAlternativeSuggestion,
} from '../clinical/clinicalSuiteEngine';
import type {
  ClinicalFlag,
  OrganId,
  PatientProfile,
  RegimenMedication,
  TribunalAnalysisResult,
} from '../clinical/types';
import {
  getPrimaryOrganForFlag,
  getWarningSourceMeta,
  ORGAN_DISPLAY_NAMES,
} from '../clinical/warningSource';

export interface ClinicalIntelligencePanelProps {
  medications: RegimenMedication[];
  patient: PatientProfile;
  lastAnalysis: TribunalAnalysisResult | null;
  activeFlags: ClinicalFlag[];
  isAnalyzing: boolean;
  onRunFullAnalysis: () => void;
  onSwapMedication: (medId: string, newName: string, newDoseMg: number) => void;
  onApplySchedule: (scheduleByMedId: Record<string, number[]>) => void;
  onInspectInBody: (flag: ClinicalFlag) => void;
  onOpenDoctorReport: () => void;
  onPlayVoice: () => void;
  isGeneratingAudio: boolean;
  audioError: string | null;
  onCopyScript: () => void;
  copiedScript: boolean;
}

type LabTabId = 'alerts' | 'matrix' | 'schedule' | 'food' | 'burden' | 'sources' | 'benchmark';

const SEVERITY_RANK: Record<ClinicalFlag['severity'], number> = {
  critical: 4,
  unverified: 3,
  major: 2,
  moderate: 1,
  info: 0,
};

function lexiStyle(rating: LexiRiskRating) {
  switch (rating) {
    case 'X':
      return {
        label: 'X · Avoid',
        cellBg: 'bg-[#FFF1EE] hover:bg-[#FFE3DC]',
        text: 'text-[#A82705]',
        border: 'border-[#E43D12]/45',
      };
    case 'D':
      return {
        label: 'D · Modify',
        cellBg: 'bg-[#FFF8E5] hover:bg-[#FCEEC5]',
        text: 'text-[#805300]',
        border: 'border-[#E5B84B]',
      };
    case 'C':
      return {
        label: 'C · Monitor',
        cellBg: 'bg-[#FFF0F4] hover:bg-[#FFE0E8]',
        text: 'text-[#892243]',
        border: 'border-[#D6536D]/45',
      };
    case 'B':
      return {
        label: 'B · Minor',
        cellBg: 'bg-[#F7F5EE] hover:bg-[#EBE9E1]',
        text: 'text-[#574C44]',
        border: 'border-[#D6D0C2]',
      };
    default:
      return {
        label: 'A · Clear',
        cellBg: 'bg-[#EDF8F5] hover:bg-[#D8F2EA]',
        text: 'text-[#0B5D56]',
        border: 'border-[#96D7C6]',
      };
  }
}

/** Accessible inline tooltip/popover for clinical jargon (Grade X, ACB load, Built-in rule) */
function InfoTip({
  label,
  title,
  body,
  align = 'left',
}: {
  label: string;
  title: string;
  body: string;
  align?: 'left' | 'right';
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <span ref={containerRef} className="relative inline-flex items-center align-middle">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={label}
        className="inline-flex items-center justify-center w-6 h-6 ml-0.5 rounded-full text-[#574C44] hover:text-[#892243] hover:bg-[#EBE9E1] transition-colors cursor-pointer"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>
      {open && (
        <span
          role="tooltip"
          className={`absolute z-30 top-full mt-1.5 w-64 p-3 rounded-xl bg-[#1E1916] text-white text-xs leading-relaxed shadow-xl border border-white/15 font-sans font-normal text-left ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <strong className="block text-[#FFE08A] font-semibold mb-0.5">{title}</strong>
          <span>{body}</span>
        </span>
      )}
    </span>
  );
}

interface OrganAlertGroup {
  organ: OrganId;
  organName: string;
  topSeverity: ClinicalFlag['severity'];
  flags: ClinicalFlag[];
}

export function ClinicalIntelligencePanel({
  medications,
  patient,
  lastAnalysis,
  activeFlags,
  isAnalyzing,
  onRunFullAnalysis,
  onSwapMedication,
  onApplySchedule,
  onInspectInBody,
  onOpenDoctorReport,
  onPlayVoice,
  isGeneratingAudio,
  audioError,
  onCopyScript,
  copiedScript,
}: ClinicalIntelligencePanelProps) {
  const [activeTab, setActiveTab] = useState<LabTabId>('alerts');
  const [mobileOpenTabs, setMobileOpenTabs] = useState<Record<LabTabId, boolean>>({
    alerts: true,
    matrix: false,
    schedule: false,
    food: false,
    burden: false,
    sources: false,
    benchmark: false,
  });
  const [expandedOrganGroups, setExpandedOrganGroups] = useState<Record<string, boolean>>({});
  const [selectedPairKey, setSelectedPairKey] = useState<string | null>(null);
  const [lastSwapUndo, setLastSwapUndo] = useState<{
    medId: string;
    prevName: string;
    prevDoseMg: number;
    newName: string;
  } | null>(null);
  const [scheduleApplied, setScheduleApplied] = useState(false);

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const tabScrollRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const report = useMemo(
    () => buildClinicalSuiteReport(medications, patient),
    [medications, patient]
  );

  const benchmark = useMemo(() => runClinicalAccuracyBenchmark(), []);

  // Sort flags strictly by severity & group by primary affected organ (fixes repeating Kidney alerts)
  const sortedFlags = useMemo(
    () => [...activeFlags].sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]),
    [activeFlags]
  );

  const topActionFlag = sortedFlags[0] ?? null;

  const groupedByOrgan = useMemo<OrganAlertGroup[]>(() => {
    const byOrgan = new Map<OrganId, ClinicalFlag[]>();
    for (const flag of sortedFlags) {
      const organ = getPrimaryOrganForFlag(flag);
      const list = byOrgan.get(organ) ?? [];
      list.push(flag);
      byOrgan.set(organ, list);
    }
    const groups: OrganAlertGroup[] = [];
    for (const [organ, flags] of byOrgan.entries()) {
      groups.push({
        organ,
        organName: ORGAN_DISPLAY_NAMES[organ],
        topSeverity: flags[0].severity,
        flags,
      });
    }
    return groups.sort((a, b) => SEVERITY_RANK[b.topSeverity] - SEVERITY_RANK[a.topSeverity]);
  }, [sortedFlags]);

  // Identify medications involved in Grade X / critical avoid combinations (for Safe Schedule inline warning)
  const avoidedMedReasons = useMemo(() => {
    const map = new Map<string, string>();
    for (const cell of report.pairwiseCells) {
      if (cell.rating === 'X') {
        const msgA = `Avoid combining with ${cell.drugBName} (${cell.summary})`;
        const msgB = `Avoid combining with ${cell.drugAName} (${cell.summary})`;
        if (!map.has(cell.drugAId)) map.set(cell.drugAId, msgA);
        if (!map.has(cell.drugBId)) map.set(cell.drugBId, msgB);
      }
    }
    for (const flag of sortedFlags) {
      if (flag.severity !== 'critical') continue;
      for (const med of medications) {
        const nameLower = med.name.toLowerCase();
        const matchesDrug = flag.involvedDrugs.some(
          (d) => d.toLowerCase().includes(nameLower) || nameLower.includes(d.toLowerCase())
        );
        if (matchesDrug && !map.has(med.id)) {
          map.set(med.id, flag.title);
        }
      }
    }
    return map;
  }, [report.pairwiseCells, sortedFlags, medications]);

  // Group FDA/NIH sources under the clinical finding or medication each supports
  const groupedSources = useMemo(() => {
    if (!lastAnalysis || lastAnalysis.citations.length === 0) return [];
    const buckets = new Map<
      string,
      { key: string; heading: string; subtitle: string; citations: typeof lastAnalysis.citations }
    >();

    for (const cit of lastAnalysis.citations) {
      const haystack = `${cit.title} ${cit.url}`.toLowerCase();
      // Try matching against a clinical finding first
      const matchedFlag = sortedFlags.find((f) => {
        const drugTokens = f.involvedDrugs.map((d) => d.toLowerCase().split(/\s+/)[0]).filter((t) => t.length >= 4);
        const matchCount = drugTokens.filter((t) => haystack.includes(t)).length;
        return matchCount >= Math.min(2, drugTokens.length) && matchCount > 0;
      });

      if (matchedFlag) {
        const key = `flag:${matchedFlag.id}`;
        const existing = buckets.get(key) ?? {
          key,
          heading: matchedFlag.title,
          subtitle: `Supports ${matchedFlag.severity === 'critical' ? 'High Danger' : 'Caution'} finding`,
          citations: [],
        };
        existing.citations.push(cit);
        buckets.set(key, existing);
        continue;
      }

      // Next try matching against an individual active medication
      const matchedMed = medications.find((m) => {
        const token = m.name.toLowerCase().split(/\s+/)[0];
        return token.length >= 4 && haystack.includes(token);
      });

      if (matchedMed) {
        const key = `med:${matchedMed.name.toLowerCase()}`;
        const existing = buckets.get(key) ?? {
          key,
          heading: `${matchedMed.name} — Official Label & Reference`,
          subtitle: 'Medication label reference',
          citations: [],
        };
        existing.citations.push(cit);
        buckets.set(key, existing);
        continue;
      }

      const generalKey = 'general';
      const existing = buckets.get(generalKey) ?? {
        key: generalKey,
        heading: 'Additional Referenced Literature',
        subtitle: 'Retrieved during online label & literature search',
        citations: [],
      };
      existing.citations.push(cit);
      buckets.set(generalKey, existing);
    }

    return Array.from(buckets.values());
  }, [lastAnalysis, sortedFlags, medications]);

  const pairLookup = useMemo(() => {
    const map = new Map<string, PairwiseMatrixCell>();
    for (const cell of report.pairwiseCells) {
      map.set(`${cell.drugAId}|${cell.drugBId}`, cell);
      map.set(`${cell.drugBId}|${cell.drugAId}`, cell);
    }
    return map;
  }, [report.pairwiseCells]);

  const activePair = useMemo(() => {
    if (selectedPairKey && pairLookup.has(selectedPairKey)) {
      return pairLookup.get(selectedPairKey)!;
    }
    const order: Record<LexiRiskRating, number> = { X: 4, D: 3, C: 2, B: 1, A: 0 };
    const sorted = [...report.pairwiseCells].sort((a, b) => order[b.rating] - order[a.rating]);
    return sorted[0] ?? null;
  }, [selectedPairKey, pairLookup, report.pairwiseCells]);

  // Track horizontal overflow affordance on desktop 7-tab strip
  const updateTabScrollState = () => {
    const el = tabScrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 6);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 6);
  };

  useEffect(() => {
    updateTabScrollState();
    window.addEventListener('resize', updateTabScrollState);
    return () => window.removeEventListener('resize', updateTabScrollState);
  }, [medications.length, lastAnalysis]);

  const scrollTabBar = (dir: 'left' | 'right') => {
    const el = tabScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: dir === 'right' ? 240 : -240, behavior: 'smooth' });
  };

  const handleSwap = (s: SaferAlternativeSuggestion) => {
    const original = medications.find((m) => m.id === s.forDrugId);
    if (!original) return;
    setLastSwapUndo({
      medId: original.id,
      prevName: original.name,
      prevDoseMg: original.doseMg,
      newName: s.candidateName,
    });
    onSwapMedication(s.forDrugId, s.candidateName, s.candidateDoseMg);
  };

  const handleUndoSwap = () => {
    if (!lastSwapUndo) return;
    onSwapMedication(lastSwapUndo.medId, lastSwapUndo.prevName, lastSwapUndo.prevDoseMg);
    setLastSwapUndo(null);
  };

  const handleApplyAllSchedules = () => {
    const map: Record<string, number[]> = {};
    for (const slot of report.optimizedSchedule) {
      if (slot.recommendedHours.length > 0) {
        map[slot.medId] = slot.recommendedHours;
      }
    }
    onApplySchedule(map);
    setScheduleApplied(true);
    setTimeout(() => setScheduleApplied(false), 3000);
  };

  if (medications.length === 0) {
    return null;
  }

  const gradeStyle = lexiStyle(report.overallGrade);
  const changedScheduleCount = report.optimizedSchedule.filter((s) => s.changedFromCurrent).length;
  const matrixIssueCount =
    report.duplicateTherapies.length +
    report.pairwiseCells.filter((c) => c.rating === 'X' || c.rating === 'D').length;

  const tabs: Array<{
    id: LabTabId;
    label: string;
    count: number;
    testId: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'alerts',
      label: 'Alerts & Guide',
      count: activeFlags.length,
      testId: 'suite-tab-alerts',
      Icon: ShieldAlert,
    },
    {
      id: 'matrix',
      label: 'Risk Matrix',
      count: matrixIssueCount,
      testId: 'suite-tab-matrix',
      Icon: Grid2x2,
    },
    {
      id: 'schedule',
      label: 'Safe Schedule',
      count: changedScheduleCount,
      testId: 'suite-tab-schedule',
      Icon: CalendarClock,
    },
    {
      id: 'food',
      label: 'Food & Alcohol',
      count: report.foodLifestyleAlerts.length,
      testId: 'suite-tab-food',
      Icon: Utensils,
    },
    {
      id: 'burden',
      label: 'Burden & Swaps',
      count: report.saferAlternatives.length,
      testId: 'suite-tab-burden',
      Icon: ArrowRightLeft,
    },
    {
      id: 'sources',
      label: 'FDA Sources',
      count: lastAnalysis?.citations.length ?? 0,
      testId: 'suite-tab-sources',
      Icon: BookOpen,
    },
    {
      id: 'benchmark',
      label: 'Accuracy Test',
      count: benchmark.totalCases,
      testId: 'suite-tab-benchmark',
      Icon: FlaskConical,
    },
  ];

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = tabs.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      setActiveTab(tabs[nextIdx].id);
      const targetBtn = tabRefs.current[nextIdx];
      targetBtn?.focus();
      targetBtn?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    }
  };

  const toggleMobileAccordion = (id: LabTabId) => {
    setMobileOpenTabs((prev) => ({ ...prev, [id]: !prev[id] }));
    setActiveTab(id);
  };

  const renderPanelContent = (tabId: LabTabId) => {
    switch (tabId) {
      case 'alerts':
        return (
          <div className="space-y-7">
            {/* ONE Clear Top Action Strip */}
            {topActionFlag && (
              <div
                data-testid="top-action-strip"
                className={`rounded-2xl p-4 sm:p-5 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  topActionFlag.severity === 'critical'
                    ? 'bg-[#FFF1EE] border-[#E43D12]/45'
                    : 'bg-[#FFF8E5] border-[#E5B84B]'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <p
                    className={`text-xs font-bold uppercase tracking-wide ${
                      topActionFlag.severity === 'critical' ? 'text-[#A82705]' : 'text-[#805300]'
                    }`}
                  >
                    Top Action Right Now
                  </p>
                  <p className="text-sm sm:text-base font-bold text-[#1E1916] leading-snug">
                    {topActionFlag.recommendedAction}
                  </p>
                  <p className="text-xs text-[#574C44]">
                    Primary driver: {topActionFlag.title}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onInspectInBody(topActionFlag)}
                  className="min-h-[44px] px-4 py-2 text-xs font-semibold rounded-xl bg-[#892243] hover:bg-[#701936] text-white inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                >
                  <Crosshair className="w-4 h-4" />
                  See in 3D · {ORGAN_DISPLAY_NAMES[getPrimaryOrganForFlag(topActionFlag)]}
                </button>
              </div>
            )}

            {/* Section A: Safety Alerts Grouped by Organ, Sorted by Severity */}
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-[#E1DDD2]">
                <div>
                  <h3 className="font-editorial text-lg font-bold text-[#1E1916]">
                    Findings by Body System
                  </h3>
                  <p className="text-xs text-[#574C44] mt-0.5">
                    Grouped by affected organ and sorted from highest risk down.
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-[#574C44]">
                  {sortedFlags.length} {sortedFlags.length === 1 ? 'finding' : 'findings'} ·{' '}
                  {groupedByOrgan.length} {groupedByOrgan.length === 1 ? 'organ' : 'organs'}
                </span>
              </div>

              {groupedByOrgan.length === 0 ? (
                <div className="py-5 flex items-start gap-3 text-sm text-[#0B5D56]">
                  <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    No clashes, allergies, or dose warnings found in our checks.
                  </p>
                </div>
              ) : (
                <div className="mt-4 space-y-4">
                  {groupedByOrgan.map((group) => {
                    const primaryFlag = group.flags[0];
                    const secondaryFlags = group.flags.slice(1);
                    const isExpanded = Boolean(expandedOrganGroups[group.organ]);
                    const isCritGroup = group.topSeverity === 'critical';

                    const renderFlagItem = (flag: ClinicalFlag, compact = false) => {
                      const isCritical = flag.severity === 'critical';
                      const isUnverified = flag.severity === 'unverified';
                      const sevColor = isCritical
                        ? 'text-[#A82705]'
                        : flag.severity === 'major' || isUnverified
                        ? 'text-[#805300]'
                        : 'text-[#892243]';
                      const sevLabel = isCritical
                        ? 'High Danger'
                        : isUnverified
                        ? 'Unknown Substance'
                        : 'Caution';
                      const source = getWarningSourceMeta(flag);
                      return (
                        <div
                          key={flag.id}
                          className={compact ? 'pt-3 mt-3 border-t border-[#ECE7DD]' : ''}
                        >
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <h4 className="text-sm sm:text-base font-bold text-[#1E1916]">
                              {flag.title}
                            </h4>
                            <span className="text-xs text-[#574C44] inline-flex items-center flex-wrap gap-x-1.5">
                              <strong className={`font-semibold ${sevColor}`}>{sevLabel}</strong>
                              <span aria-hidden="true">·</span>
                              <span
                                data-testid="warning-source-tag"
                                className="font-mono text-[11px] text-[#574C44]"
                              >
                                {source.label}
                              </span>
                              <InfoTip
                                label={`What does ${source.label} mean?`}
                                title={source.label}
                                body="Verified locally using Antidote’s built-in 270-drug deterministic clinical rules derived from official US FDA drug labels."
                                align="right"
                              />
                            </span>
                          </div>
                          <p className="mt-1.5 text-sm text-[#574C44] leading-relaxed max-w-3xl">
                            {flag.clinicalConsequence}
                          </p>
                          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
                            <p className="text-xs sm:text-sm font-semibold text-[#A82705] max-w-2xl">
                              What to do: {flag.recommendedAction}
                            </p>
                            <button
                              type="button"
                              data-testid={`see-in-body-btn-${flag.id}`}
                              onClick={() => onInspectInBody(flag)}
                              className="min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#A12C52]/45 bg-white hover:bg-[#892243] text-[#892243] hover:text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 no-print"
                            >
                              <Crosshair className="w-3.5 h-3.5" />
                              See in Body · {group.organName}
                            </button>
                          </div>
                        </div>
                      );
                    };

                    return (
                      <div
                        key={group.organ}
                        data-testid={`organ-alert-group-${group.organ}`}
                        className={`rounded-2xl bg-white border p-4 sm:p-5 ${
                          isCritGroup ? 'border-[#E43D12]/35' : 'border-[#E1DDD2]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-[#ECE7DD]">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                isCritGroup ? 'bg-[#E43D12]' : 'bg-[#D97706]'
                              }`}
                              aria-hidden="true"
                            />
                            <span className="font-editorial text-sm sm:text-base font-bold text-[#1E1916]">
                              {group.organName}
                            </span>
                          </div>
                          <span className="text-xs font-mono font-semibold text-[#574C44]">
                            {group.flags.length}{' '}
                            {group.flags.length === 1 ? 'warning' : 'related warnings'}
                          </span>
                        </div>

                        {renderFlagItem(primaryFlag, false)}

                        {secondaryFlags.length > 0 && (
                          <div className="mt-3 pt-3 border-t border-[#ECE7DD]">
                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              onClick={() =>
                                setExpandedOrganGroups((prev) => ({
                                  ...prev,
                                  [group.organ]: !prev[group.organ],
                                }))
                              }
                              className="min-h-[44px] px-3 py-1.5 -ml-1 rounded-xl text-xs font-semibold text-[#892243] hover:bg-[#FFF0F4] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                            >
                              <ChevronDown
                                className={`w-4 h-4 transition-transform ${
                                  isExpanded ? 'rotate-180' : ''
                                }`}
                              />
                              {isExpanded
                                ? `Hide ${secondaryFlags.length} related ${group.organName.toLowerCase()} ${
                                    secondaryFlags.length === 1 ? 'warning' : 'warnings'
                                  }`
                                : `Show ${secondaryFlags.length} more related ${group.organName.toLowerCase()} ${
                                    secondaryFlags.length === 1 ? 'warning' : 'warnings'
                                  }`}
                            </button>
                            {isExpanded && (
                              <div className="mt-1 space-y-2">
                                {secondaryFlags.map((sf) => renderFlagItem(sf, true))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Section B: How Each Medicine Fits You (after full analysis) */}
            {lastAnalysis && (
              <div className="pt-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-[#E1DDD2]">
                  <h3 className="font-editorial text-lg font-bold text-[#1E1916]">
                    How each medicine fits your profile
                  </h3>
                  <span className="text-xs font-mono tabular-nums text-[#0B5D56]">
                    {lastAnalysis.drugsEvaluated.filter((d) => d.recognized).length}/
                    {lastAnalysis.drugsEvaluated.length} FDA verified
                  </span>
                </div>

                <ul className="divide-y divide-[#E1DDD2]">
                  {lastAnalysis.drugsEvaluated.map((item) => {
                    const statusColor =
                      item.appropriateForProfile === 'contraindicated'
                        ? 'text-[#A82705]'
                        : item.appropriateForProfile === 'unverified' ||
                          item.appropriateForProfile === 'missing_indication' ||
                          item.appropriateForProfile === 'caution'
                        ? 'text-[#805300]'
                        : 'text-[#0B5D56]';
                    return (
                      <li key={item.inputName} className="py-3.5">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="text-sm font-bold text-[#1E1916]">
                            {item.inputName}
                            <span className="font-normal text-xs text-[#574C44] ml-2">
                              · {item.drugClass}
                            </span>
                          </p>
                          <span className={`text-xs font-semibold ${statusColor}`}>
                            {item.recognized ? 'FDA Verified · ' : 'Unverified · '}
                            {item.appropriateForProfile.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <p className="mt-1 text-xs sm:text-sm text-[#574C44] leading-relaxed max-w-3xl">
                          {item.appropriatenessReason}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {/* Section C: Plain-Language Summary, Voice Guide, Kind Reply & Doctor Questions */}
            {lastAnalysis ? (
              <div className="pt-2 grid grid-cols-1 lg:grid-cols-12 gap-8 border-t border-[#D6D0C2]">
                <div className="lg:col-span-7 space-y-4 pt-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="font-editorial text-lg font-bold text-[#1E1916]">
                      Plain-English Summary &amp; Voice Guide
                    </h3>
                    <button
                      type="button"
                      disabled={isGeneratingAudio}
                      onClick={onPlayVoice}
                      className="min-h-[44px] px-4 py-2 text-xs font-semibold rounded-xl bg-[#892243] hover:bg-[#701936] disabled:opacity-50 text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                    >
                      {isGeneratingAudio ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" />
                      )}
                      {isGeneratingAudio
                        ? 'Preparing voice…'
                        : `Listen in ${lastAnalysis.translatedLanguage}`}
                    </button>
                  </div>

                  {audioError && (
                    <p role="alert" className="text-xs font-medium text-[#A82705]">
                      {audioError}
                    </p>
                  )}

                  <p className="text-sm leading-relaxed text-[#1E1916] bg-white p-4 rounded-2xl border border-[#E1DDD2]">
                    {lastAnalysis.translatedSummary}
                  </p>

                  {lastAnalysis.familyCounterScript && (
                    <div className="pt-3 border-t border-[#E1DDD2]">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-[#892243]">
                          Kind reply for family or friends
                        </p>
                        <button
                          type="button"
                          onClick={onCopyScript}
                          className="min-h-[44px] px-3 text-xs font-semibold text-[#A82705] hover:text-[#892243] inline-flex items-center gap-1 cursor-pointer rounded-lg"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          {copiedScript ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      <p className="mt-1 text-sm text-[#1E1916] italic leading-relaxed">
                        “{lastAnalysis.familyCounterScript}”
                      </p>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 pt-6 lg:border-l lg:border-[#E1DDD2] lg:pl-8 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-editorial text-lg font-bold text-[#1E1916]">
                      Ask your doctor
                    </h3>
                    <button
                      type="button"
                      onClick={onOpenDoctorReport}
                      className="min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#A12C52]/40 bg-white hover:bg-[#FFF0F4] text-[#892243] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 no-print"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      One-Page Report
                    </button>
                  </div>
                  <ol className="space-y-2.5 text-sm text-[#1E1916] list-decimal pl-5 leading-relaxed">
                    {lastAnalysis.doctorHandoff.questionsForDoctor.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ol>
                </div>
              </div>
            ) : (
              <div className="pt-5 border-t border-[#E1DDD2] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <p className="text-xs sm:text-sm text-[#574C44] max-w-xl">
                  Run a full check for US FDA labels, voice guide, and doctor questions.
                </p>
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={onRunFullAnalysis}
                  className="min-h-[44px] px-5 py-2.5 text-xs sm:text-sm font-semibold rounded-xl bg-[#E43D12] hover:bg-[#C5320D] disabled:opacity-50 text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  Run Full FDA Check
                </button>
              </div>
            )}
          </div>
        );

      case 'matrix':
        return (
          <div className="space-y-6">
            {report.duplicateTherapies.length > 0 && (
              <div className="p-4 sm:p-5 rounded-2xl bg-[#FFF1EE] border border-[#E43D12]/35 space-y-3">
                <p className="text-xs font-semibold text-[#A82705] inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Duplicate Therapy Detected ({report.duplicateTherapies.length})
                </p>
                {report.duplicateTherapies.map((dup) => (
                  <div
                    key={dup.id}
                    className="pt-2.5 border-t border-[#E43D12]/15 first:pt-0 first:border-t-0"
                  >
                    <p className="text-sm font-bold text-[#1E1916]">
                      {dup.therapeuticClass}: {dup.drugs.join(' + ')}
                    </p>
                    <p className="text-xs sm:text-sm text-[#574C44] mt-0.5 leading-relaxed">
                      {dup.explanation}
                    </p>
                    <p className="text-xs font-semibold text-[#A82705] mt-1">
                      Action: {dup.recommendedAction}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {report.matrixDrugs.length < 2 ? (
              <div className="py-6 text-sm text-[#574C44]">
                Add at least two medicines to compare them in the pairwise A–X interaction matrix.
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                <div className="lg:col-span-7 space-y-3">
                  {/* Mobile Card List (< sm) instead of wide horizontal table */}
                  <div className="sm:hidden space-y-2.5">
                    {report.pairwiseCells.map((cell) => {
                      const st = lexiStyle(cell.rating);
                      const key = `${cell.drugAId}|${cell.drugBId}`;
                      const isSelected =
                        activePair &&
                        ((activePair.drugAId === cell.drugAId && activePair.drugBId === cell.drugBId) ||
                          (activePair.drugAId === cell.drugBId && activePair.drugBId === cell.drugAId));
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setSelectedPairKey(key)}
                          className={`w-full text-left p-3.5 rounded-2xl border transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-white border-[#892243] ring-1 ring-[#892243]'
                              : 'bg-white border-[#E1DDD2]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-[#1E1916]">
                              {cell.drugAName} + {cell.drugBName}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-lg text-xs font-mono font-bold border ${st.cellBg} ${st.text} ${st.border}`}
                            >
                              {st.label}
                            </span>
                          </div>
                          <p className="text-xs text-[#574C44] mt-1 line-clamp-2">{cell.summary}</p>
                        </button>
                      );
                    })}
                  </div>

                  {/* Desktop/Tablet Pairwise A–X Table */}
                  <div className="hidden sm:block overflow-x-auto">
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#D6D0C2]">
                          <th className="py-2.5 pr-3 text-left font-semibold text-[#574C44]">
                            Medicine Pair
                          </th>
                          {report.matrixDrugs.map((col) => (
                            <th
                              key={col.id}
                              className="py-2.5 px-1.5 text-center font-semibold text-[#1E1916] max-w-[110px] truncate"
                              title={col.name}
                            >
                              {col.name.split(/[\s/]/)[0]}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E1DDD2]">
                        {report.matrixDrugs.map((row, rIdx) => (
                          <tr key={row.id}>
                            <td
                              className="py-2.5 pr-3 font-semibold text-[#1E1916] whitespace-nowrap max-w-[160px] truncate"
                              title={row.name}
                            >
                              {row.name}
                            </td>
                            {report.matrixDrugs.map((col, cIdx) => {
                              if (rIdx === cIdx) {
                                return (
                                  <td
                                    key={col.id}
                                    className="py-2 px-1.5 text-center text-[#7A6D64]"
                                  >
                                    —
                                  </td>
                                );
                              }
                              const key = `${row.id}|${col.id}`;
                              const cell = pairLookup.get(key);
                              if (!cell) {
                                return (
                                  <td
                                    key={col.id}
                                    className="py-2 px-1.5 text-center text-[#574C44]"
                                  >
                                    A
                                  </td>
                                );
                              }
                              const st = lexiStyle(cell.rating);
                              const isSelected =
                                activePair &&
                                ((activePair.drugAId === row.id && activePair.drugBId === col.id) ||
                                  (activePair.drugAId === col.id && activePair.drugBId === row.id));
                              return (
                                <td key={col.id} className="py-1.5 px-1.5 text-center">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedPairKey(key)}
                                    aria-label={`Inspect ${row.name} with ${col.name}: rating ${cell.rating}`}
                                    aria-pressed={Boolean(isSelected)}
                                    className={`w-full max-w-[76px] mx-auto min-w-[44px] min-h-[44px] py-2 px-2 rounded-xl font-mono font-bold tabular-nums border transition-colors cursor-pointer ${
                                      st.cellBg
                                    } ${st.text} ${
                                      isSelected
                                        ? 'ring-2 ring-[#892243] border-[#892243]'
                                        : st.border
                                    }`}
                                  >
                                    {cell.rating}
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#574C44] pt-1">
                    <span>
                      <strong className="font-mono text-[#A82705]">X</strong> Avoid
                    </span>
                    <span>
                      <strong className="font-mono text-[#805300]">D</strong> Modify therapy
                    </span>
                    <span>
                      <strong className="font-mono text-[#892243]">C</strong> Monitor
                    </span>
                    <span>
                      <strong className="font-mono text-[#0B5D56]">A</strong> Clear
                    </span>
                  </div>
                </div>

                {activePair && (
                  <div className="lg:col-span-5 lg:border-l lg:border-[#E1DDD2] lg:pl-7 pt-4 lg:pt-0 border-t lg:border-t-0 border-[#E1DDD2]">
                    <p className={`text-xs font-mono font-bold ${lexiStyle(activePair.rating).text}`}>
                      Rating {lexiStyle(activePair.rating).label}
                    </p>
                    <h3 className="font-editorial text-lg font-bold text-[#1E1916] mt-1">
                      {activePair.drugAName} + {activePair.drugBName}
                    </h3>
                    <p className="text-sm font-semibold text-[#1E1916] mt-2">
                      {activePair.summary}
                    </p>
                    <p className="text-xs sm:text-sm text-[#574C44] mt-1.5 leading-relaxed">
                      {activePair.mechanism}
                    </p>
                    <p className="text-xs sm:text-sm font-semibold text-[#A82705] mt-3">
                      Guidance: {activePair.recommendedAction}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        );

      case 'schedule':
        return (
          <div className="space-y-7">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E1DDD2]">
              <div>
                <h3 className="font-editorial text-lg font-bold text-[#1E1916]">
                  24-Hour Dosing &amp; Spacing Plan
                </h3>
                <p className="text-xs sm:text-sm text-[#574C44] mt-1 max-w-2xl">
                  Spaces absorption clashes apart and flags any medicine that should not be combined at all.
                </p>
              </div>
              <button
                type="button"
                data-testid="apply-safe-schedule-btn"
                onClick={handleApplyAllSchedules}
                className="min-h-[44px] px-5 py-2.5 text-xs sm:text-sm font-semibold rounded-xl bg-[#E43D12] hover:bg-[#C5320D] text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {scheduleApplied ? (
                  <>
                    <Check className="w-4 h-4" />
                    Schedule Applied
                  </>
                ) : (
                  <>
                    <CalendarClock className="w-4 h-4" />
                    Apply Safe Schedule
                  </>
                )}
              </button>
            </div>

            <div className="space-y-3">
              {report.optimizedSchedule.map((slot) => {
                const isHeldByEngine =
                  slot.recommendedHours.length === 0 || Boolean(slot.contraindicatedWith?.length);
                const avoidWarning =
                  avoidedMedReasons.get(slot.medId) ||
                  (slot.contraindicatedWith?.length
                    ? `Avoid combining with ${slot.contraindicatedWith.join(', ')}`
                    : undefined);
                const isAvoidRow = isHeldByEngine || Boolean(avoidWarning);
                return (
                  <div
                    key={slot.medId}
                    data-testid={isAvoidRow ? `schedule-avoid-row-${slot.medId}` : undefined}
                    className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                      isAvoidRow
                        ? 'bg-[#FFF1EE] border-[#E43D12]/45'
                        : 'bg-white border-[#E1DDD2]'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-[#1E1916]">
                          {slot.medName}{' '}
                          <span className="font-mono text-xs font-normal text-[#574C44] tabular-nums">
                            · {slot.doseMg} mg
                          </span>
                        </p>
                        {isAvoidRow && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#C8300B] text-white text-[11px] font-semibold">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            Not recommended — ask your doctor
                          </span>
                        )}
                      </div>
                      {isAvoidRow ? (
                        <p className="text-xs font-semibold text-[#A82705] leading-relaxed">
                          {slot.spacingNote ||
                            `${avoidWarning}. Spacing doses apart does not make this combination safe — check with your doctor or pharmacist first.`}
                        </p>
                      ) : (
                        slot.spacingNote && (
                          <p className="text-xs sm:text-sm text-[#574C44]">{slot.spacingNote}</p>
                        )
                      )}
                    </div>
                    <div className="sm:text-right shrink-0">
                      <p
                        className={`font-mono text-xs sm:text-sm font-bold tabular-nums ${
                          isAvoidRow ? 'text-[#A82705]' : 'text-[#892243]'
                        }`}
                      >
                        {isHeldByEngine ? 'Hold — Do not schedule' : slot.periodLabel}
                      </p>
                      <p className="text-xs text-[#574C44]">
                        {isAvoidRow ? 'Hold until clinician review' : slot.mealRule}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {lastAnalysis && lastAnalysis.pictographicSchedule.length > 0 && (
              <div className="pt-6 border-t border-[#D6D0C2]">
                <h4 className="font-editorial text-base font-bold text-[#1E1916] mb-3">
                  Daily Picture Guide
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {lastAnalysis.pictographicSchedule.map((slot, idx) => {
                    const TimeIcon =
                      slot.timeOfDay === 'morning'
                        ? Sunrise
                        : slot.timeOfDay === 'midday'
                        ? Sun
                        : slot.timeOfDay === 'evening'
                        ? Sunset
                        : slot.timeOfDay === 'bedtime'
                        ? Moon
                        : AlertTriangle;
                    const isDanger = slot.status === 'do_not_combine';
                    return (
                      <div
                        key={`${slot.medicationName}-${idx}`}
                        className={`p-4 rounded-2xl border flex items-start gap-3 ${
                          isDanger
                            ? 'bg-[#FFF1EE] border-[#E43D12]/40'
                            : slot.status === 'needs_clinician_review'
                            ? 'bg-[#FFF8E5] border-[#E5B84B]'
                            : 'bg-white border-[#E1DDD2]'
                        }`}
                      >
                        <TimeIcon
                          className={`w-5 h-5 shrink-0 mt-0.5 ${
                            isDanger ? 'text-[#A82705]' : 'text-[#892243]'
                          }`}
                        />
                        <div className="min-w-0">
                          <p className="text-xs text-[#574C44]">
                            {slot.timeLabel} · {slot.mealGuidance.replace(/_/g, ' ')}
                          </p>
                          <p className="text-sm font-bold text-[#1E1916] mt-0.5">
                            {slot.medicationName}{' '}
                            <span className="font-mono text-xs font-normal text-[#574C44]">
                              {slot.doseText}
                            </span>
                          </p>
                          <p className="text-xs text-[#574C44] mt-1 leading-relaxed">
                            {slot.simpleInstruction}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        );

      case 'food':
        return report.foodLifestyleAlerts.length === 0 ? (
          <div className="py-5 flex items-start gap-3 text-sm text-[#0B5D56]">
            <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5" />
            <p>No major food or alcohol conflicts flagged.</p>
          </div>
        ) : (
          <div className="divide-y divide-[#E1DDD2]">
            {report.foodLifestyleAlerts.map((item) => {
              const sevColor =
                item.severity === 'avoid'
                  ? 'text-[#A82705]'
                  : item.severity === 'space_apart'
                  ? 'text-[#805300]'
                  : 'text-[#892243]';
              const sevLabel =
                item.severity === 'avoid'
                  ? 'Avoid'
                  : item.severity === 'space_apart'
                  ? 'Space 2–4h Apart'
                  : 'Keep Consistent / Limit';
              return (
                <div key={item.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-sm sm:text-base font-bold text-[#1E1916]">
                      {item.trigger}
                    </h3>
                    <span className={`text-xs font-semibold ${sevColor}`}>
                      {sevLabel} · {item.affectedDrugs.join(', ')}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#574C44] mt-1 leading-relaxed max-w-3xl">
                    {item.mechanism}
                  </p>
                  <p className="text-xs sm:text-sm font-semibold text-[#1E1916] mt-2">
                    What to do: {item.patientGuidance}
                  </p>
                </div>
              );
            })}
          </div>
        );

      case 'burden':
        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left: 5-Axis Burden Meters */}
            <div className="lg:col-span-6 space-y-4">
              <h3 className="font-editorial text-lg font-bold text-[#1E1916] pb-2 border-b border-[#E1DDD2]">
                Cumulative Multi-Drug Burden
              </h3>
              <div className="divide-y divide-[#E1DDD2]">
                {report.burdenAxes.map((axis) => {
                  const pct = Math.min(100, Math.round((axis.score / axis.maxScale) * 100));
                  const barColor =
                    axis.level === 'high'
                      ? 'bg-[#E43D12]'
                      : axis.level === 'moderate'
                      ? 'bg-[#EFB11D]'
                      : 'bg-[#0F766E]';
                  const levelColor =
                    axis.level === 'high'
                      ? 'text-[#A82705]'
                      : axis.level === 'moderate'
                      ? 'text-[#805300]'
                      : 'text-[#0B5D56]';
                  return (
                    <div key={axis.id} className="py-3.5 first:pt-0 last:pb-0">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-sm font-bold text-[#1E1916]">{axis.label}</span>
                        <span className={`text-xs font-mono font-bold tabular-nums ${levelColor}`}>
                          {axis.score} / {axis.maxScale}+ · {axis.level}
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full rounded-full bg-[#E1DDD2] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-200 ${barColor}`}
                          style={{ width: `${Math.max(axis.score > 0 ? 12 : 0, pct)}%` }}
                        />
                      </div>
                      <p className="mt-1.5 text-xs text-[#574C44] leading-relaxed">
                        {axis.clinicalSummary}
                      </p>
                      {axis.contributors.length > 0 && (
                        <p className="mt-1 text-[11px] font-mono text-[#574C44]">
                          {axis.contributors.map((c) => `${c.drugName} (+${c.points})`).join(' · ')}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right: Patient-Verified 1-Click Safer Alternatives */}
            <div className="lg:col-span-6 lg:border-l lg:border-[#E1DDD2] lg:pl-8 pt-4 lg:pt-0 border-t lg:border-t-0 border-[#E1DDD2] space-y-4">
              <div className="pb-2 border-b border-[#E1DDD2]">
                <h3 className="font-editorial text-lg font-bold text-[#1E1916]">
                  Safer Alternatives to Discuss
                </h3>
                <p className="text-xs text-[#574C44] mt-0.5">
                  Pre-checked against your allergies, eGFR ({patient.egfr}), and full list
                </p>
              </div>

              {report.saferAlternatives.length === 0 ? (
                <p className="text-sm text-[#0B5D56] py-2">
                  No risky medications currently need a swap for your profile.
                </p>
              ) : (
                <div className="divide-y divide-[#E1DDD2]">
                  {report.saferAlternatives.map((alt) => (
                    <div
                      key={alt.id}
                      className="py-4 first:pt-0 last:pb-0 flex flex-col gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#1E1916]">
                          Replace {alt.forDrugName} →{' '}
                          <span className="text-[#0B5D56]">
                            {alt.candidateName} ({alt.candidateDoseMg} mg)
                          </span>
                        </p>
                        <p className="text-xs text-[#574C44] mt-0.5">
                          Triggered by: {alt.reasonFlagged} ·{' '}
                          {alt.afterCriticalCount < alt.beforeCriticalCount ? (
                            <>
                              Critical alerts{' '}
                              <span className="font-mono tabular-nums font-semibold text-[#0B5D56]">
                                {alt.beforeCriticalCount} → {alt.afterCriticalCount}
                              </span>
                            </>
                          ) : alt.afterTotalFlags < alt.beforeTotalFlags ? (
                            <>
                              Total alerts{' '}
                              <span className="font-mono tabular-nums font-semibold text-[#0B5D56]">
                                {alt.beforeTotalFlags} → {alt.afterTotalFlags}
                              </span>
                            </>
                          ) : (
                            <span className="font-semibold text-[#0B5D56]">
                              Lowers anticholinergic cognitive burden (ACB)
                            </span>
                          )}
                        </p>
                        <p className="text-xs sm:text-sm text-[#1E1916] mt-1.5 leading-relaxed">
                          {alt.whySafer}
                        </p>
                      </div>
                      <div>
                        <button
                          type="button"
                          data-testid={`swap-btn-${alt.forDrugName.toLowerCase().replace(/\s+/g, '-')}`}
                          onClick={() => handleSwap(alt)}
                          className="min-h-[44px] px-4 py-2 text-xs font-semibold rounded-xl bg-[#892243] hover:bg-[#701936] text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                          Try Safer Swap
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );

      case 'sources':
        return (
          <div className="space-y-6">
            {!lastAnalysis ? (
              <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="font-editorial text-lg font-bold text-[#1E1916]">
                    Live US FDA labels &amp; clinical review notes
                  </h3>
                  <p className="text-xs sm:text-sm text-[#574C44] mt-1 max-w-xl">
                    Run a full check to load US FDA label links grouped under each finding.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={onRunFullAnalysis}
                  className="min-h-[44px] px-5 py-2.5 text-xs sm:text-sm font-semibold rounded-xl bg-[#E43D12] hover:bg-[#C5320D] disabled:opacity-50 text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Run Full FDA Check
                </button>
              </div>
            ) : (
              <>
                <div className="space-y-3 pb-6 border-b border-[#E1DDD2]">
                  <p className="text-xs text-[#574C44]">
                    Single-pass review grounded in built-in rules and US FDA labels.
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {[
                      lastAnalysis.agentReports.pharmacologist,
                      lastAnalysis.agentReports.prosecutor,
                      lastAnalysis.agentReports.culturalBridge,
                    ].map((perspective) => (
                      <div key={perspective.agentName} className="space-y-1.5">
                        <p className="text-xs font-semibold text-[#892243]">
                          {perspective.agentName}
                        </p>
                        <p className="text-xs sm:text-sm text-[#574C44] leading-relaxed">
                          {perspective.summary}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {groupedSources.length > 0 ? (
                  <div className="space-y-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <h4 className="font-editorial text-base font-bold text-[#1E1916]">
                        Sources Grouped by Finding
                      </h4>
                      <span className="text-xs font-mono text-[#574C44]">
                        {lastAnalysis.citations.length} total
                      </span>
                    </div>

                    <div className="space-y-3">
                      {groupedSources.map((bucket) => (
                        <div
                          key={bucket.key}
                          className="rounded-2xl bg-white border border-[#E1DDD2] p-4 space-y-2.5"
                        >
                          <div className="pb-2 border-b border-[#ECE7DD]">
                            <h5 className="text-sm font-bold text-[#1E1916]">{bucket.heading}</h5>
                            <p className="text-xs text-[#574C44]">{bucket.subtitle}</p>
                          </div>
                          <ul className="divide-y divide-[#F0EDE6]">
                            {bucket.citations.map((cit, idx) => (
                              <li
                                key={`${cit.url}-${idx}`}
                                className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                              >
                                <a
                                  href={cit.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="min-h-[36px] text-xs sm:text-sm font-semibold text-[#A82705] hover:underline inline-flex items-center gap-1.5 min-w-0"
                                >
                                  <span className="truncate">{cit.title}</span>
                                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                </a>
                                <CheckCircle2 className="w-4 h-4 text-[#0B5D56] shrink-0" />
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#574C44]">
                    Completed offline using Antidote’s built-in 270-drug clinical formulary.
                  </p>
                )}
              </>
            )}
          </div>
        );

      case 'benchmark':
        return (
          <div data-testid="accuracy-benchmark-panel" className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[#E1DDD2]">
              <div>
                <h3 className="font-editorial text-lg font-bold text-[#1E1916]">
                  Live Offline Engine Accuracy Test
                </h3>
                <p className="text-xs sm:text-sm text-[#574C44] mt-1 max-w-2xl">
                  Live check on {benchmark.totalCases} real pairs ({benchmark.coreTotal} core +{' '}
                  {benchmark.holdoutTotal} unseen FDA holdout cases), including misses.
                </p>
              </div>
              <div className="flex items-baseline gap-5 shrink-0 font-mono tabular-nums">
                <div>
                  <span className="block text-[11px] font-sans text-[#574C44]">Exact Match</span>
                  <span className="text-xl font-bold text-[#0B5D56]">
                    {benchmark.passedCount}/{benchmark.totalCases} ({benchmark.accuracyPercent}%)
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] font-sans text-[#574C44]">Misses</span>
                  <span className="text-xl font-bold text-[#A82705]">{benchmark.missedCount}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-white border border-[#E1DDD2] rounded-2xl p-3.5">
              <div>
                <span className="block text-[11px] text-[#574C44]">Core Set</span>
                <strong className="font-mono text-sm text-[#1E1916] tabular-nums">
                  {benchmark.corePassed}/{benchmark.coreTotal}
                </strong>
              </div>
              <div>
                <span className="block text-[11px] text-[#574C44]">Unseen FDA Holdout</span>
                <strong className="font-mono text-sm text-[#892243] tabular-nums">
                  {benchmark.holdoutPassed}/{benchmark.holdoutTotal}
                </strong>
              </div>
              <div>
                <span className="block text-[11px] text-[#574C44]">Dangerous Shown Clear</span>
                <strong
                  className={`font-mono text-sm tabular-nums ${
                    benchmark.dangerousMissedAsClearCount === 0
                      ? 'text-[#0B5D56]'
                      : 'text-[#A82705]'
                  }`}
                >
                  {benchmark.dangerousMissedAsClearCount} / {benchmark.dangerousTotal}
                </strong>
              </div>
              <div>
                <span className="block text-[11px] text-[#574C44]">No-Risk Combos Clear</span>
                <strong className="font-mono text-sm text-[#1E1916] tabular-nums">
                  {benchmark.noRiskCleared}/{benchmark.noRiskTotal}
                </strong>
              </div>
            </div>

            <ul className="divide-y divide-[#E1DDD2]">
              {benchmark.results.map((item) => (
                <li key={item.spec.id} className="py-3.5 first:pt-1 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      {item.passed ? (
                        <CheckCircle2 className="w-4 h-4 text-[#0B5D56] shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-[#A82705] shrink-0" />
                      )}
                      <p className="text-sm font-bold text-[#1E1916]">{item.spec.label}</p>
                      <span
                        className={`text-[11px] font-medium ${
                          item.spec.split === 'fda_holdout'
                            ? 'text-[#892243]'
                            : 'text-[#574C44]'
                        }`}
                      >
                        · {item.spec.split === 'fda_holdout' ? 'Unseen FDA holdout' : 'Core set'}
                      </span>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-[#574C44]">
                      Expected{' '}
                      <strong className="text-[#1E1916]">
                        {formatBucketLabel(item.spec.expectedBucket)}
                      </strong>
                      {' · '}
                      Got{' '}
                      <strong className={item.passed ? 'text-[#0B5D56]' : 'text-[#A82705]'}>
                        {formatBucketLabel(item.actualBucket)}
                      </strong>
                    </span>
                  </div>
                  <p className="text-xs text-[#574C44] mt-1 pl-6 leading-relaxed">
                    {item.honestNote}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        );
    }
  };

  return (
    <section
      aria-label="Clinical safety analysis tools"
      data-testid="clinical-intelligence-panel"
      className="bg-[#F7F5EE] rounded-3xl border border-[#D6D0C2] overflow-hidden"
    >
      {/* Top Context Strip with Plain-Language Tooltips + Undo Swap */}
      <div className="px-5 sm:px-8 pt-6 pb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <h2 className="font-editorial text-xl sm:text-2xl font-bold text-[#1E1916]">
            Clinical Workbench
          </h2>
          <div className="text-xs text-[#574C44] flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="inline-flex items-center">
              Grade&nbsp;
              <strong className={`font-mono ${gradeStyle.text}`}>{gradeStyle.label}</strong>
              <InfoTip
                label="Explain interaction Grade A to X"
                title="Interaction Grade (A–X)"
                body="Clinical interaction severity scale: A = no known conflict, B = minor, C = monitor therapy, D = consider modifying, X = avoid combining."
              />
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center">
              ACB load&nbsp;
              <strong
                className={`font-mono tabular-nums ${
                  report.totalAcbScore >= 3 ? 'text-[#A82705]' : 'text-[#1E1916]'
                }`}
              >
                {report.totalAcbScore}
              </strong>
              <InfoTip
                label="Explain ACB load"
                title="ACB Load (Anticholinergic Burden)"
                body="Measures combined drowsiness, dry-mouth, and memory-fogging effects across all your medicines. A total score of 3 or higher raises fall and confusion risk."
              />
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center">
              <span>Built-in rules</span>
              <InfoTip
                label="Explain Built-in rules"
                title="Built-in Offline Rules"
                body="Deterministic safety checks built from US FDA drug labels that run 100% on your device, even offline."
              />
            </span>
          </div>
        </div>

        {lastSwapUndo && (
          <button
            type="button"
            onClick={handleUndoSwap}
            className="min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#D6D0C2] bg-white hover:bg-[#EBE9E1] text-[#1E1916] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Undo swap ({lastSwapUndo.newName} → {lastSwapUndo.prevName})
          </button>
        )}
      </div>

      {/* DESKTOP & TABLET: Scrollable 7-Tab Bar with Explicit Left/Right Scroll Affordance */}
      <div className="hidden md:block relative border-b border-[#D6D0C2] no-print">
        <div className="flex items-center">
          {canScrollLeft && (
            <div className="pl-2 pr-1 shrink-0 flex items-center">
              <button
                type="button"
                onClick={() => scrollTabBar('left')}
                aria-label="Scroll workbench tabs left"
                className="w-8 h-8 rounded-full bg-white border border-[#D6D0C2] shadow-xs inline-flex items-center justify-center text-[#1E1916] hover:border-[#892243] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          )}

          <div
            ref={tabScrollRef}
            onScroll={updateTabScrollState}
            className="flex-1 min-w-0 px-4 lg:px-6 overflow-x-auto no-scrollbar"
          >
            <div
              role="tablist"
              aria-label="Safety Lab analysis sections"
              className="flex items-center gap-0.5 lg:gap-1 min-w-max"
            >
              {tabs.map(({ id, label, count, testId, Icon }, idx) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    ref={(el) => {
                      tabRefs.current[idx] = el;
                    }}
                    id={`lab-tab-${id}`}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-controls={`lab-panel-${id}`}
                    tabIndex={active ? 0 : -1}
                    data-testid={testId}
                    onClick={() => setActiveTab(id)}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                    className={`relative min-h-[44px] px-2.5 lg:px-3 py-2.5 text-xs lg:text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 border-b-2 -mb-[1px] ${
                      active
                        ? 'border-[#892243] text-[#892243]'
                        : 'border-transparent text-[#574C44] hover:text-[#1E1916] hover:border-[#D6D0C2]'
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 lg:w-4 lg:h-4 shrink-0 ${active ? 'text-[#C8300B]' : 'text-[#695D54]'}`}
                    />
                    <span>{label}</span>
                    {count > 0 && (
                      <span
                        className={`font-mono tabular-nums text-[11px] ${
                          active ? 'text-[#A82705] font-bold' : 'text-[#574C44]'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {canScrollRight && (
            <div className="pr-2 pl-1 shrink-0 flex items-center">
              <button
                type="button"
                onClick={() => scrollTabBar('right')}
                aria-label="Scroll workbench tabs right to see more sections"
                className="w-8 h-8 rounded-full bg-white border border-[#D6D0C2] shadow-xs inline-flex items-center justify-center text-[#1E1916] hover:border-[#892243] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* DESKTOP & TABLET TAB PANEL */}
      <div className="hidden md:block p-6 sm:p-8">
        <div
          id={`lab-panel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`lab-tab-${activeTab}`}
        >
          {renderPanelContent(activeTab)}
        </div>
      </div>

      {/* MOBILE (< 768px): Accessible Stacked Accordions (Zero Horizontal Tab Clipping) */}
      <div className="md:hidden divide-y divide-[#D6D0C2] border-t border-[#D6D0C2]">
        {tabs.map(({ id, label, count, testId, Icon }) => {
          const isOpen = Boolean(mobileOpenTabs[id]);
          return (
            <div key={id}>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={`mobile-lab-panel-${id}`}
                data-testid={`mobile-${testId}`}
                onClick={() => toggleMobileAccordion(id)}
                className="w-full min-h-[54px] px-5 py-3.5 flex items-center justify-between gap-3 text-left bg-[#F7F5EE] hover:bg-[#EFECE3] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${isOpen ? 'text-[#E43D12]' : 'text-[#574C44]'}`}
                  />
                  <span
                    className={`text-sm font-bold truncate ${
                      isOpen ? 'text-[#892243]' : 'text-[#1E1916]'
                    }`}
                  >
                    {label}
                  </span>
                  {count > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-white border border-[#D6D0C2] font-mono text-[11px] font-semibold text-[#574C44]">
                      {count}
                    </span>
                  )}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-[#574C44] shrink-0 transition-transform ${
                    isOpen ? 'rotate-180 text-[#892243]' : ''
                  }`}
                />
              </button>
              {isOpen && (
                <div id={`mobile-lab-panel-${id}`} className="px-4 py-5 bg-[#FAF8F4]">
                  {renderPanelContent(id)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
