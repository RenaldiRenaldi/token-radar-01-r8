"""Standard-library translation of the unchanged B3 TypeScript fitter.

The specification order, arithmetic order, seeds, splits and rounding follow
model.ts. tools/verify.py compares all production caps and original diagnostics.
"""
import math
import re
from collections import Counter
from datetime import date


def age_days(p, as_of):
    return max(0, (date.fromisoformat(as_of) - date.fromisoformat(p['listed_at'])).days) if p.get('listed_at') else None


def quantile(values, p):
    values = sorted(values)
    at = p * (len(values) - 1)
    lo = math.floor(at)
    return values[lo] + (values[math.ceil(at)] - values[lo]) * (at - lo)


def clamp(x, lo, hi):
    return max(lo, min(hi, x))


def rounded(x):
    return math.floor(x + .5)


def dollars(log):
    return max(1, rounded(10 ** log))


def comparable(p):
    return p['tvl_usd'] > 0 and (p['mcap_usd'] or 0) > 0 and p['category'] != 'CEX'


def anchor(p):
    return comparable(p) and bool(p['gecko_id'])


def sector(c):
    for pattern, name in [('bridge|chain|privacy', 'Infrastructure'), ('stak|index|allocator|yield aggregat', 'Managed exposure'), ('dex|derivative|perpetual|option|prediction|basis|liquidity', 'Trading'), ('lend|cdp|collateral|credit', 'Credit')]:
        if re.search(pattern, c, re.I):
            return name
    return c


def spec(name, signals=False, recency=1, **kwargs):
    return dict(name=name, signals=signals, recency=recency, **kwargs)


SPECS = [
    spec('Size only'), spec('Size + category', peer=True),
    spec('Shrinkage + category', True, peer=True), spec('Robust shrinkage + category', True, peer=True, robust=True),
    spec('Piecewise shrinkage + category', True, peer=True, hinge=True), spec('Shrinkage without category', True),
    spec('Robust size + sector', robust=True, sector=True), spec('Shrinkage + sector', True, sector=True),
    spec('Robust shrinkage + sector', True, sector=True, robust=True),
    spec('Category curve robust', True, peer=True, curve=True, robust=True),
    spec('Category curve recent', True, 2, peer=True, curve=True, robust=True),
    spec('Category curve recent strong', True, 3, peer=True, curve=True, robust=True),
    spec('Robust sector delta', True, sector=True, robust=True, huber=.8, peerK=2),
    spec('Robust sector tight', True, sector=True, robust=True, huber=.35, peerK=2),
    spec('Quadratic robust sector', True, sector=True, robust=True, quadratic=True, huber=.55, peerK=4),
    spec('Quadratic recent sector', True, 2, sector=True, robust=True, quadratic=True, huber=.55, peerK=4),
    spec('Local sector residual', True, sector=True, robust=True, local=True, huber=.55, peerK=4),
    spec('Local recent residual', True, 2, sector=True, robust=True, local=True, huber=.55, peerK=4),
    spec('Ensemble category + robust sector', blend=(1, 12, .25)),
    spec('Ensemble robust sector + sector', blend=(6, 7, .5)),
    spec('Ensemble robust sector + local recent', blend=(6, 17, .6)),
    spec('Ensemble size + local recent', blend=(0, 17, .3)),
]
B3 = SPECS[-1]


def size(p):
    return math.log10(p['tvl_usd']) - 8


def features(p, as_of, s, categories, mask=frozenset()):
    age = age_days(p, as_of)
    x = [1, 0 if 'TVL' in mask else size(p)]
    if s['signals']:
        x += [0 if 'flow' in mask else math.asinh(clamp(p['change_7d'] or 0, -100, 200) / 15),
              0 if 'age' in mask or age is None else math.log10(1 + age / 365) - .5,
              0 if 'chains' in mask else math.log2(max(1, len(p['chains']))),
              0 if 'flowMissing' in mask else int(p['change_7d'] is None),
              0 if 'ageMissing' in mask else int(age is None)]
    if s.get('hinge'):
        x += [max(0, size(p))]
    if s.get('curve'):
        x += [0 if 'category' in mask or (p['category'] or '') not in categories else size(p)]
    if s.get('quadratic'):
        x += [size(p) ** 2]
    if 'control' in mask:
        h = 0
        for ch in p['slug']:
            h = (h * 31 + ord(ch)) % 1009
        x += [h / 1009 - .5]
    return x


def solve(a):
    n = len(a)
    for i in range(n):
        pivot = max(range(i, n), key=lambda r: abs(a[r][i]))
        a[i], a[pivot] = a[pivot], a[i]
        d = a[i][i]
        if abs(d) < 1e-10:
            raise ValueError('Singular valuation fit')
        a[i] = [v / d for v in a[i]]
        for r in range(n):
            if r != i:
                f = a[r][i]
                a[r] = [v - f * a[i][j] for j, v in enumerate(a[r])]
    return [r[n] for r in a]


def dot(x, beta):
    return sum(v * beta[i] for i, v in enumerate(x))


def fit(train, as_of, s=B3, mask=frozenset()):
    if s.get('blend'):
        li, ri, w = s['blend']
        left, right = fit(train, as_of, SPECS[li], mask), fit(train, as_of, SPECS[ri], mask)

        def predict(p):
            a, b = left(p), right(p)
            return dict(parts=[w * v + (1 - w) * b['parts'][i] for i, v in enumerate(a['parts'])],
                        log=w * a['log'] + (1 - w) * b['log'], peers=max(a['peers'], b['peers']))
        return predict
    counts = Counter(p['category'] or '' for p in train)
    categories = {c for c, n in counts.items() if n >= 15}
    key = lambda p: sector(p['category'] or '') if s.get('sector') else (p['category'] or '')
    data = [(p, features(p, as_of, s, categories, mask), math.log10(p['mcap_usd']), key(p),
             s['recency'] if p['listed_at'] and p['listed_at'][:4] >= '2025' else 1) for p in train]
    width = len(data[0][1])
    beta, shifts = [0] * width, {}
    passes = 6 if s.get('robust') else 3 if s.get('peer') or s.get('sector') else 1
    for pass_ in range(passes):
        m = [[(1e-8 if i == 1 else 6) if i == j and i > 0 else 0 for j in range(width + 1)] for i in range(width)]
        for p, x, y, group, rw in data:
            sh = shifts.get(group, 0)
            e = abs(y - sh - dot(x, beta))
            w = min(1, s.get('huber', .55) / max(1e-9, e)) if s.get('robust') and pass_ > 0 else 1
            weight = w * rw
            for i, xi in enumerate(x):
                mi = m[i]
                factor = weight * xi
                for j, xj in enumerate(x):
                    mi[j] += factor * xj
                mi[width] += factor * (y - sh)
        beta = solve(m)
        if s.get('peer') or s.get('sector'):
            rs = {}
            for p, x, y, group, rw in data:
                rs.setdefault(group, []).append(clamp(y - dot(x, beta), -1.25, 1.25))
            shifts = {k: quantile(v, .5) * len(v) / (len(v) + s.get('peerK', 4)) for k, v in rs.items()}
    # Cache invariant group membership and size, preserving stable input order.
    # Arithmetic in the fit and prediction is otherwise unchanged.
    residual_groups = {}
    for p, x, y, group, rw in data:
        residual_groups.setdefault(group, []).append((size(p), y - dot(x, beta)))

    def predict(p):
        x = features(p, as_of, s, categories, mask)
        group = key(p)
        sh = shifts.get(group, 0)
        parts = [0] * 10
        for i, v in enumerate(x):
            if i < len(parts):
                parts[i] = v * beta[i]
        parts[9] = sh
        log = dot(x, beta) + sh
        if s.get('local') and 'local' not in mask:
            p_size = size(p)
            near = sorted(residual_groups.get(group, []), key=lambda qr: abs(qr[0] - p_size))[:6]
            if near:
                ws = [1 / (.2 + abs(q_size - p_size)) for q_size, _ in near]
                log += sum(ws[i] * clamp(r, -1, 1) for i, (_, r) in enumerate(near)) / sum(ws) * .35
        return dict(parts=parts, log=log, peers=counts.get(p['category'] or '', 0))
    return predict


def metrics(errors):
    return dict(n=len(errors), median=10 ** quantile([abs(e) for e in errors], .5) if errors else None,
                hits=sum(abs(e) <= math.log10(3) for e in errors))


def groups(rows):
    part = {id: i % 5 for i, id in enumerate(sorted({p['gecko_id'] or p['slug'] for p in rows}))}
    return [([p for p in rows if part[p['gecko_id'] or p['slug']] != f],
             [p for p in rows if part[p['gecko_id'] or p['slug']] == f]) for f in range(5)]


def choose(as_of, splits):
    def loss(s):
        total = 0
        for train, valid in splits:
            pred = fit(train, as_of, s)
            subtotal = 0
            for p in valid:
                e = abs(math.log10(p['mcap_usd']) - pred(p)['log'])
                subtotal += e / (math.log10(3) + e)
            total += subtotal
        return total
    return min(SPECS, key=loss)


def four_tests(rows, as_of):
    errors = []
    for train, valid in groups(rows):
        pred = fit(train, as_of, choose(as_of, groups(train)))
        errors += [math.log10(p['mcap_usd']) - pred(p)['log'] for p in valid]
    inner = metrics(errors)
    # JS's NaN date comparison returns zero, falling through to slug order.
    from functools import cmp_to_key
    def temporal_cmp(a, b):
        if a['listed_at'] and b['listed_at'] and a['listed_at'] != b['listed_at']:
            return -1 if a['listed_at'] < b['listed_at'] else 1
        return (a['slug'] > b['slug']) - (a['slug'] < b['slug'])
    ordered = sorted(rows, key=cmp_to_key(temporal_cmp))
    errors = []
    for f in range(1, 10):
        train, valid = ordered[:len(rows) * f // 10], ordered[len(rows) * f // 10:len(rows) * (f + 1) // 10]
        if len(train) < 8 or not valid:
            continue
        pred = fit(train, as_of, choose(as_of, groups(train)))
        errors += [math.log10(p['mcap_usd']) - pred(p)['log'] for p in valid]
    return dict(inner5=inner, temporal10=metrics(errors))


def cohort_replay(snapshot, anchors, override=None, mask=frozenset()):
    as_of = snapshot['as_of']
    windows = []
    for year in [2023, 2024, 2025, 2026]:
        start, end = date(year, 1, 1), date(year + 1, 1, 1)
        listed = lambda p: date.fromisoformat(p['listed_at']) if p['listed_at'] else None
        test = [p for p in snapshot['protocols'] if listed(p) and start <= listed(p) < end]
        ids = {p['gecko_id'] for p in test if p['gecko_id']}
        older = [p for p in anchors if p['gecko_id'] not in ids]
        valid = [p for p in older if listed(p) and date(year - 1, 1, 1) <= listed(p) and (start - listed(p)).days > 30]
        valid_ids = {p['gecko_id'] or p['slug'] for p in valid}
        train = [p for p in older if listed(p) and (date(year - 1, 1, 1) - listed(p)).days > 30 and (p['gecko_id'] or p['slug']) not in valid_ids]
        can_select = len(train) >= 8 and len(valid) >= 3
        s = override if override is not None else choose(as_of, [(train, valid)]) if can_select else SPECS[0]
        pred = fit(train + valid, as_of, s, mask)
        predictions = [dict(slug=p['slug'], year=year, predicted=dollars(pred(p)['log']),
                            error=math.log10(p['mcap_usd']) - pred(p)['log'] if anchor(p) else None) for p in test]
        windows.append(dict(year=year, spec=s['name'], canSelect=can_select, train=[p['slug'] for p in train],
                            valid=[p['slug'] for p in valid], predictions=predictions, gapDays=30,
                            **metrics([p['error'] for p in predictions if p['error'] is not None])))
    return dict(windows=windows, **metrics([p['error'] for w in windows for p in w['predictions'] if p['error'] is not None]))


def refit_ranges(anchors, candidates, as_of):
    by_id = {}
    for p in anchors:
        by_id.setdefault(p['gecko_id'] or p['slug'], []).append(p)
    blocks = list(by_id.values())
    draws = {p['slug']: dict(ranks=[], values=[]) for p in candidates}
    state = 50501
    for run in range(256):
        sample = []
        for _ in blocks:
            state = (1664525 * state + 1013904223) & 0xffffffff
            sample += blocks[math.floor(state / 2 ** 32 * len(blocks))]
        pred = fit(sample, as_of)
        book = sorted([(p['slug'], dollars(pred(p)['log'])) for p in candidates], key=lambda x: (-x[1], x[0]))
        for rank, (slug, value) in enumerate(book, 1):
            draws[slug]['ranks'].append(rank)
            draws[slug]['values'].append(value)
    return {slug: dict(rankMin=min(d['ranks']), rankMax=max(d['ranks']),
                       rank80=[math.floor(quantile(d['ranks'], .1)), math.ceil(quantile(d['ranks'], .9))],
                       value80=[rounded(quantile(d['values'], .1)), rounded(quantile(d['values'], .9))]) for slug, d in draws.items()}
