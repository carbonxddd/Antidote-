import type { ClinicalFlag, OrganId } from './types';

export type WarningSourceKind = 'built_in_rule' | 'fda_label' | 'ai_explanation';

export interface WarningSourceMeta {
  kind: WarningSourceKind;
  label: 'Built-in rule' | 'FDA label' | 'AI explanation';
  detail: string;
}

/**
 * Honestly classifies the provenance of every safety warning into one of three
 * transparent sources: Built-in rule, FDA label, or AI explanation.
 */
export function getWarningSourceMeta(flag: ClinicalFlag): WarningSourceMeta {
  const idLower = (flag.id || '').toLowerCase();
  const basisLower = (flag.sourceBasis || '').toLowerCase();

  if (
    idLower.startsWith('ai-') ||
    idLower.startsWith('local-ai-') ||
    basisLower.includes('local ai') ||
    basisLower.includes('ai synthesis') ||
    basisLower.includes('ai explanation')
  ) {
    return {
      kind: 'ai_explanation',
      label: 'AI explanation',
      detail: flag.sourceBasis || 'Local clinical AI synthesis',
    };
  }

  if (
    idLower.startsWith('fda-') ||
    basisLower.includes('live us openfda') ||
    basisLower.includes('openfda')
  ) {
    return {
      kind: 'fda_label',
      label: 'FDA label',
      detail: flag.sourceBasis || 'Live US OpenFDA drug label',
    };
  }

  return {
    kind: 'built_in_rule',
    label: 'Built-in rule',
    detail: flag.sourceBasis || 'Deterministic offline clinical rule',
  };
}

export const ORGAN_DISPLAY_NAMES: Record<OrganId, string> = {
  brain: 'Brain',
  heart: 'Heart',
  lungs: 'Lungs',
  stomach: 'Stomach',
  liver: 'Liver',
  kidneys: 'Kidneys',
  blood: 'Bloodstream',
};

/**
 * Picks the single best 3D organ to zoom into for any clinical warning.
 */
export function getPrimaryOrganForFlag(flag: ClinicalFlag): OrganId {
  if (Array.isArray(flag.affectedOrgans) && flag.affectedOrgans.length > 0) {
    // Prefer visible solid organ over bloodstream if both are listed
    const solid = flag.affectedOrgans.find((o) => o !== 'blood');
    return solid ?? flag.affectedOrgans[0];
  }

  const text = `${flag.title} ${flag.mechanism} ${flag.clinicalConsequence}`.toLowerCase();
  if (/stomach|gastric|gi bleed|ulcer|gastro/.test(text)) return 'stomach';
  if (/kidney|renal|egfr|nephro|potassium|hyperkalemia/.test(text)) return 'kidneys';
  if (/heart|qt|arrhythmia|cardiac|blood pressure|hypotension/.test(text)) return 'heart';
  if (/liver|hepat|cyp|cirrhosis/.test(text)) return 'liver';
  if (/lung|asthma|bronch|respiratory|breathing/.test(text)) return 'lungs';
  if (/brain|serotonin|sedation|seizure|cns|drowsi/.test(text)) return 'brain';
  return 'blood';
}

export function buildBodyDeepLink(flag: ClinicalFlag): string {
  const organ = getPrimaryOrganForFlag(flag);
  const params = new URLSearchParams({
    organ,
    zoom: '1',
    peak: '1',
    from: 'warning',
    title: flag.title.slice(0, 110),
  });
  return `/simulator?${params.toString()}`;
}
