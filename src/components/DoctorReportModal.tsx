import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, FileText, Printer, ShieldAlert, X } from 'lucide-react';
import type { ClinicalSuiteReport } from '../clinical/clinicalSuiteEngine';
import { isSamplePatientActive } from '../clinical/presets';
import type {
  ClinicalFlag,
  OverallVerdict,
  PatientProfile,
  RegimenMedication,
  TribunalAnalysisResult,
} from '../clinical/types';
import { getWarningSourceMeta } from '../clinical/warningSource';
import { buildDoctorReportPlainText, formatVerdictSummaryLabel } from '../utils/profileBackup';

interface DoctorReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  patient: PatientProfile;
  medications: RegimenMedication[];
  verdict: OverallVerdict;
  flags: ClinicalFlag[];
  suiteReport: ClinicalSuiteReport;
  lastAnalysis: TribunalAnalysisResult | null;
}

function formatVerdictWord(verdict: OverallVerdict): string {
  return formatVerdictSummaryLabel(verdict);
}

function formatHours(hours: number[]): string {
  if (!hours || hours.length === 0) return 'Daily';
  return hours.map((h) => `${String(h).padStart(2, '0')}:00`).join(', ');
}

function buildFallbackQuestions(
  flags: ClinicalFlag[],
  medications: RegimenMedication[],
  patient: PatientProfile
): string[] {
  const questions: string[] = [];
  for (const f of flags.slice(0, 3)) {
    questions.push(
      `Regarding "${f.title}": should I stop, adjust the dose, or switch one of these medicines (${f.involvedDrugs.join(', ')})?`
    );
  }
  if (patient.egfr < 60) {
    questions.push(
      `With my current kidney level (eGFR ~${patient.egfr}), do any of my ${medications.length} medicines need a lower dose or an updated kidney blood test?`
    );
  }
  if (questions.length < 3) {
    questions.push(
      'Are all of these medicines and over-the-counter painkillers safe to take together, and should any be spaced several hours apart?'
    );
  }
  questions.push(
    'What warning signs should make me call your office or seek urgent care right away?'
  );
  return questions.slice(0, 5);
}

export function DoctorReportModal({
  isOpen,
  onClose,
  patient,
  medications,
  verdict,
  flags,
  suiteReport,
  lastAnalysis,
}: DoctorReportModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isSample = isSamplePatientActive(patient);
  const questions =
    lastAnalysis?.doctorHandoff?.questionsForDoctor &&
    lastAnalysis.doctorHandoff.questionsForDoctor.length > 0
      ? lastAnalysis.doctorHandoff.questionsForDoctor
      : buildFallbackQuestions(flags, medications, patient);

  const generatedDate = new Date().toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const reportPlainText = buildDoctorReportPlainText({
    generatedDate,
    isSample,
    verdict,
    patient,
    medications,
    flags,
    questions,
  });

  const handleCopyPlainText = async () => {
    try {
      await navigator.clipboard.writeText(reportPlainText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // clipboard unavailable
    }
  };

  const handleDownloadPlainText = () => {
    try {
      const blob = new Blob([reportPlainText], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `antidote-doctor-report-${stamp}.txt`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      // ignore download error
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="doctor-report-title"
      data-testid="doctor-report-modal"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6 bg-[#181110]/60 backdrop-blur-xs print-report-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full h-full sm:h-auto sm:max-w-3xl sm:max-h-[92dvh] rounded-none sm:rounded-3xl bg-[#FAF8F4] border-0 sm:border sm:border-[#D6D0C2] shadow-2xl flex flex-col overflow-hidden print-report-sheet">
        {/* Top Action Bar (hidden when printing) */}
        <div className="px-4 sm:px-7 py-3.5 bg-[#EBE9E1] border-b border-[#D6D0C2] flex flex-wrap items-center justify-between gap-2.5 shrink-0 no-print">
          <div className="flex items-center gap-2 text-[#892243]">
            <FileText className="w-4 h-4 shrink-0" />
            <span className="text-xs sm:text-sm font-semibold">
              One-Page Doctor &amp; Pharmacist Report
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyPlainText}
              className="min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#D6D0C2] bg-white hover:bg-[#F7F5EE] text-[#1E1916] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#0F766E]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy Text'}
            </button>
            <button
              type="button"
              data-testid="doctor-report-download-btn"
              onClick={handleDownloadPlainText}
              className="min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#D6D0C2] bg-white hover:bg-[#F7F5EE] text-[#1E1916] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Download (.txt)
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold rounded-xl bg-[#A12C52] hover:bg-[#892243] text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close doctor report"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[#574C44] hover:text-[#1E1916] hover:bg-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable One-Page Clinical Summary Body */}
        <div className="flex-1 p-5 sm:p-8 overflow-y-auto space-y-5 bg-white text-[#1E1916] print-report-body print:space-y-3 print:text-[11px]">
          {/* Header */}
          <div className="pb-3.5 border-b border-[#D6D0C2] flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 print:pb-2">
            <div>
              <p className="text-xs font-semibold text-[#892243] print:text-[10px]">
                Antidote · Medication Safety Summary
              </p>
              <h2
                id="doctor-report-title"
                className="font-editorial text-2xl sm:text-3xl font-extrabold text-[#1E1916] mt-0.5 print:text-xl"
              >
                Doctor &amp; Pharmacist Handoff
              </h2>
              <p className="text-xs text-[#574C44] mt-1">
                Prepared {generatedDate}
                {isSample && (
                  <>
                    <span className="mx-1.5">·</span>
                    <strong className="text-[#892243]">Sample demo patient data</strong>
                  </>
                )}
              </p>
            </div>
            <div className="sm:text-right">
              <p className="text-[11px] font-medium text-[#574C44]">Overall Verdict</p>
              <p
                className={`text-sm font-bold mt-0.5 ${
                  verdict === 'CONTRAINDICATED_CRITICAL'
                    ? 'text-[#A82705]'
                    : verdict === 'APPROPRIATE_LOW_RISK'
                    ? 'text-[#0B5D56]'
                    : 'text-[#805300]'
                }`}
              >
                {formatVerdictWord(verdict)}
              </p>
            </div>
          </div>

          {/* Patient Snapshot */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs pb-4 border-b border-[#E1DDD2]">
            <div className="space-y-1">
              <p className="font-semibold text-[#574C44]">Patient Profile</p>
              <p className="text-sm font-semibold text-[#1E1916]">
                {patient.name || 'Patient'} · Age {patient.age} · {patient.sex} · {patient.weightKg} kg
              </p>
              <p className="text-[#574C44]">
                Kidney eGFR estimate: <strong className="font-mono text-[#1E1916]">{patient.egfr}</strong> mL/min · Liver:{' '}
                <strong className="text-[#1E1916]">{patient.liverStatus.replace('_', '/')}</strong>
              </p>
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-[#574C44]">Conditions &amp; Allergies</p>
              <p className="text-[#1E1916]">
                <span className="text-[#574C44]">Conditions: </span>
                {patient.conditions.length > 0 ? patient.conditions.join(', ') : 'None listed'}
              </p>
              <p className="text-[#1E1916]">
                <span className="text-[#574C44]">Allergies: </span>
                {patient.allergies.length > 0 ? patient.allergies.join(', ') : 'None listed'}
              </p>
            </div>
          </div>

          {/* Active Medicines — Cards on mobile, Table on sm+ & print */}
          <div>
            <h3 className="font-editorial text-base font-bold text-[#1E1916] mb-2">
              Current Medicines ({medications.length})
            </h3>
            <div className="sm:hidden print:hidden space-y-2">
              {medications.map((med) => (
                <div
                  key={med.id}
                  className="p-3 rounded-xl bg-[#FAF8F4] border border-[#E1DDD2] flex items-start justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-[#1E1916]">{med.name}</p>
                    <p className="text-[#574C44] mt-0.5">{med.purpose || 'Daily medicine'}</p>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <p className="font-bold text-[#1E1916]">{med.doseMg} mg</p>
                    <p className="text-[#574C44] text-[11px]">{formatHours(med.scheduleHours)}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="hidden sm:block print:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#D6D0C2] text-[#574C44]">
                    <th className="py-2 pr-3 font-semibold">Medicine</th>
                    <th className="py-2 px-3 font-semibold">Dose</th>
                    <th className="py-2 px-3 font-semibold">Schedule</th>
                    <th className="py-2 pl-3 font-semibold">Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EDE6]">
                  {medications.map((med) => (
                    <tr key={med.id}>
                      <td className="py-2 pr-3 font-semibold text-[#1E1916]">{med.name}</td>
                      <td className="py-2 px-3 font-mono tabular-nums text-[#1E1916]">
                        {med.doseMg} mg
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-[#574C44]">
                        {formatHours(med.scheduleHours)}
                      </td>
                      <td className="py-2 pl-3 text-[#574C44]">{med.purpose || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Flagged Risks with Source Tags */}
          <div>
            <h3 className="font-editorial text-base font-bold text-[#1E1916] mb-2">
              Flagged Safety Risks ({flags.length})
            </h3>
            {flags.length === 0 ? (
              <p className="text-xs text-[#0F766E]">
                No major drug interactions, allergy conflicts, or dosing warnings detected.
              </p>
            ) : (
              <ul className="divide-y divide-[#E1DDD2]">
                {flags.slice(0, 6).map((flag) => {
                  const source = getWarningSourceMeta(flag);
                  return (
                    <li key={flag.id} className="py-2.5 first:pt-1 last:pb-0 print:py-1.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="text-sm font-bold text-[#1E1916] print:text-xs">{flag.title}</p>
                        <span className="text-[11px] font-medium text-[#695D54] print:text-[10px]">
                          <strong
                            className={
                              flag.severity === 'critical'
                                ? 'text-[#C5320D]'
                                : 'text-[#8F5F00]'
                            }
                          >
                            {flag.severity === 'critical' ? 'Danger' : 'Caution'}
                          </strong>
                          {' · '}
                          Source: <strong className="text-[#1E1916]">{source.label}</strong>
                        </span>
                      </div>
                      <p className="text-xs text-[#695D54] mt-0.5 leading-snug print:text-[10px]">
                        {flag.clinicalConsequence}
                      </p>
                      <p className="text-xs font-semibold text-[#C5320D] mt-0.5 print:text-[10px]">
                        Next step: {flag.recommendedAction}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Safer Options to Discuss (if any) */}
          {suiteReport.saferAlternatives.length > 0 && (
            <div className="pt-2 border-t border-[#E1DDD2]">
              <h3 className="font-editorial text-base font-bold text-[#1E1916] mb-1.5">
                Possible Safer Alternatives to Ask About
              </h3>
              <ul className="space-y-1.5 text-xs text-[#1E1916]">
                {suiteReport.saferAlternatives.slice(0, 3).map((alt) => (
                  <li key={alt.id}>
                    <strong>{alt.forDrugName}</strong> → discuss{' '}
                    <strong className="text-[#0F766E]">
                      {alt.candidateName} ({alt.candidateDoseMg} mg)
                    </strong>{' '}
                    — <span className="text-[#695D54]">{alt.whySafer}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Questions to Ask Doctor / Pharmacist */}
          <div className="pt-2.5 border-t border-[#E1DDD2] print:pt-2">
            <h3 className="font-editorial text-base font-bold text-[#1E1916] mb-1.5 print:text-xs">
              Questions to Ask My Doctor or Pharmacist
            </h3>
            <ol className="list-decimal pl-5 space-y-1 text-xs sm:text-sm text-[#1E1916] leading-snug print:text-[10px]">
              {questions.slice(0, 4).map((q, idx) => (
                <li key={idx}>{q}</li>
              ))}
            </ol>
          </div>

          {/* Clear Medical Disclaimer */}
          <div className="pt-3 border-t border-[#D6D0C2] flex items-start gap-2.5 text-[11px] text-[#695D54] leading-snug print:pt-2 print:text-[9.5px]">
            <ShieldAlert className="w-4 h-4 text-[#A12C52] shrink-0 mt-0.5 print:w-3.5 print:h-3.5" />
            <p>
              <strong className="text-[#1E1916]">Medical Disclaimer:</strong> Educational
              medication-safety summary only — not medical advice or a guarantee of safety. Never
              start, stop, or change doses without consulting a licensed doctor or pharmacist.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
