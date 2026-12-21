"""Assemble the two offline ZIPs from a reviewed Git tree. No publication step."""
import argparse
import hashlib
import io
import json
import re
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path, PurePosixPath
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'releases'
DEMO = 'examples/glass-coast/'
NOTICE = 'LICENSES/CC-BY-4.0.txt'


def require(ok, message):
    if not ok:
        raise SystemExit(message)


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)


def read_tree(check):
    # Check mode also works on the index before the candidate is committed.
    require(not git('diff', '--name-only'), 'Review and stage tracked edits first.')
    if not check:
        require(not git('diff', '--cached', '--name-only'), 'Commit the reviewed files first.')
    tree = git('write-tree').decode().strip() if check else 'HEAD'
    paths = {}
    for entry in git('ls-tree', '-rz', tree).split(b'\0'):
        if not entry:
            continue
        meta, name = entry.decode('utf-8').split('\t', 1)
        mode, kind, oid = meta.split()
        require(kind == 'blob' and mode in ('100644', '100755'), 'Unexpected entry ' + name)
        require(re.fullmatch(r'[A-Za-z0-9._/-]+', name) and not name.startswith('/')
                and '..' not in name.split('/'), 'Invalid source path ' + name)
        paths[name] = oid
    expected = (ROOT / 'scripts/source-files.txt').read_text(encoding='utf8').splitlines()
    require(sorted(paths) == expected, 'Review source list changes ' + str(sorted(set(expected) ^ paths.keys())))
    # Read the committed bytes directly. Untracked files, local builds, Git metadata
    # and platform-specific line endings cannot slip into the archive.
    raw = subprocess.check_output(['git', 'cat-file', '--batch'], cwd=ROOT,
                                  input=''.join(v + '\n' for v in paths.values()).encode())
    stream = io.BytesIO(raw)
    files = {}
    for name, oid in paths.items():
        key, kind, size = stream.readline().decode().split()
        require(key == oid and kind == 'blob', 'Unexpected Git object')
        body = stream.read(int(size))
        require(stream.read(1) == b'\n', 'Invalid Git stream')
        body.decode('utf8')
        require(b'\x00' not in body, 'Unexpected binary ' + name)
        files[name] = body
    return files


def archive(label, files):
    output = io.BytesIO()
    with zipfile.ZipFile(output, 'w') as package:
        for name, content in sorted(files.items()):
            entry = zipfile.ZipInfo(label + '/' + name, (2026, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            package.writestr(entry, content, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    return output.getvalue()


def extract(payload, parent, label, expected):
    with zipfile.ZipFile(io.BytesIO(payload)) as package:
        names = {label + '/' + name for name in expected}
        require(names == set(package.namelist()) and len(names) == len(package.infolist()), 'Unexpected archive contents')
        require(package.testzip() is None, 'Invalid archive')
        for entry in package.infolist():
            dest = parent / entry.filename
            require(parent.resolve() in dest.resolve().parents, 'Outside temporary folder')
            dest.parent.mkdir(parents=True, exist_ok=True)
            data = package.read(entry)
            require(data == expected[entry.filename[len(label)+1:]], 'Archive contents changed')
            with dest.open('xb') as f:
                f.write(data)
    return parent / label


def run(folder, *cmd):
    subprocess.run(cmd, check=True, cwd=folder)


def validate_source(folder, files):
    run(folder, 'node', '--test')
    run(folder, 'node', 'scripts/proof.cjs')
    run(folder, sys.executable, '-B', 'examples/ink-terrain/build.py')
    for name in ('docs/glass-coast.svg', 'examples/ink-terrain/terrain.svg'):
        body = (folder / name).read_bytes()
        require(body == files[name], 'Regenerate ' + name)
        sheet = ElementTree.fromstring(body)
        layers = [g for g in sheet if g.get('{http://www.inkscape.org/namespaces/inkscape}groupmode') == 'layer']
        require(len(layers) >= 6 and b'creativecommons.org/licenses/by/4.0/' in body, 'Check layers or attribution in ' + name)
    for name, data in files.items():
        if name.endswith('.md'):
            for url in re.findall(r'\]\(([^)]+)\)', data.decode()):
                if '://' not in url and not url.startswith('#'):
                    target = (folder / name).parent / url.split('#')[0]
                    require(target.resolve().is_relative_to(folder) and target.is_file(), 'Missing source link ' + url)
    tutorial = files['docs/authoring.md'].decode().split('```js\n')[1].split('```')[0]
    (folder / 'starter.cjs').write_text(tutorial, encoding='utf8')
    run(folder, 'node', 'starter.cjs')
    require((folder / 'starter-reader/index.html').is_file(), 'Tutorial reader missing')
    ElementTree.parse(folder / 'starter-proof.svg')
    project = folder.parent / 'bell-island'
    run(folder, 'node', 'scripts/atlas.cjs', 'init', str(project))
    run(folder, 'node', 'scripts/atlas.cjs', 'check', str(project), '--json')
    run(folder, 'node', 'scripts/atlas.cjs', 'build', str(project), '--json')
    require((project / 'dist/map.svg').read_bytes() == (folder / 'starter-proof.svg').read_bytes(),
            'Bell Island starter and tutorial proofs differ')
    for kind in ('art', 'world'):
        name = f'data/bell-island.{kind}.js'
        require((project / 'dist' / name).read_bytes() == (folder / 'starter-reader' / name).read_bytes(),
                'Bell Island starter and tutorial differ in ' + kind)
    run(folder, 'node', DEMO + 'build.cjs')


def reader_files(folder, files):
    output = folder / DEMO / 'dist'
    expected = {'catalog.js', 'index.html', 'data/glass-coast.art.js', 'data/glass-coast.world.js'}
    expected.update('engine/' + f for f in 'reader.js reader.css renderer.js roads.js packs.js travel.css travel.js LICENSE'.split())
    actual = {f.relative_to(output).as_posix() for f in output.rglob('*') if f.is_file()}
    require(actual == expected, 'Review demo build file list ' + str(actual ^ expected))
    demo = {name:(output / name).read_bytes() for name in expected}
    require(demo['engine/LICENSE'] == files['LICENSE'], 'Missing software notice')
    for name in ('style.js', 'world.js'):
        demo['style/' + name] = files[DEMO + name]
    study = files[DEMO + 'index.html'].decode().replace('../../src/', '../engine/')
    study, count = re.subn(r'<p>From the engine folder run .*?</p>',
                           '<p>Open the <a href="../index.html">offline reader</a> and choose Journey.</p>', study)
    require(count == 1, 'Check the bundled style study instructions')
    demo['style/index.html'] = study.encode()
    demo[NOTICE] = files[NOTICE]
    demo['glass-coast.svg'] = files['docs/glass-coast.svg']
    demo['terrain.svg'] = files['examples/ink-terrain/terrain.svg']
    demo['README.txt'] = (
        'THE GLASS COAST\n\nExtract the whole folder, then open index.html in your browser.\n'
        'Choose Journey and travel from Reedhaven to Saltbell by road. Return by sea.\n'
        'Open style/index.html to try another palette or set of symbols.\n'
        'Open glass-coast.svg and terrain.svg in Inkscape for the editable layers.\n\n'
        'The Glass Coast and Terrain in ink © 2026 Atlas Engine contributors.\n'
        'Source https://github.com/Balerion300/atlas-engine\n'
        'CC BY 4.0 https://creativecommons.org/licenses/by/4.0/\n'
        'When reusing the illustrations or sample world, credit the creators,\n'
        'keep the licence and source links and describe your changes.\n'
        'Software under MIT. See engine/LICENSE and LICENSES/CC-BY-4.0.txt.\n'
    ).encode()
    return demo


def verify_reader(reader):
    for name in ['index.html', 'style/index.html']:
        html = (reader / name).read_text(encoding='utf8')
        for ref in re.findall(r'(?:src|href)="([^"]+)"', html):
            if ref.startswith(('https://', '#')):
                continue
            target = ((reader / name).parent / ref).resolve()
            require(target.is_relative_to(reader) and target.is_file(), 'Broken demo link ' + ref)
    for suffix in ('art', 'world'):
        js = (reader / ('data/glass-coast.' + suffix + '.js')).read_text(encoding='utf8')
        json.loads(js.split('=', 1)[1].strip().removesuffix(';'))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Verify from the Git index without saving ZIPs')
    args = parser.parse_args()
    files = read_tree(args.check)
    version = json.loads(files['package.json'])['version']
    require(re.fullmatch(r'\d+\.\d+\.\d+(?:-rc\.\d+)?', version), 'Invalid release version')
    source = 'atlas-engine-' + version
    example = 'glass-coast-' + version
    outputs = {source + '.zip':archive(source, files)}
    with tempfile.TemporaryDirectory(prefix='atlas-package-') as tmp:
        parent = Path(tmp).resolve()
        folder = extract(outputs[source + '.zip'], parent, source, files)
        validate_source(folder, files)
        demo = reader_files(folder, files)
        outputs[example + '.zip'] = archive(example, demo)
        reader = extract(outputs[example + '.zip'], parent, example, demo)
        verify_reader(reader)
    print(f'Verified {len(files)} source files and {len(demo)} offline demo files.')
    sums = ''.join(hashlib.sha256(body).hexdigest() + '  ' + name + '\n' for name, body in outputs.items())
    print(sums, end='')
    if not args.check:
        destination = OUT / version
        require(destination.resolve() == ROOT / 'releases' / version, 'Unexpected output path')
        destination.mkdir(parents=True, exist_ok=True)
        outputs['SHA256SUMS'] = sums.encode()
        for name, data in outputs.items():
            dest = destination / name
            require(not dest.is_symlink() and (not dest.exists() or dest.read_bytes() == data),
                    'Existing release differs. Choose a new version or review the candidate first.')
        for name, data in outputs.items():
            dest = destination / name
            if not dest.exists():
                with dest.open('xb') as f:
                    f.write(data)
        print('Local files only in releases/' + version)


if __name__ == '__main__':
    main()
