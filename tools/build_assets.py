"""Gera os arquivos de docs/assets/ a partir dos downloads originais (ver CREDITOS.md).
Uso: python3 tools/build_assets.py <pasta_com_downloads>"""
import sys, csv, json, os
import numpy as np
from PIL import Image, ImageEnhance
Image.MAX_IMAGE_PIXELS = None
src = sys.argv[1]; root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'docs', 'assets')
S = lambda f: os.path.join(src, f)
T = lambda f: os.path.join(root, 'tex', f)
D = lambda f: os.path.join(root, 'data', f)

def blur(a, r):
    """box blur 3x com wrap horizontal (a: float32 HxW)"""
    a = a.astype(np.float32)
    for _ in range(3):
        for ax in (1, 0):
            p = [(0, 0), (0, 0)]; p[ax] = (r + 1, r)
            b = np.pad(a, p, mode='wrap' if ax == 1 else 'edge')
            c = np.cumsum(b, axis=ax, dtype=np.float64)
            hi = np.take(c, range(2 * r + 1, c.shape[ax]), axis=ax)
            lo = np.take(c, range(0, c.shape[ax] - 2 * r - 1), axis=ax)
            a = ((hi - lo) / (2 * r + 1)).astype(np.float32)
    return a

def conv(name, out, w, q=86):
    im = Image.open(S(name)).convert('RGB')
    if im.width > w: im = im.resize((w, w // 2), Image.LANCZOS)
    im.save(T(out), quality=q, optimize=True)

def heights():
    e = np.array(Image.open(S('earth_bump_roughness_clouds_4096.jpg')))
    Image.fromarray(e[..., 2]).save(T('earth_clouds.jpg'), quality=88)
    land = blur((e[..., 1] > 128).astype(np.float32), 1)
    wide = blur(land, 24)
    r = blur(e[..., 0], 1)
    h = r * 20 * np.clip(land * 1.5 - .5, 0, 1) + (land - .5) * 150 - 3800 * np.clip(1 - wide * 1.6, 0, 1) * (1 - land)
    h = h.reshape(1024, 2, 2048, 2).mean((1, 3))
    h.astype('<i2').tofile(D('earth_h.bin'))
    # albedo: remove o oceano pintado e preenche com a cor da terra vizinha
    day = np.array(Image.open(S('8k_earth_daymap.jpg')).convert('RGB')).astype(np.float32)
    m = np.array(Image.fromarray((land * 255).astype(np.uint8)).resize((8192, 4096), Image.BILINEAR)) / 255.
    blue = (day[..., 2] > day[..., 0] * 1.12) & (day.mean(-1) < 110)
    w = ((m > .6) & ~blue).astype(np.float32)
    fill = np.zeros_like(day); done = np.zeros(w.shape, np.float32)
    for rad in (3, 14, 60, 260):
        b = blur(w, rad); ok = np.clip(b * 6, 0, 1) * (1 - done)
        for c in range(3): fill[..., c] += ok * blur(day[..., c] * w, rad) / np.maximum(b, 1e-4)
        done += ok
    fill += (1 - done)[..., None] * np.array([92, 88, 66])
    k = blur(w, 1)[..., None]
    Image.fromarray(np.clip(day * k + fill * (1 - k), 0, 255).astype(np.uint8)).save(T('earth.jpg'), quality=86)
    m = np.fromfile(S('mars16.img'), '>i2').reshape(2880, 5760).astype(np.float32)
    m = np.roll(m, 2880, axis=1)
    np.array(Image.fromarray(m).resize((2048, 1024), Image.BOX)).astype('<i2').tofile(D('mars_h.bin'))
    l = (np.array(Image.open(S('ldem_16.tif'))).astype(np.float32) - 20000) * .5
    np.array(Image.fromarray(l).resize((2048, 1024), Image.BOX)).astype('<i2').tofile(D('moon_h.bin'))
    print('terra', h.min(), h.max(), 'marte', m.min(), m.max(), 'lua', l.min(), l.max())

def stars():
    M = np.array([[-0.0548755604, -0.8734370902, -0.4838350155], [0.4941094279, -0.44482963, 0.7469822445], [-0.867666149, -0.1980763734, 0.4559837762]])
    rows = []; names = {}
    for r in csv.DictReader(open(S('hygdata_v41.csv'))):
        d = float(r['dist'])
        if d <= 0 or d >= 90000: continue
        ly = d * 3.26156; mag = float(r['mag'])
        if mag > 6.5 and ly > 60: continue
        g = M @ np.array([float(r['x']), float(r['y']), float(r['z'])]) * 3.26156
        ci = float(r['ci'] or .6)
        nm = r['proper'] or ((r['bayer'] or r['flam']) + ' ' + r['con'] if r['bayer'] or r['flam'] else '') or (r['gl'] if ly < 60 else '') or (('HD ' + r['hd']) if r['hd'] else 'HIP ' + r['hip'])
        rows.append((g[0], g[2], -g[1], float(r['absmag']), ci)); names[len(rows) - 1] = [nm.strip(), r['spect'][:6]]
    np.array(rows, '<f4').tofile(D('stars.bin'))
    json.dump([names[i] for i in range(len(rows))], open(D('stars.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    print('estrelas', len(rows))

stars(); heights()
conv('8k_earth_nightmap.jpg', 'earth_night.jpg', 4096)
conv('8k_moon.jpg', 'moon.jpg', 8192, 80); conv('8k_mars.jpg', 'mars.jpg', 8192, 84)
ImageEnhance.Brightness(ImageEnhance.Color(Image.open(T('mars.jpg'))).enhance(.62)).enhance(.86).save(T('mars.jpg'), quality=88)
conv('8k_mercury.jpg', 'mercury.jpg', 4096); conv('8k_venus_surface.jpg', 'venus.jpg', 4096)
conv('4k_venus_atmosphere.jpg', 'venus_clouds.jpg', 2048)
conv('8k_jupiter.jpg', 'jupiter.jpg', 4096, 92); conv('8k_saturn.jpg', 'saturn.jpg', 4096, 92)
conv('2k_uranus.jpg', 'uranus.jpg', 2048, 92); conv('2k_neptune.jpg', 'neptune.jpg', 2048, 92)
Image.open(S('8k_saturn_ring_alpha.png')).resize((4096, 4), Image.BOX).save(T('saturn_ring.png'))
