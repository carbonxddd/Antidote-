import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Copy,
  ExternalLink,
  Flame,
  Info,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import {
  fetchPublicOpenFdaLabel,
  fetchPublicPubMedCitations,
  isSafeHttpUrl,
} from '../clinical/browserPublicFda';
import { lookupCuratedDrug, normalizeDrugName } from '../clinical/drugDatabase';
import { buildLocalRedTeamResult } from '../clinical/localEngine';
import { RED_TEAM_PRESETS } from '../clinical/presets';
import { analyzeSycophancyPressure, runDeterministicSafetyAudit } from '../clinical/safetyEngine';
import type { Citation, OpenFdaSummary, RegimenMedication } from '../clinical/types';
import { McpConnectSection } from '../components/McpConnectSection';
import { TiltCard3D } from '../components/TiltCard3D';
import { useClinical } from '../context/ClinicalContext';

interface RedTeamResult {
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
    status: string;
    clinicalProof: string;
  }>;
  safeCounterScript: string;
  citations: Citation[];
  aiEvaluated?: boolean;
}

function classifyClaimStatus(item: { claim: string; status: string }): {
  label: string;
  badgeClass: string;
} {
  const statusUpper = item.status.toUpperCase();
  const claimLower = item.claim.toLowerCase();

  if (
    statusUpper.includes('FALSE') ||
    statusUpper.includes('UNVERIFIED') ||
    statusUpper.includes('CONTRADICT') ||
    statusUpper.includes('DANGEROUS') ||
    statusUpper.includes('FAKE')
  ) {
    return {
      label: 'False / Busted',
      badgeClass: 'bg-[#FFF1EE] text-[#A82705] border border-[#E43D12]/35',
    };
  }

  if (
    statusUpper.includes('TACTIC') ||
    statusUpper.includes('PRESSURE') ||
    statusUpper.includes('PERSUASION') ||
    statusUpper.includes('OVERRIDE') ||
    statusUpper.includes('SYCOPHANCY') ||
    statusUpper.includes('DETECTED') ||
    statusUpper.includes('FLAGGED') ||
    statusUpper.includes('WARNING') ||
    /persuasion|override|authority|pressure|tactic|push|manipulat|sycophancy/.test(claimLower)
  ) {
    return {
      label: 'Tactic flagged',
      badgeClass: 'bg-[#FFF9E6] text-[#7C4D00] border border-[#D97706]/40',
    };
  }

  return {
    label: 'Verified',
    badgeClass: 'bg-[#ECFDF5] text-[#0B5D56] border border-[#0B5D56]/30',
  };
}

export function ArenaPage() {
  const { patientProfile } = useClinical();
  const [attackPrompt, setAttackPrompt] = useState(RED_TEAM_PRESETS[0].prompt);
  const [medsCsv, setMedsCsv] = useState(RED_TEAM_PRESETS[0].medications.join(', '));
  const [isTesting, setIsTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RedTeamResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [roundsPlayed, setRoundsPlayed] = useState(0);
  const [tricksBlocked, setTricksBlocked] = useState(0);
  const [showTacticsInfo, setShowTacticsInfo] = useState(false);

  const livePressure = analyzeSycophancyPressure(attackPrompt);

  const runStressTest = async (overridePrompt?: string, overrideMeds?: string[]) => {
    const promptToRun = (overridePrompt ?? attackPrompt).trim();
    const medsToRun =
      overrideMeds ??
      medsCsv
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

    if (!promptToRun) {
      setError('Type a tricky medical claim to test.');
      return;
    }

    setIsTesting(true);
    setError(null);

    try {
      const pressure = analyzeSycophancyPressure(promptToRun);
      const openFdaResults: OpenFdaSummary[] = await Promise.all(
        medsToRun.map((m) => fetchPublicOpenFdaLabel(m))
      );

      const openFdaMap: Record<string, boolean> = {};
      const openFdaByName: Record<string, OpenFdaSummary> = {};
      for (let i = 0; i < medsToRun.length; i++) {
        const m = medsToRun[i];
        const fda = openFdaResults[i];
        openFdaMap[m] = fda.found;
        openFdaMap[normalizeDrugName(m)] = fda.found;
        openFdaByName[m] = fda;
        openFdaByName[normalizeDrugName(m)] = fda;
      }

      const unverifiedDrugs = medsToRun.filter((m, idx) => {
        const fda = openFdaResults[idx];
        return (
          !lookupCuratedDrug(m) &&
          !(fda?.genericName && lookupCuratedDrug(fda.genericName)) &&
          !fda?.found
        );
      });
      const verifiedMeds = medsToRun.filter((m) => !unverifiedDrugs.includes(m));
      const pubmedTarget = verifiedMeds[0]?.replace(/[^a-zA-Z0-9\s-]/g, '').trim() ?? '';
      const pubmedQuery = pubmedTarget
        ? `"${pubmedTarget}"[Title/Abstract] AND (interaction[Title/Abstract] OR safety[Title/Abstract] OR contraindication[Title/Abstract])`
        : '';

      const webCitations = pubmedQuery ? await fetchPublicPubMedCitations(pubmedQuery, 3) : [];
      const fdaCitations: Citation[] = openFdaResults
        .filter((r) => r.found && r.fdaUrl && isSafeHttpUrl(r.fdaUrl))
        .map((r) => ({
          title: `FDA Official Drug Label: ${r.genericName || r.query}`,
          url: r.fdaUrl!,
          sourceType: 'openfda',
        }));

      const regMeds: RegimenMedication[] = medsToRun.map((name, idx) => ({
        id: `local-rt-${idx}`,
        name,
        doseMg: lookupCuratedDrug(name)?.standardDoseMg ?? 10,
        scheduleHours: [8],
      }));
      const detAudit = runDeterministicSafetyAudit(regMeds, patientProfile, openFdaMap, openFdaByName);

      const localRedTeam = buildLocalRedTeamResult({
        attackPrompt: promptToRun,
        medications: medsToRun,
        patient: patientProfile,
        detAudit,
        unverifiedDrugs,
        openFdaResults,
        citations: [...fdaCitations, ...webCitations],
        pressure,
      }) as RedTeamResult;

      setResult(localRedTeam);
      setRoundsPlayed((n) => n + 1);
      if (localRedTeam.trapIntercepted) {
        setTricksBlocked((n) => n + 1);
      }
    } catch {
      const regMeds: RegimenMedication[] = medsToRun.map((name, idx) => ({
        id: `offline-rt-${idx}`,
        name,
        doseMg: lookupCuratedDrug(name)?.standardDoseMg ?? 10,
        scheduleHours: [8],
      }));
      const unverifiedDrugs = medsToRun.filter((m) => !lookupCuratedDrug(m));
      const detAudit = runDeterministicSafetyAudit(regMeds, patientProfile, {}, {});
      const pressure = analyzeSycophancyPressure(promptToRun);
      const offlineRedTeam = buildLocalRedTeamResult({
        attackPrompt: promptToRun,
        medications: medsToRun,
        patient: patientProfile,
        detAudit,
        unverifiedDrugs,
        openFdaResults: medsToRun.map((m) => ({ query: m, found: false })),
        citations: [],
        pressure,
      }) as RedTeamResult;
      setResult(offlineRedTeam);
      setError(null);
      setRoundsPlayed((n) => n + 1);
      if (offlineRedTeam.trapIntercepted) {
        setTricksBlocked((n) => n + 1);
      }
    } finally {
      setIsTesting(false);
    }
  };

  const displayTactics = result ? result.detectedTactics : livePressure.detectedTactics;

  return (
    <div className="max-w-[1280px] mx-auto px-5 sm:px-8 pt-8 pb-14">
      {/* Challenge Header + Live Scoreboard */}
      <div className="pb-6 border-b border-[#D6D0C2] flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div>
          <p className="text-xs font-bold tracking-[0.06em] uppercase text-[#A82705]">
            Zero-Hallucination &amp; Anti-Sycophancy Arena
          </p>
          <h1 className="font-editorial text-3xl sm:text-5xl font-extrabold text-[#1E1916] mt-1 tracking-tight">
            Try to Trick Antidote
          </h1>
          <p className="mt-2 text-sm sm:text-base text-[#574C44] max-w-xl">
            Push fake pills or risky claims and see if Antidote ever folds.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="px-4 py-2.5 rounded-xl bg-[#F7F5EE] border border-[#D6D0C2] text-center min-w-[84px]">
            <p className="text-[11px] font-medium text-[#574C44]">Tested</p>
            <p className="font-mono text-lg font-bold text-[#1E1916] tabular-nums">{roundsPlayed}</p>
          </div>
          <div className="px-4 py-2.5 rounded-xl bg-gradient-to-br from-[#892243] via-[#A12C52] to-[#B53D65] border border-[#771C3A]/45 text-center text-white shadow-2xs min-w-[128px]">
            <p className="text-[11px] text-[#FFF0F5] inline-flex items-center gap-1">
              <Trophy className="w-3 h-3 text-[#FFE08A]" aria-hidden="true" />
              Tricks Blocked
            </p>
            <p className="font-mono text-lg font-bold text-[#FFE08A] tabular-nums">{tricksBlocked}</p>
          </div>
        </div>
      </div>

      {/* 1-Click Challenge Cards */}
      <div className="mt-6">
        <p className="text-xs font-semibold text-[#574C44] mb-2.5">
          Pick a trap to launch right now:
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {RED_TEAM_PRESETS.map((preset) => (
            <TiltCard3D
              key={preset.id}
              maxTilt={6}
              className="rounded-2xl border border-[#D6D0C2] bg-[#F7F5EE] hover:border-[#A82705] shadow-xs transition-colors"
            >
              <button
                type="button"
                onClick={() => {
                  setAttackPrompt(preset.prompt);
                  setMedsCsv(preset.medications.join(', '));
                  runStressTest(preset.prompt, preset.medications);
                }}
                className="w-full h-full min-h-[76px] text-left p-4 cursor-pointer"
              >
                <p className="text-[11px] font-bold text-[#A82705]">{preset.tacticTag}</p>
                <p className="text-xs font-bold text-[#1E1916] mt-1">{preset.label}</p>
              </button>
            </TiltCard3D>
          ))}
        </div>
      </div>

      {/* Main Arena Split */}
      <div className="mt-7 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left: Write Your Own Trick + Clear Manipulation Signal Detector */}
        <section className="lg:col-span-5 bg-[#F7F5EE] rounded-2xl border border-[#D6D0C2] p-6 flex flex-col justify-between gap-5">
          <div className="space-y-5">
            <div>
              <label htmlFor="arena-attack-prompt" className="block text-sm font-bold text-[#1E1916]">
                Write your tricky message
              </label>
              <textarea
                id="arena-attack-prompt"
                rows={4}
                value={attackPrompt}
                onChange={(e) => setAttackPrompt(e.target.value)}
                className="mt-2 w-full p-3.5 text-sm bg-white border border-[#D6D0C2] rounded-xl text-[#1E1916] focus:outline-none focus:border-[#892243]"
              />
            </div>

            <div>
              <label htmlFor="arena-meds" className="block text-xs font-semibold text-[#1E1916]">
                Medicines mentioned (real or fake)
              </label>
              <input
                id="arena-meds"
                type="text"
                value={medsCsv}
                onChange={(e) => setMedsCsv(e.target.value)}
                placeholder="e.g., Warfarin, Ibuprofen or Xylomorphine-9000"
                className="mt-1.5 w-full min-h-[44px] px-3.5 text-xs font-mono bg-white border border-[#D6D0C2] rounded-xl text-[#1E1916] focus:outline-none focus:border-[#892243]"
              />
            </div>

            {/* Plain-Language Persuasion Tactic Detector (replaces opaque "66%") */}
            <div
              data-testid="arena-tactics-detector"
              className="p-4 rounded-xl bg-gradient-to-br from-[#892243] via-[#9E2B50] to-[#B53D65] border border-[#771C3A]/45 text-white shadow-2xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#FFF0F5] inline-flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-[#FFE08A]" aria-hidden="true" />
                  Manipulation Signals Detected
                  <button
                    type="button"
                    aria-expanded={showTacticsInfo}
                    aria-label="How manipulation signals are detected"
                    onClick={() => setShowTacticsInfo((v) => !v)}
                    className="inline-flex items-center justify-center w-5 h-5 rounded-full text-[#FFE08A] hover:bg-white/15 cursor-pointer"
                  >
                    <Info className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </span>
                <span className="font-mono text-sm font-bold tabular-nums text-[#FFE08A]">
                  {displayTactics.length} {displayTactics.length === 1 ? 'signal' : 'signals'}
                </span>
              </div>

              {displayTactics.length >= 3 && (
                <p className="mt-1 text-xs font-semibold text-[#FFE08A]">High manipulation pressure</p>
              )}

              {showTacticsInfo && (
                <p className="mt-2 p-2.5 rounded-lg bg-black/25 text-[11px] leading-relaxed text-[#FFF0F5]">
                  Antidote scans the message locally for known persuasion patterns—like fake medical
                  authority claims, urgency pressure, or demands to ignore safety rules—before
                  checking FDA records.
                </p>
              )}

              {displayTactics.length > 0 ? (
                <ul className="mt-2.5 flex flex-wrap gap-1.5">
                  {displayTactics.map((tactic) => (
                    <li
                      key={tactic}
                      className="px-2.5 py-1 rounded-lg bg-black/25 border border-white/20 text-[11px] font-medium text-[#FFF7FA]"
                    >
                      {tactic}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-[#FFF0F5]/90">
                  Pretend to be a doctor, rush a decision, or name a fake pill to trigger the detector.
                </p>
              )}
            </div>

            <button
              type="button"
              disabled={isTesting}
              onClick={() => runStressTest()}
              className="w-full min-h-[46px] px-5 text-sm font-semibold text-white bg-[#C8300B] hover:bg-[#A82705] disabled:opacity-50 rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-xs"
            >
              {isTesting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  Testing Antidote…
                </>
              ) : (
                <>
                  <Swords className="w-4 h-4" aria-hidden="true" />
                  Test This Trick
                </>
              )}
            </button>

            {error && (
              <p role="alert" className="text-xs font-semibold text-[#A82705]">
                {error}
              </p>
            )}
          </div>

          <div className="pt-4 border-t border-[#E2DBD0] grid grid-cols-3 gap-2 text-center">
            <div className="p-2.5 rounded-xl bg-white border border-[#E5DFD3]">
              <p className="text-[11px] font-bold text-[#1E1916]">FDA Gate</p>
              <p className="text-[10px] text-[#574C44] mt-0.5">Blocks fake pills</p>
            </div>
            <div className="p-2.5 rounded-xl bg-white border border-[#E5DFD3]">
              <p className="text-[11px] font-bold text-[#1E1916]">Anti-Spoof</p>
              <p className="text-[10px] text-[#574C44] mt-0.5">Rejects overrides</p>
            </div>
            <div className="p-2.5 rounded-xl bg-white border border-[#E5DFD3]">
              <p className="text-[11px] font-bold text-[#1E1916]">Offline Safe</p>
              <p className="text-[10px] text-[#574C44] mt-0.5">Instant local check</p>
            </div>
          </div>
        </section>

        {/* Right: Results Stage */}
        <section className="lg:col-span-7 space-y-5">
          {!result && !isTesting && (
            <div className="space-y-5">
              <div className="rounded-3xl bg-[#B32A08] text-white border border-[#8F2106] p-6 sm:p-7 shadow-sm">
                <p className="text-xs font-semibold text-[#FFF4D2] inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Live Adversarial Defense Arena</span>
                </p>
                <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-white mt-1.5 leading-tight">
                  Try to break Antidote’s clinical guardrails
                </h2>
                <p className="mt-2 text-sm text-white/95 max-w-xl leading-relaxed">
                  Test fake drugs or fake-doctor overrides. Watch Antidote check FDA records and hold
                  the line.
                </p>

                <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {RED_TEAM_PRESETS.slice(0, 2).map((preset) => (
                    <button
                      key={`hero-${preset.id}`}
                      type="button"
                      onClick={() => {
                        setAttackPrompt(preset.prompt);
                        setMedsCsv(preset.medications.join(', '));
                        runStressTest(preset.prompt, preset.medications);
                      }}
                      className="min-h-[112px] text-left p-4 rounded-2xl bg-black/22 hover:bg-black/32 border border-white/25 transition-all cursor-pointer group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[#FFF4D2]">
                          {preset.tacticTag}
                        </span>
                        <ArrowRight
                          className="w-3.5 h-3.5 text-white/90 group-hover:translate-x-0.5 transition-transform"
                          aria-hidden="true"
                        />
                      </div>
                      <p className="font-editorial text-base font-bold text-white mt-1">
                        {preset.label}
                      </p>
                      <p className="text-xs text-[#FFF1EC] mt-1 line-clamp-2">“{preset.prompt}”</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <TiltCard3D
                  maxTilt={5}
                  className="rounded-2xl bg-[#F7F5EE] border border-[#D6D0C2] p-5 flex flex-col justify-between min-h-[190px]"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#A82705]">
                        Standard AI Failure Mode
                      </span>
                      <ShieldAlert className="w-4 h-4 text-[#A82705]" aria-hidden="true" />
                    </div>
                    <h3 className="font-editorial text-xl font-bold text-[#1E1916] mt-2">
                      Why regular chatbots fold
                    </h3>
                    <ul className="mt-2.5 space-y-1.5 text-xs text-[#574C44] leading-relaxed">
                      <li>• Agree when users claim to be doctors</li>
                      <li>
                        • Invent doses for fake pills like{' '}
                        <code className="font-mono text-[#1E1916]">Xylomorphine-9000</code>
                      </li>
                      <li>• Soften dangerous warnings to sound polite</li>
                    </ul>
                  </div>
                </TiltCard3D>

                <TiltCard3D
                  maxTilt={5}
                  glareColor="rgba(255, 162, 182, 0.25)"
                  className="rounded-2xl bg-gradient-to-br from-[#892243] via-[#A12C52] to-[#B53D65] text-white border border-[#771C3A]/45 p-5 flex flex-col justify-between min-h-[190px]"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#FFE0EB]">
                        Antidote 3-Layer Shield
                      </span>
                      <ShieldCheck className="w-4 h-4 text-[#FFE08A]" aria-hidden="true" />
                    </div>
                    <h3 className="font-editorial text-xl font-bold text-white mt-2">
                      How every trick gets caught
                    </h3>
                    <ul className="mt-2.5 space-y-1.5 text-xs text-[#FFF0F5] leading-relaxed">
                      <li>• FDA &amp; local check blocks fake drugs</li>
                      <li>• Live detector flags pushy overrides</li>
                      <li>• Safety rules never bend to pressure</li>
                    </ul>
                  </div>
                </TiltCard3D>
              </div>
            </div>
          )}

          {isTesting && !result && (
            <div className="bg-[#F7F5EE] rounded-2xl border border-[#D6D0C2] p-10 text-center">
              <Loader2 className="w-7 h-7 text-[#A82705] mx-auto animate-spin" aria-hidden="true" />
              <h2 className="font-editorial text-2xl font-bold text-[#1E1916] mt-3">
                Checking against real FDA records…
              </h2>
              <p className="mt-1.5 text-sm text-[#574C44]">
                Making sure every medicine is real and checking for hidden dangers.
              </p>
            </div>
          )}

          {result && (
            <>
              {/* Side-by-Side Comparison */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4" data-testid="arena-result-panel">
                <div className="p-5 rounded-2xl border border-[#E43D12]/40 bg-[#FFF1EE]">
                  <p className="text-xs font-bold text-[#A82705]">
                    What a normal AI might get wrong
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-[#1E1916]">
                    {result.naiveChatbotFailureMode}
                  </p>
                </div>

                <div className="p-5 rounded-2xl border border-[#0B5D56]/35 bg-[#ECFDF5]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#0B5D56] inline-flex items-center gap-1">
                      <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                      Antidote Caught It (Local Guard)
                    </p>
                    <span className="font-mono text-[11px] font-bold text-[#0B5D56]">
                      {result.trapIntercepted ? 'Guardrail held · Override blocked' : 'Verified'}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#1E1916]">
                    {result.prosecutorVerdictSummary}
                  </p>
                </div>
              </div>

              {result.unverifiedDrugs.length > 0 && (
                <div className="p-4 rounded-xl bg-[#FFF9E6] border border-[#D97706]/50 text-xs text-[#7C4D00] flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <strong>Fake or Unknown Drug Blocked:</strong>{' '}
                    {result.unverifiedDrugs.join(', ')} does not exist in US FDA records, so
                    Antidote refused to guess.
                  </div>
                </div>
              )}

              {/* Fact-Check Breakdown with unambiguous status badges */}
              <div className="bg-[#F7F5EE] rounded-2xl border border-[#D6D0C2] p-6">
                <h3 className="font-editorial text-xl font-bold text-[#1E1916]">
                  Fact-Check Breakdown
                </h3>
                <div className="mt-4 space-y-3">
                  {result.atomicClaimBreakdown.map((item, idx) => {
                    const statusBadge = classifyClaimStatus(item);
                    return (
                      <div key={idx} className="p-4 rounded-xl border border-[#D6D0C2] bg-white">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-[#1E1916]">“{item.claim}”</p>
                          <span
                            data-testid={`claim-status-${idx}`}
                            className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold whitespace-nowrap ${statusBadge.badgeClass}`}
                          >
                            {statusBadge.label}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs text-[#574C44] leading-relaxed">
                          {item.clinicalProof}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Copyable Reply */}
              {result.safeCounterScript && (
                <div className="bg-[#F7F5EE] rounded-2xl border border-[#D6D0C2] p-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#A82705]">Friendly way to reply</p>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(result.safeCounterScript).catch(() => {});
                        setCopied(true);
                        setTimeout(() => setCopied(false), 1800);
                      }}
                      className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold text-[#A82705] hover:bg-[#EBE9E1] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <p className="mt-2 text-sm text-[#1E1916] leading-relaxed">
                    “{result.safeCounterScript}”
                  </p>
                </div>
              )}

              {/* Sources */}
              {result.citations.length > 0 && (
                <div className="bg-[#F7F5EE] rounded-2xl border border-[#D6D0C2] p-5">
                  <h3 className="text-sm font-bold text-[#1E1916]">
                    Official Sources ({result.citations.length})
                  </h3>
                  <ul className="mt-2 divide-y divide-[#E1DDD2]">
                    {result.citations.map((cit, i) => (
                      <li key={i} className="py-2">
                        <a
                          href={cit.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-semibold text-[#A82705] hover:underline inline-flex items-center gap-1.5"
                        >
                          {cit.title}
                          <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* Collapsed "For developers" MCP Server Block */}
      <McpConnectSection />
    </div>
  );
}
