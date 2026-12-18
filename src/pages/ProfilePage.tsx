import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Download,
  HeartPulse,
  Pill,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserRound,
  Volume2,
  X,
} from 'lucide-react';
import { fetchPublicOpenFdaLabel } from '../clinical/browserPublicFda';
import { lookupCuratedDrug, type LocalDrugSuggestion } from '../clinical/drugDatabase';
import { COMMON_ALLERGIES, COMMON_CONDITIONS, SUPPORTED_LANGUAGES } from '../clinical/presets';
import { syncOrganHintsFromConditions } from '../clinical/profileSuggestions';
import type { PregnancyStatus, SupportedLanguage } from '../clinical/types';
import { DrugAutocompleteInput } from '../components/DrugAutocompleteInput';
import { SmartAutocompleteInput } from '../components/SmartAutocompleteInput';
import { TiltCard3D } from '../components/TiltCard3D';
import { useClinical } from '../context/ClinicalContext';
import {
  buildProfileBackupPayload,
  parseAndValidateProfileBackup,
} from '../utils/profileBackup';

type ProfileTab = 'conditions' | 'allergies' | 'medicines';

const SEX_OPTIONS: { value: 'female' | 'male' | 'other'; label: string }[] = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'other', label: 'Other' },
];

export function ProfilePage() {
  const navigate = useNavigate();
  const { patientProfile, setPatientProfile, activeMeds, setActiveMeds, clearLocalData } = useClinical();

  const [activeTab, setActiveTab] = useState<ProfileTab>('conditions');
  const [conditionQuery, setConditionQuery] = useState('');
  const [allergyQuery, setAllergyQuery] = useState('');
  const [newMedName, setNewMedName] = useState('');
  const [newMedDose, setNewMedDose] = useState('');
  const [newMedPurpose, setNewMedPurpose] = useState('');
  const [showPregnancyField, setShowPregnancyField] = useState(
    () => patientProfile.pregnancyStatus !== 'none'
  );
  const [lookupStatus, setLookupStatus] = useState<{ text: string; verified: boolean } | null>(null);
  const [profileNotice, setProfileNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(
    null
  );
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const updateConditions = (updater: (prev: string[]) => string[]) => {
    setPatientProfile((prev) => {
      const nextConditions = updater(prev.conditions);
      const organHints = syncOrganHintsFromConditions(nextConditions);
      return {
        ...prev,
        conditions: nextConditions,
        egfr: organHints.egfr ?? prev.egfr,
        liverStatus: organHints.liverStatus ?? prev.liverStatus,
      };
    });
  };

  const addCondition = (label: string) => {
    const cleaned = label.trim();
    if (!cleaned) return;
    updateConditions((prev) =>
      prev.some((c) => c.toLowerCase() === cleaned.toLowerCase()) ? prev : [...prev, cleaned]
    );
  };

  const removeCondition = (cond: string) => {
    updateConditions((prev) => prev.filter((c) => c !== cond));
  };

  const toggleCondition = (cond: string) => {
    const exists = patientProfile.conditions.some((c) => c.toLowerCase() === cond.toLowerCase());
    if (exists) {
      updateConditions((prev) => prev.filter((c) => c.toLowerCase() !== cond.toLowerCase()));
    } else {
      addCondition(cond);
    }
  };

  const addAllergy = (label: string) => {
    const cleaned = label.trim();
    if (!cleaned) return;
    setPatientProfile((prev) =>
      prev.allergies.some((a) => a.toLowerCase() === cleaned.toLowerCase())
        ? prev
        : { ...prev, allergies: [...prev.allergies, cleaned] }
    );
  };

  const removeAllergy = (allergy: string) => {
    setPatientProfile((prev) => ({
      ...prev,
      allergies: prev.allergies.filter((a) => a !== allergy),
    }));
  };

  const toggleAllergy = (allergy: string) => {
    const exists = patientProfile.allergies.some((a) => a.toLowerCase() === allergy.toLowerCase());
    if (exists) {
      setPatientProfile((prev) => ({
        ...prev,
        allergies: prev.allergies.filter((a) => a.toLowerCase() !== allergy.toLowerCase()),
      }));
    } else {
      addAllergy(allergy);
    }
  };

  const handleSelectDailyDrugSuggestion = (item: LocalDrugSuggestion) => {
    setNewMedName(item.displayName);
    if (item.standardDoseMg > 0) {
      setNewMedDose(String(item.standardDoseMg));
    }
  };

  const handleAddStandingMed = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newMedName.trim();
    if (!cleaned) return;
    const curated = lookupCuratedDrug(cleaned);
    const dose = Math.max(0.05, Number(newMedDose) || curated?.standardDoseMg || 10);

    const newItem = {
      id: `standing-${Date.now()}`,
      name: curated?.displayName ?? cleaned,
      doseMg: dose,
      scheduleHours: [8],
      purpose: newMedPurpose.trim() || undefined,
    };

    setPatientProfile((prev) => ({
      ...prev,
      standingMeds: [...prev.standingMeds, newItem],
    }));
    setActiveMeds((prev) => {
      if (prev.some((m) => m.name.toLowerCase() === newItem.name.toLowerCase())) return prev;
      return [...prev, newItem];
    });
    setNewMedName('');
    setNewMedDose('');
    setNewMedPurpose('');

    if (curated) {
      setLookupStatus({
        text: `Verified in offline clinical library: ${curated.displayName} (${curated.drugClass})`,
        verified: true,
      });
      return;
    }

    setLookupStatus({ text: `Checking "${cleaned}" with FDA records…`, verified: true });
    try {
      const fda = await fetchPublicOpenFdaLabel(cleaned);
      const matchedCurated = fda.genericName ? lookupCuratedDrug(fda.genericName) : null;
      if (fda.found || matchedCurated) {
        setLookupStatus({
          text: `Verified in FDA records: ${fda.genericName || matchedCurated?.displayName || cleaned}`,
          verified: true,
        });
      } else {
        setLookupStatus({
          text: `"${cleaned}" wasn’t found in FDA records — Antidote will flag it in Safety Lab.`,
          verified: false,
        });
      }
    } catch {
      setLookupStatus({
        text: `Added "${cleaned}" to your daily list (offline mode).`,
        verified: true,
      });
    }
  };

  const removeStandingMed = (id: string) => {
    setPatientProfile((prev) => ({
      ...prev,
      standingMeds: prev.standingMeds.filter((m) => m.id !== id),
    }));
    setActiveMeds((prev) => prev.filter((m) => m.id !== id));
  };

  const syncStandingToSafetyLab = () => {
    if (patientProfile.standingMeds.length > 0) {
      setActiveMeds(patientProfile.standingMeds);
    }
    setProfileNotice({ type: 'ok', text: 'Saved privately on this device.' });
    setTimeout(() => setProfileNotice(null), 2000);
    navigate('/scanner');
  };

  const handleReset = () => {
    clearLocalData();
    setConditionQuery('');
    setAllergyQuery('');
    setNewMedName('');
    setNewMedDose('');
    setNewMedPurpose('');
    setShowPregnancyField(false);
    setLookupStatus(null);
    setProfileNotice({ type: 'ok', text: 'Profile cleared on this device.' });
    setTimeout(() => setProfileNotice(null), 2400);
  };

  const handleExportProfileJson = () => {
    try {
      const payload = buildProfileBackupPayload(patientProfile, activeMeds);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `antidote-profile-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setProfileNotice({
        type: 'ok',
        text: 'Backup JSON downloaded. Keep it to restore your profile on any device.',
      });
      setTimeout(() => setProfileNotice(null), 3200);
    } catch {
      setProfileNotice({
        type: 'error',
        text: 'Could not download backup file in this browser.',
      });
    }
  };

  const handleRestoreProfileJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseAndValidateProfileBackup(text);
      if (!parsed.ok) {
        setProfileNotice({ type: 'error', text: parsed.error });
        return;
      }
      setPatientProfile(parsed.data.patientProfile);
      setActiveMeds(parsed.data.activeMeds);
      setShowPregnancyField(parsed.data.patientProfile.pregnancyStatus !== 'none');
      setProfileNotice({
        type: 'ok',
        text: `Restored profile (${parsed.data.patientProfile.conditions.length} conditions, ${parsed.data.activeMeds.length} active meds).`,
      });
      setTimeout(() => setProfileNotice(null), 3500);
    };
    reader.readAsText(file);
  };

  const profileHeadline = patientProfile.name.trim()
    ? `${patientProfile.name.trim()}, ${patientProfile.age}`
    : `Your Health Space · Age ${patientProfile.age}`;

  const summaryParts: string[] = [
    patientProfile.sex === 'female' ? 'Female' : patientProfile.sex === 'male' ? 'Male' : 'Other',
    `${patientProfile.weightKg} kg`,
  ];
  if (patientProfile.sex !== 'male' && patientProfile.pregnancyStatus !== 'none') {
    const pregLabels: Record<PregnancyStatus, string> = {
      none: '',
      trimester_1: '1st Trimester',
      trimester_2: '2nd Trimester',
      trimester_3: '3rd Trimester',
      breastfeeding: 'Breastfeeding',
    };
    summaryParts.push(pregLabels[patientProfile.pregnancyStatus]);
  }

  // Real profile personalization progress derived directly from user fields
  const completedPillars = [
    Boolean(patientProfile.name.trim()),
    patientProfile.conditions.length > 0,
    patientProfile.allergies.length > 0,
    patientProfile.standingMeds.length > 0,
  ].filter(Boolean).length;
  const readinessPct = 25 + Math.round((completedPillars / 4) * 75);
  const ringCircumference = 2 * Math.PI * 30;
  const ringDashOffset = ringCircumference * (1 - readinessPct / 100);

  return (
    <div className="max-w-[1260px] mx-auto px-5 sm:px-8 pt-8 pb-16">
      {/* Calm Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-6 border-b border-[#DDD6C9]">
        <div>
          <p className="text-xs font-semibold tracking-[0.06em] text-[#9E2B50]">
            Personal Health Profile
          </p>
          <h1 className="font-editorial text-3xl sm:text-5xl font-extrabold text-[#1E1916] mt-1 tracking-tight">
            My Health Profile
          </h1>
          <p className="mt-2 text-sm sm:text-base text-[#6E625A] max-w-xl">
            Private on your device. Personalizes every safety check.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            data-testid="vault-export-btn"
            onClick={handleExportProfileJson}
            className="min-h-[44px] px-3.5 py-2 text-xs font-semibold text-[#1E1916] hover:text-[#892243] border border-[#D6D0C2] bg-[#FAF8F4] hover:bg-white rounded-xl inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            data-testid="vault-restore-btn"
            onClick={() => restoreInputRef.current?.click()}
            className="min-h-[44px] px-3.5 py-2 text-xs font-semibold text-[#1E1916] hover:text-[#892243] border border-[#D6D0C2] bg-[#FAF8F4] hover:bg-white rounded-xl inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            Restore JSON
          </button>
          <input
            ref={restoreInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleRestoreProfileJson}
            className="hidden"
            aria-label="Restore Antidote profile JSON backup"
          />
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[44px] px-3.5 py-2 text-xs font-semibold text-[#574C44] hover:text-[#892243] border border-[#D6D0C2] bg-[#FAF8F4] hover:bg-white rounded-xl inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Clear Profile
          </button>
          <button
            type="button"
            onClick={syncStandingToSafetyLab}
            className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-[#C4300B] hover:bg-[#A62707] rounded-xl inline-flex items-center gap-2 cursor-pointer shadow-xs transition-colors whitespace-nowrap shrink-0"
          >
            Save &amp; Open Safety Lab
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Live Profile Snapshot — Deep Calm Rose-Pink with Live Protection Ring */}
      <section
        aria-label="Live Profile Snapshot"
        data-testid="live-profile-snapshot"
        className="relative overflow-hidden mt-7 rounded-3xl bg-gradient-to-br from-[#892243] via-[#A12C52] to-[#B93C66] text-white border border-[#771C3A]/40 p-6 sm:p-7 shadow-sm"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-16 w-72 h-72 rounded-full bg-[#FFA2B6]/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-12 w-64 h-64 rounded-full bg-[#64132D]/35 blur-3xl"
        />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            {/* Live Personalization Ring */}
            <div className="relative w-[76px] h-[76px] shrink-0 hidden sm:flex items-center justify-center">
              <svg viewBox="0 0 72 72" className="w-full h-full -rotate-90" aria-hidden="true">
                <circle
                  cx="36"
                  cy="36"
                  r="30"
                  fill="none"
                  stroke="rgba(255, 255, 255, 0.2)"
                  strokeWidth="5"
                />
                <circle
                  cx="36"
                  cy="36"
                  r="30"
                  fill="none"
                  stroke="#FFE08A"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                  className="transition-all duration-300"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono text-sm font-bold tabular-nums text-white">
                  {readinessPct}%
                </span>
                <span className="text-[9px] text-[#FFD8E4]">tailored</span>
              </div>
            </div>

            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FFD8E4]">
                <Sparkles className="w-3.5 h-3.5 text-[#FFE08A]" />
                <span>Live Profile Snapshot</span>
              </div>
              <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-white mt-1 tracking-tight">
                {profileHeadline}
              </h2>
              <p className="text-xs sm:text-sm text-[#FFE4EC]/90 mt-1">
                {summaryParts.join(' · ')} · Synced across all tools
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 sm:gap-4 w-full lg:w-auto">
            <button
              type="button"
              onClick={() => setActiveTab('conditions')}
              className={`rounded-2xl px-4 py-3.5 text-left transition-all cursor-pointer border ${
                activeTab === 'conditions'
                  ? 'bg-[#6F1936]/75 border-[#FFD8E4]/55'
                  : 'bg-[#6F1936]/45 border-white/15 hover:bg-[#6F1936]/65'
              }`}
            >
              <p className="text-[11px] font-medium text-[#FFD8E4]">Conditions</p>
              <p
                data-testid="snapshot-conditions-count"
                className="font-mono text-2xl font-bold text-white tabular-nums mt-0.5"
              >
                {patientProfile.conditions.length}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('allergies')}
              className={`rounded-2xl px-4 py-3.5 text-left transition-all cursor-pointer border ${
                activeTab === 'allergies'
                  ? 'bg-[#6F1936]/75 border-[#FFD8E4]/55'
                  : 'bg-[#6F1936]/45 border-white/15 hover:bg-[#6F1936]/65'
              }`}
            >
              <p className="text-[11px] font-medium text-[#FFD8E4]">Allergies</p>
              <p
                data-testid="snapshot-allergies-count"
                className="font-mono text-2xl font-bold text-white tabular-nums mt-0.5"
              >
                {patientProfile.allergies.length}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('medicines')}
              className={`rounded-2xl px-4 py-3.5 text-left transition-all cursor-pointer border ${
                activeTab === 'medicines'
                  ? 'bg-[#6F1936]/75 border-[#FFD8E4]/55'
                  : 'bg-[#6F1936]/45 border-white/15 hover:bg-[#6F1936]/65'
              }`}
            >
              <p className="text-[11px] font-medium text-[#FFD8E4]">Daily Pills</p>
              <p
                data-testid="snapshot-meds-count"
                className="font-mono text-2xl font-bold text-white tabular-nums mt-0.5"
              >
                {patientProfile.standingMeds.length}
              </p>
            </button>
          </div>
        </div>
      </section>

      {profileNotice && (
        <div
          role={profileNotice.type === 'error' ? 'alert' : 'status'}
          className={`mt-4 px-4 py-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            profileNotice.type === 'ok'
              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#0B5D56]'
              : 'bg-[#FFF1EE] border-[#E43D12]/40 text-[#A82705]'
          }`}
        >
          {profileNotice.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{profileNotice.text}</span>
        </div>
      )}

      {/* Balanced Two-Column Editorial Layout (items-start eliminates empty void on short tabs) */}
      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* LEFT COLUMN: Essentials & Voice Preferences */}
        <section className="lg:col-span-5 space-y-6">
          {/* About You Card */}
          <div className="bg-[#FAF8F4] rounded-3xl border border-[#DFD8CC] p-6 sm:p-7">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#FCEEF2] text-[#9E2B50] flex items-center justify-center">
                <UserRound className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-editorial text-xl font-bold text-[#1E1916]">About You</h2>
                <p className="text-xs text-[#7A6D64]">Age, weight, and basic details</p>
              </div>
            </div>

            <div className="mt-6 space-y-5">
              <div>
                <label htmlFor="patient-name" className="block text-xs font-medium text-[#4A3F39] mb-1.5">
                  Your Name
                </label>
                <input
                  id="patient-name"
                  type="text"
                  value={patientProfile.name}
                  placeholder="Enter your name"
                  onChange={(e) => setPatientProfile((p) => ({ ...p, name: e.target.value }))}
                  className="w-full h-11 px-3.5 text-sm bg-white border border-[#DED7CB] rounded-xl text-[#1E1916] placeholder:text-[#9C9087] focus:outline-none focus:border-[#A12C52] focus:ring-2 focus:ring-[#A12C52]/12 transition-all"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="patient-age" className="block text-xs font-medium text-[#4A3F39] mb-1.5">
                    Age
                  </label>
                  <input
                    id="patient-age"
                    type="number"
                    min={1}
                    max={120}
                    value={patientProfile.age}
                    onChange={(e) =>
                      setPatientProfile((p) => ({
                        ...p,
                        age: Math.max(1, Math.min(120, Number(e.target.value) || 30)),
                      }))
                    }
                    className="w-full h-11 px-3.5 text-sm font-mono tabular-nums bg-white border border-[#DED7CB] rounded-xl text-[#1E1916] focus:outline-none focus:border-[#A12C52] focus:ring-2 focus:ring-[#A12C52]/12 transition-all"
                  />
                </div>

                <div>
                  <label htmlFor="patient-weight" className="block text-xs font-medium text-[#4A3F39] mb-1.5">
                    Weight (kg)
                  </label>
                  <input
                    id="patient-weight"
                    type="number"
                    min={10}
                    max={250}
                    value={patientProfile.weightKg}
                    onChange={(e) =>
                      setPatientProfile((p) => ({
                        ...p,
                        weightKg: Math.max(10, Math.min(250, Number(e.target.value) || 65)),
                      }))
                    }
                    className="w-full h-11 px-3.5 text-sm font-mono tabular-nums bg-white border border-[#DED7CB] rounded-xl text-[#1E1916] focus:outline-none focus:border-[#A12C52] focus:ring-2 focus:ring-[#A12C52]/12 transition-all"
                  />
                </div>
              </div>

              {/* Tactile Segmented Sex Picker */}
              <div>
                <p className="block text-xs font-medium text-[#4A3F39] mb-2">Sex</p>
                <div
                  role="radiogroup"
                  aria-label="Sex"
                  className="grid grid-cols-3 gap-2 p-1 rounded-2xl bg-[#F0ECE4] border border-[#E2DBD0]"
                >
                  {SEX_OPTIONS.map((opt) => {
                    const active = patientProfile.sex === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        data-testid={`sex-option-${opt.value}`}
                        onClick={() =>
                          setPatientProfile((p) => ({
                            ...p,
                            sex: opt.value,
                            pregnancyStatus: opt.value === 'male' ? 'none' : p.pregnancyStatus,
                          }))
                        }
                        className={`min-h-[44px] rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                          active
                            ? 'bg-[#892243] text-white shadow-xs'
                            : 'text-[#574C44] hover:text-[#1E1916] hover:bg-white/70'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Pregnancy & Nursing: hidden unless relevant (sex !== male & reproductive age, or already set) */}
              {patientProfile.sex !== 'male' &&
                ((patientProfile.age >= 12 && patientProfile.age <= 55) ||
                  patientProfile.pregnancyStatus !== 'none') && (
                  <div className="pt-1 space-y-2.5">
                    {!showPregnancyField && patientProfile.pregnancyStatus === 'none' ? (
                      <label className="flex items-center gap-2.5 text-xs font-medium text-[#4A3F39] cursor-pointer min-h-[44px]">
                        <input
                          type="checkbox"
                          checked={false}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setShowPregnancyField(true);
                              setPatientProfile((p) => ({
                                ...p,
                                pregnancyStatus: 'trimester_1',
                              }));
                            }
                          }}
                          className="w-4 h-4 accent-[#892243] cursor-pointer"
                        />
                        <span>Currently pregnant or breastfeeding?</span>
                      </label>
                    ) : (
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label
                            htmlFor="patient-pregnancy"
                            className="block text-xs font-semibold text-[#4A3F39]"
                          >
                            Pregnancy &amp; Nursing
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setShowPregnancyField(false);
                              setPatientProfile((p) => ({ ...p, pregnancyStatus: 'none' }));
                            }}
                            className="text-xs font-medium text-[#574C44] hover:text-[#892243] underline underline-offset-2 cursor-pointer"
                          >
                            Not applicable
                          </button>
                        </div>
                        <select
                          id="patient-pregnancy"
                          value={patientProfile.pregnancyStatus}
                          onChange={(e) => {
                            const val = e.target.value as PregnancyStatus;
                            setPatientProfile((p) => ({
                              ...p,
                              pregnancyStatus: val,
                            }));
                            if (val === 'none') setShowPregnancyField(false);
                          }}
                          className="w-full min-h-[44px] h-11 px-3.5 text-sm bg-white border border-[#DED7CB] rounded-xl text-[#1E1916] focus:outline-none focus:border-[#A12C52] focus:ring-2 focus:ring-[#A12C52]/12 transition-all"
                        >
                          <option value="none">Not pregnant</option>
                          <option value="trimester_1">1st Trimester</option>
                          <option value="trimester_2">2nd Trimester</option>
                          <option value="trimester_3">3rd Trimester</option>
                          <option value="breastfeeding">Breastfeeding</option>
                        </select>
                      </div>
                    )}
                  </div>
                )}
            </div>
          </div>

          {/* Calm Voice & Language Card */}
          <div className="bg-[#FAF8F4] rounded-3xl border border-[#DFD8CC] p-6 sm:p-7">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#FCEEF2] text-[#9E2B50] flex items-center justify-center">
                <Volume2 className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-editorial text-xl font-bold text-[#1E1916]">Voice &amp; Guidance</h2>
                <p className="text-xs text-[#7A6D64]">Language and reading style</p>
              </div>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <label htmlFor="patient-language" className="block text-xs font-medium text-[#4A3F39] mb-1.5">
                  Spoken report language
                </label>
                <select
                  id="patient-language"
                  value={patientProfile.language}
                  onChange={(e) =>
                    setPatientProfile((p) => ({
                      ...p,
                      language: e.target.value as SupportedLanguage,
                    }))
                  }
                  className="w-full h-11 px-3.5 text-sm bg-white border border-[#DED7CB] rounded-xl text-[#1E1916] focus:outline-none focus:border-[#A12C52] focus:ring-2 focus:ring-[#A12C52]/12 transition-all"
                >
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-white border border-[#EAE4D9] cursor-pointer hover:border-[#D7C7CC] transition-colors">
                <input
                  type="checkbox"
                  checked={patientProfile.lowLiteracyMode}
                  onChange={(e) =>
                    setPatientProfile((p) => ({ ...p, lowLiteracyMode: e.target.checked }))
                  }
                  className="mt-0.5 w-4 h-4 accent-[#9E2B50] cursor-pointer"
                />
                <span className="text-xs leading-relaxed text-[#6E625A]">
                  <strong className="text-[#1E1916] font-semibold block">
                    Show picture schedules first
                  </strong>
                  Simple Morning / Night icons with voice summaries.
                </span>
              </label>
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: Serene Interactive Health Notebook with Google-Style AI Autocomplete */}
        <section className="lg:col-span-7 bg-[#FAF8F4] rounded-3xl border border-[#DFD8CC] p-6 sm:p-7 flex flex-col">
          {/* Calm Chapter Tabs */}
          <div
            role="tablist"
            aria-label="Health profile sections"
            className="grid grid-cols-3 gap-2 p-1.5 rounded-2xl bg-[#EFEBE3] border border-[#E2DBD0]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'conditions'}
              data-testid="tab-conditions"
              onClick={() => setActiveTab('conditions')}
              className={`min-h-[44px] py-2.5 px-2 sm:px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap ${
                activeTab === 'conditions'
                  ? 'bg-white text-[#892243] shadow-xs'
                  : 'text-[#574C44] hover:text-[#1E1916]'
              }`}
            >
              <HeartPulse className="hidden sm:block w-4 h-4 shrink-0" />
              <span>Conditions</span>
              {patientProfile.conditions.length > 0 && (
                <span className="font-mono text-[11px] tabular-nums opacity-85">
                  {patientProfile.conditions.length}
                </span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'allergies'}
              data-testid="tab-allergies"
              onClick={() => setActiveTab('allergies')}
              className={`min-h-[44px] py-2.5 px-2 sm:px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap ${
                activeTab === 'allergies'
                  ? 'bg-white text-[#892243] shadow-xs'
                  : 'text-[#574C44] hover:text-[#1E1916]'
              }`}
            >
              <ShieldAlert className="hidden sm:block w-4 h-4 shrink-0" />
              <span>Allergies</span>
              {patientProfile.allergies.length > 0 && (
                <span className="font-mono text-[11px] tabular-nums opacity-85">
                  {patientProfile.allergies.length}
                </span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'medicines'}
              data-testid="tab-medicines"
              onClick={() => setActiveTab('medicines')}
              className={`min-h-[44px] py-2.5 px-2 sm:px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap ${
                activeTab === 'medicines'
                  ? 'bg-white text-[#892243] shadow-xs'
                  : 'text-[#574C44] hover:text-[#1E1916]'
              }`}
            >
              <Pill className="hidden sm:block w-4 h-4 shrink-0" />
              <span>Daily Meds</span>
              {patientProfile.standingMeds.length > 0 && (
                <span className="font-mono text-[11px] tabular-nums opacity-85">
                  {patientProfile.standingMeds.length}
                </span>
              )}
            </button>
          </div>

          {/* TAB 1: HEALTH CONDITIONS */}
          {activeTab === 'conditions' && (
            <div role="tabpanel" className="mt-6 space-y-6">
              <div>
                <h2 className="font-editorial text-2xl font-bold text-[#1E1916]">Health Conditions</h2>
                <p className="text-xs sm:text-sm text-[#6E625A] mt-1">
                  Search any condition or symptom.
                </p>
              </div>

              <div>
                <label htmlFor="condition-autocomplete" className="sr-only">
                  Search health conditions
                </label>
                <SmartAutocompleteInput
                  id="condition-autocomplete"
                  mode="condition"
                  value={conditionQuery}
                  onChange={setConditionQuery}
                  onSelectItem={addCondition}
                  excludeLabels={patientProfile.conditions}
                  patientSex={patientProfile.sex}
                  placeholder="Type a condition (e.g., diabetes, high bp, migraine, asthma, thyroid)…"
                />
              </div>

              {/* Selected Conditions */}
              <div>
                <div className="flex items-baseline justify-between mb-2.5">
                  <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#7A6D64]">
                    Added to Your Profile
                  </p>
                  <span className="text-xs text-[#9E2B50] font-medium">
                    {patientProfile.conditions.length} selected
                  </span>
                </div>

                {patientProfile.conditions.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {patientProfile.conditions.map((cond) => (
                      <span
                        key={cond}
                        className="inline-flex items-center gap-2 pl-3.5 pr-2 py-2 rounded-xl bg-[#9E2B50] text-white text-xs font-medium shadow-2xs"
                      >
                        <span>{cond}</span>
                        <button
                          type="button"
                          onClick={() => removeCondition(cond)}
                          aria-label={`Remove ${cond}`}
                          className="p-0.5 rounded-md hover:bg-white/20 transition-colors cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-[#D8CFC2] bg-white/60 px-4 py-5 text-center">
                    <p className="text-xs text-[#7A6D64]">
                      No conditions yet. Search above or pick below.
                    </p>
                  </div>
                )}
              </div>

              {/* Quiet Quick Picks */}
              <div className="pt-4 border-t border-[#E8E2D7]">
                <p className="text-xs font-medium text-[#7A6D64] mb-2.5">Commonly added</p>
                <div className="flex flex-wrap gap-2">
                  {COMMON_CONDITIONS.filter(
                    (cond) => !(patientProfile.sex === 'male' && cond.toLowerCase().includes('pregnan'))
                  )
                    .slice(0, 12)
                    .map((cond) => {
                      const active = patientProfile.conditions.some(
                        (c) => c.toLowerCase() === cond.toLowerCase()
                      );
                      return (
                        <button
                          key={cond}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleCondition(cond)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-xl border transition-all cursor-pointer ${
                            active
                              ? 'bg-[#FCEEF2] border-[#C56E89] text-[#892243]'
                              : 'bg-white border-[#E2DBD0] text-[#4A3F39] hover:border-[#C56E89]/60 hover:bg-[#FFFBFD]'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {cond}
                        </button>
                      );
                    })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: MEDICINE ALLERGIES */}
          {activeTab === 'allergies' && (
            <div role="tabpanel" className="mt-6 space-y-6">
              <div>
                <h2 className="font-editorial text-2xl font-bold text-[#1E1916]">Medicine Allergies</h2>
                <p className="text-xs sm:text-sm text-[#6E625A] mt-1">
                  Add any drug or drug-family allergy.
                </p>
              </div>

              <div>
                <label htmlFor="allergy-autocomplete" className="sr-only">
                  Search medicine allergies
                </label>
                <SmartAutocompleteInput
                  id="allergy-autocomplete"
                  mode="allergy"
                  value={allergyQuery}
                  onChange={setAllergyQuery}
                  onSelectItem={addAllergy}
                  excludeLabels={patientProfile.allergies}
                  placeholder="Type an allergy (e.g., penicillin, sulfa, ibuprofen, aspirin, amoxicillin)…"
                />
              </div>

              {/* Selected Allergies */}
              <div>
                <div className="flex items-baseline justify-between mb-2.5">
                  <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#7A6D64]">
                    Protected Allergies
                  </p>
                  <span className="text-xs text-[#9E2B50] font-medium">
                    {patientProfile.allergies.length} selected
                  </span>
                </div>

                {patientProfile.allergies.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {patientProfile.allergies.map((al) => (
                      <span
                        key={al}
                        className="inline-flex items-center gap-2 pl-3.5 pr-2 py-2 rounded-xl bg-[#9E2B50] text-white text-xs font-medium shadow-2xs"
                      >
                        <span>{al}</span>
                        <button
                          type="button"
                          onClick={() => removeAllergy(al)}
                          aria-label={`Remove ${al}`}
                          className="p-0.5 rounded-md hover:bg-white/20 transition-colors cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-[#D8CFC2] bg-white/60 px-4 py-5 text-center">
                    <p className="text-xs text-[#7A6D64]">
                      No allergies listed yet.
                    </p>
                  </div>
                )}
              </div>

              {/* Quiet Quick Picks */}
              <div className="pt-4 border-t border-[#E8E2D7]">
                <p className="text-xs font-medium text-[#7A6D64] mb-2.5">Common drug allergies</p>
                <div className="flex flex-wrap gap-2">
                  {COMMON_ALLERGIES.map((al) => {
                    const active = patientProfile.allergies.some(
                      (a) => a.toLowerCase() === al.toLowerCase()
                    );
                    return (
                      <button
                        key={al}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleAllergy(al)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-xl border transition-all cursor-pointer ${
                          active
                            ? 'bg-[#FCEEF2] border-[#C56E89] text-[#892243]'
                            : 'bg-white border-[#E2DBD0] text-[#4A3F39] hover:border-[#C56E89]/60 hover:bg-[#FFFBFD]'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}
                        {al}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: DAILY MEDICINES */}
          {activeTab === 'medicines' && (
            <div role="tabpanel" className="mt-6 space-y-6">
              <div>
                <h2 className="font-editorial text-2xl font-bold text-[#1E1916]">Daily Medicines</h2>
                <p className="text-xs sm:text-sm text-[#6E625A] mt-1">
                  Add the medicines you take daily.
                </p>
              </div>

              <form onSubmit={handleAddStandingMed} className="space-y-3">
                <div>
                  <label htmlFor="standing-med-name" className="sr-only">
                    Medicine Name
                  </label>
                  <DrugAutocompleteInput
                    id="standing-med-name"
                    value={newMedName}
                    onChange={setNewMedName}
                    onSelectSuggestion={handleSelectDailyDrugSuggestion}
                    showSearchIcon
                    placeholder="Type a medicine name (e.g., Metformin, Ozempic, Lisinopril, Ibuprofen)…"
                    inputClassName="w-full h-11 pl-10 pr-4 text-sm bg-white border border-[#DED7CB] rounded-xl text-[#1E1916] placeholder:text-[#92857C] focus:outline-none focus:border-[#A12C52] focus:ring-2 focus:ring-[#A12C52]/15 transition-all"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-3">
                    <label
                      htmlFor="standing-med-dose"
                      className="block text-xs font-medium text-[#574C44] mb-1"
                    >
                      Dose (mg, optional)
                    </label>
                    <input
                      id="standing-med-dose"
                      type="number"
                      step="any"
                      min={0.01}
                      value={newMedDose}
                      onChange={(e) => setNewMedDose(e.target.value)}
                      placeholder="e.g., 10"
                      className="w-full min-h-[44px] h-11 px-3 text-sm font-mono tabular-nums bg-white border border-[#DED7CB] rounded-xl text-[#1E1916] placeholder:text-[#7A6D64] focus:outline-none focus:border-[#A12C52]"
                    />
                  </div>

                  <div className="sm:col-span-6">
                    <label
                      htmlFor="standing-med-purpose"
                      className="block text-xs font-medium text-[#574C44] mb-1"
                    >
                      Taken for (optional)
                    </label>
                    <input
                      id="standing-med-purpose"
                      type="text"
                      value={newMedPurpose}
                      onChange={(e) => setNewMedPurpose(e.target.value)}
                      placeholder="e.g., Blood pressure, Sleep, Pain…"
                      className="w-full min-h-[44px] h-11 px-3 text-sm bg-white border border-[#DED7CB] rounded-xl text-[#1E1916] placeholder:text-[#7A6D64] focus:outline-none focus:border-[#A12C52]"
                    />
                  </div>

                  <div className="sm:col-span-3 flex items-end">
                    <button
                      type="submit"
                      data-testid="add-daily-med-btn"
                      className="w-full min-h-[44px] h-11 text-xs font-semibold text-white bg-[#892243] hover:bg-[#701936] rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                      Add Pill
                    </button>
                  </div>
                </div>
              </form>

              {lookupStatus && (
                <div
                  className={`px-3.5 py-2.5 rounded-xl border flex items-center gap-2 text-xs ${
                    lookupStatus.verified
                      ? 'bg-[#F0FAF7] border-[#BFE6DC] text-[#0F766E]'
                      : 'bg-[#FFF9EA] border-[#F2DB9B] text-[#9A6800]'
                  }`}
                >
                  {lookupStatus.verified ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{lookupStatus.text}</span>
                </div>
              )}

              {/* Current Daily Pills */}
              <div>
                <div className="flex items-baseline justify-between mb-2.5">
                  <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#7A6D64]">
                    Your Daily List
                  </p>
                  <span className="text-xs text-[#9E2B50] font-medium">
                    {patientProfile.standingMeds.length} listed
                  </span>
                </div>

                {patientProfile.standingMeds.length > 0 ? (
                  <div className="space-y-2.5">
                    {patientProfile.standingMeds.map((med) => (
                      <div
                        key={med.id}
                        className="px-4 py-3 rounded-2xl bg-white border border-[#E6DFD3] flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#1E1916] truncate">
                            {med.name}{' '}
                            <span className="font-mono text-xs font-normal text-[#7A6D64]">
                              · {med.doseMg} mg
                            </span>
                          </p>
                          <p className="text-xs text-[#7A6D64] mt-0.5">
                            {med.purpose ? `For ${med.purpose}` : 'Daily medicine'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeStandingMed(med.id)}
                          aria-label={`Remove ${med.name}`}
                          className="p-2 text-[#7A6D64] hover:text-[#9E2B50] rounded-xl hover:bg-[#FCEEF2] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-[#D8CFC2] bg-white/60 px-4 py-6 text-center">
                    <p className="text-xs text-[#7A6D64]">
                      No daily medicines added yet.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Gentle Chapter Footer */}
          <div className="mt-6 pt-5 border-t border-[#E8E2D7] flex items-center justify-between gap-3">
            <p className="text-xs text-[#574C44]">
              Automatically saved to your device
            </p>
            {activeTab === 'conditions' ? (
              <button
                type="button"
                onClick={() => setActiveTab('allergies')}
                className="min-h-[44px] px-2 text-xs font-semibold text-[#892243] hover:text-[#6E1835] cursor-pointer transition-colors"
              >
                Next: Medicine Allergies →
              </button>
            ) : activeTab === 'allergies' ? (
              <button
                type="button"
                onClick={() => setActiveTab('medicines')}
                className="min-h-[44px] px-2 text-xs font-semibold text-[#892243] hover:text-[#6E1835] cursor-pointer transition-colors"
              >
                Next: Daily Medicines →
              </button>
            ) : (
              <button
                type="button"
                onClick={syncStandingToSafetyLab}
                className="min-h-[44px] px-2 text-xs font-semibold text-[#892243] hover:text-[#6E1835] cursor-pointer transition-colors"
              >
                Continue to Safety Lab →
              </button>
            )}
          </div>
        </section>
      </div>

      {/* Active Personal Protections Summary Bento (Compact, never cut off) */}
      <section className="mt-8 pb-4 grid grid-cols-1 md:grid-cols-3 gap-5">
        <TiltCard3D
          maxTilt={4.5}
          onClick={() => setActiveTab('conditions')}
          className="rounded-2xl bg-[#FAF8F4] border border-[#DFD8CC] p-5 cursor-pointer hover:border-[#A12C52]/55 flex flex-col justify-between min-h-[156px]"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#9E2B50]">Body &amp; Conditions Guard</span>
              <ShieldCheck className="w-4 h-4 text-[#0F766E]" />
            </div>
            <h3 className="font-editorial text-xl font-bold text-[#1E1916] mt-2">
              {patientProfile.conditions.length > 0
                ? `${patientProfile.conditions.length} condition${patientProfile.conditions.length === 1 ? '' : 's'} actively screened`
                : 'Ready to screen conditions'}
            </h3>
            <p className="mt-1.5 text-xs text-[#6E625A] leading-relaxed">
              {patientProfile.conditions.length > 0
                ? `Watching ${patientProfile.conditions.slice(0, 2).join(', ')}${patientProfile.conditions.length > 2 ? ' and more' : ''}.`
                : 'Flags clashes with your health conditions.'}
            </p>
          </div>
          <p className="mt-4 pt-3 border-t border-[#EAE4D9] text-xs font-semibold text-[#9E2B50]">
            Manage conditions
          </p>
        </TiltCard3D>

        <TiltCard3D
          maxTilt={4.5}
          onClick={() => setActiveTab('allergies')}
          className="rounded-2xl bg-gradient-to-br from-[#B54368] via-[#C65379] to-[#D6668C] text-white border border-[#A23659]/45 p-5 cursor-pointer flex flex-col justify-between min-h-[156px]"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#FFF0F5]">Cross-Reactivity Shield</span>
              <ShieldAlert className="w-4 h-4 text-[#FFE08A]" />
            </div>
            <h3 className="font-editorial text-xl font-bold text-white mt-2">
              {patientProfile.allergies.length > 0
                ? `${patientProfile.allergies.length} allergy lock${patientProfile.allergies.length === 1 ? '' : 's'} active`
                : 'Zero allergy locks set'}
            </h3>
            <p className="mt-1.5 text-xs text-[#FFF0F5]/95 leading-relaxed">
              {patientProfile.allergies.length > 0
                ? `Blocking ${patientProfile.allergies.slice(0, 2).join(', ')} and related families.`
                : 'Blocks allergic drugs and related families.'}
            </p>
          </div>
          <p className="mt-4 pt-3 border-t border-white/20 text-xs font-semibold text-[#FFE08A]">
            Update allergies
          </p>
        </TiltCard3D>

        <TiltCard3D
          maxTilt={4.5}
          onClick={syncStandingToSafetyLab}
          glareColor="rgba(255, 224, 138, 0.25)"
          className="rounded-2xl bg-[#B82C09] text-white border border-[#962307] p-5 cursor-pointer flex flex-col justify-between min-h-[156px]"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#FFF4D2]">Ready to Verify</span>
              <Pill className="w-4 h-4 text-[#FFF4D2]" />
            </div>
            <h3 className="font-editorial text-xl font-bold text-white mt-2">
              {patientProfile.standingMeds.length > 0
                ? `Check ${patientProfile.standingMeds.length} daily pill${patientProfile.standingMeds.length === 1 ? '' : 's'} now`
                : 'Run your first safety check'}
            </h3>
            <p className="mt-1.5 text-xs text-white/95 leading-relaxed">
              Scan bottles, inspect risks, and view in 3D.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-white/20 flex items-center justify-between text-xs font-semibold text-white">
            <span>Open Pill Safety Lab</span>
            <ArrowRight className="w-4 h-4" />
          </div>
        </TiltCard3D>
      </section>
    </div>
  );
}
