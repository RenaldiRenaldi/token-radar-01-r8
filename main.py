"""Offline entry: python3 -P -s main.py --input /input.

No imports depend on cwd or sys.path; only the Python standard library is used.
main.ts delegates here so both entry paths produce identical bytes.
"""
import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def load(relative):
    spec = importlib.util.spec_from_file_location(relative.replace('/', '_'), ROOT / (relative + '.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input', default='/input')
    parser.add_argument('--output', default=os.environ.get('MAKEFUN_OUTPUT_DIR', '/output'))
    parser.add_argument('--preview', action='store_true')
    args = parser.parse_args()
    input_path = Path(args.input)
    if input_path.is_dir():
        input_path /= 'snapshot.json'
    raw = input_path.read_bytes()
    snapshot = json.loads(raw)
    model, odds, book, edge, dossier = [load(p) for p in ['lib/model', 'lib/odds', 'lib/book', 'lib/edge', 'vendor/dossier']]
    data, predict = book.build(snapshot, model, odds)
    data = edge.enrich(data, snapshot, predict, model)
    data['validation']['provenance'] = dict(snapshotSha256=hashlib.sha256(raw).hexdigest(),
                                          b3SourceSha256=hashlib.sha256((ROOT / 'lib/model.ts').read_bytes()).hexdigest(),
                                          runtime='Python standard library; no network', revision='R8 decision edge')
    output = Path(args.output)
    (output / 'dashboard').mkdir(parents=True, exist_ok=True)
    for path in sorted((ROOT / 'dashboard').iterdir()):
        if path.is_file():
            (output / 'dashboard' / path.name).write_bytes(path.read_bytes())
    def dump(path, value):
        (output / path).write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':'), allow_nan=False) + '\n', encoding='utf-8')
    dump('board.json', dict(rows=data['rows']))
    dump('universe.json', data['ledger'])
    dump('validation.json', data['validation'])
    (output / 'data.js').write_text('window.SOUNDINGS = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':'), allow_nan=False) + ';\n', encoding='utf-8')
    v = data['validation']
    lines = [f"Sealed DefiLlama snapshot: {data['asOf']}",
             f"{len(data['ledger'])} ledger rows; {len(data['rows'])} ranked; {len(v['folds'])} priced comparable caps (not 92).",
             f"B3 unchanged: LOO {v['loo']['median']:.3f}; cohort {v['replay']['median']:.3f}.",
             'Calibration target: held-out cap within 3x, NOT launch or airdrop probability.',
             'Calibration Brier: ' + json.dumps({k: v['oddsEvidence'][k] for k in ['tenFold', 'walkForward']}),
             v['oddsEvidence']['limitation'],
             'EDGE: full-fitter rank thresholds for top five; held-out predicted-vs-actual caps; wins vs size-only baseline; worst misses; compare any two; weekly gainers and losers.',
             'Timing: peer tracking-age gaps are scenarios only. No launch dates or historical TVL exist; no fabricated launch-time forecasts or two-years-ago features.',
             'Source snapshot SHA256: ' + v['provenance']['snapshotSha256']]
    lines += ['Rank | Protocol | Conditional cap | Residual band | Proxy accuracy odds | $1K net | Net / hour']
    lines += [' | '.join([str(r['rank']), r['name'], str(r['implied_value_usd']), str(r['band']),
                          f"{r['odds']['probability']:.6f}%", f"{r['farm']['base']['net']:.2f}", f"{r['farm']['base']['net']/1.25:.2f}"]) for r in data['rows']]
    lines += ['Rank sensitivity thresholds: ' + json.dumps(v['edge']['minds'], ensure_ascii=False, separators=(',', ':')),
              'Market disagreements: ' + json.dumps(dict(wins=v['edge']['wins'], misses=v['edge']['misses']), ensure_ascii=False, separators=(',', ':'))]
    (output / 'dashboard/evidence.txt').write_text('\n'.join(lines) + '\n', encoding='utf-8')
    if not args.preview:
        names = sorted((ROOT / 'captures').glob('*.jpg'))
        assert len(names) == 4, 'Expected exactly four current captures'
        manifest = json.loads((ROOT / 'captures/manifest.json').read_text())
        assert manifest['validationSha256'] == hashlib.sha256((output / 'validation.json').read_bytes()).hexdigest(), 'Stale capture data'
        for name, expected in manifest['dashboardSha256'].items():
            assert hashlib.sha256((ROOT / 'dashboard' / name).read_bytes()).hexdigest() == expected, 'Stale capture source: ' + name
        assert set(manifest['images']) == {p.name for p in names}, 'Capture names drifted'
        (output / 'screenshots').mkdir(exist_ok=True)
        for path in names:
            raw_image = path.read_bytes()
            assert hashlib.sha256(raw_image).hexdigest() == manifest['images'][path.name], 'Capture checksum mismatch'
            (output / 'screenshots' / path.name).write_bytes(raw_image)
        (output / 'dossier.json').write_bytes(dossier.build_dossier(output))
    print(json.dumps(dict(protocols=len(data['ledger']), launch=len(data['rows']), watchlistCovered=sum(r['watch'] for r in data['rows']),
                          model=v['model'], loo=v['loo'], walkForward={k: v['replay'][k] for k in ['n', 'median', 'hits']},
                          brier=v['oddsEvidence']['tenFold'], farmCounts=v['farmCounts'])))


if __name__ == '__main__':
    run()
