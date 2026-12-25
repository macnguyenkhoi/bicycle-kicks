#!/usr/bin/env python3
"""Take the parts shared with the football game out of ../bicycle-kicks.riv.

    pip install pillow
    python3 pickleball/build.py

Writes pickleball/assets: the children's mesh and shaders, the fonts with Vietnamese
letters, the sky and the sounds. Run it again when bicycle-kicks.riv changes.
"""
import io, json, os, re, struct
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'assets')
SOUNDS = ('tap tap2 tap3 kick kick2 kick3 perfect perfect2 perfect3 goal dash select bounce bounce2 bounce3 trap trap2 trap3 '
          'net net2 net3 street street2 street3 post effort effort2 effort3 effort4 giggle woohoo whoop aha dismay').split()
MARK = b'\x6a\xd4\x01'                  # FileAssetContents, property "bytes"

def assets(data):
    """Yield (name, content) for every file embedded in the .riv."""
    at = 0
    while (q := data.find(MARK, at)) >= 0:
        size = shift = 0; p = q + 3
        while True:
            c = data[p]; p += 1; size |= (c & 127) << shift; shift += 7
            if c < 128: break
        if size < 16 or p + size > len(data): at = q + 1; continue
        name = re.findall(rb'\xcb\x01.([ -~]{2,40})', data[max(0, q - 60):q])
        yield name[-1].decode() if name else '', data[p:p + size]
        at = p + size

def shaders(blob):
    return [m.group().decode() for m in re.finditer(rb'#version 300 es[ -~\n\t]+', blob)]

def main():
    os.makedirs(OUT, exist_ok=True)
    data = open(os.path.join(HERE, '..', 'bicycle-kicks.riv'), 'rb').read()
    parts = list(assets(data))
    first = {}
    for name, content in parts: first.setdefault(name, content)
    save = lambda name, content: open(os.path.join(OUT, name), 'wb').write(content)
    for name, file in (('Bangers', 'Bangers.ttf'), ('Barlow', 'Barlow.ttf'), ('Hand', 'Hand.ttf')): save(file, first[name])
    for name in SOUNDS:
        s = first[name]; save(name + {b'fLaC': '.flac', b'RIFF': '.wav', b'ID3\x04': '.mp3'}[s[:4]], s)
    # Mesh: vertex count n, table size k, n * (position, normal), k * (3 weights, joints and material), n * table index
    mesh, triangles = first['Forward'], first['Triangles']
    n, k = struct.unpack('<2I', mesh[:8]); assert len(mesh) == 8 + 26 * n + 16 * k
    save('kids.bin', mesh); save('kids-index.bin', triangles[:141732 * 2])
    glsl = shaders(next(c for name, c in parts if c[:4] == b'\0BTS' and b'fn droppedBag' in c))
    pick = lambda *words: next(s for s in glsl if all(w in s for w in words))
    vertex = [s for s in glsl if 'Skeletons_block_1Vertex' in s and 'gl_Position' in s]
    out = [s for s in vertex if '_vs2fs_location0' in s]
    save('kids.json', json.dumps({
        'shadow': next(s for s in vertex if '_vs2fs_location0' not in s),
        'line': next(s for s in out if '_vs2fs_location5' not in s or len(s) > 66000),
        'paint': next(s for s in out if len(s) < 66000),
        'lineInk': pick('Lens_block_0Fragment', 'canopy', 'INK').strip() if 0 else min((s for s in glsl if '_fs2p_location0' in s), key=len),
        'paintInk': max((s for s in glsl if '_fs2p_location0' in s), key=len)}).encode())
    for name, file in (('Park', 'sky-day.jpg'), ('Floodlit', 'sky-night.jpg')):
        im = Image.open(io.BytesIO(first[name])).convert('RGB').crop((330, 0, 830, 290)); b = io.BytesIO(); im.save(b, 'JPEG', quality=92); save(file, b.getvalue())
    total = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)); print(len(os.listdir(OUT)), 'files,', total // 1024, 'KB')

if __name__ == '__main__': main()
