// Génère src/sim/bestiary3.js : 8 étages de plus (deux routes), des créatures et des gardiens nouveaux, et leur anglais.
// Chaque créature part d'une créature de bestiary2 du même rang (ses chiffres), prend un autre corps et des attaques
// d'autres créatures du même rang. node tools/gen-bestiary3.mjs, puis node tools/build.js
import { writeFileSync, readFileSync } from 'node:fs';
import { FOES2 } from '../src/sim/bestiary2.js';
let seed = 20261213; const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
const pick = a => a[Math.floor(rnd() * a.length)], clone = o => JSON.parse(JSON.stringify(o)), jit = (v, k = 0.1) => v * (1 - k + rnd() * 2 * k);
const slug = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

// les 8 étages : index dans FLOORS une fois ajoutés (16 à 23)
export const NEW_FLOORS = [
  { id: 'vergers', depth: 0, nom: 'Les Vergers des Hespérides', en: 'The Orchards of the Hesperides', aff: ['ardent', 'geant'] },
  { id: 'observatoire', depth: 1, nom: "L'Observatoire d'Hipparque", en: 'The Observatory of Hipparchus', aff: ['foudre', 'ombre', 'glace'] },
  { id: 'ecuries', depth: 2, nom: 'Les Écuries de Diomède', en: 'The Stables of Diomedes', aff: ['geant', 'venin', 'double'] },
  { id: 'olympe', depth: 3, nom: "Les Marches de l'Olympe", en: 'The Steps of Olympus', aff: ['foudre', 'geant', 'double'] },
  { id: 'port', depth: 0, nom: 'Le Port des Argonautes', en: 'The Port of the Argonauts', aff: ['glace', 'venin'] },
  { id: 'carrieres', depth: 1, nom: 'Les Carrières de Paros', en: 'The Quarries of Paros', aff: ['geant', 'glace'] },
  { id: 'lemnos', depth: 2, nom: 'Le Cratère de Lemnos', en: 'The Crater of Lemnos', aff: ['ardent', 'double', 'geant'] },
  { id: 'styx', depth: 3, nom: 'Les Rives du Styx', en: 'The Shores of the Styx', aff: ['ombre', 'glace', 'venin'] },
];
// ce qui qualifie les créatures de chaque étage : [fr masc., fr fém., anglais]
const QUAL = {
  vergers: [['des vergers', 'des vergers', 'Orchard'], ['doré', 'dorée', 'Golden'], ['aux pommes d\'or', 'aux pommes d\'or', 'Apple-bearing'], ['en fleur', 'en fleur', 'Blossoming']],
  observatoire: [['des astres', 'des astres', 'Star'], ['nocturne', 'nocturne', 'Nocturnal'], ['de la comète', 'de la comète', 'Comet'], ['lunaire', 'lunaire', 'Lunar']],
  ecuries: [['des écuries', 'des écuries', 'Stable'], ['mangeur d\'hommes', 'mangeuse d\'hommes', 'Man-eating'], ['au licol', 'au licol', 'Haltered'], ['furieux', 'furieuse', 'Raging']],
  olympe: [['de l\'Olympe', 'de l\'Olympe', 'Olympian'], ['céleste', 'céleste', 'Celestial'], ['des nuées', 'des nuées', 'Cloud'], ['tonnant', 'tonnante', 'Thundering']],
  port: [['du port', 'du port', 'Harbor'], ['noyé', 'noyée', 'Drowned'], ['des Argonautes', 'des Argonautes', 'Argonaut'], ['à l\'écume', 'à l\'écume', 'Foam'],],
  carrieres: [['des carrières', 'des carrières', 'Quarry'], ['de Paros', 'de Paros', 'Parian'], ['inachevé', 'inachevée', 'Unfinished'], ['poudreux', 'poudreuse', 'Dusty']],
  lemnos: [['de Lemnos', 'de Lemnos', 'Lemnian'], ['de lave', 'de lave', 'Lava'], ['fumant', 'fumante', 'Smoking'], ['du cratère', 'du cratère', 'Crater']],
  styx: [['du Styx', 'du Styx', 'Stygian'], ['sans obole', 'sans obole', 'Coinless'], ['des rives', 'des rives', 'Shore'], ['oublié', 'oubliée', 'Forgotten']],
  temple: [['du parvis', 'du parvis', 'Forecourt']], crypte: [['des caveaux', 'des caveaux', 'Vault']], jardins: [['des bosquets', 'des bosquets', 'Grove']], sommet: [['des cimes', 'des cimes', 'Summit']],
  thermes: [['des bains', 'des bains', 'Bathhouse']], forge: [['de l\'enclume', 'de l\'enclume', 'Anvil']], labyrinthe: [['des impasses', 'des impasses', 'Dead-end']], bibliotheque: [['des rouleaux', 'des rouleaux', 'Scroll']],
  agora: [['du marché', 'du marché', 'Market']], laurion: [['des galeries', 'des galeries', 'Tunnel']], arene: [['des gradins', 'des gradins', 'Stands']], necropole: [['des tombeaux', 'des tombeaux', 'Tomb']],
};
// les noms des créatures : [fr, anglais, féminin]
const NOUNS = [['Vendangeur', 'Harvester', 0], ['Cueilleuse', 'Gatherer', 1], ['Astronome', 'Astronomer', 0], ['Palefrenier', 'Groom', 0], ['Cavalière', 'Rider', 1], ['Matelot', 'Sailor', 0],
  ['Carrier', 'Quarryman', 0], ['Fondeur', 'Smelter', 0], ['Passeur', 'Ferryman', 0], ['Pleureuse', 'Mourner', 1], ['Héraut', 'Herald', 0], ['Gardienne', 'Warden', 1], ['Sentinelle', 'Sentry', 1],
  ['Rameur', 'Oarsman', 0], ['Tailleur', 'Stonecutter', 0], ['Veilleuse', 'Watcher', 1], ['Danseuse', 'Dancer', 1], ['Archer', 'Archer', 0], ['Frondeur', 'Slinger', 0], ['Lancier', 'Lancer', 0],
  ['Hoplite', 'Hoplite', 0], ['Prêtresse', 'Priestess', 1], ['Augure', 'Augur', 0], ['Chasseresse', 'Huntress', 1], ['Pilleur', 'Plunderer', 0], ['Porteuse', 'Bearer', 1], ['Moissonneur', 'Reaper', 0],
  ['Sirène', 'Siren', 1], ['Harpie', 'Harpy', 1], ['Satyre', 'Satyr', 0], ['Centaure', 'Centaur', 0], ['Cyclope', 'Cyclops', 0], ['Nymphe', 'Nymph', 1], ['Dryade', 'Dryad', 1], ['Néréide', 'Nereid', 1],
  ['Géant', 'Giant', 0], ['Pythie', 'Pythia', 1], ['Sphinge', 'Sphinx', 1], ['Ombre', 'Shade', 1], ['Larve', 'Wraith', 1], ['Forgeron', 'Smith', 0], ['Gladiatrice', 'Gladiatrix', 1], ['Bouvier', 'Herdsman', 0],
  ['Coursier', 'Steed', 0], ['Jument', 'Mare', 1], ['Comète', 'Comet', 1], ['Oracle', 'Oracle', 0], ['Hydre', 'Hydra', 1], ['Scorpion', 'Scorpion', 0], ['Serpent', 'Serpent', 0]];
// les gardiens : [fr, anglais, féminin]
const BOSSES = [['Hypnos', 'Hypnos', 0], ['Morphée', 'Morpheus', 0], ['Oizys', 'Oizys', 1], ['Momos', 'Momus', 0], ['Apaté', 'Apate', 1], ['Dolos', 'Dolos', 0], ['Éris', 'Eris', 1], ['Até', 'Ate', 1],
  ['Lyssa', 'Lyssa', 1], ['Zélos', 'Zelus', 0], ['Achéron', 'Acheron', 0], ['Cocyte', 'Cocytus', 0], ['Phlégéthon', 'Phlegethon', 0], ['Léthé', 'Lethe', 1],
  ['Mormo', 'Mormo', 1], ['Gello', 'Gello', 1], ['Kampé', 'Campe', 1], ['Orthos', 'Orthrus', 0], ['Cerbère', 'Cerberus', 0], ['Khrysaor', 'Chrysaor', 0], ['Céto', 'Ceto', 1], ['Phorcys', 'Phorcys', 0],
  ['Thaumas', 'Thaumas', 0], ['Nérée', 'Nereus', 0], ['Protée', 'Proteus', 0], ['Glaucos', 'Glaucus', 0], ['Euryale', 'Euryale', 1], ['Sthéno', 'Stheno', 1], ['Alecto', 'Alecto', 1], ['Mégère', 'Megaera', 1],
  ['Tisiphone', 'Tisiphone', 1], ['Argos Panoptès', 'Argus Panoptes', 0], ['Aédon', 'Aedon', 1], ['Agamède', 'Agamede', 1], ['Géras', 'Geras', 0], ['Hespéria', 'Hesperia', 1], ['Aiglé', 'Aegle', 1],
  ['Astérope', 'Asterope', 1], ['Pléioné', 'Pleione', 1], ['Endymion', 'Endymion', 0], ['Phaéton', 'Phaethon', 0], ['Diomède', 'Diomedes', 0], ['Augias', 'Augeas', 0], ['Cycnos', 'Cycnus', 0],
  ['Sinis', 'Sinis', 0], ['Procuste', 'Procrustes', 0], ['Sciron', 'Sciron', 0], ['Cercyon', 'Cercyon', 0], ['Périphétès', 'Periphetes', 0], ['Penthésilée', 'Penthesilea', 1], ['Antiope', 'Antiope', 1], ['Créuse', 'Creusa', 1], ['Créon', 'Creon', 0], ['Pélops', 'Pelops', 0], ['Lycurgue', 'Lycurgus', 0]];
// ce que fait chaque attaque, dit simplement : [fr, anglais]
const ACT = { amphore: ['lance un projectile en cloche', 'lobs a projectile'], pulsation: ['frappe le sol et lance une onde à sauter', 'strikes the ground and sends a wave to jump over'],
  fente: ['se fend en avant', 'lunges forward'], charge: ['charge tête baissée', 'charges head down'], volee: ['tire en éventail', 'fires a fan of shots'], salve: ['tire une salve d\'orbes l\'un après l\'autre', 'fires a salvo of orbs one after another'],
  damier: ['fait trembler le sol en damier', 'shakes the ground in a checkerboard'], taille: ['taille en arc devant', 'slashes in an arc ahead'], etoile: ['lance des rayons en étoile', 'casts rays in a star'],
  frappe: ['frappe fort devant', 'strikes hard ahead'], spirale: ['crache une spirale d\'orbes', 'spits a spiral of orbs'], lances: ['lance des orbes tout autour', 'throws orbs all around'],
  ruee: ['se rue sur toi', 'rushes at you'], orbes: ['ouvre un éventail d\'orbes lents', 'opens a fan of slow orbs'], javelot: ['lance un javelot', 'throws a javelin'], balayage: ['balaie tout autour', 'sweeps all around'],
  eclipse: ['disparaît et reparaît près de toi', 'vanishes and reappears beside you'], bond: ['bondit sur toi de loin', 'leaps at you from afar'], rayon: ['balaie la salle d\'un rayon', 'sweeps the room with a beam'],
  traque: ['fait tomber des cercles sous tes pas', 'drops circles under your feet'], mur: ['pousse un mur d\'orbes avec une brèche', 'pushes a wall of orbs with a gap'], pluie: ['fait pleuvoir des pierres', 'rains stones down'],
  soin: ['soigne les siens', 'heals its allies'], appel: ['appelle les siens', 'calls its kin'] };
// [féminin, masculin, anglais]
const BODY = { multi: ['Quatre bras, autant de menaces.', 'Quatre bras, autant de menaces.', 'Four arms, as many threats.'], brute: ['Lourde et lente, mais chaque coup compte.', 'Lourd et lent, mais chaque coup compte.', 'Heavy and slow, but every blow counts.'],
  biped: ['Elle se bat comme un soldat.', 'Il se bat comme un soldat.', 'It fights like a soldier.'], float: ['Elle flotte au-dessus du sol.', 'Il flotte au-dessus du sol.', 'It floats above the ground.'], svelte: ['Fine et rapide.', 'Fin et rapide.', 'Slender and quick.'],
  serpent: ['Elle rampe et se dresse d\'un coup.', 'Il rampe et se dresse d\'un coup.', 'It crawls, then rears up at once.'] };
const HEADS = ['capuche', 'bec', 'casque', 'masque', 'couronne', 'crane', 'criniere', 'cyclope', 'voile', 'flamme', 'cornes', 'antennes'], WPNS = ['disque', 'trident', 'arc', 'epee', 'poings', 'orbe', 'masse', 'chaine', 'hache', 'fouet', 'faux', 'baton', 'griffes', 'lance'];
const BACKS = ['epines', 'flammes', 'tentacules', 'cape', 'ailes', 'roue', 'carquois', 'halo', 'aucun'], MATS = ['marbre', 'noir', 'pierre', 'bronze'];
const COLS = { vergers: [0xffc840, 0x7ad04a], observatoire: [0x6a8aff, 0xd8e4ff], ecuries: [0xc04030, 0x8a5a30], olympe: [0xffe8a0, 0x9ad0ff], port: [0x3aa8c8, 0xe0f4ff], carrieres: [0xd8d0c0, 0x8a8478], lemnos: [0xff5a1a, 0xffb040], styx: [0x6a4aa0, 0x40c0a0] };
const AFFS = { vergers: 'ardent', observatoire: 'foudre', ecuries: 'rage', olympe: 'foudre', port: 'glace', carrieres: 'regen', lemnos: 'ardent', styx: 'ombre' };

const suffix = (k, a) => a.id.slice(k.replace(/^[gb]_/, '').length + 1);
const E = Object.entries(FOES2), creatures = t => E.filter(([, f]) => !f.boss && f.tier === t), bosses = t => E.filter(([, f]) => f.boss && f.tier === t);
const usedNames = new Set(Object.values(FOES2).map(f => f.nom)), out = {}, en = {};
const OLD = ['temple', 'crypte', 'jardins', 'sommet', 'abysses', 'ciel', 'faille', 'thermes', 'forge', 'labyrinthe', 'bibliotheque', 'sanctuaire', 'agora', 'laurion', 'arene', 'necropole'];
const IDX = id => { const i = OLD.indexOf(id); return i >= 0 ? i : 16 + NEW_FLOORS.findIndex(F => F.id === id); };
const look = (base, fl) => { const g = clone(base.gen), c = COLS[fl] || [Math.floor(rnd() * 0xffffff), Math.floor(rnd() * 0xffffff)];
  g.head = pick(HEADS); g.wpn = pick(WPNS); g.back = pick(BACKS); g.mat = pick(MATS); g.vein = c[0]; g.glow = rnd() < 0.5 ? c[0] : c[1]; g.shield = rnd() < 0.3; g.tail = g.body === 'serpent' || rnd() < 0.15; return g; };
const lore = (body, atks, fem, boss) => { const parts = atks.map(a => ACT[a] || ACT.frappe), j = (L, i, last) => L.length === 1 ? L[0] : L.slice(0, -1).join(', ') + (i ? ' then ' : ' puis ') + L[L.length - 1];
  const fr = j(parts.map(p => p[0]), 0), e = j(parts.map(p => p[1]), 1), b = BODY[body] || BODY.biped;
  return [b[fem ? 0 : 1] + ' ' + fr[0].toUpperCase() + fr.slice(1) + '.', b[2] + ' ' + e[0].toUpperCase() + e.slice(1) + '.']; };

function makeCreature(fl, tier) {
  const [bk, base] = pick(creatures(tier)); let n, q, fr, eng, tries = 0;
  do { n = pick(NOUNS); q = pick(QUAL[fl]); fr = n[0] + ' ' + (n[2] ? q[1] : q[0]); eng = q[2] + ' ' + n[1]; } while ((usedNames.has(fr) || usedNames.has(eng)) && ++tries < 400);
  if (tries >= 400) return null; usedNames.add(fr); usedNames.add(eng);
  const id = 'g3_' + slug(fr), mates = creatures(tier).filter(([k]) => k !== bk), atk = [clone(base.atk[0])];
  const want = Math.min(3, base.atk.length + (rnd() < 0.4 ? 1 : 0));
  while (atk.length < want) { const [mk, m] = pick(mates), a = clone(pick(m.atk)); if (a.summon || a.heal || atk.some(b => b.pose === a.pose)) continue; a.id = id.slice(3) + '_' + suffix(mk, a); atk.push(a); }
  atk[0].id = id.slice(3) + '_' + suffix(bk, base.atk[0]);
  const ranged = atk.every(a => (a.reach || 0) >= 6),   // garder ses distances seulement si aucune attaque n'est de près
    F = { ...clone(base), nom: fr, atk, gen: look(base, fl), floors: [IDX(fl)], tier };
  F.hp = Math.round(jit(base.hp)); F.speed = +jit(base.speed, 0.08).toFixed(2); if (n[2]) F.fem = true; else delete F.fem;
  if (ranged) F.keep = [5.5, 9]; else delete F.keep; delete F.trait;
  if (rnd() < 0.25 && AFFS[fl]) F.trait = AFFS[fl];
  const [lf, le] = lore(F.gen.body, atk.map(a => suffix(id.slice(3), a)), !!n[2]); F.lore = lf; en[fr] = eng; en[lf] = le;
  out[id] = F; return id;
}
// les gardiens qui vont avec chaque nouvel étage ; les autres noms vont aux anciens étages
const PREF = { vergers: ['Hespéria', 'Aiglé', 'Agamède'], observatoire: ['Endymion', 'Astérope', 'Phaéton'], ecuries: ['Diomède', 'Augias', 'Cycnos'], olympe: ['Éris', 'Até', 'Zélos'],
  port: ['Céto', 'Nérée', 'Protée'], carrieres: ['Sinis', 'Procuste', 'Sciron'], lemnos: ['Khrysaor', 'Kampé', 'Cercyon'], styx: ['Achéron', 'Cocyte', 'Phlégéthon'] };
const reserved = new Set(Object.values(PREF).flat());
function makeBoss(fl, tier, kin) {
  const name = BOSSES.find(b => !usedNames.has(b[0]) && (PREF[fl] ? PREF[fl].includes(b[0]) : !reserved.has(b[0]))); if (!name) return null; usedNames.add(name[0]);
  const [bk, base] = pick(bosses(Math.min(3, tier))), id = 'b3_' + slug(name[0]), others = bosses(Math.min(3, tier)).filter(([k]) => k !== bk);
  const p1 = base.atk.filter(a => !a.phase).slice(0, 2).map(clone), p2 = []; const take = (L, n, ph) => { let g = 0; while (L.length < n && g++ < 60) { const [mk, m] = pick(others), a = clone(pick(m.atk)); if (a.summon || a.heal || [...p1, ...p2].some(b => b.pose === a.pose && suffix(mk, a) === b.id.split('_').pop())) continue; a.id = id.slice(3) + '_' + suffix(mk, a); if (ph) a.phase = 2; else delete a.phase; L.push(a); } };
  for (const a of p1) a.id = id.slice(3) + '_' + suffix(bk, a);
  take(p1, 3, false); take(p2, 2, true);
  const call = { id: id.slice(3) + '_appel', pose: 'appel', tele: 48, act: 1, rec: 40, reach: 99, ring: 2, w: 0.5, phase: 2, summon: kin.slice(0, 2) };
  const atk = [...p1, ...p2, ...(kin.length >= 2 ? [call] : [])], F = { ...clone(base), nom: name[0], atk, gen: { ...look(base, fl), s: base.gen.s }, floors: [IDX(fl)], tier, boss: true };
  F.hp = Math.round(jit(base.hp, 0.06)); if (name[2]) F.fem = true; else delete F.fem;
  const s = a => suffix(id.slice(3), a), [l1f, l1e] = lore(F.gen.body, p1.map(s), !!name[2]), act2 = p2.map(a => ACT[s(a)] || ACT.frappe);
  const fr2 = ` À mi-vie, ${name[2] ? 'elle' : 'il'} s'éveille : ${name[2] ? 'elle' : 'il'} ${act2.map(a => a[0]).join(' et ')}${kin.length >= 2 ? ', et appelle les siens' : ''}.`;
  const en2 = ` At half health, ${name[2] ? 'she' : 'he'} awakens: ${name[2] ? 'she' : 'he'} ${act2.map(a => a[1].replace(/^(\w+)s\b/, '$1s')).join(' and ')}${kin.length >= 2 ? ', and calls her kin'.replace('her', name[2] ? 'her' : 'his') : ''}.`;
  F.lore = l1f + fr2; en[name[0]] = name[1]; en[F.lore] = l1e.replace(/^It /, name[2] ? 'She ' : 'He ') + en2;
  out[id] = F; return id;
}
const plan = { floors: {} };
for (const F of NEW_FLOORS) { const kin = []; for (let i = 0; i < 12; i++) { const k = makeCreature(F.id, F.depth); if (k) kin.push(k); } const bs = []; for (let i = 0; i < 3; i++) bs.push(makeBoss(F.id, F.depth, kin)); plan.floors[F.id] = { kin, bs }; en[F.nom] = F.en; }
for (const [id, depth] of [['temple', 0], ['crypte', 1], ['jardins', 2], ['sommet', 3], ['thermes', 0], ['forge', 1], ['labyrinthe', 2], ['bibliotheque', 3], ['agora', 0], ['laurion', 1], ['arene', 2], ['necropole', 3]]) {
  const kin = []; for (let i = 0; i < 4; i++) { const k = makeCreature(id, depth); if (k) kin.push(k); } for (let i = 0; i < 2; i++) makeBoss(id, depth, kin);
}
// réglage après mesure (tools/balance.mjs ennemis) : les dégâts de quelques gardiens trop durs ou trop doux pour leur rang
const TUNE = { b3_neree: 0.6, b3_phaeton: 0.6, b3_procuste: 0.6, b3_penthesilee: 0.65, b3_euryale: 1.6, b3_periphetes: 1.6, b3_khrysaor: 1.6 };
for (const [k, m] of Object.entries(TUNE)) for (const a of out[k]?.atk || []) { if (a.dmg) a.dmg = Math.round(a.dmg * m); if (a.wave?.dmg) a.wave.dmg = Math.round(a.wave.dmg * m); }
const floors = NEW_FLOORS.map(F => ({ id: F.id, depth: F.depth, alt: 3 + (F.id === 'port' || F.id === 'carrieres' || F.id === 'lemnos' || F.id === 'styx' ? 1 : 0), nom: F.nom, aff: F.aff, pool: [], boss: plan.floors[F.id].bs[0], bosses: [] }));
writeFileSync(new URL('../src/sim/bestiary3.js', import.meta.url), '// 0.10 : deux routes de plus (8 étages), leurs créatures et leurs gardiens, et quelques créatures et gardiens de plus pour les anciens étages.\n// Généré par tools/gen-bestiary3.mjs : le relancer plutôt que modifier ce fichier à la main.\n'
  + 'export const FLOORS3 = ' + JSON.stringify(floors) + ';\nexport const FOES3 = {\n' + Object.entries(out).map(([k, v]) => '  ' + k + ': ' + JSON.stringify(v)).join(',\n') + '\n};\n');
const p = new URL('../locales/en.json', import.meta.url), s = readFileSync(p, 'utf8'), d = JSON.parse(s), add = Object.entries(en).filter(([k]) => !(k in d)).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},\n`).join('');
const i = s.indexOf('{') + 1; writeFileSync(p, s.slice(0, i) + '\n' + add + s.slice(i + 1));
console.log(Object.keys(out).filter(k => k.startsWith('g3_')).length, 'créatures,', Object.keys(out).filter(k => k.startsWith('b3_')).length, 'gardiens,', add.split('\n').length - 1, 'textes anglais');
