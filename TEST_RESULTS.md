# Antidote Verification Results

> Auto-generated from real `npm run verify:judge` execution (`scripts/verify-claims.ts`). Never hand-edit counts.

## Summary

| Step | Status | Counts | Duration |
| --- | --- | --- | --- |
| Typecheck (strict) | PASS | 0 errors | 2706ms |
| Lint (oxlint) | PASS | 63 files clean | 184ms |
| Unit tests | PASS | 80/80 passed | 6083ms |
| Clinical accuracy benchmark | PASS | 27/30 (90%) | 0ms |
| Production build | PASS | 49 PWA entries | 7337ms |
| Preview-server smoke test | PASS | 2/2 endpoints | 413ms |
| E2E tests (Playwright + axe) | PASS | 9/9 passed | 195379ms |
| MCP tests (stdio + HTTP) | PASS | 4/4 passed | 4091ms |
| Claims check | PASS | README & docs OK | 598ms |
| Clinical regression tests | PASS | 7/7 passed | 760ms |

## Clinical Accuracy Benchmark (30 Offline Cases)

- **Overall accuracy**: 27/30 (90%)
- **Core suite**: 15/16 (94%)
- **Unseen FDA Holdout**: 12/14 (86%)
- **Dangerous caught as Danger**: 19/20
- **Dangerous shown as Clear**: 0/20
- **No-risk regimens cleared cleanly**: 6/6

### Honest Benchmark Misses

- `bench-edge-warfarin-cranberry` — Expected **Caution**, got **Unverified**: Offline limitation: substance not in local formulary — conservatively flagged as Unverified (safe-fail; live FDA check required).
- `holdout-fluoxetine-tramadol` — Expected **Danger**, got **Caution**: Partial match (under-graded): flagged as Caution instead of Danger (Fluoxetine + Tramadol: Serotonin Syndrome & Seizure Risk).
- `holdout-digoxin-amiodarone` — Expected **Caution**, got **Danger**: Conservative over-grade: flagged as Danger instead of Caution (Digoxin + Amiodarone: Severe Digoxin Toxicity Risk).
