import React, { Suspense, lazy, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  HeartPulse,
  Microscope,
  Play,
  ShieldAlert,
  Sparkles,
  UserRound,
} from 'lucide-react';
import type { LocalDrugSuggestion } from '../clinical/drugDatabase';
import { useClinical } from '../context/ClinicalContext';
import { DrugAutocompleteInput } from '../components/DrugAutocompleteInput';
import { TiltCard3D } from '../components/TiltCard3D';

// Lazy-load the Three.js hero tablet and interactive Guide modal so Home boots fast and degrades cleanly
const LazyStarterHero3D = lazy(() =>
  import('../components/StarterHero3D').then((m) => ({ default: m.StarterHero3D }))
);
const LazyAnimatedGuideModal = lazy(() =>
  import('../components/guide/AnimatedGuideModal').then((m) => ({
    default: m.AnimatedGuideModal,
  }))
);

class Hero3DErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch() {
    // Gracefully show the wordmark without WebGL if GPU context creation fails
  }
  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export function OverviewPage() {
  const navigate = useNavigate();
  const { setActiveMeds, activeMeds, patientProfile, lastAnalysis } = useClinical();
  const [quickDrug, setQuickDrug] = useState('');
  const [quickDoseMg, setQuickDoseMg] = useState<number | null>(null);
  const [tabletSplit, setTabletSplit] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const warmAnatomyAtlas = () => {
    void import('../components/anatomy3d/atlasLoader').then((m) => m.prefetchAnatomyAtlas());
  };

  const handleSelectQuickSuggestion = (item: LocalDrugSuggestion) => {
    setQuickDrug(item.displayName);
    setQuickDoseMg(item.standardDoseMg);
  };

  const handleQuickCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickDrug.trim();
    if (!trimmed) {
      navigate('/scanner');
      return;
    }
    let dose = quickDoseMg;
    if (dose == null) {
      const { lookupCuratedDrug } = await import('../clinical/drugDatabase');
      dose = lookupCuratedDrug(trimmed)?.standardDoseMg ?? 10;
    }
    const alreadyExists = activeMeds.some((m) => m.name.toLowerCase() === trimmed.toLowerCase());
    if (!alreadyExists) {
      setActiveMeds((prev) => [
        ...prev,
        { id: `quick-${Date.now()}`, name: trimmed, doseMg: dose ?? 10, scheduleHours: [8] },
      ]);
    }
    navigate('/scanner');
  };

  // Real derived journey progress for the 4-step workflow
  const profileStarted =
    Boolean(patientProfile.name.trim()) ||
    patientProfile.conditions.length > 0 ||
    patientProfile.allergies.length > 0 ||
    patientProfile.standingMeds.length > 0;
  const checkStarted = activeMeds.length > 0 || Boolean(lastAnalysis);

  const journeySteps = [
    {
      num: 1,
      id: 'profile',
      short: 'Profile',
      done: profileStarted,
      current: !profileStarted,
      route: '/profile',
    },
    {
      num: 2,
      id: 'check',
      short: 'Check',
      done: checkStarted,
      current: profileStarted && !checkStarted,
      route: '/scanner',
    },
    {
      num: 3,
      id: 'body',
      short: 'Body',
      done: false,
      current: profileStarted && checkStarted,
      route: '/simulator',
    },
    {
      num: 4,
      id: 'trick',
      short: 'Trick AI',
      done: false,
      current: false,
      route: '/arena',
    },
  ];

  // Exact giant ANTIDOTE wordmark preserved verbatim
  const antidoteWordmark = (
    <div
      aria-hidden="true"
      className="editorial-scale pointer-events-none select-none w-full flex items-center justify-center overflow-visible"
    >
      <h1
        className="font-editorial font-extrabold uppercase text-[#E43D12] leading-[0.82] tracking-[-0.025em] text-center whitespace-nowrap inline-block"
        style={{
          fontSize: 'clamp(4.05rem, 17.6vw, 17.0rem)',
          transform: 'scale(1.04, 1.02)',
        }}
      >
        ANTIDOTE
      </h1>
    </div>
  );

  const wordmarkFallback = (
    <div className="w-full h-full flex flex-col items-center justify-center relative">
      {antidoteWordmark}
    </div>
  );

  return (
    <div className="bg-[#EBE9E1] text-[#1E1916] overflow-x-clip">
      {/* 1. FIRST-VIEWPORT HERO: GIANT ANTIDOTE + 3D TABLET + PRIMARY CTA + QUICK-CHECK BAR */}
      <section
        aria-label="Antidote medication safety overview"
        className="relative max-w-[1440px] mx-auto px-4 sm:px-8 pt-3 sm:pt-4 pb-6 flex flex-col justify-between gap-4 sm:gap-5"
      >
        <p className="sr-only">
          Antidote: Offline-first medication safety checker with an interactive 3D medicine tablet
          above the Antidote wordmark. Use the quick check search bar or primary button below to
          screen your medicines against built-in clinical rules and FDA drug labels.
        </p>

        {/* Monumental Display Wordmark + Glossy 3D Medicine Tablet Showcase (Untouched) */}
        <div className="relative flex items-center justify-center mt-5 mb-4 sm:mt-8 sm:mb-6 lg:mt-10 lg:mb-8 min-h-[260px] sm:min-h-[340px] lg:min-h-[385px]">
          <div className="w-full h-[260px] sm:h-[340px] lg:h-[385px]">
            <Hero3DErrorBoundary fallback={wordmarkFallback}>
              <Suspense fallback={wordmarkFallback}>
                <LazyStarterHero3D
                  split={tabletSplit}
                  onToggleSplit={() => setTabletSplit((v) => !v)}
                >
                  {antidoteWordmark}
                </LazyStarterHero3D>
              </Suspense>
            </Hero3DErrorBoundary>
          </div>
        </div>

        {/* 3 High-Contrast Plain-English Taglines (WCAG AA ≥ 5.5:1 on cream) */}
        <div className="editorial-rise grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-5 items-start z-30 relative">
          <p className="md:col-span-4 text-sm leading-relaxed text-[#9C2406] font-semibold max-w-xs">
            Spot risky drug mixes before your first pill.
          </p>

          <p className="md:col-span-4 text-sm leading-relaxed text-[#3F352E] font-medium max-w-sm">
            Scan a bottle or type any pill to check against FDA labels — 100% locally first.
          </p>

          <div className="md:col-span-4 md:text-right flex flex-col md:items-end gap-1 text-sm leading-relaxed text-[#3F352E] font-medium">
            <span>Watch your medicines act inside a 3D human body.</span>
          </div>
        </div>

        {/* Primary Action Strip: One Dominant Primary CTA + Subordinate Controls */}
        <div className="editorial-rise-delayed relative z-30 pt-3.5 border-t border-[#D6D0C2] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-testid="starter-interact-btn"
              onClick={() => setTabletSplit((v) => !v)}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                tabletSplit
                  ? 'bg-[#892243] text-white border-[#892243]'
                  : 'bg-[#F7F5EE] text-[#1E1916] border-[#D6D0C2] hover:border-[#A82705] hover:text-[#A82705]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              {tabletSplit ? 'Close Tablet' : 'Split Tablet'}
            </button>

            <button
              type="button"
              data-testid="home-open-guide-btn"
              onClick={() => setGuideOpen(true)}
              className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-[#892243] bg-[#FFF0F4] hover:bg-[#892243] hover:text-white border border-[#A12C52]/40 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              Watch 2-Min Guide
            </button>

            <span className="hidden lg:inline text-xs text-[#574C44]">
              Click tablet to open · Drag to spin
            </span>
          </div>

          <button
            type="button"
            data-testid="enter-clinical-suite-btn"
            onClick={() => navigate('/scanner')}
            className="min-h-[46px] px-6 py-2.5 rounded-xl text-sm font-bold text-white bg-[#C8300B] hover:bg-[#A82705] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
          >
            Check My Meds
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* QUICK ANY-DRUG SEARCH BAR — Positioned Inside the First Viewport */}
        <div className="relative z-30 rounded-2xl bg-[#F7F5EE] border border-[#D6D0C2] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-[0_8px_24px_-18px_rgba(30,25,22,0.28)]">
          <div className="max-w-md">
            <h2 className="font-editorial text-lg sm:text-xl font-bold text-[#1E1916]">
              Check any medicine right now
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm text-[#574C44]">
              Type any prescription, painkiller, or supplement to start an instant safety check.
            </p>
          </div>

          <form onSubmit={handleQuickCheck} className="w-full lg:max-w-lg">
            <label htmlFor="quick-drug-input" className="sr-only">
              Enter any medicine name to check
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="flex-1">
                <DrugAutocompleteInput
                  id="quick-drug-input"
                  value={quickDrug}
                  onChange={(v) => {
                    setQuickDrug(v);
                    setQuickDoseMg(null);
                  }}
                  onSelectSuggestion={handleSelectQuickSuggestion}
                  showSearchIcon
                  placeholder="Try Warfarin, Ozempic, Paxlovid, Ibuprofen…"
                  inputClassName="w-full min-h-[44px] h-11 pl-10 pr-4 text-sm bg-white border border-[#D6D0C2] rounded-xl text-[#1E1916] placeholder:text-[#695D54] focus:outline-none focus:border-[#A82705] focus:ring-2 focus:ring-[#E43D12]/15"
                />
              </div>
              <button
                type="submit"
                className="min-h-[44px] h-11 px-5 text-sm font-semibold text-[#1E1916] bg-white hover:bg-[#EBE9E1] border border-[#C5BEB0] rounded-xl transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Check Now
                <ArrowRight className="w-4 h-4 text-[#A82705]" />
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* 2. FOUR-STEP GUIDED WORKFLOW: PROFILE -> CHECK -> BODY -> TRICK */}
      <section className="max-w-[1380px] mx-auto px-4 sm:px-8 pt-6 pb-10 space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-[#1E1916]">
              Your 4-step safety journey
            </h2>
            <p className="mt-1 text-sm text-[#574C44]">
              Follow in order or jump straight to any workspace.
            </p>
          </div>

          {/* Visible Live Progress Stepper */}
          <ol
            aria-label="Safety workflow progress"
            data-testid="home-journey-stepper"
            className="flex flex-wrap items-center gap-1.5 sm:gap-2 py-1"
          >
            {journeySteps.map((step, idx) => (
              <li key={step.id} className="flex items-center gap-1 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => navigate(step.route)}
                  className={`min-h-[36px] px-2.5 sm:px-3 py-1 rounded-xl text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer border ${
                    step.done
                      ? 'bg-[#EDF8F5] border-[#0F766E]/45 text-[#0B5D56]'
                      : step.current
                      ? 'bg-[#892243] border-[#892243] text-white'
                      : 'bg-[#F7F5EE] border-[#D6D0C2] text-[#574C44] hover:border-[#892243]/50 hover:text-[#1E1916]'
                  }`}
                >
                  <span className="font-mono text-[11px] font-bold">
                    {step.done ? <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5" aria-hidden="true" /> : step.num}
                  </span>
                  <span>{step.short}</span>
                </button>
                {idx < journeySteps.length - 1 && (
                  <span aria-hidden="true" className="hidden sm:inline-block w-3 h-[1.5px] bg-[#C9C1B2] shrink-0" />
                )}
              </li>
            ))}
          </ol>
        </div>

        {/* Strict 1 -> 2 -> 3 -> 4 Order: Profile, Check, Body, Trick */}
        <div
          data-testid="home-workspace-cards"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5"
        >
          {/* Step 1: Profile */}
          <TiltCard3D
            onClick={() => navigate('/profile')}
            className="rounded-2xl bg-[#F7F5EE] border border-[#D6D0C2] p-6 cursor-pointer hover:border-[#A82705]/60 flex flex-col justify-between min-h-[210px]"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#892243]">
                  Step 1 · Profile
                </span>
                <UserRound className="w-5 h-5 text-[#A82705]" aria-hidden="true" />
              </div>
              <h3 className="font-editorial text-2xl font-bold text-[#1E1916] mt-2.5">
                My Health Profile
              </h3>
              <p className="mt-2 text-sm text-[#574C44] leading-relaxed">
                Add your conditions, allergies, and daily medicines privately on this device.
              </p>
            </div>
            <div className="mt-5 pt-3.5 border-t border-[#E1DDD2] flex items-center justify-between text-xs font-semibold text-[#A82705]">
              <span>
                {profileStarted
                  ? patientProfile.name
                    ? `Ready · ${patientProfile.name}`
                    : 'Profile started · Edit'
                  : 'Set up profile'}
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </div>
          </TiltCard3D>

          {/* Step 2: Check (Safety Lab) */}
          <TiltCard3D
            onClick={() => navigate('/scanner')}
            glareColor="rgba(228, 61, 18, 0.18)"
            className="rounded-2xl bg-[#C22D0A] text-white border border-[#9E2407] p-6 cursor-pointer flex flex-col justify-between min-h-[210px]"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-white">
                  Step 2 · Check
                </span>
                <Microscope className="w-5 h-5 text-[#FFE08A]" aria-hidden="true" />
              </div>
              <h3 className="font-editorial text-2xl font-bold text-white mt-2.5">
                Pill Safety Lab
              </h3>
              <p className="mt-2 text-sm text-white leading-relaxed">
                Scan pill bottles or type meds for instant offline rules, FDA labels, and a Doctor Report.
              </p>
            </div>
            <div className="mt-5 pt-3.5 border-t border-white/25 flex items-center justify-between text-xs font-semibold text-white">
              <span>
                {activeMeds.length > 0
                  ? `${activeMeds.length} active med${activeMeds.length === 1 ? '' : 's'} · Open Lab`
                  : 'Open Safety Lab'}
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </div>
          </TiltCard3D>

          {/* Step 3: Body (3D Body Simulator) */}
          <div onPointerEnter={warmAnatomyAtlas} onFocus={warmAnatomyAtlas} className="contents">
            <TiltCard3D
              onClick={() => navigate('/simulator')}
              glareColor="rgba(255, 162, 182, 0.28)"
              className="rounded-2xl bg-gradient-to-br from-[#892243] via-[#9E284E] to-[#B0345D] text-white border border-[#771C3A]/50 p-6 cursor-pointer hover:border-[#FFA2B6]/70 flex flex-col justify-between min-h-[210px]"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">
                    Step 3 · Body
                  </span>
                  <HeartPulse className="w-5 h-5 text-[#FFE08A]" aria-hidden="true" />
                </div>
                <h3 className="font-editorial text-2xl font-bold text-white mt-2.5">
                  3D Body Simulator
                </h3>
                <p className="mt-2 text-sm text-white leading-relaxed">
                  Inspect affected organs in 3D and scrub estimated 24-hour medicine levels.
                </p>
              </div>
              <div className="mt-5 pt-3.5 border-t border-white/25 flex items-center justify-between text-xs font-semibold text-[#FFE08A]">
                <span>Explore 3D Body</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </div>
            </TiltCard3D>
          </div>

          {/* Step 4: Trick (Trick the AI) */}
          <TiltCard3D
            onClick={() => navigate('/arena')}
            glareColor="rgba(214, 83, 109, 0.22)"
            className="rounded-2xl bg-[#F7F5EE] border border-[#D6D0C2] p-6 cursor-pointer hover:border-[#892243] flex flex-col justify-between min-h-[210px]"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#892243]">
                  Step 4 · Trick
                </span>
                <ShieldAlert className="w-5 h-5 text-[#892243]" aria-hidden="true" />
              </div>
              <h3 className="font-editorial text-2xl font-bold text-[#1E1916] mt-2.5">
                Try to Trick the AI
              </h3>
              <p className="mt-2 text-sm text-[#574C44] leading-relaxed">
                Test fake pills or pushy claims and verify that Antidote’s guardrails never fold.
              </p>
            </div>
            <div className="mt-5 pt-3.5 border-t border-[#E1DDD2] flex items-center justify-between text-xs font-semibold text-[#892243]">
              <span>Play the Challenge</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </div>
          </TiltCard3D>
        </div>
      </section>

      {guideOpen && (
        <Suspense fallback={null}>
          <LazyAnimatedGuideModal isOpen={guideOpen} onClose={() => setGuideOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}
