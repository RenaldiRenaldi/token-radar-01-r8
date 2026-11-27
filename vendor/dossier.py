"""Stdlib implementation of the kit makefun/dossier/v1 byte contract."""
import base64
import hashlib
import json
import re


def build_dossier(output, max_text=65536):
    files = sorted((p for p in (output / 'dashboard').rglob('*') if p.is_file()), key=lambda p: p.relative_to(output / 'dashboard').as_posix())
    for p in files:
        if p.is_symlink() or not re.fullmatch(r'[A-Za-z0-9_][A-Za-z0-9._-]{0,127}', p.name):
            raise ValueError('Unsafe dashboard file')
    shots = sorted(p for p in (output / 'screenshots').iterdir() if p.is_file() and not p.name.startswith('.'))
    assert 3 <= len(shots) <= 4, 'Expected three or four fresh screenshots'
    images = []
    for p in shots:
        raw = p.read_bytes()
        assert len(raw) <= 524288 and raw.startswith(b'\xff\xd8\xff') and raw.endswith(b'\xff\xd9'), p.name
        images.append(dict(name=p.name, media_type='image/jpeg', sha256=hashlib.sha256(raw).hexdigest(), base64=base64.b64encode(raw).decode()))
    paths = [p.relative_to(output / 'dashboard').as_posix() for p in files]
    raw_files = [p.read_bytes() for p in files]
    out = '\n'.join(['## Dashboard', '', f'Files: {len(files)} ({sum(len(b) for b in raw_files)} bytes)',
                      *[f'- {path} ({len(raw)} bytes)' for path, raw in zip(paths, raw_files)], '', '## Source', '', ''])
    sections = []
    for path, raw in zip(paths, raw_files):
        if not re.search(r'\.(html|css|js|json|mjs|svg|md|txt)$', path):
            continue
        lines = raw.count(b'\n') + int(bool(raw) and not raw.endswith(b'\n'))
        heading = f"### {path}\n\n{len(raw)} bytes, {lines} line{'s' if lines != 1 else ''}\n\n"
        body = raw.decode('utf-8', errors='replace')
        fence = '`' * max(3, max((len(x) + 1 for x in re.findall(r'`+', body)), default=0))
        lang = path.rsplit('.', 1)[1].replace('mjs', 'js')
        block = f"{fence}{lang}\n{body}{'' if body.endswith(chr(10)) else chr(10)}{fence}\n\n" if raw else ''
        sections.append(dict(raw=raw, lines=lines, heading=heading, body=body, fence=fence, lang=lang, whole=heading + block))
    length = lambda s: len(s.encode('utf-8'))
    def cut(count, bytes_):
        return f"[Cut at {max_text} bytes: {count} file{'s' if count != 1 else ''} and {bytes_} bytes left out.]\n"
    for i, section in enumerate(sections):
        rest = sections[i + 1:]
        after = sum(len(s['raw']) for s in rest)
        tail = length(cut(len(rest), after)) if rest else 0
        if length(out) + length(section['whole']) + tail <= max_text:
            out += section['whole']
            continue
        best = None
        text_lines = section['body'].split('\n')
        for k in range(1, section['lines']):
            head = ''.join(line + '\n' for line in text_lines[:k])
            note = f"[{section['lines'] - k} of this file's {section['lines']} lines not shown.]\n"
            part = section['heading'] + section['fence'] + section['lang'] + '\n' + head + section['fence'] + '\n\n' + note + cut(len(rest), after + len(section['raw']) - length(head))
            if length(out) + length(part) <= max_text:
                best = part
        out += best if best else cut(len(rest) + 1, after + len(section['raw']))
        break
    dossier = dict(schema='makefun/dossier/v1', cover=0, text=out.rstrip('\n') + '\n', images=images)
    result = json.dumps(dossier, ensure_ascii=False, sort_keys=True, separators=(',', ':'), allow_nan=False).encode()
    assert len(result) <= 4 * 1024 * 1024
    return result
