// Geração de relevo. Tudo em metros, roda igual nos workers (malha) e na thread principal (colisão).
import { noise, fbm, ridged, sstep, clamp, lerp, rng, hash } from './noise.js';

const DEG = Math.PI / 180;
export function latLonDir(lat, lon) { // lon 0 = centro da textura
  const a = lon * DEG, b = lat * DEG;
  return [Math.cos(b) * Math.cos(a), Math.sin(b), -Math.cos(b) * Math.sin(a)];
}
const cub = (a, b, c, d, t) => b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
function mapSampler(m) {
  const { w, h, data } = m;
  const at = (x, y) => { if (y < 0) { y = -1 - y; x += w >> 1; } else if (y >= h) { y = 2 * h - 1 - y; x += w >> 1; } return data[y * w + (((x % w) + w) % w)]; };
  return (x, y, z) => {
    const u = (Math.atan2(-z, x) / (2 * Math.PI) + .5) * w - .5, v = (.5 - Math.asin(clamp(y, -1, 1)) / Math.PI) * h - .5;
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    const r = k => cub(at(i - 1, j + k), at(i, j + k), at(i + 1, j + k), at(i + 2, j + k), a);
    return cub(r(-1), r(0), r(1), r(2), b);
  };
}

function craterField(x, y, z, R, size, seed, dens, soft) {
  const f = R / size; x *= f; y *= f; z *= f;
  const X = Math.floor(x - .5), Y = Math.floor(y - .5), Z = Math.floor(z - .5);
  let out = 0;
  for (let k = 0; k < 8; k++) {
    const i = X + (k & 1), j = Y + ((k >> 1) & 1), l = Z + (k >> 2);
    let h = hash(i, j, l, seed);
    if ((h & 1023) > dens * 1023) continue;
    h = Math.imul(h, 0x9E3779B1) >>> 0;
    const jx = ((h & 255) / 255 - .5) * .7, jy = (((h >> 8) & 255) / 255 - .5) * .7, jz = (((h >> 16) & 255) / 255 - .5) * .7;
    const rr = .1 + .2 * (((h >>> 24) / 255) ** 2);
    const dx = x - i - .5 - jx, dy = y - j - .5 - jy, dz = z - l - .5 - jz;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) / rr;
    if (d > 2.1) continue;
    const D = 2 * rr * size, depth = D < 15000 ? D * .17 : 2550 * Math.pow(D / 15000, .35);
    const age = .35 + .65 * (((h >> 5) & 63) / 63);
    let v = d < 1 ? (d * d - 1) * (1 - soft * .4) : 0;
    if (D > 15000 && d < 1) { v = Math.max(v, -.72); v += .3 * Math.exp(-d * d * 60); }
    const e = (d - 1) / (d < 1 ? .18 : .42);
    v += .26 * Math.exp(-e * e);
    out += v * depth * age;
  }
  return out;
}

export function makeTerrain(s, maps) {
  const R = s.R, r = rng(s.seed), ox = r() * 97, oy = r() * 97, oz = r() * 97;
  const map = s.map ? mapSampler(maps[s.map]) : null;
  const A = s.amp, cf = s.contF || 1.6, isLiquid = !!s.liquid;
  const crat = s.craters || 0, cMax = s.craterMax || 300e3;
  const pads = (s.pads || []).map(p => ({ d: latLonDir(p.lat, p.lon), h: p.h, r0: p.r0, r1: p.r1 }));

  function height(x, y, z, cell = .5) {
    const fm = R / (2 * cell), px = x + ox, py = y + oy, pz = z + oz;
    let h;
    if (map) {
      const b = map(x, y, z);
      const rough = s.map === 'earth' ? clamp((b + 5) / 25, 0, 1) : 1;
      h = b;
      if (s.map === 'earth') {
        const m = sstep(500, 3200, b);
        h += fbm(px, py, pz, R / 30e3, 11, fm) * (45 + b * .28) * rough + (b < 160 && b > -900 ? fbm(px, py, pz, R / 75e3, 10, fm, .56) * 420 * (1 - sstep(60, 160, b)) : 0);
        if (m > 0) h += (ridged(px, py, pz, R / 26e3, 9, fm) - .32) * 2600 * m;
        if (b > 70) h = Math.max(h, 3 + b * .05);
      } else {
        h += fbm(px, py, pz, R / 24e3, 11, fm, .47) * s.detail;
        if (s.map === 'mars') { const c = Math.abs(noise(px * R / 70e3, py * R / 70e3, pz * R / 70e3)); h -= (1 - sstep(0, .07, c)) * 260 * sstep(-.1, .2, noise(px * 9, py * 9, pz * 9)); }
      }
    } else {
      const wx = noise(px * cf * .8, py * cf * .8, pz * cf * .8) * .4, wy = noise(px * cf * .8 + 40, py * cf * .8, pz * cf * .8) * .4;
      const c = clamp(fbm(px + wx, py + wy, pz - wx, cf, 9, fm, .52) * 2.1 + (s.bias || 0), -1.2, 1.4);
      h = c * A * (c < 0 && isLiquid ? .8 : 1);
      if (isLiquid && c > 0) h = A * (c * c * .7 + c * .12); // planícies costeiras
      const mk = sstep(-.05, .45, noise(px * cf * 2.3 + 9, py * cf * 2.3, pz * cf * 2.3) + .15) * (isLiquid ? sstep(-.02, .25, c) : 1) * (s.mount ?? 1);
      if (mk > 0) h += (ridged(px + wy * .1, py, pz, s.ridgeF || R / 90e3, 11, fm, .49)) * A * 1.5 * mk;
      const hr = .35 + .65 * sstep(-.3, .4, noise(px * cf * 5, py * cf * 5 + 3, pz * cf * 5));
      h += fbm(px, py, pz, R / 7e3, 9, fm, .5) * 420 * hr * (s.hills ?? 1) * (isLiquid ? sstep(-60, 300, h) * .9 + .1 : 1);
      if (s.canyon) { const q = Math.abs(noise(px * R / 160e3 + wx, py * R / 160e3, pz * R / 160e3) + .25 * noise(px * R / 22e3, py * R / 22e3, pz * R / 22e3)); h -= (1 - sstep(.0, .09, q)) * s.canyon * sstep(-.2, .15, noise(px * cf * 3, py * cf * 3, pz * cf * 3 + 7)); }
      if (s.terrace) { const t = s.terrace, k = h / t, f = Math.floor(k), g = k - f; const m = sstep(-.1, .2, noise(px * cf * 4 + 5, py * cf * 4, pz * cf * 4)); h = lerp(h, (f + sstep(.32, .68, g)) * t, m * .85); }
      if (s.dunes && cell < 400) { const q = fbm(px, py, pz, R / 5e3, 2, fm) * 5; const d = 1 - Math.abs(Math.sin((px * .8 + pz * .6) * R / 420 + q * 2)); h += d * d * s.dunes * sstep(-.15, .25, noise(px * cf * 6, py * cf * 6, pz * cf * 6)); }
      if (s.cracks) { const q = Math.min(Math.abs(noise(px * R / 90e3, py * R / 90e3, pz * R / 90e3)), Math.abs(noise(px * R / 210e3, py * R / 210e3 + 8, pz * R / 210e3))); h -= (1 - sstep(0, .035, q)) * s.cracks; h += (sstep(.0, .03, q) - sstep(.03, .09, q)) * s.cracks * .5; }
    }
    if (crat > 0) for (let sz = cMax, k = 0; sz > 14 && k < 11; sz /= 3.4, k++) if (sz > cell * 7) h += craterField(x, y, z, R, sz, s.seed + k, crat, s.soft || 0) * (s.atmoErode && sz < 3000 ? .35 : 1);
    if (s.sty && cell < 60) { // relevo na escala de quem anda: colinas, degraus de rocha e baixadas
      const wet = isLiquid ? sstep(2, 16, h) : 1, k = (1 - sstep(16, 60, cell)) * wet * (s.map ? .55 : 1);
      if (k > 0) { const f1 = R / 230, f2 = R / 560, f3 = R / 2100, n = noise(px * f1, py * f1, pz * f1), m = noise(px * f2 + 3, py * f2, pz * f2) + .3 * noise(px * f2 * 3.1, py * f2 * 3.1 + 5, pz * f2 * 3.1), M = sstep(-.05, .22, noise(px * f3, py * f3 + 11, pz * f3)), t = m * 3.4, f = Math.floor(t), g = t - f; h += k * (Math.max(0, n) ** 1.4 * 16 + M * Math.max(isLiquid ? 0 : -14, (f + sstep(.36, .64, g)) * 8.5)); }
    }
    if (cell < 25) h += fbm(px, py, pz, R / 45, 4, fm, .5) * (s.sty ? .8 : 1.5) * (isLiquid ? sstep(0, 6, h) : 1);
    for (const p of pads) {
      const d = Math.acos(clamp(x * p.d[0] + y * p.d[1] + z * p.d[2], -1, 1)) * R;
      if (d < p.r1) h = lerp(p.h, h, sstep(p.r0, p.r1, d));
    }
    return h;
  }

  // campos e trilhas de terra: fração coberta de vegetação perto do chão
  const meadow = (px, py, pz, cell) => { const k = s.sty ? 1 - sstep(5, 16, cell) : 0; if (k <= 0) return s.sty ? .85 : 1; const a = R / 74, b = R / 21, q = noise(px * a + 5, py * a, pz * a) + .45 * noise(px * b, py * b + 9, pz * b); return lerp(.85, .12 + .88 * sstep(-.42, -.12, q), k); };
  const arcs = s.cracks ? Array.from({ length: 26 }, (_, i) => { const h = k => { const v = Math.sin((i * 7.13 + k * 3.71 + (s.seed % 97)) * 12.9898) * 43758.5453; return v - Math.floor(v); }, u = h(1) * 2 - 1, a = h(2) * 6.2832, r = Math.sqrt(1 - u * u); return [r * Math.cos(a), u, r * Math.sin(a), h(3) * .9 - .45, h(4) * 2 - 1, .7 + h(5) * 2.2, h(6) * 1.1]; }) : null; // fraturas longas, como as de Europa
  const pal = s.pal, tmp = [0, 0, 0, 0];
  const mixTo = (c, t) => { tmp[0] += (c[0] - tmp[0]) * t; tmp[1] += (c[1] - tmp[1]) * t; tmp[2] += (c[2] - tmp[2]) * t; };
  // cor linear 0..1 + fertilidade (alpha)
  function color(x, y, z, h, slope, cell) {
    const fm = R / (2 * cell), px = x + ox, py = y + oy, pz = z + oz;
    const n1 = fbm(px + 3, py, pz, cf * 3, 6, fm, .55), n2 = fbm(px, py + 7, pz, R / 14e3, 4, fm, .6), lat = Math.abs(y);
    if (s.tex) {
      const v = .5 + n2 * .16; tmp[0] = tmp[1] = tmp[2] = v;
      let f = 0;
      if (s.map === 'earth') f = h > 3 && lat < .87 ? (1 - sstep(1500, 3200, h)) * (1 - sstep(.25, .6, slope)) * meadow(px, py, pz, cell) : 0;
      tmp[3] = f; return tmp;
    }
    const e = h / A;
    tmp[0] = pal.low[0]; tmp[1] = pal.low[1]; tmp[2] = pal.low[2]; tmp[3] = 0;
    mixTo(pal.mid, sstep(-.25, .45, n1 * 1.5 + e * .4));
    mixTo(pal.high, sstep(.25, 1.5, e + n2 * .5));
    if (s.cracks) { const w = n1 * .05 + n2 * .012; let q = 1; for (const c of arcs) q = Math.min(q, (Math.abs(x * c[0] + y * c[1] + z * c[2] + c[3] + w * c[4]) + Math.max(0, x * c[1] - y * c[2] + z * c[0] - c[6]) * .1) * c[5]); mixTo(pal.rock, (1 - sstep(.0015, .011, q)) * .7); mixTo(pal.rock, sstep(.05, .5, n1) * .16); }
    if (pal.stain) mixTo(pal.stain, sstep(.12, .4, noise(px * cf * 7, py * cf * 7, pz * cf * 7) + n2 * .5) * .75);
    if (s.veg) {
      const wet = sstep(-.35, .15, n1 + .28 * (1 - lat) + (s.wet || 0)), alt = 1 - sstep(.55, 1.2, e + n2 * .25), sl = 1 - sstep(.3, .62, slope), cold = 1 - sstep(s.snowLat - .2, s.snowLat, lat);
      const v = wet * alt * sl * cold * s.veg * (h > 3 ? 1 : 0) * meadow(px, py, pz, cell);
      mixTo(n2 > 0 ? pal.veg : pal.veg2 || pal.veg, Math.min(1, v * 1.25));
      tmp[3] = v;
    }
    mixTo(pal.rock, sstep(.35, .8, slope + n2 * .12) * .85);
    if (isLiquid && s.liquid !== 2 && h < 14) mixTo(pal.beach, 1 - sstep(4, 14, h + n2 * 8));
    if (pal.snow) {
      const t = sstep(0, .14, lat - (s.snowLat ?? 2) + e * .22 + n2 * .12) + sstep(0, .22, e - (s.snowAlt ?? 9) + n2 * .3 + lat * .5);
      const k = clamp(t, 0, 1) * (1 - sstep(.6, 1, slope)); mixTo(pal.snow, k); tmp[3] *= 1 - k;
    }
    if (s.liquid === 2) { const g = 1 - sstep(0, .12 * A, h); mixTo(pal.low, g * .8); }
    const g = 1 + n2 * .22; tmp[0] *= g; tmp[1] *= g; tmp[2] *= g;
    return tmp;
  }
  return { height, color };
}

export const FACES = [
  [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
  [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
  [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
]; // [n, u, v] com u × v = n
export function faceDir(f, u, v, o = [0, 0, 0]) {
  const F = FACES[f], a = Math.tan(u * Math.PI / 4), b = Math.tan(v * Math.PI / 4), k = 1 / Math.sqrt(1 + a * a + b * b);
  for (let i = 0; i < 3; i++) o[i] = (F[0][i] + F[1][i] * a + F[2][i] * b) * k;
  return o;
}
export const N = 48;
export function chunkIndex() {
  const V = N + 1, ix = [];
  for (let q = 0; q < N; q += 12) for (let j = 0; j < N; j++) for (let i = q; i < q + 12; i++) { // em faixas: reaproveita vértices já calculados pela placa
    const a = j * V + i, b = a + 1, c = a + V, d = c + 1;
    if ((i + j) & 1) ix.push(a, b, c, b, d, c); else ix.push(a, b, d, a, d, c);
  }
  let base = V * V; // saias: esconde frestas entre LODs
  const edge = (get, flip) => { for (let i = 0; i < N; i++) { const a = get(i), b = get(i + 1), c = base + i, d = c + 1; flip ? ix.push(a, b, c, b, d, c) : ix.push(a, c, b, b, c, d); } base += V; };
  edge(i => i, false); edge(i => N * V + i, true); edge(i => i * V, true); edge(i => i * V + N, false);
  return new Uint16Array(ix);
}
export function buildChunk(s, T, f, L, ci, cj) {
  const V = N + 1, W = N + 3, S = 2 ** L, R = s.R, cell = R * Math.PI / 2 / S / N, liq = !!s.liquid;
  const H = new Float64Array(W * W), D = new Float64Array(W * W * 3), d = [0, 0, 0];
  let mn = 1e9, mx = -1e9;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    faceDir(f, -1 + 2 * (ci + (i - 1) / N) / S, -1 + 2 * (cj + (j - 1) / N) / S, d);
    const k = j * W + i, h = T.height(d[0], d[1], d[2], cell);
    H[k] = h; D[k * 3] = d[0]; D[k * 3 + 1] = d[1]; D[k * 3 + 2] = d[2];
    if (h < mn) mn = h; if (h > mx) mx = h;
  }
  faceDir(f, -1 + 2 * (ci + .5) / S, -1 + 2 * (cj + .5) / S, d);
  const c = [d[0] * R, d[1] * R, d[2] * R], n = V * V + 4 * V;
  const pos = new Float32Array(n * 3), nor = new Int16Array(n * 4), col = new Uint8Array(n * 4), hm = new Float32Array(n * 2);
  const vis = h => liq && h < 0 ? 0 : h;
  let rad = 0;
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const k = (j + 1) * W + i + 1, o = j * V + i, x = D[k * 3], y = D[k * 3 + 1], z = D[k * 3 + 2], h = H[k], hv = R + vis(h);
    const X = x * hv - c[0], Y = y * hv - c[1], Zz = z * hv - c[2];
    pos[o * 3] = X; pos[o * 3 + 1] = Y; pos[o * 3 + 2] = Zz; rad = Math.max(rad, X * X + Y * Y + Zz * Zz);
    const l = k - 1, r = k + 1, t = k - W, b = k + W;
    const hl = R + H[l], hr = R + H[r], ht = R + H[t], hb = R + H[b];
    const ax = D[r * 3] * hr - D[l * 3] * hl, ay = D[r * 3 + 1] * hr - D[l * 3 + 1] * hl, az = D[r * 3 + 2] * hr - D[l * 3 + 2] * hl;
    const bx = D[b * 3] * hb - D[t * 3] * ht, by = D[b * 3 + 1] * hb - D[t * 3 + 1] * ht, bz = D[b * 3 + 2] * hb - D[t * 3 + 2] * ht;
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const q = 1 / Math.hypot(nx, ny, nz); nx *= q; ny *= q; nz *= q;
    nor[o * 4] = nx * 32767; nor[o * 4 + 1] = ny * 32767; nor[o * 4 + 2] = nz * 32767;
    const slope = 1 - (nx * x + ny * y + nz * z), C = T.color(x, y, z, h, Math.sqrt(Math.max(0, slope * 2)), cell);
    for (let m = 0; m < 4; m++) col[o * 4 + m] = clamp(Math.sqrt(Math.max(0, C[m])) * 255, 0, 255); // sqrt = gama barata
    let p = h;
    if ((i & 1) && (j & 1)) p = (vis(H[k - W - 1]) + vis(H[k + W + 1]) + vis(H[k - W + 1]) + vis(H[k + W - 1])) / 4;
    else if (i & 1) p = (vis(H[l]) + vis(H[r])) / 2; else if (j & 1) p = (vis(H[t]) + vis(H[b])) / 2; else p = vis(h);
    hm[o * 2] = h; hm[o * 2 + 1] = p - vis(h);
  }
  const drop = cell * 2.5 + Math.min(200, (mx - mn) * .05);
  let o = V * V;
  const skirt = get => { for (let i = 0; i < V; i++, o++) { const a = get(i), k = (((a / V) | 0) + 1) * W + a % V + 1;
    for (let m = 0; m < 3; m++) pos[o * 3 + m] = pos[a * 3 + m] - D[k * 3 + m] * drop;
    for (let m = 0; m < 4; m++) { nor[o * 4 + m] = nor[a * 4 + m]; col[o * 4 + m] = col[a * 4 + m]; }
    hm[o * 2] = hm[a * 2]; hm[o * 2 + 1] = hm[a * 2 + 1]; } };
  skirt(i => i); skirt(i => N * V + i); skirt(i => i * V); skirt(i => i * V + N);
  return { c, pos, nor, col, hm, mn: liq ? Math.max(0, mn) : mn, mx: liq ? Math.max(0, mx) : mx, rad: Math.sqrt(rad) + drop };
}
