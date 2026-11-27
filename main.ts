// Retain the kit entry name; both entry paths use the stdlib-only Python engine.
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
execFileSync('python3', ['-B', '-P', '-s', fileURLToPath(new URL('./main.py', import.meta.url)), ...process.argv.slice(2)], {stdio:'inherit'});
