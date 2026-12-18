import React from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Crosshair,
  ExternalLink,
  FileText,
  FlaskConical,
  Grid2x2,
  Moon,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Sunrise,
  Utensils,
  Volume2,
} from 'lucide-react';

type WorkbenchMiniTab =
  | 'alerts'
  | 'matrix'
  | 'schedule'
  | 'food'
  | 'burden'
  | 'sources'
  | 'benchmark';

interface GuideWorkbenchShowcaseProps {
  progress: number;
}

const WORKBENCH_TABS: Array<{
  id: WorkbenchMiniTab;
  label: string;
  count: number;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'alerts', label: 'Alerts & Guide', count: 2, Icon: ShieldAlert },
  { id: 'matrix', label: 'Risk Matrix', count: 1, Icon: Grid2x2 },
  { id: 'schedule', label: 'Safe Schedule', count: 1, Icon: CalendarClock },
  { id: 'food', label: 'Food & Alcohol', count: 3, Icon: Utensils },
  { id: 'burden', label: 'Burden & Swaps', count: 1, Icon: ArrowRightLeft },
  { id: 'sources', label: 'FDA Sources', count: 2, Icon: BookOpen },
  { id: 'benchmark', label: 'Accuracy Test', count: 30, Icon: FlaskConical },
];

/**
 * High-craft Clinical Workbench (all 7 real Safety Lab tabs) and One-Page Doctor & Pharmacist
 * Clinical Handoff Receipt rendered inside Scene 4 of the Antidote Guide.
 */
export function GuideWorkbenchShowcase({ progress }: GuideWorkbenchShowcaseProps) {
  const activeTab: WorkbenchMiniTab =
    progress < 0.08
      ? 'alerts'
      : progress < 0.3
      ? 'matrix'
      : progress < 0.43
      ? 'schedule'
      : progress < 0.54
      ? 'food'
      : progress < 0.72
      ? 'burden'
      : progress < 0.8
      ? 'sources'
      : 'benchmark';

  const matrixFocused = progress >= 0.18;
  const scheduleApplied = progress >= 0.37;
  const swapped = progress >= 0.65;
  const reportBtnActive = progress >= 0.81 && progress < 0.86;
  const showDoctorReport = progress >= 0.84 && progress < 0.94;

  return (
    <div className="relative w-full h-full px-4 sm:px-6 pt-3 pb-16 flex flex-col gap-2.5 bg-[#EBE9E1]">
      {/* 1. SIGNATURE TWO-TONE CAPSULE REGIMEN BAR (Echoes ScannerPage.tsx) */}
      <div className="rounded-2xl bg-[#FBF9F4] border border-[#D6D0C2] px-3.5 py-2 flex items-center justify-between gap-2 shadow-[0_2px_10px_-6px_rgba(30,25,22,0.16)]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-editorial text-xs sm:text-sm font-bold text-[#1E1916] shrink-0">
            Your Medicines
          </span>
          <span className="hidden md:inline text-[11px] font-mono text-[#695D54] tabular-nums shrink-0">
            2 active
          </span>

          {/* Two-tone split capsule: Warfarin */}
          <span className="inline-flex items-stretch rounded-full border border-[#D6D0C2] overflow-hidden bg-white text-[11px] shrink-0">
            <span className="px-2.5 py-0.5 font-semibold text-[#1E1916]">Warfarin</span>
            <span className="px-2 py-0.5 bg-[#FFF0F4] border-l border-[#F3C6D3] font-mono tabular-nums text-[#892243]">
              5 mg
            </span>
          </span>

          {/* Two-tone split capsule: Ibuprofen -> Swaps smoothly to Acetaminophen */}
          <span
            className={`inline-flex items-stretch rounded-full border overflow-hidden bg-white text-[11px] shrink-0 transition-colors duration-150 ${
              swapped ? 'border-[#0F766E]/60 shadow-[0_0_0_2px_rgba(15,118,110,0.12)]' : 'border-[#E43D12]/55'
            }`}
          >
            <span
              className={`px-2.5 py-0.5 font-semibold transition-colors duration-150 ${
                swapped ? 'text-[#0F766E]' : 'text-[#C5320D]'
              }`}
            >
              {swapped ? 'Acetaminophen' : 'Ibuprofen'}
            </span>
            <span
              className={`px-2 py-0.5 border-l font-mono tabular-nums transition-colors duration-150 ${
                swapped
                  ? 'bg-[#EDF8F5] border-[#96D7C6] text-[#0F766E]'
                  : 'bg-[#FFF1EE] border-[#F6C4B8] text-[#C5320D]'
              }`}
            >
              {swapped ? '500 mg' : '400 mg'}
            </span>
          </span>
        </div>

        <span
          data-guide-target="guide-target-workbench-doctor-report"
          className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors duration-150 ${
            reportBtnActive || showDoctorReport
              ? 'bg-[#A12C52] text-white shadow-sm'
              : 'bg-[#FFF0F4] border border-[#A12C52]/35 text-[#892243]'
          }`}
        >
          <Printer className="w-3.5 h-3.5" />
          Doctor Report
        </span>
      </div>

      {/* 2. ELEVATED CLINICAL WORKBENCH SHELL */}
      <div className="flex-1 min-h-0 rounded-3xl bg-[#FBF9F4] border border-[#D6D0C2] shadow-[0_14px_34px_-20px_rgba(30,25,22,0.28)] overflow-hidden flex flex-col">
        {/* Calibrated Top Accent Hairline (transitions from Crimson to Clinical Teal upon safer swap) */}
        <div
          className={`h-1 w-full shrink-0 transition-colors duration-150 ${
            swapped
              ? 'bg-gradient-to-r from-[#0F766E] via-[#14B8A6] to-[#0F766E]'
              : 'bg-gradient-to-r from-[#892243] via-[#E43D12] to-[#A12C52]'
          }`}
        />

        {/* Editorial Workbench Header + Inline Calibration Readout */}
        <div className="px-4 sm:px-5 pt-2.5 pb-2 flex flex-wrap items-center justify-between gap-2 bg-[#F7F5EE]/75 border-b border-[#E5DFD3]">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-8 h-8 rounded-xl border font-mono text-sm font-extrabold flex items-center justify-center shrink-0 transition-colors duration-150 ${
                swapped
                  ? 'bg-[#EDF8F5] border-[#96D7C6] text-[#0F766E]'
                  : 'bg-[#FFF1EE] border-[#E43D12]/45 text-[#C5320D]'
              }`}
            >
              {swapped ? 'A' : 'X'}
            </div>
            <div className="min-w-0">
              <div className="flex items-baseline gap-2.5">
                <p className="font-editorial text-base sm:text-lg font-extrabold text-[#1E1916] leading-tight">
                  Clinical Workbench
                </p>
                <span className="text-[11px] text-[#695D54] hidden sm:inline">
                  Grade{' '}
                  <strong
                    className={`font-mono font-bold ${swapped ? 'text-[#0F766E]' : 'text-[#C5320D]'}`}
                  >
                    {swapped ? 'A · Clear' : 'X · Avoid'}
                  </strong>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  ACB load <strong className="font-mono text-[#1E1916] tabular-nums">0</strong>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  270-drug offline engine
                </span>
              </div>
            </div>
          </div>

          <div className="text-[10px] sm:text-[11px] font-mono tabular-nums text-[#695D54] flex items-center gap-2 shrink-0">
            <span>eGFR 52</span>
            <span aria-hidden="true">·</span>
            <span className={swapped ? 'text-[#0F766E] font-bold' : 'text-[#C5320D] font-bold'}>
              {swapped ? '0 critical alerts' : '1 critical alert'}
            </span>
          </div>
        </div>

        {/* ALL 7 REAL WORKBENCH TABS — Recessed Rail with Crisp Raised Active Tab */}
        <div className="px-2.5 sm:px-4 pt-1.5 bg-[#F2EEE5] border-b border-[#D6D0C2] shrink-0">
          <div className="flex items-center justify-between gap-0.5 overflow-hidden">
            {WORKBENCH_TABS.map(({ id, label, count, Icon }) => {
              const active = activeTab === id;
              const liveCount = id === 'alerts' && swapped ? 0 : count;
              return (
                <div
                  key={id}
                  data-guide-target={`guide-target-workbench-tab-${id}`}
                  className={`relative px-2 sm:px-2.5 py-1.5 text-[10px] sm:text-[11px] font-semibold inline-flex items-center gap-1 rounded-t-xl whitespace-nowrap transition-colors duration-150 border-t border-x ${
                    active
                      ? 'bg-[#FBF9F4] text-[#892243] border-[#D6D0C2] -mb-[1px] pb-[7px] shadow-[0_-2px_6px_-4px_rgba(30,25,22,0.14)]'
                      : 'border-transparent text-[#574C44]'
                  }`}
                >
                  <Icon
                    className={`w-3 h-3 shrink-0 ${active ? 'text-[#E43D12]' : 'text-[#8E8176]'}`}
                  />
                  <span>{label}</span>
                  <span
                    className={`font-mono tabular-nums text-[9px] ${
                      active ? 'text-[#E43D12] font-bold' : 'text-[#8E8176]'
                    }`}
                  >
                    {liveCount}
                  </span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-2 top-0 h-[2px] rounded-full bg-[#A12C52]"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* 3. RICH, FULL-STAGE TAB CONTENT PANELS (Zero Empty Void!) */}
        <div className="flex-1 min-h-0 p-3.5 sm:p-5 flex flex-col justify-between bg-[#FBF9F4] overflow-hidden">
          {activeTab === 'alerts' && (
            <div className="h-full grid grid-cols-12 gap-4 items-stretch">
              {/* Left 7 cols: Structured Safety Alerts */}
              <div className="col-span-7 flex flex-col justify-between pr-1">
                <div>
                  <div className="flex items-baseline justify-between pb-2 border-b border-[#E5DFD3]">
                    <p className="font-editorial text-sm sm:text-base font-bold text-[#1E1916]">
                      What to watch out for
                    </p>
                    <span className="font-mono text-[10px] tabular-nums text-[#C5320D] font-bold">
                      2 findings
                    </span>
                  </div>

                  <div className="py-2.5 border-b border-[#ECE7DD] space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs sm:text-sm font-bold text-[#1E1916]">
                        Warfarin + Ibuprofen — Major GI Bleeding Risk
                      </p>
                      <span className="font-mono text-[10px] font-bold text-[#C5320D] shrink-0">
                        High Danger
                      </span>
                    </div>
                    <p className="text-[11px] text-[#695D54] leading-snug">
                      Dual antiplatelet and stomach-lining erosion sharply elevates internal bleeding risk.
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <p className="text-[11px] font-semibold text-[#C5320D]">
                        What to do: Avoid NSAIDs · Ask about Acetaminophen
                      </p>
                      <span className="px-2.5 py-1 rounded-lg border border-[#A12C52]/45 bg-white text-[#892243] text-[10px] font-semibold inline-flex items-center gap-1 shrink-0">
                        <Crosshair className="w-3 h-3" />
                        See in Body · Stomach
                      </span>
                    </div>
                  </div>

                  <div className="pt-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#1E1916]">
                        Ibuprofen + Chronic Kidney Disease (eGFR 52)
                      </p>
                      <span className="font-mono text-[10px] font-bold text-[#8F5F00] shrink-0">
                        Caution · Renal Rule
                      </span>
                    </div>
                    <p className="text-[11px] text-[#695D54] leading-snug">
                      NSAIDs narrow kidney blood flow and can worsen eGFR when kidney reserve is reduced.
                    </p>
                  </div>
                </div>

                <p className="text-[10px] font-mono text-[#8E8176] pt-2 border-t border-[#ECE7DD]">
                  Source: Built-in 270-drug rules · Official US OpenFDA Drug Labels
                </p>
              </div>

              {/* Right 5 cols: Plain-English Voice Guide & Doctor Questions */}
              <div className="col-span-5 border-l border-[#E5DFD3] pl-4 flex flex-col justify-between">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-editorial text-sm font-bold text-[#1E1916]">
                      Plain-English Summary
                    </p>
                    <span className="px-2 py-1 rounded-lg bg-[#A12C52] text-white text-[10px] font-semibold inline-flex items-center gap-1">
                      <Volume2 className="w-3 h-3" />
                      Listen
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-white border border-[#E5DFD3] text-[11px] text-[#1E1916] leading-relaxed">
                    “Taking Ibuprofen with Warfarin raises your risk of stomach bleeding and strains your kidneys. Ask your doctor before taking these together.”
                  </div>
                </div>

                <div className="pt-2.5 border-t border-[#E5DFD3] space-y-1.5">
                  <p className="text-[11px] font-bold text-[#892243]">Ask your doctor</p>
                  <ol className="list-decimal pl-4 space-y-1 text-[11px] text-[#1E1916] leading-snug">
                    <li>Can I switch Ibuprofen to Acetaminophen for pain?</li>
                    <li>Should we check my INR and kidney eGFR sooner?</li>
                  </ol>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'matrix' && (
            <div className="h-full grid grid-cols-12 gap-5 items-stretch">
              {/* Left 7 cols: Full 3x3 Lexi A–X Pairwise Matrix */}
              <div className="col-span-7 flex flex-col justify-between">
                <div>
                  <div className="flex items-baseline justify-between pb-2 border-b border-[#E5DFD3] mb-2">
                    <p className="font-editorial text-sm sm:text-base font-bold text-[#1E1916]">
                      Pairwise A–X Interaction Matrix
                    </p>
                    <span className="font-mono text-[10px] text-[#695D54]">
                      Click any cell to inspect
                    </span>
                  </div>

                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#D6D0C2] text-[11px] text-[#695D54]">
                        <th className="py-1.5 pr-2 text-left font-semibold">Medicine Pair</th>
                        <th className="py-1.5 px-1.5 text-center font-semibold text-[#1E1916]">
                          Warfarin
                        </th>
                        <th className="py-1.5 px-1.5 text-center font-semibold text-[#1E1916]">
                          Ibuprofen
                        </th>
                        <th className="py-1.5 px-1.5 text-center font-semibold text-[#1E1916]">
                          Calcium
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECE7DD]">
                      <tr>
                        <td className="py-2 pr-2 font-semibold text-[#1E1916]">Warfarin</td>
                        <td className="py-1.5 px-1.5 text-center">
                          <div className="py-1.5 rounded-xl bg-[#EFECE3] font-mono text-[#8E8176]">
                            —
                          </div>
                        </td>
                        <td className="py-1.5 px-1.5 text-center">
                          <div
                            className={`py-1.5 rounded-xl font-mono font-extrabold tabular-nums transition-all duration-200 ${
                              matrixFocused
                                ? 'bg-[#E43D12] text-white ring-2 ring-[#A12C52] ring-offset-2 ring-offset-[#FBF9F4] scale-[1.04] shadow-sm'
                                : 'bg-[#FFF1EE] border border-[#E43D12]/50 text-[#C5320D]'
                            }`}
                          >
                            X
                          </div>
                        </td>
                        <td className="py-1.5 px-1.5 text-center">
                          <div className="py-1.5 rounded-xl bg-[#EDF8F5] border border-[#96D7C6] font-mono font-bold text-[#0F766E]">
                            A
                          </div>
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-2 font-semibold text-[#1E1916]">Ibuprofen</td>
                        <td className="py-1.5 px-1.5 text-center">
                          <div className="py-1.5 rounded-xl bg-[#FFF1EE] border border-[#E43D12]/50 font-mono font-extrabold text-[#C5320D]">
                            X
                          </div>
                        </td>
                        <td className="py-1.5 px-1.5 text-center">
                          <div className="py-1.5 rounded-xl bg-[#EFECE3] font-mono text-[#8E8176]">
                            —
                          </div>
                        </td>
                        <td className="py-1.5 px-1.5 text-center">
                          <div className="py-1.5 rounded-xl bg-[#EDF8F5] border border-[#96D7C6] font-mono font-bold text-[#0F766E]">
                            A
                          </div>
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-2 font-semibold text-[#1E1916]">Calcium</td>
                        <td className="py-1.5 px-1.5 text-center">
                          <div className="py-1.5 rounded-xl bg-[#EDF8F5] border border-[#96D7C6] font-mono font-bold text-[#0F766E]">
                            A
                          </div>
                        </td>
                        <td className="py-1.5 px-1.5 text-center">
                          <div className="py-1.5 rounded-xl bg-[#FFF8E5] border border-[#E5B84B] font-mono font-bold text-[#8F5F00]">
                            C
                          </div>
                        </td>
                        <td className="py-1.5 px-1.5 text-center">
                          <div className="py-1.5 rounded-xl bg-[#EFECE3] font-mono text-[#8E8176]">
                            —
                          </div>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Duplicate Therapy Check + Exact Lexi Legend */}
                <div className="space-y-1.5 pt-2 border-t border-[#ECE7DD]">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[#1E1916]">Duplicate Therapy Check</span>
                    <span className="font-mono text-[10px] font-bold text-[#0F766E]">
                      0 duplicate drug classes
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#695D54]">
                    <span>
                      <strong className="font-mono text-[#C5320D]">X</strong> Avoid
                    </span>
                    <span>
                      <strong className="font-mono text-[#8F5F00]">D</strong> Modify therapy
                    </span>
                    <span>
                      <strong className="font-mono text-[#A12C52]">C</strong> Monitor
                    </span>
                    <span>
                      <strong className="font-mono text-[#0F766E]">A</strong> Clear
                    </span>
                  </div>
                </div>
              </div>

              {/* Right 5 cols: Crisp Clinical Pair Inspector */}
              <div className="col-span-5 border-l border-[#E5DFD3] pl-4 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-extrabold text-[#C5320D]">
                      Rating X · Avoid Combination
                    </span>
                    <span className="font-mono text-[10px] text-[#695D54]">FDA Boxed</span>
                  </div>
                  <p className="font-editorial text-lg font-extrabold text-[#1E1916] leading-tight">
                    Warfarin + Ibuprofen
                  </p>
                  <p className="text-xs font-semibold text-[#1E1916]">
                    Major gastrointestinal bleeding &amp; INR spike
                  </p>
                  <p className="text-[11px] text-[#695D54] leading-relaxed">
                    Ibuprofen inhibits COX-1 platelet aggregation and weakens the protective gastric mucosa while Warfarin blocks clotting factor synthesis.
                  </p>
                  <div className="pt-1.5 border-t border-[#ECE7DD] flex items-center justify-between text-[10px] font-mono text-[#695D54]">
                    <span>Affected organs</span>
                    <strong className="text-[#892243]">Stomach · Kidneys · Blood</strong>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-[#FFF1EE] border border-[#E43D12]/35 space-y-0.5">
                  <p className="text-[10px] font-mono font-bold text-[#C5320D]">Clinical Guidance</p>
                  <p className="text-[11px] font-semibold text-[#1E1916] leading-snug">
                    Avoid NSAIDs altogether; discuss Acetaminophen 500 mg with your prescriber.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'schedule' && (
            <div className="h-full flex flex-col justify-between gap-3">
              {/* Top Action Header */}
              <div className="flex items-center justify-between gap-3 pb-2 border-b border-[#E5DFD3]">
                <div>
                  <p className="font-editorial text-sm sm:text-base font-bold text-[#1E1916]">
                    Conflict-Free 24-Hour Dosing Plan
                  </p>
                  <p className="text-[11px] text-[#695D54]">
                    Spaces clashing pills apart and aligns every dose with meals and sleep.
                  </p>
                </div>
                <span
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-all duration-300 ${
                    scheduleApplied
                      ? 'bg-[#0F766E] text-white shadow-sm'
                      : 'bg-[#E43D12] text-white'
                  }`}
                >
                  {scheduleApplied ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <CalendarClock className="w-3.5 h-3.5" />
                  )}
                  {scheduleApplied ? 'Schedule Applied' : 'Apply Safe Schedule'}
                </span>
              </div>

              {/* 24-Hour Visual Separation Ruler */}
              <div className="rounded-2xl bg-white border border-[#E5DFD3] px-4 py-3 space-y-2">
                <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[#8E8176]">
                  <span>06:00 Dawn</span>
                  <span className="text-[#0F766E] font-bold">
                    {scheduleApplied ? '✓ 5h Safe Absorption Gap Enforced' : 'Auto-Spacing 4h+ Window'}
                  </span>
                  <span>22:00 Night</span>
                </div>
                <div className="relative h-6 flex items-center">
                  <div className="w-full h-1.5 rounded-full bg-[#EFECE3]" />
                  {/* Safe Gap Bridge */}
                  <div
                    className={`absolute left-[14%] right-[46%] h-1.5 rounded-full transition-colors duration-300 ${
                      scheduleApplied ? 'bg-[#96D7C6]' : 'bg-[#F3C6D3]'
                    }`}
                  />
                  {/* Nodes */}
                  <div className="absolute left-[12%] -translate-x-1/2 flex flex-col items-center">
                    <span className="w-3.5 h-3.5 rounded-full bg-[#A12C52] border-2 border-white shadow-xs" />
                  </div>
                  <div
                    className={`absolute -translate-x-1/2 flex flex-col items-center transition-all duration-500 ${
                      scheduleApplied ? 'left-[54%]' : 'left-[22%]'
                    }`}
                  >
                    <span
                      className={`w-3.5 h-3.5 rounded-full border-2 border-white shadow-xs ${
                        scheduleApplied ? 'bg-[#0F766E]' : 'bg-[#E43D12]'
                      }`}
                    />
                  </div>
                  <div className="absolute left-[84%] -translate-x-1/2 flex flex-col items-center">
                    <span className="w-3.5 h-3.5 rounded-full bg-[#892243] border-2 border-white shadow-xs" />
                  </div>
                </div>
              </div>

              {/* 3-Column Pictographic Daily Picture Guide */}
              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div className="p-3 rounded-2xl bg-white border border-[#E5DFD3] space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-mono font-bold text-[#A12C52]">
                    <span className="inline-flex items-center gap-1">
                      <Sunrise className="w-3.5 h-3.5" />
                      07:00
                    </span>
                    <span className="text-[#695D54]">Morning</span>
                  </div>
                  <p className="font-bold text-[#1E1916] text-xs">Levothyroxine · 50 mcg</p>
                  <p className="text-[10px] text-[#695D54]">Empty stomach · 60 min pre-meal</p>
                </div>

                <div
                  className={`p-3 rounded-2xl border space-y-1 transition-colors duration-300 ${
                    scheduleApplied
                      ? 'bg-[#EDF8F5] border-[#96D7C6]'
                      : 'bg-[#FFF8E5] border-[#E5B84B]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono font-bold">
                    <span
                      className={`inline-flex items-center gap-1 ${
                        scheduleApplied ? 'text-[#0F766E]' : 'text-[#8F5F00]'
                      }`}
                    >
                      <Sun className="w-3.5 h-3.5" />
                      {scheduleApplied ? '12:00' : '08:00 → 12:00'}
                    </span>
                    <span className="text-[#695D54]">Midday</span>
                  </div>
                  <p className="font-bold text-[#1E1916] text-xs">Calcium · 500 mg</p>
                  <p className="text-[10px] text-[#695D54]">
                    {scheduleApplied ? 'Spaced 5h · Zero absorption block' : 'Moved away from thyroid pill'}
                  </p>
                </div>

                <div className="p-3 rounded-2xl bg-white border border-[#E5DFD3] space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-mono font-bold text-[#892243]">
                    <span className="inline-flex items-center gap-1">
                      <Moon className="w-3.5 h-3.5" />
                      20:00
                    </span>
                    <span className="text-[#695D54]">Evening</span>
                  </div>
                  <p className="font-bold text-[#1E1916] text-xs">Warfarin · 5 mg</p>
                  <p className="text-[10px] text-[#695D54]">Same time daily · Steady INR</p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'food' && (
            <div className="h-full flex flex-col justify-between">
              <div className="flex items-baseline justify-between pb-2 border-b border-[#E5DFD3]">
                <p className="font-editorial text-sm sm:text-base font-bold text-[#1E1916]">
                  Food, Alcohol &amp; Lifestyle Conflicts
                </p>
                <span className="font-mono text-[10px] text-[#695D54]">3 active checks</span>
              </div>

              <div className="divide-y divide-[#ECE7DD] flex-1 flex flex-col justify-evenly">
                <div className="py-2 flex items-start justify-between gap-4">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 text-[#C5320D] shrink-0" />
                      <p className="text-xs sm:text-sm font-bold text-[#1E1916]">
                        Alcohol + Warfarin / Ibuprofen
                      </p>
                    </div>
                    <p className="text-[11px] text-[#695D54] pl-5.5">
                      Alters liver CYP2C9 clearance and directly irritates the stomach lining.
                    </p>
                    <p className="text-[11px] font-semibold text-[#1E1916] pl-5.5">
                      What to do: Avoid alcohol or strictly limit while on blood thinners.
                    </p>
                  </div>
                  <span className="text-[10px] font-mono font-bold text-[#C5320D] whitespace-nowrap shrink-0">
                    Avoid · High Risk
                  </span>
                </div>

                <div className="py-2 flex items-start justify-between gap-4">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <Utensils className="w-3.5 h-3.5 text-[#8F5F00] shrink-0" />
                      <p className="text-xs sm:text-sm font-bold text-[#1E1916]">
                        Vitamin K Leafy Greens (Spinach, Kale, Broccoli)
                      </p>
                    </div>
                    <p className="text-[11px] text-[#695D54] pl-5.5">
                      Sudden surges in dietary Vitamin K can counteract Warfarin and drop INR.
                    </p>
                    <p className="text-[11px] font-semibold text-[#1E1916] pl-5.5">
                      What to do: Keep weekly portions steady rather than cutting greens out.
                    </p>
                  </div>
                  <span className="text-[10px] font-mono font-bold text-[#8F5F00] whitespace-nowrap shrink-0">
                    Keep Consistent
                  </span>
                </div>

                <div className="py-2 flex items-start justify-between gap-4">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <CalendarClock className="w-3.5 h-3.5 text-[#A12C52] shrink-0" />
                      <p className="text-xs sm:text-sm font-bold text-[#1E1916]">
                        Calcium-Fortified Juices &amp; Antacids
                      </p>
                    </div>
                    <p className="text-[11px] text-[#695D54] pl-5.5">
                      Polyvalent minerals bind oral medicines in the GI tract and reduce absorption.
                    </p>
                  </div>
                  <span className="text-[10px] font-mono font-bold text-[#A12C52] whitespace-nowrap shrink-0">
                    Space 2–4h Apart
                  </span>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'burden' && (
            <div className="h-full grid grid-cols-12 gap-5 items-stretch">
              {/* Left 6 cols: Signature 4-Axis Live Cumulative Burden Meters */}
              <div className="col-span-6 flex flex-col justify-between">
                <div className="flex items-baseline justify-between pb-2 border-b border-[#E5DFD3]">
                  <p className="font-editorial text-sm sm:text-base font-bold text-[#1E1916]">
                    Cumulative Multi-Drug Burden
                  </p>
                  <span
                    className={`font-mono text-[10px] font-bold tabular-nums ${
                      swapped ? 'text-[#0F766E]' : 'text-[#C5320D]'
                    }`}
                  >
                    {swapped ? 'All Low' : '2 Elevated'}
                  </span>
                </div>

                <div className="space-y-2.5 py-1 flex-1 flex flex-col justify-evenly">
                  {[
                    {
                      label: 'GI Bleeding Load',
                      score: swapped ? 1 : 3,
                      max: 3,
                      pct: swapped ? 30 : 94,
                      level: swapped ? 'Low' : 'High',
                      note: swapped ? 'Warfarin (+1)' : 'Warfarin (+2) · Ibuprofen (+1)',
                    },
                    {
                      label: 'Kidney Strain (eGFR 52)',
                      score: swapped ? 0 : 2,
                      max: 3,
                      pct: swapped ? 8 : 68,
                      level: swapped ? 'Clear' : 'Moderate',
                      note: swapped ? 'No nephrotoxic load' : 'Ibuprofen NSAID vasoconstriction (+2)',
                    },
                    {
                      label: 'Anticholinergic (ACB)',
                      score: 0,
                      max: 3,
                      pct: 8,
                      level: 'Low',
                      note: 'Zero memory / sedation burden',
                    },
                    {
                      label: 'QT Rhythm Prolongation',
                      score: 0,
                      max: 3,
                      pct: 8,
                      level: 'Clear',
                      note: 'No cardiac rhythm overlap',
                    },
                  ].map((axis) => {
                    const isHigh = axis.level === 'High';
                    const isMod = axis.level === 'Moderate';
                    const barColor = isHigh
                      ? 'bg-[#E43D12]'
                      : isMod
                      ? 'bg-[#EFB11D]'
                      : 'bg-[#0F766E]';
                    const textColor = isHigh
                      ? 'text-[#C5320D]'
                      : isMod
                      ? 'text-[#8F5F00]'
                      : 'text-[#0F766E]';
                    return (
                      <div key={axis.label} className="space-y-1">
                        <div className="flex items-baseline justify-between text-[11px]">
                          <span className="font-bold text-[#1E1916]">{axis.label}</span>
                          <span className={`font-mono font-bold tabular-nums ${textColor}`}>
                            {axis.score} / {axis.max}+ · {axis.level}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#E5DFD3] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                            style={{ width: `${axis.pct}%` }}
                          />
                        </div>
                        <p className="text-[10px] font-mono text-[#695D54]">{axis.note}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right 6 cols: Patient-Verified 1-Click Safer Alternative */}
              <div className="col-span-6 border-l border-[#E5DFD3] pl-5 flex flex-col justify-between">
                <div className="space-y-2.5">
                  <div className="pb-2 border-b border-[#E5DFD3]">
                    <p className="font-editorial text-sm sm:text-base font-bold text-[#1E1916]">
                      Safer Alternatives to Discuss
                    </p>
                    <p className="text-[10px] text-[#695D54]">
                      Pre-checked against your Sulfa allergy, eGFR 52, and Warfarin
                    </p>
                  </div>

                  <div
                    className={`p-3.5 rounded-2xl border space-y-2.5 transition-all duration-300 ${
                      swapped
                        ? 'bg-[#EDF8F5] border-[#0F766E]/55 shadow-xs'
                        : 'bg-white border-[#E5DFD3]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs sm:text-sm font-bold text-[#1E1916]">
                        Ibuprofen →{' '}
                        <span className="text-[#0F766E]">Acetaminophen (500 mg)</span>
                      </p>
                      <span
                        className={`font-mono text-[10px] font-bold tabular-nums ${
                          swapped ? 'text-[#0F766E]' : 'text-[#C5320D]'
                        }`}
                      >
                        Alerts {swapped ? '0 (Cleared)' : '1 → 0'}
                      </span>
                    </div>

                    <div className="space-y-1 text-[11px] text-[#695D54]">
                      <p className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                        Eliminates NSAID gastric bleeding &amp; kidney strain
                      </p>
                      <p className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                        No Sulfa allergy conflict · Verified for Age 68
                      </p>
                    </div>

                    <div className="pt-1 flex items-center justify-between gap-2">
                      <span
                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all duration-300 ${
                          swapped
                            ? 'bg-[#0F766E] text-white'
                            : 'bg-[#A12C52] text-white shadow-xs'
                        }`}
                      >
                        {swapped ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                        )}
                        {swapped ? 'Swapped & Re-Verified' : 'Try Safer Swap'}
                      </span>
                      {swapped && (
                        <span className="text-[11px] font-semibold text-[#0F766E]">
                          Grade X → A
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <p className="text-[10px] text-[#695D54] pt-2 border-t border-[#ECE7DD]">
                  Always confirm any medication switch with your prescribing doctor or pharmacist.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'sources' && (
            <div className="h-full flex flex-col justify-between gap-3">
              <div className="flex items-baseline justify-between pb-2 border-b border-[#E5DFD3]">
                <p className="font-editorial text-sm sm:text-base font-bold text-[#1E1916]">
                  Official US FDA &amp; DailyMed Drug Labels
                </p>
                <span className="font-mono text-[10px] text-[#0F766E] font-bold">
                  2 Verified Citations
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3.5 flex-1 items-stretch">
                <div className="p-3.5 rounded-2xl bg-white border border-[#E5DFD3] flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold text-[#C5320D]">
                        FDA Boxed Warning · Sec. 7
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#0F766E]" />
                    </div>
                    <p className="font-editorial text-sm font-bold text-[#1E1916]">
                      WARFARIN SODIUM Tablet
                    </p>
                    <p className="text-[11px] text-[#695D54] leading-relaxed">
                      “Concomitant use of NSAIDs increases risk of serious gastrointestinal bleeding; monitor INR closely or choose a non-NSAID analgesic.”
                    </p>
                  </div>
                  <p className="font-mono text-[10px] text-[#0F766E] pt-2 border-t border-[#F0ECE3]">
                    OpenFDA SPL · DailyMed Verified
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-white border border-[#E5DFD3] flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold text-[#8F5F00]">
                        FDA Warnings · Renal &amp; GI
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#0F766E]" />
                    </div>
                    <p className="font-editorial text-sm font-bold text-[#1E1916]">
                      IBUPROFEN 400 mg Tablet
                    </p>
                    <p className="text-[11px] text-[#695D54] leading-relaxed">
                      “NSAIDs cause an increased risk of serious GI adverse events and renal toxicity in patients taking oral anticoagulants or with CKD.”
                    </p>
                  </div>
                  <p className="font-mono text-[10px] text-[#0F766E] pt-2 border-t border-[#F0ECE3]">
                    OpenFDA SPL · DailyMed Verified
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'benchmark' && (
            <div className="h-full grid grid-cols-12 gap-5 items-center">
              <div className="col-span-5 space-y-2">
                <p className="text-[11px] font-semibold text-[#892243]">
                  Live Offline Verification Suite
                </p>
                <p className="font-editorial text-lg font-extrabold text-[#1E1916] leading-tight">
                  Engine Accuracy Test
                </p>
                <div className="flex items-baseline gap-2.5 pt-1 font-mono tabular-nums">
                  <span className="text-4xl font-extrabold text-[#0F766E] leading-none">28/30</span>
                  <span className="text-xs font-bold text-[#1E1916]">93.3% Pass</span>
                </div>
                <p className="text-[11px] text-[#695D54] leading-relaxed">
                  Zero dangerous drug combinations shown clear. Real edge-case misses are disclosed openly.
                </p>
              </div>

              <div className="col-span-7 border-l border-[#E5DFD3] pl-5 space-y-2.5">
                {[
                  { label: 'Core Drug–Drug Clashes', score: '12 / 12', pct: 100 },
                  { label: 'Allergy & Renal/Liver Rules', score: '8 / 8', pct: 100 },
                  { label: 'Unseen FDA Holdout Pairs', score: '8 / 10', pct: 80 },
                ].map((row) => (
                  <div key={row.label} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-[#1E1916]">{row.label}</span>
                      <span className="font-mono font-bold tabular-nums text-[#0F766E]">
                        {row.score}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#E5DFD3] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#0F766E]"
                        style={{ width: `${row.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
                <div className="pt-1 flex items-center gap-1.5 text-[11px] font-semibold text-[#0F766E]">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>0 false-negative high-danger clashes across all 30 clinical cases</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 4. ELEVATED ONE-PAGE DOCTOR & PHARMACIST CLINICAL RECEIPT OVERLAY */}
      {showDoctorReport && (
        <div className="absolute inset-0 z-20 bg-[#181110]/42 backdrop-blur-[2px] flex items-center justify-center px-4 sm:px-10 pt-4 pb-16">
          <div className="w-full max-w-[680px] rounded-2xl bg-white border border-[#D6D0C2] shadow-[0_26px_60px_-14px_rgba(24,17,16,0.55)] overflow-hidden flex flex-col">
            {/* Authentic DoctorReportModal Top Action Bar */}
            <div className="px-4 py-2.5 bg-[#EBE9E1] border-b border-[#D6D0C2] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#892243]">
                <FileText className="w-4 h-4 shrink-0" />
                <span className="text-xs font-bold">One-Page Doctor &amp; Pharmacist Report</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="px-2.5 py-1 rounded-lg bg-white border border-[#D6D0C2] text-[10px] font-semibold text-[#1E1916] inline-flex items-center gap-1">
                  <Copy className="w-3 h-3" />
                  Copy Text
                </span>
                <span className="px-3 py-1 rounded-lg bg-[#A12C52] text-white text-[10px] font-semibold inline-flex items-center gap-1 shadow-xs">
                  <Printer className="w-3 h-3" />
                  Print / Save PDF
                </span>
              </div>
            </div>

            {/* Crisp Printed Clinical Handoff Sheet / Receipt Body */}
            <div className="px-5 py-3.5 bg-white text-[#1E1916] space-y-2.5">
              {/* Double-Rule Clinical Masthead + Verdict Stamp */}
              <div className="pb-2.5 border-b-2 border-[#1E1916]/15 flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#A12C52] font-bold">
                    ANTIDOTE · CLINICAL SAFETY RECEIPT
                  </p>
                  <p className="font-editorial text-lg sm:text-xl font-extrabold text-[#1E1916] leading-tight mt-0.5">
                    Doctor &amp; Pharmacist Handoff
                  </p>
                </div>

                {/* Ink-Stamped Clinical Verdict Block */}
                <div className="px-2.5 py-1.5 rounded-lg bg-[#FFF1EE] border border-[#E43D12]/55 text-right shrink-0">
                  <p className="font-mono text-[9px] font-bold text-[#C5320D] tracking-wide">
                    VERDICT · GRADE X
                  </p>
                  <p className="text-[11px] font-extrabold text-[#C5320D] leading-tight">
                    DANGER — Review Required
                  </p>
                </div>
              </div>

              {/* Tabular 4-Cell Patient Telemetry Strip */}
              <div className="grid grid-cols-4 gap-2 py-2 border-y border-dashed border-[#D6D0C2] bg-[#FAF8F4] px-2.5 rounded-lg text-[10px]">
                <div>
                  <span className="block text-[#8E8176] font-mono text-[9px]">PATIENT</span>
                  <strong className="text-[#1E1916]">Age 68 · F · 65 kg</strong>
                </div>
                <div>
                  <span className="block text-[#8E8176] font-mono text-[9px]">KIDNEY / LIVER</span>
                  <strong className="font-mono tabular-nums text-[#1E1916]">eGFR 52 · Normal</strong>
                </div>
                <div>
                  <span className="block text-[#8E8176] font-mono text-[9px]">CONDITIONS</span>
                  <strong className="text-[#1E1916]">AFib, Stage 3 CKD</strong>
                </div>
                <div>
                  <span className="block text-[#8E8176] font-mono text-[9px]">ALLERGIES</span>
                  <strong className="text-[#C5320D]">Sulfa Drugs</strong>
                </div>
              </div>

              {/* Tabular Current Medicines Ledger */}
              <div className="space-y-1">
                <div className="grid grid-cols-12 text-[9px] font-mono text-[#8E8176] border-b border-[#E5DFD3] pb-1">
                  <span className="col-span-4 font-semibold">MEDICINE</span>
                  <span className="col-span-2 font-semibold">DOSE</span>
                  <span className="col-span-3 font-semibold">SCHEDULE</span>
                  <span className="col-span-3 text-right font-semibold">AUDIT STATUS</span>
                </div>
                <div className="grid grid-cols-12 items-center text-[11px] py-1 border-b border-[#F2EFE8]">
                  <span className="col-span-4 font-bold text-[#1E1916]">Warfarin Sodium</span>
                  <span className="col-span-2 font-mono tabular-nums text-[#1E1916]">5 mg</span>
                  <span className="col-span-3 font-mono tabular-nums text-[#695D54]">20:00 daily</span>
                  <span className="col-span-3 text-right font-mono text-[10px] text-[#695D54]">
                    Standing Rx
                  </span>
                </div>
                <div className="grid grid-cols-12 items-center text-[11px] py-1 bg-[#FFF7F5] px-1 -mx-1 rounded">
                  <span className="col-span-4 font-bold text-[#C5320D]">Ibuprofen (NSAID)</span>
                  <span className="col-span-2 font-mono tabular-nums text-[#C5320D]">400 mg</span>
                  <span className="col-span-3 font-mono tabular-nums text-[#695D54]">08:00, 20:00</span>
                  <span className="col-span-3 text-right font-mono text-[10px] font-bold text-[#C5320D]">
                    ✕ Major GI Bleed
                  </span>
                </div>
              </div>

              {/* Bottom 2-Column Clinical Action & Doctor Questions */}
              <div className="grid grid-cols-12 gap-3 pt-1">
                <div className="col-span-6 p-2.5 rounded-xl bg-[#EDF8F5] border border-[#96D7C6] space-y-0.5">
                  <p className="font-mono text-[9px] font-bold text-[#0F766E]">
                    SAFER ALTERNATIVE TO DISCUSS
                  </p>
                  <p className="text-[11px] font-bold text-[#1E1916]">
                    Ibuprofen → Acetaminophen (500 mg)
                  </p>
                  <p className="text-[10px] text-[#1A4D48]">
                    Removes NSAID GI bleeding overlap · 0 critical alerts
                  </p>
                </div>

                <div className="col-span-6 space-y-1">
                  <p className="font-mono text-[9px] font-bold text-[#892243]">
                    QUESTIONS FOR MY VISIT
                  </p>
                  <ol className="list-decimal pl-4 space-y-0.5 text-[10px] text-[#1E1916] leading-snug">
                    <li>Can I switch Ibuprofen to Acetaminophen for pain?</li>
                    <li>Should we recheck my INR blood test and kidney eGFR?</li>
                  </ol>
                </div>
              </div>

              {/* Authentic Receipt Footer with Minimal Clinical Barcode */}
              <div className="pt-2 border-t border-dashed border-[#D6D0C2] flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 text-[10px] text-[#695D54]">
                  <ShieldAlert className="w-3.5 h-3.5 text-[#A12C52] shrink-0" />
                  <span>
                    Educational summary · Formatted cleanly for 1 printed page
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-[9px] text-[#8E8176] tabular-nums">
                    RX-270-FDA
                  </span>
                  <svg
                    width="54"
                    height="16"
                    viewBox="0 0 54 16"
                    aria-hidden="true"
                    className="text-[#1E1916]/75"
                  >
                    <rect x="0" y="0" width="2" height="16" fill="currentColor" />
                    <rect x="4" y="0" width="1" height="16" fill="currentColor" />
                    <rect x="7" y="0" width="3" height="16" fill="currentColor" />
                    <rect x="12" y="0" width="1" height="16" fill="currentColor" />
                    <rect x="15" y="0" width="2" height="16" fill="currentColor" />
                    <rect x="19" y="0" width="3" height="16" fill="currentColor" />
                    <rect x="24" y="0" width="1" height="16" fill="currentColor" />
                    <rect x="27" y="0" width="2" height="16" fill="currentColor" />
                    <rect x="31" y="0" width="1" height="16" fill="currentColor" />
                    <rect x="34" y="0" width="3" height="16" fill="currentColor" />
                    <rect x="39" y="0" width="2" height="16" fill="currentColor" />
                    <rect x="43" y="0" width="1" height="16" fill="currentColor" />
                    <rect x="46" y="0" width="3" height="16" fill="currentColor" />
                    <rect x="51" y="0" width="2" height="16" fill="currentColor" />
                  </svg>
                </div>
              </div>
            </div>

            {/* Subtle Perforated Clinical Slip Bottom Edge */}
            <div
              aria-hidden="true"
              className="h-2 w-full bg-[#F7F5EE] border-t border-[#E5DFD3] flex items-center justify-around px-2 overflow-hidden"
            >
              {Array.from({ length: 28 }).map((_, idx) => (
                <span key={idx} className="w-1.5 h-1.5 rounded-full bg-[#D6D0C2]/70" />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
