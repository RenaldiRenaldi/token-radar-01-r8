"""Snapshot ledger, accounting and farm economics; B3 valuation is unchanged."""
import math
import re
from collections import Counter


EXCLUDED = {'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX'}
LOW_COST = {'Base', 'Arbitrum', 'Optimism', 'BSC', 'Polygon', 'Avalanche', 'Linea', 'Scroll'}
LABELS = ['base', 'tvl', 'flow', 'age', 'chains', 'flowMissing', 'ageMissing', 'largeTvl', 'curve', 'peerShift']


def classify(p, watch, model):
    if model.anchor(p):
        return 'Anchor', 'Positive cap, CoinGecko identity, non-CEX. Market depth unobserved.'
    if p['gecko_id'] or p['symbol'] or p['mcap_usd'] is not None:
        return 'Quarantine', 'Token marker without an eligible price anchor.'
    if watch:
        return 'Launch', 'Included by the sealed watchlist.'
    if p['category'] in EXCLUDED:
        return 'Quarantine', 'Wrapped, staking, bridge or exchange category.'
    if re.search(r'\s(?:v\d+(?:\.\d+)?|\d+\.\d+)$', p['name'], re.I):
        return 'Quarantine', 'Versioned product.'
    if re.search(r'\b(?:wrapped|staked|staking)\b|^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b', p['name'], re.I):
        return 'Quarantine', 'Product name suggests a derivative or exchange product.'
    if not p['chains']:
        return 'Quarantine', 'No listed deployment chain.'
    return 'Launch', 'No recorded token marker. Passed category, name and deployment screens.'


def exposure(p):
    flags = [dict(name='Single chain', result=len(p['chains']) == 1 if p['chains'] else None),
             dict(name='TVL lost ≥20% in 7d', result=p['change_7d'] <= -20 if p['change_7d'] is not None else None),
             dict(name='TVL below $10M', result=p['tvl_usd'] < 10_000_000)]
    return dict(score=sum(f['result'] is True for f in flags), known=sum(f['result'] is not None for f in flags), flags=flags)


def farm(p, status, value, band, probability):
    def gas(chain):
        return 12 if chain == 'Ethereum' else .05 if chain == 'Solana' else .3 if chain in LOW_COST else 1
    chains = sorted([dict(chain=c, perTx=gas(c)) for c in set(p['chains'])], key=lambda x: (x['perTx'], x['chain']))
    chain = chains[0] if chains else dict(chain='Unverified', perTx=1)
    eligible = status == 'Launch'
    gas_cost = 4 * chain['perTx']
    def scenario(budget, hold=30):
        cost = gas_cost + budget * (.003 + .04 * hold / 365)
        reward = lambda cap: min(1, budget / (p['tvl_usd'] + budget)) * .1 * cap if eligible else 0
        gross = probability * reward(value)
        return dict(budget=budget, hold=hold, cost=cost, gross=gross, net=gross - cost,
                    low=probability * reward(band[0]) - cost, high=probability * reward(band[1]) - cost,
                    hurdle=cost * probability / gross if gross > 0 else None)
    base = scenario(1000)
    verdict = 'SKIP' if not eligible else 'FARM' if base['net'] > 0 else 'THIN' if base['gross'] > gas_cost + 3 else 'SKIP'
    return dict(eligible=eligible, chains=chains, **chain, tx=4, days=30, allocation=.1, probability=probability,
                slippage=.003, carryRate=.04, gasCost=gas_cost, base=base, verdict=verdict,
                curve=[scenario(b) for b in [250, 500, 1000, 2500, 5000]], holds=[scenario(1000, h) for h in [30, 60, 90]])


def steps(p, f):
    if not f['eligible']:
        return ['Check the recorded token and product status. Allow 10 minutes with no transaction.',
                'Keep the $1,000 ticket unspent; no modeled pre-launch distribution.',
                'Verify any documented deposit program, withdrawal and fees before entry. Allow 15 minutes.']
    cat = p['category'] or ''
    if re.search('lend|cdp|collateral|credit', cat, re.I):
        route = ['Supply one eligible asset without borrowing; retain the supply receipt.', 'Track utilization and withdrawal liquidity.', 'Redeem only after confirming available liquidity.']
    elif re.search('dex|liquidity', cat, re.I):
        route = ['Check pool depth, split assets at pool ratio and add liquidity within quoted limits.', 'Compare LP value with holding both assets; check divergence.', 'Remove liquidity and quote any asset conversion.']
    elif re.search('perpetual|derivative|option|prediction', cat, re.I):
        route = ['Use a passive collateral vault; skip directional-only routes.', 'Check margin, settlement and vault eligibility.', 'Close exposure and confirm collateral settlement.']
    elif re.search('rwa|stablecoin|basis', cat, re.I):
        route = ['Verify access, custody, minimums and redemption rights before minting eligible shares.', 'Review NAV, queues and redemption notices.', 'Request redemption and track settlement and fees.']
    else:
        route = ['Use a documented unlevered deposit route; record receipts and withdrawal terms.', 'Check balances, eligibility and capacity.', 'Use the documented redemption route and verify returned assets.']
    tx = f"${f['perTx']:.2f}"
    return [f"Confirm official route on {f['chain']}, assets and eligibility. Allow 15 minutes, $0 research.",
            f'{route[0]} Budget $1,000 and two transactions at {tx} each; 15 minutes plus confirmations.',
            f'{route[1]} Five minutes weekly for 30 days; read-only checks cost $0.',
            f'{route[2]} One transaction at {tx}, plus 0.30% total slippage; ten minutes plus settlement.',
            f"Check distribution terms; claim if eligible or revoke approval. Set aside {tx}, ten minutes. All-in cost ${f['base']['cost']:.2f} including carry."]


def build(s, model, odds_module):
    as_of = s['as_of']
    model.age_days(dict(listed_at=as_of), as_of)
    watches = set(s['watchlist'])
    anchors = [p for p in s['protocols'] if model.anchor(p)]
    comps = [p for p in s['protocols'] if model.comparable(p)]
    folds = []
    for p in comps:
        pred = model.fit([q for q in comps if q is not p], as_of)(p)
        folds.append(dict(slug=p['slug'], actual=p['mcap_usd'], predicted=model.dollars(pred['log']),
                          error=math.log10(p['mcap_usd']) - pred['log'], spec=model.B3['name']))
    errors = [f['error'] for f in folds]
    summary = model.metrics(errors)
    replay = model.cohort_replay(s, anchors)
    predict_odds, odds = odds_module.build_odds(s['protocols'], folds, replay, as_of, model)
    scoped = [(p, p['slug'] in watches, *classify(p, p['slug'] in watches, model)) for p in s['protocols']]
    refits = model.refit_ranges(anchors, [p for p, _, status, _ in scoped if status == 'Launch'], as_of)
    predict = model.fit(anchors, as_of)
    loo = {f['slug']: f for f in folds}
    cohort_rows = {p['slug']: p for w in replay['windows'] for p in w['predictions']}
    errors_by_kind = {}
    for p in anchors:
        errors_by_kind.setdefault(p['category'] or 'Unclassified', []).append(loo[p['slug']]['error'])
    residual_band = [model.quantile(errors, .1), model.quantile(errors, .9)]
    ledger = []
    for p, watch, status, reason in scoped:
        pred = predict(p)
        log, parts = pred['log'], pred['parts'][:]
        parts[-1] += log - sum(parts)
        value = model.dollars(log)
        band = [model.dollars(log + e) for e in residual_band]
        prob = predict_odds(p)
        economics = farm(p, status, value, band, prob)
        kind = p['category'] or 'Unclassified'
        kind_errors = errors_by_kind.get(kind, [])
        usable = kind_errors if len(kind_errors) >= 5 else errors
        low_e, high_e = [model.clamp(model.quantile(usable, q), -1.25, 1.25) for q in [.1, .9]]
        low, high = model.dollars(math.log10(value) + low_e), model.dollars(math.log10(value) + high_e)
        conformal = dict(kind=kind, n=len(kind_errors), low=low, high=high, lowError=low_e, highError=high_e,
                         price=max(0, economics['base']['gross'] * (1 - min(1, low / max(1, value)))))
        ledger.append(dict(**p, watch=watch, status=status, reason=reason, risk=exposure(p), parts=parts,
                           equation='cap = 10^(' + ' + '.join(f'{label}:{part:.4f}' for label, part in zip(LABELS, parts)) + ')',
                           implied_value_usd=value, band=band, conformal=conformal,
                           odds=dict(probability=100 * prob, observed=100 * odds['rate'], n=len(folds), target=odds['target']),
                           farm=economics, farm_steps=steps(p, economics), loo=loo.get(p['slug']), replay=cohort_rows.get(p['slug']),
                           replayStatus='Test cohort' if p['slug'] in cohort_rows else 'Outside test years' if p['listed_at'] else 'Listing date missing',
                           stability=refits.get(p['slug'])))
    rows = sorted([p for p in ledger if p['status'] == 'Launch'], key=lambda p: (-p['implied_value_usd'], p['slug']))
    for i, r in enumerate(rows, 1):
        r['rank'] = i
    assert len(rows) >= 100 and sum(r['watch'] for r in rows) == len(watches)

    cache = {}
    def measured(spec, mask=frozenset()):
        key = (spec['name'], tuple(sorted(mask)))
        if key not in cache:
            es = [math.log10(p['mcap_usd']) - model.fit([q for q in anchors if q is not p], as_of, spec, mask)(p)['log'] for p in anchors]
            walk = model.cohort_replay(s, anchors, spec, mask)
            cache[key] = dict(loo=model.metrics(es), walkForward={k: walk[k] for k in ['n', 'median', 'hits']})
        return cache[key]
    production = dict(loo=summary, walkForward={k: replay[k] for k in ['n', 'median', 'hits']})
    terms = []
    for term, mask in [('TVL (size)', 'TVL'), ('7-day flow proxy', 'flow'), ('Listing age', 'age'), ('Chain breadth', 'chains'), ('Category curve', 'category'), ('Peer shift', 'peer'), ('Local residual', 'local'), ('CONTROL: deterministic random feature', 'control')]:
        without = production if mask == 'control' else measured(model.B3, frozenset([mask]))
        status = 'MUST NOT HELP' if mask == 'control' else 'KEPT' if without['loo']['median'] > summary['median'] * 1.05 and without['walkForward']['median'] > replay['median'] * 1.05 else 'TESTED NOT KEPT'
        terms.append(dict(term=term, **{'with': production}, without=without, status=status))
    all_measured = sorted([(spec, measured(spec)) for spec in model.SPECS], key=lambda pair: pair[1]['walkForward']['median'])
    attempts = [dict(name=name, spec=all_measured[0][0]['name'], **all_measured[0][1]) for name in ['A · recency chosen by walk-forward', 'B · walk-forward-selected spec']]
    kinds = []
    for kind in sorted({r['conformal']['kind'] for r in ledger}):
        vals = [r['conformal'] for r in ledger if r['conformal']['kind'] == kind]
        kinds.append(dict(kind=kind, n=len(vals), low=model.rounded(model.quantile([c['low'] for c in vals], .5)), high=model.rounded(model.quantile([c['high'] for c in vals], .5))))
    integrity = dict(protocols=len(ledger), anchors=len(anchors), quarantined=sum(r['status'] == 'Quarantine' for r in ledger),
                     quarantineReasons=dict(sorted(Counter(r['reason'] for r in ledger if r['status'] == 'Quarantine').items())),
                     missingListingDates=sum(not r['listed_at'] for r in ledger), outsideTestWindows=sum(r['replayStatus'] == 'Outside test years' for r in ledger), refits=256)
    validation = dict(loo=summary, folds=folds, replay=replay, refits=256, model=model.B3['name'],
                      heldOutFour=dict(loo=summary, **model.four_tests(anchors, as_of), walkForward=replay),
                      oddsCalibration=dict(claimed=[r['odds']['probability'] for r in ledger], observed=[r['odds']['observed'] for r in ledger]),
                      oddsEvidence=odds, integrity=integrity, farmCounts=dict(Counter(r['farm']['verdict'] for r in rows)),
                      conformalKinds=kinds, termEvidence=terms, attempts=attempts)
    return dict(rows=rows, ledger=ledger, asOf=as_of, source=s['source'], watchlistSize=len(watches), validation=validation), predict
