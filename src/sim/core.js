// Noyau de la simulation : la partie avance par pas fixes (60 par seconde) à partir des seules entrées du joueur.
// Jamais Math.random ni l'heure ici : seulement rnd(S). Deux parties de même graine et mêmes entrées donnent exactement le même résultat
// (tests, défi du jour, replays).
export const HZ = 60, DT = 1 / HZ;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const len = (x, z) => Math.hypot(x, z);
export const angOf = (x, z) => Math.atan2(x, z);           // 0 = vers +z (vers la caméra), sens trigonométrique vu du dessus
export const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export const rnd = S => { let t = (S.rng = (S.rng + 0x6D2B79F5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const rndR = (S, a, b) => a + (b - a) * rnd(S);
// une empreinte de l'état : deux parties identiques ont la même
export const stateHash = S => {
  let h = 2166136261; const add = v => { h = Math.imul(h ^ (Math.round(v * 1000) | 0), 16777619); };
  add(S.f); add(S.hero.x); add(S.hero.z); add(S.hero.hp); for (const F of S.foes) { add(F.x); add(F.z); add(F.hp); } add(S.run.room); add(S.room.wave);
  return h >>> 0;
};
// une entrée vide (rien d'appuyé)
export const NOIN = Object.freeze({ mx: 0, mz: 0, ax: 0, az: 1, atk: false, hold: false, spc: false, dodge: false, parry: false, act: false, swap: false });
