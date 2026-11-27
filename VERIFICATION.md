# R8 revision verification — 2026-11-27

This revision continues `58e6d1e` in the existing R8 repository. No submission or seal was made.

## Model and data

- B3 reference `lib/model.ts`, original `lib/book.ts`, and official `vendor/makefun-board.ts` remain byte-for-byte unchanged from the base commit.
- The stdlib Python translation matches all 758 fitted caps and residual bands, all 198 launch ranks and bootstrap ranges, all 119 LOO predicted caps, and all 558 cohort predictions from the fresh original-TypeScript baseline. All four original validation medians match.
- LOO: **2.869357336127102**, **60/119** within 3×.
- Cohort transfer: **2.494510610586437**, **36/66** within 3×.
- All **758** input protocols accounted for, **198** ranked, **40/40** watchlist rows covered. There are **119** eligible priced comparables, **87** with tracking dates; the supplied input does not contain 92 eligible comps.
- Farm counts after proxy calibration: **134 FARM / 19 THIN / 45 SKIP**. Default portfolio net: **+$23.39**, under its stated $1,000 budget and 25% assumed qualifying chance.

## Brier investigation

The old **0.28909304494332116** score is reproducible on **119** fixed B3 LOO cap-accuracy labels. It is not a score on the 198 launch candidates, nor a test of whether a token launches. Training-fold global-rate baseline Brier is **0.2563124529242718**. Category-only scoring is **0.2669611589601259**; the arbitrary age decay worsens it further.

The fitted TVL-and-tracking-age ridge calibration scores **0.2516944951121426** across ten calibration folds. Cohort Brier is **0.25359790647112873**, versus **0.25020408163265306** baseline, and is explicitly labelled as not beating baseline. The observed hit rates are shown separately from Brier. Shared LOO labels make these calibration diagnostics, not untouched historical launch-forecast validation. Farm math labels the accuracy probability as an assumed qualifying proxy.

## Differentiators and evidence limits

1. Full-fitter one-input rank thresholds for the top five: compact cover disclosure, EDGE and detail. Each row has three featured conditions; all tested TVL, 7D, age and category scenarios are exported.
2. EDGE predicted-versus-actual scatter for every eligible priced comp, perfect diagonal, three largest wins relative to a separately held-out size-only baseline and three biggest misses.
3. Per-detail time-to-launch evidence: empirical peer tracking-age windows and age-gap scenarios. **No genuine launch-time estimate is claimed**, because token launch dates are absent.
4. Two honest red flags per row, accessible from board markers, detail and comparison; checks use supplied fields and fitted uncertainty.
5. Interactive comparison of any two of 758 protocols, including required financial metrics and risks. Token-bearing rows retain an explicit research-only, unspent-principal route.
6. Five worst LOO misses and direction-based lessons, labelled as hypotheses, in EDGE.
7. Five weekly gainers and five losers in EDGE, with a compact cover strip. All are dated to the sealed snapshot, not represented as a live feed.
8. Five analogs per detail from protocols already tracked two years before the snapshot. **Matching uses current features** and reports token-record status and current cap/TVL. Historical TVL, launch dates and launch-price multiples cannot be reconstructed from this input and are not fabricated.

The inherited detail-plan exit slippage typo was also corrected: $3 rather than $30 on a $1,000 ticket. Entry, exit/claim gas, slippage and carry now reconcile to the displayed cost. Full-fitter value sensitivity replaces the prior local-linear approximation.

## Browser and own-eyes review

`tools/browser_check.mjs` passed at **1024px and 512px** with no page errors or document overflow. It checks every board numeric cell against `validation.json`, recomputes all four Brier variants in both test sets, checks detail build-up, analog values, full-fitter sensitivity, deposit/drop matrix, plan costs, comparison and mover/miss numbers. It also exercises comparison selection and token-bearing detail, search, rank/farm sorts, 758-row universe, 40-row watchlist and positive default portfolio.

All four final JPEGs were freshly captured from the same generated data and manually viewed at 1024px and 512px, including both responsive 512px captures and 512px renderings of the committed images. Separate validation and expanded-cover captures were inspected too. The cover remains organized; dense tables scroll within their panels on mobile. No regressions were found in the required B3, ranking, formula, cover-evidence, accounting, watchlist, detail and portfolio checks.

Final committed captures:

- `captures/01-board.jpg`
- `captures/02-detail.jpg`
- `captures/03-edge.jpg`
- `captures/04-portfolio.jpg` — includes the validation overview

`captures/manifest.json` records their hashes plus validation and dashboard source hashes. The entry rejects stale data, source or image hashes. Development QA captures and their full manifest were produced in `/tmp/r8-final-inspected`.

## Server reproduction

`tools/server_check.py` passed with a fresh source copy, a different working directory, an empty `MAKEFUN_OUTPUT_DIR`, distinct Python hash seeds and a nonexistent `PYTHONPATH` test path.

- Root entry: `node main.ts`, **exit 0**, **47.26 seconds**.
- Fresh-copy entry: `python3 -P -s main.py`, **exit 0**, **40.90 seconds**.
- All **14 output files byte-identical**. Both runs are inside the kit's 120-second wall budget.
- Runtime import audit: Python standard library only. The program uses no network.
- Python dossier bytes match the untouched official TypeScript `buildDossier` output exactly; four JPEGs, each below 524,288 bytes.
- Performance caching changes neither the fitter's arithmetic order nor outputs; the complete validation artifact remains byte-identical to the unoptimized translation.

Checksums:

```text
snapshot.json   42a71213519479f3a180cc5010cbbf6bd18a2447fa0ad29e4c5122b6c9184393
validation.json 103503cd51efd54cb4e3ba2082f68a81b9fd31ed09e01021f376cc0fe985365f
dossier.json    95313a23360c70261abae394b5dff7ccae4d3a5b968f32b6c2c3df0e40ee41ed
```

The final local artifact is `/tmp/r8-final-output`. These are development verification results; the parent remains responsible for bundling, checking and any eventual submission.
