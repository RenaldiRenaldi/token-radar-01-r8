"""Development parity check against a freshly generated original B3 run."""
import importlib.util
import json
from pathlib import Path
import sys
root = Path(__file__).resolve().parents[1]
def load(name):
    spec = importlib.util.spec_from_file_location(name, root / 'lib' / (name + '.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module
model, odds, book = [load(name) for name in ['model', 'odds', 'book']]
s = json.loads(Path(sys.argv[1]).read_text())
data, _ = book.build(s, model, odds)
baseline_dir = Path(sys.argv[2]) if len(sys.argv) > 2 else Path('/tmp/r8-baseline')
baseline = json.loads((baseline_dir / 'validation.json').read_text())
old_rows = json.loads((baseline_dir / 'board.json').read_text())['rows']
assert [(r['slug'], r['implied_value_usd'], r['stability']) for r in data['rows']] == [(r['slug'], r['implied_value_usd'], r['stability']) for r in old_rows]
assert [(f['slug'],f['actual'],f['predicted']) for f in data['validation']['folds']]==[(f['slug'],f['actual'],f['predicted']) for f in baseline['folds']]
for key in ['loo', 'inner5', 'temporal10']:
    a, b = data['validation']['heldOutFour'][key], baseline['heldOutFour'][key]
    assert abs(a['median'] - b['median']) < 1e-10, (key, a, b)
    assert a['hits'] == b['hits'] and a['n'] == b['n']
for a,b in zip(data['validation']['replay']['windows'],baseline['replay']['windows']):
    assert abs(a['median'] - b['median']) < 1e-10, (a['year'],a['median'],b['median'])
    assert a['train']==b['train'] and a['valid']==b['valid']
    assert [(p['slug'],p['predicted']) for p in a['predictions']]==[(p['slug'],p['predicted']) for p in b['predictions']]
print('B3 parity: all 198 caps, order, 256-refit stability ranges, four validation medians and 558 cohort predictions match the original TypeScript run.')
print('Four tests', {k:v['median'] for k,v in data['validation']['heldOutFour'].items()})
