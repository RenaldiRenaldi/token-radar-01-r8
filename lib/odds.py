"""Calibrate cap-accuracy probabilities separately from the immutable B3 model.

No launch labels exist in this snapshot. Every probability here targets a
valuation being within 3x, and must never be described as a launch forecast.
"""
import math


def build_odds(protocols, folds, replay, as_of, model):
    by_slug = {p['slug']: p for p in protocols}
    ordered = sorted(folds, key=lambda f: (by_slug[f['slug']]['listed_at'] or '', f['slug']))
    labels = {f['slug']: int(abs(f['error']) <= math.log10(3)) for f in ordered}

    def x(p):
        age = model.age_days(p, as_of)
        return [1, math.log10(p['tvl_usd']) - 8, math.log10(1 + (age or 0) / 365) - .5]

    def calibrator(train, train_labels):
        # Fixed ridge penalty; no tuning on the reported test folds.
        # Pool sparse categories instead of unstable unshrunk category rates.
        beta = [0., 0., 0.]
        for _ in range(15):
            m = [[0.] * 4 for _ in range(3)]
            for p in train:
                xx = x(p)
                prob = 1 / (1 + math.exp(-model.clamp(sum(a * b for a, b in zip(xx, beta)), -20, 20)))
                w = max(.0001, prob * (1 - prob))
                for j in range(3):
                    m[j][3] += xx[j] * (train_labels[p['slug']] - prob)
                    for k in range(3):
                        m[j][k] += w * xx[j] * xx[k]
            for j in range(3):
                penalty = 4 if j else .001
                m[j][j] += penalty
                m[j][3] -= penalty * beta[j]
            delta = model.solve(m)
            beta = [a + b for a, b in zip(beta, delta)]

        def predict(p):
            return 1 / (1 + math.exp(-model.clamp(sum(a * b for a, b in zip(x(p), beta)), -20, 20)))
        return predict, beta

    def legacy(train, p, train_labels):
        base = sum(train_labels[q['slug']] for q in train) / len(train)
        peers = [q for q in train if q['category'] == p['category']]
        pool = peers if len(peers) >= 8 else train
        peer = sum(train_labels[q['slug']] for q in pool) / len(pool)
        aged = model.clamp(peer * math.exp(-(model.age_days(p, as_of) or 0) / 3650), .01, .99)
        return base, peer, aged

    def scores(tests):
        return {key: sum((t[key] - t['observed']) ** 2 for t in tests) / len(tests)
                for key in ['base', 'peer', 'aged', 'calibrated']}

    tests = []
    for fold in range(10):
        train = [by_slug[f['slug']] for i, f in enumerate(ordered) if i % 10 != fold]
        predict, _ = calibrator(train, labels)
        for i, f in enumerate(ordered):
            if i % 10 == fold:
                p = by_slug[f['slug']]
                base, peer, aged = legacy(train, p, labels)
                tests.append(dict(slug=p['slug'], fold=fold, observed=labels[p['slug']], base=base,
                                  peer=peer, aged=aged, calibrated=predict(p)))
    wf_tests = []
    for w in replay['windows']:
        train = [by_slug[slug] for slug in w['train'] + w['valid'] if slug in labels]
        predict, _ = calibrator(train, labels)
        for f in w['predictions']:
            if f['error'] is not None:
                p = by_slug[f['slug']]
                base, peer, aged = legacy(train, p, labels)
                wf_tests.append(dict(slug=p['slug'], year=w['year'], observed=int(abs(f['error']) <= math.log10(3)),
                                     base=base, peer=peer, aged=aged, calibrated=predict(p)))
    all_train = [by_slug[f['slug']] for f in ordered]
    predict, beta = calibrator(all_train, labels)
    result = dict(n=len(tests), wfN=len(wf_tests), tenFold=scores(tests), walkForward=scores(wf_tests),
                  rate=sum(labels.values()) / len(labels), wfRate=sum(t['observed'] for t in wf_tests) / len(wf_tests),
                  tests=sorted(tests, key=lambda t: t['slug']), wfTests=wf_tests, coefficients=beta,
                  target='B3 held-out cap within 3x; NOT token launch or airdrop qualification',
                  method='10 held-out calibration folds on fixed LOO accuracy labels; ridge logistic, TVL + tracking age, penalty 4, no test-fold tuning',
                  limitation='LOO accuracy labels share valuation training data. Calibration-fold Brier is a diagnostic, not independent historical forecast validation.',
                  legacyDiagnosis='Unfitted exponential age decay depresses ~50% hit-rate probabilities; sparse unshrunk category rates add variance.',
                  baseDefinition='Each test row receives its training-fold global hit rate; baseline is scored on the identical test rows.')
    result['improvesTenFold'] = result['tenFold']['calibrated'] < result['tenFold']['base']
    result['improvesWalkForward'] = result['walkForward']['calibrated'] < result['walkForward']['base']
    return predict, result
