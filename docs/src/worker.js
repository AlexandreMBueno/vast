import { makeTerrain, buildChunk } from './terrain-gen.js';
const maps = {}, planets = new Map();
onmessage = ({ data: m }) => {
  if (m.t === 'map') maps[m.name] = m.map;
  else if (m.t === 'planet') planets.set(m.id, { s: m.s, T: makeTerrain(m.s, maps) });
  else if (m.t === 'drop') planets.delete(m.id);
  else if (m.t === 'chunk') {
    const p = planets.get(m.id); if (!p) return postMessage({ k: m.k, gone: true });
    const r = buildChunk(p.s, p.T, m.f, m.L, m.i, m.j); r.k = m.k;
    postMessage(r, [r.pos.buffer, r.nor.buffer, r.col.buffer, r.hm.buffer]);
  }
};
