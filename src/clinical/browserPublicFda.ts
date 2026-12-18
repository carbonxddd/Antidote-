import {
  lookupCuratedDrug,
  normalizeDrugName,
  searchLocalDrugs,
  type LocalDrugSuggestion,
} from './drugDatabase';
import {
  searchConditionsOffline,
  type SmartSuggestionItem,
} from './profileSuggestions';
import type { Citation, OpenFdaSummary } from './types';

function truncateField(arr: unknown, maxLen = 700): string | undefined {
  if (!Array.isArray(arr) || arr.length === 0) return undefined;
  const joined = arr.map((s) => String(s)).join(' ').replace(/\s+/g, ' ').trim();
  if (!joined) return undefined;
  return joined.length > maxLen ? `${joined.slice(0, maxLen)}…` : joined;
}

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const CACHE_MAX = 200;
const CACHE_TTL_MS = 15 * 60 * 1000;
const openFdaCache = new Map<string, { value: OpenFdaSummary; expiresAt: number }>();

function setBoundedCache<T>(map: Map<string, { value: T; expiresAt: number }>, key: string, value: T) {
  if (map.size >= CACHE_MAX) {
    const oldest = map.keys().next().value;
    if (oldest) map.delete(oldest);
  }
  map.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

interface RxNormInfo {
  rxcui?: string;
  genericName?: string;
  pharmClass?: string;
}

/**
 * Direct browser/runtime lookup against public, keyless US NIH RxNorm.
 * Receives ONLY sanitized medicine names — never patient names, emails, or photos.
 */
export async function resolveViaPublicRxNorm(cleanedName: string): Promise<RxNormInfo> {
  if (!cleanedName || cleanedName.length < 3 || /\d{3,}/.test(cleanedName)) {
    return {};
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const idUrl = `https://rxnav.nlm.nih.gov/REST/rxcui.json?name=${encodeURIComponent(cleanedName)}&search=2`;
    const idRes = await fetch(idUrl, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!idRes.ok) {
      clearTimeout(timer);
      return {};
    }
    const idJson = (await idRes.json()) as { idGroup?: { rxnormId?: string[] } };
    const rxcui = idJson.idGroup?.rxnormId?.[0];
    if (!rxcui || !/^\d+$/.test(rxcui)) {
      clearTimeout(timer);
      return {};
    }

    const [relRes, classRes] = await Promise.all([
      fetch(`https://rxnav.nlm.nih.gov/REST/rxcui/${rxcui}/related.json?tty=IN`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      }).catch(() => null),
      fetch(`https://rxnav.nlm.nih.gov/REST/rxclass/class/byRxcui.json?rxcui=${rxcui}&relaSource=FDASPL`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      }).catch(() => null),
    ]);
    clearTimeout(timer);

    let genericName: string | undefined;
    if (relRes && relRes.ok) {
      const relJson = (await relRes.json()) as {
        relatedGroup?: { conceptGroup?: Array<{ conceptProperties?: Array<{ name?: string }> }> };
      };
      genericName = relJson.relatedGroup?.conceptGroup?.[0]?.conceptProperties?.[0]?.name;
    }

    let pharmClass: string | undefined;
    if (classRes && classRes.ok) {
      const classJson = (await classRes.json()) as {
        rxclassDrugInfoList?: { rxclassDrugInfo?: Array<{ rxclassMinConceptItem?: { className?: string } }> };
      };
      pharmClass = classJson.rxclassDrugInfoList?.rxclassDrugInfo?.[0]?.rxclassMinConceptItem?.className;
    }

    return { rxcui, genericName, pharmClass };
  } catch {
    clearTimeout(timer);
    return {};
  }
}

async function queryPublicOpenFdaRaw(
  searchTerm: string,
  rawDrugName: string
): Promise<{ summary: OpenFdaSummary | null; hadTransportError: boolean }> {
  const baseToken = searchTerm.split(' ')[0];
  const queries = [
    `openfda.generic_name:"${searchTerm}"`,
    `openfda.brand_name:"${searchTerm}"`,
    `openfda.substance_name:"${searchTerm}"`,
    ...(baseToken.length >= 4 && baseToken !== searchTerm
      ? [`openfda.generic_name:"${baseToken}"`, `openfda.brand_name:"${baseToken}"`]
      : []),
  ];

  let hadTransportError = false;

  for (const q of queries) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3200);
    try {
      const url = `https://api.fda.gov/drug/label.json?search=${encodeURIComponent(q)}&limit=1`;
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      clearTimeout(timer);
      if (!res.ok) {
        if (res.status >= 500 || res.status === 429) {
          hadTransportError = true;
        }
        continue;
      }

      const data = (await res.json()) as { results?: Array<Record<string, unknown>> };
      const first = data?.results?.[0];
      if (!first) continue;

      const openfda = (first.openfda ?? {}) as Record<string, string[] | undefined>;
      const genericName = openfda.generic_name?.[0];
      const brandName = openfda.brand_name?.[0];
      const pharmClass = openfda.pharm_class_epc?.[0] ?? openfda.pharm_class_moa?.[0];
      const rxnormCui = openfda.rxcui?.[0];
      const setId = typeof first.set_id === 'string' ? first.set_id : undefined;

      return {
        hadTransportError: false,
        summary: {
          query: rawDrugName,
          found: true,
          genericName,
          brandName,
          pharmClass,
          rxnormCui,
          indications: truncateField(first.indications_and_usage, 600),
          boxedWarning: truncateField(first.boxed_warning, 600),
          contraindications: truncateField(first.contraindications, 700),
          drugInteractions: truncateField(first.drug_interactions, 900),
          clinicalPharmacology: truncateField(first.clinical_pharmacology ?? first.pharmacokinetics, 700),
          warnings: truncateField(first.warnings_and_cautions ?? first.warnings, 600),
          pregnancyWarning: truncateField(first.pregnancy ?? first.pregnancy_or_breast_feeding, 500),
          fdaUrl: setId
            ? `https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${encodeURIComponent(setId)}`
            : `https://api.fda.gov/drug/label.json?search=${encodeURIComponent(q)}&limit=1`,
        },
      };
    } catch {
      clearTimeout(timer);
      hadTransportError = true;
    }
  }
  return { summary: null, hadTransportError };
}

/**
 * Direct keyless lookup against US OpenFDA Drug Labeling + NIH RxNorm.
 * Runs entirely client-side (no Antidote backend API required) and gracefully returns found:false offline.
 */
export async function fetchPublicOpenFdaLabel(rawDrugName: string): Promise<OpenFdaSummary> {
  const cleaned = rawDrugName
    .replace(/\d+(\.\d+)?\s*(mg|mcg|g|ml|iu|%)\b/gi, '')
    .replace(/[^a-zA-Z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned || cleaned.length < 2) {
    return { query: rawDrugName, found: false };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { query: rawDrugName, found: false };
  }

  const cacheKey = cleaned.toLowerCase();
  const cached = openFdaCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { ...cached.value, query: rawDrugName };
  }

  const curated = lookupCuratedDrug(cleaned);
  const directQuery = await queryPublicOpenFdaRaw(cleaned, rawDrugName);
  let result: OpenFdaSummary | null = directQuery.summary;
  let hadTransportError = directQuery.hadTransportError;

  if (!result) {
    const rxInfo = await resolveViaPublicRxNorm(cleaned);
    const fallbackTerm =
      rxInfo.genericName || (curated ? curated.canonicalName.replace(/_/g, ' ') : undefined);
    if (fallbackTerm && fallbackTerm.toLowerCase() !== cleaned.toLowerCase()) {
      const bridgedQuery = await queryPublicOpenFdaRaw(fallbackTerm, rawDrugName);
      hadTransportError = hadTransportError || bridgedQuery.hadTransportError;
      if (bridgedQuery.summary) {
        result = {
          ...bridgedQuery.summary,
          rxnormCui: bridgedQuery.summary.rxnormCui || rxInfo.rxcui,
          pharmClass: bridgedQuery.summary.pharmClass || rxInfo.pharmClass,
        };
      }
    }
    if (!result && rxInfo.rxcui) {
      hadTransportError = false;
      result = {
        query: rawDrugName,
        found: true,
        genericName: rxInfo.genericName || cleaned,
        pharmClass: rxInfo.pharmClass || 'NIH RxNorm Verified Medication',
        rxnormCui: rxInfo.rxcui,
        fdaUrl: `https://mor.nlm.nih.gov/RxNav/search?searchBy=RXCUI&searchTerm=${encodeURIComponent(rxInfo.rxcui)}`,
      };
    }
  }

  const finalSummary: OpenFdaSummary = result ?? {
    query: rawDrugName,
    found: false,
    ...(hadTransportError ? { networkError: true } : {}),
  };
  if (!hadTransportError) {
    setBoundedCache(openFdaCache, cacheKey, finalSummary);
  }
  return finalSummary;
}

const PUBMED_QUERY_STOPWORDS = new Set([
  'and',
  'or',
  'not',
  'title',
  'abstract',
  'tiab',
  'mesh',
  'interaction',
  'interactions',
  'adverse',
  'toxicity',
  'safety',
  'contraindication',
  'contraindications',
  'pharmacokinetics',
  'pharmacokinetic',
  'pharmacology',
  'drug',
  'drugs',
  'clinical',
  'effect',
  'effects',
  'risk',
  'therapy',
  'treatment',
  'patient',
  'patients',
]);

/**
 * Extracts meaningful medication tokens from a PubMed query string so returned
 * article titles can be verified for clinical relevance.
 */
export function extractPubMedDrugTerms(queryText: string): string[] {
  const terms: string[] = [];
  const seen = new Set<string>();

  const quotedMatches = queryText.matchAll(/"([^"]{3,})"/g);
  for (const m of quotedMatches) {
    const cleaned = m[1].trim().toLowerCase();
    if (cleaned.length >= 3 && !PUBMED_QUERY_STOPWORDS.has(cleaned) && !seen.has(cleaned)) {
      seen.add(cleaned);
      terms.push(cleaned);
    }
  }

  if (terms.length > 0) return terms;

  const stripped = queryText.replace(/\[[^\]]+\]/g, ' ');
  for (const raw of stripped.split(/[^a-zA-Z0-9-]+/)) {
    const token = raw.trim().toLowerCase();
    if (token.length >= 4 && !PUBMED_QUERY_STOPWORDS.has(token) && !seen.has(token)) {
      seen.add(token);
      terms.push(token);
    }
  }
  return terms;
}

/**
 * Filters PubMed citations so only papers whose title explicitly references the
 * queried medication(s) are surfaced—preventing off-topic abstract matches
 * (e.g. unrelated antivirals, beverages, or charcoal studies) from appearing in FDA Sources.
 */
export function filterRelevantPubMedCitations(
  citations: Citation[],
  requiredDrugTerms: string[],
  maxResults = 3
): Citation[] {
  if (requiredDrugTerms.length === 0) return citations.slice(0, maxResults);

  const normalizedTerms = requiredDrugTerms
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length >= 3);
  if (normalizedTerms.length === 0) return citations.slice(0, maxResults);

  const scored: Array<{ citation: Citation; matchCount: number; hasSafetyTopic: boolean }> = [];
  for (const citation of citations) {
    const titleLower = citation.title.toLowerCase();
    let matchCount = 0;
    for (const term of normalizedTerms) {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const boundaryRegex = new RegExp(`\\b${escaped}`, 'i');
      if (boundaryRegex.test(titleLower)) {
        matchCount++;
      }
    }
    if (matchCount === 0) continue;

    // When querying a specific drug pair, require either both drugs in the title,
    // or one drug + an explicit safety/interaction/bleeding/renal/toxicity clinical term.
    const hasSafetyTopic =
      /\b(interact|bleed|hemorrhag|haemorrhag|adverse|toxic|renal|kidney|injur|contraindicat|pharmacokinet|inr|anticoagul|nsaid|safety|overdose|arrhythmia|qt|hypoglyc|hepatic|liver)\b/i.test(
        titleLower
      );
    if (normalizedTerms.length >= 2 && matchCount < 2 && !hasSafetyTopic) {
      continue;
    }

    scored.push({ citation, matchCount, hasSafetyTopic });
  }

  scored.sort((a, b) => {
    if (b.matchCount !== a.matchCount) return b.matchCount - a.matchCount;
    return Number(b.hasSafetyTopic) - Number(a.hasSafetyTopic);
  });

  return scored.slice(0, maxResults).map((s) => s.citation);
}

/**
 * Direct keyless lookup against US NIH PubMed E-Utilities for peer-reviewed citations.
 */
export async function fetchPublicPubMedCitations(queryText: string, maxResults = 3): Promise<Citation[]> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return [];
  const cleanTerm = queryText
    .replace(/[^a-zA-Z0-9\s+\-()"[\]/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
  if (!cleanTerm) return [];

  const requiredDrugTerms = extractPubMedDrugTerms(cleanTerm);
  const fetchCount = Math.max(maxResults * 3, 8);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3200);
  try {
    const searchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(
      cleanTerm
    )}&retmax=${fetchCount}&sort=relevance&retmode=json`;
    const searchRes = await fetch(searchUrl, { signal: controller.signal });
    if (!searchRes.ok) {
      clearTimeout(timer);
      return [];
    }
    const searchJson = (await searchRes.json()) as { esearchresult?: { idlist?: string[] } };
    const ids = (searchJson.esearchresult?.idlist ?? []).filter((id) => /^\d+$/.test(id));
    if (ids.length === 0) {
      clearTimeout(timer);
      return [];
    }

    const summaryUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${ids.join(
      ','
    )}&retmode=json`;
    const sumRes = await fetch(summaryUrl, { signal: controller.signal });
    clearTimeout(timer);
    if (!sumRes.ok) return [];

    const sumJson = (await sumRes.json()) as {
      result?: Record<string, { title?: string; source?: string; pubdate?: string }>;
    };
    const citations: Citation[] = [];
    for (const id of ids) {
      const rec = sumJson.result?.[id];
      if (!rec?.title) continue;
      const journalMeta = [rec.source, rec.pubdate].filter(Boolean).join(' · ');
      citations.push({
        title: `PubMed (PMID ${id}): ${rec.title.replace(/\.$/, '')}`,
        url: `https://pubmed.ncbi.nlm.nih.gov/${id}/`,
        sourceType: 'web_grounding',
        snippet: journalMeta || 'Peer-reviewed clinical literature indexed in NIH PubMed',
      });
    }
    return filterRelevantPubMedCitations(citations, requiredDrugTerms, maxResults);
  } catch {
    clearTimeout(timer);
    return [];
  }
}

/**
 * Direct keyless NIH RxTerms autocomplete merged with Antidote's 270+ local drug library.
 */
export async function fetchPublicDrugSuggestions(
  query: string,
  maxList = 8,
  signal?: AbortSignal
): Promise<LocalDrugSuggestion[]> {
  const localMatches = searchLocalDrugs(query, maxList);
  const clean = query.replace(/[^a-zA-Z0-9\s-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (clean.length < 2 || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return localMatches;
  }

  try {
    const url = `https://clinicaltables.nlm.nih.gov/api/rxterms/v3/search?terms=${encodeURIComponent(
      clean
    )}&ef=STRENGTHS_AND_FORMS,DISPLAY_NAME_SYNONYM&maxList=${maxList}`;
    const res = await fetch(url, { signal });
    if (!res.ok) return localMatches;
    const data = (await res.json()) as [
      number,
      string[],
      { STRENGTHS_AND_FORMS?: string[][]; DISPLAY_NAME_SYNONYM?: string[] },
      string[][]
    ];
    const displayNames = Array.isArray(data?.[1]) ? data[1] : [];
    const strengthsList = data?.[2]?.STRENGTHS_AND_FORMS ?? [];
    const nihMatches: LocalDrugSuggestion[] = [];
    for (let i = 0; i < displayNames.length; i++) {
      const rawName = String(displayNames[i] ?? '').trim();
      if (!rawName) continue;
      const cleanName = rawName.replace(/\s*\([^)]*\)\s*$/, '').trim();
      const firstStrength = Array.isArray(strengthsList[i]) ? String(strengthsList[i][0] ?? '') : '';
      const mgMatch = firstStrength.match(/(\d+(?:\.\d+)?)\s*mg/i);
      const curated = lookupCuratedDrug(cleanName);
      nihMatches.push({
        displayName: curated?.displayName ?? cleanName,
        canonicalName: curated?.canonicalName ?? normalizeDrugName(cleanName),
        matchedAlias: curated?.brandNames?.[0],
        drugClass:
          curated?.drugClass ??
          (firstStrength ? `FDA / NIH RxTerms · ${firstStrength}` : 'FDA / NIH RxTerms Medication'),
        standardDoseMg: curated?.standardDoseMg ?? (mgMatch ? Number(mgMatch[1]) : 10),
        source: curated ? 'offline_library' : 'nih_rxterms',
      });
    }

    const merged: LocalDrugSuggestion[] = [];
    const seen = new Set<string>();
    for (const item of [...localMatches, ...nihMatches]) {
      const key = item.displayName.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(item);
      }
      if (merged.length >= maxList) break;
    }
    return merged;
  } catch {
    return localMatches;
  }
}

/**
 * Direct keyless NIH ClinicalTables condition autocomplete merged with Antidote's local condition catalog.
 */
export async function fetchPublicConditionSuggestions(
  query: string,
  maxList = 8,
  patientSex?: 'female' | 'male' | 'other',
  signal?: AbortSignal
): Promise<SmartSuggestionItem[]> {
  const localMatches = searchConditionsOffline(query, maxList, patientSex);
  const clean = query.replace(/[^a-zA-Z0-9\s-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (clean.length < 2 || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return localMatches;
  }

  try {
    const url = `https://clinicaltables.nlm.nih.gov/api/conditions/v3/search?sf=consumer_name,primary_name&terms=${encodeURIComponent(
      clean
    )}&maxList=${maxList}`;
    const res = await fetch(url, { signal });
    if (!res.ok) return localMatches;
    const data = (await res.json()) as [number, string[], Record<string, unknown>, string[][]];
    const displayRows = Array.isArray(data?.[3]) ? data[3] : [];
    const nihMatches: SmartSuggestionItem[] = [];
    for (const row of displayRows) {
      const label = Array.isArray(row) ? String(row[0] ?? '').trim() : String(row ?? '').trim();
      if (!label) continue;
      nihMatches.push({
        label,
        category: 'NIH Medical Condition',
        source: 'nih_conditions',
      });
    }

    const merged: SmartSuggestionItem[] = [];
    const seen = new Set<string>();
    for (const item of [...localMatches, ...nihMatches]) {
      const key = item.label.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(item);
      }
      if (merged.length >= maxList) break;
    }
    return merged;
  } catch {
    return localMatches;
  }
}
