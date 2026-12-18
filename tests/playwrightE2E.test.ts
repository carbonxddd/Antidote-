import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page, type Route } from 'playwright-core';
import { GUIDE_CHAPTERS } from '../src/guide/guideChapters';
import { GUIDE_AUDIO_SEGMENTS, GUIDE_AUDIO_TOTAL_SEC } from '../src/guide/guideAudioManifest';
import { startAntidoteTestServer, type RunningAntidoteServer } from './testServerHelper';

const require = createRequire(import.meta.url);
const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const ROUTES = ['/', '/profile', '/scanner', '/simulator', '/arena'] as const;
const WORKBENCH_TABS = [
  'alerts',
  'matrix',
  'schedule',
  'food',
  'burden',
  'sources',
  'benchmark',
] as const;
const ORGANS = ['brain', 'heart', 'lungs', 'stomach', 'liver', 'kidneys', 'blood'] as const;

interface RecordedExternalRequest {
  url: string;
  method: string;
  postData: string | null;
  headers: Record<string, string>;
}

function resolveChromiumExecutable(): string | undefined {
  if (process.env.PLAYWRIGHT_EXECUTABLE_PATH && fs.existsSync(process.env.PLAYWRIGHT_EXECUTABLE_PATH)) {
    return process.env.PLAYWRIGHT_EXECUTABLE_PATH;
  }
  const defaultPath = chromium.executablePath();
  if (fs.existsSync(defaultPath)) {
    return undefined;
  }
  const containerShell = '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell';
  if (fs.existsSync(containerShell)) {
    return containerShell;
  }
  return undefined;
}

async function launchTestBrowser(): Promise<Browser> {
  const executablePath = resolveChromiumExecutable();
  return chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--no-sandbox',
    ],
  });
}

function isLocalUrl(url: string, baseUrl: string): boolean {
  return (
    url.startsWith(baseUrl) ||
    url.startsWith('data:') ||
    url.startsWith('blob:') ||
    url.startsWith('about:')
  );
}

async function installExternalStubs(
  context: BrowserContext,
  baseUrl: string,
  options: {
    failClinicalApis?: boolean;
    recorder?: RecordedExternalRequest[];
    localUrlRecorder?: string[];
  } = {}
): Promise<void> {
  await context.route('**/*', async (route: Route) => {
    const req = route.request();
    const url = req.url();
    if (isLocalUrl(url, baseUrl)) {
      if (options.localUrlRecorder && url.startsWith(baseUrl)) {
        options.localUrlRecorder.push(url);
      }
      await route.continue();
      return;
    }

    if (options.recorder) {
      options.recorder.push({
        url,
        method: req.method(),
        postData: req.postData(),
        headers: req.headers(),
      });
    }

    if (url.includes('fonts.googleapis.com') || url.includes('fonts.gstatic.com')) {
      await route.fulfill({
        status: 200,
        contentType: 'text/css',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: '',
      });
      return;
    }

    const isClinicalApi =
      url.includes('api.fda.gov') ||
      url.includes('rxnav.nlm.nih.gov') ||
      url.includes('eutils.ncbi.nlm.nih.gov') ||
      url.includes('clinicaltables.nlm.nih.gov');

    if (isClinicalApi && options.failClinicalApis) {
      await route.abort('failed');
      return;
    }

    if (url.includes('api.fda.gov/drug/label.json')) {
      const parsed = new URL(url);
      const search = parsed.searchParams.get('search') ?? '';
      const termMatch = search.match(/"([^"]+)"/);
      const drug = termMatch?.[1] ?? 'Warfarin';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          results: [
            {
              set_id: 'stub-set-id',
              openfda: {
                generic_name: [drug.toUpperCase()],
                brand_name: [drug],
                pharm_class_epc: ['Stubbed FDA Class'],
                rxcui: ['11289'],
              },
              warnings: [`Official FDA label stub for ${drug}.`],
            },
          ],
        }),
      });
      return;
    }

    if (url.includes('rxnav.nlm.nih.gov')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
      return;
    }

    if (url.includes('clinicaltables.nlm.nih.gov')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[0, [], {}, []]' });
      return;
    }

    if (url.includes('eutils.ncbi.nlm.nih.gov')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ esearchresult: { idlist: [] } }),
      });
      return;
    }

    await route.abort('failed');
  });
}

function attachErrorListeners(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  return { consoleErrors, pageErrors };
}

async function runSampleBottleOcrAndWait(page: Page): Promise<void> {
  await page.getByRole('button', { name: /Scan Pill Photo/i }).click();
  await page.getByTestId('scanner-sample-bottle-btn').click();
  await page
    .locator('[data-testid="spatial-xray-viewport"]')
    .getByText(/mapped/i)
    .waitFor({ state: 'visible', timeout: 30_000 });
  await page.waitForFunction(
    () => !document.querySelector('[data-testid="scanner-sample-bottle-btn"]')?.textContent?.includes('Scanning'),
    undefined,
    { timeout: 10_000 }
  );
}

let browser: Browser;
let server: RunningAntidoteServer;
let baseUrl: string;

before(async () => {
  const distIndex = path.resolve(process.cwd(), 'dist/index.html');
  assert.ok(fs.existsSync(distIndex), 'dist/index.html must exist before running Playwright E2E');
  browser = await launchTestBrowser();
  server = await startAntidoteTestServer({ forceNew: true });
  baseUrl = server.baseUrl;
});

after(async () => {
  await browser?.close();
  await server?.close();
});

test('1. Desktop (1440x900): routes, Sample Patient -> Danger, Doctor Report, 7 workbench tabs, 3D Body organs & PK chart, modals', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await installExternalStubs(context, baseUrl);
  try {
    const page = await context.newPage();
    const { consoleErrors, pageErrors } = attachErrorListeners(page);

    for (const routePath of ROUTES) {
      await page.goto(`${baseUrl}${routePath}`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('main#main-content h1', { timeout: 10_000 });
    }

    await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('header-backup-btn').click();
    await page.getByTestId('private-vault-modal').waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    await page.getByTestId('private-vault-modal').waitFor({ state: 'hidden' });

    await page.getByTestId('footer-terms-btn').click();
    await page.getByTestId('legal-credits-modal').waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    await page.getByTestId('legal-credits-modal').waitFor({ state: 'hidden' });

    await page.goto(`${baseUrl}/scanner`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('try-sample-patient-btn').click();
    assert.match(await page.getByTestId('clinical-verdict-banner').innerText(), /Danger/i);

    await page.getByTestId('open-doctor-report-btn').click();
    await page.getByTestId('doctor-report-modal').waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    await page.getByTestId('doctor-report-modal').waitFor({ state: 'hidden' });

    for (const tabId of WORKBENCH_TABS) {
      const tabBtn = page.getByTestId(`suite-tab-${tabId}`);
      await tabBtn.scrollIntoViewIfNeeded();
      await tabBtn.click();
      assert.equal(await tabBtn.getAttribute('aria-selected'), 'true', `Desktop tab "${tabId}" should be selected`);
      await page.locator(`#lab-panel-${tabId}`).waitFor({ state: 'visible' });
    }

    await page.goto(`${baseUrl}/simulator`, { waitUntil: 'domcontentloaded' });
    for (const organId of ORGANS) {
      await page.getByTestId(`organ-tab-${organId}`).click();
      const drawerTitle = await page.locator('#organ-details-drawer h2.font-editorial').innerText();
      const expectedLabel = organId === 'blood' ? 'Bloodstream' : organId;
      assert.match(
        drawerTitle.toLowerCase(),
        new RegExp(expectedLabel, 'i'),
        `Organ tab "${organId}" must update organ drawer heading`
      );
    }

    const pkPanel = page.getByTestId('pk-curves-panel');
    await pkPanel.scrollIntoViewIfNeeded();
    await pkPanel.waitFor({ state: 'visible' });
    assert.match(await pkPanel.innerText(), /Relative to typical level/i);
    assert.ok((await pkPanel.locator('svg path').count()) >= 2, 'PK chart must render curve SVG paths');

    assert.deepEqual(pageErrors, [], `Desktop uncaught errors: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `Desktop console errors: ${consoleErrors.join('; ')}`);
  } finally {
    await context.close();
  }
});

test('2. Mobile (390x844): zero horizontal overflow across all routes, Danger verdict, Doctor Report, 7 accordions, 3D Body', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await installExternalStubs(context, baseUrl);
  try {
    const page = await context.newPage();
    const { consoleErrors, pageErrors } = attachErrorListeners(page);

    for (const routePath of ROUTES) {
      await page.goto(`${baseUrl}${routePath}`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('main#main-content h1', { timeout: 10_000 });
      const overflowPx = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflowPx <= 2, `Mobile overflow on ${routePath}: ${overflowPx}px`);
    }

    await page.goto(`${baseUrl}/scanner`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('try-sample-patient-btn').click();
    assert.match(await page.getByTestId('clinical-verdict-banner').innerText(), /Danger/i);

    await page.getByTestId('open-doctor-report-btn').click();
    await page.getByTestId('doctor-report-modal').waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    await page.getByTestId('doctor-report-modal').waitFor({ state: 'hidden' });

    for (const tabId of WORKBENCH_TABS) {
      const acc = page.getByTestId(`mobile-suite-tab-${tabId}`);
      await acc.scrollIntoViewIfNeeded();
      if ((await acc.getAttribute('aria-expanded')) !== 'true') {
        await acc.click();
      }
      assert.equal(await acc.getAttribute('aria-expanded'), 'true', `Mobile accordion "${tabId}" must open`);
      await page.locator(`#mobile-lab-panel-${tabId}`).waitFor({ state: 'visible' });
    }

    await page.goto(`${baseUrl}/simulator`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('organ-tab-heart').click();
    assert.match(await page.locator('#organ-details-drawer h2.font-editorial').innerText(), /Heart/i);
    await page.getByTestId('pk-curves-panel').waitFor({ state: 'visible' });

    assert.deepEqual(pageErrors, [], `Mobile uncaught errors: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `Mobile console errors: ${consoleErrors.join('; ')}`);
  } finally {
    await context.close();
  }
});

test('3. Offline PWA reload: SW precaches app + Tesseract assets, then reload offline keeps Profile, Scanner Danger, Doctor Report, 3D Body, and Arena working', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await installExternalStubs(context, baseUrl);
  try {
    const page = await context.newPage();
    const { pageErrors } = attachErrorListeners(page);

    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    await page.evaluate(async () => {
      if ('serviceWorker' in navigator) {
        await navigator.serviceWorker.ready;
      }
    });
    // Reload so Workbox actively controls the document client and check precached Tesseract assets
    await page.reload({ waitUntil: 'networkidle' });
    const cachedAssets = await page.evaluate(async () => {
      const hasController = Boolean(navigator.serviceWorker.controller);
      const w = await caches.match('/tesseract/worker.min.js', { ignoreSearch: true });
      const l = await caches.match('/tesseract/lang/eng.traineddata.gz', { ignoreSearch: true });
      const cSimd = await caches.match('/tesseract/core/tesseract-core-simd-lstm.wasm.js', {
        ignoreSearch: true,
      });
      const cBase = await caches.match('/tesseract/core/tesseract-core-lstm.wasm.js', {
        ignoreSearch: true,
      });
      return {
        hasController,
        workerCached: Boolean(w),
        langCached: Boolean(l),
        coreCached: Boolean(cSimd && cBase),
      };
    });
    assert.ok(cachedAssets.hasController, 'Service Worker must control the reloaded PWA client');
    assert.ok(cachedAssets.workerCached, 'Tesseract worker.min.js must be precached by Workbox SW');
    assert.ok(cachedAssets.langCached, 'Tesseract eng.traineddata.gz must be precached by Workbox SW');
    assert.ok(cachedAssets.coreCached, 'Tesseract core WASM JS must be precached by Workbox SW');

    await page.goto(`${baseUrl}/scanner`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('try-sample-patient-btn').click();
    assert.match(await page.getByTestId('clinical-verdict-banner').innerText(), /Danger/i);

    // Go completely offline and reload
    await context.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    assert.match(
      await page.getByTestId('clinical-verdict-banner').innerText(),
      /Danger/i,
      'Safety Lab must still show Danger after offline reload'
    );

    await page.getByTestId('open-doctor-report-btn').click();
    await page.getByTestId('doctor-report-modal').waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    await page.getByTestId('doctor-report-modal').waitFor({ state: 'hidden' });

    await page.goto(`${baseUrl}/profile`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('main#main-content h1', { timeout: 10_000 });
    assert.match(await page.locator('main#main-content').innerText(), /Warfarin|Atrial Fibrillation|Penicillin/i);

    await page.goto(`${baseUrl}/simulator`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('pk-curves-panel').waitFor({ state: 'visible', timeout: 10_000 });

    await page.goto(`${baseUrl}/arena`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('main#main-content h1', { timeout: 10_000 });

    assert.deepEqual(pageErrors, [], `Offline uncaught errors: ${pageErrors.join('; ')}`);
  } finally {
    await context.close();
  }
});

test('4. Offline OCR in fresh browser context: network OFF after SW install runs local Tesseract OCR end-to-end without network or errors', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const recordedExternal: RecordedExternalRequest[] = [];
  await installExternalStubs(context, baseUrl, { recorder: recordedExternal });
  try {
    const setupPage = await context.newPage();
    await setupPage.goto(`${baseUrl}/scanner`, { waitUntil: 'networkidle' });
    await setupPage.evaluate(async () => {
      if ('serviceWorker' in navigator) {
        await navigator.serviceWorker.ready;
      }
    });
    await setupPage.reload({ waitUntil: 'networkidle' });
    const precacheReady = await setupPage.evaluate(async () => {
      const hasController = Boolean(navigator.serviceWorker.controller);
      const w = await caches.match('/tesseract/worker.min.js', { ignoreSearch: true });
      const l = await caches.match('/tesseract/lang/eng.traineddata.gz', { ignoreSearch: true });
      return hasController && Boolean(w) && Boolean(l);
    });
    assert.ok(precacheReady, 'SW controller and Tesseract precache must be ready before going offline');
    await setupPage.close();

    // Sever network completely inside the fresh context, open a new offline tab, and execute full Tesseract OCR
    await context.setOffline(true);
    recordedExternal.length = 0;

    const offlinePage = await context.newPage();
    const { consoleErrors, pageErrors } = attachErrorListeners(offlinePage);

    await offlinePage.goto(`${baseUrl}/scanner`, { waitUntil: 'domcontentloaded' });
    await offlinePage
      .getByRole('button', { name: /Scan Pill Photo/i })
      .waitFor({ state: 'visible', timeout: 10_000 });

    const navNonFontExternal = recordedExternal.filter(
      (r) => !r.url.includes('fonts.googleapis.com') && !r.url.includes('fonts.gstatic.com')
    );
    assert.deepEqual(
      navNonFontExternal,
      [],
      `Offline navigation must make zero non-font external requests: ${navNonFontExternal
        .map((r) => r.url)
        .join(', ')}`
    );

    recordedExternal.length = 0;
    await runSampleBottleOcrAndWait(offlinePage);

    const scannerText = await offlinePage.locator('main#main-content').innerText();
    assert.match(scannerText, /Warfarin/i, 'Offline OCR must detect Warfarin from sample bottle');
    assert.match(scannerText, /Ibuprofen/i, 'Offline OCR must detect Ibuprofen from sample bottle');
    assert.match(
      await offlinePage.getByTestId('clinical-verdict-banner').innerText(),
      /Danger/i,
      'Offline OCR scan of Warfarin + Ibuprofen must immediately produce Danger verdict offline'
    );
    assert.deepEqual(recordedExternal, [], 'Offline OCR must make zero external requests');
    assert.deepEqual(pageErrors, [], `Offline OCR uncaught errors: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `Offline OCR console errors: ${consoleErrors.join('; ')}`);
  } finally {
    await context.close();
  }
});

test('5. Zero-CDN local OCR in brand-new context: Tesseract loads exclusively from /tesseract/ (worker, WASM core, eng.traineddata.gz)', async () => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    serviceWorkers: 'block',
  });
  const recordedExternal: RecordedExternalRequest[] = [];
  const localUrls: string[] = [];
  await installExternalStubs(context, baseUrl, {
    recorder: recordedExternal,
    localUrlRecorder: localUrls,
  });
  try {
    const page = await context.newPage();
    const { consoleErrors, pageErrors } = attachErrorListeners(page);

    await page.goto(`${baseUrl}/scanner`, { waitUntil: 'networkidle' });
    recordedExternal.length = 0;
    localUrls.length = 0;

    await runSampleBottleOcrAndWait(page);

    assert.ok(
      localUrls.some((u) => u.includes('/tesseract/worker.min.js')),
      'OCR must load bundled /tesseract/worker.min.js'
    );
    assert.ok(
      localUrls.some((u) => /\/tesseract\/core\/tesseract-core.*\.wasm\.js/.test(u)),
      'OCR must load bundled /tesseract/core/tesseract-core*.wasm.js'
    );
    assert.ok(
      localUrls.some((u) => u.includes('/tesseract/lang/eng.traineddata.gz')),
      'OCR must load bundled /tesseract/lang/eng.traineddata.gz'
    );
    assert.equal(
      recordedExternal.some((r) => r.url.includes('cdn.jsdelivr.net') || r.url.includes('tessdata')),
      false,
      `Tesseract CDN load detected: ${recordedExternal.map((r) => r.url).join(', ')}`
    );
    assert.deepEqual(pageErrors, [], `Zero-CDN OCR pageErrors: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `Zero-CDN OCR consoleErrors: ${consoleErrors.join('; ')}`);
  } finally {
    await context.close();
  }
});

test('6. Privacy network assertions: full OCR completion + Safety Lab check leaks zero PII, image bytes, combined drug lists, or CDN traffic', async () => {
  const recorded: RecordedExternalRequest[] = [];
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await installExternalStubs(context, baseUrl, { recorder: recorded });
  try {
    const page = await context.newPage();
    const { consoleErrors, pageErrors } = attachErrorListeners(page);

    await page.goto(`${baseUrl}/scanner`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('try-sample-patient-btn').click();

    const sentinelName = 'PrivacySentinelPatientXYZ';
    await page.evaluate((name) => {
      const raw = localStorage.getItem('antidote_profile_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        parsed.name = name;
        localStorage.setItem('antidote_profile_v1', JSON.stringify(parsed));
      }
    }, sentinelName);
    await page.reload({ waitUntil: 'domcontentloaded' });

    recorded.length = 0;

    // Wait for FULL local Tesseract OCR completion, then run full clinical check
    await runSampleBottleOcrAndWait(page);
    await page.getByTestId('run-tribunal-btn').click();
    await page.getByTestId('clinical-verdict-banner').waitFor({ state: 'visible' });
    await page.waitForFunction(() => !document.querySelector('[data-testid="analysis-progress-stage"]'));

    const allKnownDrugs = ['warfarin', 'ibuprofen', 'lisinopril', 'levothyroxine', 'calcium'];

    for (const req of recorded) {
      assert.ok(!req.url.includes('cdn.jsdelivr.net'), `Unexpected external CDN request: ${req.url}`);
      const combinedText = `${req.url} ${req.postData ?? ''} ${JSON.stringify(req.headers)}`;
      assert.ok(
        !combinedText.includes(sentinelName),
        `Privacy leak: patient name found in external request ${req.url}`
      );
      assert.ok(
        !/data:image|iVBORw0KGgo|\/9j\//.test(combinedText),
        `Privacy leak: image bytes found in external request ${req.url}`
      );
      if (req.postData) {
        assert.ok(req.postData.length <= 256, `Privacy leak: unexpected large postData on ${req.url}`);
      }

      if (
        req.url.includes('api.fda.gov') ||
        req.url.includes('rxnav.nlm.nih.gov') ||
        req.url.includes('eutils.ncbi.nlm.nih.gov') ||
        req.url.includes('clinicaltables.nlm.nih.gov')
      ) {
        assert.equal(req.method, 'GET', `Clinical API must only use GET: ${req.url}`);
        const decodedUrl = decodeURIComponent(req.url).toLowerCase();
        const matchedDrugs = allKnownDrugs.filter((d) => decodedUrl.includes(d));
        assert.ok(
          matchedDrugs.length <= 1,
          `Privacy leak: request ${req.url} carried multiple medicines: ${matchedDrugs.join(', ')}`
        );
      }
    }

    assert.deepEqual(pageErrors, [], `Privacy uncaught errors: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `Privacy console errors: ${consoleErrors.join('; ')}`);
  } finally {
    await context.close();
  }
});

test('7. Resilience: WebGL disabled fallback works cleanly on / and /simulator; FDA/NIH outage alerts user while offline safety finishes', async () => {
  // 7A: WebGL disabled fallback
  const webglCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await installExternalStubs(webglCtx, baseUrl);
  try {
    const webglPage = await webglCtx.newPage();
    const { consoleErrors, pageErrors } = attachErrorListeners(webglPage);
    await webglCtx.addInitScript(() => {
      const origGetContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        contextId: string,
        ...args: unknown[]
      ) {
        if (contextId === 'webgl' || contextId === 'webgl2' || contextId === 'experimental-webgl') {
          return null;
        }
        return origGetContext.apply(this, [contextId, ...args] as never);
      } as typeof origGetContext;
    });

    await webglPage.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
    await webglPage.waitForSelector('text=3D Tablet Paused', { timeout: 10_000 });
    assert.match(await webglPage.locator('main#main-content').innerText(), /ANTIDOTE/i);

    await webglPage.goto(`${baseUrl}/simulator`, { waitUntil: 'domcontentloaded' });
    await webglPage.getByTestId('atlas-webgl-fallback').waitFor({ state: 'visible', timeout: 10_000 });
    await webglPage.getByTestId('organ-tab-kidneys').click();
    assert.match(await webglPage.locator('#organ-details-drawer h2.font-editorial').innerText(), /Kidneys/i);
    await webglPage.getByTestId('pk-curves-panel').waitFor({ state: 'visible' });

    assert.deepEqual(pageErrors, [], `WebGL fallback uncaught errors: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `WebGL fallback console errors: ${consoleErrors.join('; ')}`);
  } finally {
    await webglCtx.close();
  }

  // 7B: FDA/NIH network failure shows explicit alert while completing offline audit
  const netFailCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await installExternalStubs(netFailCtx, baseUrl, { failClinicalApis: true });
  try {
    const netPage = await netFailCtx.newPage();
    const { pageErrors } = attachErrorListeners(netPage);

    await netPage.goto(`${baseUrl}/scanner`, { waitUntil: 'domcontentloaded' });
    await netPage.getByTestId('try-sample-patient-btn').click();
    await netPage.getByTestId('run-tribunal-btn').click();
    await netPage.waitForSelector('[role="alert"]', { timeout: 10_000 });
    const alertText = await netPage.locator('[role="alert"]').first().innerText();
    assert.match(alertText, /Live US FDA\/NIH drug lookup could not be reached/i);
    assert.match(await netPage.getByTestId('clinical-verdict-banner').innerText(), /Danger/i);

    assert.deepEqual(pageErrors, [], `Network-failure uncaught errors: ${pageErrors.join('; ')}`);
  } finally {
    await netFailCtx.close();
  }
});

test('8. Guide controls: Play/Pause, Mute/Unmute + audio.muted, seek all 21 beat targets, caption updates, Rewatch, close X & Esc, 0 external calls', async () => {
  const recorded: RecordedExternalRequest[] = [];
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await installExternalStubs(context, baseUrl, { recorder: recorded });
  try {
    const page = await context.newPage();
    const { consoleErrors, pageErrors } = attachErrorListeners(page);

    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    recorded.length = 0;

    await page.getByTestId('home-open-guide-btn').click();
    await page.getByTestId('animated-guide-modal').waitFor({ state: 'visible' });

    const playBtn = page.getByTestId('guide-play-toggle');
    assert.match((await playBtn.getAttribute('aria-label')) ?? '', /Pause/i);
    assert.equal(await playBtn.getAttribute('aria-pressed'), 'false');
    await playBtn.click();
    assert.match((await playBtn.getAttribute('aria-label')) ?? '', /Play/i);
    assert.equal(await playBtn.getAttribute('aria-pressed'), 'true');
    await playBtn.click();
    assert.match((await playBtn.getAttribute('aria-label')) ?? '', /Pause/i);
    assert.equal(await playBtn.getAttribute('aria-pressed'), 'false');

    const soundBtn = page.getByTestId('guide-sound-toggle');
    assert.match((await soundBtn.getAttribute('aria-label')) ?? '', /Mute/i);
    assert.equal(await soundBtn.getAttribute('aria-pressed'), 'false');
    assert.equal(await soundBtn.getAttribute('data-muted'), 'false');
    await soundBtn.click();
    assert.match((await soundBtn.getAttribute('aria-label')) ?? '', /Unmute/i);
    assert.equal(await soundBtn.getAttribute('aria-pressed'), 'true');
    assert.equal(await soundBtn.getAttribute('data-muted'), 'true');
    await soundBtn.click();
    assert.equal(await soundBtn.getAttribute('aria-pressed'), 'false');
    assert.equal(await soundBtn.getAttribute('data-muted'), 'false');

    const rail = page.getByTestId('guide-progress-rail');
    const box = await rail.boundingBox();
    assert.ok(box && box.width > 50, 'Guide progress rail bounding box missing');

    const seenTargets = new Set<string>();
    const seenCaptions = new Set<string>();
    for (const chapter of GUIDE_CHAPTERS) {
      const audioSeg = GUIDE_AUDIO_SEGMENTS.find((s) => s.id === chapter.id);
      assert.ok(audioSeg, `Missing audio segment for scene "${chapter.id}"`);
      for (const beat of chapter.beats) {
        const beatMidLocal = (beat.start + beat.end) / 2;
        const normGlobal =
          (audioSeg.startSec + beatMidLocal * audioSeg.durationSec) / GUIDE_AUDIO_TOTAL_SEC;
        const clickX = box.x + Math.max(2, Math.min(box.width - 2, box.width * normGlobal));
        const clickY = box.y + box.height / 2;
        await page.mouse.click(clickX, clickY);
        const targetLocator = page.locator(`[data-guide-target="${beat.targetId}"]`).first();
        await targetLocator.waitFor({ state: 'attached', timeout: 4_000 }).catch(() => {
          assert.fail(`Guide target "${beat.targetId}" (scene "${chapter.id}") did not render`);
        });
        seenCaptions.add((await page.getByTestId('guide-caption-bar').innerText()).trim());
        seenTargets.add(beat.targetId);
      }
    }
    const expectedTargetsCount = GUIDE_CHAPTERS.reduce((s, c) => s + c.beats.length, 0);
    assert.equal(seenTargets.size, expectedTargetsCount);
    assert.ok(seenCaptions.size >= 15, `Expected updating captions during seeks, got ${seenCaptions.size}`);

    // End popups -> Rewatch -> Close X -> Reopen & Escape
    await page.mouse.click(box.x + box.width - 2, box.y + box.height / 2);
    await page.getByTestId('guide-end-popups').waitFor({ state: 'visible', timeout: 8_000 });
    await page.getByTestId('guide-rewatch-btn').click();
    await page.getByTestId('guide-end-popups').waitFor({ state: 'hidden' });

    await page.getByTestId('guide-modal-close-x').click();
    await page.getByTestId('animated-guide-modal').waitFor({ state: 'hidden' });

    await page.getByTestId('home-open-guide-btn').click();
    await page.getByTestId('animated-guide-modal').waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    await page.getByTestId('animated-guide-modal').waitFor({ state: 'hidden' });

    assert.deepEqual(
      recorded,
      [],
      `Guide playback must trigger zero external calls, saw: ${recorded.map((r) => r.url).join(', ')}`
    );
    assert.deepEqual(pageErrors, [], `Guide uncaught errors: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `Guide console errors: ${consoleErrors.join('; ')}`);
  } finally {
    await context.close();
  }
});

test('9. Accessibility: axe-core passes WCAG 2 AA with 0 serious/critical violations on all 5 routes + pure keyboard flow', async () => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    serviceWorkers: 'block',
  });
  await installExternalStubs(context, baseUrl);
  try {
    const page = await context.newPage();
    const { consoleErrors, pageErrors } = attachErrorListeners(page);

    for (const routePath of ROUTES) {
      await page.goto(`${baseUrl}${routePath}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('main#main-content h1', { timeout: 10_000 });
      await page.addScriptTag({ content: axeSource });
      const seriousOrCritical = await page.evaluate(async () => {
        const win = window as unknown as {
          axe: {
            run: (ctx: Document, opts: unknown) => Promise<{
              violations: Array<{
                id: string;
                impact?: string;
                description: string;
                nodes: Array<{ target: string[] }>;
              }>;
            }>;
          };
        };
        const res = await win.axe.run(document, {
          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] },
        });
        return res.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      });
      assert.equal(
        seriousOrCritical.length,
        0,
        `axe-core found serious/critical violations on ${routePath}: ${JSON.stringify(
          seriousOrCritical.map((v) => ({
            id: v.id,
            impact: v.impact,
            targets: v.nodes.slice(0, 3).map((n) => n.target),
          }))
        )}`
      );
    }

    async function tabUntilTestId(targetTestId: string, maxTabs = 65): Promise<void> {
      for (let i = 0; i < maxTabs; i++) {
        await page.keyboard.press('Tab');
        const activeTestId = await page.evaluate(() =>
          document.activeElement?.getAttribute('data-testid')
        );
        if (activeTestId === targetTestId) return;
      }
      throw new Error(`Could not reach [data-testid="${targetTestId}"] via keyboard Tab`);
    }

    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    await tabUntilTestId('enter-clinical-suite-btn');
    await page.keyboard.press('Enter');
    await page.waitForURL('**/scanner');

    await tabUntilTestId('try-sample-patient-btn');
    await page.keyboard.press('Enter');
    assert.match(await page.getByTestId('clinical-verdict-banner').innerText(), /Danger/i);

    await tabUntilTestId('open-doctor-report-btn');
    await page.keyboard.press('Enter');
    await page.getByTestId('doctor-report-modal').waitFor({ state: 'visible' });

    await page.keyboard.press('Escape');
    await page.getByTestId('doctor-report-modal').waitFor({ state: 'hidden' });

    assert.deepEqual(pageErrors, [], `A11y uncaught errors: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `A11y console errors: ${consoleErrors.join('; ')}`);
  } finally {
    await context.close();
  }
});
