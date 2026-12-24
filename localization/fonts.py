"""Add the missing Vietnamese letters to Caveat and Kaushan Script as composite glyphs."""
import io, unicodedata
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import Glyph, GlyphComponent
from fontTools.ttLib.tables.TupleVariation import TupleVariation
from fontTools.pens.ttGlyphPen import TTGlyphPen

LOWER = 'ăâđêôơưáàảãạắằẳẵặấầẩẫậéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ'
GRAVE, ACUTE, TILDE, HOOK, DOT, HORN = '\u0300', '\u0301', '\u0303', '\u0309', '\u0323', '\u031b'

def stroke(points, width):
    """A round-ended pen stroke through points, as a filled outline."""
    from math import hypot
    # Catmull-Rom sampling
    P = [points[0]] + points + [points[-1]]; S = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i-1:i+3]
        for k in range(6):
            t = k / 6
            S.append(tuple(.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t**3) for j in (0, 1)))
    S.append(points[-1]); L, R = [], []
    for i, (x, y) in enumerate(S):
        x0, y0 = S[max(i-1, 0)]; x1, y1 = S[min(i+1, len(S)-1)]
        n = hypot(x1-x0, y1-y0) or 1; ux, uy = (x1-x0)/n, (y1-y0)/n
        if i == 0: L.append((x-ux*width*.4, y-uy*width*.4))
        L.append((x-uy*width/2, y+ux*width/2)); R.append((x+uy*width/2, y-ux*width/2))
        if i == len(S)-1: L.append((x+ux*width*.4, y+uy*width*.4))
    pen = TTGlyphPen(None); pts = [(round(x), round(y)) for x, y in L + R[::-1]]
    pen.moveTo(pts[0]); [pen.lineTo(p) for p in pts[1:]]; pen.closePath()
    return pen.glyph()

def extend(data, family):
    font = TTFont(io.BytesIO(data)); cmap = font.getBestCmap(); glyf = font['glyf']; hmtx = font['hmtx']
    for t in ('gvar', 'cmap', 'HVAR', 'GDEF', 'GSUB', 'GPOS', 'post', 'name'):   # decode before the glyph count changes
        if t in font: getattr(font[t], 'ensureDecompiled', lambda: 0)()
    order = font.getGlyphOrder()[:]
    def box(name):
        c, _, _ = glyf[name].getCoordinates(glyf); xs = [p[0] for p in c]; ys = [p[1] for p in c]
        return min(xs), min(ys), max(xs), max(ys)
    def install(name, glyph, width):
        order.append(name); glyf.glyphs[name] = glyph; glyph.recalcBounds(glyf)
        hmtx[name] = (width, getattr(glyph, 'xMin', 0))
    font.setGlyphOrder(order); glyf.glyphOrder = order
    x0, _, x1, xh = box(cmap[ord('x')]); xh = box(cmap[ord('o')])[3]; dot = box(cmap[ord('.')]); pen = (dot[2]-dot[0]) * .72
    unit = xh / 10
    install('vn.hook', stroke([(0, unit*3.1), (unit*1.3, unit*3.9), (unit*2.5, unit*3), (unit*1.7, unit*1.7), (unit*1.2, unit*.5)], pen), 0)
    install('vn.horn', stroke([(0, 0), (unit*1.5, unit*.5), (unit*2.1, unit*2)], pen), 0)
    slant = .2
    acc = {GRAVE: cmap[ord('`')], ACUTE: cmap[0xb4], TILDE: cmap.get(0x2dc) or cmap[ord('~')], HOOK: 'vn.hook', DOT: cmap[ord('.')]}
    var = 'gvar' in font
    def compose(ch):
        d = unicodedata.normalize('NFD', ch); keep = d[0]
        marks = list(d[1:])
        tone = [m for m in marks if m in (GRAVE, ACUTE, TILDE, HOOK, DOT)]; shape = [m for m in marks if m not in tone]
        base = keep; horn = HORN in shape
        if shape and not horn: base = unicodedata.normalize('NFC', keep + shape[0])
        bname = cmap[ord(base)]; w, _ = hmtx[bname]
        plain = box(cmap[ord(keep)]) if keep != 'i' or tone == [DOT] else box(cmap[0x131])
        if keep == 'i' and tone and tone != [DOT]: bname = cmap[0x131]; w, _ = hmtx[bname]
        b = box(bname); parts = [(bname, 0, 0, 1)]; cx = (plain[0]+plain[2])/2; extra = 0
        if keep == 'y': cx += unit
        if horn:
            hx = plain[2] - unit*(.9 if keep in 'oO' else .5); hy = plain[3] - unit*(1.9 if keep in 'oO' else 1.2)
            parts.append(('vn.horn', hx, hy, 1)); extra = unit * 1.1
        for t in tone:
            name = acc[t]; a = box(name); ax = (a[0]+a[2])/2
            if t == DOT:
                low = min(plain[1], 0) if keep not in 'yY' else 0
                dx = cx - ax - unit*.5 + (unit*3.4 if keep == 'y' else 0)
                parts.append((name, dx, low - unit*1.3 - a[3], 1))
            elif shape and not horn:      # stacked beside / above circumflex or breve
                s = .72; top = b[3]
                if t == TILDE: dx, dy = cx + unit*1.2 - ax*s, top + unit*.5 - a[1]*s
                else: dx, dy = cx + unit*3.4 - a[0]*s, top - unit*.6 - a[1]*s
                parts.append((name, dx, dy, s))
            else:
                s = .9; gap = unit*1.1
                parts.append((name, cx + slant*unit*3 - ax*s, plain[3] + gap - a[1]*s, s))
        g = Glyph(); g.numberOfContours = -1; g.components = []
        for i, (name, x, y, s) in enumerate(parts):
            c = GlyphComponent(); c.glyphName = name; c.x, c.y = round(x), round(y)
            c.flags = 0x0004 | (0x0200 if i == 0 else 0)   # ROUND_XY, USE_MY_METRICS on the base
            if horn: c.flags &= ~0x0200
            if s != 1: c.transform = [[s, 0], [0, s]]
            g.components.append(c)
        gname = 'uni%04X' % ord(ch); install(gname, g, round(w + extra))
        if var:
            out = []
            for v in font['gvar'].variations.get(bname, []):
                co = v.coordinates; adv = co[-3] or (0, 0)
                out.append(TupleVariation(v.axes, [(0, 0)] + [(round(adv[0]/2), 0)]*(len(parts)-1) + [co[-4] or (0, 0), adv, (0, 0), (0, 0)]))
            font['gvar'].variations[gname] = out
        for t in font['cmap'].tables:
            if t.isUnicode(): t.cmap[ord(ch)] = gname
        cmap[ord(ch)] = gname
    if var:
        font['gvar'].variations['vn.hook'] = []; font['gvar'].variations['vn.horn'] = []
        if 'HVAR' in font: del font['HVAR']    # advances now come from gvar for every glyph
    letters = [c for c in LOWER + LOWER.upper() if ord(c) not in cmap]
    for c in sorted(letters, key=lambda c: len(unicodedata.normalize('NFD', c))): compose(c)
    font['maxp'].numGlyphs = len(order)
    if 'DSIG' in font: del font['DSIG']
    for n in font['name'].names:          # OFL reserved names must not be reused
        if n.nameID in (1, 3, 4, 6, 16):
            n.string = family.replace(' ', '') if n.nameID == 6 else family
    out = io.BytesIO(); font.save(out); return out.getvalue()
