#!/usr/bin/env python3
"""Build the Vietnamese bicycle-kicks.riv from the original English file.

    pip install fonttools
    python3 localization/build.py original.riv bicycle-kicks.riv

vi.json maps each English string to its translation. New strings are appended to
the script module's static memory and every reference is repointed, so a
translation may be any length. Game logic is not changed.
"""
import json, os, struct, sys
sys.dont_write_bytecode = True
from fonts import extend

HERE = os.path.dirname(os.path.abspath(__file__))
# These values belong to the 10245131-byte original; look them up again for another release.
HEAP_BASE = 113152                      # __heap_base: end of static data plus the 32 KiB stack
# Functions that draw text. Offline, Saved, Saving and Loading are left out of vi.json
# because function 666 compares them with the status that function 562 returns.
UI_FUNCTIONS = {499, 521, 523, 525, 562, 563, 564, 571, 573, 574, 582, 599, 637, 666}
OVERRIDES = {('BACK', 666, 2): 'LÙI'}   # here BACK is a stick direction, not the menu button
# Room for accents where two lines are stacked: the first number with the old value after the
# code that uses the text gets the new value.
LAYOUT = [('WINS!', 165, 150), ('WINS!', 190, 145), ('WINS!', 56, 72),   # sizes and half the line gap of the result banner
          ('FREE PRACTICE', -7.2, -8.4), ('GOALS', 6, 7.4)]     # line positions in the free practice label
CUE = ('PASS', 'ĐÂY')                   # speech bubble over a teammate asking for the ball
NODES = ('QUICK PLAY', 'LOCAL 2P', 'ONLINE', 'TRAINING', 'FREE PRACTICE')   # the script finds these menu nodes by label

def uleb(n):
    out = bytearray()
    while True:
        out.append(n & 127 | (128 if n > 127 else 0)); n >>= 7
        if not n: return bytes(out)

def sleb(n):
    out = bytearray()
    while True:
        b = n & 127; n >>= 7
        done = n == 0 and not b & 64 or n == -1 and b & 64
        out.append(b if done else b | 128)
        if done: return bytes(out)

class Reader:
    def __init__(self, data, pos=0): self.b, self.p = data, pos
    def u8(self): self.p += 1; return self.b[self.p - 1]
    def u(self):
        r = s = 0
        while True:
            c = self.u8(); r |= (c & 127) << s; s += 7
            if c < 128: return r
    def s(self):
        r = s = 0
        while True:
            c = self.u8(); r |= (c & 127) << s; s += 7
            if c < 128: return r - (1 << s) if c & 64 else r

def constants(code, start, end):
    """Yield (offset, length, value) for every i32.const in a function body."""
    r = Reader(code, start)
    for _ in range(r.u()): r.u(); r.u8()
    while r.p < end:
        op = r.u8()
        if op == 0x41:
            at = r.p; v = r.s(); yield at, r.p - at, v
        elif op in (0x02, 0x03, 0x04, 0x42): r.s()
        elif op in (0x0c, 0x0d, 0x10, 0x20, 0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0xd2): r.u()
        elif op == 0x0e: [r.u() for _ in range(r.u() + 1)]
        elif op == 0x11 or 0x28 <= op <= 0x3e: r.u(); r.u()
        elif op in (0x3f, 0x40, 0xd0): r.u8()
        elif op == 0x43: r.p += 4
        elif op == 0x44: r.p += 8
        elif op == 0x1c: [r.u8() for _ in range(r.u())]
        elif op == 0xfc:
            sub = r.u(); [r.u() for _ in range({8: 2, 9: 1, 10: 2, 11: 1, 12: 2, 13: 1, 14: 2}.get(sub, 1 if sub > 14 else 0))]
        elif op == 0xfd:
            sub = r.u()
            if sub <= 11 or sub in (92, 93): r.u(); r.u()
            elif sub in (12, 13): r.p += 16
            elif 21 <= sub <= 34: r.u8()
            elif 84 <= sub <= 91: r.u(); r.u(); r.u8()
        elif op == 0xfe:
            if r.u() == 3: r.u8()
            else: r.u(); r.u()
        else: assert op <= 0x1b or 0x45 <= op <= 0xc4 or op == 0xd1, hex(op)
    assert r.p == end

def translate_module(wasm, table):
    r = Reader(wasm, 8); sections = []
    while r.p < len(wasm):
        i, n = r.u8(), r.u(); sections.append([i, bytearray(wasm[r.p:r.p+n])]); r.p += n
    sec = {i: d for i, d in sections if i}
    # static memory
    r = Reader(sec[11]); segs = []
    for _ in range(r.u()):
        assert r.u() == 0 and r.u8() == 0x41
        a = r.s(); assert r.u8() == 0x0b
        n = r.u(); segs.append((a, bytes(r.b[r.p:r.p+n]))); r.p += n
    mem = bytearray(HEAP_BASE)
    for a, d in segs: mem[a:a+len(d)] = d
    # string objects: 20-byte header (…, class id 2, byte length), then UTF-16 text
    found = {}
    for p in range(24, HEAP_BASE, 16):
        if p % 16 != 8: p += 8 - p % 16
        kind, n = struct.unpack_from('<II', mem, p)
        if kind == 2 and 0 < n < 4000 and n % 2 == 0 and p + 8 + n <= HEAP_BASE:
            text = mem[p+8:p+8+n].decode('utf-16le', 'replace')
            if text in table: found[p + 8] = text
    missing = set(table) - set(found.values())
    if missing: raise SystemExit(f'Not in this game file: {sorted(missing)}')
    pool = bytearray(); placed = {}
    def place(text):
        if text not in placed:
            raw = text.encode('utf-16le'); size = (20 + len(raw) + 15) // 16 * 16 + 12
            head = len(pool) + HEAP_BASE + 12      # payloads stay 16-byte aligned, as in the original
            block = struct.pack('<IIIII', size, 0, 0, 2, len(raw)) + raw
            pool.extend(bytes(12) + block); pool.extend(bytes(-len(pool) % 16))
            placed[text] = head + 20
        return placed[text]
    # code references
    imports = 0; r = Reader(sec[2])
    for _ in range(r.u()):
        for _ in range(2): n = r.u(); r.p += n
        kind = r.u8()
        if kind == 0: r.u(); imports += 1
        elif kind == 1: r.u8(); f = r.u(); r.u(); f & 1 and r.u()
        elif kind == 2: f = r.u(); r.u(); f & 1 and r.u()
        else: r.p += 2
    code = sec[10]; r = Reader(code); used = set(); heap = []; edits = []; bodies = []; uses = {}
    for f in range(r.u()):
        n = r.u(); start = r.p; fn = f + imports; seen = {}; bodies.append((start, start + n))
        for at, size, v in constants(code, start, start + n):
            if v == HEAP_BASE: heap.append((at, size))
            elif v in found and fn in UI_FUNCTIONS:
                text = found[v]; k = seen[text] = seen.get(text, -1) + 1; used.add(text); uses.setdefault(text, []).append(at)
                edits.append((at, size, place(OVERRIDES.get((text, fn, k), table[text]))))
        r.p = start + n
    # references from static tables; read from memory because a segment leaves out the zero bytes at
    # its ends, which can be part of an address
    for p in range(1024, max(a + len(d) for a, d in segs), 4):
        v = struct.unpack_from('<I', mem, p)[0]
        if v in found: used.add(found[v]); segs.append((p, struct.pack('<I', place(table[found[v]]))))
    assert used == set(table), sorted(set(table) - used)
    base = HEAP_BASE + len(pool); base += -base % 16
    assert len(heap) >= 11
    for text, old, new in LAYOUT:
        at = uses[text][-1]; p = code.index(b'\x44' + struct.pack('<d', old), at); assert p - at < 400, text
        code[p+1:p+9] = struct.pack('<d', new)
    todo = sorted(edits + [(at, size, base) for at, size in heap]); out = bytearray(uleb(len(bodies)))
    for start, end in bodies:           # a new address may need more bytes than the old one
        body = bytearray(); p = start
        while todo and todo[0][0] < end:
            at, size, v = todo.pop(0); body += code[p:at] + sleb(v); p = at + size
        body += code[p:end]; out += uleb(len(body)) + body
    assert not todo; sec[10][:] = out
    segs.append((HEAP_BASE, pool))
    sec[11][:] = uleb(len(segs)) + b''.join(b'\0A' + sleb(a) + b'\x0b' + uleb(len(d)) + d for a, d in segs)
    if 12 in sec: sec[12][:] = uleb(len(segs))
    r = Reader(sec[5]); assert r.u() == 1 and r.u() == 0
    sec[5][:] = b'\1\0' + uleb(max(r.u(), base // 65536 + 2))
    print(f'{len(table)} strings, {len(edits)} code references, {len(pool)} bytes added')
    return wasm[:8] + b''.join(bytes([i]) + uleb(len(d)) + d for i, d in sections)

def replace_asset(riv, name, change):
    """Rewrite the contents (type 106, key 212) that follow the asset called name."""
    raw = name.encode(); mark = b'\xcb\x01' + uleb(len(raw)) + raw + b'\0'
    at = riv.index(mark); assert riv.count(mark) == 1
    p = at + len(mark); assert riv[p:p+3] == b'\x6a\xd4\x01', name
    r = Reader(riv, p + 3); n = r.u(); new = change(bytes(riv[r.p:r.p+n]))
    return riv[:p+3] + uleb(len(new)) + new + riv[r.p+n:]

def main(src, dst):
    riv = open(src, 'rb').read(); table = json.load(open(os.path.join(HERE, 'vi.json'), encoding='utf-8'))
    riv = replace_asset(riv, 'Hand', lambda d: extend(d, 'Handwriting VN'))
    # script module: name, one more property, then the contents
    mark = b'\nscripts_as\xbf\x08\x01\x00\x6a\xd4\x01'; p = riv.index(mark) + len(mark)
    r = Reader(riv, p); n = r.u(); blob = riv[r.p:r.p+n]
    w = blob.index(b'\0asm'); new = blob[:w] + translate_module(blob[w:], table)
    riv = riv[:p] + uleb(len(new)) + new + riv[r.p+n:]
    renames = [[b'\x8c\x02' + uleb(len(t.encode())) + t.encode() + b'\x04\x04Pass' for t in CUE]]
    renames += [[b'\x04' + uleb(len(t.encode())) + t.encode() + b'\x05\x00' for t in (label, table[label])] for label in NODES]
    for old, new in renames:
        assert riv.count(old) == 1, old
        riv = riv.replace(old, new)
    open(dst, 'wb').write(riv)

if __name__ == '__main__': main(*sys.argv[1:3])
