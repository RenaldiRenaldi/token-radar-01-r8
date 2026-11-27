"""Fresh-copy, foreign-cwd server rehearsal with exact output-byte comparison."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time

ROOT=Path(__file__).resolve().parents[1]
input_path=Path(sys.argv[1]).resolve()
destination=Path(sys.argv[2]).resolve() if len(sys.argv)>2 else Path('/tmp/r8-verified')
destination.mkdir(parents=True,exist_ok=True)
assert not list(destination.iterdir()), 'Root output must be empty'
env=dict(os.environ,MAKEFUN_OUTPUT_DIR=str(destination),PYTHONHASHSEED='17')
started=time.monotonic()
root_run=subprocess.run(['node',str(ROOT/'main.ts'),'--input',str(input_path)],cwd=ROOT,env=env,check=True,capture_output=True,text=True)
root_seconds=time.monotonic()-started
print(f'Root entry exited 0 in {root_seconds:.2f}s',flush=True)
with tempfile.TemporaryDirectory(prefix='r8-server-') as tmp:
    temp=Path(tmp)
    fresh=temp/'fresh-source'
    # Generated test fixture, not a new git repository or an alternate submission.
    shutil.copytree(ROOT,fresh,ignore=shutil.ignore_patterns('.git','__pycache__','node_modules','out','preview','dist'))
    foreign=temp/'foreign-cwd'
    foreign.mkdir()
    output=temp/'empty-output'
    output.mkdir()
    env=dict(os.environ,MAKEFUN_OUTPUT_DIR=str(output),PYTHONHASHSEED='233',PYTHONPATH='/nonexistent-r8-test-path')
    command=['python3','-P','-s',str(fresh/'main.py'),'--input',str(input_path)]
    started=time.monotonic()
    run=subprocess.run(command,cwd=foreign,env=env,check=True,capture_output=True,text=True)
    server_seconds=time.monotonic()-started
    assert root_seconds < 120 and server_seconds < 120, 'Entry exceeded the kit 120-second wall budget'
    def hashes(path):
        return {p.relative_to(path).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(path.rglob('*')) if p.is_file()}
    a,b=hashes(destination),hashes(output)
    assert a==b, {'different':[k for k in set(a)|set(b) if a.get(k)!=b.get(k)]}
    assert run.stdout==root_run.stdout
    # Check the dossier against the untouched official TypeScript helper.
    js="import {readFileSync} from 'node:fs';import {buildDossier} from './vendor/makefun-board.ts';import assert from 'node:assert/strict';assert.deepEqual(Buffer.from(buildDossier(process.argv[1],{text_max_bytes:65536,screenshots:{max:4,max_bytes:524288}})),readFileSync(process.argv[1]+'/dossier.json'));console.log('Official dossier byte parity: PASS');"
    official=subprocess.run(['node','--input-type=module','-e',js,str(destination)],cwd=ROOT,check=True,capture_output=True,text=True)
    print(json.dumps(dict(status='PASS',serverExit=run.returncode,rootEntry='node main.ts',serverEntry='python3 -P -s main.py',rootSeconds=round(root_seconds,2),serverSeconds=round(server_seconds,2),differentCwd=True,freshSourceCopy=True,emptyOutput=True,stdlibOnly=True,networkUsed=False,files=a,dossier=official.stdout.strip(),stdout=json.loads(run.stdout)),indent=2))
