"""Auditable differentiators. No invented historical fields or launch dates."""
import math
from datetime import date, timedelta


def enrich(data, snapshot, predict, model):
    rows, ledger, v, as_of = data['rows'], data['ledger'], data['validation'], data['asOf']
    by_slug = {r['slug']: r for r in ledger}
    anchors = [p for p in snapshot['protocols'] if model.anchor(p)]
    today = date.fromisoformat(as_of)
    errors = [f['error'] for f in v['folds']]
    q25 = [model.quantile(errors, q) for q in [.25, .75]]

    def evaluate(r, **changes):
        p = dict(r, **changes)
        return model.dollars(predict(p)['log'])

    def rank_at(r, value):
        return 1 + sum(q['slug'] != r['slug'] and (q['implied_value_usd'] > value or
                       q['implied_value_usd'] == value and q['slug'] < r['slug']) for q in rows)

    # 1. Full-fitter counterfactuals, holding the rest of the book fixed.
    minds = []
    cats = sorted({p['category'] for p in anchors if p['category']})
    for r in rows[:5]:
        scenarios = []
        age = model.age_days(r, as_of)
        axes = [('TVL', r['tvl_usd'], r['tvl_usd'] * .01, r['tvl_usd'] * 10,
                 lambda value: dict(tvl_usd=value)),
                ('7D', r['change_7d'] or 0, -100, 200, lambda value: dict(change_7d=value))]
        if age is not None:
            axes.append(('Tracking age', age, 0, max(age + 3650, 3650),
                         lambda value: dict(listed_at=(today - timedelta(days=value)).isoformat())))
        for axis, current, low, high, patch in axes:
            boundaries = []
            for direction, end in [('down', low), ('up', high)]:
                last = current
                found = None
                # Scan first, then bisect: do not assume the local-residual model is monotonic.
                for step in range(1, 161):
                    value = current + (end - current) * step / 160
                    cap = evaluate(r, **patch(value))
                    rank = rank_at(r, cap)
                    if rank != r['rank']:
                        a, b = last, value
                        for _ in range(40):
                            mid = (a + b) / 2
                            if rank_at(r, evaluate(r, **patch(mid))) == r['rank']:
                                a = mid
                            else:
                                b = mid
                        cap = evaluate(r, **patch(b))
                        found = dict(axis=axis, direction=direction, current=current, threshold=b,
                                     changePct=(b / current - 1) * 100 if axis == 'TVL' else None,
                                     cap=cap, rank=rank_at(r, cap), input=patch(b))
                        break
                    last = value
                if found:
                    scenarios.append(found)
                    boundaries.append(found)
            if not boundaries:
                scenarios.append(dict(axis=axis, noFlip=True, tested=[low, high], current=current))
        categories = [dict(axis='Category', category=c, cap=evaluate(r, category=c), rank=rank_at(r, evaluate(r, category=c))) for c in cats if c != r['category']]
        changes = [x for x in categories if x['rank'] != r['rank']]
        if changes:
            best = min(changes, key=lambda x: (x['rank'], -x['cap']))
            worst = max(changes, key=lambda x: (x['rank'], -x['cap']))
            scenarios.append(worst)
            if best != worst:
                scenarios.append(best)
        else:
            scenarios.append(dict(axis='Category', noFlip=True, tested=cats))
        actionable = [x for x in scenarios if not x.get('noFlip')]
        # Prefer distinct information: first TVL downside, then flow/age or category.
        featured = []
        for axis in ['TVL', '7D', 'Tracking age', 'Category']:
            candidates = [x for x in actionable if x['axis'] == axis]
            if candidates:
                featured.append(candidates[0])
        if len(featured) < 3:
            featured += [x for x in actionable if x not in featured][:3 - len(featured)]
        item = dict(slug=r['slug'], rank=r['rank'], featured=featured[:3], scenarios=scenarios, categories=categories,
                    method='One input at a time; full frozen B3 fitter; all other candidate caps held fixed. First rank change in scanned range, then 40 bisections. Category swaps are classification stress tests.')
        r['mind'] = item
        minds.append(item)

    # 2. Held-out market disagreements, always compared with a held-out size-only baseline.
    market = []
    for f in v['folds']:
        p = by_slug[f['slug']]
        baseline_log = model.fit([q for q in anchors if q['slug'] != p['slug']], as_of, model.SPECS[0])(p)['log']
        baseline_error = math.log10(f['actual']) - baseline_log
        market.append(dict(**f, name=p['name'], category=p['category'], tvl=p['tvl_usd'],
                           multiple=10 ** abs(f['error']), ratio=f['actual'] / f['predicted'],
                           baseline=model.dollars(baseline_log), baselineError=baseline_error,
                           improvement=abs(baseline_error) - abs(f['error'])))
    wins = sorted([x for x in market if x['improvement'] > 0], key=lambda x: (-x['improvement'], x['slug']))[:3]
    misses = sorted(market, key=lambda x: (-abs(x['error']), x['slug']))[:5]
    for x in misses:
        x['lesson'] = ('B3 overvalues this observed token; TVL and category cannot explain the lower cap.' if x['error'] < 0 else
                       'B3 undervalues this observed token; current TVL misses value outside the snapshot.')

    # 3. The input has tracking dates, NOT launch dates. Age-gap scenarios are deliberately
    # separate from token timing predictions; no claim of observed launch-age coverage.
    # 4. Risks are restricted to fields and uncertainty we can actually observe.
    # 8. Historical features are absent. Show current analogs in the two-year-old cohort.
    cutoff = (today - timedelta(days=730)).isoformat()
    dated_anchors = [p for p in anchors if p['listed_at']]
    cohort = [p for p in ledger if p['listed_at'] and p['listed_at'] <= cutoff and p['status'] in ['Launch', 'Anchor']]
    peer_counts = {}
    for p in anchors:
        peer_counts[p['category']] = peer_counts.get(p['category'], 0) + 1
    for r in ledger:
        age = model.age_days(r, as_of)
        local = [p for p in dated_anchors if p['category'] == r['category']]
        peers = local if len(local) >= 8 else dated_anchors
        ages = [model.age_days(p, as_of) for p in peers]
        window = [model.quantile(ages, q) for q in [.25, .75]]
        remaining = [max(0, (a - age) / (365 / 12)) for a in window] if age is not None else None
        r['timing'] = dict(available=False, reason='No token launch dates in snapshot; listing date is tracking start.',
                           cohort='Same category' if len(local) >= 8 else 'All dated priced comps', n=len(peers),
                           ageDays=age, peerAgeDays=window, gapMonths=remaining,
                           peersYounger=sum(a <= age for a in ages) if age is not None else None,
                           interpretation='Peer tracking-age gap scenario, not expected launch time. Survivorship selected; no launch hazard or launch-age CDF is identifiable.')
        flags = []
        if r['change_7d'] is None:
            flags.append('7D TVL change unreported; momentum risk is unmeasured.')
        elif r['change_7d'] < 0:
            flags.append(f"TVL fell {abs(r['change_7d']):.1f}% in 7D; deposit share can change quickly.")
        if len(r['chains']) == 1:
            flags.append(f"Single listed chain ({r['chains'][0]}); deployment concentration.")
        if peer_counts.get(r['category'], 0) < 5:
            flags.append(f"Only {peer_counts.get(r['category'], 0)} priced category peers; valuation relies on pooling.")
        if r.get('stability') and r['stability']['rankMax'] - r['stability']['rankMin'] >= 10:
            flags.append(f"Bootstrap rank spans #{r['stability']['rankMin']}–#{r['stability']['rankMax']}; rank is unstable.")
        if r['farm']['eligible'] and r['farm']['base']['net'] <= 0:
            flags.append('Modeled $1K farming net is negative after assumed costs.')
        flags += ['Holder concentration, contract controls and team identity are absent from the snapshot.']
        r['redFlags'] = flags[:2]

        def distance(p):
            return abs(math.log10(p['tvl_usd'] / r['tvl_usd'])) + abs(math.log10(1 + (model.age_days(p, as_of) or 0) / 365) - math.log10(1 + (age or 0) / 365)) + (0 if p['category'] == r['category'] else 1)
        analogs = sorted([p for p in cohort if p['slug'] != r['slug']], key=lambda p: (distance(p), p['slug']))[:5]
        r['analogs'] = [dict(slug=p['slug'], name=p['name'], distance=distance(p), category=p['category'],
                              tvl=p['tvl_usd'], ageDays=model.age_days(p, as_of), tokenRecorded=bool(p['gecko_id'] or p['symbol']),
                              currentCapToTvl=p['mcap_usd'] / p['tvl_usd'] if p['mcap_usd'] else None,
                              launchDate=None, historicalFeaturesAvailable=False) for p in analogs]
        r['p2575'] = [model.dollars(math.log10(r['implied_value_usd']) + e) for e in q25]
        # Exact full-fitter sensitivity replaces the old local-linear UI approximation.
        cases = [('TVL −30%', dict(tvl_usd=r['tvl_usd'] * .7)), ('7D change = 0%', dict(change_7d=0)),
                 ('7D change = +20%', dict(change_7d=20))]
        if age is not None:
            cases.append(('Six more months, no token', dict(listed_at=(today - timedelta(days=age + 180)).isoformat())))
        r['valueSensitivity'] = [dict(label=label, cap=evaluate(r, **patch), input=patch) for label, patch in cases]
    # 7. Same sealed weekly observation, not a live feed or an invented time series.
    measured = [r for r in rows if r['change_7d'] is not None]
    movers = dict(gainers=[dict(slug=r['slug'], name=r['name'], change7d=r['change_7d']) for r in sorted([r for r in measured if r['change_7d'] > 0], key=lambda r: (-r['change_7d'], r['slug']))[:5]],
                  losers=[dict(slug=r['slug'], name=r['name'], change7d=r['change_7d']) for r in sorted([r for r in measured if r['change_7d'] < 0], key=lambda r: (r['change_7d'], r['slug']))[:5]],
                  scope='198 launch candidates; reported 7D TVL change at sealed snapshot', asOf=as_of,
                  missing=sum(r['change_7d'] is None for r in rows))
    edge = dict(minds=minds, market=market, wins=wins, misses=misses, movers=movers, analogCutoff=cutoff,
                comparableCount=len(market), timingAvailable=False, historicalAnalogsAvailable=False)
    v['edge'] = edge
    # Every board/detail/compare input is included in the validation artifact for capture audits.
    keys = ['slug', 'rank', 'name', 'category', 'chains', 'tvl_usd', 'change_7d', 'listed_at', 'parts',
            'implied_value_usd', 'band', 'p2575', 'odds', 'farm', 'stability', 'timing', 'redFlags', 'analogs', 'valueSensitivity']
    v['displayRows'] = [{k: r.get(k) for k in keys} for r in ledger]
    v['rangeEvidence'] = dict(q25=q25, q90=[model.quantile(errors, q) for q in [.1, .9]])
    return data
