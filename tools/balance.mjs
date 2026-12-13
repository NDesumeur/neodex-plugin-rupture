// mesure de l'équilibre (rien n'est modifié) : node tools/balance.mjs [ennemis|armes|routes|capacites|dieux]
// ennemis : un duel contre chaque créature (le bot du test) ; on compare dégâts subis et temps pour la briser au reste de son rang
import { newRun, step, choose, nextRoom, enterRoom, dep } from '../src/sim/sim.js';
import { len, NOIN } from '../src/sim/core.js';
import { FOES, FLOORS, CHARS, WEAPONS, heroArmes, GODS, BLESS } from '../src/sim/data.js';
const only = process.argv[2];
const go = (I, H, x, z) => { const d = len(x - H.x, z - H.z) || 1; I.mx = (x - H.x) / d; I.mz = (z - H.z) / d; };
function bot(S, rnd) {
  const H = S.hero, L = S.foes.filter(F => F.hp > 0 && F.st !== 'spawn'); const I = { ...NOIN, ax: 0, az: 1 };
  if (S.room.phase === 'reward' && S.room.orb) { go(I, H, S.room.orb.x, S.room.orb.z); return I; }
  if (S.room.phase === 'doors') { const D = S.room.doors[0]; go(I, H, D.x, D.z); return I; }
  if (!L.length) return I;
  const T = L.reduce((a, b) => len(a.x - H.x, a.z - H.z) < len(b.x - H.x, b.z - H.z) ? a : b), dx = T.x - H.x, dz = T.z - H.z, d = len(dx, dz) || 1;
  I.ax = dx / d; I.az = dz / d; const r0 = S.run.W.combo[0].range, reach = r0 ? Math.min(3, r0 - 0.3) : 6.5;
  if (d > reach + FOES[T.type].r) { I.mx = dx / d; I.mz = dz / d; } else { I.atk = S.f % 9 === 0; if (!r0 && d < 3.5) { I.mx = -dx / d; I.mz = -dz / d; } }
  for (const F of L) if (F.st === 'tele' && F.t > F.tdur - 6 && len(F.x - H.x, F.z - H.z) < ((F.atkL || FOES[F.type].atk)[F.atk].reach || 4) + 1) { if (rnd() < 0.5) I.parry = true; else { I.dodge = true; I.mx = -(F.x - H.x); I.mz = -(F.z - H.z); } }
  for (const P of S.projs) if (P.owner === 'foe' && len(P.x - H.x, P.z - H.z) < 2.2) I.parry = true;
  for (const Z of S.haz) if (Z.kind === 'chute' && Z.t > Z.tele - 10 && len(H.x - Z.x, H.z - Z.z) < Z.r + 0.6) { I.dodge = true; I.mx = H.x - Z.x; I.mz = H.z - Z.z; }
  if (S.f % 200 === 0) I.spc = true;
  return I;
}
const FULL = { vigueur: 10, tranchant: 10, peau: 8, souffle: 3, agilite: 5, ambroisie: 5, bouclier: 5, elan: 5 };
const med = a => { const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
// un duel : la créature seule, le héros (Atelier plein) qui se bat ; renvoie dégâts reçus par minute et secondes pour la briser
function duel(t, seed = 3, meta = {}) {
  const T = FOES[t], S = newRun(seed, { up: FULL, ...meta }); S.run.floor = Math.max(0, FLOORS.findIndex(f => f.pool.includes(t) || (f.bosses || []).includes(t))); S.run.room = 2;
  enterRoom(S, { kind: T.boss ? 'boss' : 'combat', reward: 'ilyra' }); S.room.layout = { r: 11, pillars: [], pits: [], pools: [], vents: [] }; S.foes.length = 0; S.room.waves = [[[t, null]]]; S.room.wave = -1; S.room.waveT = 1;
  let r = 9; const rnd = () => ((r = Math.imul(r, 48271) % 2147483647) & 0xffff) / 0x10000; let taken = 0, f0 = -1, end = -1;
  for (let i = 0; i < 60 * 90; i++) { const H = S.hero, hp = H.hp; step(S, bot(S, rnd)); if (S.run.choice) choose(S, 0); S.ev.length = 0; taken += Math.max(0, hp - S.hero.hp); S.hero.hp = S.run.maxHp;
    const F = S.foes.find(G => G.type === t); if (F && F.st !== 'spawn' && f0 < 0) f0 = i; if (f0 >= 0 && !S.foes.some(G => G.type === t && G.hp > 0)) { end = i; break; } }
  const secs = ((end < 0 ? 60 * 90 : end) - Math.max(0, f0)) / 60; return { dpm: taken / Math.max(secs, 1) * 60, secs, done: end >= 0 };
}
if (!only || only === 'ennemis') {
  const rows = {}; for (const t of Object.keys(FOES)) { const T = FOES[t]; if (T.final || T.tier == null && !FLOORS.some(f => f.pool.includes(t) || (f.bosses || []).includes(t))) continue;
    const fl = FLOORS.find(f => f.pool.includes(t) || (f.bosses || []).includes(t)); if (!fl) continue; const key = (T.boss ? 'G' : 'c') + Math.min(3, fl.depth); (rows[key] ||= []).push([t, duel(t)]); }
  for (const key of Object.keys(rows).sort()) { const L = rows[key], md = med(L.map(x => x[1].dpm)), ms = med(L.map(x => x[1].secs));
    const out = L.filter(([, v]) => v.dpm > md * 1.8 || v.dpm < md * 0.35 || v.secs > ms * 2.2 || v.secs < ms * 0.35 || !v.done);
    console.log(`${key} : ${L.length}, dégâts/min ${md.toFixed(0)}, ${ms.toFixed(1)} s ; à part : ` + out.map(([t, v]) => `${t} ${v.dpm.toFixed(0)}/min ${v.secs.toFixed(0)}s${v.done ? '' : ' (pas brisé)'}`).join(' | ')); }
}
if (!only || only === 'armes') {
  const res = []; for (const [w, W] of Object.entries(WEAPONS)) { let s = 0, d = 0; for (const t of ['hoplite', 'satyre', 'colosse']) { const r = duel(t, 5, { hero: W.hero, weapon: w }); s += r.secs; d += r.dpm; } res.push([w, W.hero, s / 3, d / 3]); }
  const ms = med(res.map(r => r[2])), md = med(res.map(r => r[3])); console.log(`armes : ${ms.toFixed(1)} s pour briser, ${md.toFixed(0)} dégâts reçus/min (médianes)`);
  for (const r of res.sort((a, b) => a[2] - b[2])) console.log(`  ${r[0].padEnd(14)} ${r[1].padEnd(9)} ${r[2].toFixed(1)} s ${r[3].toFixed(0)}/min${r[2] > ms * 1.6 ? '  ← lente' : r[2] < ms * 0.6 ? '  ← très rapide' : ''}`);
}
if (!only || only === 'routes') {
  for (const id of ['temple', 'thermes', 'agora', 'vergers', 'port']) { let rooms = 0, pass = 0, hpl = 0; const N = 16;
    for (let s = 1; s <= N; s++) { const S = newRun(s, { up: FULL, start: FLOORS.findIndex(f => f.id === id) }); let r = s * 7919 + 1; const rnd = () => ((r = Math.imul(r, 48271) % 2147483647) & 0xffff) / 0x10000;
      for (let i = 0; i < 60 * 60 * 25 && !S.lost && dep(S) === 0; i++) { if (S.run.choice) choose(S, i % S.run.choice.opts.length); if (S.room.phase === 'exit') nextRoom(S); step(S, bot(S, rnd)); S.ev.length = 0; }
      rooms += S.run.room; if (dep(S) > 0) pass++; }
    console.log(`route ${id.padEnd(8)} : premier gardien passé ${pass}/${N}, salle moyenne ${(rooms / N).toFixed(1)}`); }
}
if (!only || only === 'capacites') {
  for (const h of Object.keys(CHARS)) { let dmg = 0; const S = newRun(41, { hero: h, up: FULL }); S.foes.length = 0; S.room.phase = 'fight'; S.room.waves = [[['satyre', null], ['hoplite', null], ['satyre', null]]]; S.room.wave = -1; S.room.waveT = 1;
    for (let i = 0; i < 300 && S.foes.filter(F => F.st !== 'spawn').length < 3; i++) { S.hero.inv = 99; step(S, { ...NOIN }); }
    S.foes.forEach((F, i) => { F.x = S.hero.x + [1.6, -1.6, 0][i]; F.z = S.hero.z - 2.2; F.hp = F.max = 9999; }); step(S, { ...NOIN, spc: true, ax: 0, az: -1 });
    for (let i = 0; i < 300; i++) { S.hero.inv = 99; step(S, { ...NOIN, ax: 0, az: -1 }); for (const e of S.ev) if (e.t === 'hit' && e.by !== 'glaive') dmg += e.dmg; S.ev.length = 0; }
    console.log(`  ${h.padEnd(9)} ${S.run.C.spc.padEnd(12)} dégâts sur 5 s : ${Math.round(dmg)}, recharge ${S.run.C.spcP?.cd ?? '?'}`); }
}
if (!only || only === 'dieux') {
  // chaque dieu : 6 bienfaits tirés au hasard (niveau 2, comme au milieu d'une descente), puis trois vagues de l'étage 3 ; temps pour vider, vie perdue nette
  const pool = FLOORS[2].pool, res = [];
  for (const g of Object.keys(GODS)) { let secs = 0, lost = 0, dead = 0; const N = 12;
    for (let s = 1; s <= N; s++) { const S = newRun(s * 13, { up: FULL, start: 2 }); let r = s * 31 + 7; const rnd = () => ((r = Math.imul(r, 48271) % 2147483647) & 0xffff) / 0x10000;
      const ids = Object.keys(BLESS).filter(id => BLESS[id].god === g && !BLESS[id].duo && !BLESS[id].meta && !BLESS[id].leg); const slots = {};
      for (let k = 0; k < 6 && ids.length; k++) { const id = ids.splice(Math.floor(rnd() * ids.length), 1)[0], sl = BLESS[id].slot; if (sl && slots[sl]) { k--; continue; } if (sl) slots[sl] = id; S.run.bless[id] = 2; }
      if (process.argv[3] === 'fort') for (const id in BLESS) if (BLESS[id].god === g && (BLESS[id].leg || BLESS[id].meta)) S.run.bless[id] = 4;   // node tools/balance.mjs dieux fort : avec la légendaire et la métamorphose
      S.room.layout = { r: 11, pillars: [], pits: [], pools: [], vents: [] }; S.foes.length = 0; S.room.phase = 'fight';
      S.room.waves = [0, 1, 2].map(w => Array.from({ length: 5 }, (_, i) => [pool[(s * 7 + w * 5 + i) % pool.length], null])); S.room.wave = -1; S.room.waveT = 1;
      const hp0 = S.hero.hp; let i = 0; for (; i < 60 * 120 && !S.lost && S.room.phase === 'fight'; i++) { step(S, bot(S, rnd)); if (S.run.choice) choose(S, 0); S.ev.length = 0; }
      secs += i / 60; lost += S.lost ? hp0 : hp0 - S.hero.hp; if (S.lost) dead++; }
    res.push([g, secs / N, lost / N, dead]); }
  const ms = med(res.map(r => r[1])), ml = med(res.map(r => r[2])); console.log(`dieux : ${ms.toFixed(1)} s pour vider, ${ml.toFixed(0)} de vie perdue (médianes)`);
  for (const r of res.sort((a, b) => a[1] - b[1])) console.log(`  ${r[0].padEnd(9)} ${r[1].toFixed(1)} s, vie perdue ${r[2].toFixed(0)}, morts ${r[3]}${r[1] < ms * 0.8 ? '  ← rapide' : r[1] > ms * 1.25 ? '  ← lent' : ''}${r[2] > ml * 1.5 ? '  ← fragile' : r[2] < ml * 0.5 ? '  ← solide' : ''}`);
}
