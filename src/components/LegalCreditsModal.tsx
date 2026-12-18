import React, { useEffect } from 'react';
import { BookOpen, ExternalLink, FileText, Lock, X } from 'lucide-react';

export type LegalTab = 'terms' | 'privacy' | 'credits';

interface LegalCreditsModalProps {
  activeTab: LegalTab | null;
  onSelectTab: (tab: LegalTab) => void;
  onClose: () => void;
}

const TABS: { id: LegalTab; label: string; icon: typeof FileText }[] = [
  { id: 'terms', label: 'Terms of Service', icon: FileText },
  { id: 'privacy', label: 'Privacy', icon: Lock },
  { id: 'credits', label: 'Credits', icon: BookOpen },
];

export function LegalCreditsModal({
  activeTab,
  onSelectTab,
  onClose,
}: LegalCreditsModalProps) {
  useEffect(() => {
    if (!activeTab) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, onClose]);

  if (!activeTab) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-credits-modal-title"
      data-testid="legal-credits-modal"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6 bg-[#181110]/60 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full h-full sm:h-auto sm:max-w-2xl sm:max-h-[88dvh] rounded-none sm:rounded-2xl bg-[#F7F5EE] border-0 sm:border sm:border-[#D6D0C2] shadow-2xl flex flex-col overflow-hidden text-[#1E1916]">
        {/* Header & Tab Strip */}
        <div className="px-5 sm:px-6 pt-5 pb-3 border-b border-[#D6D0C2] bg-[#FAF8F4] shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#892243]">Antidote</p>
              <h2
                id="legal-credits-modal-title"
                className="font-editorial text-xl sm:text-2xl font-extrabold text-[#1E1916] tracking-tight mt-0.5"
              >
                {activeTab === 'terms'
                  ? 'Terms of Service'
                  : activeTab === 'privacy'
                  ? 'Privacy Policy'
                  : 'Credits & Open-Source Licenses'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close legal and credits dialog"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-[#D6D0C2] bg-white text-[#574C44] hover:text-[#1E1916] hover:bg-[#EBE9E1] cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Legal and credits sections"
            className="mt-4 flex flex-wrap items-center gap-2"
          >
            {TABS.map(({ id, label, icon: Icon }) => {
              const selected = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  data-testid={`legal-tab-${id}`}
                  onClick={() => onSelectTab(id)}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#892243] text-white'
                      : 'bg-white border border-[#D6D0C2] text-[#574C44] hover:text-[#1E1916] hover:border-[#A12C52]/50'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5 text-xs sm:text-sm text-[#4A403A] leading-relaxed">
          {activeTab === 'terms' && (
            <div data-testid="legal-panel-terms" className="space-y-4">
              <section className="space-y-1.5">
                <h3 className="font-editorial text-base font-bold text-[#1E1916]">
                  1. Educational Medication Check — Not Medical Advice
                </h3>
                <p>
                  Antidote is an educational medication-safety screening and visualization tool. It
                  does not provide medical advice, clinical diagnosis, prescribing guidance, or a
                  guarantee of safety. A result stating{' '}
                  <strong className="text-[#1E1916]">“No known risk found in our checks”</strong>{' '}
                  means no conflict matched our built-in formulary or retrieved label text — it is
                  not clinical clearance.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-editorial text-base font-bold text-[#1E1916]">
                  2. Always Consult a Licensed Clinician
                </h3>
                <p>
                  Never start, stop, skip, or change the dose of any prescription or over-the-counter
                  medicine based on Antidote without talking to your doctor or pharmacist. If you
                  suspect an overdose, severe allergic reaction, chest pain, or internal bleeding,
                  contact emergency medical services immediately.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-editorial text-base font-bold text-[#1E1916]">
                  3. Estimates &amp; Limitations
                </h3>
                <p>
                  The 3D Body organ-stress overlays and 24-hour concentration curves are simplified
                  1-compartment pharmacokinetic model estimates based on published half-lives — they
                  are not measured blood drug concentrations. Offline checks cover Antidote’s
                  curated local formulary; unlisted supplements, rare generics, or newly updated
                  warnings require live FDA review and pharmacist verification.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-editorial text-base font-bold text-[#1E1916]">
                  4. Acceptable Use &amp; Warranty Disclaimer
                </h3>
                <p>
                  Antidote is provided “as is” for personal and educational use without warranties
                  of completeness or fitness for clinical decision-making. You agree not to abuse,
                  scrape, or attempt to bypass API rate limits on hosted endpoints.
                </p>
              </section>
            </div>
          )}

          {activeTab === 'privacy' && (
            <div data-testid="legal-panel-privacy" className="space-y-4">
              <section className="space-y-1.5">
                <h3 className="font-editorial text-base font-bold text-[#1E1916]">
                  1. 100% Local On-Device AI &amp; Storage
                </h3>
                <p>
                  Your profile (conditions, allergies, age, and medicine list) is stored locally in
                  your browser’s <code className="font-mono text-xs">localStorage</code> so it
                  remains available offline and in airplane mode. All safety checks, interaction
                  matrices, dose spacing, 3D Body estimates, voice playback, and Trick the AI
                  stress tests run locally using Antidote’s built-in engine — no external AI cloud
                  model receives your health profile.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-editorial text-base font-bold text-[#1E1916]">
                  2. Prescription &amp; Pill-Bottle Photos Never Leave Your Device
                </h3>
                <p>
                  When you upload or capture a photo in the Bottle Scanner, Antidote runs local
                  on-device OCR directly inside your browser to read printed medicine names, doses,
                  and lab values. Your photos are{' '}
                  <strong className="text-[#1E1916]">never uploaded to external AI servers</strong>.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-editorial text-base font-bold text-[#1E1916]">
                  3. Optional Public FDA &amp; NIH Drug Label Verification
                </h3>
                <p>
                  When you are online and run a full check or use search autocomplete, Antidote
                  queries public US OpenFDA, NIH RxNorm, NIH ClinicalTables, and NIH PubMed APIs
                  using only sanitized medicine or condition names — never your name, email,
                  profile, or uploaded photos.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-editorial text-base font-bold text-[#1E1916]">
                  4. Your Control &amp; Zero Ad Tracking
                </h3>
                <p>
                  Antidote does not sell personal health information or embed third-party ad
                  trackers. You can clear your locally stored profile, sample data, and medicine
                  list at any time from My Profile or Safety Lab.
                </p>
              </section>
            </div>
          )}

          {activeTab === 'credits' && (
            <div data-testid="legal-panel-credits" className="space-y-4">
              <section className="space-y-2">
                <h3 className="font-editorial text-base font-bold text-[#1E1916]">
                  3D Anatomical Meshes &amp; Licenses
                </h3>
                <ul className="space-y-3 divide-y divide-[#E1DDD2]">
                  <li className="pt-1">
                    <p className="font-semibold text-[#1E1916]">Z-Anatomy</p>
                    <p className="mt-0.5">
                      The open-source atlas of human anatomy used for the adult skeleton, skull,
                      brain, lungs, heart, viscera, and cardiovascular vessels. Licensed under{' '}
                      <a
                        href="https://creativecommons.org/licenses/by-sa/4.0/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-[#A12C52] hover:underline inline-flex items-center gap-0.5"
                      >
                        CC BY-SA 4.0
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      .
                    </p>
                  </li>
                  <li className="pt-3">
                    <p className="font-semibold text-[#1E1916]">BodyParts3D / DBCLS</p>
                    <p className="mt-0.5">
                      © The Database Center for Life Science (DBCLS) — adult human body surface (
                      <code className="font-mono text-xs">FMA7163 / FJ2810</code>) and foundational
                      anatomical models. Licensed under{' '}
                      <a
                        href="https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-[#A12C52] hover:underline inline-flex items-center gap-0.5"
                      >
                        CC BY-SA 2.1 Japan
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      .
                    </p>
                    <p className="mt-1 text-xs text-[#695D54]">
                      All meshes are optimized and Draco-compressed into one unified coordinate
                      system; derivative anatomical meshes are shared under CC BY-SA 4.0.
                    </p>
                  </li>
                </ul>
              </section>

              <section className="space-y-2 pt-2 border-t border-[#E1DDD2]">
                <h3 className="font-editorial text-base font-bold text-[#1E1916]">
                  Public Clinical &amp; Drug Data Sources
                </h3>
                <ul className="space-y-2">
                  <li>
                    <strong className="text-[#1E1916]">US FDA openFDA API</strong> — Official US
                    drug labeling, boxed warnings, and interaction sections (public domain; Antidote
                    is not endorsed by or affiliated with the FDA).
                  </li>
                  <li>
                    <strong className="text-[#1E1916]">
                      NIH National Library of Medicine (ClinicalTables &amp; RxTerms)
                    </strong>{' '}
                    — Standardized medication and health condition autocomplete lookup.
                  </li>
                </ul>
              </section>

              <section className="space-y-1.5 pt-2 border-t border-[#E1DDD2]">
                <h3 className="font-editorial text-base font-bold text-[#1E1916]">
                  Open-Source Libraries
                </h3>
                <p>
                  Built with React, TypeScript, Vite, Tailwind CSS, Three.js, Google Draco 3D mesh
                  compression, Tesseract.js on-device OCR (Apache-2.0), Workbox PWA, and Lucide
                  Icons.
                </p>
              </section>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3 border-t border-[#D6D0C2] bg-[#FAF8F4] flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-4 py-1.5 text-xs font-semibold rounded-xl bg-[#A12C52] hover:bg-[#892243] text-white transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
