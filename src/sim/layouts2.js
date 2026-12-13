// 0.10 : des dizaines de salles de plus, tirées de quelques formes (cercle, rangées, croix, spirale, croissant…) et vérifiées :
// rien près de l'entrée (le héros arrive en 0, r - 2.2), rien sur le cercle où les statues apparaissent, des passages d'au moins 1,2 m.
const P = (x, z, s = 0.7) => [+x.toFixed(2), +z.toFixed(2), s], ring = (n, d, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + i / n * Math.PI * 2; return [Math.sin(a) * d, Math.cos(a) * d]; });
const SHAPES = [
  // colonnes seules
  r => ({ pillars: ring(6, 4.6, Math.PI / 6).map(([x, z]) => P(x, z, 0.7)) }),
  r => ({ pillars: ring(8, 5.6, Math.PI / 8).map(([x, z]) => P(x, z, 0.55)) }),
  r => ({ pillars: [-5, -2.5, 0, 2.5, 5].map(x => P(x, -3.2, 0.6)) }),
  r => ({ pillars: [[-4, -4], [4, -4], [-4, 1.5], [4, 1.5], [0, -1.2]].map(([x, z]) => P(x, z, 0.75)) }),
  r => ({ pillars: [[-2, -5.5], [2, -5.5], [-5.5, -1], [5.5, -1], [-2, 3], [2, 3]].map(([x, z]) => P(x, z, 0.6)) }),
  r => ({ pillars: [P(0, -2, 1.6)] }),
  r => ({ pillars: [P(-3.5, -2, 1.3), P(3.5, -2, 1.3)] }),
  r => ({ pillars: ring(3, 3.4, Math.PI).map(([x, z]) => P(x, z - 1, 1)) }),
  // gouffres
  r => ({ pillars: [], pits: ring(4, 4.4, Math.PI / 4).map(([x, z]) => P(x, z - 1, 1.3)) }),
  r => ({ pillars: [P(0, -1, 0.8)], pits: [P(-5.2, -4, 1.6), P(5.2, -4, 1.6), P(0, -6.5, 1.4)] }),
  r => ({ pillars: [], pits: [P(0, -2, 2.6)] }),
  r => ({ pillars: [P(-6, 0.5, 0.6), P(6, 0.5, 0.6)], pits: [P(-2.6, -2.5, 1.5), P(2.6, -2.5, 1.5)] }),
  r => ({ pillars: [], pits: [-4.5, 0, 4.5].map(x => P(x, -4.5, 1.3)) }),
  r => ({ pillars: [P(0, -6, 0.7)], pits: [P(-4.6, 0, 1.8), P(4.6, 0, 1.8)] }),
  // bassins
  r => ({ pillars: [], pools: [P(0, -2, 3.4)] }),
  r => ({ pillars: [P(0, -2, 0.8)], pools: ring(4, 4.8, 0).map(([x, z]) => P(x, z - 2, 1.7)).filter(([x, z]) => z < 2) }),
  r => ({ pillars: [P(-5, -5, 0.6), P(5, -5, 0.6)], pools: [P(-4, 0.5, 2.2), P(4, 0.5, 2.2), P(0, -4.5, 2)] }),
  r => ({ pillars: [], pools: [-5, 0, 5].map(x => P(x, -1.5, 1.9)) }),
  r => ({ pillars: ring(4, 2.2, Math.PI / 4).map(([x, z]) => P(x, z - 2, 0.5)), pools: [P(0, -2, 1.4)] }),
  // bouches de feu
  r => ({ pillars: [P(0, -2, 1)], vents: ring(6, 4.4, 0).map(([x, z]) => [x, z - 2]).filter(([x, z]) => z < 2.5) }),
  r => ({ pillars: [], vents: Array.from({ length: 7 }, (_, i) => { const a = i * 0.9, d = 1.4 + i * 0.75; return [Math.sin(a) * d, Math.cos(a) * d - 2.5]; }) }),
  r => ({ pillars: [P(-5.5, -3, 0.6), P(5.5, -3, 0.6)], vents: [[-3, -1], [0, -3.5], [3, -1], [0, 1.5], [-3, -6], [3, -6]] }),
  r => ({ pillars: [], vents: [-6, -3, 0, 3, 6].map(x => [x, -2.5]) }),
  // mélanges
  r => ({ pillars: [P(0, -6.5, 0.8)], pits: [P(0, -2, 1.8)], vents: ring(5, 4.2, Math.PI).map(([x, z]) => [x, z - 2]).filter(([x, z]) => z < 2) }),
  r => ({ pillars: [P(-6, -2, 0.7), P(6, -2, 0.7)], pits: [P(0, -5.5, 1.6)], pools: [P(-3, 1.5, 1.8), P(3, 1.5, 1.8)] }),
  r => ({ pillars: [], pools: [P(-4.5, -4, 2.2)], pits: [P(4.5, -4, 2)], vents: [[0, 0], [-4, 1.5], [4, 1.5]] }),
  r => ({ pillars: ring(4, 5.8, Math.PI / 4).map(([x, z]) => P(x, z - 1, 0.6)), pits: [P(0, -1, 1.6)], pools: [] }),
  r => ({ pillars: [P(-2.5, 1.5, 0.6), P(2.5, 1.5, 0.6)], pools: [P(0, -5, 2.6)], vents: [[-5.5, -2], [5.5, -2]] }),
  r => ({ pillars: [], pits: [P(-5.5, -1.5, 1.4), P(5.5, -1.5, 1.4)], pools: [P(0, -2, 2)], vents: [[-3, -6], [3, -6], [0, 2.4]] }),
  r => ({ pillars: [P(0, -3, 1.2)], pits: [P(-5, -6, 1.3), P(5, -6, 1.3)], vents: [[-5, 0.5], [5, 0.5]] }),
  r => ({ pillars: [-6, 6].map(x => P(x, -4.5, 0.7)), pools: [P(-3, -1, 1.6), P(3, -1, 1.6)], pits: [P(0, -6, 1.3)], vents: [[0, 1.8]] }),
  r => ({ pillars: [P(0, 0.5, 0.6)], vents: ring(8, 6, Math.PI / 8).map(([x, z]) => [x, z - 1.5]).filter(([x, z]) => z < 2.5), pits: [P(0, -4, 1.4)] }),
];
const RADII = [10.5, 11.5, 12.5, 13.5];
function ok(L) {
  const all = [...L.pillars.map(p => [p[0], p[1], p[2]]), ...(L.pits || []).map(p => [p[0], p[1], p[2]]), ...(L.pools || []).map(p => [p[0], p[1], p[2] * 0.5]), ...(L.vents || []).map(p => [p[0], p[1], 0.8])];
  const spawn = Math.min(8.3, L.r - 2.4), hard = [...L.pillars, ...(L.pits || [])];
  for (const [x, z, s] of all) { const d = Math.hypot(x, z); if (d + s > L.r - 2.2 || Math.hypot(x, z - (L.r - 2.2)) < s + 2.6) return false; }
  for (const [x, z, s] of hard) if (Math.abs(Math.hypot(x, z) - spawn) < s + 0.6) return false;
  for (let i = 0; i < hard.length; i++) for (let j = i + 1; j < hard.length; j++) if (Math.hypot(hard[i][0] - hard[j][0], hard[i][1] - hard[j][1]) < hard[i][2] + hard[j][2] + 1.2) return false;
  return true;
}
export const LAYOUTS2 = [];
SHAPES.forEach((f, i) => { for (const k of [0, 2]) { const r = RADII[(i + k) % RADII.length], L = { r, pillars: [], ...f(r) }; if (ok(L)) LAYOUTS2.push(L); } });
