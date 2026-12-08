#!/usr/bin/env python3
import os, re, sys, json, zipfile, urllib.request, xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path('/var/tmp/thrinetra-heavy/firebase')
AAR_DIR = ROOT / 'aars'
JAR_DIR = ROOT / 'jars'
AAR_DIR.mkdir(parents=True, exist_ok=True)
JAR_DIR.mkdir(parents=True, exist_ok=True)
REPOS = [
    'https://dl.google.com/dl/android/maven2',
    'https://repo1.maven.org/maven2',
]
NS = {'m': 'http://maven.apache.org/POM/4.0.0'}

def fetch(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'thrinetra-build/1.0'})
    with urllib.request.urlopen(req, timeout=45) as response:
        return response.read()

def locate(group, artifact, version, ext):
    version = version.strip('[]')
    rel = f"{group.replace('.', '/')}/{artifact}/{version}/{artifact}-{version}.{ext}"
    for repo in REPOS:
        url = f'{repo}/{rel}'
        try:
            return url, fetch(url)
        except Exception:
            continue
    if ext == 'aar':
        return locate(group, artifact, version, 'jar')
    raise RuntimeError(f'Could not locate {group}:{artifact}:{version}:{ext}')

def parse_pom(group, artifact, version, packaging):
    _, data = locate(group, artifact, version, 'pom')
    root = ET.fromstring(data)
    deps = []
    properties = {}
    props = root.find('m:properties', NS)
    if props is not None:
        for child in list(props):
            properties[child.tag.split('}')[-1]] = child.text or ''
    for dep in root.findall('m:dependencies/m:dependency', NS):
        scope = dep.findtext('m:scope', default='compile', namespaces=NS)
        optional = dep.findtext('m:optional', default='false', namespaces=NS)
        if scope not in ('compile', 'runtime') or optional == 'true':
            continue
        g = dep.findtext('m:groupId', default='', namespaces=NS)
        a = dep.findtext('m:artifactId', default='', namespaces=NS)
        v = dep.findtext('m:version', default='', namespaces=NS)
        typ = dep.findtext('m:type', default=packaging, namespaces=NS)
        if not g or not a or not v:
            continue
        v = re.sub(r'\$\{([^}]+)\}', lambda m: properties.get(m.group(1), m.group(0)), v)
        if '${' in v:
            continue
        v = v.strip('[]')
        deps.append((g, a, v, typ))
    return deps

def version_key(version):
    return [int(p) if p.isdigit() else p for p in re.split(r'[.\-]', version)]

selected = {}
queue = [('com.google.firebase', 'firebase-messaging', '25.0.1', 'aar')]
seen = set()
skip_artifacts = {
    ('com.google.firebase', 'firebase-measurement-connector'),
    ('com.google.android.gms', 'play-services-stats'),
    ('androidx.annotation', 'annotation'),
    ('org.jetbrains.kotlin', 'kotlin-stdlib-common'),
    ('org.jetbrains.kotlinx', 'kotlinx-coroutines-core'),
    ('org.jetbrains.kotlinx', 'kotlinx-serialization-core'),
    ('org.jetbrains.kotlinx', 'kotlinx-serialization-protobuf'),
    ('org.jetbrains.kotlinx', 'atomicfu'),
    ('com.squareup.okio', 'okio'),
    ('androidx.datastore', 'datastore'),
    ('androidx.datastore', 'datastore-preferences'),
    ('androidx.datastore', 'datastore-core'),
    ('androidx.datastore', 'datastore-core-android'),
    ('androidx.datastore', 'datastore-core-okio'),
    ('androidx.datastore', 'datastore-preferences-core'),
    ('androidx.datastore', 'datastore-preferences-external-protobuf'),
    ('androidx.datastore', 'datastore-preferences-proto'),
}
skip_groups = {
    'androidx.activity', 'androidx.fragment', 'androidx.lifecycle', 'androidx.savedstate',
    'androidx.startup', 'androidx.work',
}
while queue:
    group, artifact, version, typ = queue.pop(0)
    if group == 'org.jetbrains.kotlin' and artifact == 'kotlin-stdlib':
        continue
    if group in skip_groups:
        continue
    skip_this = (group, artifact) in skip_artifacts
    key = (group, artifact)
    if not skip_this:
        if key in selected:
            old = selected[key]
            try:
                if version_key(version) <= version_key(old['version']):
                    continue
            except TypeError:
                if version <= old['version']:
                    continue
        selected[key] = {'group': group, 'artifact': artifact, 'version': version, 'type': typ}
    pom_key = (group, artifact, version)
    if pom_key in seen:
        continue
    seen.add(pom_key)
    try:
        deps = parse_pom(group, artifact, version, typ)
    except Exception as error:
        print(f'POM warning: {group}:{artifact}:{version}: {error}', file=sys.stderr)
        deps = []
    for dep in deps:
        queue.append(dep)

# Keep the AndroidX runtime aligned with the current Firebase SDK instead of
# accepting old transitive metadata versions.
for group, artifact, version, typ in [
    ('androidx.core', 'core', '1.13.1', 'aar'),
    ('androidx.collection', 'collection', '1.4.0', 'jar'),
    ('androidx.annotation', 'annotation-jvm', '1.7.0', 'jar'),
]:
    selected[(group, artifact)] = {'group': group, 'artifact': artifact, 'version': version, 'type': typ}

manifest = []
for item in sorted(selected.values(), key=lambda x: (x['group'], x['artifact'])):
    group, artifact, version, typ = item['group'], item['artifact'], item['version'], item['type']
    if typ not in ('aar', 'jar'):
        continue
    ext = typ
    url, data = locate(group, artifact, version, ext)
    typ = url.rsplit('.', 1)[-1]
    ext = typ
    base = f"{group}-{artifact}-{version}"
    target = (AAR_DIR if typ == 'aar' else JAR_DIR) / f'{base}.{ext}'
    target.write_bytes(data)
    entry = dict(item)
    entry['type'] = typ
    entry['url'] = url
    entry['file'] = str(target)
    entry['sha256'] = __import__('hashlib').sha256(data).hexdigest()
    if typ == 'aar':
        extracted = []
        with zipfile.ZipFile(target) as archive:
            for name in archive.namelist():
                if name == 'classes.jar' or (name.startswith('libs/') and name.endswith('.jar')):
                    out_name = name.replace('/', '_')
                    out = JAR_DIR / f'{base}-{out_name}'
                    out.write_bytes(archive.read(name))
                    extracted.append(str(out))
        entry['jars'] = extracted
    else:
        entry['jars'] = [str(target)]
    manifest.append(entry)
    print(f"{group}:{artifact}:{version} ({typ})")

(ROOT / 'firebase-deps.json').write_text(json.dumps(manifest, indent=2))
print(f'Wrote {len(manifest)} artifacts to {ROOT}')
