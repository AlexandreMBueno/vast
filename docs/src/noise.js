// Ruído determinístico (double) usado pelos workers de terreno e pela física.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash(...n) {
  let h = 0x811c9dc5;
  for (const v of n) { h = Math.imul(h ^ (v | 0), 0x01000193); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; }
  return h >>> 0;
}
const P = new Uint8Array(512);
{ const r = rng(1969), p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255]; }
const GX = new Float64Array(256), GY = new Float64Array(256), GZ = new Float64Array(256);
{ const r = rng(1977);
  for (let i = 0; i < 256; i++) { const z = r() * 2 - 1, a = r() * 6.2831853, s = Math.sqrt(1 - z * z);
    GX[i] = Math.cos(a) * s * 1.5; GY[i] = Math.sin(a) * s * 1.5; GZ[i] = z * 1.5; } }

export function noise(x, y, z) {
  const xf = Math.floor(x), yf = Math.floor(y), zf = Math.floor(z);
  const X = xf & 255, Y = yf & 255, Z = zf & 255;
  x -= xf; y -= yf; z -= zf;
  const u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10), w = z * z * z * (z * (z * 6 - 15) + 10);
  const A = P[X] + Y, B = P[X + 1] + Y;
  const AA = P[A & 255] + Z, AB = P[(A + 1) & 255] + Z, BA = P[B & 255] + Z, BB = P[(B + 1) & 255] + Z;
  const x1 = x - 1, y1 = y - 1, z1 = z - 1;
  let g = P[AA]; const a0 = GX[g] * x + GY[g] * y + GZ[g] * z;
  g = P[BA]; const a1 = GX[g] * x1 + GY[g] * y + GZ[g] * z;
  g = P[AB]; const a2 = GX[g] * x + GY[g] * y1 + GZ[g] * z;
  g = P[BB]; const a3 = GX[g] * x1 + GY[g] * y1 + GZ[g] * z;
  g = P[AA + 1]; const a4 = GX[g] * x + GY[g] * y + GZ[g] * z1;
  g = P[BA + 1]; const a5 = GX[g] * x1 + GY[g] * y + GZ[g] * z1;
  g = P[AB + 1]; const a6 = GX[g] * x + GY[g] * y1 + GZ[g] * z1;
  g = P[BB + 1]; const a7 = GX[g] * x1 + GY[g] * y1 + GZ[g] * z1;
  const b0 = a0 + u * (a1 - a0), b1 = a2 + u * (a3 - a2), b2 = a4 + u * (a5 - a4), b3 = a6 + u * (a7 - a6);
  const c0 = b0 + v * (b1 - b0), c1 = b2 + v * (b3 - b2);
  return c0 + w * (c1 - c0);
}
// fbm em unidades de comprimento de onda: f0 = frequência inicial, fmax = corte (evita aliasing no LOD)
export function fbm(x, y, z, f, oct, fmax, gain = .5) {
  let a = 1, s = 0, n = 0;
  for (let i = 0; i < oct; i++) {
    n += a;
    if (f < fmax) s += a * noise(x * f + i * 17.3, y * f - i * 9.1, z * f + i * 31.7);
    f *= 2.03; a *= gain;
  }
  return s / n;
}
export function ridged(x, y, z, f, oct, fmax, gain = .5) {
  let a = 1, s = 0, n = 0, prev = 1;
  for (let i = 0; i < oct; i++) {
    n += a;
    if (f < fmax) { let v = 1 - Math.abs(noise(x * f + i * 11.7, y * f + i * 5.3, z * f - i * 23.9)) * 1.6; v = v < 0 ? 0 : v * v; s += a * v * prev; prev = v; }
    else s += a * .28 * prev;
    f *= 2.05; a *= gain;
  }
  return s / n;
}
export const sstep = (a, b, x) => { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
