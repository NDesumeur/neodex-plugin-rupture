// test de la simulation sans dessin : un petit bot joue des descentes entières (salles, bénédictions, portes, Gardienne)
//   node tools/simtest.mjs
import { newRun, step, choose, nextRoom, enterRoom, dep } from '../src/sim/sim.js';
import { stateHash, len, NOIN } from '../src/sim/core.js';
import { FOES, FLOORS, BLESS, AWAKE, FLOOR_IDX, RELICS, CHARS, LAYOUTS } from '../src/sim/data.js';
import { takeRelicForTest, heroHitForTest as heroHurt } from '../src/sim/sim.js';
import { WEAPONS, heroArmes } from '../src/sim/data.js';
const bosses = new Set(), variants = new Set(), special = {}, relicsSeen = new Set();
const go = (I, H, x, z) => { const d = len(x - H.x, z - H.z) || 1; I.mx = (x - H.x) / d; I.mz = (z - H.z) / d; };
export function bot(S, rnd) {
  const H = S.hero, L = S.foes.filter(F => F.hp > 0 && F.st !== 'spawn'); const I = { mx: 0, mz: 0, ax: 0, az: 1, atk: false, spc: false, dodge: false, parry: false };
  if (S.room.phase === 'reward' && S.room.orb) { go(I, H, S.room.orb.x, S.room.orb.z); return I; }
  if (S.room.phase === 'doors') { const Ds = S.room.doors, D = S.deep && Ds.find(d => ['abysses', 'ciel', 'faille'].includes(d.reward)) || Ds[S.deep ? 0 : Math.min(Ds.length - 1, Math.floor(S.f % 900 / 300))]; go(I, H, D.x, D.z); return I; }
  if (!L.length) return I;
  const T = L.reduce((a, b) => len(a.x - H.x, a.z - H.z) < len(b.x - H.x, b.z - H.z) ? a : b), dx = T.x - H.x, dz = T.z - H.z, d = len(dx, dz) || 1;
  I.ax = dx / d; I.az = dz / d;
  const r0 = S.run.W.combo[0].range, reach = r0 ? Math.min(3, r0 - 0.3) : 6.5;   // l'arc : il tire de loin et recule si une statue s'approche
  if (d > reach + FOES[T.type].r) { I.mx = dx / d; I.mz = dz / d; } else { I.atk = S.f % 9 === 0; if (!S.run.W.combo[0].range && d < 3.5) { I.mx = -dx / d; I.mz = -dz / d; } }
  for (const F of L) { if (F.st === 'tele' && F.t > F.tdur - 6 && len(F.x - H.x, F.z - H.z) < ((F.atkL || FOES[F.type].atk)[F.atk].reach || 4) + 1) { if (rnd() < 0.5) I.parry = true; else { I.dodge = true; I.mx = -(F.x - H.x); I.mz = -(F.z - H.z); } } }
  for (const P of S.projs) if (P.owner === 'foe' && len(P.x - H.x, P.z - H.z) < 2.2) I.parry = true;
  for (const Z of S.haz) if (Z.kind === 'braise' && len(H.x - Z.x, H.z - Z.z) < Z.r + 0.5) { I.mx = H.x - Z.x; I.mz = H.z - Z.z; }
  for (const Z of S.haz) if (Z.kind === 'chute' && Z.t > Z.tele - 10 && len(H.x - Z.x, H.z - Z.z) < Z.r + 0.6) { I.dodge = true; I.mx = H.x - Z.x; I.mz = H.z - Z.z; }
  if (S.f % 200 === 0) I.spc = true;
  return I;
}
export function play(seed, meta = {}, max = 60 * 60 * 90) {
  const S = newRun(seed, meta); S.deep = !!meta.deep; let r = seed * 7919 + 1; const rnd = () => ((r = Math.imul(r, 48271) % 2147483647) & 0xffff) / 0x10000;
  const evs = {};
  for (let i = 0; i < max && !S.won && !S.lost; i++) {
    if (S.run.choice) { const C = S.run.choice, sk = C.opts.findIndex(o => o.skip); choose(S, C.pool === 'diable' && S.run.maxHp < 110 && sk >= 0 ? sk : i % C.opts.length); }   // comme un joueur : pas de pacte quand la vie est déjà basse
    if (S.room.phase === 'exit') nextRoom(S);
    step(S, bot(S, rnd)); for (const e of S.ev) evs[e.t] = (evs[e.t] || 0) + 1; S.ev.length = 0;
    for (const o of [S.hero, ...S.foes]) if (!Number.isFinite(o.x + o.z)) throw new Error('position invalide au pas ' + S.f);
  }
  return { S, evs, hash: stateHash(S) };
}
let fails = 0; const ok = (c, m) => { console.log((c ? '[ok] ' : '[ECHEC] ') + m); if (!c) fails++; };
const a = play(42), b = play(42);
ok(a.hash === b.hash, 'même graine, même descente (' + a.hash + ')');
console.log('graine 42 :', a.S.won ? 'gagnée' : a.S.lost ? 'perdue' : 'inachevée', 'salle', a.S.run.room + 1, 'au pas', a.S.f, 'bénédictions', JSON.stringify(a.S.run.bless), JSON.stringify(a.S.stats));
console.log(JSON.stringify(a.evs));
const FULL = { vigueur: 10, tranchant: 10, peau: 8, souffle: 3, agilite: 5, ambroisie: 5, bouclier: 5, elan: 5 };
for (const [name, meta] of [['débutant', {}], ['Atelier moyen', { up: { vigueur: 5, tranchant: 5, souffle: 1 } }], ['Atelier plein', { up: FULL }], ['plein, hache', { up: FULL, weapon: 'hache_bris' }], ['plein, kopis', { up: FULL, weapon: 'kopis' }], ['plein, Ferveur 8', { up: FULL, ferveur: 8 }], ['plein, Néréa', { up: FULL, hero: 'nerea' }], ['plein, Néréa aiguilles', { up: FULL, hero: 'nerea', weapon: 'aiguilles' }], ['plein, Néréa éventails', { up: FULL, hero: 'nerea', weapon: 'eventails' }], ['plein, Thoros', { up: FULL, hero: 'thoros' }], ['plein, Thoros cestes', { up: FULL, hero: 'thoros', weapon: 'cestes' }], ['plein, Thoros ancre', { up: FULL, hero: 'thoros', weapon: 'ancre' }], ['plein, vers les Abysses', { up: FULL, wins: 1, deep: true }]]) {
  let alt = 0, won = 0, rooms = 0, floors = [0, 0, 0, 0, 0, 0, 0], N = 20, dust = 0;
  for (let s = 1; s <= N; s++) { const p = play(s, meta); won += p.S.won ? 1 : 0; const d = dep(p.S); rooms += d * 10 + p.S.run.room; floors[d]++; alt += FLOORS[p.S.run.floor].alt ? 1 : 0; for (const k in p.S.stats.byType) if (FOES[k.split(':')[0]]?.boss) bosses.add(k); else if (k.includes(':')) variants.add(k); for (const r of p.S.run.path) if (['boutique', 'diable', 'ange', 'defi', 'maudite', 'secrete'].includes(r)) special[r] = (special[r] || 0) + 1; for (const r in p.S.run.relics) relicsSeen.add(r); dust += p.S.run.dust; }
  console.log(`bot (${name}) :`, won, 'gagnées sur', N, '· salle moyenne', (rooms / N + 1).toFixed(1), '· étage atteint', JSON.stringify(floors), '· poussière', Math.round(dust / N), '· fini sur la seconde route', alt);
  if (name === 'Atelier moyen') { ok(rooms / N > 3, 'le bot traverse plusieurs salles'); }
  if (name === 'Atelier plein') ok(floors[1] + floors[2] + floors[3] > 0, 'le bot passe le premier gardien');
}
// les boss finaux, pris directement : ils tirent leurs motifs, ils changent de phase, on peut les vaincre
console.log('gardiens vaincus par le bot :', [...bosses].join(', '), '· variantes brisées :', variants.size);
console.log('salles spéciales :', JSON.stringify(special), '· reliques prises :', relicsSeen.size);
ok(Object.keys(special).length >= 5 && relicsSeen.size >= 40, 'salles spéciales et reliques des quatre réserves');
// 0.10 : le jeu est bien plus dur, le petit bot ne passe plus que un ou deux étages ; chaque gardien est essayé à part plus bas
ok(bosses.size >= 5 && variants.size >= 60, 'les deux routes, plusieurs gardiens par étage, des variantes');
for (const [floor, boss] of [[4, 'coeur'], [5, 'astre'], [6, 'neant']]) {
  let won = 0, ph3 = 0, proj = 0, N = 12, hpLeft = 0;
  for (let s = 1; s <= N; s++) {
    const S = newRun(s, { up: FULL, wins: 1, finals: { coeur: true, astre: true } }); S.run.floor = floor; S.run.room = 3; enterRoom(S, { kind: 'boss', reward: 'boss' });
    let r = s * 31 + 7; const rnd = () => ((r = Math.imul(r, 48271) % 2147483647) & 0xffff) / 0x10000;
    for (let i = 0; i < 60 * 60 * 6 && !S.won && !S.lost && S.room.phase === 'fight'; i++) {
      step(S, bot(S, rnd));
      for (const e of S.ev) { if (e.t === 'proj') proj++; if (e.t === 'phase' && e.n === 3) ph3++; } S.ev.length = 0;
      for (const o of [S.hero, ...S.foes]) if (!Number.isFinite(o.x + o.z)) throw new Error('position invalide');
    }
    const B = S.foes.find(F => F.type === boss); hpLeft += B ? B.hp / B.max : 0;
    if (S.room.phase !== 'fight' || S.won) won++;
  }
  console.log(`boss final ${boss} :`, won, 'vaincus sur', N, '· phase 3 atteinte', ph3, '· projectiles', proj, '· vie restante moyenne', Math.round(hpLeft / N * 100) + ' %');
  ok(proj > 100, boss + ' tire ses motifs');
}
ok(a.evs.hit > 0 && a.evs.kill > 0 && a.evs.parry > 0 && a.evs.choice > 0 && a.evs.room > 1, 'coups, statues brisées, parades, bénédictions, salles');
// 0.10 : chaque bénédiction au niveau IV tient un combat (attaques, esquives, parades, capacité) sans erreur ni NaN
{ let bad = 0; const NO = { mx: 0, mz: 0, ax: 0, az: 1, atk: false, spc: false, dodge: false, parry: false };
  for (const id of Object.keys(BLESS)) for (const hero of ['ilias', 'nerea']) {
    const S = newRun(11, { hero, start: 2 }); S.run.bless[id] = 4; S.run.bless.mor_frappe = 2; S.run.bless.aur_frappe = 2;
    const wave = () => { S.room.phase = 'fight'; S.room.waves = [[['satyre', null], ['cyclope', null], ['furie', null]]]; S.room.wave = -1; S.room.waveT = 1; };
    S.foes.length = 0; wave();
    try { for (let i = 0; i < 900; i++) { const H = S.hero, T = S.foes.find(F => F.hp > 0), I = { ...NO }; if (T) { I.ax = T.x - H.x; I.az = T.z - H.z; const d = Math.hypot(I.ax, I.az); if (d > 2) { I.mx = I.ax / d; I.mz = I.az / d; } }
        I.atk = i % 7 === 0; I.dodge = i % 53 === 0; I.parry = i % 41 === 20; I.spc = i % 180 === 90; if (H.hp < 30) H.hp = 200; step(S, I); if (S.run.choice) choose(S, 0); if (S.room.phase !== 'fight') wave(); }
      if (!Number.isFinite(S.hero.hp) || S.foes.some(F => !Number.isFinite(F.hp))) { bad++; console.log('NaN', id, hero); } }
    catch (e) { bad++; console.log('erreur', id, hero, e.message); } }
  ok(bad === 0, Object.keys(BLESS).length + ' bénédictions jouées au niveau IV sans erreur'); }
// les gardiens éveillés (battus 3 fois) : plus de vie et leurs attaques prises à d'autres
{ let n = 0; for (const b of Object.keys(AWAKE)) { const S = newRun(3, { beaten: { [b]: 3 } }); S.run.floor = FLOORS.findIndex(f => (f.bosses || [f.boss]).includes(b)); S.run.room = 3; enterRoom(S, { kind: 'boss', reward: 'boss' }); S.room.waves = [[[b, null]]];
    for (let i = 0; i < 200; i++) step(S, { mx: 0, mz: 0, ax: 0, az: 1 }); const B = S.foes.find(F => F.type === b); if (B?.awake && B.atkL.length === FOES[b].atk.length + 2 && B.atkL.every(Boolean)) n++; }
  ok(n === Object.keys(AWAKE).length, `gardiens éveillés : ${n} sur ${Object.keys(AWAKE).length}`); }
// l'étage caché : la porte derrière le Néant n'existe qu'avec trois tablettes
{ const doorsAfter = tabs => { const S = newRun(9, { finals: { coeur: true, astre: true } }); S.run.tabs = tabs; S.run.floor = FLOOR_IDX('faille'); S.run.room = 3; enterRoom(S, { kind: 'boss', reward: 'boss' });
    S.foes.length = 0; S.room.waves = []; S.room.wave = 0; S.room.waveT = 1; for (let i = 0; i < 30 && !S.won && S.room.phase === 'fight'; i++) step(S, { mx: 0, mz: 0, ax: 0, az: 1 });
    return S.won ? 'won' : (S.room.phase === 'reward' && (S.room.orb = { x: S.hero.x, z: S.hero.z }), [...Array(60)].forEach(() => { step(S, { mx: 0, mz: 0, ax: 0, az: 1 }); if (S.run.choice) choose(S, 0); }), S.room.doors.map(D => D.reward).join(',')); };
  const a = doorsAfter([]), b = doorsAfter([0, 1, 2]);
  ok(a === 'won' && b.includes('sanctuaire'), `après le Néant : sans tablette « ${a} », avec trois « ${b} »`); }
// 0.10 : les nouveaux gardiens et créatures : chacun combat sans erreur et utilise toutes ses attaques
{ const NEW = ['orateur', 'pallas', 'contremaitre', 'argyra', 'champion_arene', 'hippolyte', 'roi_mort', 'psychopompe', 'tribun', 'lutteur', 'marchande', 'mineur', 'filon', 'lampe', 'gladiateur', 'retiaire', 'tigre', 'momie', 'scarabee', 'pretre_mort', 'porte_bouclier', 'lance_pierres', 'goule_affamee', 'pleureuse_voilee', 'dryade_racines', 'sanglier_bronze', 'aigle_piqueur', 'jeune_titan', 'crabe_abysses', 'sirene_chant', 'pegase_noir', 'astrologue', 'eclat_vide', 'double_ombre', 'naiade_bains', 'poulpe', 'batteur_fer', 'enclume', 'traqueur', 'fantome_thesee', 'ecrivain_cendre', 'grimoire'];
  let bad = [];
  for (const t of NEW) {
    const T = FOES[t], S = newRun(7, { up: { vigueur: 40 } }); S.run.floor = FLOORS.findIndex(f => f.pool.includes(t) || (f.bosses || []).includes(t)); S.run.room = T.boss ? 3 : 2;
    enterRoom(S, { kind: T.boss ? 'boss' : 'combat', reward: 'ilyra' }); S.foes.length = 0; S.room.waves = [[[t, null]]]; S.room.wave = -1; S.room.waveT = 1;
    const used = new Set();
    try { for (let i = 0; i < 6000; i++) { const H = S.hero; H.hp = Math.max(H.hp, 150); const F = S.foes.find(G => G.type === t && G.hp > 0); if (F) { if (F.st === 'tele') used.add(T.atk[F.atk].id); if (F.phase < 2 && i > 3000 && T.boss) F.hp = Math.min(F.hp, F.max * 0.45); F.hp = Math.max(F.hp, 1); }
        const still = !T.boss || i % 1200 < 600; step(S, { mx: still ? 0 : Math.sin(i / 90), mz: still ? 0 : Math.cos(i / 70), ax: 0, az: 1, dodge: !still && i % 97 === 0 }); if (S.run.choice) choose(S, 0); }
      const need = new Set(T.atk.filter(a => !(a.summon && !T.boss) || true).map(a => a.id)); for (const id of need) if (!used.has(id)) bad.push(t + ':' + id); }
    catch (e) { bad.push(t + ' ' + e.message); } }
  ok(!bad.length, `${NEW.length} nouveaux gardiens et créatures, toutes leurs attaques vues${bad.length ? ' — manque ' + bad.join(', ') : ''}`); }
// 0.10 : chaque relique et chaque objet actif, utilisés en combat, sans erreur ni NaN
{ let bad = [], used = 0;
  for (const id of Object.keys(RELICS)) {
    const S = newRun(13, { start: 1, hero: RELICS[id].hero }); takeRelicForTest(S, id); const wave = () => { S.room.phase = 'fight'; S.room.waves = [[['satyre', null], ['oracle', null], ['hoplite', null]]]; S.room.wave = -1; S.room.waveT = 1; };
    S.foes.length = 0; wave();
    try { for (let i = 0; i < 900; i++) { const H = S.hero, T = S.foes.find(F => F.hp > 0), I = { mx: 0, mz: 0, ax: 0, az: 1 }; if (T) { I.ax = T.x - H.x; I.az = T.z - H.z; }
        I.atk = i % 6 === 0; I.dodge = i % 61 === 0; I.parry = i % 43 === 20; I.spc = i % 170 === 80; if (S.run.active) { S.run.charge = 99; I.act = i % 150 === 100; if (I.act) used++; }
        if (H.hp < 30) H.hp = 200; step(S, I); if (S.run.choice) choose(S, 0); if (S.room.phase !== 'fight') wave(); }
      if (!Number.isFinite(S.hero.hp) || !Number.isFinite(S.run.maxHp) || S.foes.some(F => !Number.isFinite(F.hp))) bad.push('NaN ' + id); }
    catch (e) { bad.push(id + ' ' + e.message); } }
  ok(!bad.length && used > 0, `${Object.keys(RELICS).length} reliques et objets actifs en combat sans erreur${bad.length ? ' — ' + bad.join(', ') : ''}`); }
// les métamorphoses : chacune se voit en combat (foudre au départ du bond, gel, feu, lames de vent) et garde son prix
{ const want = { ily_meta: 'bolt', mor_meta: 'freeze', aur_meta: 'ignite', keo_meta: 'proj' }, seen = [];
  for (const [id, evt] of Object.entries(want)) {
    const S = newRun(5, { up: FULL }); S.run.bless[id] = 4; let r = 9; const rnd = () => ((r = Math.imul(r, 48271) % 2147483647) & 0xffff) / 0x10000; let n = 0;
    for (let i = 0; i < 60 * 40 && !S.lost; i++) { if (S.run.choice) choose(S, 0); if (S.room.phase === 'exit') nextRoom(S); const I = bot(S, rnd); if (i % 50 === 0) I.dodge = true; step(S, I); for (const e of S.ev) if (e.t === evt && (evt !== 'proj' || e.hero)) n++; S.ev.length = 0; }
    if (n) seen.push(id);
  }
  ok(seen.length === 4, 'les 4 métamorphoses agissent en combat (' + seen.join(', ') + ')'); }
// le coup final propre à chaque héros : il part sur chaque héros sans erreur, avec chacune de ses armes
{ const { FINISH } = await import('../src/sim/sim.js'); const { CHARS: CH, heroArmes } = await import("../src/sim/data.js"); let n = 0, bad = [];
  for (const h of Object.keys(CH)) for (const w of heroArmes(h)) for (const tough of [false, true]) { const S = newRun(3, { hero: h, weapon: w }); let r = 5; const rnd = () => ((r = Math.imul(r, 48271) % 2147483647) & 0xffff) / 0x10000; let sw = 0;
    for (let i = 0; i < 60 * 40 && !S.lost && !sw; i++) { S.hero.hp = S.run.maxHp; if (tough) for (const F of S.foes) F.hp = F.max; if (S.run.choice) choose(S, 0); if (S.room.phase === 'exit') nextRoom(S); step(S, bot(S, rnd)); for (const e of S.ev) if (e.t === 'swing' && e.k === S.run.W.combo.length - 1) sw++; S.ev.length = 0; }
    if (sw) { n++; bad = bad.filter(x => x !== h + ':' + w); break; } else if (tough) bad.push(h + ':' + w); }
  ok(!bad.length && Object.keys(FINISH).length === Object.keys(CH).length, n + ' couples héros-arme ont donné leur coup final' + (bad.length ? ' — manque ' + bad.join(', ') : '')); }
// maîtrise : lue entre 0 et 3, et la maîtrise 3 tourne sans erreur
{ const fin = mast => { const S = newRun(3, { hero: 'ilias', weapon: 'glaive', mast }); let r = 5; const rnd = () => ((r = Math.imul(r, 48271) % 2147483647) & 0xffff) / 0x10000;
    for (let i = 0; i < 60 * 30 && !S.lost; i++) { S.hero.hp = S.run.maxHp; if (S.run.choice) choose(S, 0); if (S.room.phase === 'exit') nextRoom(S); step(S, bot(S, rnd)); S.ev.length = 0; } return S; };   // la maîtrise 3 tourne 30 s sans erreur
  ok(newRun(3, { mast: 3 }).run.mast === 3 && newRun(3, { mast: 9 }).run.mast === 3, 'maîtrise lue (0 à 3)'); fin(3); }
// les trois héros de la 0.10 : Pyrrha enflamme, Orion transperce au 3e coup, Eurydice frappe en écho et se relève une fois par salle ; leurs pouvoirs partent
{ const run = (hero, n = 60 * 30) => { const S = newRun(4, { hero }); let r = 7; const rnd = () => ((r = Math.imul(r, 48271) % 2147483647) & 0xffff) / 0x10000; const seen = {};
    for (let i = 0; i < n && !S.lost; i++) { if (S.run.choice) choose(S, 0); if (S.room.phase === 'exit') nextRoom(S); const I = bot(S, rnd); if (i % 200 === 100) I.spc = true; step(S, I); for (const e of S.ev) { seen[e.t] = (seen[e.t] || 0) + 1; if (e.t === 'hit') seen['by_' + e.by] = (seen['by_' + e.by] || 0) + 1; } S.ev.length = 0; } return [S, seen]; };
  const [P, sp] = run('pyrrha'), [O, so] = run('orion'), [E, se] = run('eurydice');
  ok(sp.ignite > 3 && so.crit >= 2 && so.bolt > 0 && se.by_echo > 3 && sp.slam > 0, 'nouveaux héros : feux ' + sp.ignite + ', transpercés ' + so.crit + ', étoiles ' + so.bolt + ', échos ' + se.by_echo + ', éruptions ' + sp.slam); }
// les reliques des héros : seulement pour leur héros, gardées quand on change de héros dans la Relève, et sans toucher aux autres
{ const S = newRun(9, { hero: 'thoros', relay: [{ hero: 'nerea' }, { hero: 'lycos' }] }); takeRelicForTest(S, 'hr_thoros_1'); const r1 = S.run.C.riposte;
  S.run.relics.hr_lycos_1 = 1; for (let i = 0; i < 3; i++) step(S, { ...NOIN }); step(S, { ...NOIN, swap: true }); for (let i = 0; i < 250; i++) step(S, { ...NOIN }); step(S, { ...NOIN, swap: true }); const lyc = S.run.C.crit;
  for (let i = 0; i < 600 && S.run.hero !== 'thoros'; i++) { S.hero.inv = 99; step(S, { ...NOIN, swap: i > 250 && i % 2 === 0 }); }   // on retente si une statue l'empêche d'agir
  let other = 0, mine = 0;
  for (const id of Object.keys(RELICS)) if (RELICS[id].hero) { const C = RELICS[id].hx(CHARS[RELICS[id].hero]); if (['hp', 'taken', 'dodgeCd', 'elan', 'dmg'].some(k => k in C)) other++; else mine++; }
  ok(r1 === 40 && CHARS.thoros.riposte === 16 && lyc === 0.28 && S.run.hero === 'thoros' && S.run.C.riposte === 40 && mine === 39 && !other, `reliques de héros : Thoros riposte ${r1}, Lycos ${lyc}, de retour ${S.run.hero} ${S.run.C.riposte}, ${mine} reliques`); }
// chaque héros a ses trois armes à lui : chacune frappe (combo complet et capacité spéciale), sans erreur ni NaN
{ const bad = [], seen = {}; let n = 0;
  for (const h of Object.keys(CHARS)) for (const w of heroArmes(h)) { n++; if (seen[w]) bad.push(w + ' partagée'); seen[w] = 1;
    const S = newRun(21, { start: 1, hero: h, weapon: w }); if (S.run.weapon !== w) { bad.push(w + ' refusée'); continue; }
    S.foes.length = 0; S.room.phase = 'fight'; S.room.waves = [[['satyre', null], ['hoplite', null], ['oracle', null]]]; S.room.wave = -1; S.room.waveT = 1; let hits = 0;
    try { for (let i = 0; i < 700; i++) { const H = S.hero, T = S.foes.find(F => F.hp > 0), I = { ...NOIN }; if (T) { I.ax = T.x - H.x; I.az = T.z - H.z; I.mx = len(I.ax, I.az) > 2.5 ? I.ax : 0; I.mz = len(I.ax, I.az) > 2.5 ? I.az : 0; }
        I.atk = I.hold = i % 4 === 0; I.spc = i % 200 === 100; H.hp = Math.max(H.hp, 60); step(S, I); for (const e of S.ev) if (e.t === 'hit') hits++; S.ev.length = 0; if (S.run.choice) choose(S, 0); }
      if (!hits || !Number.isFinite(S.hero.x) || S.foes.some(F => !Number.isFinite(F.hp))) bad.push(`${h}/${w} ${hits} coups`); } catch (e) { bad.push(`${h}/${w} ${e.message}`); } }
  ok(!bad.length && n === Object.keys(CHARS).length * 3, `${n} armes, trois par héros, aucune partagée, toutes frappent${bad.length ? ' — ' + bad.join(', ') : ''}`); }
// les salles de la 0.10 : une statue projetée dans un gouffre tombe, l'eau ralentit, les bouches de feu s'allument et brûlent aussi les statues
{ const S = newRun(31, { start: 1 }); const L = LAYOUTS.find(L => L.pits && L.vents); S.room.layout = { r: L.r, pillars: [], pits: L.pits.map(p => p.slice()), pools: [], vents: L.vents.map(p => p.slice()) };
  S.foes.length = 0; S.room.phase = 'fight'; S.room.waves = [[['satyre', null], ['hoplite', null], ['hoplite', null]]]; S.room.wave = -1; S.room.waveT = 1; for (let i = 0; i < 200 && !S.foes.some(F => F.st !== 'spawn'); i++) step(S, { ...NOIN });
  const F = S.foes[0], [px, pz] = L.pits[0]; F.x = px; F.z = pz; F.st = 'hurt'; F.t = 0; F.dur = 20; let fell = false, vent = 0; for (let i = 0; i < 400; i++) { S.hero.inv = 99; step(S, { ...NOIN }); for (const e of S.ev) { if (e.t === 'pitfall') fell = true; if (e.t === 'fall') vent++; } S.ev.length = 0; }
  const T = newRun(32, { start: 1 }); T.room.layout.pools = [[0, 4, 3]]; T.hero.x = 0; T.hero.z = 4; step(T, { ...NOIN, mx: 1 }); for (let i = 0; i < 10; i++) step(T, { ...NOIN, mx: 1 }); const dIn = T.hero.x;
  T.room.layout.pools = []; T.hero.x = 0; T.hero.z = 4; for (let i = 0; i < 11; i++) step(T, { ...NOIN, mx: 1 }); const dOut = T.hero.x;
  ok(fell && vent >= 2 && dIn < dOut * 0.8, `salles nouvelles : chute ${fell}, ${vent} bouches de feu, eau ${dIn.toFixed(1)} m contre ${dOut.toFixed(1)} m`); }
// chaque héros a sa capacité spéciale à lui, et chacune touche les statues proches
{ const spc = Object.values(CHARS).map(C => C.spc), bad = [];
  for (const h of Object.keys(CHARS)) { const S = newRun(41, { start: 1, hero: h }); S.foes.length = 0; S.room.phase = 'fight'; S.room.waves = [[['satyre', null], ['hoplite', null], ['satyre', null]]]; S.room.wave = -1; S.room.waveT = 1;
    for (let i = 0; i < 300 && S.foes.filter(F => F.st !== 'spawn').length < 3; i++) { S.hero.inv = 99; step(S, { ...NOIN }); } S.ev.length = 0;
    S.foes.forEach((F, i) => { F.x = S.hero.x + [1.6, -1.6, 0][i]; F.z = S.hero.z - 2.2; F.st = 'move'; F.t = 0; F.hp = F.max = 9999; });
    const hp0 = S.foes.reduce((a, F) => a + F.hp, 0); step(S, { ...NOIN, spc: true, ax: 0, az: -1 }); let touched = false;
    for (let i = 0; i < 90; i++) { S.hero.inv = 99; step(S, { ...NOIN, ax: 0, az: -1 }); for (const e of S.ev) if (e.t === 'stun' || e.t === 'ignite') touched = true; S.ev.length = 0; }
    if (!(S.foes.reduce((a, F) => a + F.hp, 0) < hp0 || touched || S.foes.some(F => F.markT > S.f || F.st === 'stun' || F.burn > 0) || S.hero.veil > S.f)) bad.push(h + ':' + S.run.C.spc); }
  ok(new Set(spc).size === spc.length && !bad.length, `${spc.length} capacités spéciales, toutes différentes${bad.length ? ' — sans effet : ' + bad.join(', ') : ''}`); }
// 0.10 : les quatre dieux de plus (la Marée, la Pierre, le Sang, le Temps) : leurs effets jouent en combat, sans erreur
{ const want = { thalassa: ['soak', 'flot'], ghera: ['rock', 'stone'], haima: ['bleed'], chronia: ['slowed', 'timestop'] }, bad = [], seen = {}; let offers = 0;
  for (const god of Object.keys(want)) for (const meta of [false, true]) {
    const S = newRun(51 + offers, { start: 1 }); let r = 77; const rr = () => ((r = Math.imul(r, 48271) % 2147483647) & 0xffff) / 0x10000;
    for (const id in BLESS) if (BLESS[id].god === god && !!BLESS[id].meta === meta && (!BLESS[id].duo || !meta)) S.run.bless[id] = 4;
    for (const g of ['ilyra', 'morvane', 'aurane', 'keos']) S.run.bless[Object.keys(BLESS).find(id => BLESS[id].god === g && !BLESS[id].duo && !BLESS[id].meta && !BLESS[id].tr)] = 2;
    S.foes.length = 0; S.room.phase = 'fight'; S.room.waves = [[['satyre', null], ['hoplite', null], ['satyre', null], ['hoplite', null]], [['satyre', null], ['hoplite', null], ['satyre', null]]]; S.room.wave = -1; S.room.waveT = 1;
    const ev = seen[god + meta] = {};
    try { for (let i = 0; i < 60 * 40 && !S.lost && S.room.phase === 'fight'; i++) { if (S.run.choice) choose(S, 0); step(S, bot(S, rr)); for (const e of S.ev) ev[e.t] = (ev[e.t] || 0) + 1; S.ev.length = 0; } }
    catch (e) { bad.push(god + (meta ? ' (méta)' : '') + ' : ' + e.message); continue; }
    if (!meta && want[god].some(t => !ev[t])) bad.push(god + ' sans ' + want[god].filter(t => !ev[t]).join(', '));
    offers++;
  }
  // l'armure de pierre arrête un coup, le Sablier efface un coup mortel une fois par salle
  const A = newRun(71, { start: 1 }); A.room.phase = 'fight'; A.hero.inv = 0; A.hero.stone = 1; const blk = heroHurt(A, 30, A.hero.x + 1, A.hero.z, null);
  const B = newRun(72, { start: 1 }); B.room.phase = 'fight'; B.run.bless.chr_sablier = 4; B.hero.hp = 5; B.hero.inv = 0; const r1 = heroHurt(B, 999, B.hero.x + 1, B.hero.z, null), hp1 = B.hero.hp; B.hero.inv = 0; B.hero.st = 'free'; heroHurt(B, 999, B.hero.x + 1, B.hero.z, null);
  ok(!bad.length && blk === 'block' && hp1 > 0 && B.hero.hp <= 0, `4 nouveaux dieux : effets en combat (${Object.keys(want).map(g => g + ' ' + want[g].map(t => seen[g + false]?.[t] || 0).join('/')).join(', ')}), pierre ${blk}, sablier ${hp1} puis ${B.hero.hp}${bad.length ? ' — ' + bad.join(' ; ') : ''}`); }
// 0.10 : les salles consacrées (le dieu agit sur toute la salle, son bienfait est au moins rare) et le bilan des dégâts par source
{ const bad = [], src = {}; let holyDoors = 0;
  for (const god of ['ilyra', 'morvane', 'aurane', 'keos', 'thalassa', 'ghera', 'haima', 'chronia']) {
    const S = newRun(81, { start: 1 }); let r = 5; const rr = () => ((r = Math.imul(r, 48271) % 2147483647) & 0xffff) / 0x10000;
    try { enterRoom(S, { kind: 'combat', reward: god, holy: true }); let fx = 0, lvl = 9;
      for (let i = 0; i < 60 * 60 && !S.lost; i++) { if (S.run.choice) { lvl = Math.min(...S.run.choice.opts.filter(o => !o.duo && !o.meta && !o.up).map(o => o.lvl)); choose(S, 0); break; } step(S, bot(S, rr)); S.hero.hp = S.run.maxHp; for (const e of S.ev) if (['fall', 'chilled', 'gust', 'soak', 'bleed', 'timestop'].includes(e.t)) fx++; S.ev.length = 0; }
      if (S.room.holy !== god || !fx || lvl < 2) bad.push(`${god} : effets ${fx}, niveau ${lvl}`); Object.assign(src, S.stats.src); }
    catch (e) { bad.push(god + ' : ' + e.message); } }
  for (let seed = 1; seed <= 40; seed++) { const S = newRun(seed, { start: 1 }); S.run.room = 2; S.room.phase = 'fight'; S.foes.length = 0; S.room.waves = []; S.room.wave = 0; for (let i = 0; i < 400 && S.room.phase !== 'doors'; i++) { step(S, { ...NOIN }); if (S.run.choice) choose(S, 0); if (S.room.orb) { S.hero.x = S.room.orb.x; S.hero.z = S.room.orb.z; } } holyDoors += (S.room.doors || []).filter(d => d.holy).length; }
  ok(!bad.length && src.arme > 0 && holyDoors > 0, `salles consacrées des 8 dieux, ${holyDoors} portes consacrées sur 40 sorties, dégâts par source ${Object.keys(src).join('/')}${bad.length ? ' — ' + bad.join(' ; ') : ''}`); }
// 0.10 : les 8 étages des deux routes de plus, leurs créatures et leurs gardiens (bestiary3) : chacun combat sans erreur et sort ses attaques
{ const NEW = Object.keys(FOES).filter(k => k.startsWith('g3_') || k.startsWith('b3_')), bad = [], miss = [];
  for (const t of NEW) {
    const T = FOES[t], S = newRun(7, { up: { vigueur: 40 } }); S.run.floor = FLOORS.findIndex(f => f.pool.includes(t) || (f.bosses || []).includes(t)); S.run.room = T.boss ? 3 : 2;
    enterRoom(S, { kind: T.boss ? 'boss' : 'combat', reward: 'ilyra' }); S.foes.length = 0; S.room.waves = [[[t, null]]]; S.room.wave = -1; S.room.waveT = 1; const used = new Set();
    try { for (let i = 0; i < (T.boss ? 6000 : 3000); i++) { const H = S.hero; H.hp = Math.max(H.hp, 150); const F = S.foes.find(G => G.type === t && G.hp > 0); if (F) { if (F.st === 'tele') used.add(T.atk[F.atk].id); if (F.phase < 2 && i > 3000 && T.boss) F.hp = Math.min(F.hp, F.max * 0.45); F.hp = Math.max(F.hp, 1); }
        const still = !T.boss || i % 1200 < 600; step(S, { mx: still ? 0 : Math.sin(i / 90), mz: still ? 0 : Math.cos(i / 70), ax: 0, az: 1, dodge: !still && i % 97 === 0 }); if (S.run.choice) choose(S, 0); }
      for (const A of T.atk) if (!used.has(A.id)) miss.push(t + ':' + A.id); }
    catch (e) { bad.push(t + ' ' + e.message); } }
  const n8 = FLOORS.slice(16).filter(f => f.pool.length >= 12 && f.bosses.length === 3).length;
  ok(!bad.length && miss.length <= NEW.reduce((a, t) => a + FOES[t].atk.length, 0) * 0.04 && n8 === 8 && LAYOUTS.length >= 60, `${NEW.length} créatures et gardiens nouveaux, ${n8} étages nouveaux, ${LAYOUTS.length} salles${bad.length ? ' — erreurs ' + bad.slice(0, 5).join(', ') : ''}${miss.length ? ' — attaques jamais vues : ' + miss.length + ' (' + miss.slice(0, 6).join(', ') + ')' : ''}`); }
// le gardien doré : plus de vie, une troisième phase, et la récompense en plus quand il tombe
{ const S = newRun(8, {}); S.run.goldTest = true; S.run.floor = 1; enterRoom(S, { kind: 'boss', reward: 'boss' }); for (let i = 0; i < 300 && !S.foes.length; i++) step(S, { ...NOIN });
  const B = S.foes[0], d0 = S.run.dust, t0 = S.run.titan; let ph3 = false; B.st = 'move'; B.hp = Math.round(B.max * 0.4); for (let i = 0; i < 5; i++) step(S, { ...NOIN }); B.hp = Math.round(B.max * 0.2); for (let i = 0; i < 5; i++) step(S, { ...NOIN }); ph3 = B.phase === 3;
  B.hp = 0; for (let i = 0; i < 400 && S.room.phase === 'fight'; i++) { S.hero.inv = 99; step(S, { ...NOIN }); }
  ok(B.gold && ph3 && S.run.golds === 1 && S.run.titan - t0 >= 2 && S.run.dust - d0 >= 150, `gardien doré : ${FOES[B.type].nom}, phase 3 ${ph3}, +${S.run.dust - d0} poussière, +${S.run.titan - t0} titan`); }
// La Relève : changer de héros à la main (chacun garde sa part de vie, et il faut attendre avant de rechanger)
{ const S = newRun(7, { hero: 'thoros', relay: [{ hero: 'nerea', weapon: 'dagues' }, { hero: 'pyrrha', weapon: 'chakram' }] }); for (let i = 0; i < 5; i++) step(S, { ...NOIN });
  S.hero.hp = Math.round(S.run.maxHp / 2); step(S, { ...NOIN, swap: true }); const a = S.run.hero, hpA = S.hero.hp === S.run.maxHp;
  step(S, { ...NOIN }); step(S, { ...NOIN, swap: true }); const b = S.run.hero; for (let i = 0; i < 250; i++) step(S, { ...NOIN }); step(S, { ...NOIN, swap: true });
  const back = S.run.relay.find(r => r.hero === 'thoros');
  ok(a === 'nerea' && hpA && b === 'nerea' && S.run.hero === 'pyrrha' && Math.abs(back.frac - 0.5) < 0.02, `changer de héros : ${a}, ${b}, ${S.run.hero}, Thoros garde ${Math.round(back.frac * 100)} %`); }
// La Relève : quand le premier héros tombe, le deuxième prend sa place avec les mêmes reliques ; le troisième ensuite ; puis la descente est perdue
{ const S = newRun(6, { hero: 'thoros', relay: [{ hero: 'nerea', weapon: 'dagues' }, { hero: 'pyrrha', weapon: 'chakram', mast: 2 }] }); S.run.relics.egide = 1; const seen = [];
  for (let k = 0; k < 3; k++) { S.hero.inv = 0; S.hero.hp = 1; S.hero.aegis = 0; S.run.revive = 0; S.room.rev = true; heroHurt(S, 50, S.hero.x + 1, S.hero.z); for (const e of S.ev) if (e.t === 'relay') seen.push(e.hero); S.ev.length = 0; }
  ok(seen.join() === 'nerea,pyrrha' && S.lost && S.run.relics.egide && S.run.mast === 2 && S.run.W === WEAPONS.chakram, 'la Relève passe de héros en héros : ' + seen.join(' → ') + (S.lost ? ', puis perdu' : ', pas perdu')); }
// Le Panthéon : 16 gardiens tous différents, la première salle est le premier, et le suivant vient après la salle du dieu
{ const S = newRun(8, { pantheon: true }), L = S.run.pan.list;
  ok(L.length === 16 && new Set(L).size === 16 && L.every(id => FOES[id]?.boss) && S.room.kind === 'boss' && S.room.waves[0][0][0] === L[0], 'le Panthéon : ' + L.length + ' gardiens, dont ' + L.filter(id => FOES[id].gen).length + ' nouveaux'); }
{ const S = newRun(9, { pantheon: true }), L = S.run.pan.list, kinds = []; let guard = 0;
  while (S.run.pan.i < 3 && guard++ < 20000 && !S.lost) { S.hero.hp = S.run.maxHp; S.hero.inv = 9;
    for (const F of S.foes) if (F.st !== 'spawn') F.hp = 0;
    if (S.run.choice) choose(S, 0); if (S.room.phase === 'doors' && S.room.doors.length) { S.room.exit = 0; kinds.push(S.room.doors[0].kind); nextRoom(S); } if (S.room.orb && S.room.phase === 'reward') { S.hero.x = S.room.orb.x; S.hero.z = S.room.orb.z; }
    step(S, { ...NOIN }); S.ev.length = 0; }
  ok(S.run.pan.i >= 3 && kinds.slice(0, 2).join() === 'fontaine,boss', 'le Panthéon enchaîne : ' + S.run.pan.i + ' gardiens, portes ' + kinds.slice(0, 4).join(',')); }
process.exitCode = fails ? 1 : 0;
