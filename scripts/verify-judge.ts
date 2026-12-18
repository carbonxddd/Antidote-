import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import {
  collectBenchmarkSnapshot,
  type VerifyStatsPayload,
  type VerifyStepRecord,
} from './verify-claims';

interface StepResult {
  passed: boolean;
  counts: string;
}

function parseTapCounts(output: string): { total: number; passed: number; failed: number } {
  const totalMatch = output.match(/^# tests (\d+)/m);
  const passMatch = output.match(/^# pass (\d+)/m);
  const failMatch = output.match(/^# fail (\d+)/m);
  if (totalMatch && passMatch && failMatch) {
    return {
      total: Number(totalMatch[1]),
      passed: Number(passMatch[1]),
      failed: Number(failMatch[1]),
    };
  }
  const okLines = output.match(/^ok \d+ - /gm)?.length ?? 0;
  const notOkLines = output.match(/^not ok \d+ - /gm)?.length ?? 0;
  return {
    total: okLines + notOkLines,
    passed: okLines,
    failed: notOkLines,
  };
}

function runCommandStep(cmd: string, args: string[]): { status: number; output: string } {
  const res = spawnSync(cmd, args, {
    cwd: process.cwd(),
    env: {
      ...process.env,
      GEMINI_API_KEY: '',
      VITE_SUPABASE_URL: '',
      VITE_SUPABASE_ANON_KEY: '',
    },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const combined = `${res.stdout ?? ''}${res.stderr ?? ''}`;
  if (combined) {
    process.stdout.write(combined);
  }
  return {
    status: res.status ?? 1,
    output: combined,
  };
}

async function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

async function runPreviewSmokeTest(): Promise<StepResult> {
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const viteBin = path.resolve(process.cwd(), 'node_modules/vite/bin/vite.js');
  const child = spawn(
    process.execPath,
    [viteBin, 'preview', '--port', String(port), '--host', '127.0.0.1', '--strictPort', '--bypass-lock'],
    {
      cwd: process.cwd(),
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );

  let stderr = '';
  child.stderr?.on('data', (d) => {
    stderr += d.toString();
  });

  try {
    const deadline = Date.now() + 12_000;
    let htmlOk = false;
    let swOk = false;
    while (Date.now() < deadline) {
      try {
        const res = await fetch(`${baseUrl}/`, { signal: AbortSignal.timeout(1000) });
        if (res.ok) {
          const html = await res.text();
          htmlOk = html.includes('<div id="root">');
          const swRes = await fetch(`${baseUrl}/sw.js`, { signal: AbortSignal.timeout(1000) });
          swOk = swRes.ok;
          break;
        }
      } catch {
        // retry until deadline
      }
      await new Promise((r) => setTimeout(r, 150));
    }
    if (!htmlOk || !swOk) {
      console.error(`Preview smoke test failed (${baseUrl}): htmlOk=${htmlOk}, swOk=${swOk}, ${stderr}`);
      return { passed: false, counts: '0/2 endpoints' };
    }
    console.log(`Preview smoke check passed on ${baseUrl} (/ HTTP 200, /sw.js HTTP 200)`);
    return { passed: true, counts: '2/2 endpoints' };
  } finally {
    child.kill('SIGTERM');
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 1500);
      child.once('exit', () => {
        clearTimeout(timer);
        resolve(undefined);
      });
    });
  }
}

function formatSummaryTable(records: VerifyStepRecord[]): string {
  const col1 = Math.max(28, ...records.map((r) => r.step.length));
  const col2 = 9;
  const col3 = Math.max(18, ...records.map((r) => r.counts.length));
  const sep = `+-${'-'.repeat(col1)}-+-${'-'.repeat(col2)}-+-${'-'.repeat(col3)}-+`;
  const row = (a: string, b: string, c: string) =>
    `| ${a.padEnd(col1)} | ${b.padEnd(col2)} | ${c.padEnd(col3)} |`;

  return [
    '',
    '=== ANTIDOTE JUDGE VERIFICATION SUMMARY ===',
    sep,
    row('Step', 'Status', 'Counts'),
    sep,
    ...records.map((r) => row(r.step, r.status, r.counts)),
    sep,
    '',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// Optional live-network check (`npm run verify:live` -> `verify-judge.ts --live`).
// Skips cleanly when offline.
// ---------------------------------------------------------------------------
interface LiveProbe {
  name: string;
  url: string;
  check: (text: string) => boolean;
}

const LIVE_PROBES: LiveProbe[] = [
  {
    name: 'OpenFDA Warfarin Label',
    url: 'https://api.fda.gov/drug/label.json?search=openfda.generic_name:%22warfarin%22&limit=1',
    check: (txt) => txt.includes('results') && txt.toLowerCase().includes('warfarin'),
  },
  {
    name: 'NIH RxNav RxCUI',
    url: 'https://rxnav.nlm.nih.gov/REST/rxcui.json?name=warfarin',
    check: (txt) => txt.includes('rxnormId'),
  },
  {
    name: 'NIH ClinicalTables RxTerms',
    url: 'https://clinicaltables.nlm.nih.gov/api/rxterms/v3/search?terms=warfarin&maxList=1',
    check: (txt) => txt.toLowerCase().includes('warfarin'),
  },
  {
    name: 'NIH PubMed E-Utilities',
    url: 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=warfarin&retmax=1&retmode=json',
    check: (txt) => txt.includes('esearchresult'),
  },
];

async function runLiveChecks() {
  let networkUnavailable = false;
  let passed = 0;

  for (const probe of LIVE_PROBES) {
    try {
      const res = await fetch(probe.url, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) {
        console.log(`SKIP (HTTP ${res.status}): ${probe.name}`);
        continue;
      }
      const text = await res.text();
      if (!probe.check(text)) {
        console.error(`FAIL: unexpected payload from ${probe.name}`);
        process.exit(1);
      }
      console.log(`PASS: ${probe.name}`);
      passed += 1;
    } catch {
      networkUnavailable = true;
      console.log(`SKIP (offline): ${probe.name}`);
    }
  }

  if (passed === 0 && networkUnavailable) {
    console.log('verify:live: SKIP (offline) — no live network access in this environment.');
    process.exit(0);
  }

  console.log(`verify:live complete (${passed}/${LIVE_PROBES.length} endpoints verified).`);
}

async function main() {
  if (process.argv.includes('--live')) {
    await runLiveChecks();
    return;
  }

  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const benchmark = collectBenchmarkSnapshot();

  const stepDefs: Array<{
    name: string;
    run: () => Promise<StepResult>;
  }> = [
    {
      name: 'Typecheck (strict)',
      run: async () => {
        const res = runCommandStep(npmCmd, ['run', 'typecheck']);
        return { passed: res.status === 0, counts: res.status === 0 ? '0 errors' : 'failed' };
      },
    },
    {
      name: 'Lint (oxlint)',
      run: async () => {
        const res = runCommandStep(npmCmd, ['run', 'lint']);
        const fileMatch = res.output.match(/Finished in .+ on (\d+) files/i);
        const countStr = res.status === 0 ? (fileMatch ? `${fileMatch[1]} files clean` : '0 warnings') : fileMatch ? `${fileMatch[1]} files, warnings found` : 'failed';
        return { passed: res.status === 0, counts: countStr };
      },
    },
    {
      name: 'Unit tests',
      run: async () => {
        const res = runCommandStep(npmCmd, ['run', 'test:unit']);
        const tap = parseTapCounts(res.output);
        return {
          passed: res.status === 0,
          counts: tap.total > 0 ? `${tap.passed}/${tap.total} passed` : res.status === 0 ? 'passed' : 'failed',
        };
      },
    },
    {
      name: 'Clinical accuracy benchmark',
      run: async () => {
        const ok =
          benchmark.totalCases === 30 &&
          benchmark.dangerousMissedAsClearCount === 0 &&
          benchmark.noRiskCleared === benchmark.noRiskTotal;
        console.log(
          `Benchmark: ${benchmark.passedCount}/${benchmark.totalCases} (${benchmark.accuracyPercent}%) | Core ${benchmark.corePassed}/${benchmark.coreTotal} (${benchmark.corePercent}%) | Holdout ${benchmark.holdoutPassed}/${benchmark.holdoutTotal} (${benchmark.holdoutPercent}%) | Danger caught ${benchmark.dangerousCaught}/${benchmark.dangerousTotal} | Danger Clear ${benchmark.dangerousMissedAsClearCount}/${benchmark.dangerousTotal} | Safe cleared ${benchmark.noRiskCleared}/${benchmark.noRiskTotal}`
        );
        return {
          passed: ok,
          counts: `${benchmark.passedCount}/${benchmark.totalCases} (${benchmark.accuracyPercent}%)`,
        };
      },
    },
    {
      name: 'Production build',
      run: async () => {
        const res = runCommandStep(npmCmd, ['run', 'build']);
        const pwaMatch = res.output.match(/precache\s+(\d+)\s+entries/i);
        return {
          passed: res.status === 0,
          counts: pwaMatch ? `${pwaMatch[1]} PWA entries` : res.status === 0 ? 'built dist/' : 'failed',
        };
      },
    },
    {
      name: 'Preview-server smoke test',
      run: async () => runPreviewSmokeTest(),
    },
    {
      name: 'E2E tests (Playwright + axe)',
      run: async () => {
        const res = runCommandStep(npmCmd, ['run', 'test:e2e']);
        const tap = parseTapCounts(res.output);
        return {
          passed: res.status === 0,
          counts: tap.total > 0 ? `${tap.passed}/${tap.total} passed` : res.status === 0 ? 'passed' : 'failed',
        };
      },
    },
    {
      name: 'MCP tests (stdio + HTTP)',
      run: async () => {
        const res = runCommandStep(npmCmd, ['run', 'test:mcp']);
        const tap = parseTapCounts(res.output);
        return {
          passed: res.status === 0,
          counts: tap.total > 0 ? `${tap.passed}/${tap.total} passed` : res.status === 0 ? 'passed' : 'failed',
        };
      },
    },
    {
      name: 'Claims check',
      run: async () => {
        // Persist stats before claims check so TEST_RESULTS.md includes live prior steps
        const prelimPayload: VerifyStatsPayload = {
          generatedAtIso: new Date().toISOString(),
          overallStatus: 'PASS',
          steps: records,
          benchmark,
        };
        fs.writeFileSync(
          path.join(process.cwd(), '.verify-stats.json'),
          JSON.stringify(prelimPayload, null, 2),
          'utf8'
        );
        const res = runCommandStep(npxCmd, ['tsx', 'scripts/verify-claims.ts']);
        return { passed: res.status === 0, counts: res.status === 0 ? 'README & docs OK' : 'mismatch' };
      },
    },
    {
      name: 'Clinical regression tests',
      run: async () => {
        const res = runCommandStep(npmCmd, ['run', 'test:clinical']);
        const tap = parseTapCounts(res.output);
        return {
          passed: res.status === 0,
          counts: tap.total > 0 ? `${tap.passed}/${tap.total} passed` : res.status === 0 ? 'passed' : 'failed',
        };
      },
    },
  ];

  const records: VerifyStepRecord[] = [];
  let failed = false;

  for (const def of stepDefs) {
    if (failed) {
      records.push({ step: def.name, status: 'SKIPPED', counts: '-', durationMs: 0 });
      continue;
    }
    console.log(`\n▶ Running step: ${def.name}`);
    const t0 = Date.now();
    const res = await def.run();
    const durationMs = Date.now() - t0;
    records.push({
      step: def.name,
      status: res.passed ? 'PASS' : 'FAIL',
      counts: res.counts,
      durationMs,
    });
    if (!res.passed) {
      failed = true;
    }
  }

  const finalPayload: VerifyStatsPayload = {
    generatedAtIso: new Date().toISOString(),
    overallStatus: failed ? 'FAIL' : 'PASS',
    steps: records,
    benchmark,
  };
  fs.writeFileSync(
    path.join(process.cwd(), '.verify-stats.json'),
    JSON.stringify(finalPayload, null, 2),
    'utf8'
  );
  // Refresh TEST_RESULTS.md once more with final step statuses (--write-only)
  runCommandStep(npxCmd, ['tsx', 'scripts/verify-claims.ts', '--write-only']);

  console.log(formatSummaryTable(records));
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error('verify:judge fatal error:', err);
  process.exit(1);
});
