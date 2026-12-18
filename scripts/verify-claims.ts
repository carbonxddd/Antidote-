import fs from 'node:fs';
import path from 'node:path';
import { formatBucketLabel, runClinicalAccuracyBenchmark } from '../src/clinical/accuracyBenchmark';

export interface VerifyStepRecord {
  step: string;
  status: 'PASS' | 'FAIL' | 'SKIPPED';
  counts: string;
  durationMs: number;
}

export interface VerifyStatsPayload {
  generatedAtIso: string;
  overallStatus: 'PASS' | 'FAIL';
  steps: VerifyStepRecord[];
  benchmark: {
    totalCases: number;
    passedCount: number;
    missedCount: number;
    accuracyPercent: number;
    corePassed: number;
    coreTotal: number;
    corePercent: number;
    holdoutPassed: number;
    holdoutTotal: number;
    holdoutPercent: number;
    dangerousCaught: number;
    dangerousTotal: number;
    dangerousMissedAsClearCount: number;
    noRiskCleared: number;
    noRiskTotal: number;
    misses: Array<{
      id: string;
      expected: string;
      actual: string;
      note: string;
    }>;
  };
}

export function collectBenchmarkSnapshot(): VerifyStatsPayload['benchmark'] {
  const b = runClinicalAccuracyBenchmark();
  return {
    totalCases: b.totalCases,
    passedCount: b.passedCount,
    missedCount: b.missedCount,
    accuracyPercent: b.accuracyPercent,
    corePassed: b.corePassed,
    coreTotal: b.coreTotal,
    corePercent: Math.round((b.corePassed / b.coreTotal) * 100),
    holdoutPassed: b.holdoutPassed,
    holdoutTotal: b.holdoutTotal,
    holdoutPercent: Math.round((b.holdoutPassed / b.holdoutTotal) * 100),
    dangerousCaught: b.dangerousCaught,
    dangerousTotal: b.dangerousTotal,
    dangerousMissedAsClearCount: b.dangerousMissedAsClearCount,
    noRiskCleared: b.noRiskCleared,
    noRiskTotal: b.noRiskTotal,
    misses: b.results
      .filter((r) => !r.passed)
      .map((r) => ({
        id: r.spec.id,
        expected: formatBucketLabel(r.spec.expectedBucket),
        actual: formatBucketLabel(r.actualBucket),
        note: r.honestNote,
      })),
  };
}

export function renderTestResultsMarkdown(stats: VerifyStatsPayload): string {
  const lines: string[] = [
    '# Antidote Verification Results',
    '',
    '> Auto-generated from real `npm run verify:judge` execution (`scripts/verify-claims.ts`). Never hand-edit counts.',
    '',
    '## Summary',
    '',
    '| Step | Status | Counts | Duration |',
    '| --- | --- | --- | --- |',
  ];

  for (const s of stats.steps) {
    lines.push(`| ${s.step} | ${s.status} | ${s.counts} | ${s.durationMs}ms |`);
  }

  const b = stats.benchmark;
  lines.push(
    '',
    '## Clinical Accuracy Benchmark (30 Offline Cases)',
    '',
    `- **Overall accuracy**: ${b.passedCount}/${b.totalCases} (${b.accuracyPercent}%)`,
    `- **Core suite**: ${b.corePassed}/${b.coreTotal} (${b.corePercent}%)`,
    `- **Unseen FDA Holdout**: ${b.holdoutPassed}/${b.holdoutTotal} (${b.holdoutPercent}%)`,
    `- **Dangerous caught as Danger**: ${b.dangerousCaught}/${b.dangerousTotal}`,
    `- **Dangerous shown as Clear**: ${b.dangerousMissedAsClearCount}/${b.dangerousTotal}`,
    `- **No-risk regimens cleared cleanly**: ${b.noRiskCleared}/${b.noRiskTotal}`,
    '',
    '### Honest Benchmark Misses',
    ''
  );

  for (const m of b.misses) {
    lines.push(`- \`${m.id}\` — Expected **${m.expected}**, got **${m.actual}**: ${m.note}`);
  }
  lines.push('');
  return lines.join('\n');
}

function listMarkdownFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listMarkdownFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      results.push(full);
    }
  }
  return results;
}

export function validateDocumentationClaims(rootDir: string, stats: VerifyStatsPayload): string[] {
  const errors: string[] = [];
  const readmePath = path.join(rootDir, 'README.md');
  if (!fs.existsSync(readmePath)) {
    errors.push('README.md is missing.');
    return errors;
  }

  const readme = fs.readFileSync(readmePath, 'utf8');
  if (!readme.includes('TEST_RESULTS.md')) {
    errors.push('README.md must link to TEST_RESULTS.md for live test suite counts.');
  }

  const b = stats.benchmark;
  const requiredTokens = [
    `${b.passedCount}/${b.totalCases}`,
    `${b.accuracyPercent}%`,
    `${b.corePassed}/${b.coreTotal}`,
    `${b.corePercent}%`,
    `${b.holdoutPassed}/${b.holdoutTotal}`,
    `${b.holdoutPercent}%`,
    `${b.dangerousMissedAsClearCount}/${b.dangerousTotal}`,
    `${b.noRiskCleared}/${b.noRiskTotal}`,
  ];
  for (const tok of requiredTokens) {
    if (!readme.includes(tok)) {
      errors.push(`README.md is missing real benchmark figure "${tok}".`);
    }
  }

  for (const miss of b.misses) {
    if (!readme.includes(miss.id)) {
      errors.push(`README.md must document honest benchmark miss "${miss.id}".`);
    }
  }

  const mdFiles = [readmePath, ...listMarkdownFiles(path.join(rootDir, 'docs'))];
  const hardcodedSuiteCountPattern =
    /\b\d+\s+(?:unit|e2e|playwright|mcp|clinical|regression)\s+tests?\b|\b\d+\/\d+\s+(?:unit|e2e|mcp|clinical|regression)?\s*tests?\s+pass|\b\d+\s+passing\s+tests?\b/gi;

  for (const mdPath of mdFiles) {
    const content = fs.readFileSync(mdPath, 'utf8');
    const matches = content.match(hardcodedSuiteCountPattern);
    if (matches && matches.length > 0) {
      errors.push(
        `${path.relative(rootDir, mdPath)} contains hardcoded test counts (${matches.join(
          ', '
        )}). Link TEST_RESULTS.md instead.`
      );
    }
  }

  return errors;
}

function main() {
  const rootDir = process.cwd();
  const statsPath = path.join(rootDir, '.verify-stats.json');
  const writeOnly = process.argv.includes('--write-only');

  let stats: VerifyStatsPayload;
  if (fs.existsSync(statsPath)) {
    stats = JSON.parse(fs.readFileSync(statsPath, 'utf8')) as VerifyStatsPayload;
  } else {
    stats = {
      generatedAtIso: new Date().toISOString(),
      overallStatus: 'PASS',
      steps: [],
      benchmark: collectBenchmarkSnapshot(),
    };
  }

  // Always refresh benchmark fields directly from source of truth
  stats.benchmark = collectBenchmarkSnapshot();

  const md = renderTestResultsMarkdown(stats);
  fs.writeFileSync(path.join(rootDir, 'TEST_RESULTS.md'), md, 'utf8');

  if (writeOnly) {
    console.log('Updated TEST_RESULTS.md from .verify-stats.json');
    return;
  }

  const errors = validateDocumentationClaims(rootDir, stats);
  if (errors.length > 0) {
    for (const err of errors) {
      console.error(`CLAIMS CHECK ERROR: ${err}`);
    }
    process.exit(1);
  }

  console.log(
    `Claims check passed: README.md links TEST_RESULTS.md cleanly and matches benchmark ${stats.benchmark.passedCount}/${stats.benchmark.totalCases} (${stats.benchmark.accuracyPercent}%).`
  );
}

main();
