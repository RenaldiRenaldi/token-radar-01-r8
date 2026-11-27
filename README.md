[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/RenaldiRenaldi/token-radar-01-r8/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/RenaldiRenaldi/token-radar-01-r8/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Launch Terminal R8

## Why radar-8 beats radar-7

The terminal ranks 198 protocols in descending launch-cap order and accounts for all 758 snapshot rows in exactly one primary group: 198 ranked, 416 already recording a token, and 144 set aside by explicit rules. The opening board puts held-out value-term tests, peer-odds Brier scores, interval coverage, the fitted cap-on-TVL plot, integrity checks, and costed row verdicts beside the ranked book.

Radar-8 keeps the B3 fit and makes its evidence visible: LOO median ×2.869 (60/119), walk-forward ×2.495 (36/66), inner five-fold ×3.515 and temporal ten-fold ×3.585. Each row shows calibrated proxy odds, P25–P75 range, FARM/MARGINAL/SKIP verdict, net after costs and estimated net per plan hour. A dedicated protocol page adds the held-out value build-up, nearest priced peers, cap-on-TVL position, a costed 30-day plan, deposit-by-drop-share outcomes, and value sensitivities.

The first-screen farm count is 134 positive-net $1,000 scenarios; each page and row keeps modeled cap separate from odds-adjusted farming proceeds. Monarq leads the modeled $1,000 scenarios at $83.98 net, or $67.19 per estimated plan hour. The default $1,000 portfolio selects five FARM rows and models $23.39 net at its explicitly assumed 25% qualifying chance. The portfolio simulator tests budget allocation under correlated failures and exit shocks. Liquidity exposure reports drawdown, chain concentration and small TVL with explicit missingness. The snapshot has no contract controls, holder data, launch dates, social metrics or measured gas quotes.

## The R8 decision edge

The cover retains its six KPIs, complete formula and worked example, protocol accounting, term tests, Brier evidence, range honesty, cap-on-TVL plot and rank-first board. A compact disclosure opens the top-five **What would change my mind** table; a weekly-mover strip and EDGE link add entry points without crowding the board.

| Differentiator | Where | Evidence |
| --- | --- | --- |
| What would change my mind | Cover disclosure, EDGE, top-five detail pages | Full frozen B3 evaluator rerun over TVL, 7D flow, tracking age and alternative observed categories. First rank boundary found by scanning then bisection, other rows held fixed. Sentora falls to #2 at approximately 13.36% less TVL. |
| Model vs market | EDGE | All **119** eligible priced comparables, predicted cap on x, actual on y, log-USD axes, perfect diagonal. Three model wins compare absolute LOO log error with a separately held-out size-only baseline. Three largest misses are shown beside them. |
| Time-to-launch evidence | Every protocol detail | Peer tracking-age distribution, same-category pool when adequately populated, and remaining age-gap scenarios. These are explicitly **not launch forecasts**: tracking start is not launch, and the snapshot has no token launch dates. |
| Red flags | Board risk marker, detail, compare | Two checks per row from reported drawdown, listed-chain concentration, sparse priced peers, bootstrap rank instability or missing diligence fields. No invented whale, team or audit claims. |
| Compare two protocols | EDGE | Any two of 758 protocols; TVL, 7D, age, calibrated proxy odds, conditional value, P25–P75, verdict, net and net per hour. |
| Where we're wrong | EDGE | Five largest absolute LOO log misses, including xDAI Stake Bridge, Rain, Gravity Bridge, Aave V2 and Concentrator, with direction-based lessons labelled as hypotheses. |
| Biggest movers this week | Cover strip and EDGE | Five largest reported gainers and five losers among launch candidates, dated to the sealed 2026-11-14 snapshot. |
| Historical analog evidence | Every protocol detail | Five current-feature neighbors from protocols already tracked two years before the snapshot; token-record status and current cap/TVL shown. Historical TVL, launch dates and launch-price multiples are unavailable and are never fabricated. |

The current input contains **119**, not 92, eligible traded comps; 87 have tracking dates. Timing and analog evidence preserve that distinction rather than relabeling tracking dates as launches or current inputs as historical observations. All eight panels export their inputs and results in `validation.json` (`edge` and `displayRows`).

## Odds calibration, plainly labelled

The legacy 0.289093 Brier is reproducible on 119 fixed B3 LOO labels: a hit means the held-out cap is within 3×. It was never a test of launch probability. Sparse unshrunk category rates worsen the global baseline; the additional unfitted exponential age decay pushes probabilities downward even though tracking age has a positive fitted association with accuracy here.

R8 replaces that calculation with a pooled ridge-logistic cap-accuracy calibration using log TVL and tracking age, fixed penalty 4, trained separately inside ten calibration folds. B3 itself is unchanged. Farm math uses this probability as an explicitly assumed qualifying proxy, not an observed launch or distribution chance.

| Brier · lower is better | Ten calibration folds · 119 | Cohort transfer · 66 |
| --- | ---: | ---: |
| Training-fold global hit-rate baseline | 0.256312 | 0.250204 |
| Legacy category rate | 0.266961 | 0.249973 |
| Legacy category rate × age decay | 0.289093 | 0.257242 |
| Calibrated TVL + tracking age | **0.251694** | **0.253598** |

The ten-fold diagnostic improves over its baseline; the cohort diagnostic **does not**. Both remain on the cover and in the portfolio audit. Observed hit rates are 50.4% and 54.5%; these are distinct from the Brier scores. Every baseline is recomputed using the training rows and scored on the identical test rows. Calibration folds share fixed LOO valuation labels, so this is a calibration diagnostic, not independent historical forecast validation or proof of launch-prediction skill.

## Validation

| Comparable test | Median miss | Within 3× |
| --- | ---: | ---: |
| Leave-one-out | ×2.869 | 60/119 |
| Inner 5-fold | ×3.515 | measured held-out split |
| Temporal 10-fold | ×3.585 | measured held-out split |
| Walk-forward cohort replay | ×2.495 | 36/66 |

The test uses the sealed snapshot and the same 119 positive-cap, positive-TVL, non-CEX comparables. Each protocol is removed once. Five inner folds group by CoinGecko ID and select a feature set using capped absolute log error.

The production model uses the positive-cap records with a CoinGecko ID. All 119 comparables satisfy this extra screen here. Market depth and executable prices are unobserved. Ridge penalties shrink correlated sector and category effects and limit exposure to weak growth and age signals. Huber weights douse extreme residuals. The terminal independently reconstructs each fitted cap by summing its log contributions and exponentiating.

| Listing cohort | Train / validation | Protocols in test | Median cap miss | Within 3× |
| --- | ---: | ---: | ---: | ---: |
| 2023 | transfer cohort | 18 | ×3.119 | 9/18 |
| 2024 | transfer cohort | 18 | ×1.995 | 12/18 |
| 2025 | transfer cohort | 21 | ×2.441 | 12/21 |
| 2026 | transfer-test | 9 | ×6.350 | 3/9 |

This is a listing-cohort transfer test on current caps and current features. A 30-day gap precedes each validation and test boundary. Training excludes validation token IDs, and both earlier sets exclude test token IDs. For the sparse 2023 training window, a pooled size fit is preselected, then refitted after pooling training and validation. There are 558 cohort predictions, with 66 observed anchor caps for error scoring. The ledger records 113 missing listing dates and 87 dates outside the test windows. Historical observations would be required to measure real walk-forward forecast error.

The model runs 256 fixed-seed token-block bootstrap refits of the selected specification. Sentora Curator spans ranks 1–23 with central 80% ranks 1–7. Steakhouse Financial spans ranks 1–21 with central ranks 1–8. Veda spans ranks 1–33 with central ranks 1–6. Gauntlet spans ranks 3–53 with central ranks 3–20. Bootstrap ranges measure model stability. Separate signed residual bands show the central 80% of held-out log errors around each point estimate.

Stability belongs to ranks among today's 198 launch candidates. In a bootstrap draw, comparable tokens are resampled as blocks and candidate ordering is recalculated. It is not a posterior probability that a rank is correct.

## Coverage and farm math

The board ranks 198 launch candidates with all 40 watchlist rows. The universe ledger gives fitted diagnostics, provenance and a cost curve to all 758 protocols, including 119 anchors and 441 quarantined records. Those 560 rows have a skip route and no modeled pre-launch proceeds.

The default scenario uses each protocol's calibrated cap-accuracy probability as an assumed qualifying proxy and a hypothetical 10% pro rata depositor allocation. The assumed share is ticket divided by TVL plus ticket. Subtract four chain-priced transactions, 0.30% total slippage and 4% annual carry. The least expensive listed chain is selected under assumed fees of $0.05 per transaction on Solana, $0.30 on the listed lower-cost networks, $12 on Ethereum and $1 elsewhere. Verify deployment and supported assets before using a route. Model costs exclude asset losses, bridge fees and product charges. The portfolio view keeps its user-adjustable probability control and adds shared no-distribution, exit-cost and principal-loss scenarios.

Run with the standard-library Python entry from any working directory:

```sh
MAKEFUN_OUTPUT_DIR=/tmp/soundings python3 -P -s /path/to/repo/main.py --input /path/to/kit/input
```

The kit-compatible `node main.ts --input ... --output ...` entry delegates to that same Python engine. No external packages, network, cwd-dependent imports or installed assets are needed at runtime. `lib/model.ts` remains the unchanged B3 reference; the Python translation is checked against every original board cap, bootstrap range and cohort prediction.

Open `/tmp/soundings/dashboard/index.html` offline. The ranked book, full ledger and fold log are downloadable from the page. Four fresh JPEG captures under `captures/` show the board, protocol detail, EDGE and portfolio plus validation overview. `captures/manifest.json` ties them to the exact `validation.json` and dashboard source hashes; stale captures cause a normal run to fail. This is a development build, not a submission or seal.

## Reproduce the verification

```sh
python3 -B tools/verify.py /path/to/kit/input/snapshot.json /tmp/soundings
node tools/browser_check.mjs /tmp/soundings /tmp/soundings-qa
python3 -B tools/server_check.py /path/to/kit/input
```

Browser tooling is development-only (Playwright); the graded program remains stdlib-only. Browser checks compare all board metrics with `validation.json`, recompute every Brier term, exercise compare, search/filter/sort, all 758 ledger rows, all 40 watchlist rows and the positive default portfolio, then capture views at 1024px and 512px. The server check uses a fresh source copy, a different cwd and an empty `MAKEFUN_OUTPUT_DIR`, executes `python3 -P -s`, and requires byte-for-byte output equality. The Python dossier implementation is also checked against the original kit library.
