// La simulation d'une descente : quatre étages de salles, leurs gardiens, le héros et son arme, les ennemis, les projectiles,
// le bouclier lancé, les dangers au sol, les bénédictions des quatre dieux, la Ferveur. step(S, entrée) avance d'un pas.
// Elle ne dessine rien et ne joue aucun son : elle pousse des événements dans S.ev, que le dessin et le son lisent puis vident.
import { makeGods2 } from './gods2.js';
import { HZ, DT, clamp, lerp, len, angOf, angDiff, rnd } from './core.js';
import { HERO, CHARS, RELICS, WEAPONS, FOES, ELITES, AFFIXES, AFFIX_IDS, LAYOUTS, CALM_LAYOUT, BOSS_LAYOUT, GODS, BLESS, FLOORS, FLOOR_IDX, AWAKE, TABLETS, RELIC_POOL, SYNERGIES, floorOf, FERVEUR, UPGRADES, heroArmes, EPITHETS } from './data.js';

const R = Math.PI / 180;
const ev = (S, t, o = {}) => { o.t = t; o.f = S.f; S.ev.push(o); return o; };
const pick = (S, a) => a[Math.floor(rnd(S) * a.length)];
export const blv = (S, id) => S.run.bless[id] || 0;
const rel = (S, id) => !!S.run.relics[id];                                  // une relique portée                       // le niveau d'une bénédiction (0 : pas prise)
export const bval = (S, id) => { const l = blv(S, id); return l ? BLESS[id].v[l - 1] : 0; };
export const doorAngle = slot => Math.PI + (slot - 1) * 0.62;
export const FLOOR_TITAN = [1, 2, 3, 5, 8, 8, 12, 16];   // les éclats de titan d'un gardien vaincu, par profondeur
const GOD_IDS = Object.keys(GODS);
const NOSTAG = ['chain', 'burn'];          // ces dégâts ne font pas chanceler

// ---- la Ferveur : les contraintes du niveau n (la liste reprise en boucle)
// pick : la Ferveur à la carte, un niveau par condition (le sanctuaire) ; sans pick, les conditions s'ajoutent dans l'ordre
// les trois difficultés (les Moires du sanctuaire) : Histoire pour découvrir, Mythe pour ceux que Normal n'inquiète plus
export const MODES = { histoire: { dmg: 0.5, hp: 0.7, heal: 1.6, dust: 0.7 }, normal: { dmg: 1, hp: 1, heal: 1, dust: 1 }, mythe: { dmg: 1.35, hp: 1.3, heal: 0.7, dust: 1.5 } };
export function ferveurMods(n, pick) {
  const M = { hp: 0, dmg: 0, tele: 0, nombre: 0, soin: 0, elite: 0, boss: 0, vitesse: 0 };
  if (pick) FERVEUR.forEach((c, i) => { M[c.k] += c.v * (pick[i] || 0); });
  else for (let i = 0; i < n; i++) { const c = FERVEUR[i % FERVEUR.length]; M[c.k] += c.v; }
  M.tele = Math.min(0.45, M.tele); M.soin = Math.min(0.8, M.soin);
  return M;
}

// ---- Le Panthéon : trois gardiens par profondeur (I à IV), puis les quatre gardiens des fins, du plus faible au plus fort
const bossFloor = id => Math.max(0, FLOORS.findIndex(F => (F.bosses || [F.boss]).includes(id)));
function pantheonList(S) {
  const L = [];
  for (let d = 0; d < 4; d++) { const all = [...new Set(FLOORS.filter(F => F.depth === d).flatMap(F => F.bosses || [F.boss]))]; for (let k = 0; k < 3 && all.length; k++) L.push(all.splice(Math.floor(rnd(S) * all.length), 1)[0]); }
  for (const id of ['abysses', 'ciel', 'faille', 'sanctuaire']) { const F = FLOORS[FLOOR_IDX(id)]; L.push(F.boss || F.bosses[0]); }
  return L;
}
// La Relève : le héros tombé laisse la place au suivant, qui garde reliques et bénédictions mais prend sa vie, son arme et son pouvoir
// swap : le joueur change de héros (celui qui sort garde sa part de vie et attend son tour) ; sinon le héros est tombé
const heroC = (run, id) => { let C = CHARS[id]; for (const r in run.relics) if (RELICS[r].hero === id) C = { ...C, ...RELICS[r].hx(C) }; return C; };   // la fiche du héros avec ses reliques à lui
function relayNext(S, swap) {
  const run = S.run, H = S.hero, old = run.C, frac = H.hp / run.maxHp;
  if (swap) run.relay.push({ hero: run.hero, weapon: run.weapon, mast: run.mast, frac });
  const N = run.relay.shift(), C = heroC(run, N.hero);
  run.dmgMul = run.dmgMul / (old.dmg || 1) * (C.dmg || 1); run.takenMul = run.takenMul / old.taken * C.taken; run.dodgeMul = run.dodgeMul / old.dodgeCd * C.dodgeCd; run.elanMul = run.elanMul / old.elan * C.elan;
  run.maxHp = run.maxHp - old.hp + C.hp; run.hero = N.hero; run.C = C; run.weapon = N.weapon; run.W = WEAPONS[N.weapon]; run.mast = N.mast; run.relayN = (run.relayN || 0) + 1;
  Object.assign(H, { hp: Math.max(1, Math.round(run.maxHp * (N.frac ?? 1))), st: 'free', t: 0, k: 0, inv: swap ? 30 : 150, dch: C.dch, scd: 0, shield: true, rage: 0, veil: 0, dance: 0, orbit: 0 }); S.echoQ = [];
  run.swapCd = swap ? 240 : 60;
  for (const F of S.foes) if (F.hp > 0 && len(F.x - H.x, F.z - H.z) < (swap ? 3 : 4)) { F.st = 'stun'; F.t = 0; F.dur = swap ? 30 : 60; F.token = false; }
  ev(S, 'relay', { hero: N.hero, weapon: N.weapon, x: H.x, z: H.z, left: run.relay.length, swap: !!swap });
}
// ---- une nouvelle descente. meta : { up: { vigueur: 2, … }, weapon: 'glaive', hero: 'ilias', ferveur: 0, wins: 0, finals: { coeur: true } }
// wins : les victoires d'avant (la première ouvre les Abysses) ; finals : les boss finaux déjà vaincus (ils ouvrent les autres portes)
export function newRun(seed = 1, meta = {}) {
  const up = meta.up || {}, lv = k => up[k] || 0, fv = meta.ferveur || 0, hero = CHARS[meta.hero] ? meta.hero : 'ilias', C = CHARS[hero];
  const maxHp = C.hp + lv('vigueur') * 8, weapon = heroArmes(hero).includes(meta.weapon) ? meta.weapon : C.arme;   // chaque héros a ses propres armes
  // une descente sur trois commence par les Thermes (l'autre version du premier étage)
  const S = {
    f: 0, rng: seed | 0, seed, stop: 0, slow: 0, ev: [], nextId: 1, won: false, lost: false,
    run: { floor: meta.start ?? [0, 0, FLOOR_IDX('thermes'), FLOOR_IDX('agora'), FLOOR_IDX('vergers'), FLOOR_IDX('port')][(seed >>> 0) % 6], room: 0, bless: {}, slots: {}, relics: {}, weapon, W: WEAPONS[weapon], hero, C, ferveur: fv, F: ferveurMods(fv, meta.fvPick), mode: MODES[meta.mode] ? meta.mode : 'normal', wins: meta.wins || 0, finals: { ...(meta.finals || {}) },
      dmgMul: (1 + lv('tranchant') * 0.04) * (1 + (meta.eveil?.[weapon] || 0) * 0.06) * (C.dmg || 1), takenMul: (1 - lv('peau') * 0.03) * C.taken, dodgeMul: (1 - lv('agilite') * 0.08) * C.dodgeCd, elanMul: (1 + lv('elan') * 0.12) * C.elan,
      shieldCd: 1 - lv('bouclier') * 0.08, shieldDmg: 1 + lv('bouclier') * 0.1, healMul: 0.75 * (MODES[meta.mode]?.heal || 1) * (1 + lv('ambroisie') * 0.12) * (1 - ferveurMods(fv, meta.fvPick).soin),
      revive: lv('souffle') || meta.mode === 'histoire' ? 1 : 0, reviveHp: [0.35, 0.35, 0.5, 0.65][lv('souffle')], /* un seul second souffle : les niveaux 2 et 3 rendent plus de vie */ luck: lv('faveur'), rerolls: lv('relance'), dustMul: (1 + lv('prospecteur') * 0.12) * (1 + fv * 0.06) * (MODES[meta.mode]?.dust || 1),
      maxHp, beaten: meta.beaten || {}, tabs: [], tabKnown: meta.tablets || {}, tabFloor: {}, dust: 0, titan: 0, kills: 0, rooms: 0, choice: null, path: [], foeDmg: 1, foeHp: 1 },
    hero: { x: 0, z: 7, vx: 0, vz: 0, face: Math.PI, hp: maxHp, st: 'free', t: 0, k: 0, buf: 0, dx: 0, dz: 1, inv: 0, dcd: 0, dch: C.dch, rage: 0, pcd: 0, scd: 0,
      shield: true, hits: [], perfectDone: false, ax: 0, az: -1, sw: false, tf: 0, elanT: 0, elan: false, hitN: 0, dhit: [] },
    foes: [], projs: [], shield: null, haz: [], room: null,
    stats: { kills: 0, parries: 0, perfect: 0, hitsTaken: 0, dmgDealt: 0, byType: {}, bosses: [] },
  };
  if (lv('heritage')) { const ids = Object.keys(BLESS).filter(k => !BLESS[k].duo && !BLESS[k].leg), id = pick(S, ids); S.run.bless[id] = 1; if (BLESS[id].slot) S.run.slots[BLESS[id].slot] = id; }
  // 0.10 : La Relève (trois héros à la suite) et Le Panthéon (les gardiens l'un après l'autre)
  if (meta.relay?.length) S.run.relay = meta.relay.filter(r => CHARS[r.hero] && r.hero !== hero).slice(0, 2).map(r => ({ hero: r.hero, weapon: heroArmes(r.hero).includes(r.weapon) ? r.weapon : CHARS[r.hero].arme, mast: Math.max(0, Math.min(3, r.mast | 0)) }));
  if (meta.pantheon) { S.run.pan = { list: pantheonList(S), i: 0, clean: 0 }; S.run.floor = bossFloor(S.run.pan.list[0]); enterRoom(S, { kind: 'boss', reward: 'boss' }); }
  else enterRoom(S, { kind: 'combat', reward: pick(S, GOD_IDS) });
  if (C.relic) takeRelic(S, C.relic);
  S.run.mast = Math.max(0, Math.min(3, meta.mast | 0));   // la maîtrise de l'arme pour ce héros (0 à 3)
  return S;
}
export const dep = S => FLOORS[S.run.floor].depth ?? S.run.floor;   // la profondeur : les étages d'une même profondeur (deux routes) se valent
const syn = (S, id) => !!(S.run.relics[SYNERGIES[id].a] && S.run.relics[SYNERGIES[id].b]);
const has = (F, a) => F.aff === a || F.aff2 === a || FOES[F.type].trait === a;   // une variante ou le trait inné d'une créature
const gidx = S => Math.min(44, dep(S) * 9 + S.run.room);   // l'indice de la salle depuis le début de la descente

// ---- les salles
function genWaves(S, elite) {
  const run = S.run, g = gidx(S), F = run.F, fl = FLOORS[run.floor];
  const pool = fl.pool.filter(k => dep(S) > 0 || FOES[k].from <= run.room);
  const n = dep(S) === 0 && run.room < 2 ? 3 : 3 + (rnd(S) < 0.5 ? 1 : 0) + (g >= 10 && rnd(S) < 0.4 ? 1 : 0), W = [], eliteK = F.elite + 0.06 + (fl.final ? 0.2 : 0), affK = Math.min(0.7, (dep(S) === 0 && run.room < 2 ? 0 : 0.16 + dep(S) * 0.08 + run.room * 0.012) + run.ferveur * 0.01);
  for (let w = 0; w < n; w++) {
    let budget = Math.min(5 + g * 0.75, 15) + w * 1.0 + F.nombre * 2; const list = [];
    if (elite && w === n - 1) { const t = pick(S, pool.filter(k => FOES[k].cost < 5)); list.push([t, pick(S, Object.keys(ELITES))]); budget -= FOES[t].cost * 2; }
    let guard = 0;
    while (budget > 0.9 && list.length < 9 && guard++ < 24) {
      const big = list.filter(x => FOES[x[0]].cost >= 5).length;
      const ok = pool.filter(k => FOES[k].cost <= budget + 0.5 && !(FOES[k].cost >= 5 && big >= (g > 14 ? 2 : 1)));
      if (!ok.length) break;
      const t = pick(S, ok), af = rnd(S) < affK ? pick(S, fl.aff || AFFIX_IDS) : null;
      const champ = dep(S) > 0 && af && af !== 'double' && rnd(S) < 0.05 ? pick(S, AFFIX_IDS.filter(x => x !== af && x !== 'double')) : null;
      list.push([t, rnd(S) < eliteK ? pick(S, Object.keys(ELITES)) : null, af, champ ? { champ } : null]); budget -= FOES[t].cost * (af === 'geant' ? 1.8 : af ? 1.2 : 1);
    }
    W.push(list);
  }
  return W;
}
// entrer dans une salle : door = { kind, reward }
export function enterRoom(S, door) {
  if (S.pickups?.length) { S.pickups = S.pickups.filter(P => !P.kind.startsWith('coffre') && P.kind !== 'tablette'); for (const P of S.pickups) { P.x = S.hero.x; P.z = S.hero.z; P.t = 99; } stepPickups(S); }   // ce qui traîne au sol est ramassé en partant (les coffres restent)
  S.pickups = [];
  const run = S.run, boss = door.kind === 'boss', g = gidx(S);
  const calm = CALM.includes(door.kind), L = boss ? BOSS_LAYOUT : calm ? CALM_LAYOUT : LAYOUTS[Math.floor(rnd(S) * LAYOUTS.length)];
  // 0.10 : le temple était bien trop facile ; plus de dégâts et de vie dès le début, et ça monte plus vite avec la profondeur
  const MD = MODES[run.mode] || MODES.normal;
  run.foeDmg = (1.4 + g * 0.05) * (1 + run.F.dmg) * MD.dmg; run.foeHp = (1.3 + g * 0.075) * (1 + run.F.hp) * (run.C.foeHp || 1) * MD.hp;
  S.room = { kind: door.kind, reward: door.reward, layout: { r: L.r, pillars: L.pillars.map(p => p.slice()), pits: (L.pits || []).map(p => p.slice()), pools: (L.pools || []).map(p => p.slice()), vents: (L.vents || []).map(p => p.slice()) }, waves: [], wave: -1, waveT: 70,
    phase: calm ? 'reward' : 'fight', doors: [], exit: -1, orb: null, floor: run.floor, hits0: S.stats.hitsTaken, holy: door.holy ? door.reward : null };
  if (S.room.holy === 'thalassa') S.room.layout.pools.push([-5, -2, 2.2], [5, -2, 2.2], [0, -6.5, 2]);   // la salle de la Marée est inondée
  if (S.room.holy) ev(S, 'holy', { god: S.room.holy });
  if (door.kind === 'combat' || door.kind === 'elite') S.room.waves = genWaves(S, door.kind === 'elite');
  if (rel(S, 'oeuf_leda')) S.hero.aegis = Math.max(S.hero.aegis || 0, 1);
  if (rel(S, 'voile_nyx') && S.room.waves) S.hero.inv = Math.max(S.hero.inv, 120);
  if ((door.kind === 'combat' || door.kind === 'elite') && !run.tabFloor[run.floor] && run.tabs.length < TABLETS.length && rnd(S) < 0.3) {   // une tablette cachée contre un mur
    run.tabFloor[run.floor] = 1; let x = 0, z = 0;
    for (let k = 0; k < 8; k++) { const a = rnd(S) * Math.PI * 2, r = L.r - 1.5; x = Math.sin(a) * r; z = Math.cos(a) * r; if (!inPillar(S, x, z, 0.8) && z < 4) break; }
    S.pickups.push({ id: S.nextId++, kind: 'tablette', x, z, t: 0 });
  }
  if (door.kind === 'mini') { const fl = FLOORS[run.floor], big = fl.pool.filter(k => FOES[k].cost >= 3 && !FOES[k].still), t = pick(S, big.length ? big : fl.pool), e = pick(S, fl.pool.filter(k => FOES[k].cost < 3)); S.room.waves = [[[t, null, null, { mini: EPITHETS[Math.floor(rnd(S) * EPITHETS.length)] }], [e, null, null], [e, null, null]]]; }
  if (door.kind === 'defi' || door.kind === 'maudite') { S.room.waves = genWaves(S, true); S.room.waves.push(...genWaves(S, true).slice(-1)); }   // le défi et la salle maudite : une vague d'élites de plus
  if (boss) { const fl = FLOORS[run.floor], id = run.pan ? run.pan.list[run.pan.i] : fl.bosses ? pick(S, fl.bosses) : fl.boss;
    S.room.gold = !FOES[id].final && (run.goldTest || (Math.imul(S.seed + run.floor * 977 + run.room * 131 + (run.pan?.i || 0) * 7919, 2654435761) >>> 0) % 20 === 0);   // un gardien doré : rare, plus dur, une phase de plus ; sans tirer au sort, pour ne pas changer les descentes
    S.room.waves = [[[id, null, null, S.room.gold ? { gold: true } : null]]]; }
  if (calm) S.room.orb = { x: 0, z: -1, kind: door.kind };
  S.foes = []; S.projs = []; S.haz = []; S.shield = null;
  const H = S.hero; H.aegis = (run.relics.egide ? 1 : 0) + (run.relics.bouclier_divin ? 2 : 0); H.x = 0; H.z = L.r - 2.2; H.vx = H.vz = 0; H.face = Math.PI; H.st = 'free'; H.t = 0; H.shield = true; H.inv = 40; H.buf = 0;
  if (door.kind === 'maudite') H.hp = Math.max(1, H.hp - 10);
  S.room.cor = 0; S.room.frenzy = 0; S.echo = [];
  if (rel(S, 'tyche') && !calm) { S.room.tyche = Math.floor(rnd(S) * 3); if (S.room.tyche === 2) heal(S, 15); ev(S, 'tyche', { n: S.room.tyche }); }   // la malédiction : entrer coûte de la vie
  ev(S, 'room', { kind: door.kind, n: run.room + 1, floor: run.floor });
}
// les portes de sortie, une fois la salle vidée et la récompense prise
function makeDoors(S) {
  const run = S.run, next = run.room + 1, r = S.room.layout.r, FL = floorOf(run.floor);
  let opts;
  if (run.after && (S.room.kind === 'diable' || S.room.kind === 'ange')) { opts = run.after; run.after = null; }   // après le pacte ou l'autel : les portes de l'étage suivant
  else if (run.pan) { const a = pick(S, GOD_IDS), b = pick(S, GOD_IDS.filter(g => g !== a)); opts = S.room.kind === 'boss' ? [{ kind: 'fontaine', reward: a }, { kind: 'fontaine', reward: b }] : [{ kind: 'boss', reward: 'boss', to: bossFloor(run.pan.list[run.pan.i]) }]; }
  else if (S.room.kind === 'boss') opts = bossDoors(S);
  else if (next > FL.rooms) opts = [{ kind: 'boss', reward: 'boss' }];
  else if (FL.fountainAt.includes(next)) opts = [{ kind: 'fontaine', reward: 'fontaine' }, { kind: 'combat', reward: pick(S, GOD_IDS) }];
  else {
    const kinds = [...GOD_IDS, 'vie', 'vitalite', 'affutage', 'poussiere', 'relique'], w = [...GOD_IDS.map(() => 8.8 / GOD_IDS.length), 1.2, 1, 1, 1.2, run.room >= 2 ? 0.35 : 0];
    const n = rel(S, 'ariane') || rnd(S) < 0.4 ? 3 : 2; opts = [];
    while (opts.length < n) {
      let t = rnd(S) * w.reduce((a, b) => a + b, 0); const k = kinds.find((_, i) => (t -= w[i]) < 0) || 'vie';
      if (opts.some(o => o.reward === k)) continue;
      opts.push({ kind: FL.eliteAt.includes(next) ? 'elite' : next === Math.ceil(FL.rooms / 2) && !opts.some(o => o.kind === 'mini') ? 'mini' : 'combat', reward: next === Math.ceil(FL.rooms / 2) && !opts.some(o => o.kind === 'mini') ? 'relique' : k });
    }
    // les salles spéciales, comme des portes de plus : boutique, défi, salle maudite ; un passage secret après une salle finie sans être touché
    if (run.room >= 1 && rnd(S) < 0.22) { let t = rnd(S); const w = SPECIAL_W.filter(([k]) => k !== 'boutique' || run.dust >= 40), sum = w.reduce((a, b) => a + b[1], 0); t *= sum; const k = (w.find(([, x]) => (t -= x) < 0) || w[0])[0]; opts[opts.length - 1] = { kind: k, reward: k }; }
    // une salle consacrée : le dieu de la porte change la salle ; tirée par hachage pour ne pas changer les descentes
    if (run.room >= 1) opts.forEach((o, i) => { if (o.kind === 'combat' && GODS[o.reward] && (Math.imul(S.seed + run.floor * 977 + next * 131 + i * 31, 2654435761) >>> 0) % 7 === 0) o.holy = true; });
    if (S.stats.hitsTaken === S.room.hits0 && S.room.kind !== 'fontaine' && rnd(S) < 0.3) { if (opts.length < 3) opts.push({ kind: 'secrete', reward: 'secrete' }); else opts[0] = { kind: 'secrete', reward: 'secrete' }; }
  }
  const slots = opts.length === 1 ? [1] : opts.length === 2 ? [0, 2] : [0, 1, 2];
  S.room.doors = opts.map((o, i) => { const a = doorAngle(slots[i]); return { ...o, slot: slots[i], x: Math.sin(a) * (r - 0.6), z: Math.cos(a) * (r - 0.6) }; });
  ev(S, 'doors', { n: opts.length });
}

// après un gardien : l'étage suivant ; après l'Archonte et les boss finaux, remonter (la victoire) ou descendre plus loin
const CALM = ['fontaine', 'boutique', 'diable', 'ange', 'secrete'], SPECIAL_W = [['boutique', 0.45], ['defi', 0.3], ['maudite', 0.25]];
const ALT = ['thermes', 'forge', 'labyrinthe', 'bibliotheque'], ALT2 = ['agora', 'laurion', 'arene', 'necropole'], ALT3 = ['vergers', 'observatoire', 'ecuries', 'olympe'], ALT4 = ['port', 'carrieres', 'lemnos', 'styx'];
function bossDoors(S) {
  const run = S.run, f = dep(S);
  if (f < 3) {
    // trois versions de l'étage suivant ; deux sont proposées, au hasard (les chemins changent d'une descente à l'autre)
    const a = pick(S, GOD_IDS), b = pick(S, GOD_IDS.filter(g => g !== a)), V = [f + 1, FLOOR_IDX(ALT[f + 1]), FLOOR_IDX(ALT2[f + 1]), FLOOR_IDX(ALT3[f + 1]), FLOOR_IDX(ALT4[f + 1])], i0 = Math.floor(rnd(S) * 5), W = [V[i0], V[(i0 + 1 + Math.floor(rnd(S) * 4)) % 5]];   // cinq versions de l'étage suivant, deux proposées
    const L = [{ kind: 'floor', to: W[0], reward: a }, { kind: 'floor', to: W[1], reward: b }];
    if (rnd(S) < 0.55) { const k = !run.devil && rnd(S) < (run.C.angel ? 0.8 : 0.4) ? 'ange' : 'diable'; run.after = L.slice(); return [L[0], { kind: k, reward: k }, L[1]]; }   // le diable ou l'ange, comme dans les vieux temples : l'ange ne vient qu'à qui n'a pas signé
    return L;
  }   // deux routes : l'étage connu ou son autre version
  const L = [{ kind: 'ascend', reward: 'ascend' }];
  if (f === 3) { L.push({ kind: 'floor', to: 4, reward: 'abysses' }); if (run.finals.coeur) L.push({ kind: 'floor', to: 5, reward: 'ciel' }); }
  else if (f < 6 && run.finals.coeur && run.finals.astre) L.push({ kind: 'floor', to: 6, reward: 'faille' });
  else if (f === 6 && run.tabs.length >= 3) L.push({ kind: 'floor', to: FLOOR_IDX('sanctuaire'), reward: 'sanctuaire' });
  return L;
}

// ---- les bénédictions : 3 au choix d'un dieu ; une commande n'en porte qu'une (une nouvelle remplace l'ancienne)
function offer(S, god) {
  const run = S.run, mine = g => Object.keys(run.bless).filter(id => BLESS[id].god === g && !BLESS[id].duo).length;
  const all = Object.keys(BLESS).filter(id => BLESS[id].god === god && !BLESS[id].duo && !BLESS[id].meta && blv(S, id) < 4 && (!BLESS[id].leg || mine(god) >= 2));
  const opts = [];
  while (opts.length < 3 && all.length) {
    const id = all.splice(Math.floor(rnd(S) * all.length), 1)[0];
    const r = rnd(S), lvl = r < 0.07 * (1 + run.luck * 0.5) ? 3 : r < 0.32 * (1 + run.luck * 0.3) ? 2 : 1;   // la Faveur des dieux rend les rares plus fréquentes
    const have = blv(S, id), to = Math.min(4, have ? have + 1 : S.room.holy === god ? Math.max(2, lvl) : lvl);   // une salle consacrée : au moins rare
    opts.push({ id, lvl: to, up: !!have, replaces: !have && BLESS[id].slot ? run.slots[BLESS[id].slot] || null : null });
  }
  const duos = Object.keys(BLESS).filter(id => BLESS[id].duo?.includes(god) && !run.bless[id] && BLESS[id].duo.every(g => mine(g) > 0));
  if (duos.length && rnd(S) < 0.4) opts.push({ id: pick(S, duos), lvl: 1, duo: true });
  else { const meta = Object.keys(BLESS).find(id => BLESS[id].meta && BLESS[id].god === god); if (meta && mine(god) >= 3 && !Object.keys(run.bless).some(id => BLESS[id].meta) && rnd(S) < 0.35) opts.push({ id: meta, lvl: 4, meta: true }); }
  run.choice = { god, opts }; ev(S, 'choice', { god });
}
function offerRelic(S, pool = 'normal', n = 2, skip = false) {
  const price = id => Math.round(RELICS[id].cost * (rel(S, 'obole') ? 0.75 : 1));
  const all = Object.keys(RELICS).filter(id => !S.run.relics[id] && RELIC_POOL(id) === pool && (!RELICS[id].hero || RELICS[id].hero === S.run.hero) && (pool !== 'boutique' || price(id) <= S.run.dust)), opts = [];
  const mine = all.filter(id => RELICS[id].hero); if (mine.length && pool === 'normal' && (S.f + S.run.room * 7) % 3 === 0) { const id = mine[S.run.room % mine.length]; all.splice(all.indexOf(id), 1); opts.push({ relic: id }); }   // une relique du héros revient souvent (une fois sur trois)
  if (rel(S, 'pomme')) n++;
  if (rel(S, 'eris')) n += 2;
  while (opts.length < n && all.length) opts.push({ relic: all.splice(Math.floor(rnd(S) * all.length), 1)[0] });
  if (skip) opts.push({ skip: true });
  if (!opts.length) { S.room.phase = 'doors'; makeDoors(S); return; }
  S.run.choice = { god: 'relique', relic: true, pool, opts }; ev(S, 'choice', { god: 'relique', pool });
}
export const takeRelicForTest = (S, id) => takeRelic(S, id), heroHitForTest = (...a) => heroHit(...a);   // pour tools/simtest.mjs
function takeRelic(S, id) {
  const run = S.run, H = S.hero; run.relics[id] = 1;
  if (id === 'coupe') { run.maxHp += 30; H.hp = run.maxHp; }
  if (id === 'couronne') { run.dmgMul *= 1.35; run.maxHp = Math.round(run.maxHp * 0.75); H.hp = Math.min(H.hp, run.maxHp); }
  if (id === 'bourse') run.dustMul *= 1.4;
  if (id === 'des') run.rerolls += 2;
  if (id === 'midas') run.dustMul *= 1.25;
  if (id === 'orphee') run.revive = (run.revive || 0) + 1;
  if (id === 'ares') { run.dmgMul *= 1.5; run.takenMul *= 1.3; }
  if (id === 'plume') run.dodgeMul *= 0.85;
  if (id === 'laurier_apollon') { run.maxHp += 10; H.hp += 10; run.rerolls++; }
  if (id === 'bracelet_thetis') run.healMul *= 1.3;
  if (id === 'talon_achille') { run.dmgMul *= 1.7; run.maxHp = Math.round(run.maxHp * 0.6); H.hp = Math.min(H.hp, run.maxHp); }
  if (id === 'coupe_ivresse') run.dmgMul *= 1.2;
  if (id === 'miroir_brise') { run.dmgMul *= 1.5; run.healMul *= 0.5; }
  if (id === 'fardeau_atlas') { run.maxHp += 60; H.hp += 60; }
  const P = RELICS[id];
  if (P.hero === run.hero) run.C = heroC(run, run.hero);
  if (P.mod) { const M = P.mod;   // les reliques de la 0.10 : un effet passif décrit par des nombres
    if (M.hp) { run.maxHp = Math.max(20, run.maxHp + M.hp); H.hp = Math.max(1, Math.min(run.maxHp, H.hp + Math.max(0, M.hp))); }
    if (M.dmg) run.dmgMul *= 1 + M.dmg / 100; if (M.taken) run.takenMul *= 1 + M.taken / 100; if (M.dust) run.dustMul *= 1 + M.dust / 100;
    if (M.heal) run.healMul *= 1 + M.heal / 100; if (M.dodge) run.dodgeMul *= 1 - M.dodge / 100; if (M.revive) run.revive = (run.revive || 0) + M.revive; if (M.rerolls) run.rerolls += M.rerolls; }
  for (const k in SYNERGIES) if ((SYNERGIES[k].a === id || SYNERGIES[k].b === id) && syn(S, k)) { ev(S, 'synergy', { id: k }); if (k === 'guerre') run.takenMul /= 1.3; }
  if (P.pool === 'diable') { run.maxHp = Math.max(20, run.maxHp - Math.round(P.cost * (run.C.devilCost || 1))); H.hp = Math.min(H.hp, run.maxHp); run.devil = true; }   // le prix du diable : de la vie maximum
  if (P.pool === 'boutique') run.dust = Math.max(0, run.dust - Math.round(P.cost * (rel(S, 'obole') ? 0.75 : 1)));
  if (id === 'bracelet') run.dodgeMul *= 0.75;
  if (id === 'toison') { run.maxHp += 20; H.hp += 20; }
  if (id === 'obole') run.dust += 40;
  if (id === 'pacte') run.dmgMul *= 1.6;
  if (id === 'faux') run.dmgMul *= 1.2;
  if (id === 'couronne_hades') run.dmgMul *= 1.25;
  if (id === 'sang_hydre') run.dmgMul *= 1.15;
  if (id === 'trone') { run.dustMul *= 2; run.dmgMul *= 1.4; run.foeHpMul = (run.foeHpMul || 1) * 1.25; }
  if (id === 'sceau') { run.maxHp += 20; H.hp += 20; run.revive = (run.revive || 0) + 1; }
  if (id === 'manteau') run.takenMul *= 0.75;
  if (P.actif) { if (run.active && run.active !== id) delete run.relics[run.active]; run.active = id; run.charge = P.actif; }
  if (id === 'bandeau') run.dmgMul *= 1.6;
  if (id === 'tantale') run.dodgeMul *= 0.75;
  if (id === 'verre') { run.dmgMul *= 1.8; run.takenMul *= 2; }
  if (id === 'eris') run.foeHpMul = (run.foeHpMul || 1) * 1.3;
  if (id === 'avarice') { run.dustMul *= 2.5; run.healMul *= 0.5; }
  if (id === 'linceul') { run.revive = (run.revive || 0) + 1; run.maxHp = Math.max(20, run.maxHp - 30); H.hp = Math.min(H.hp, run.maxHp); }
  if (id === 'glaive_ange') run.dmgMul *= 1.3;
  if (id === 'benediction') for (const b in run.bless) run.bless[b] = Math.min(4, run.bless[b] + 1);
  if (id === 'balance') { run.dmgMul *= 1.15; run.takenMul *= 0.85; }
  if (id === 'lampe') { run.maxHp += 10; H.hp += 10; run.rerolls += 2; }
  if (id === 'amphore') { run.maxHp += 10; H.hp = run.maxHp; }
  if (id === 'cresus') run.dustMul *= 2;
  if (id === 'ancre') run.takenMul *= 0.9;
  if (id === 'egide' || id === 'bouclier_divin') H.aegis += id === 'egide' ? 1 : 2;
  if (id === 'etoile') run.shieldDmg *= 1.6;
}
export function reroll(S) { const C = S.run.choice; if (!C || C.relic || S.run.rerolls <= 0) return false; S.run.rerolls--; offer(S, C.god); S.ev.pop(); return true; }
// le joueur choisit (l'interface appelle cette fonction ; la partie reste figée tant que rien n'est choisi)
export function choose(S, i) {
  const run = S.run, C = run.choice; if (!C) return;
  const o = C.opts[i]; if (!o) return;
  if (o.skip) { run.choice = null; S.room.phase = 'doors'; makeDoors(S); ev(S, 'chosen', { skip: true }); return; }
  if (C.relic) { takeRelic(S, o.relic); run.choice = null; S.room.phase = 'doors'; makeDoors(S); ev(S, 'chosen', { relic: o.relic }); return; }
  const B = BLESS[o.id];
  if (o.replaces) delete run.bless[o.replaces];
  if (o.id === 'aur_feu') { const add = B.v[o.lvl - 1] - (run.bless.aur_feu ? B.v[run.bless.aur_feu - 1] : 0); run.maxHp += add; S.hero.hp += add; }
  run.bless[o.id] = o.lvl; if (B.slot) run.slots[B.slot] = o.id;
  run.choice = null; S.room.phase = 'doors'; makeDoors(S); ev(S, 'chosen', { id: o.id, lvl: o.lvl });
}
const heal = (S, n) => { const H = S.hero; if (bval(S, 'hai_meta')) return; H.hp = Math.min(S.run.maxHp, H.hp + Math.round(n * S.run.healMul)); };
function takeReward(S) {
  const run = S.run, k = S.room.reward;
  if (GODS[k]) { offer(S, k); return; }
  if (k === 'boutique') { offerRelic(S, 'boutique', 3, true); return; }
  if (k === 'diable' || k === 'ange') { offerRelic(S, k, 2, true); return; }
  if (k === 'secrete') { run.dust += Math.round(60 * run.dustMul); offerRelic(S, 'normal', 3); return; }
  if (k === 'defi' || k === 'maudite') { run.dust += Math.round(30 * run.dustMul); offerRelic(S, k === 'maudite' && Object.keys(RELICS).some(id => RELIC_POOL(id) === 'maudit' && !run.relics[id]) ? 'maudit' : 'normal', k === 'maudite' ? 3 : 2, k === 'maudite'); return; }
  if (k === 'vie') heal(S, 35);
  if (k === 'vitalite') { run.maxHp += 20; S.hero.hp += 20; }
  if (k === 'affutage') run.dmgMul += 0.12;
  if (k === 'poussiere') run.dust += Math.round((20 + Math.floor(rnd(S) * 12) + gidx(S) * 2) * run.dustMul);
  if (k === 'fontaine') heal(S, run.maxHp * 0.4);
  if (k === 'titan') { run.titan += FLOOR_TITAN[dep(S)] + Math.floor(run.ferveur / 5); heal(S, run.maxHp * 0.5); }
  ev(S, 'reward', { kind: k });
  if (k === 'titan' || k === 'relique') { offerRelic(S); return; }   // après un gardien (et derrière une porte de relique) : une relique au choix
  S.room.phase = 'doors'; makeDoors(S);
}

// ---- le héros prend un coup (ou l'évite, ou le pare). Renvoie ce qui s'est passé
function heroHit(S, dmg, fx, fz, src, aff) {
  const H = S.hero;
  if (H.st === 'dead' || S.room.phase !== 'fight' && !src) return 'none';
  if (H.st === 'dodge' && H.t >= HERO.dodge.inv0 && H.t <= HERO.dodge.inv1) {
    if (!H.perfectDone && H.t <= HERO.dodge.perfect * (rel(S, 'sablier') ? 2 : 1)) { H.perfectDone = true; S.slow = 48; S.stats.perfect++; ev(S, 'perfect', { x: H.x, z: H.z }); if (bval(S, 'keo_souffle')) heal(S, bval(S, 'keo_souffle')); if (rel(S, 'plume_nike')) H.nikeT = S.f + 180; if (rel(S, 'cape_hades')) H.inv = Math.max(H.inv, 60);
      if (rel(S, 'etoiles')) for (let k = 0, n = syn(S, 'filante') ? 16 : 8; k < n; k++) heroProj(S, k * Math.PI * 2 / n, 20, 12 * S.run.dmgMul, 'dague', 1, 'rel');
      if (rel(S, 'gorgone')) { for (const F of S.foes) if (F.hp > 0 && !FOES[F.type].boss && len(F.x - H.x, F.z - H.z) < 4.5) freeze(S, F, 120); ev(S, 'gorgon', { x: H.x, z: H.z }); }
      if (S.run.C.rythme) { H.rage = S.run.C.rythme.t; ev(S, 'rage', { x: H.x, z: H.z }); }
      if (S.run.C.perfectHeal) heal(S, S.run.C.perfectHeal); if (S.run.C.perfectSpc) H.scd = 0; }   // Néréa : le Rythme
    return 'dodge';
  }
  if (H.st === 'parry' && H.t < HERO.parry.win + bval(S, 'keo_parade') + S.run.C.parryWin + (rel(S, 'chouette') ? 5 : 0)) {
    S.stats.parries++; S.stop = Math.max(S.stop, 9);
    ev(S, 'parry', { x: H.x + Math.sin(H.face) * 0.6, z: H.z + Math.cos(H.face) * 0.6, src: src?.id || 0 });
    H.pcd = 0; H.st = 'free'; H.t = 0;   // une parade réussie se relance tout de suite
    if (src && src.hp > 0) {
      const b = bval(S, 'ily_parade'); if (b) bolt(S, src.x, src.z, 0.8, b, true);
      const fr = bval(S, 'mor_parade'); if (fr) freeze(S, src, Math.round(fr * HZ));
      if (S.run.C.riposte && src.hp > 0) foeHit(S, src, S.run.C.riposte, src.x - H.x || 0.01, src.z - H.z, 5, 3, true, 'riposte');   // Thoros
      if (S.run.C.riposteStun && src.hp > 0 && !FOES[src.type].boss) { src.st = 'stun'; src.t = 0; src.dur = S.run.C.riposteStun; src.token = false; }
    }
    G2.parry(S, src);
    const n = bval(S, 'aur_parade'); if (n) nova(S, H.x, H.z, 3.2, n);
    if (S.run.C.parryHeal) heal(S, S.run.C.parryHeal); if (S.run.C.parryNova) nova(S, H.x, H.z, 2.8, S.run.C.parryNova * S.run.dmgMul);
    if (rel(S, 'lyre_apollon')) heal(S, 3);
    const mi = bval(S, 'mor_miroir'); if (mi) { H.aegis = Math.min(mi, (H.aegis || 0) + 1); ev(S, 'icearmor', { x: H.x, z: H.z }); }
    const cf = bval(S, 'aur_contrefeu'), cv = bval(S, 'keo_contrevent');
    if (cf || cv) for (const F of S.foes) if (F.hp > 0 && F.st !== 'spawn' && len(F.x - H.x, F.z - H.z) < 4 + FOES[F.type].r) {
      if (cf) burn(S, F, cf);
      if (cv) { const dx = F.x - H.x, dz = F.z - H.z, d = len(dx, dz) || 1; F.vx = dx / d * 10; F.vz = dz / d * 10; if (!FOES[F.type].boss && !F.mini) { F.st = 'stun'; F.t = 0; F.dur = Math.round(cv * HZ); F.token = false; } }
    }
    if (cv) ev(S, 'gust', { x: H.x, z: H.z, r: 4 });
    return 'parry';
  }
  if (H.inv > 0) return 'inv';
  if (rel(S, 'peau_nemee') && S.room.phase === 'fight' && !S.room.lion) { S.room.lion = true; H.inv = 30; ev(S, 'evade', { x: H.x, z: H.z }); return 'inv'; }
  const lg = bval(S, 'keo_legerete'); if (lg && rnd(S) * 100 < lg) { H.inv = 20; ev(S, 'evade', { x: H.x, z: H.z }); return 'inv'; }
  if (S.room.phase === 'fight' || src) { const g = G2.hurt(S, dmg, src); if (g === 0) { H.inv = 30; return 'block'; } dmg = g; }
  if (H.aegis > 0 && S.room.phase === 'fight') { H.aegis--; H.inv = 30; ev(S, 'aegis', { x: H.x, z: H.z }); if (syn(S, 'egide_doree')) nova(S, H.x, H.z, 3, 20 * S.run.dmgMul); return 'block'; }   // l'Égide
  let blocked = false;
  if (H.st === 'parry') { dmg *= rel(S, 'bouclier_ajax') ? 0 : 0.5; blocked = true; }
  const af = src ? (src.aff === 'glace' || src.aff === 'venin' ? src.aff : FOES[src.type].trait) : aff;
  dmg = Math.max(1, Math.round(dmg * S.run.foeDmg * S.run.takenMul * (1 - bval(S, 'mor_peau') / 100) * (S.f < (H.staticT || 0) ? 1 - bval(S, 'ily_statique') / 100 : 1) * (src?.aff === 'geant' ? 1.3 : 1)));
  if (af === 'glace') { H.slowT = 100; ev(S, 'chilled', { x: H.x, z: H.z }); } else if (af === 'venin') { H.poisonT = 120; ev(S, 'poisoned', { x: H.x, z: H.z }); }
  if (blocked && dmg === 0) { H.inv = 20; ev(S, 'block', { x: H.x, z: H.z, dmg: 0, dx: 0, dz: 0 }); return 'block'; }
  S.lastHurtF = S.f; if (rel(S, 'boite_pandore') && rnd(S) < 0.25) gust(S, H.x, H.z, 3.5, 20 * S.run.dmgMul);
  H.hp = Math.max(0, H.hp - dmg); S.stats.hitsTaken++;
  if (H.hp > 0 && H.hp < S.run.maxHp * 0.1 && rel(S, 'rameau_dor') && S.run.rameauF !== S.run.floor) { S.run.rameauF = S.run.floor; heal(S, 30); } if (S.combo >= 10) ev(S, 'combobreak', { n: S.combo }); S.combo = 0; S.stats.lastHit = src?.type || null;
  if (src && src.hp > 0 && rel(S, 'epines')) foeHit(S, src, 8, src.x - H.x || 0.01, src.z - H.z, 2, 0, false, 'riposte');
  if (rel(S, 'coeur_noir')) for (const F of S.foes) if (F.hp > 0 && F.st !== 'spawn') foeHit(S, F, 18, F.x - H.x || 0.01, F.z - H.z, 2, 0, false, 'chain');
  if (rel(S, 'clepsydre') && H.hp > 0 && H.hp < S.run.maxHp * 0.3 && S.room.clep !== true) { S.room.clep = true; S.slow = 90; heal(S, 20); ev(S, 'clepsydre', { x: H.x, z: H.z }); }
  const dx = H.x - fx, dz = H.z - fz, d = len(dx, dz) || 1;
  const kbk = rel(S, 'ancre') ? 0 : 1; H.vx = dx / d * (blocked ? 4 : 8) * kbk; H.vz = dz / d * (blocked ? 4 : 8) * kbk;
  H.inv = blocked ? 20 : HERO.hurtInv; S.stop = Math.max(S.stop, blocked ? 3 : 7);
  ev(S, blocked ? 'block' : 'hurt', { x: H.x, z: H.z, dmg, dx: dx / d, dz: dz / d });
  const ca = bval(S, 'mor_carapace'); if (ca && H.hp > 0 && H.hp < S.run.maxHp * 0.3 && !S.room.cara) { S.room.cara = true; H.inv = Math.round(ca * HZ); ev(S, 'carapace', { x: H.x, z: H.z }); }
  if (H.hp <= 0 && G2.death(S)) return 'hit';
  if (H.hp <= 0 && S.run.C.revenue && (S.room.rev || 0) < (S.run.C.revenue2 ? 2 : 1) && S.room.rev !== true) { S.room.rev = (S.room.rev || 0) + 1; H.hp = 1; H.inv = 90; ev(S, 'revive', { x: H.x, z: H.z }); }   // Eurydice : une fois par salle
  if (H.hp <= 0 && bval(S, 'aur_phenix') && !S.run.phenixUsed) { S.run.phenixUsed = true; H.hp = Math.round(S.run.maxHp * bval(S, 'aur_phenix') / 100); H.inv = 120; nova(S, H.x, H.z, 3.5, 30); ev(S, 'revive', { x: H.x, z: H.z }); return 'hit'; }
  if (H.hp <= 0) {
    if (S.run.revive > 0) { S.run.revive--; H.hp = Math.round(S.run.maxHp * (syn(S, 'phenix') ? 1 : S.run.reviveHp || 0.35)); if (syn(S, 'phenix')) nova(S, H.x, H.z, 4, 40 * S.run.dmgMul); H.inv = 120; H.st = 'free'; ev(S, 'revive', { x: H.x, z: H.z }); return 'hit'; }
    if (S.run.relay?.length) { relayNext(S); return 'hit'; }
    H.st = 'dead'; H.t = 0; S.lost = true; ev(S, 'death', { x: H.x, z: H.z });
  } else if (!blocked) { H.st = 'hurt'; H.t = 0; }
  return blocked ? 'block' : 'hit';
}

// ---- les états des ennemis : le givre (5 : gelé), la foudre, le feu, le vent
function chill(S, F, n) {
  if (F.hp <= 0 || FOES[F.type].boss && F.frozen > 0) return;
  if (G2.chilled(S, F)) return;
  F.chill = Math.min(5, (F.chill || 0) + n); F.chillT = 240;
  if (F.chill >= 5) freeze(S, F, FOES[F.type].boss ? 70 : 120);
}
function freeze(S, F, frames) {
  if (F.hp <= 0) return;
  F.frozen = Math.round(frames * (1 + bval(S, 'mor_hiver') / 100) * G2.freezeK(S)); F.chill = 0; F.token = false; if (F.st === 'tele' || F.st === 'act') { F.st = 'move'; F.t = 0; }
  ev(S, 'freeze', { id: F.id, x: F.x, z: F.z });
}
const burn = (S, F, dps) => { if (F.hp <= 0) return; if (!(F.burn > 0)) ev(S, 'ignite', { id: F.id }); F.burn = Math.round(180 * (1 + bval(S, 'aur_combustion') / 100)); F.burnD = Math.max(F.burnD || 0, dps); G2.burned(S, F); };
function bolt(S, x, z, r, dmg, strike, again) {
  ev(S, 'bolt', { x, z, r, strike: !!strike });
  const cd = bval(S, 'ily_conducteur'), fg = bval(S, 'duo_givre_foudre'), pl = bval(S, 'duo_plasma');
  for (const F of S.foes) if (F.hp > 0 && F.st !== 'spawn' && len(F.x - x, F.z - z) < r + FOES[F.type].r) {
    foeHit(S, F, dmg, F.x - x || 0.01, F.z - z, 1.5, 1, false, 'bolt');
    if (cd) F.shockUntil = S.f + 180; if (fg) chill(S, F, fg); if (pl) burn(S, F, pl); G2.bolted(S, F, dmg);
  }
  if (!again) G2.boltAgain(S, x, z, r, dmg, strike);
  const j = bval(S, 'ily_jugement'); if (j && !again && rnd(S) * 100 < j) bolt(S, x, z, r, dmg, strike, true);
}
function nova(S, x, z, r, dmg) {
  ev(S, 'nova', { x, z, r });
  for (const F of S.foes) if (F.hp > 0 && F.st !== 'spawn' && len(F.x - x, F.z - z) < r + FOES[F.type].r) { foeHit(S, F, dmg, F.x - x || 0.01, F.z - z, 5, 1, false, 'fire'); burn(S, F, 6); }
}
function gust(S, x, z, r, dmg) {
  ev(S, 'gust', { x, z, r });
  const ci = bval(S, 'duo_ciel'), bz = bval(S, 'duo_blizzard'), tn = bval(S, 'duo_tornade');
  for (const F of S.foes) if (F.hp > 0 && F.st !== 'spawn' && len(F.x - x, F.z - z) < r + FOES[F.type].r) {
    foeHit(S, F, dmg, F.x - x || 0.01, F.z - z, 12, 1, true, 'gust');
    if (ci && F.hp > 0) { ev(S, 'arc', { x1: x, z1: z, x2: F.x, z2: F.z }); foeHit(S, F, ci, 0.01, 0, 0, 0, false, 'chain'); }
    if (bz) chill(S, F, bz); if (tn) burn(S, F, tn); G2.gusted(S, F, x, z);
  }
  G2.gust(S, x, z);
}

// ---- un ennemi prend un coup. by : 'glaive' | 'shield' | 'reflect' | 'bolt' | 'chain' | 'burn' | 'fire' | 'gust'
// le bilan de fin : d'où viennent les dégâts
const DMG_SRC = { glaive: 'arme', dague: 'arme', echo: 'arme', hero: 'arme', shield: 'spc', reflect: 'parade', riposte: 'parade', bolt: 'foudre', burn: 'feu', fire: 'feu', gust: 'vent', wave: 'eau', rock: 'roche', bleed: 'sang' };
function foeHit(S, F, dmg, dx, dz, kb, stop, heavy, by) {
  if (F.hp <= 0 || F.st === 'spawn' || F.st === 'roar') return false;
  const T = FOES[F.type], run = S.run;
  if ((by === 'glaive' || by === 'dague') && bval(S, 'mor_meta')) chill(S, F, 2);
  if (S.f < (run.rageT || 0)) dmg *= run.rageK; if (S.f < (F.markT || 0)) dmg *= F.markK;   // les reliques de la 0.10 : la rage et la marque
  if (by === 'glaive' || by === 'dague' || by === 'echo') { const C = run.C, H = S.hero;   // les héros de la 0.10
    if (C.burnHit) { if (F.burn > 0) dmg *= C.burnBonus; burn(S, F, C.burnHit); }
    if (C.mark && by !== 'echo') { F.oriN = (F.oriN || 0) + 1; if (F.oriN % 3 === 0) { dmg *= C.mark; ev(S, 'crit', { x: F.x, z: F.z }); if (C.markNova) for (const G of S.foes) if (G !== F && G.hp > 0 && G.st !== 'spawn' && len(G.x - F.x, G.z - F.z) < 2.4) foeHit(S, G, C.markNova * run.dmgMul, G.x - F.x || 0.01, G.z - F.z, 3, 0, false, 'fam'); } }
    if (C.firstHit && F.hp >= F.max) dmg *= C.firstHit; if (C.bossDmg && T.boss) dmg *= C.bossDmg; if (C.eliteDmg && (F.elite || F.champ || F.mini)) dmg *= C.eliteDmg;
    if (C.lowDmg && H.hp < run.maxHp * 0.4) dmg *= C.lowDmg; if (C.fullDmg && H.hp >= run.maxHp * 0.9) dmg *= C.fullDmg;
    if (C.echoChill && by === 'echo') chill(S, F, 2);
    if (C.exec && !T.boss && F.hp - dmg > 0 && F.hp - dmg < F.max * C.exec) dmg = F.hp;
    if (H.veil > S.f && by !== 'echo') { dmg *= 2; H.veil = 0; ev(S, 'crit', { x: F.x, z: F.z }); } }   // le Cœur d'hiver : les coups de l'arme et les projectiles du héros
  const d = len(dx, dz) || 1; dx /= d; dz /= d;
  // le Gardien : les coups de face rebondissent sur son bouclier, sauf le coup lourd qui brise sa garde
  if (T.guard && F.st !== 'stun' && !F.frozen && F.st !== 'hurt' && (by === 'glaive' || by === 'shield') && Math.abs(angDiff(F.face, angOf(-dx, -dz))) < T.guard * R) {
    if (!heavy) { F.vx = dx * 2; F.vz = dz * 2; S.stop = Math.max(S.stop, 3); ev(S, 'blocked', { id: F.id, x: F.x - dx * 0.5, z: F.z - dz * 0.5 }); return false; }
    F.st = 'stun'; F.t = 0; F.dur = 50; F.token = false; ev(S, 'guardbreak', { id: F.id, x: F.x, z: F.z });
  }
  if (rel(S, 'nemesis') && (F.elite || F.aff || T.boss)) dmg *= 1.6;
  if (rel(S, 'achille') && (F.st === 'stun' || F.st === 'hurt' || F.frozen > 0)) dmg *= 1.5;
  const Hh = S.hero, melee = by === 'glaive'; let crit = false;
  if (melee && Hh.hades) { dmg *= 2; Hh.hades--; }
  if (melee && Hh.charged && Hh.st === 'atk') dmg *= 2.5;
  if (rel(S, 'masque') && melee && rnd(S) < 0.125) { dmg *= 2; crit = true; ev(S, 'crit', { x: F.x, z: F.z }); }
  if (rel(S, 'lame_noire') && melee && Hh.st === 'atk' && Hh.k === run.W.combo.length - 1) dmg *= 2.5;
  if (rel(S, 'faux') && !T.boss && F.hp < F.max * (syn(S, 'pacte_eternel') ? 0.4 : 0.25)) dmg = Math.max(dmg, F.hp);
  if (by === 'glaive' || by === 'shield') {
    const c = bval(S, 'ily_etincelle'); if (c && rnd(S) * 100 < c) { dmg *= 2; crit = true; ev(S, 'crit', { x: F.x, z: F.z }); }
    if (F.frozen > 0) { const e = bval(S, 'mor_eclat'); if (e) { dmg *= 1 + e / 100; F.frozen = 0; ev(S, 'iceburst', { id: F.id, x: F.x, z: F.z }); } }
    if (F.burn > 0) dmg *= 1 + bval(S, 'aur_brasier') / 100;
    dmg *= run.dmgMul;
  }
  if (F.st === 'stun') dmg *= 1.5;   // un ennemi étourdi par une parade prend plus
  if (F.elite === 'blinde') dmg *= 0.85;
  if (F.guard) dmg *= 0.5;
  if (S.f < (F.shockUntil || 0)) dmg *= 1 + bval(S, 'ily_conducteur') / 100;
  if (S.f < (F.markUntil || 0)) dmg *= 1.5;
  if (rel(S, 'oeil_lyncee') && len(F.x - Hh.x, F.z - Hh.z) > 4) dmg *= 1.25;
  if (rel(S, 'chaines_promethee') && (T.boss || F.mini)) dmg *= 1.45;
  if (rel(S, 'fil_parques') && Hh.hp < S.run.maxHp * 0.25) dmg *= 1.35;
  if (rel(S, 'couronne_minos') && (F.aff || F.champ || F.elite)) dmg *= 1.25;
  if (rel(S, 'ongle_typhon') && F.hp > F.max * 0.5) dmg *= 1.3;
  if (rel(S, 'eclat_zeus') && by === 'glaive' && (S.zeusN = (S.zeusN || 0) + 1) % 10 === 0) bolt(S, F.x, F.z, 0.9, 15 * S.run.dmgMul, true);
  if (by === 'glaive' || by === 'shield') {
    if (S.f < (Hh.dionT || 0)) dmg *= 1.5;
    if (S.f < (Hh.nikeT || 0)) dmg *= 1.3;
    if (rel(S, 'anneau_gyges') && S.f - (S.lastHurtF || -999) > 300) dmg *= 1.4;
    if (rel(S, 'pomme_atalante') && Math.hypot(Hh.vx, Hh.vz) > 1) dmg *= 1.15;
    if (rel(S, 'char_helios') && F.hp >= F.max) burn(S, F, 6);
  }
  if (F.chill > 0 || F.frozen > 0) dmg *= 1 + bval(S, 'mor_mordant') / 100;
  dmg = G2.dmg(S, F, dmg, by, melee);
  if (melee) {
    if (Hh.hp < run.maxHp * 0.5) dmg *= 1 + bval(S, 'aur_rage') / 100;
    if (Hh.surge) { dmg *= 1 + bval(S, 'ily_surcharge') / 100; Hh.surge = 0; }
    if (F.burn > 0 && bval(S, 'aur_vol') && rnd(S) < 0.25) heal(S, bval(S, 'aur_vol'));
  }
  if (bval(S, 'duo_vapeur') && F.burn > 0 && (F.chill > 0 || F.frozen > 0) && by !== 'fire') { F.burn = 0; F.chill = 0; F.frozen = 0; ev(S, 'iceburst', { id: F.id, x: F.x, z: F.z }); nova(S, F.x, F.z, 2.6, bval(S, 'duo_vapeur')); }
  if (melee && run.C.crit && rnd(S) < run.C.crit) { dmg *= 2; crit = true; ev(S, 'crit', { x: F.x, z: F.z }); }
  if (crit && rel(S, 'dent_cerbere')) heal(S, 2);
  if (crit && run.C.critChain && by !== 'fam') { let B = null, bd = 4; for (const G of S.foes) { const d = len(G.x - F.x, G.z - F.z); if (G !== F && G.hp > 0 && G.st !== 'spawn' && d < bd) { B = G; bd = d; } } if (B) foeHit(S, B, dmg, B.x - F.x || 0.01, B.z - F.z, 3, 0, false, 'fam'); }   // Lycos : la moitié (le critique a doublé)
  if (crit && bval(S, 'ily_tension')) { dmg += bval(S, 'ily_tension'); ev(S, 'bolt', { x: F.x, z: F.z, r: 0.6, strike: true }); }
  if (by === 'glaive' || by === 'shield') dmg *= (rel(S, 'calice') ? 1 + Math.min(0.3, (S.room.frenzy || 0) * 0.03) : 1) * (S.room.tyche === 0 ? 1.5 : 1);
  dmg = Math.max(1, Math.round(dmg));
  F.hp = Math.max(0, F.hp - dmg); S.stats.dmgDealt += dmg; { const k = DMG_SRC[by] || 'autre', o = S.stats.src ||= {}; o[k] = (o[k] || 0) + dmg; } S.stats.bestHit = Math.max(S.stats.bestHit || 0, dmg);
  if (by !== 'chain' && by !== 'fam') { S.combo = (S.combo || 0) + 1; S.comboT = 240; S.stats.bestCombo = Math.max(S.stats.bestCombo || 0, S.combo); if (S.combo % 25 === 0) { const g = Math.round(4 * S.combo / 25 * S.run.dustMul); S.run.dust += g; ev(S, 'combo', { n: S.combo, dust: g }); } }
  if (melee) {
    if (run.C.burn && F.hp > 0) burn(S, F, run.C.burn);
    if (rel(S, 'narcisse')) (S.echo || (S.echo = [])).push({ t: S.f + 15, id: F.id, dmg: dmg * 0.4, dx, dz });
    if (rel(S, 'cor') && ++S.room.cor % 6 === 0) { for (const G of S.foes) if (G !== F && G.hp > 0 && len(G.x - Hh.x, G.z - Hh.z) < 3.2) foeHit(S, G, 15 * run.dmgMul, G.x - Hh.x, G.z - Hh.z, 4, 0, false, 'fam'); ev(S, 'nova', { x: Hh.x, z: Hh.z, r: 3.2 }); }
    if (rel(S, 'colombe') && rnd(S) < 0.25) heal(S, 1);
    if (rel(S, 'tartare') && F.hp > 0) chill(S, F, 2);
    if (rel(S, 'sang_hydre') && F.hp > 0) burn(S, F, 5);
    if (rel(S, 'chaines')) { let B = null, bd = 5; for (const G of S.foes) { const d = len(G.x - F.x, G.z - F.z); if (G !== F && G.hp > 0 && G.st !== 'spawn' && d < bd) { B = G; bd = d; } } if (B) foeHit(S, B, dmg / 3, B.x - F.x || 0.01, B.z - F.z, 1, 0, false, 'chain'); }
  }
  if (rel(S, 'midas') && F.hp > 0 && !T.boss && F.hp < F.max * (F.frozen > 0 && syn(S, 'statue_or') ? 0.4 : 0.15)) { S.stats.dmgDealt += F.hp; F.hp = 0; ev(S, 'midas', { x: F.x, z: F.z }); }
  G2.after(S, F, dmg, by, melee, heavy);
  S.stop = Math.max(S.stop, stop);
  ev(S, 'hit', { id: F.id, x: F.x, z: F.z, dmg, dx, dz, heavy: !!heavy, mat: T.mat, by, crit, frac: F.hp / F.max, w: by === 'glaive' ? S.run.W.poids || 1 : 1 });
  if (F.hp <= 0) { killFoe(S, F, dx, dz, heavy); return true; }
  if (has(F, 'ombre') && F.blinkCd <= 0 && rnd(S) < 0.35 && !T.boss) {   // le spectral disparaît et reparaît plus loin
    const H = S.hero, a = rnd(S) * Math.PI * 2, r = 4 + rnd(S) * 2, x0 = F.x, z0 = F.z; F.x = H.x + Math.sin(a) * r; F.z = H.z + Math.cos(a) * r; confine(S, F, T.r);
    F.blinkCd = 180; F.st = 'move'; F.t = 0; F.token = false; F.vx = F.vz = 0; ev(S, 'blink', { id: F.id, x: x0, z: z0, x2: F.x, z2: F.z }); return true;
  }
  if (!T.poise && !F.mini && F.aff !== 'geant' && !F.frozen && F.elite !== 'blinde' && !NOSTAG.includes(by)) {
    kb *= G2.kb(S, F); F.vx = dx * kb; F.vz = dz * kb;
    if (F.st !== 'stun') { F.st = 'hurt'; F.t = 0; F.dur = T.stagger + (heavy ? 10 : 0); F.token = false; }
  } else if (heavy && F.st !== 'act' && !T.boss) { F.vx = dx * kb * 0.25; F.vz = dz * kb * 0.25; }
  return true;
}
function killFoe(S, F, dx, dz, heavy) {
  const T = FOES[F.type], run = S.run;
  F.token = false; S.stats.kills++; run.kills++; G2.kill(S, F); if (S.room.holy === 'haima') heal(S, 3);
  { const C = run.C, H = S.hero; if (C.killSpc) H.scd = Math.max(0, H.scd - C.killSpc); if (C.killDodge) H.dch = Math.min(dodgeMax(S), H.dch + 1);   // les reliques des héros
    if (F.burn > 0 && C.burnKillHeal) heal(S, C.burnKillHeal); if (F.burn > 0 && C.burnSpread) for (const G of S.foes) if (G !== F && G.hp > 0 && len(G.x - F.x, G.z - F.z) < 3) burn(S, G, Math.max(4, F.burnD || 4)); } if (run.active && run.charge < RELICS[run.active].actif) { run.charge++; if (run.charge === RELICS[run.active].actif) ev(S, 'activeready', {}); }
  if (rel(S, 'pie')) { run.dust += Math.round(3 * run.dustMul); ev(S, 'pie', { x: F.x, z: F.z }); } S.room.frenzy = (S.room.frenzy || 0) + 1; S.stats.byType[F.type] = (S.stats.byType[F.type] || 0) + 1;
  if (F.aff && F.aff !== 'mini') S.stats.byType[F.type + ':' + F.aff] = (S.stats.byType[F.type + ':' + F.aff] || 0) + 1;
  const dust = Math.round((T.boss ? 60 + dep(S) * 40 : F.elite ? 6 : T.cost * (F.aff && F.aff !== 'mini' ? 1.5 : 1)) * run.dustMul); run.dust += dust;
  if (!T.boss && S.room.wave >= S.room.waves.length - 1 && !S.foes.some(G => G !== F && G.hp > 0)) { S.stop = Math.max(S.stop, 10); S.slow = Math.max(S.slow, 50); ev(S, 'lastkill', { x: F.x, z: F.z }); }
  if (F.champ) { const n = Math.round(30 * run.dustMul); run.dust += n; ev(S, 'pickup', { kind: 'poussiere', n, x: F.x, z: F.z }); drop(S, 'cle', F.x + 0.8, F.z); }   // plus de relique sur un champion pris au hasard : trop fort
  if (F.mini) { drop(S, 'relique', F.x, F.z); drop(S, 'cle', F.x + 0.9, F.z); drop(S, 'coeur', F.x - 0.9, F.z); }
  if (F.elite && !F.champ && !F.mini && rnd(S) < 0.25) drop(S, 'cle', F.x, F.z);
  ev(S, 'kill', { id: F.id, type: F.type, x: F.x, z: F.z, burning: F.burn > 0, dx, dz, heavy: !!heavy, mat: T.mat, dust, boss: !!T.boss || !!F.mini, mini: !!F.mini, champ: !!F.champ, frozen: F.frozen > 0, elite: F.elite });
  if (T.boss) S.stats.bosses.push(F.type);
  if (T.final) run.finals[F.type] = true;
  if (rel(S, 'sang')) heal(S, 2 / run.healMul);
  if (rel(S, 'grenade') && rnd(S) < (syn(S, 'festin') ? 0.25 : 0.1)) heal(S, 8);
  if (rel(S, 'toison')) run.dust += Math.round(2 * run.dustMul);
  if (rel(S, 'couronne_hades')) heal(S, 3);
  if (rel(S, 'laurier') && T.boss) run.dmgMul *= 1.12;
  if (rel(S, 'conque') && run.kills % 6 === 0) { gust(S, S.hero.x, S.hero.z, 3.5, 20 * run.dmgMul); if (syn(S, 'tempete')) for (const G of S.foes.filter(G => G.hp > 0 && G !== F).slice(0, 3)) bolt(S, G.x, G.z, 0.8, 16 * run.dmgMul, true); }
  if (rel(S, 'typhon') && !T.boss) nova(S, F.x, F.z, syn(S, 'chaos') ? 4.2 : 2.5, 18 * run.dmgMul);
  if (rel(S, 'foudre')) { let B = null, bd = 9; for (const G of S.foes) { const d = len(G.x - F.x, G.z - F.z); if (G !== F && G.hp > 0 && d < bd) { B = G; bd = d; } } if (B) bolt(S, B.x, B.z, 1, 16 * run.dmgMul, true); }
  const d = bval(S, 'ily_mort'); if (d) bolt(S, F.x, F.z, 3, d, false);
  const b = bval(S, 'mor_bise'); if (b && (F.chill > 0 || F.frozen > 0)) for (const G of S.foes) if (G !== F && G.hp > 0 && len(G.x - F.x, G.z - F.z) < 3) chill(S, G, b);
  const c = bval(S, 'aur_cendres'); if (c && F.burn > 0) nova(S, F.x, F.z, 2.8, c);
  if (rel(S, 'sang_titan')) heal(S, 1);
  if (rel(S, 'pieces_charon')) run.dust += 1;
  if (rel(S, 'coquillage') && run.kills % 10 === 0) { run.maxHp += 1; S.hero.hp += 1; }
  if (rel(S, 'arc_heracles') && run.kills % 5 === 0) for (let k = 0; k < 6; k++) heroProj(S, k / 6 * Math.PI * 2, 16, 20, 'fleche', 0, 'rel', F);
  if (rel(S, 'masque_comedie') && run.kills % 6 === 0 && run.active && run.charge < RELICS[run.active].actif) run.charge++;
  const vf = bval(S, 'ily_vif'); if (vf) S.room.vif = Math.min(vf, (S.room.vif || 0) + 3);
  const cold = F.frozen > 0 || F.chill > 0;
  const av = bval(S, 'mor_avalanche'); if (av && F.frozen > 0) { ev(S, 'iceburst', { id: F.id, x: F.x, z: F.z }); for (const G of S.foes) if (G !== F && G.hp > 0 && G.st !== 'spawn' && len(G.x - F.x, G.z - F.z) < 2.8) { foeHit(S, G, av, G.x - F.x || 0.01, G.z - F.z, 3, 0, false, 'chain'); chill(S, G, 1); } }
  const sv = bval(S, 'mor_seve'); if (sv && cold) heal(S, sv);
  if (T.boss) for (const G of S.foes) if (G !== F && G.hp > 0) { G.hp = 0; killFoe(S, G, G.x - F.x, G.z - F.z, true); }
  if (T.burst && S.room.phase === 'fight') S.haz.push({ kind: 'chute', amph: true, burst: true, x: F.x, z: F.z, r: T.burst, t: 0, tele: 40, dmg: T.burstDmg, sx: F.x, sz: F.z });   // il éclate : un temps pour s'écarter
  if (F.aff === 'double' && S.room.phase === 'fight') for (const k of [-1, 1]) { const G = spawnFoe(S, F.type, null, 'mini', angOf(F.x, F.z) / R + k * 25, Math.min(len(F.x, F.z), S.room.layout.r - 1.4)); G.dur = 18; }
  if (T.split && !T.boss) for (let k = 0; k < T.split[1]; k++) { const G = spawnFoe(S, T.split[0], null, null, angOf(F.x, F.z) / R + (k - (T.split[1] - 1) / 2) * 40, Math.min(len(F.x, F.z) + 0.3, S.room.layout.r - 1.4)); G.dur = 18; }
}

// ---- tenir les corps dans la salle et hors des colonnes
function confine(S, o, r) {
  const L = S.room.layout;
  for (const [px, pz, pr] of L.pillars) {
    const dx = o.x - px, dz = o.z - pz, d = len(dx, dz), m = pr + r;
    if (d < m && d > 1e-6) { o.x = px + dx / d * m; o.z = pz + dz / d * m; }
  }
  if (L.pits) for (const [px, pz, pr] of L.pits) {   // le gouffre : on ne peut pas y entrer, mais une statue projetée dedans tombe et se brise
    const dx = o.x - px, dz = o.z - pz, d = len(dx, dz);
    if (o.type && o.hp > 0 && (o.st === 'hurt' || o.st === 'stun') && d < pr - 0.2 && !FOES[o.type].boss && !o.mini && S.room.phase === 'fight') { o.hp = 0; ev(S, 'pitfall', { x: o.x, z: o.z, type: o.type }); killFoe(S, o, dx || 0.01, dz, true); continue; }
    const m = pr + r * 0.6; if (d < m && d > 1e-6) { o.x = px + dx / d * m; o.z = pz + dz / d * m; }
  }
  const d = len(o.x, o.z), m = L.r - r;
  if (d > m) { o.x *= m / d; o.z *= m / d; return true; }
  return false;
}
const inPillar = (S, x, z, r = 0) => S.room.layout.pillars.some(([px, pz, pr]) => len(x - px, z - pz) < pr + r) || (S.room.layout.pits || []).some(([px, pz, pr]) => len(x - px, z - pz) < pr + r);
const inPool = (S, x, z) => (S.room.layout.pools || []).some(([px, pz, pr]) => len(x - px, z - pz) < pr);   // l'eau ralentit
const G2 = makeGods2({ foeHit, heal: (S, n) => heal(S, n), chill, freeze, burn, bolt, ev, rnd, bval, inPool, len, FOES, HZ, heroProj });   // la Marée, la Pierre, le Sang, le Temps

// ---- le héros
function stepHero(S, I) {
  const H = S.hero, W = S.run.W, run = S.run;
  if (I.atk) H.buf = 10;            // un appui est gardé 10 pas : il part dès que le coup d'avant le permet
  else if (H.buf > 0) H.buf--;
  const aim = len(I.ax, I.az) > 0.1 ? angOf(I.ax, I.az) : H.face;
  if (len(I.ax, I.az) > 0.1) { H.ax = I.ax; H.az = I.az; }
  if (H.inv > 0) H.inv--; if (H.pcd > 0) H.pcd--; if (H.scd > 0) H.scd--; if (H.elanT > 0) H.elanT--;
  const dmax = dodgeMax(S);
  if (H.rage > 0) H.rage--;
  // les charges d'esquive ne reviennent pas pendant une esquive ; vidées, elles reviennent plus lentement (pas d'esquive sans fin)
  if (H.st !== 'dodge' && H.dcd > 0 && --H.dcd === 0 && H.dch < dmax) { H.dch++; if (H.dch < dmax) H.dcd = dodgeCd(S); }
  if (H.dch < dmax && H.dcd === 0) H.dcd = dodgeCd(S);
  H.t++;
  const as = bval(S, 'keo_frappe');   // la Lame du vent : des coups plus rapides (un pas sauté de temps en temps)
  if (as && H.st === 'atk') { H.tf += as / 100; if (H.tf >= 1) { H.tf -= 1; H.t++; } }
  const mv = len(I.mx, I.mz), mx = mv > 1 ? I.mx / mv : I.mx, mz = mv > 1 ? I.mz / mv : I.mz, mv1 = mv > 0.15;
  const M = H.st === 'atk' ? W.combo[H.k] : null;
  const inAct = M && H.t >= M.start && H.t < M.start + M.act;
  const canAct = H.st === 'free' || H.st === 'atk' && !inAct && H.t >= M.start + M.act || H.st === 'parry' && H.t >= HERO.parry.win;
  if (run.swapCd > 0) run.swapCd--;
  if (H.hp > 0 && (H.dance > S.f || H.orbit > S.f)) { const sp = run.C.spcP, sd = run.shieldDmg * run.dmgMul;   // Ione qui danse, les lames d'ombre de Skia
    if (H.dance > S.f && S.f % 12 === 0) { nova(S, H.x, H.z, sp.r, sp.dmg * sd); if (S.f % 36 === 0) heal(S, 1); }
    if (H.orbit > S.f) for (let k = 0; k < 4; k++) { const a = S.f * 0.12 + k * Math.PI / 2, ox = H.x + Math.sin(a) * 1.7, oz = H.z + Math.cos(a) * 1.7;
      for (const F of S.foes) if (F.hp > 0 && F.st !== 'spawn' && (F.orbT || 0) < S.f && len(F.x - ox, F.z - oz) < 0.6 + FOES[F.type].r) { F.orbT = S.f + 30; foeHit(S, F, sp.dmg * sd, F.x - H.x || 0.01, F.z - H.z, 2, 1, false, 'fam'); } } }
  if (I.swap && run.relay?.length && !run.swapCd && canAct && H.hp > 0) { relayNext(S, true); return; }   // La Relève : changer de héros
  if (H.st === 'dead') { H.vx *= 0.85; H.vz *= 0.85; H.x += H.vx * DT; H.z += H.vz * DT; confine(S, H, HERO.r); return; }
  if (H.slowT > 0) H.slowT--;
  if (H.poisonT > 0 && --H.poisonT % 30 === 0 && H.hp > 1 && H.st !== 'dead') { H.hp -= 2; ev(S, 'poison', { x: H.x, z: H.z }); }   // le venin ne tue pas : il laisse 1 point de vie
  const speed = (bval(S, 'mor_meta') ? 0.85 : 1) * (H.slowT > 0 ? 0.65 : 1) * (inPool(S, H.x, H.z) && !G2.noPool(S) ? 0.62 : 1) * G2.heroSpd(S) * HERO.speed * run.C.speed * (S.f < (H.hermesT || 0) ? 1.6 : 1) * (rel(S, 'ceinture_hippolyte') ? 1.1 : 1) * (rel(S, 'pomme_atalante') ? 1.15 : 1) * (rel(S, 'coupe_ivresse') ? 1.1 : 1) * (rel(S, 'fardeau_atlas') ? 0.8 : 1) * (rel(S, 'plume') ? 1.12 : 1) * (rel(S, 'sandales') ? 1.2 : 1) * (rel(S, 'tantale') ? 1.3 : 1) * (S.room.tyche === 1 ? 1.3 : 1) * (1 + (S.room.vif || 0) / 100) * (S.f < (H.windT || 0) ? 1 + bval(S, 'keo_elan') / 100 : 1) * (1 + (bval(S, 'ily_influx') + bval(S, 'keo_zephyr')) / 100);

  if (I.dodge && H.dch > 0 && !G2.noDodge(S) && (canAct || H.st === 'atk' && H.t < M.start || H.st === 'dodge' && H.t > 8)) {
    const a = mv1 ? angOf(mx, mz) : H.face;
    if (rel(S, 'casque')) H.hades = syn(S, 'ombre_hades') ? 3 : 1;
    if (rel(S, 'thanatos_ailes')) H.inv = Math.max(H.inv, 45);
    if (rel(S, 'icare')) S.haz.push({ kind: 'feu', x: H.x, z: H.z, r: 1.1, life: 120, max: 120, t: 0, dps: 5 });
    H.st = 'dodge'; H.t = 0; H.dx = Math.sin(a); H.dz = Math.cos(a); H.face = a; H.perfectDone = false; H.buf = 0; H.dch--; H.dhit = [];
    if (bval(S, 'ily_meta')) bolt(S, H.x, H.z, 1.7, bval(S, 'ily_meta') * run.dmgMul, true);
    if (H.dcd === 0) H.dcd = dodgeCd(S);
    if (H.dch === 0) H.dcd = Math.round(dodgeCd(S) * 1.8);
    ev(S, 'dodge', { x: H.x, z: H.z, dx: H.dx, dz: H.dz });
    const b = bval(S, 'ily_esquive'); if (b && S.room.phase === 'fight') bolt(S, H.x, H.z, 2, b, true);
    if (bval(S, 'ily_surcharge')) H.surge = 1;
    if (S.room.phase === 'fight') G2.dodge(S);
    if (rel(S, 'corne_minotaure')) for (const F of S.foes) if (F.hp > 0 && F.st !== 'spawn' && len(F.x - H.x, F.z - H.z) < 1.6 + FOES[F.type].r) foeHit(S, F, 12 * run.dmgMul, F.x - H.x || 0.01, F.z - H.z, 5, 2, false, 'fam');
    if (rel(S, 'sandale_jason') && !S.room.jason) { S.room.jason = true; H.dch = Math.min(dodgeMax(S), H.dch + 1); }
    if (rel(S, 'ombre_erebe') && S.room.phase === 'fight') S.haz.push({ kind: 'chute', zap: true, x: H.x, z: H.z, r: 1.8, t: 0, tele: 30, dmg: 0, shadow: 25 * run.dmgMul });
    if (bval(S, 'ily_statique')) H.staticT = S.f + 120;
    if (bval(S, 'keo_elan')) H.windT = S.f + 90;
    const pf = bval(S, 'mor_pasfige'); if (pf) { for (const P of S.projs) if (P.owner === 'foe' && !P.dead && len(P.x - H.x, P.z - H.z) < 3) { P.dead = true; ev(S, 'cut', { x: P.x, z: P.z }); } for (const F of S.foes) if (F.hp > 0 && F.st !== 'spawn' && len(F.x - H.x, F.z - H.z) < 2.6) chill(S, F, pf); }
    const pv = bval(S, 'keo_pasvent'); if (pv && S.room.phase === 'fight') gust(S, H.x, H.z, 2.4, pv);
    if (run.C.dodgeHeal) heal(S, run.C.dodgeHeal);
    if (run.C.dodgeNova && S.room.phase === 'fight') nova(S, H.x, H.z, 2.4, run.C.dodgeNova * run.dmgMul);
    const g = bval(S, 'mor_esquive') || (rel(S, 'boree') ? 2 : 0); if (g) { S.haz.push({ kind: 'givre', x: H.x, z: H.z, r: 1.7, life: Math.round(g * HZ), max: Math.round(g * HZ), t: 0 }); ev(S, 'icepatch', { x: H.x, z: H.z }); }
    const f = bval(S, 'aur_esquive'); if (f) S.haz.push({ kind: 'feu', x: H.x, z: H.z, r: 1.5, life: 150, max: 150, t: 0, dps: f });
  } else if (I.parry && H.pcd === 0 && canAct && H.st !== 'parry' && !bval(S, 'ily_meta') && !G2.noParry(S)) {
    H.st = 'parry'; H.t = 0; H.face = aim; H.vx *= 0.3; H.vz *= 0.3; ev(S, 'guard', { x: H.x, z: H.z });
  } else if (I.spc && bval(S, 'keo_meta')) {   // la Danse des vents a pris la capacité spéciale
  } else if (I.spc && H.shield && H.scd === 0 && canAct && run.C.spc !== 'bouclier') {
    H.face = aim; H.st = 'throw'; H.t = 0; special(S, aim); onSpc(S, aim);
  } else if (I.spc && H.shield && H.scd === 0 && canAct) {
    H.face = aim; H.shield = false; H.st = 'throw'; H.t = 0;
    S.shield = { x: H.x + Math.sin(aim) * 0.7, z: H.z + Math.cos(aim) * 0.7, dx: Math.sin(aim), dz: Math.cos(aim), go: 0, left: W.shield.bounces + bval(S, 'keo_bouclier') + (rel(S, 'etoile') ? 1 : 0), hit: [], ret: false, spin: 0 };
    ev(S, 'throw', { x: H.x, z: H.z }); onSpc(S, aim);
  } else if (H.buf > 0 && (H.st === 'free' || H.st === 'parry' && H.t >= HERO.parry.win || H.st === 'atk' && H.t >= M.start + M.act + (M.link ?? 99) && H.k < W.combo.length - 1)) {
    H.k = H.st === 'atk' ? H.k + 1 : 0; H.st = 'atk'; H.t = 0; H.buf = 0; H.face = aim; H.hits = []; H.sw = false; H.charged = false;
    H.elan = H.elanT > 0; H.elanT = 0;   // la frappe d'élan : juste après une esquive, un coup plus fort qui porte plus loin
    if (H.elan) ev(S, 'elan', { x: H.x, z: H.z });
  }

  // l'objet actif : la touche, quand il est chargé
  if (I.act && run.active && run.charge >= RELICS[run.active].actif && H.st !== 'dead') {
    const id = run.active, L = S.foes.filter(F => F.hp > 0 && F.st !== 'spawn'); run.charge = 0; ev(S, 'active', { id, x: H.x, z: H.z });
    if (id === 'feu_gregeois') { for (const F of L) if (len(F.x - H.x, F.z - H.z) < 3.8 + FOES[F.type].r) { foeHit(S, F, 40 * run.dmgMul, F.x - H.x || 0.01, F.z - H.z, 6, 3, true, 'fam'); burn(S, F, 6); } ev(S, 'nova', { x: H.x, z: H.z, r: 3.8 }); }
    else if (id === 'eclair_zeus') { for (let k = 0; k < 6 && L.length; k++) { const F = L[k % L.length]; bolt(S, F.x, F.z, 0.9, 35 * run.dmgMul, true); } }
    else if (id === 'trompette_ares') for (const F of L) { const dx = F.x - H.x, dz = F.z - H.z, d = len(dx, dz) || 1; if (!FOES[F.type].boss) { F.st = 'stun'; F.t = 0; F.dur = 90; F.token = false; } F.vx = dx / d * 9; F.vz = dz / d * 9; }
    else if (id === 'sablier_kronos') for (const F of L) freeze(S, F, FOES[F.type].boss ? 120 : 240);
    else if (id === 'egide_active') H.inv = Math.max(H.inv, 180);
    else if (id === 'fiole') heal(S, 35);
    else if (id === 'lance_achille') heroProj(S, aim, 22, 60, 'fleche', 99, 'rel');   // les tirs du héros prennent déjà ses bonus de dégâts en touchant
    else if (id === 'filet_hephaistos') { for (const F of L) if (len(F.x - H.x, F.z - H.z) < 5 + FOES[F.type].r) { if (FOES[F.type].boss || F.mini) chill(S, F, 3); else { F.st = 'stun'; F.t = 0; F.dur = 180; F.token = false; } } ev(S, 'nova', { x: H.x, z: H.z, r: 5 }); }
    else if (id === 'outre_eole') gust(S, H.x, H.z, 5, 30 * run.dmgMul);
    else if (id === 'lyre_orphee') for (const F of L) { if (FOES[F.type].boss) F.cd = Math.max(F.cd || 0, 150); else { F.st = 'stun'; F.t = 0; F.dur = 240; F.token = false; } }
    else if (id === 'ailes_hermes') { H.hermesT = S.f + 240; H.dch = dodgeMax(S); H.dcd = 0; }
    else if (id === 'bouclier_persee') for (const F of L) { const dx = F.x - H.x, dz = F.z - H.z; if (len(dx, dz) < 9 && Math.abs(angDiff(aim, angOf(dx, dz))) < 50 * R) freeze(S, F, FOES[F.type].boss ? 120 : 240); }
    else if (id === 'pluie_etoiles') { for (let k = 0; k < 10 && L.length; k++) { const F = L[k % L.length]; bolt(S, F.x + (rnd(S) - 0.5), F.z + (rnd(S) - 0.5), 1, 25 * run.dmgMul, true); } }
    else if (id === 'larme_ambre') { heal(S, 15); H.aegis = Math.max(H.aegis || 0, 3); ev(S, 'icearmor', { x: H.x, z: H.z }); }
    else if (id === 'tambour_cybele') { for (const F of L) F.markUntil = S.f + 360; ev(S, 'gust', { x: H.x, z: H.z, r: 8 }); }
    else if (id === 'trident_poseidon') for (let k = 0; k < 5; k++) heroProj(S, aim + (k - 2) * 0.18, 14, 30, 'eau', 99, 'rel');
    else if (id === 'vin_dionysos') H.dionT = S.f + 360;
    else if (id === 'marteau_hephaistos') { for (const F of L) if (len(F.x - H.x, F.z - H.z) < 3.4 + FOES[F.type].r) { foeHit(S, F, 50 * run.dmgMul, F.x - H.x || 0.01, F.z - H.z, 7, 3, true, 'fam'); if (!FOES[F.type].boss && F.hp > 0) { F.st = 'stun'; F.t = 0; F.dur = 70; F.token = false; } } ev(S, 'nova', { x: H.x, z: H.z, r: 3.4 }); }
    else if (id === 'corne_abondance') { drop(S, 'coeur', H.x + Math.sin(aim) * 1.6, H.z + Math.cos(aim) * 1.6); drop(S, 'coeur', H.x + Math.sin(aim + 0.6) * 1.8, H.z + Math.cos(aim + 0.6) * 1.8); run.dust += Math.round(15 * run.dustMul); }
    else if (id === 'bouclier_achille') { for (const Q of S.projs) if (Q.owner === 'foe' && !Q.dead) { Q.dead = true; ev(S, 'cut', { x: Q.x, z: Q.z }); } H.aegis = Math.max(H.aegis || 0, 2); ev(S, 'icearmor', { x: H.x, z: H.z }); }
    else if (id === 'cle_hades') { run.keys = (run.keys || 0) + 1; ev(S, 'pickup', { kind: 'cle', x: H.x, z: H.z }); }
    else if (id === 'torche_hecate') for (const F of L) { foeHit(S, F, 15 * run.dmgMul, 0.01, 0.01, 0, 0, false, 'fam'); burn(S, F, 6); }
    else if (id === 'javelot_artemis') for (let k = -1; k <= 1; k++) heroProj(S, aim + k * 0.22, 20, 35, 'fleche', 99, 'rel');
    else if (id === 'chaudron_medee') { for (const F of L) if (len(F.x - H.x, F.z - H.z) < 6 + FOES[F.type].r) { burn(S, F, 8); chill(S, F, 2); } ev(S, 'nova', { x: H.x, z: H.z, r: 6 }); }
  }
  // le coup chargé : bouton gardé (une demi-seconde), relâché, le dernier coup de l'arme part, deux fois et demie plus fort
  if (I.hold && H.st === 'free') { H.charge = Math.min(60, (H.charge || 0) + 1); if (H.charge === 30) ev(S, 'chargeready', { x: H.x, z: H.z }); }
  else if (!I.hold && H.charge >= 30 && H.st === 'free') { H.k = W.combo.length - 1; H.st = 'atk'; H.t = 0; H.face = aim; H.hits = []; H.sw = false; H.charged = true; H.charge = 0; H.buf = 0; ev(S, 'charged', { x: H.x, z: H.z }); }
  else if (!I.hold || H.st === 'dodge') H.charge = 0;
  if (H.st === 'free') {
    if (mv1) H.face += angDiff(H.face, angOf(mx, mz)) * 0.28;
    H.vx = lerp(H.vx, mx * speed, HERO.accel); H.vz = lerp(H.vz, mz * speed, HERO.accel);
  } else if (H.st === 'atk') {
    const m = W.combo[H.k];
    if (H.t < m.start) H.face += angDiff(H.face, aim) * 0.35;  // on peut encore viser pendant l'élan
    const lt = H.t - (m.start - 3), lw = m.act + 3, push = lt >= 0 && lt < lw ? m.lunge * (H.elan ? HERO.elan.lunge : 1) / lw * HZ : 0;
    H.vx = lerp(H.vx, Math.sin(H.face) * push, 0.6); H.vz = lerp(H.vz, Math.cos(H.face) * push, 0.6);
    if (H.t >= m.start && !H.sw) { H.sw = true; ev(S, 'swing', { k: H.k, x: H.x, z: H.z, face: H.face, heavy: !!m.heavy, ring: !!m.ring, weapon: run.weapon, elan: H.elan, shot: !!m.shot });
      if (run.C.echo) (S.echoQ ||= []).push({ f: S.f + 30, k: H.k, face: H.face });   // Eurydice : le coup reviendra en écho
      if (H.k === run.W.combo.length - 1 || (run.mast >= 3 && run.W.combo.length > 2 && H.k === (run.W.combo.length >> 1) - 1 + (run.W.combo.length & 1))) finisher(S, H);
      if (m.shot) { const o = m.shot, dmg = (o.dmg || m.dmg) * (H.elan ? HERO.elan.mul * run.elanMul : 1) * (H.rage > 0 ? run.C.rythme.mul : 1);
        for (let k = 0; k < o.n; k++) heroProj(S, H.face + (o.n > 1 ? (k / (o.n - 1) - 0.5) * o.fan * R : 0), o.speed, dmg, o.kind || 'fleche', o.pierce, 'atk'); }
      if (rel(S, 'artemis')) for (const da of syn(S, 'chasseur') ? [-0.25, 0, 0.25] : [0]) heroProj(S, H.face + da, 26, 7 * run.dmgMul, 'fleche', 1, 'rel');
      if (rel(S, 'hephaistos') && H.k === run.W.combo.length - 1) { const fd = syn(S, 'forge_divine'); nova(S, H.x, H.z, fd ? 4.5 : 3, (fd ? 28 : 14) * run.dmgMul); for (const F of S.foes) if (F.hp > 0 && len(F.x - H.x, F.z - H.z) < 3) burn(S, F, 6); ev(S, 'forge', { x: H.x, z: H.z }); } }
    if (H.t >= m.start && H.t < m.start + m.act && m.range) swingHits(S, m);
    if (H.t >= m.start + m.act + m.rec) { H.st = 'free'; H.t = 0; H.k = 0; }
  } else if (H.st === 'dodge') {
    const D = HERO.dodge, u = H.t / D.len, far = (1 + bval(S, 'keo_esquive') / 100) * run.C.dodgeDist * (rel(S, 'icare') ? 1.4 : 1) * (bval(S, 'ily_meta') ? 1.7 : 1), v = D.dist * far / D.len * HZ * 1.6 * (1 - u * u);
    H.vx = H.dx * v; H.vz = H.dz * v;
    const rf = bval(S, 'keo_rafale');
    if (rf) for (const F of S.foes) if (F.hp > 0 && F.st !== 'spawn' && !H.dhit.includes(F.id) && len(F.x - H.x, F.z - H.z) < FOES[F.type].r + HERO.r + 0.2) { H.dhit.push(F.id); foeHit(S, F, rf, H.dx, H.dz, 3, 1, false, 'gust'); }
    if (H.t >= D.len) { H.st = 'free'; H.t = 0; H.vx *= 0.4; H.vz *= 0.4; H.elanT = HERO.elan.win; }
  } else if (H.st === 'parry') {
    H.vx *= 0.7; H.vz *= 0.7;
    if (H.t >= HERO.parry.win + HERO.parry.guard) { H.st = 'free'; H.t = 0; H.pcd = HERO.parry.cd; }
  } else if (H.st === 'throw') {
    H.vx *= 0.75; H.vz *= 0.75; if (H.t >= 14) { H.st = 'free'; H.t = 0; }
  } else if (H.st === 'hurt') {
    H.vx *= 0.82; H.vz *= 0.82; if (H.t >= HERO.hurtLen) { H.st = 'free'; H.t = 0; }
  }
  H.x += H.vx * DT; H.z += H.vz * DT; confine(S, H, HERO.r);
}
export const dodgeMax = S => (blv(S, 'keo_esquive') ? 2 : 1) + bval(S, 'keo_ailes') + (rel(S, 'ceinture_hippolyte') ? 1 : 0) + S.run.C.dch - 1 + (rel(S, 'aureole') ? 1 : 0) + (rel(S, 'thanatos_ailes') ? 1 : 0) + (syn(S, 'vent') ? 1 : 0);
export const dodgeCd = S => Math.max(6, Math.round(HERO.dodge.cd * S.run.dodgeMul * (1 - bval(S, 'ily_influx') / 100)));

function swingHits(S, m) {
  const H = S.hero, run = S.run; let any = null;
  const dmg = m.dmg * (H.elan ? HERO.elan.mul * S.run.elanMul : 1) * (H.rage > 0 ? S.run.C.rythme.mul : 1);
  for (const F of S.foes) {
    if (F.hp <= 0 || F.st === 'spawn' || H.hits.includes(F.id)) continue;
    const dx = F.x - H.x, dz = F.z - H.z, d = len(dx, dz);
    if (d > m.range + FOES[F.type].r) continue;
    if (d > 0.6 && !m.ring && Math.abs(angDiff(H.face, angOf(dx, dz))) > m.arc / 2 * R) continue;
    H.hits.push(F.id);
    if (foeHit(S, F, dmg, dx, dz, m.kb, m.stop, m.heavy || H.elan, 'glaive')) any = F;
    if (rel(S, 'jumelle') && F.hp > 0 && rnd(S) < 0.2) foeHit(S, F, dmg * 0.6, dx, dz, 0, 0, false, 'chain');
    onStrike(S, F, 'atk');
  }
  if (m.ring && H.t === m.start) ev(S, 'slam', { x: H.x + Math.sin(H.face) * 1.2, z: H.z + Math.cos(H.face) * 1.2, r: m.range, hero: true });
  if (any && H.t === m.start + (m.act - 1) || any && H.hits.length === 1 && H.t >= m.start) {
    if (!H.hitCounted) { H.hitCounted = true; H.hitN++; if (bval(S, 'keo_meta')) heroProj(S, H.face, 19, bval(S, 'keo_meta') * run.dmgMul, 'dague', 9, 'wind'); const t = bval(S, 'keo_tempete'); if (t && H.hitN % 4 === 0) gust(S, H.x, H.z, 3.6, t);
      const ml = bval(S, 'mor_lance'); if (ml && H.hitN % 3 === 0) heroProj(S, H.face, 15, ml, 'eau', 0, 'ice');
      const kl = bval(S, 'keo_lame'); if (kl && H.hitN % 2 === 0) heroProj(S, H.face, 17, kl, 'dague', 1, 'wind');
      const mg = bval(S, 'aur_magma'); if (mg && H.k === run.W.combo.length - 1) nova(S, any.x, any.z, 2.4, mg * run.dmgMul);
      const ch = bval(S, 'ily_chaine'); if (ch && H.hitN % 3 === 0) { let from = any; const done = [any]; for (let n = 0; n < ch; n++) { let B = null, bd = 5; for (const G of S.foes) { if (done.includes(G) || G.hp <= 0 || G.st === 'spawn') continue; const d = len(G.x - from.x, G.z - from.z); if (d < bd) { bd = d; B = G; } } if (!B) break; ev(S, 'arc', { x1: from.x, z1: from.z, x2: B.x, z2: B.z }); foeHit(S, B, 8 * run.dmgMul, B.x - from.x || 0.01, B.z - from.z, 0, 0, false, 'chain'); done.push(B); from = B; } }
      if (H.rod > 0) { H.rod--; bolt(S, any.x, any.z, 1, 12 * run.dmgMul, true); }
    }
  }
  if (H.t >= m.start + m.act - 1) H.hitCounted = false;
  // la Lame d'orage : un éclair saute du dernier touché vers un ennemi proche
  const b = bval(S, 'ily_frappe');
  if (b && any) {
    let best = null, bd = 6;
    for (const G of S.foes) { if (G === any || G.hp <= 0 || G.st === 'spawn') continue; const d = len(G.x - any.x, G.z - any.z); if (d < bd) { bd = d; best = G; } }
    const T = best || any; ev(S, 'arc', { x1: any.x, z1: any.z, x2: T.x, z2: T.z });
    foeHit(S, T, b, T.x - any.x || 0.01, T.z - any.z, 0, 0, false, 'chain');
  }
  for (const P of S.projs) if (P.owner === 'foe' && !P.dead) {   // un projectile coupé en vol
    const dx = P.x - H.x, dz = P.z - H.z;
    if (len(dx, dz) < m.range && (m.ring || Math.abs(angDiff(H.face, angOf(dx, dz))) < m.arc / 2 * R)) { P.dead = true; ev(S, 'cut', { x: P.x, z: P.z }); }
  }
}

// ---- le coup final de chaque héros : la même arme ne se joue pas pareil d'un héros à l'autre (0.10)
export const MAST_DMG = [1, 1.4, 1.7, 2.1], MAST_COST = [10000, 28000, 64000];
export const FINISH = {
  ilias: 'Onde d\'élan : le dernier coup lance une vague qui traverse les statues.', nerea: 'Pirouette : le dernier coup la fait bondir en avant en tournoyant.',
  thoros: 'Rempart : le dernier coup frappe tout autour et repousse les statues.', kassia: 'Trois visions : le dernier coup lance trois traits en éventail.',
  brontes: 'Secousse : le dernier coup fend le sol devant lui.', ione: 'Ivresse : le dernier coup soulève un tourbillon et lui rend 1 point de vie.',
  lycos: 'Hurlement : le dernier coup assomme les statues proches, qui prennent ensuite 15 % de dégâts en plus.', meroe: 'Braises : le dernier coup laisse un feu au sol.',
  aster: 'Rayon de l\'élu : le dernier coup fait tomber la lumière devant lui.', skia: 'Dans le dos : le dernier coup la fait passer derrière la statue la plus proche.',
  pyrrha: 'Colonne de feu : le dernier coup fait jaillir le feu devant elle.', orion: 'Ceinture d\'Orion : le dernier coup fait tomber trois étoiles en ligne.', eurydice: 'Chant des morts : le dernier coup glace tout autour d\'elle.',
};
function finisher(S, H) {
  const run = S.run, m = run.mast || 0, a = H.face, fx = Math.sin(a), fz = Math.cos(a), d = run.dmgMul * MAST_DMG[m], x = H.x + fx * 1.8, z = H.z + fz * 1.8;
  // maîtrise 2 : le coup final se double (un second jet de côté, ou un cercle plus grand) ; maîtrise 3 : il frappe aussi à mi-combo
  if (m >= 2 && !finisher.again) { finisher.again = true; const f0 = H.face; H.face = f0 + 0.35; finisher(S, H); H.face = f0; finisher.again = false; }
  switch (run.hero) {
    case 'ilias': heroProj(S, a, 15, 12 * d, 'eau', 6, 'wind'); break;
    case 'nerea': H.vx += fx * 10; H.vz += fz * 10; nova(S, H.x + fx * 1.4, H.z + fz * 1.4, 1.5, 9 * d); break;
    case 'thoros': gust(S, H.x, H.z, 2.8, 10 * d); break;
    case 'kassia': for (const k of [-0.28, 0, 0.28]) heroProj(S, a + k, 24, 8 * d, 'fleche', 1, 'atk'); break;
    case 'brontes': nova(S, x, z, 1.8, 16 * d); ev(S, 'slam', { x, z, r: 1.8, big: true }); break;
    case 'ione': gust(S, H.x, H.z, 2.4, 7 * d); heal(S, 1); break;
    case 'lycos': for (const F of S.foes) if (F.hp > 0 && F.st !== 'spawn' && !FOES[F.type].boss && len(F.x - H.x, F.z - H.z) < 3.2 + FOES[F.type].r) { F.st = 'stun'; F.t = 0; F.dur = 50; F.token = false; F.markT = S.f + 180; F.markK = 1.15; } ev(S, 'gust', { x: H.x, z: H.z, r: 3.2 }); break;   // le hurlement
    case 'meroe': S.haz.push({ kind: 'feu', x, z, r: 1.4, life: 150, max: 150, t: 0, dps: Math.round(7 * d) }); break;
    case 'aster': bolt(S, x, z, 1.4, 15 * d, true); break;
    case 'pyrrha': nova(S, x, z, 1.6, 12 * d); S.haz.push({ kind: 'feu', x, z, r: 1.3, life: 160, max: 160, t: 0, dps: Math.round(6 * d) }); break;
    case 'orion': for (const k of [1.6, 3.2, 4.8]) bolt(S, H.x + fx * k, H.z + fz * k, 0.9, 10 * d, true); break;
    case 'eurydice': for (const F of S.foes) if (F.hp > 0 && F.st !== 'spawn' && len(F.x - H.x, F.z - H.z) < 3 + FOES[F.type].r) chill(S, F, 2); gust(S, H.x, H.z, 2.6, 6 * d); break;
    case 'skia': { let B = null, bd = 5; for (const F of S.foes) { if (F.hp <= 0 || F.st === 'spawn' || FOES[F.type].boss) continue; const dd = len(F.x - H.x, F.z - H.z); if (dd < bd) { bd = dd; B = F; } }
      if (B) { const bx = B.x - H.x, bz = B.z - H.z, n = len(bx, bz) || 1, r = FOES[B.type].r + 0.8; H.x = B.x + bx / n * r; H.z = B.z + bz / n * r; H.face = Math.atan2(-bx, -bz); confine(S, H, 0.45); foeHit(S, B, 20 * d, bx / n, bz / n, 4, 3, true, 'glaive'); ev(S, 'blink', { id: 0, x: H.x - bx / n * 2 * r, z: H.z - bz / n * 2 * r, x2: H.x, z2: H.z }); }
      break; }
  }
}
// ---- les projectiles du héros : flèches, dagues lancées, lances d'eau. fx : quelles bénédictions ils portent (celles de la frappe ou du bouclier)
function heroProj(S, a, speed, dmg, kind, pierce, fx, from) {
  const H = from || S.hero, P = { id: S.nextId++, x: H.x + Math.sin(a) * 0.6, z: H.z + Math.cos(a) * 0.6, vx: Math.sin(a) * speed, vz: Math.cos(a) * speed,
    owner: 'hero', mine: true, dmg, life: kind === 'eau' ? 60 : 46, dead: false, kind, pierce, hits: [], fx };
  S.projs.push(P); ev(S, 'proj', { id: P.id, x: P.x, z: P.z, kind, hero: true });
}
// les bénédictions qui suivent la capacité spéciale (quelle qu'elle soit)
function onSpc(S, aim) {
  const H = S.hero, run = S.run;
  const pr = bval(S, 'ily_paratonnerre'); if (pr) H.rod = pr;
  if (run.C.spcHeal) heal(S, run.C.spcHeal); if (run.C.spcAegis && !(H.aegis > 0)) { H.aegis = 1; ev(S, 'icearmor', { x: H.x, z: H.z }); }
  const me = bval(S, 'aur_meteor'); if (me) nova(S, H.x + Math.sin(aim) * 4, H.z + Math.cos(aim) * 4, 2.6, me * run.dmgMul);
  const oe = bval(S, 'keo_oeil'); if (oe) H.inv = Math.max(H.inv, Math.round(oe * HZ));
  G2.spc(S, aim);
}
// les effets des bénédictions sur un coup : slot 'atk' (la frappe) ou 'spc' (la capacité spéciale)
function onStrike(S, F, slot) {
  if (F.hp <= 0) return;
  if (slot === 'ice') { chill(S, F, 2); return; }
  if (slot === 'wind') return;
  G2.strike(S, F, slot); if (F.hp <= 0) return;
  if (slot === 'atk') {
    if (rel(S, 'braise')) burn(S, F, 4);
    const g = bval(S, 'mor_frappe'); if (g) chill(S, F, g);
    const b = bval(S, 'aur_frappe'); if (b) burn(S, F, b);
  } else {
    const g = bval(S, 'mor_bouclier'); if (g) chill(S, F, g);
    const f = bval(S, 'aur_bouclier'); if (f) burn(S, F, f);
  }
}
// ---- les capacités spéciales de Néréa (un éventail de dagues) et de Thoros (le séisme)
function special(S, aim) {
  const H = S.hero, run = S.run, sp = run.C.spcP || run.W.shield, kb = bval(S, 'keo_bouclier'), fast = 1 + kb * 0.08;
  H.scd = Math.round(sp.cd * run.shieldCd / fast * (rel(S, 'plume_aigle') ? 0.7 : 1));
  const sd = run.shieldDmg * (rel(S, 'etoile') ? 1.6 : 1) * run.dmgMul;
  if (run.C.spc === 'eruption') {   // Pyrrha : le sol explose et tout brûle
    const r = sp.r + kb * 0.3; ev(S, 'slam', { x: H.x, z: H.z, r, hero: true, big: true }); ev(S, 'nova', { x: H.x, z: H.z, r });
    for (const F of S.foes) if (F.hp > 0 && F.st !== 'spawn' && len(F.x - H.x, F.z - H.z) < r + FOES[F.type].r) { foeHit(S, F, sp.dmg * sd, F.x - H.x || 0.01, F.z - H.z, 5, 3, true, 'shield'); burn(S, F, sp.dps); onStrike(S, F, 'spc'); }
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; S.haz.push({ kind: 'feu', x: H.x + Math.sin(a) * r * 0.6, z: H.z + Math.cos(a) * r * 0.6, r: 1, life: 120, max: 120, t: 0, dps: Math.round(sp.dps * 0.6) }); }
    return;
  }
  if (run.C.spc === 'etoiles') {   // Orion : des étoiles tombent sur les statues les plus proches
    const L = S.foes.filter(F => F.hp > 0 && F.st !== 'spawn').sort((a, b) => len(a.x - H.x, a.z - H.z) - len(b.x - H.x, b.z - H.z)).slice(0, sp.n + kb);
    for (const F of L) { bolt(S, F.x, F.z, 1.1, sp.dmg * sd, true); onStrike(S, F, 'spc'); }
    if (!L.length) bolt(S, H.x + Math.sin(aim) * 4, H.z + Math.cos(aim) * 4, 1.6, sp.dmg * sd, true);
    return;
  }
  if (run.C.spc === 'voile') {   // Eurydice : elle disparaît, les statues la perdent, son prochain coup fait le double
    H.inv = Math.max(H.inv, sp.t); H.veil = S.f + sp.t + 60; for (const F of S.foes) if (F.st === 'tele') { F.st = 'move'; F.t = 0; F.token = false; }
    ev(S, 'blink', { id: 0, x: H.x, z: H.z, x2: H.x, z2: H.z }); return;
  }
  const near = r => S.foes.filter(F => F.hp > 0 && F.st !== 'spawn' && len(F.x - H.x, F.z - H.z) < r + FOES[F.type].r);
  const stunF = (F, n) => { if (!FOES[F.type].boss) { F.st = 'stun'; F.t = 0; F.dur = n; F.token = false; } };
  if (run.C.spc === 'oracle') {   // Kassia : le présage fige les statues proches et les marque
    for (const F of near(sp.r)) { stunF(F, sp.stun); F.markT = S.f + sp.t; F.markK = sp.mark; } ev(S, 'spcfx', { k: 'oracle', x: H.x, z: H.z, r: sp.r }); return;
  }
  if (run.C.spc === 'enclume') {   // Brontès : l'enclume lancée retombe devant lui
    const ax = Math.sin(aim), az = Math.cos(aim), T = S.foes.filter(F => F.hp > 0 && F.st !== 'spawn').map(F => [F, (F.x - H.x) * ax + (F.z - H.z) * az, Math.abs((F.x - H.x) * az - (F.z - H.z) * ax)]).filter(([, f, s]) => f > 0.5 && f < sp.dist + 1.5 && s < 2.2).sort((a, b) => a[1] - b[1])[0];   // elle retombe sur la première statue devant lui
    const x = T ? T[0].x : H.x + ax * sp.dist, z = T ? T[0].z : H.z + az * sp.dist; S.haz.push({ kind: 'chute', x, z, r: sp.r, t: 0, tele: 26, dmg: 0, shadow: sp.dmg * sd, stun: sp.stun, sx: H.x, sz: H.z }); ev(S, 'throw', { x: H.x, z: H.z }); return;
  }
  if (run.C.spc === 'bacchanale') { H.dance = S.f + sp.t; H.inv = Math.max(H.inv, 20); ev(S, 'spcfx', { k: 'bacchanale', x: H.x, z: H.z, r: sp.r }); return; }   // Ione : la danse (frappes dans stepHero)
  if (run.C.spc === 'malediction') {   // Méroé : la malédiction brûle et marque
    for (const F of near(sp.r)) { burn(S, F, sp.dps); F.markT = S.f + sp.t; F.markK = sp.mark; } ev(S, 'spcfx', { k: 'malediction', x: H.x, z: H.z, r: sp.r }); return;
  }
  if (run.C.spc === 'lumiere') {   // Aster : il se soigne, la lumière frappe et aveugle
    heal(S, sp.heal); for (const F of near(sp.r)) { foeHit(S, F, sp.dmg * sd, F.x - H.x || 0.01, F.z - H.z, 6, 2, true, 'shield'); stunF(F, sp.stun); } ev(S, 'spcfx', { k: 'lumiere', x: H.x, z: H.z, r: sp.r }); return;
  }
  if (run.C.spc === 'ombres') { H.orbit = S.f + sp.t; ev(S, 'spcfx', { k: 'ombres', x: H.x, z: H.z, r: 1.7 }); return; }   // Skia : les lames tournent (frappes dans stepHero)
  if (run.C.spc === 'curee') {   // Lycos : il bondit sur la statue la plus proche devant lui, la mord, et elle prend plus de dégâts ensuite
    let T = null, bs = Infinity; const ax = Math.sin(aim), az = Math.cos(aim);
    for (const F of S.foes) { if (F.hp <= 0 || F.st === 'spawn') continue; const dx = F.x - H.x, dz = F.z - H.z, d = len(dx, dz); if (d > sp.reach || (dx * ax + dz * az) < d * 0.5) continue; if (d < bs) { bs = d; T = F; } }
    const x0 = H.x, z0 = H.z;
    if (T) { const d = bs || 1, r = FOES[T.type].r + 0.6; H.x = T.x - (T.x - H.x) / d * r; H.z = T.z - (T.z - H.z) / d * r; confine(S, H, HERO.r); H.face = angOf(T.x - H.x, T.z - H.z);
      T.markT = S.f + 240; T.markK = sp.mark; foeHit(S, T, sp.dmg * sd, T.x - H.x || 0.01, T.z - H.z, 6, 6, true, 'shield'); onStrike(S, T, 'spc'); }
    else { H.x += ax * 3; H.z += az * 3; confine(S, H, HERO.r); }
    H.inv = Math.max(H.inv, 20); ev(S, 'blink', { id: 0, x: x0, z: z0, x2: H.x, z2: H.z }); return;
  }
  if (run.C.spc === 'lames') {
    const n = sp.n + kb, dmg = sp.dmg * run.shieldDmg * (rel(S, 'etoile') ? 1.6 : 1);
    for (let k = 0; k < n; k++) heroProj(S, aim + (k / (n - 1) - 0.5) * sp.fan * R, sp.speed, dmg, 'dague', rel(S, 'etoile') ? 1 : 0, 'spc');
    ev(S, 'throw', { x: H.x, z: H.z, knives: true });
    const b = bval(S, 'ily_bouclier'); if (b) bolt(S, H.x + Math.sin(aim) * 3, H.z + Math.cos(aim) * 3, 2.2, b, false);
    return;
  }
  const r = sp.r + kb * 0.3, dmg = sp.dmg * run.shieldDmg * (rel(S, 'etoile') ? 1.6 : 1);   // le séisme
  ev(S, 'slam', { x: H.x, z: H.z, r, hero: true, big: true, quake: true });
  for (const F of S.foes) {
    if (F.hp <= 0 || F.st === 'spawn' || len(F.x - H.x, F.z - H.z) > r + FOES[F.type].r) continue;
    foeHit(S, F, dmg, F.x - H.x || 0.01, F.z - H.z, 6, 4, true, 'shield');
    if (F.hp > 0 && !FOES[F.type].poise && !F.frozen) { F.st = 'stun'; F.t = 0; F.dur = sp.stun; F.token = false; }
    onStrike(S, F, 'spc');
  }
  for (const P of S.projs) if (P.owner === 'foe' && !P.dead && len(P.x - H.x, P.z - H.z) < r) { P.dead = true; ev(S, 'cut', { x: P.x, z: P.z }); }
  const b = bval(S, 'ily_bouclier'); if (b) bolt(S, H.x, H.z, r, b, false);
}

// ---- le bouclier lancé
function stepShield(S) {
  const B = S.shield; if (!B) return;
  const sp = S.run.W.shield, H = S.hero; B.spin++;
  const fast = 1 + bval(S, 'keo_bouclier') * 0.08;
  if (!B.ret) {
    const v = sp.speed * fast * DT; B.x += B.dx * v; B.z += B.dz * v; B.go += v;
    for (const F of S.foes) {
      if (F.hp <= 0 || F.st === 'spawn' || B.hit.includes(F.id)) continue;
      if (len(F.x - B.x, F.z - B.z) > FOES[F.type].r + 0.45) continue;
      B.hit.push(F.id); foeHit(S, F, sp.dmg * S.run.shieldDmg, B.dx, B.dz, 3, 3, false, 'shield');
      if (F.hp > 0 && !FOES[F.type].poise && !F.frozen && F.st !== 'stun') { F.st = 'hurt'; F.t = 0; F.dur = sp.stun; }
      const g = bval(S, 'mor_bouclier'); if (g && F.hp > 0) chill(S, F, g);
      const f = bval(S, 'aur_bouclier'); if (f && F.hp > 0) burn(S, F, f);
      const b = bval(S, 'ily_bouclier'); if (b) bolt(S, B.x, B.z, 2.2, b, false);
      ev(S, 'bounce', { x: B.x, z: B.z });
      if (--B.left > 0) {
        let best = null, bd = 9;
        for (const G of S.foes) { if (G.hp <= 0 || G.st === 'spawn' || B.hit.includes(G.id)) continue; const d = len(G.x - B.x, G.z - B.z); if (d < bd) { bd = d; best = G; } }
        if (best) { const d = len(best.x - B.x, best.z - B.z) || 1; B.dx = (best.x - B.x) / d; B.dz = (best.z - B.z) / d; B.go = 0; }
        else B.ret = true;
      } else B.ret = true;
      break;
    }
    if (B.go > sp.range || len(B.x, B.z) > S.room.layout.r - 0.3 || inPillar(S, B.x, B.z, 0.3)) { if (!B.ret) ev(S, 'bounce', { x: B.x, z: B.z, wall: true }); B.ret = true; }
  } else {
    const dx = H.x - B.x, dz = H.z - B.z, d = len(dx, dz) || 1, v = sp.speed * fast * 1.15 * DT;
    if (d < 0.8 || H.st === 'dead') { S.shield = null; H.shield = true; H.scd = Math.round(sp.cd * S.run.shieldCd / fast * (rel(S, 'plume_aigle') ? 0.7 : 1)); ev(S, 'catch', { x: H.x, z: H.z }); return; }
    B.dx = dx / d; B.dz = dz / d; B.x += B.dx * Math.min(v, d); B.z += B.dz * Math.min(v, d);
  }
}

// ---- les ennemis
function spawnFoe(S, type, elite, aff, ex, deg, rr) {
  if (typeof ex === 'number') { rr = deg; deg = ex; ex = null; }   // les anciens appels : sans extra
  const a = deg * R, T = FOES[type], E = elite ? ELITES[elite] : null, run = S.run, AF = aff && AFFIXES[aff.replace('mini', 'double')];
  rr ??= Math.min(8.3, S.room.layout.r - 2.4);
  const hp = Math.round(T.hp * (E?.hp || 1) * (aff === 'mini' ? 0.45 : AF?.hp || 1) * (T.boss ? 1.35 * (MODES[run.mode] || MODES.normal).hp * (1 + run.F.hp) * (1 + run.F.boss) : run.foeHp * (run.foeHpMul || 1) * (rel(S, 'trompette') ? 0.8 : 1)));
  const F = { id: S.nextId++, type, elite, aff, zapT: 120 + Math.floor(rnd(S) * 120), blinkCd: 0, x: Math.sin(a) * rr, z: Math.cos(a) * rr, vx: 0, vz: 0, face: a + Math.PI, hp, max: hp,
    st: 'spawn', t: 0, dur: (T.boss ? 110 : rel(S, 'sceptre') ? 104 : 64) + (rel(S, 'flute_pan') && !T.boss ? 60 : 0), atk: 0, token: false, cd: 20 + Math.floor(rnd(S) * 40), strafe: rnd(S) < 0.5 ? -1 : 1,
    tx: 0, tz: 0, sx: 0, sz: 0, hitDone: false, chill: 0, chillT: 0, frozen: 0, burn: 0, burnD: 0, phase: 1, fallT: 200, cdN: 0 };
  if (ex?.champ) { F.aff2 = ex.champ; F.champ = true; F.hp = F.max = Math.round(hp * 2); }
  if (T.boss && AWAKE[type] && (run.beaten?.[type] || 0) >= 3) {   // le gardien éveillé
    F.awake = true; F.hp = F.max = Math.round(hp * 1.3); F.atkL = T.atk.concat(AWAKE[type].map(([b, id]) => ({ ...FOES[b].atk.find(a => a.id === id), phase: undefined, w: 0.8 })));
  }
  if (ex?.gold) { F.gold = true; F.hp = F.max = Math.round(F.hp * 1.6); }
  if (ex?.mini) { F.mini = ex.mini; F.hp = F.max = Math.round(hp * 6 * (1 + 0.25 * dep(S))); }
  confine(S, F, T.r);
  if (T.boss && !F.mini) S.hero.inv = Math.max(S.hero.inv, F.dur);   // l'arrivée du gardien : le héros ne peut pas être touché pendant qu'on le présente
  S.foes.push(F); ev(S, 'spawn', { id: F.id, type, awake: !!F.awake, elite, aff, aff2: F.aff2, mini: F.mini, champ: !!F.champ, gold: !!F.gold, x: F.x, z: F.z, boss: !!T.boss || !!F.mini });
  return F;
}
const tokens = S => S.foes.reduce((n, F) => n + (F.token ? 1 : 0), 0), maxTok = S => dep(S) >= 3 ? 4 : 3;   // combien de statues attaquent en même temps

function pickAtk(S, F, T, d) {
  const L = (F.atkL || T.atk).filter(a => (!a.phase || F.phase >= a.phase) && d <= a.reach && !(a.summon && S.foes.length > 3));
  if (!L.length) return null;
  if (L.length === 1) return L[0];
  if (F.pickF !== F.cdN) { const tot = L.reduce((n, a) => n + (a.w || 1), 0); let r = rnd(S) * tot; F.pick = L.find(a => (r -= a.w || 1) < 0) || L[0]; F.pickF = F.cdN; }
  return L.includes(F.pick) ? F.pick : L[0];
}
function clearShot(S, F, H) {
  for (const [px, pz, pr] of S.room.layout.pillars) {   // une colonne entre lui et le héros : il se replace au lieu de tirer
    const ax = H.x - F.x, az = H.z - F.z, L = len(ax, az) || 1, ux = ax / L, uz = az / L, t = clamp((px - F.x) * ux + (pz - F.z) * uz, 0, L);
    if (len(F.x + ux * t - px, F.z + uz * t - pz) < pr + 0.3) return false;
  }
  return true;
}
function stunFoe(S, F) {
  const T = FOES[F.type];
  F.st = 'stun'; F.t = 0; F.dur = Math.round(HERO.parry.stun * (T.poise ? 0.7 : 1)); F.token = false;
  const H = S.hero, dx = F.x - H.x, dz = F.z - H.z, d = len(dx, dz) || 1;
  if (!T.poise) { F.vx = dx / d * 5; F.vz = dz / d * 5; }
  ev(S, 'stun', { id: F.id, x: F.x, z: F.z });
}
function foeProj(S, F, a, speed, dmg, kind, ox = F.x, oz = F.z) {
  const P = { id: S.nextId++, x: ox + Math.sin(a) * (FOES[F.type].r + 0.4), z: oz + Math.cos(a) * (FOES[F.type].r + 0.4), vx: Math.sin(a) * speed, vz: Math.cos(a) * speed,
    owner: 'foe', from: F.id, aff: F.aff || FOES[F.type].trait, dmg, life: kind === 'orbe' ? 190 : 120, dead: false, kind };
  S.projs.push(P); ev(S, 'proj', { id: P.id, x: P.x, z: P.z, kind });
}

function stepFoe(S, F) {
  const T = FOES[F.type], H = S.hero, E = F.elite ? ELITES[F.elite] : null, run = S.run;
  F.t++;
  if (F.chillT > 0 && --F.chillT === 0) F.chill = 0;
  if (F.burn > 0) { F.burn--; if (F.burn % 30 === 0) { foeHit(S, F, F.burnD / 2, 0.01, 0, 0, 0, false, 'burn'); if (F.hp <= 0) return; } if (!F.burn) F.burnD = 0; }
  { const g = G2.foeTick(S, F); if (!g) return; if (g === 2) { F.x += F.vx * DT * 0.5; F.z += F.vz * DT * 0.5; return; } }
  if (F.frozen > 0) { F.frozen--; F.vx *= 0.8; F.vz *= 0.8; F.x += F.vx * DT; F.z += F.vz * DT; return; }
  const slowK = 1 - (F.chill || 0) * 0.1;
  for (const Z of S.haz) if (Z.t % 30 === 0 && len(F.x - Z.x, F.z - Z.z) < Z.r) { if (Z.kind === 'givre') chill(S, F, 1); else if (Z.kind === 'feu') burn(S, F, Z.dps); }
  const dx = H.x - F.x, dz = H.z - F.z, d = len(dx, dz), toH = angOf(dx, dz);
  const turn = (a, k) => { F.face += angDiff(F.face, a) * k; };
  if (F.blinkCd > 0) F.blinkCd--;
  if (T.trait === 'regen' && F.hp > 0 && F.hp < F.max && S.f % 30 === 0) F.hp = Math.min(F.max, F.hp + Math.ceil(F.max * 0.015));
  if (has(F, 'foudre') && F.st === 'move' && S.room.phase === 'fight' && H.st !== 'dead' && --F.zapT <= 0) {   // la foudre appelée sur le héros
    F.zapT = 240 + Math.floor(rnd(S) * 120); S.haz.push({ kind: 'chute', zap: true, x: H.x, z: H.z, r: 1.2, t: 0, tele: 55, dmg: 12 }); ev(S, 'zapcall', { id: F.id, x: F.x, z: F.z });
  }
  const spd = G2.spd(S, F) * 1.12 * T.speed * (E?.speed || 1) * (inPool(S, F.x, F.z) ? 0.62 : 1) * (F.haste ? 1.35 : 1) * (rel(S, 'toile_arachne') && len(F.x - S.hero.x, F.z - S.hero.z) < 3 ? 0.7 : 1) * (rel(S, 'tantale') ? 1.25 : 1) * (F.aff === 'geant' ? 0.85 : 1) * (T.trait === 'rage' && F.hp < F.max * 0.5 ? 1.4 : 1) * slowK * (1 + run.F.vitesse), teleK = (E?.tele || 1) * (1 - run.F.tele) * (rel(S, 'oeil') ? 1.2 : 1);
  // un gardien d'étage : à la moitié de sa vie, il rugit et le temple commence à tomber
  if (T.boss && F.phase === 1 && F.hp < F.max * (T.final ? 0.6 : 0.5) && F.st !== 'act') { F.phase = 2; F.st = 'roar'; F.t = 0; F.token = false; ev(S, 'phase', { id: F.id, x: F.x, z: F.z, n: 2 }); }
  if ((T.final || F.gold) && F.phase === 2 && F.hp < F.max * 0.25 && F.st !== 'act') { F.phase = 3; F.st = 'roar'; F.t = 0; ev(S, 'phase', { id: F.id, x: F.x, z: F.z, n: 3 }); }
  if (T.boss && !T.final && F.phase === 2 && F.st !== 'roar' && --F.fallT <= 0) {
    F.fallT = 170 + Math.floor(rnd(S) * 80);
    for (let k = 0; k < 2 + dep(S); k++) { const a = rnd(S) * Math.PI * 2, r = 1 + rnd(S) * 3; S.haz.push({ kind: 'chute', x: clamp(H.x + Math.sin(a) * r * Math.min(1, k), -10, 10), z: clamp(H.z + Math.cos(a) * r * Math.min(1, k), -10, 10), r: 1.9, t: 0, tele: 70, dmg: 20 }); }
    ev(S, 'falls', {});
  }
  let tvx = 0, tvz = 0;
  switch (F.st) {
    case 'spawn': if (F.t >= F.dur) { F.st = 'move'; F.t = 0; } return;
    case 'roar': F.vx *= 0.8; F.vz *= 0.8; if (F.t >= 100) { F.st = 'move'; F.t = 0; F.cd = 10; } break;
    case 'hurt': case 'stun':
      F.vx *= 0.86; F.vz *= 0.86;
      if (F.t >= F.dur) { F.st = 'move'; F.t = 0; F.cd = Math.max(F.cd, 16); }
      break;
    case 'move': {
      if (F.cd > 0) F.cd--;
      if (H.st === 'dead') break;
      const A = F.cd === 0 ? pickAtk(S, F, T, d) : null;
      const can = A && (T.boss || tokens(S) < maxTok(S) || F.token) && (!T.keep || clearShot(S, F, H));
      if (can) {
        F.st = 'tele'; F.t = 0; F.atk = (F.atkL || T.atk).indexOf(A); F.token = !T.boss; F.hitDone = false; F.tdur = Math.max(12, Math.round(A.tele * teleK));
        F.tx = H.x; F.tz = H.z;
        ev(S, 'tele', { id: F.id, atk: A.id, dur: F.tdur }); break;
      }
      const want = T.keep ? (d < T.keep[0] ? -1 : d > T.keep[1] ? 1 : 0) : 1;
      const busy = !T.keep && !T.boss && tokens(S) >= maxTok(S) && !F.token && d < 5;
      if (busy) {  // pas son tour : il tourne autour, à distance
        const side = toH + Math.PI / 2 * F.strafe, back = d < 3.6 ? -1 : d > 4.6 ? 0.6 : 0;
        tvx = (Math.sin(side) * 0.7 + Math.sin(toH) * back) * spd * 0.7; tvz = (Math.cos(side) * 0.7 + Math.cos(toH) * back) * spd * 0.7;
        if (rnd(S) < 0.006) F.strafe *= -1;
      } else if (want !== 0 && !(T.boss && d < 3)) {
        tvx = Math.sin(toH) * spd * want; tvz = Math.cos(toH) * spd * want;
        if (T.keep) { const side = toH + Math.PI / 2 * F.strafe; tvx += Math.sin(side) * spd * 0.4; tvz += Math.cos(side) * spd * 0.4; }
      } else if (T.keep) { const side = toH + Math.PI / 2 * F.strafe; tvx = Math.sin(side) * spd * 0.6; tvz = Math.cos(side) * spd * 0.6; if (rnd(S) < 0.01) F.strafe *= -1; }
      turn(toH, 0.14);
      F.vx = lerp(F.vx, tvx, 0.12); F.vz = lerp(F.vz, tvz, 0.12);
      break;
    }
    case 'tele': {
      const A = (F.atkL || T.atk)[F.atk];
      // il suit le héros pendant les deux premiers tiers de l'annonce, puis l'attaque est fixée : on peut la lire et l'éviter
      if (F.t < F.tdur * 0.66) { turn(toH, A.proj || A.dash ? 0.3 : 0.18); F.tx = H.x; F.tz = H.z; }
      F.vx *= 0.8; F.vz *= 0.8;
      if (F.t >= F.tdur) {
        F.st = 'act'; F.t = 0; F.sx = F.x; F.sz = F.z; F.sweep = rnd(S) < 0.5 ? -1 : 1; F.spin = F.face;
        if (A.target) { const L = S.room.layout.r - T.r - 0.2, td = len(F.tx, F.tz); if (td > L) { F.tx *= L / td; F.tz *= L / td; } }
        ev(S, 'act', { id: F.id, atk: A.id, x: F.x, z: F.z, face: F.face });
        if (has(F, 'ardent')) S.haz.push({ kind: 'braise', x: F.x, z: F.z, r: 1.3, life: 150, max: 150, t: 0 });
      }
      break;
    }
    case 'act': {
      const A = (F.atkL || T.atk)[F.atk];
      if (A.lunge && F.t <= A.act) { const v = A.lunge / A.act * HZ; F.vx = Math.sin(F.face) * v; F.vz = Math.cos(F.face) * v; }
      else if (A.dash) {   // la ruée : à travers la salle, en ligne droite (jusqu'au mur)
        const v = A.dash / A.act * HZ; F.vx = Math.sin(F.face) * v; F.vz = Math.cos(F.face) * v;
        if (!F.hitDone && d < T.r + HERO.r + 0.3) { F.hitDone = true; if (heroHit(S, A.dmg, F.x, F.z, F) === 'parry' && !T.boss) stunFoe(S, F); }
      } else if (A.blink) {   // l'éclipse : il disparaît et reparaît dans le cercle, puis frappe tout le cercle
        if (F.t === 1) { ev(S, 'blink', { id: F.id, x: F.x, z: F.z, x2: F.tx, z2: F.tz }); F.x = F.tx + Math.sin(F.face) * 0.01; F.z = F.tz; F.vx = F.vz = 0; }
        if (F.t === 2 && !F.hitDone) { F.hitDone = true; ev(S, 'slam', { id: F.id, x: F.x, z: F.z, r: A.circle }); if (len(H.x - F.x, H.z - F.z) < A.circle + HERO.r) { if (heroHit(S, A.dmg, F.x, F.z, F) === 'parry' && !T.boss) stunFoe(S, F); } }
      } else if (A.target) {   // le bond : en l'air jusqu'au cercle, puis l'écrasement et l'onde
        const u = Math.min(1, F.t / A.act); F.x = lerp(F.sx, F.tx, u); F.z = lerp(F.sz, F.tz, u); F.vx = F.vz = 0;
        if (F.t === A.act) {
          ev(S, 'slam', { id: F.id, x: F.x, z: F.z, r: A.circle, big: true });
          if (len(H.x - F.x, H.z - F.z) < A.circle + HERO.r) heroHit(S, A.dmg, F.x, F.z, F);
          if (A.wave) S.haz.push({ kind: 'onde', x: F.x, z: F.z, r: 0.5, ...A.wave, hit: false });
        }
      } else if (A.beam) {   // le rayon : une ligne de lumière devant lui, qui balaie lentement ; on passe dessous d'une esquive
        F.vx = F.vz = 0; F.face += A.beam.sweep * F.sweep;
        const ux = Math.sin(F.face), uz = Math.cos(F.face), px = H.x - F.x, pz = H.z - F.z, along = px * ux + pz * uz;
        if (!F.hitDone && along > 0 && along < A.line && Math.abs(px * uz - pz * ux) < A.lw / 2 + HERO.r) {
          const r = heroHit(S, A.dmg, F.x + ux * along, F.z + uz * along, F); if (r !== 'dodge' && r !== 'inv') F.hitDone = true;
        }
      } else if (A.spiral) {   // la spirale : des bras d'orbes qui tournent tant que dure l'attaque
        F.vx *= 0.7; F.vz *= 0.7;
        if (F.t % A.spiral.rate === 1) { F.spin += A.spiral.spin * A.spiral.rate; for (let k = 0; k < A.spiral.arms; k++) foeProj(S, F, F.spin + k / A.spiral.arms * Math.PI * 2, A.proj, A.dmg, A.pkind); }
      } else if (A.volley) {   // 0.10, les salves : des couronnes d'orbes à intervalle, décalées d'une demi-place à chaque fois
        F.vx *= 0.6; F.vz *= 0.6;
        if (F.t % A.volley.every === 1) { const k0 = Math.floor(F.t / A.volley.every); for (let k = 0; k < A.volley.n; k++) foeProj(S, F, F.face + (k + (k0 % 2) * 0.5) / A.volley.n * Math.PI * 2, A.proj, A.dmg, A.pkind || 'orbe'); }
      } else if (A.stalk) {   // la traque : un bloc tombe là où tu te tiens, encore et encore (il faut bouger)
        F.vx *= 0.6; F.vz *= 0.6;
        if (F.t % A.stalk.every === 1) { S.haz.push({ kind: 'chute', x: H.x, z: H.z, r: A.stalk.r, t: 0, tele: A.stalk.tele, dmg: A.dmg }); if (F.t === 1) ev(S, 'falls', {}); }
      } else { F.vx *= 0.7; F.vz *= 0.7; }
      if (!F.hitDone && !A.dash && !A.target && !A.beam && !A.spiral && !A.volley && !A.stalk) {
        if (A.radial) {
          F.hitDone = true; for (let k = 0; k < A.radial; k++) foeProj(S, F, k / A.radial * Math.PI * 2 + F.t, A.proj, A.dmg, A.pkind || 'lance');
        } else if (A.heal) {   // la prêtresse : elle soigne les statues autour d'elle
          F.hitDone = true; ev(S, 'healfoe', { id: F.id, x: F.x, z: F.z, r: A.ring });
          for (const G of S.foes) if (G.hp > 0 && G !== F && len(G.x - F.x, G.z - F.z) < A.ring) G.hp = Math.min(G.max, G.hp + Math.round(G.max * A.heal));
        } else if (A.summon) {
          F.hitDone = true; for (const [k, t] of A.summon.entries()) spawnFoe(S, t, null, null, angOf(F.x, F.z) / R + 60 * (k ? 1 : -1), 6);
        } else if (A.orbs) {
          F.hitDone = true; for (let k = 0; k < A.orbs; k++) foeProj(S, F, F.face + (k / (A.orbs - 1) - 0.5) * A.fan * R, A.proj, A.dmg, A.pkind || 'orbe');
        } else if (A.rays) {   // les rayons : des lignes de blocs partent du gardien et tombent l'un après l'autre, du centre vers les murs
          F.hitDone = true; const Lr = S.room.layout.r - 1;
          for (let k = 0; k < A.rays.n; k++) { const a = F.face + k / A.rays.n * Math.PI * 2 + (A.rays.off || 0) * (F.cdN % 2);
            for (let j = 1; j * A.rays.step <= A.rays.len; j++) { const x = F.x + Math.sin(a) * j * A.rays.step, z = F.z + Math.cos(a) * j * A.rays.step; if (len(x, z) > Lr) break; S.haz.push({ kind: 'chute', x, z, r: 0.95, t: 0, tele: 34 + j * 5, dmg: A.dmg }); } }
          ev(S, 'falls', {});
        } else if (A.grid) {   // le damier : une dalle sur deux s'effondre, puis les autres (on saute d'une case sûre à l'autre)
          F.hitDone = true; const g = A.grid.step, Lr = S.room.layout.r - 0.8;
          for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) { const x = i * g, z = j * g; if (len(x, z) > Lr) continue; S.haz.push({ kind: 'chute', x, z, r: g * 0.5, t: 0, tele: (i + j) & 1 ? 56 : 56 + A.grid.gap, dmg: A.dmg }); }
          ev(S, 'falls', {});
        } else if (A.wall) {   // le mur : une rangée d'orbes avance vers toi, avec un seul passage
          F.hitDone = true; const n = A.wall.n, sp = A.wall.space, gap = 1 + Math.floor(rnd(S) * (n - 3)), ux = Math.cos(F.face), uz = -Math.sin(F.face);
          for (let k = 0; k < n; k++) { if (k === gap || k === gap + 1) continue; const o = (k - (n - 1) / 2) * sp; foeProj(S, F, F.face, A.proj, A.dmg, A.pkind || 'orbe', F.x + ux * o, F.z + uz * o); }
        } else if (A.rain) {   // la pluie : des blocs tombent sur le héros et autour de lui
          F.hitDone = true; const L = S.room.layout.r - 1.5;
          for (let k = 0; k < A.rain; k++) { const a = rnd(S) * Math.PI * 2, r = k ? 1.6 + rnd(S) * 5 : 0, x = H.x + Math.sin(a) * r, z = H.z + Math.cos(a) * r, d = len(x, z) || 1, q = Math.min(1, L / d);
            S.haz.push({ kind: 'chute', x: x * q, z: z * q, r: 1.6, t: 0, tele: 56 + k * 6, dmg: A.dmg }); }
          ev(S, 'falls', {});
        } else if (A.lob) {   // l'amphore : elle tombe là où était le héros, après un temps
          F.hitDone = true; S.haz.push({ kind: 'chute', amph: true, x: F.tx, z: F.tz, r: A.lob, t: 0, tele: 44, dmg: A.dmg, sx: F.x, sz: F.z });
          ev(S, 'lob', { x: F.x, z: F.z });
        } else if (A.proj) {
          F.hitDone = true; foeProj(S, F, F.face, A.proj, A.dmg, 'javelot');
        } else if (A.circle) {
          if (F.t === 1) {
            F.hitDone = true;
            const cx = F.x + Math.sin(F.face) * A.ahead, cz = F.z + Math.cos(F.face) * A.ahead;
            ev(S, 'slam', { id: F.id, x: cx, z: cz, r: A.circle });
            if (len(H.x - cx, H.z - cz) < A.circle + HERO.r) { if (heroHit(S, A.dmg, cx, cz, F) === 'parry') stunFoe(S, F); }
          }
        } else if (d <= A.range + HERO.r && Math.abs(angDiff(F.face, toH)) < A.arc / 2 * R) {
          F.hitDone = true;
          if (heroHit(S, A.dmg, F.x, F.z, F) === 'parry' && !T.boss) stunFoe(S, F);
        }
      }
      if (F.st === 'act' && F.t >= A.act) { F.st = 'rec'; F.t = 0; if (A.dash) { F.vx *= 0.3; F.vz *= 0.3; } }
      break;
    }
    case 'rec': {
      const A = (F.atkL || T.atk)[F.atk]; F.vx *= 0.8; F.vz *= 0.8;
      if (F.t >= A.rec * 0.75 * (F.gold && F.phase === 3 ? 0.55 : F.phase === 2 ? 0.7 : 1)) { F.st = 'move'; F.t = 0; F.token = false; F.cd = (T.boss ? 12 : 18) + Math.floor(rnd(S) * (T.boss ? 20 : 34)); F.cdN++; }
      break;
    }
  }
  F.x += F.vx * DT; F.z += F.vz * DT;
  if (confine(S, F, T.r) && F.st === 'act' && (F.atkL || T.atk)[F.atk].dash && !T.boss) { F.st = 'rec'; F.t = 0; F.vx = F.vz = 0; ev(S, 'slam', { id: F.id, x: F.x, z: F.z, r: 1.2 }); }   // la charge s'écrase sur le mur
}

// ---- les dangers au sol : l'onde des gardiens, les blocs et les amphores qui tombent, le givre, les flammes
function stepHaz(S) {
  const H = S.hero;
  for (const Z of S.haz) {
    Z.t++;
    if (Z.kind === 'onde') {
      Z.r += Z.speed * DT;
      if (!Z.hit && Math.abs(len(H.x - Z.x, H.z - Z.z) - Z.r) < Z.width / 2 + HERO.r) { const r = heroHit(S, Z.dmg, Z.x, Z.z, null); if (r !== 'dodge' && r !== 'inv') Z.hit = true; }
      if (Z.r > Z.max) Z.dead = true;
    } else if (Z.kind === 'chute') {
      if (Z.t === Z.tele && Z.shadow) { ev(S, 'nova', { x: Z.x, z: Z.z, r: Z.r }); if (Z.stun) ev(S, 'slam', { x: Z.x, z: Z.z, r: Z.r, hero: true, big: true }); for (const F of S.foes) if (F.hp > 0 && F.st !== 'spawn' && len(F.x - Z.x, F.z - Z.z) < Z.r + FOES[F.type].r) { foeHit(S, F, Z.shadow, F.x - Z.x || 0.1, F.z - Z.z, 3, 1, false, 'chain'); if (Z.stun && F.hp > 0 && !FOES[F.type].boss) { F.st = 'stun'; F.t = 0; F.dur = Z.stun; F.token = false; } } Z.dead = true; }
      else if (Z.t === Z.tele) {
        ev(S, 'fall', { x: Z.x, z: Z.z, r: Z.r, amph: !!Z.amph, zap: !!Z.zap, burst: !!Z.burst });
        if (len(H.x - Z.x, H.z - Z.z) < Z.r + HERO.r) heroHit(S, Z.dmg, Z.x, Z.z, null);
        if (!Z.amph && (!Z.zap || Z.both)) for (const F of S.foes) if (F.hp > 0 && !FOES[F.type].boss && len(F.x - Z.x, F.z - Z.z) < Z.r + FOES[F.type].r) foeHit(S, F, Z.fdmg ?? 30, F.x - Z.x || 0.1, F.z - Z.z, 4, 2, true, 'bolt');
        if (Z.amph) S.haz.push({ kind: 'braise', x: Z.x, z: Z.z, r: Z.r * 0.8, life: 120, max: 120, t: 0 });
        Z.dead = true;
      }
    } else if (Z.kind === 'braise') {   // le feu de l'amphore : il brûle le héros qui reste dedans
      if (Z.t % 30 === 0 && len(H.x - Z.x, H.z - Z.z) < Z.r + HERO.r * 0.5) heroHit(S, 5, Z.x, Z.z, null);
      if (--Z.life <= 0) Z.dead = true;
    } else if (--Z.life <= 0) Z.dead = true;
  }
  S.haz = S.haz.filter(Z => !Z.dead);
}

// ---- les projectiles
function stepProjs(S) {
  const H = S.hero;
  for (const P of S.projs) {
    if (P.dead) continue;
    P.x += P.vx * DT; P.z += P.vz * DT;
    if (--P.life <= 0 || len(P.x, P.z) > S.room.layout.r + 1 || inPillar(S, P.x, P.z)) { P.dead = true; ev(S, 'break', { x: P.x, z: P.z, kind: P.kind }); continue; }
    if (P.owner === 'foe') {
      if (len(H.x - P.x, H.z - P.z) < HERO.r + 0.3) {
        if (rel(S, 'persee') && H.inv <= 0 && H.st !== 'dodge' && rnd(S) < 0.33) { P.vx *= -1.3; P.vz *= -1.3; P.owner = 'hero'; P.dmg = Math.round(P.dmg * 2 * S.run.foeDmg); P.life = 90; ev(S, 'reflect', { x: P.x, z: P.z }); continue; }
        const r = heroHit(S, P.dmg, P.x - P.vx * 0.05, P.z - P.vz * 0.05, null, P.aff);
        if (r === 'parry') {  // renvoyé : vers celui qui l'a lancé s'il est encore là, plus vite et plus fort
          const src = S.foes.find(F => F.id === P.from && F.hp > 0);
          const tx = src ? src.x - P.x : -P.vx, tz = src ? src.z - P.z : -P.vz, d = len(tx, tz) || 1, v = Math.max(12, len(P.vx, P.vz) * 1.4);
          P.vx = tx / d * v; P.vz = tz / d * v; P.owner = 'hero'; P.dmg = Math.round(P.dmg * 2.5 * S.run.foeDmg * (rel(S, 'miroir') ? 2 : 1)); P.life = 90; ev(S, 'reflect', { x: P.x, z: P.z });
        } else if (r !== 'dodge' && r !== 'inv') P.dead = true;
      }
    } else if (P.mine) {   // une flèche, une dague, une lance d'eau : elle traverse « pierce » statues
      for (const F of S.foes) {
        if (F.hp <= 0 || F.st === 'spawn' || P.hits.includes(F.id)) continue;
        if (len(F.x - P.x, F.z - P.z) < FOES[F.type].r + 0.3) {
          P.hits.push(F.id); foeHit(S, F, P.dmg, P.vx, P.vz, P.kind === 'eau' ? 6 : 2.5, 1, P.kind === 'eau', P.fx === 'spc' ? 'shield' : 'glaive'); if (P.fx !== 'rel') onStrike(S, F, P.fx); else if (P.kind === 'fleche' && syn(S, 'orage') && F.hp > 0) bolt(S, F.x, F.z, 0.6, 10 * S.run.dmgMul, true);
          if (P.fx === 'atk' && rel(S, 'jumelle') && F.hp > 0 && rnd(S) < 0.2) foeHit(S, F, P.dmg * 0.6, P.vx, P.vz, 0, 0, false, 'chain');
          if (--P.pierce < 0) { P.dead = true; ev(S, 'break', { x: P.x, z: P.z, kind: P.kind }); break; }
        }
      }
    } else {
      for (const F of S.foes) {
        if (F.hp <= 0 || F.st === 'spawn') continue;
        if (len(F.x - P.x, F.z - P.z) < FOES[F.type].r + 0.3) { foeHit(S, F, P.dmg * (FOES[F.type].final ? 0.35 : 1), P.vx, P.vz, 6, 6, true, 'reflect'); P.dead = true; break; }
      }
    }
  }
  S.projs = S.projs.filter(P => !P.dead);
}

// ---- pousser les corps les uns hors des autres
function separate(S) {
  const H = S.hero, L = S.foes.filter(F => F.hp > 0);
  for (let i = 0; i < L.length; i++) {
    const A = L[i], ra = FOES[A.type].r, wa = FOES[A.type].poise ? 0.15 : 1;
    for (let j = i + 1; j < L.length; j++) {
      const B = L[j], rb = FOES[B.type].r, dx = B.x - A.x, dz = B.z - A.z, d = len(dx, dz), m = ra + rb;
      if (d < m && d > 1e-6) { const p = (m - d) / 2, ux = dx / d, uz = dz / d, wb = FOES[B.type].poise ? 0.15 : 1;
        A.x -= ux * p * wa; A.z -= uz * p * wa; B.x += ux * p * wb; B.z += uz * p * wb; }
    }
    const airborne = A.st === 'act' && (A.atkL || FOES[A.type].atk)[A.atk].target && !(A.atkL || FOES[A.type].atk)[A.atk].blink;
    if (H.st !== 'dead' && A.st !== 'spawn' && H.st !== 'dodge' && !airborne) {
      const dx = H.x - A.x, dz = H.z - A.z, d = len(dx, dz), m = ra + HERO.r;
      if (d < m && d > 1e-6) { const p = m - d, ux = dx / d, uz = dz / d, k = FOES[A.type].poise ? 0.9 : 0.5; H.x += ux * p * k; H.z += uz * p * k; A.x -= ux * p * (1 - k); A.z -= uz * p * (1 - k); }
    }
    confine(S, A, ra);
  }
  confine(S, H, HERO.r);
}

// ---- la salle : les vagues, puis la récompense, puis les portes
function stepRoom(S) {
  const Rm = S.room, H = S.hero, run = S.run;
  if (S.lost || H.st === 'dead') return;
  if (Rm.phase === 'fight' && Rm.layout.vents?.length && S.f % 150 === 0) {   // les bouches de feu : une à la fois, annoncée avant d'éclater (elle brûle aussi les statues)
    const [vx, vz] = Rm.layout.vents[(S.f / 150) % Rm.layout.vents.length]; S.haz.push({ kind: 'chute', burst: true, vent: true, x: vx, z: vz, r: 1.5, t: 0, tele: 60, dmg: Math.round(9 * run.foeDmg), sx: vx, sz: vz });
  }
  if (Rm.phase === 'fight') {
    if (S.foes.some(F => F.hp > 0)) return;
    if (Rm.waveT > 0) { Rm.waveT--; return; }
    if (Rm.wave + 1 >= Rm.waves.length) {
      if (rel(S, 'ambroisie')) heal(S, 6);
      if (rel(S, 'sisyphe') && S.stats.hitsTaken === Rm.hits0 && Rm.kind !== 'fontaine') { run.dmgMul *= syn(S, 'athlete') ? 1.08 : 1.05; ev(S, 'sisyphe', {}); }
      Rm.phase = 'reward'; run.rooms++; S.haz = S.haz.filter(Z => Z.kind === 'givre' || Z.kind === 'feu'); S.projs = [];
      run.dust += Math.round((4 + dep(S) * 2) * run.dustMul);
      const ar = bval(S, 'aur_ardeur'); if (ar) heal(S, ar);
      if (rel(S, 'graine_demeter')) { run.maxHp += 2; S.hero.hp += 2; }
      if (rel(S, 'source_castalie')) heal(S, 5);
      if (Rm.gold) { run.dust += Math.round(150 * run.dustMul); run.titan += 2; run.golds = (run.golds || 0) + 1; drop(S, 'coffre_or', -3.2, -2); ev(S, 'goldkill', {}); }
      if (Rm.kind === 'boss' && run.pan) {   // le Panthéon : sans être touché, de la poussière en plus ; le dernier gardien vaincu, c'est gagné
        const P = run.pan; if (S.stats.hitsTaken === Rm.hits0) { P.clean++; run.dust += Math.round(80 * run.dustMul); }
        run.titan += 1 + Math.floor(P.i / 4); P.i++;
        if (P.i >= P.list.length) { S.won = true; ev(S, 'won', { pantheon: true }); return; }
        Rm.reward = 'titan'; Rm.orb = { x: 0, z: 0, kind: Rm.reward }; ev(S, 'cleared', { reward: Rm.reward, clean: S.stats.hitsTaken === Rm.hits0 }); return;
      }
      if (Rm.kind === 'boss') {
        if (dep(S) === 7 || dep(S) === 6 && run.tabs.length < 3 || dep(S) === 3 && !run.wins) { run.titan += FLOOR_TITAN[dep(S)] + Math.floor(run.ferveur / 5); S.won = true; ev(S, 'won', {}); return; }
        Rm.reward = 'titan';
      }
      if (['combat', 'elite', 'mini', 'defi', 'maudite'].includes(Rm.kind) && rnd(S) < (Rm.kind === 'combat' ? 0.2 : 0.5)) drop(S, rnd(S) < 0.4 ? 'coffre_or' : 'coffre', 3.2, -2);
      Rm.orb = { x: 0, z: 0, kind: Rm.reward }; ev(S, 'cleared', { reward: Rm.reward, clean: S.stats.hitsTaken === Rm.hits0 });
      return;
    }
    Rm.wave++;
    const W = Rm.waves[Rm.wave], n = W.length, base = rnd(S) * 360;
    W.forEach(([type, elite, af, ex], i) => spawnFoe(S, type, elite, af, ex, FOES[type].boss ? 180 : base + i * 360 / n + (rnd(S) - 0.5) * 30, FOES[type].still ? 0 : undefined));
    ev(S, 'wave', { n: Rm.wave, of: Rm.waves.length }); Rm.waveT = 70;
  } else if (Rm.phase === 'reward') {
    const O = Rm.orb; if (O && !run.choice && len(H.x - O.x, H.z - O.z) < 1.1) { Rm.orb = null; takeReward(S); }
  } else if (Rm.phase === 'doors') {
    for (let i = 0; i < Rm.doors.length; i++) { const D = Rm.doors[i]; if (len(H.x - D.x, H.z - D.z) < 1.3) { Rm.phase = 'exit'; Rm.exit = i; ev(S, 'exit', { i }); break; } }
  }
}
// passer la porte choisie (le dessin appelle cette fonction après le fondu)
export function nextRoom(S) {
  const D = S.room.doors[S.room.exit]; if (!D) return;
  const run = S.run; run.path.push(D.reward);
  if (D.kind === 'ascend') { S.won = true; ev(S, 'won', { ascend: true }); return; }   // remonter vers la lumière : la descente est gagnée
  if (D.kind === 'floor') { run.after = null; if (rel(S, 'hestia')) S.hero.hp = run.maxHp; run.floor = D.to ?? run.floor + 1; run.room = 0; enterRoom(S, { kind: 'combat', reward: GODS[D.reward] ? D.reward : pick(S, GOD_IDS) }); ev(S, 'floor', { floor: run.floor }); }
  else { run.room++; if (run.pan && D.kind === 'boss') run.floor = D.to; enterRoom(S, D); }
}

// ---- un pas
// ---- les familiers : leur place est calculée ici (le dessin la lit dans S.fam), leurs coups passent par foeHit
export const FAMS = ['hibou', 'serpent', 'feu_follet', 'chiot', 'essaim', 'poulain', 'pie', 'meduse_bebe', 'cyclope_bebe', 'aiglon', 'tortue', 'renard', 'lucioles', 'dauphin', 'salamandre'];
function stepFam(S) {
  const H = S.hero, fight = S.room.phase === 'fight', L = fight ? S.foes.filter(F => F.hp > 0 && F.st !== 'spawn') : [];
  if (S.echo && S.echo.length) S.echo = S.echo.filter(E => { if (E.t > S.f) return true; const F = S.foes.find(G => G.id === E.id); if (F) foeHit(S, F, E.dmg, E.dx, E.dz, 0, 0, false, 'chain'); return false; });
  const own = FAMS.filter(id => rel(S, id)); if (!own.length) return;
  S.fam = S.fam || {};
  const k = (1 + 0.3 * dep(S)) * (syn(S, 'menagerie') ? 2 : 1), near = (x, z, r) => { let B = null, bd = r; for (const F of L) { const d = len(F.x - x, F.z - z); if (d < bd) { B = F; bd = d; } } return B; };
  const bite = (P, r, dmg, every) => { if (S.f % every) return; for (const F of L) if (len(F.x - P.x, F.z - P.z) < r + FOES[F.type].r) foeHit(S, F, dmg * k, F.x - P.x || 0.01, F.z - P.z, 1.5, 0, false, 'fam'); };
  own.forEach((id, i) => {
    const P = S.fam[id] || (S.fam[id] = { x: H.x, z: H.z, t: 0, st: 0 }); P.t++;
    const follow = (d, sp) => { const tx = H.x - Math.sin(H.face + 0.9 * (i % 2 ? 1 : -1)) * d, tz = H.z - Math.cos(H.face + 0.9 * (i % 2 ? 1 : -1)) * d; P.x += (tx - P.x) * sp; P.z += (tz - P.z) * sp; };
    const orbit = (r, w) => { const a = S.f * w + i * 2.1; P.x = H.x + Math.sin(a) * r; P.z = H.z + Math.cos(a) * r; };
    if (id === 'hibou') { follow(1.3, 0.08); if (P.t % 50 === 0) { const F = near(P.x, P.z, 13); if (F) heroProj(S, Math.atan2(F.x - P.x, F.z - P.z), 18, 7 * k, 'dague', 0, 'rel', P); } }
    else if (id === 'serpent') { orbit(1.5, 0.06); bite(P, 0.6, 5, 15); }
    else if (id === 'feu_follet') { orbit(1.2, -0.05); for (const Q of S.projs) if (Q.owner === 'foe' && !Q.dead && len(Q.x - P.x, Q.z - P.z) < 0.7) { Q.dead = true; ev(S, 'cut', { x: Q.x, z: Q.z }); } bite(P, 0.4, 3, 20); }
    else if (id === 'essaim') { orbit(2.4, 0.09); bite(P, 0.9, 3, 10); }
    else if (id === 'chiot') {
      const F = near(H.x, H.z, 9);
      if (F) { const d = len(F.x - P.x, F.z - P.z) || 1; if (d > FOES[F.type].r + 0.5) { P.x += (F.x - P.x) / d * 0.16; P.z += (F.z - P.z) / d * 0.16; } else if (P.t % 40 === 0) foeHit(S, F, 15 * k, F.x - P.x, F.z - P.z, 2, 2, false, 'fam'); }
      else follow(1.4, 0.1);
    } else if (id === 'pie') follow(1.1, 0.1);
    else if (id === 'meduse_bebe') { follow(1.5, 0.06); if (P.t % 300 === 0) { const F = near(P.x, P.z, 9); if (F) { freeze(S, F, FOES[F.type].boss ? 60 : 120); ev(S, 'gorgon', { x: F.x, z: F.z }); } } }
    else if (id === 'cyclope_bebe') { const tx = H.x + Math.sin(H.face) * 1.6, tz = H.z + Math.cos(H.face) * 1.6; P.x += (tx - P.x) * 0.06; P.z += (tz - P.z) * 0.06; for (const Q of S.projs) if (Q.owner === 'foe' && !Q.dead && len(Q.x - P.x, Q.z - P.z) < 0.9) { Q.dead = true; ev(S, 'block', { x: Q.x, z: Q.z }); } bite(P, 0.7, 8, 30); }
    else if (id === 'aiglon') { follow(1.4, 0.07); if (P.t % 180 === 0) { const F = near(P.x, P.z, 11); if (F) bolt(S, F.x, F.z, 0.9, 12 * k, true); } }
    else if (id === 'tortue') { orbit(1.1, 0.025); for (const Q of S.projs) if (Q.owner === 'foe' && !Q.dead && len(Q.x - P.x, Q.z - P.z) < 0.75) { Q.dead = true; ev(S, 'block', { x: Q.x, z: Q.z }); } }
    else if (id === 'renard') { const F = near(H.x, H.z, 10); if (F) { const d = len(F.x - P.x, F.z - P.z) || 1; if (d > FOES[F.type].r + 0.4) { P.x += (F.x - P.x) / d * 0.2; P.z += (F.z - P.z) / d * 0.2; } else if (P.t % 22 === 0) foeHit(S, F, 7 * k, F.x - P.x, F.z - P.z, 1, 0, false, 'fam'); } else follow(1.3, 0.12); }
    else if (id === 'lucioles') { orbit(2.8, -0.07); if (S.f % 12 === 0) for (const F of L) if (len(F.x - P.x, F.z - P.z) < 0.9 + FOES[F.type].r) chill(S, F, 1); }
    else if (id === 'dauphin') { follow(1.5, 0.07); if (P.t % 240 === 0) { const F = near(P.x, P.z, 12); if (F) heroProj(S, Math.atan2(F.x - P.x, F.z - P.z), 13, 16 * k, 'eau', 99, 'rel', P); } }
    else if (id === 'salamandre') { follow(1.2, 0.09); if (S.f % 40 === 0) for (const F of L) if (len(F.x - P.x, F.z - P.z) < 1.4 + FOES[F.type].r) burn(S, F, 3); }
    else if (id === 'poulain') {
      if (H.st === 'dodge' && !P.st) { P.st = 22; P.a = H.face; P.hit = []; P.x = H.x; P.z = H.z; }
      if (P.st > 0) { if (--P.st === 0) P.st = -1; P.x += Math.sin(P.a) * 0.38; P.z += Math.cos(P.a) * 0.38; const rr = S.room.layout.r - 0.8, d = len(P.x, P.z); if (d > rr) { P.x *= rr / d; P.z *= rr / d; }
        for (const F of L) if (!P.hit.includes(F.id) && len(F.x - P.x, F.z - P.z) < FOES[F.type].r + 0.8) { P.hit.push(F.id); foeHit(S, F, 14 * k, Math.sin(P.a), Math.cos(P.a), 6, 2, true, 'fam'); } }
      else { follow(1.6, 0.07); if (H.st !== 'dodge') P.st = 0; }
    }
  });
}
// ---- les objets au sol : reliques, clés, cœurs, poussière, coffres
function drop(S, kind, x, z) { const r = S.room.layout.r - 1.2, d = len(x, z); if (d > r) { x *= r / d; z *= r / d; } (S.pickups || (S.pickups = [])).push({ id: S.nextId++, kind, x, z, t: 0 }); ev(S, 'drop', { kind, x, z }); }
const freeRelic = S => { const L = Object.keys(RELICS).filter(id => !RELICS[id].pool && !RELICS[id].actif && !S.run.relics[id]); return L.length ? pick(S, L) : null; };
function stepPickups(S) {
  if (!S.pickups || !S.pickups.length) return;
  const H = S.hero, run = S.run;
  S.pickups = S.pickups.filter(P => {
    P.t++; if (P.t < 30 || len(P.x - H.x, P.z - H.z) > 1.2) return true;
    if (P.kind === 'coffre_or' && !run.keys) { if (!P.said) { P.said = true; ev(S, 'needkey', { x: P.x, z: P.z }); } return true; }
    if (P.kind === 'relique') { const id = freeRelic(S); if (id) { takeRelic(S, id); ev(S, 'pickup', { kind: 'relique', relic: id, x: P.x, z: P.z }); } else { run.dust += 40; ev(S, 'pickup', { kind: 'poussiere', n: 40, x: P.x, z: P.z }); } }
    else if (P.kind === 'tablette') { const L = TABLETS.map((_, i) => i).filter(i => !run.tabs.includes(i)), N = L.filter(i => !run.tabKnown[i]); if (L.length) { const id = pick(S, N.length ? N : L); run.tabs.push(id); ev(S, 'pickup', { kind: 'tablette', tab: id, x: P.x, z: P.z }); } }
    else if (P.kind === 'cle') { run.keys = (run.keys || 0) + 1; ev(S, 'pickup', { kind: 'cle', x: P.x, z: P.z }); }
    else if (P.kind === 'coeur') { heal(S, 20); ev(S, 'pickup', { kind: 'coeur', x: P.x, z: P.z }); }
    else if (P.kind === 'coffre') { const r = rnd(S); if (r < 0.35) drop(S, 'cle', P.x, P.z + 0.8); else if (r < 0.65) drop(S, 'coeur', P.x, P.z + 0.8); else { const n = Math.round((20 + rnd(S) * 25) * run.dustMul); run.dust += n; ev(S, 'pickup', { kind: 'poussiere', n, x: P.x, z: P.z }); } ev(S, 'chest', { x: P.x, z: P.z, gold: false }); }
    else if (P.kind === 'coffre_or') { run.keys--; if (rnd(S) < 0.6) drop(S, 'relique', P.x, P.z + 0.8); else { const n = Math.round(70 * run.dustMul); run.dust += n; ev(S, 'pickup', { kind: 'poussiere', n, x: P.x, z: P.z }); drop(S, 'coeur', P.x + 0.8, P.z); } ev(S, 'chest', { x: P.x, z: P.z, gold: true }); }
    return false;
  });
}
// ---- 0.10 : le moteur des reliques et bénédictions décrites par un déclencheur et un effet
const TR_EV = { kill: 'kill', killN: 'kill', elite: 'kill', frozen: 'kill', burning: 'kill', hit: 'hit', crit: 'hit', boss: 'hit', perfect: 'perfect', dodge: 'dodge', parry: 'parry', hurt: 'hurt', cleared: 'cleared', finish: 'swing' };
const WEAPON_BY = { glaive: 1, dague: 1, shield: 1 };
function trFire(S, T, v, e, id) {
  const run = S.run, H = S.hero, x = e?.x ?? H.x, z = e?.z ?? H.z, d = run.dmgMul, live = () => S.foes.filter(F => F.hp > 0 && F.st !== 'spawn');
  const near = r => live().filter(F => len(F.x - x, F.z - z) < r + FOES[F.type].r), tgt = e?.id ? S.foes.find(F => F.id === e.id && F.hp > 0) : null;
  switch (T.fx) {
    case 'nova': nova(S, x, z, T.r || 3, v * d); break;
    case 'bolt': { const L = live(); for (let k = 0; k < (T.nn || 1) && L.length; k++) { const F = L.splice(Math.floor(rnd(S) * L.length), 1)[0]; bolt(S, F.x, F.z, 0.9, v * d, true); } break; }
    case 'burnA': for (const F of near(T.r || 2.5)) burn(S, F, v); break;
    case 'burnT': if (tgt) burn(S, tgt, v); break;
    case 'chillA': for (const F of near(T.r || 2.5)) chill(S, F, v); break;
    case 'freezeT': { const F = tgt || (e?.t === 'hurt' || e?.t === 'parry' ? near(3)[0] : null); if (F) { if (FOES[F.type].boss) chill(S, F, 2); else freeze(S, F, Math.round(v * HZ)); } break; }
    case 'gust': gust(S, x, z, T.r || 3, v * d); break;
    case 'heal': heal(S, v); break;
    case 'aegis': H.aegis = Math.min(3, (H.aegis || 0) + 1); ev(S, 'icearmor', { x: H.x, z: H.z }); break;
    case 'fan': for (let k = 0; k < (T.nn || 3); k++) heroProj(S, H.face + (k - ((T.nn || 3) - 1) / 2) * 0.26, 21, v * d, T.kind || 'dague', 1, 'atk'); break;
    case 'rage': run.rageT = S.f + (T.d || 4) * HZ; run.rageK = 1 + v / 100; ev(S, 'rage', { x: H.x, z: H.z }); break;
    case 'haste': H.hermesT = Math.max(H.hermesT || 0, S.f + Math.round(v * HZ)); break;
    case 'dust': run.dust += Math.round(v * run.dustMul); break;
    case 'inv': H.inv = Math.max(H.inv, Math.round(v * HZ)); break;
    case 'slow': S.slow = Math.max(S.slow, Math.round(v * HZ)); break;
    case 'maxhp': run.maxHp += v; H.hp += v; break;
    case 'fire': S.haz.push({ kind: 'feu', x, z, r: T.r || 1.2, life: 150, max: 150, t: 0, dps: v }); break;
    case 'soakA': for (const F of near(T.r || 2.5)) G2.soak(S, F, v); break;
    case 'bleedA': for (const F of near(T.r || 2.5)) G2.bleed(S, F, v); break;
    case 'slowA': for (const F of near(T.r || 2.5)) G2.slow(S, F, v); break;
    case 'bleedT': { const F = tgt || near(3)[0]; if (F) G2.bleed(S, F, v); break; }
    case 'slowT': { const F = tgt || near(3)[0]; if (F) G2.slow(S, F, v); break; }
    case 'wave': G2.wave(S, x, z, T.r || 3, v); break;
    case 'stone': G2.stone(S, 1); break;
    case 'rock': { if (!T.nn) { if (tgt) G2.rock(S, tgt.x, tgt.z, v); break; } const L = live(); for (let k = 0; k < T.nn && L.length; k++) { const F = L.splice(Math.floor(rnd(S) * L.length), 1)[0]; G2.rock(S, F.x, F.z, v); } break; }
    case 'mark': { const F = tgt; if (F) { F.markT = S.f + (T.d || 4) * HZ; F.markK = 1 + v / 100; } break; }
  }
}
// ---- les salles consacrées : le dieu de la porte agit sur toute la salle, sur le héros comme sur les statues
function holyTick(S, L) {
  const H = S.hero, f = S.f, g = S.room.holy, at = () => L.length && rnd(S) < 0.6 ? pick(S, L) : H;
  if (g === 'ilyra' && f % 150 === 0) { const T = at(); S.haz.push({ kind: 'chute', zap: true, both: true, x: T.x, z: T.z, r: 1.3, t: 0, tele: 55, dmg: 12, fdmg: 20 }); }
  else if (g === 'ghera' && f % 140 === 0) { const T = at(); S.haz.push({ kind: 'chute', x: T.x, z: T.z, r: 1.4, t: 0, tele: 60, dmg: 12, fdmg: 22 }); }
  else if (g === 'aurane' && f % 200 === 0 && L.length) { const T = pick(S, L); S.haz.push({ kind: 'feu', x: T.x, z: T.z, r: 1.4, life: 240, max: 240, t: 0, dps: 6 }); S.haz.push({ kind: 'braise', x: T.x + 2, z: T.z, r: 1.1, life: 240, max: 240, t: 0 }); }
  else if (g === 'morvane' && f % 180 === 0) { for (const F of L) chill(S, F, 1); H.slowT = Math.max(H.slowT || 0, 45); ev(S, 'chilled', { x: H.x, z: H.z }); }
  else if (g === 'keos' && f % 240 === 0) { const a = (f / 240) * 2.1, dx = Math.sin(a), dz = Math.cos(a); ev(S, 'gust', { x: H.x, z: H.z, r: 12 }); for (const F of L) if (!FOES[F.type].boss) { F.vx += dx * 9; F.vz += dz * 9; } H.vx += dx * 7; H.vz += dz * 7; }
  else if (g === 'thalassa' && f % 120 === 0) { for (const F of L) if (inPool(S, F.x, F.z)) G2.soak(S, F, 3); }
  else if (g === 'haima' && f % 60 === 0) { for (const F of L) G2.bleed(S, F, 3, 1.2); if (f % 240 === 0 && H.hp > 1) H.hp--; }
  else if (g === 'chronia' && f % 360 === 0) { for (const F of L) G2.slow(S, F, 2); ev(S, 'timestop', { x: H.x, z: H.z, r: 12, soft: true }); }
  else if (g === 'chronia' && f % 360 === 180) H.slowT = Math.max(H.slowT || 0, 60);
}
function procTrig(S, i0) {
  const run = S.run, L = [];
  for (const id in run.relics) { const R = RELICS[id]; if (R?.tr) L.push([R.tr, R.tr.v, id]); }
  for (const id in run.bless) { const B = BLESS[id]; if (B?.tr) L.push([B.tr, bval(S, id), id]); }
  if (!L.length) return;
  const n = S.ev.length, fight = S.room.phase === 'fight', H = S.hero, cd = run.trCd ||= {};
  for (const [T, v, id] of L) {
    if (!v || (cd[id] || 0) > S.f) continue;
    const go = e => { if (T.p && rnd(S) >= T.p) return false; trFire(S, T, v, e, id); if (T.cd) cd[id] = S.f + T.cd; return true; };
    if (T.on === 'room') { if (fight && !(S.room.trDone ||= {})[id]) { S.room.trDone[id] = 1; go(null); } continue; }
    if (T.on === 'tick') { if (fight && S.f % T.n === 0) go(null); continue; }
    if (T.on === 'low') { if (fight && S.f % T.n === 0 && H.hp < run.maxHp * 0.4) go(null); continue; }
    const want = TR_EV[T.on];
    for (let i = i0; i < n; i++) { const e = S.ev[i]; if (e.t !== want) continue;
      if (T.on === 'killN' && run.kills % T.n !== 0) continue;
      if (T.on === 'elite' && !(e.elite || e.champ || e.mini)) continue;
      if (T.on === 'frozen' && !e.frozen) continue;
      if (T.on === 'burning' && !e.burning) continue;
      if ((T.on === 'hit' || T.on === 'crit' || T.on === 'boss') && !WEAPON_BY[e.by]) continue;
      if (T.on === 'crit' && !e.crit) continue;
      if (T.on === 'boss' && !FOES[S.foes.find(F => F.id === e.id)?.type]?.boss) continue;
      if (T.on === 'finish' && e.k !== run.W.combo.length - 1) continue;
      if (go(e) && (T.cd || T.on !== 'kill')) break; }
  }
}
export function step(S, I) {
  if (S.run.choice || S.room.phase === 'exit') return;           // un choix de bénédiction à l'écran, ou la porte franchie : tout attend
  if (S.stop > 0) { S.stop--; if (I.atk) S.hero.buf = 10; return; }   // arrêt sur image : tout est figé, mais l'appui est gardé
  S.f++; const i0 = S.ev.length;
  if (S.comboT > 0 && --S.comboT === 0) S.combo = 0;
  stepHero(S, I); G2.heroTick(S);
  stepFam(S);
  if (rel(S, 'harpe') && S.room.phase === 'fight' && S.f % (syn(S, 'lumiere') ? 240 : 480) === 120) { const L = S.foes.filter(F => F.hp > 0 && F.st !== 'spawn'); if (L.length) { const F = pick(S, L); bolt(S, F.x, F.z, 0.8, 30, true); } }
  const slowSkip = S.slow > 0 && (S.slow-- & 1);   // esquive parfaite : les ennemis vont à moitié de vitesse
  if (S.f % 10 === 0) for (const F of S.foes) { F.guard = F.haste = false; for (const G of S.foes) if (G !== F && G.hp > 0 && G.st !== 'spawn' && ELITES[G.elite]?.ally && len(G.x - F.x, G.z - F.z) < 5.5) { if (ELITES[G.elite].ally === 'garde') F.guard = true; else F.haste = true; } }
  stepPickups(S);
  if (S.room.phase === 'fight' && rel(S, 'foie_promethee') && S.f % 180 === 0) heal(S, 1);
  if (S.room.phase === 'fight') {
    const L = S.foes.filter(F => F.hp > 0 && F.st !== 'spawn'), H = S.hero;
    const am = bval(S, 'aur_meta'); if (am && S.f % 30 === 0) { for (const F of L) if (len(F.x - H.x, F.z - H.z) < 2.4 + FOES[F.type].r) burn(S, F, am); if (S.f % 180 === 0 && H.hp > 1) H.hp--; }
    const co = bval(S, 'ily_colere'); if (co && S.f % 240 === 100 && L.length) { const F = pick(S, L); bolt(S, F.x, F.z, 1, co * S.run.dmgMul, true); }
    const z0 = Math.max(bval(S, 'mor_zero'), bval(S, 'mor_meta')); if (z0 && S.f % 20 === 0) for (const F of L) if (F.frozen > 0 && !FOES[F.type].boss && F.hp < F.max * z0 / 100) { ev(S, 'iceburst', { id: F.id, x: F.x, z: F.z }); foeHit(S, F, F.hp + 1, 0.01, 0, 2, 0, false, 'chain'); }
    const so = bval(S, 'aur_soleil'); if (so && S.f % 120 === 60) { const hot = L.filter(F => F.burn > 0); for (const F of L) if (!(F.burn > 0) && hot.some(G => len(G.x - F.x, G.z - F.z) < 2.6)) burn(S, F, so); }
    if (S.room.holy) holyTick(S, L);
    const cy = bval(S, 'keo_cyclone'); if (cy && S.f % 360 < 120 && S.f % 20 === 0) { ev(S, 'gust', { x: H.x, z: H.z, r: 2.8 }); for (const F of L) if (len(F.x - H.x, F.z - H.z) < 2.8 + FOES[F.type].r) foeHit(S, F, cy * S.run.dmgMul, F.x - H.x || 0.01, F.z - H.z, 3, 0, false, 'gust'); }
  }
  if (!slowSkip) { for (const F of S.foes) if (F.hp > 0) stepFoe(S, F); stepProjs(S); stepHaz(S); }
  stepShield(S);
  separate(S);
  procTrig(S, i0);
  if (S.echoQ?.length && S.echoQ[0].f <= S.f) { const E = S.echoQ.shift(), m = S.run.W.combo[E.k] || S.run.W.combo[0], H = S.hero, rg = (m.range || 2.4) + 0.3, arc = (m.arc || 90) * R / 2;
    for (const F of S.foes) { if (F.hp <= 0 || F.st === 'spawn') continue; const dx = F.x - H.x, dz = F.z - H.z, d = len(dx, dz); if (d > rg + FOES[F.type].r) continue;
      if (arc < Math.PI && Math.abs(angDiff(E.face, angOf(dx, dz))) > arc) continue; foeHit(S, F, (m.dmg || 10) * S.run.dmgMul * S.run.C.echo, dx || 0.01, dz, 2, 1, false, 'echo'); ev(S, 'cut', { x: F.x, z: F.z }); } }
  S.foes = S.foes.filter(F => F.hp > 0);
  stepRoom(S);
}

// ---- ce que la descente rapporte à l'Atelier
export const runDust = S => S.run.dust + (S.won ? Math.round((200 + 150 * Math.max(0, dep(S) - 3)) * S.run.dustMul) : 0);
export { UPGRADES };
