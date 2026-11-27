"""Independent audit of the generated artifact against the sealed source data."""
import hashlib
import importlib.util
import json
import math
from datetime import date, timedelta
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('model_reference', ROOT / 'lib/model.py')
model = importlib.util.module_from_spec(spec)
spec.loader.exec_module(model)
source = Path(sys.argv[1])
output = Path(sys.argv[2])
s = json.loads(source.read_text())
v = json.loads((output / 'validation.json').read_text())
rows = json.loads((output / 'board.json').read_text())['rows']
ledger = json.loads((output / 'universe.json').read_text())
ps = {p['slug']: p for p in s['protocols']}
lr = {r['slug']: r for r in ledger}
display = {r['slug']: r for r in v['displayRows']}
assert len(rows) == 198 and len(ledger) == len(ps) == 758
assert set(r['slug'] for r in rows if r['watch']) == set(s['watchlist'])
assert len({p['slug'] for p in ledger}) == 758
assert len(v['folds']) == sum(model.comparable(p) for p in ps.values()) == 119
assert v['provenance']['snapshotSha256'] == hashlib.sha256(source.read_bytes()).hexdigest()
for i,r in enumerate(rows,1):
    assert r['rank']==i
    assert i==1 or rows[i-2]['implied_value_usd']>=r['implied_value_usd']
    assert model.dollars(sum(r['parts']))==r['implied_value_usd']
    assert all(display[r['slug']][key]==r.get(key) for key in display[r['slug']])
    f=r['farm']; b=1000
    cost=f['gasCost']+b*(f['slippage']+f['carryRate']*30/365)
    gross=f['probability']*b/(r['tvl_usd']+b)*f['allocation']*r['implied_value_usd']
    assert abs(cost-f['base']['cost'])<1e-10
    assert abs(gross-f['base']['gross'])<1e-10
    assert abs(gross-cost-f['base']['net'])<1e-10
assert abs(v['loo']['median']-2.869357336127102)<1e-12
assert abs(v['replay']['median']-2.494510610586437)<1e-12
assert v['loo']['hits']==60 and v['loo']['n']==119
assert v['replay']['hits']==36 and v['replay']['n']==66
assert v['farmCounts']=={k:sum(r['farm']['verdict']==k for r in rows) for k in v['farmCounts']}
if len(sys.argv)>3:
    baseline=Path(sys.argv[3])
    original=json.loads((baseline/'universe.json').read_text())
    assert [(r['slug'],r['implied_value_usd'],r['band'],r['stability']) for r in ledger]==[(r['slug'],r['implied_value_usd'],r['band'],r['stability']) for r in original]
    original_v=json.loads((baseline/'validation.json').read_text())
    assert [(f['slug'],f['actual'],f['predicted']) for f in v['folds']]==[(f['slug'],f['actual'],f['predicted']) for f in original_v['folds']]

o=v['oddsEvidence']
for tests, scores in [(o['tests'],o['tenFold']),(o['wfTests'],o['walkForward'])]:
    for key in ['base','peer','aged','calibrated']:
        score=sum((t[key]-t['observed'])**2 for t in tests)/len(tests)
        assert abs(score-scores[key])<1e-14
ordered=sorted(v['folds'],key=lambda f:(ps[f['slug']]['listed_at'] or '',f['slug']))
labels={f['slug']:int(abs(f['error'])<=math.log10(3)) for f in ordered}
for t in o['tests']:
    train=[f for i,f in enumerate(ordered) if i%10!=t['fold']]
    assert abs(t['base']-sum(labels[f['slug']] for f in train)/len(train))<1e-15
    assert t['observed']==labels[t['slug']]
assert o['tenFold']['calibrated']<o['tenFold']['base']
assert o['walkForward']['calibrated']>o['walkForward']['base']  # Must stay disclosed.

anchors=[p for p in s['protocols'] if model.anchor(p)]
predict=model.fit(anchors,s['as_of'])
rank_at=lambda r,cap:1+sum(q['slug']!=r['slug'] and (q['implied_value_usd']>cap or q['implied_value_usd']==cap and q['slug']<r['slug']) for q in rows)
for m in v['edge']['minds']:
    r=lr[m['slug']]
    assert len(m['featured']) in [2,3]
    assert {'TVL','7D','Category'}.issubset({x['axis'] for x in m['scenarios']})
    for c in m['scenarios']:
        if c.get('noFlip'):
            continue
        change=c.get('input') or dict(category=c['category'])
        cap=model.dollars(predict(dict(r,**change))['log'])
        assert cap==c['cap'] and rank_at(r,cap)==c['rank'] and c['rank']!=r['rank']

folds={f['slug']:f for f in v['folds']}
for p in v['edge']['market']:
    f=folds[p['slug']]
    assert p['actual']==ps[p['slug']]['mcap_usd']==f['actual'] and p['predicted']==f['predicted']
    pred=model.fit([q for q in anchors if q['slug']!=p['slug']],s['as_of'],model.SPECS[0])(ps[p['slug']])
    assert p['baseline']==model.dollars(pred['log'])
    assert abs(p['improvement']-(abs(p['baselineError'])-abs(p['error'])))<1e-14
assert [x['slug'] for x in v['edge']['misses']]==[x['slug'] for x in sorted(v['edge']['market'],key=lambda x:(-abs(x['error']),x['slug']))[:5]]
assert [x['slug'] for x in v['edge']['wins']]==[x['slug'] for x in sorted([x for x in v['edge']['market'] if x['improvement']>0],key=lambda x:(-x['improvement'],x['slug']))[:3]]
measured=[r for r in rows if r['change_7d'] is not None]
for key,sign in [('gainers',-1),('losers',1)]:
    expected=sorted([r for r in measured if sign*r['change_7d']<0],key=lambda r:(sign*r['change_7d'],r['slug']))[:5]
    assert [x['slug'] for x in v['edge']['movers'][key]]==[x['slug'] for x in expected]

dated=[p for p in anchors if p['listed_at']]
today=date.fromisoformat(s['as_of'])
cutoff=(today-timedelta(days=730)).isoformat()
cohort=[r for r in ledger if r['listed_at'] and r['listed_at']<=cutoff and r['status'] in ['Launch','Anchor']]
for r in ledger:
    assert len(r['redFlags']) in [1,2]
    assert r['timing']['available'] is False and 'launch dates' in r['timing']['reason']
    assert r['analogs'] and all(a['launchDate'] is None and not a['historicalFeaturesAvailable'] for a in r['analogs'])
    age=model.age_days(r,s['as_of'])
    peers=[p for p in dated if p['category']==r['category']]
    peers=peers if len(peers)>=8 else dated
    ages=[model.age_days(p,s['as_of']) for p in peers]
    assert r['timing']['n']==len(peers)
    assert r['timing']['peerAgeDays']==[model.quantile(ages,q) for q in [.25,.75]]
    if age is not None:
        assert r['timing']['peersYounger']==sum(a<=age for a in ages)
    def distance(p):
        return abs(math.log10(p['tvl_usd']/r['tvl_usd']))+abs(math.log10(1+(model.age_days(p,s['as_of']) or 0)/365)-math.log10(1+(age or 0)/365))+(0 if p['category']==r['category'] else 1)
    nearest=sorted([p for p in cohort if p['slug']!=r['slug']],key=lambda p:(distance(p),p['slug']))[:5]
    assert [a['slug'] for a in r['analogs']]==[p['slug'] for p in nearest]
    for a in r['analogs']:
        p=ps[a['slug']]
        assert a['tvl']==p['tvl_usd']
        assert a['tokenRecorded']==bool(p['gecko_id'] or p['symbol'])
        assert a['currentCapToTvl']==(p['mcap_usd']/p['tvl_usd'] if p['mcap_usd'] else None)
    for scenario in r['valueSensitivity']:
        assert scenario['cap']==model.dollars(predict(dict(r,**scenario['input']))['log'])
print(json.dumps(dict(status='PASS',protocols=758,ranked=198,comps=119,checks='source checksum, all row and farm values, Brier folds and baselines, full-fitter rank thresholds, market wins/misses, all movers, timing cohorts and analog neighbors, every full-fitter sensitivity',brier=o['tenFold'],cohortBrier=o['walkForward']),indent=2))
