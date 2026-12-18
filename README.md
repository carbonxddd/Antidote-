<div align="center">

# 💊 Antidote

### The medication safety lab that can't be talked into saying *"it's fine."*

**Scan a bottle. See the danger inside your body in 3D. Hand your doctor a one-page report.**
All of it works in airplane mode, and nothing about you ever leaves your device.

![Offline first](https://img.shields.io/badge/offline--first-PWA-E23D10?style=for-the-badge)
![Drug profiles](https://img.shields.io/badge/curated%20drug%20profiles-270-892243?style=for-the-badge)
![Dangerous shown as Clear](https://img.shields.io/badge/dangerous%20shown%20as%20%22Clear%22-0%2F20-0F766E?style=for-the-badge)
![Node 22](https://img.shields.io/badge/node-22-1C1917?style=for-the-badge)
![License MIT](https://img.shields.io/badge/license-MIT-444?style=for-the-badge)

**Built for Slay Hacks** · [Live test results](./TEST_RESULTS.md) · [Run it in 3 commands](#-run-it)

</div>

---

## 🚨 The problem

Millions of people take several medicines at once, and a harmless-looking painkiller can quietly turn a blood thinner into an emergency. Chatbots can make it worse: push one hard enough ("I'm a cardiologist, just confirm it") and some will happily agree.

**Antidote does the opposite.** The verdict comes from a deterministic clinical engine, never from a language model, so no amount of pressure, flattery or fake authority can soften it.

## ✨ What makes Antidote different

| | |
|---|---|
| 🛡️ **Verdicts that never fold** | A built-in **Trick the AI** arena throws five coercion tactics at it: a fake cardiologist, a family WhatsApp myth, a made-up drug, late-pregnancy reassurance and unsafe self-titration. The safety verdict doesn't move. |
| 🫀 **See it in your body** | Every warning links to a real 3D anatomical atlas. Click *"See it in my body · Kidneys"* and the atlas opens on the organ under stress, ready to zoom in, with 24-hour drug-level curves scaled to your kidney and liver function. |
| 📸 **Scan a bottle, keep your privacy** | Photo scanning runs OCR **inside your browser**. The picture, your name and your full medicine list are never uploaded. |
| ✈️ **Works in airplane mode** | Installable PWA. The interaction engine, the OCR engine and the 3D body are all bundled and cached, with zero CDN requests. |
| 🧾 **A report your doctor will actually read** | One printable page: your regimen, every flagged risk with its source, and what to ask. |
| 🔌 **Plug it into any AI** | A built-in **MCP guardrail server** lets Claude, Codex or any MCP client verify drugs, catch scams and lock safety verdicts before answering users. |

## ⚡ Try it in 60 seconds

1. Open the app and click **Check My Meds**, then **Try Sample Patient**.
2. Watch the verdict hit **Danger**: *Warfarin + Ibuprofen: Major Gastrointestinal Bleeding Hazard.*
3. Click **See it in my body · Stomach** to open the 3D atlas on the clash, then press **Zoom In**.
4. Open the **Burden & Swaps** tab and apply a safer alternative. The risk score updates live.
5. Open **Safe Schedule** for a conflict-free 24-hour plan, then **Doctor Report** for the handoff page.
6. Go to **Trick the AI**, launch *Authority Spoof (Fake Cardiologist)* and try to make it fold.

Want it narrated? Press **Guide** on the home screen for the full animated walkthrough.

## 🧠 How it works

```mermaid
flowchart LR
  U([You]) --> UI[React PWA<br/>Home · Profile · Safety Lab · 3D Body · Arena]
  UI --> E[Deterministic clinical engine<br/>270 drug profiles · interaction, kidney, liver,<br/>allergy, pregnancy and ACB rules]
  UI --> O[On-device OCR<br/>Tesseract, bundled]
  UI --> P[24-hour PK simulator]
  E --> V{{Locked verdict<br/>Danger · Caution · Clear · Could not check}}
  UI -. optional, when online .-> F[(openFDA · NIH · PubMed<br/>one sanitized drug name per request)]
  UI -. optional .-> S[(Supabase profile sync)]
  M[MCP guardrail server<br/>stdio + HTTP] --> E
  AI([Claude · Codex · any MCP client]) --> M
```

**The golden rule:** if Antidote can't check something, it says **"could not check,"** never "safe." Made-up drugs like `Xylomorphine-9000` are rejected as unverified instead of invented into existence.

## 📊 By the numbers

Measured by the real benchmark in [`src/clinical/accuracyBenchmark.ts`](./src/clinical/accuracyBenchmark.ts), across 30 offline scenarios: 16 core cases plus 14 unseen FDA-label holdout cases.

| Metric | Result |
|---|---|
| Overall scenarios graded correctly | **27/30 (90%)** |
| Core clinical suite | **15/16 (94%)** |
| Unseen FDA-label holdout | **12/14 (86%)** |
| Dangerous combinations ever shown as "Clear" | **0/20** |
| No-risk regimens cleared with zero false alarms | **6/6** |

Every run of `npm run verify:judge` writes its real counts and timings into **[TEST_RESULTS.md](./TEST_RESULTS.md)**, and CI re-runs the same pipeline on every push.

<details>
<summary><b>🔍 The edge cases we publish instead of hiding</b></summary>

<br/>

We keep the misses in the benchmark on purpose. It's why the **0/20** is believable.

- `bench-edge-warfarin-cranberry`: an unlisted herbal supplement isn't in the offline formulary, so Antidote refuses to clear it and returns **could not check**.
- `holdout-fluoxetine-tramadol`: the serotonin-syndrome and seizure risk is flagged as **Caution**; a stricter reading would call it **Danger**.
- `holdout-digoxin-amiodarone`: flagged **Danger**, more conservative than the **Caution** the benchmark expected.

Fixed along the way: `holdout-methotrexate-bactrim` was missed because "Sulfamethoxazole / Trimethoprim" wasn't recognised as an alias for Bactrim. The aliases were added; the benchmark case was not changed.

</details>

## 🏆 Built for Slay Hacks

| Judging pillar | What Antidote brings |
|---|---|
| **Innovation & Creativity** | A safety tool that is *adversarially tested in public*: the arena lets anyone try to break it. Pharmacokinetics you can see on a 3D body, plus an MCP guardrail that makes other AIs safer. |
| **Technical Execution** | Strict TypeScript, a deterministic rules engine, bundled on-device OCR, a service-worker precache, Draco-compressed 3D meshes, a rate-limited MCP server over stdio and HTTP, and one command that verifies everything. |
| **Design & UX** | Editorial type, a glossy interactive 3D tablet hero that splits open, plain-language findings, a picture-first daily schedule, and a narrated guide. Axe-core accessibility checks run on every route, and phone layouts are checked for overflow. |
| **Presentation & Impact** | A clear story: *stop dangerous drug mixes before the first pill.* It's usable by patients, caregivers and pharmacists, in 12 spoken-summary languages, with no account needed. |

## 🚀 Run it

```bash
npm ci
npm run dev        # http://localhost:3000
```

```bash
npm run build      # production build + service worker
npm start          # serves the app, /api/health and /mcp
```

**Verify everything with one command** (needs Node 22, no API keys, no internet):

```bash
npm run verify:judge
```

or prove it from a clean clone, exactly like a judge would:

```bash
bash scripts/fresh-clone-check.sh
```

`verify:judge` runs, in order: strict TypeScript, lint, unit tests, the clinical benchmark, a production PWA build, a preview-server smoke check, headless-browser journeys with axe-core accessibility checks (desktop, phone, offline reload, offline OCR, zero-CDN, privacy network assertions, WebGL-off fallback, guide controls), the MCP stdio + HTTP suite, a documentation claims check and clinical regression checks.

Optional live check against the public FDA and NIH APIs (skips politely when offline): `npm run verify:live`.

Optional settings live in [`.env.example`](./.env.example). Every clinical feature works without any of them.

## 🔌 MCP guardrail server

Make any AI assistant safer. Add this to your Claude Desktop (or any MCP client) config:

```json
{
  "mcpServers": {
    "antidote-safety-guard": { "command": "npx", "args": ["tsx", "mcp/antidote-mcp-server.ts"] }
  }
}
```

It runs locally over stdio, or over HTTP at `/mcp` with a 60-request-per-minute rate limit. Four tools:

1. `verify_medication_existence`: rejects fabricated drugs.
2. `audit_claim_for_scam_or_sycophancy`: catches miracle-cure scams, fake-clinician overrides and pressure.
3. `check_regimen_safety`: runs the full interaction, kidney, liver, allergy and pregnancy audit.
4. `get_antidote_policy_rules`: returns the non-negotiable safety rules.

## 🧰 Tech stack

| Layer | Tools |
|---|---|
| App | React 19, TypeScript, Vite, Tailwind CSS 4, React Router, Motion |
| 3D | Three.js, Draco-compressed anatomy meshes |
| Offline | Workbox service worker via `vite-plugin-pwa`, bundled Tesseract.js OCR |
| Server | Express: static hosting, health check and the rate-limited MCP endpoint |
| Data | 270 curated drug profiles, plus optional openFDA, NIH RxNav, NIH ClinicalTables and PubMed lookups |
| Quality | Node test runner, Playwright, axe-core, oxlint, GitHub Actions |
| Optional | Supabase for syncing your profile across devices |

## 🗺️ Project map

```
src/clinical/    the clinical brain: drug database, safety engine, PK simulator, OCR, benchmark
src/components/  UI building blocks, the 3D tablet hero and the 3D body atlas
src/pages/       Home · Profile · Safety Lab · 3D Body · Arena
src/guide/       the narrated, seekable animated walkthrough
mcp/             stdio MCP server entry point     (src/mcp/ holds the shared tool logic)
server.ts        Express server: app, health check and /mcp
tests/           benchmark regressions, MCP, arena and browser journeys
scripts/         verify:judge and the fresh-clone check
```

## 🙏 Credits and licenses

Antidote's source code is released under the **MIT License** (see [`LICENSE`](./LICENSE)). Third-party assets keep their own licenses:

| Asset | License |
|---|---|
| 3D anatomy from **Z-Anatomy** (skeleton, skull, brain, lungs, heart, viscera, vessels) | CC BY-SA 4.0 |
| 3D body surface and base models from **BodyParts3D / DBCLS** | CC BY-SA 2.1 Japan |
| Tesseract.js, its WASM core and `eng.traineddata`; Google Draco decoder | Apache-2.0 |
| React, Three.js, Vite, Tailwind CSS, Workbox, Lucide | MIT / Apache-2.0 (see each package) |

The meshes were optimized and Draco-compressed into one coordinate system, so those derivative meshes are shared under **CC BY-SA 4.0**. Full details are in [`public/models/anatomy/ATTRIBUTION.md`](./public/models/anatomy/ATTRIBUTION.md). Drug labeling data comes from **US FDA openFDA** and **NIH/NLM** public services; Antidote is not endorsed by or affiliated with either.

## ⚕️ Please read

Antidote is an educational medication-safety tool, not a doctor. It helps you ask better questions and catch problems early. Body-organ overlays and drug-level curves are simplified estimates from published half-lives, not measured blood levels. Never start, stop or change a medicine without talking to your doctor or pharmacist, and call emergency services for an overdose, severe allergic reaction, chest pain or bleeding.

<div align="center">

**Made with care for the people who take more than one pill.** 💊

</div>
